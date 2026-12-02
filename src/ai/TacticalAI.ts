import type { EntityId, Vec2 } from '@/core/Types';
import {
  attackForceRatio,
  findBuildings,
  findFirstBuilding,
  type AIContext,
  type AIState,
} from './Blackboard';
import { distanceSq, type FactionView, type KnownBuilding, type KnownUnit } from './perception';

/** Inimigo visível dentro deste raio (em células) do townhall dispara defesa. */
const THREAT_RADIUS_CELLS = 25;
const RETREAT_DISTANCE_CELLS = 6;
const OPEN_POINT_RINGS = 8;
/** Candidatos de fronteira testados por think (o primeiro com caminho vence). */
const FRONTIER_KEEP = 8;
/**
 * Peso do viés para o centro do mapa na escolha da fronteira: a célula mais
 * distante da própria base continua vencendo, mas empates e diferenças pequenas
 * resolvem na direção da base inimiga em vez de mandar o exército às bordas.
 */
const FRONTIER_CENTER_BIAS = 0.25;
/**
 * Destinos individuais em anel: unidades com o mesmo destino formam um
 * impasse na separação do movimento e param no lugar. Cada unidade recebe um
 * canto próprio da formação.
 */
const FORMATION_RADIUS_CELLS = 3;

interface FrontierCell {
  readonly cx: number;
  readonly cz: number;
  readonly score: number;
}
const EXPANSION_MIN_TICK = 1800;
const EXPANSION_MIN_WORKERS = 8;
const EXPANSION_MIN_WOOD = 400;
const EXPANSION_MIN_GOLD = 400;
const EXPANSION_MIN_STONE = 100;

/**
 * Máquina de estados tática (memorial §12). Só olha `FactionView`, nunca o mapa
 * global: força inimiga é exatamente a que está visível agora.
 */
export function evaluateTactical(ctx: AIContext): AIState {
  const { view, board, tick } = ctx;
  const hall = findFirstBuilding(view, 'townhall') ?? view.buildings[0] ?? null;
  const army = combatUnits(view);
  const armyCount = army.length;
  const hpRatio = averageHpRatio(army);
  const ownStrength = totalStrength(ctx, army);
  const enemyStrength = totalStrength(ctx, view.enemies);

  updateAttackPoint(ctx, army, hall);

  const previous = board.state;
  const atCap = armyCount >= board.profile.armyCap;
  const threat = hall !== null ? nearestThreat(view, hall) : null;
  const ratio = attackForceRatio(board.profile);
  const readyToMarch =
    armyCount >= board.profile.incursionMinimum && hpRatio >= board.profile.retreatHpRatio;

  let next: AIState;
  if (armyCount === 0) {
    // Sem exército (ou só em treino) não há o que decidir além de economia.
    next = 'economy';
  } else if (threat) {
    // Requisito 7: ameaça perto da base tem prioridade sobre qualquer marcha.
    next = 'defend';
  } else if (
    (previous === 'attack' || previous === 'defend') &&
    hpRatio < board.profile.retreatHpRatio
  ) {
    // Requisito 6: grupo desgastado volta para casa; economia na próxima decisão.
    next = 'retreat';
  } else if (previous === 'retreat') {
    next = 'economy';
  } else if (
    readyToMarch ||
    atCap ||
    (enemyStrength > 0 && ownStrength >= enemyStrength * ratio)
  ) {
    next = 'attack';
  } else if (shouldExpand(ctx)) {
    next = 'expand';
  } else {
    next = 'economy';
  }

  if (next !== board.state) {
    board.state = next;
    board.stateSinceTick = tick;
  }
  return next;
}

/** Emite os comandos da fase atual; não decide transição (isso é `evaluateTactical`). */
export function executeTactical(ctx: AIContext): void {
  const army = combatUnits(ctx.view);
  if (army.length === 0) return;
  const ids = army.map((unit) => unit.id);
  const hall = findFirstBuilding(ctx.view, 'townhall') ?? ctx.view.buildings[0] ?? null;

  switch (ctx.board.state) {
    case 'defend': {
      if (!hall) return;
      const threat = nearestThreat(ctx.view, hall);
      if (threat) {
        ctx.emit({ type: 'attack', entities: ids, targetEntity: threat.id });
      } else {
        holdArmy(ctx, army, hall);
      }
      return;
    }
    case 'attack': {
      const from = centroid(army) ?? (hall ? { x: hall.x, z: hall.z } : mapCenter(ctx.view));
      const target = pickVisibleTarget(ctx.view, from);
      if (target) {
        ctx.emit({ type: 'attack', entities: ids, targetEntity: target.id });
      } else if (ctx.board.attackPoint) {
        emitSpreadMove(ctx, army, ctx.board.attackPoint, 'attackMove');
      }
      return;
    }
    case 'retreat': {
      if (!hall) return;
      const point = retreatPoint(ctx, hall);
      if (!point) return;
      emitSpreadMove(ctx, army, point, 'move');
      return;
    }
    default: {
      if (hall) holdArmy(ctx, army, hall);
    }
  }
}

function combatUnits(view: FactionView): KnownUnit[] {
  return view.units
    .filter((unit) => unit.kind !== 'worker')
    .slice()
    .sort((a, b) => a.id - b.id);
}

function totalStrength(ctx: AIContext, units: readonly KnownUnit[]): number {
  let total = 0;
  for (const unit of units) {
    const def = ctx.rules.units[unit.kind];
    total += unit.hp * def.attack;
  }
  return total;
}

function averageHpRatio(units: readonly KnownUnit[]): number {
  let hp = 0;
  let maxHp = 0;
  for (const unit of units) {
    hp += unit.hp;
    maxHp += unit.maxHp;
  }
  return maxHp > 0 ? hp / maxHp : 0;
}

function updateAttackPoint(ctx: AIContext, army: readonly KnownUnit[], hall: KnownBuilding | null): void {
  const positionedFrom = centroid(army) ?? (hall ? { x: hall.x, z: hall.z } : mapCenter(ctx.view));

  // Base vista vira memória: mesmo fora da visão atual, é alvo legítimo de marcha.
  const base = nearestEnemyBuilding(ctx.view, positionedFrom);
  if (base) ctx.board.knownEnemyBase = { x: base.x, z: base.z };
  if (ctx.board.knownEnemyBase) {
    ctx.board.attackPoint = ctx.board.knownEnemyBase;
    return;
  }

  const frontier = frontierPoint(ctx, hall);
  if (frontier) ctx.board.attackPoint = frontier;
}

/** Prefere a prefeitura inimiga; sem ela, qualquer construção inimiga vista. */
function nearestEnemyBuilding(view: FactionView, from: Vec2): KnownBuilding | null {
  const halls = view.enemyBuildings.filter((building) => building.kind === 'townhall');
  return nearest(halls.length > 0 ? halls : view.enemyBuildings, from);
}

/**
 * Fronteira da área já explorada, no mesmo componente andável da base: célula
 * vista e andável vizinha de célula ainda não vista, o mais longe possível da
 * própria base e, em empate, rumo ao centro do mapa (direção da base inimiga).
 */
function frontierPoint(ctx: AIContext, hall: KnownBuilding | null): Vec2 | null {
  const { view, nav } = ctx;
  const cells = view.mapSize;
  const cellSize = view.cellSize;
  const center = (cells * cellSize) / 2;
  const origin = hall ?? mapCenter(view);
  const best: FrontierCell[] = [];

  for (let cz = 0; cz < cells; cz++) {
    for (let cx = 0; cx < cells; cx++) {
      if (!view.isExplored(cx, cz)) continue;
      if (!nav.isWalkable(cx, cz)) continue;
      if (!isFrontier(view, cx, cz)) continue;
      const wx = (cx + 0.5) * cellSize;
      const wz = (cz + 0.5) * cellSize;
      const dx = wx - origin.x;
      const dz = wz - origin.z;
      const cdx = wx - center;
      const cdz = wz - center;
      const score = dx * dx + dz * dz - FRONTIER_CENTER_BIAS * (cdx * cdx + cdz * cdz);
      considerFrontier(best, { cx, cz, score });
    }
  }

  // O centro da prefeitura está bloqueado: A* só sai de uma célula andável vizinha.
  const start = findOpenPoint(nav, origin.x, origin.z);
  if (!start) return null;
  for (const candidate of best) {
    const point = nav.cellToWorld(candidate.cx, candidate.cz);
    if (nav.findPath(start, point)) return point;
  }
  return null;
}

function isFrontier(view: FactionView, cx: number, cz: number): boolean {
  return (
    !view.isExplored(cx + 1, cz) ||
    !view.isExplored(cx - 1, cz) ||
    !view.isExplored(cx, cz + 1) ||
    !view.isExplored(cx, cz - 1)
  );
}

function considerFrontier(best: FrontierCell[], candidate: FrontierCell): void {
  if (best.length === FRONTIER_KEEP && candidate.score <= best[best.length - 1].score) return;
  let index = best.length;
  while (index > 0 && candidate.score > best[index - 1].score) index -= 1;
  best.splice(index, 0, candidate);
  if (best.length > FRONTIER_KEEP) best.pop();
}

/** Prefere townhall inimigo, depois qualquer construção, depois a unidade mais próxima. */
function pickVisibleTarget(
  view: FactionView,
  from: Vec2,
): KnownUnit | KnownBuilding | null {
  const halls = view.enemyBuildings.filter((building) => building.kind === 'townhall');
  const buildings = halls.length > 0 ? halls : view.enemyBuildings;
  const building = nearest(buildings, from);
  if (building) return building;
  return nearest(view.enemies, from);
}

/** Unidade inimiga visível dentro do raio de ameaça da base (requisito 7). */
function nearestThreat(view: FactionView, hall: Vec2): KnownUnit | null {
  const radius = THREAT_RADIUS_CELLS * view.cellSize;
  const radiusSq = radius * radius;
  let best: KnownUnit | null = null;
  for (const unit of view.enemies) {
    const distance = distanceSq(unit, hall);
    if (distance > radiusSq) continue;
    if (
      best === null ||
      distance < distanceSq(best, hall) ||
      (distance === distanceSq(best, hall) && unit.id < best.id)
    ) {
      best = unit;
    }
  }
  return best;
}

function nearest<T extends Vec2 & { id: EntityId }>(
  items: readonly T[],
  from: Vec2,
): T | null {
  let best: T | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const item of items) {
    const distance = distanceSq(item, from);
    if (distance < bestDistance || (distance === bestDistance && (best === null || item.id < best.id))) {
      bestDistance = distance;
      best = item;
    }
  }
  return best;
}

/** Sem ordem tática, o exército espera junto à base — não no meio do mapa. */
function holdArmy(
  ctx: AIContext,
  army: readonly KnownUnit[],
  hall: KnownBuilding,
): void {
  const idle = army.filter((unit) => unit.orderType === 'idle');
  if (idle.length === 0) return;
  const point = retreatPoint(ctx, hall);
  if (!point) return;
  emitSpreadMove(ctx, idle, point, 'move');
}

/**
 * Um destino por unidade em anel ao redor do objetivo. Unidades com destino
 * idêntico travam na separação do movimento (cada empurrão anula o passo).
 */
function emitSpreadMove(
  ctx: AIContext,
  units: readonly KnownUnit[],
  point: Vec2,
  type: 'move' | 'attackMove',
): void {
  const radius = FORMATION_RADIUS_CELLS * ctx.view.cellSize;
  units.forEach((unit, index) => {
    const angle = (index / units.length) * Math.PI * 2;
    const spot = findOpenPoint(
      ctx.nav,
      point.x + Math.cos(angle) * radius,
      point.z + Math.sin(angle) * radius,
    );
    if (!spot) return;
    if (!ctx.nav.findPath({ x: unit.x, z: unit.z }, spot)) return;
    ctx.emit({ type, entities: [unit.id], targetX: spot.x, targetZ: spot.z });
  });
}

function retreatPoint(ctx: AIContext, hall: KnownBuilding): Vec2 | null {
  const center = mapCenter(ctx.view);
  const dx = hall.x - center.x;
  const dz = hall.z - center.z;
  const length = Math.sqrt(dx * dx + dz * dz);
  const distance = RETREAT_DISTANCE_CELLS * ctx.view.cellSize;
  if (length < 1e-6) return findOpenPoint(ctx.nav, hall.x, hall.z + distance);
  return findOpenPoint(
    ctx.nav,
    hall.x + (dx / length) * distance,
    hall.z + (dz / length) * distance,
  );
}

function findOpenPoint(nav: AIContext['nav'], x: number, z: number): Vec2 | null {
  const start = nav.worldToCell(x, z);
  for (let ring = 0; ring <= OPEN_POINT_RINGS; ring++) {
    for (let cz = start.cz - ring; cz <= start.cz + ring; cz++) {
      for (let cx = start.cx - ring; cx <= start.cx + ring; cx++) {
        const onRing = Math.max(Math.abs(cx - start.cx), Math.abs(cz - start.cz)) === ring;
        if (!onRing) continue;
        if (nav.isWalkable(cx, cz)) return nav.cellToWorld(cx, cz);
      }
    }
  }
  return null;
}

function mapCenter(view: FactionView): Vec2 {
  const half = (view.mapSize * view.cellSize) / 2;
  return { x: half, z: half };
}

function shouldExpand(ctx: AIContext): boolean {
  const { view, tick } = ctx;
  if (findBuildings(view, 'townhall', true).length >= 2) return false;
  const workers = view.units.reduce((total, unit) => total + (unit.kind === 'worker' ? 1 : 0), 0);
  return (
    tick > EXPANSION_MIN_TICK &&
    workers >= EXPANSION_MIN_WORKERS &&
    view.self.wood >= EXPANSION_MIN_WOOD &&
    view.self.gold >= EXPANSION_MIN_GOLD &&
    view.self.stone >= EXPANSION_MIN_STONE
  );
}

function centroid(units: readonly KnownUnit[]): Vec2 | null {
  if (units.length === 0) return null;
  let x = 0;
  let z = 0;
  for (const unit of units) {
    x += unit.x;
    z += unit.z;
  }
  return { x: x / units.length, z: z / units.length };
}
