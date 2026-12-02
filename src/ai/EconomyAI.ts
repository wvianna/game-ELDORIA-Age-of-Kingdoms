import { POPULATION_CAP_HARD, type GameRules } from '@/core/Definitions';
import type { BuildingKind, UnitKind, Vec2 } from '@/core/Types';
import type { ResourceKind } from '@/core/WorldData';
import {
  canAffordView,
  findBuildings,
  findFirstBuilding,
  hasPopulationRoom,
  queuedCombatCount,
  queuedCount,
  type AIContext,
  type DifficultyProfile,
} from './Blackboard';
import { distanceSq, type KnownResource, type KnownUnit } from './perception';

const MAX_WORKERS = 12;
const BASE_WORKERS = 4;
/** Um trabalhador novo a cada 1800 ticks (1 minuto de simulação). */
const WORKER_TICK_STEP = 1800;
const MAX_FARMS = 4;
const BUILD_SEARCH_RINGS = 12;
/** Distância (em células) acima da qual vale a pena aproximar o ponto de entrega. */
const FAR_FROM_BASE_CELLS = 15;
const HOUSE_SAFETY_MARGIN = 2;
/** Unidades militares (vivas + em fila) antes de abrir a segunda construção militar. */
const ARMY_BEFORE_SECOND_BUILDING = 3;
/** Unidades de linha cujo custo de ouro fica intocado antes de qualquer obra paga. */
const RESERVED_LINE_UNITS = 2;
/** Recursos que travam o exército se nunca forem encontrados. */
const SCOUT_KINDS: readonly ResourceKind[] = ['gold', 'stone'];
/** Batedores simultâneos: um por direção enquanto falta recurso crítico. */
const MAX_SCOUTS = 2;
/** Varredura em leque do batedor, em células — cobre a janela de recurso do gerador. */
const SCOUT_RADIUS_CELLS = 40;
const SCOUT_MIN_RADIUS_CELLS = 16;
const SCOUT_RADIUS_STEP = 4;
const SCOUT_SLOTS = 16;
const SCOUT_SEARCH_RINGS = 6;
/** Acima disso, mandar mais um coletor ao mesmo nó só gera empurra-empurra. */
const MAX_GATHERERS_PER_NODE = 1;

/** Estoque mínimo desejado de cada recurso antes de investir em outro. */
const RESOURCE_THRESHOLDS: Readonly<Record<ResourceKind, number>> = {
  wood: 150,
  gold: 100,
  food: 100,
  stone: 80,
};

/** Prioridade declarada no requisito: madeira → ouro → alimento → pedra. */
const RESOURCE_PRIORITY: readonly ResourceKind[] = ['wood', 'gold', 'food', 'stone'];

const MILITARY_BUILDING_ORDER: readonly BuildingKind[] = ['barracks', 'archery', 'stable', 'temple'];

interface BuildCandidate {
  readonly kind: BuildingKind;
  readonly anchor: Vec2;
}

/**
 * Camada econômica: trabalhadores ociosos, reposição de trabalhadores e uma
 * obra por decisão. Toda obra passa por `navigation.isWalkable` antes de virar
 * comando, então uma célula bloqueada nunca recebe `build`.
 */
export function runEconomy(ctx: AIContext): void {
  manageConstruction(ctx);
  manageWorkerTraining(ctx);
  assignWorkers(ctx);
}

function manageWorkerTraining(ctx: AIContext): void {
  const { view, rules, tick, board } = ctx;
  const target = Math.min(MAX_WORKERS, BASE_WORKERS + Math.floor(tick / WORKER_TICK_STEP));
  const alive = view.units.reduce((total, unit) => total + (unit.kind === 'worker' ? 1 : 0), 0);
  if (alive + queuedCount(view, 'worker') >= target) return;

  const hall = findFirstBuilding(view, 'townhall');
  if (!hall) return;
  if (hall.trainQueue.length > 0) return;
  // Trabalhador nunca consome o ouro que o exército reservou.
  const reserve = reservedGold(view, rules, board.profile, militaryCount(view));
  if (view.self.gold < rules.units.worker.cost.gold + reserve) return;
  if (!canAffordView(view, rules.units.worker.cost)) return;
  if (!hasPopulationRoom(view, rules, rules.units.worker.population)) return;

  ctx.emit({ type: 'train', entities: [hall.id], kind: 'worker' });
}

/**
 * Distribuição de trabalho em três passos: batedor de recurso crítico, ociosos
 * por déficit e remanejamento do excedente para um recurso abaixo do alvo.
 * Explorar não depende de "não conheço nenhum nó".
 */
function assignWorkers(ctx: AIContext): void {
  const { view, board } = ctx;
  const workers = view.units
    .filter((unit) => unit.kind === 'worker')
    .sort((a, b) => a.id - b.id);
  const resources = reachableResources(ctx);
  const assigned: Record<ResourceKind, number> = { gold: 0, wood: 0, stone: 0, food: 0 };
  const load = new Map<number, number>();
  for (const worker of workers) {
    if (worker.gatherKind) assigned[worker.gatherKind] += 1;
    if (worker.gatherNode !== null) load.set(worker.gatherNode, (load.get(worker.gatherNode) ?? 0) + 1);
  }

  scoutMissingResources(ctx, workers, resources);
  const desired = desiredWorkers(ctx, resources, workers.length);

  for (const worker of workers) {
    if (worker.orderType !== 'idle' || board.reservedWorkers.has(worker.id)) continue;
    const node = pickNode(resources, desired, assigned, worker, load);
    if (!node) {
      if (scout(ctx, worker, board.scoutSlot++)) board.reservedWorkers.add(worker.id);
      continue;
    }
    assigned[node.kind] += 1;
    load.set(node.id, (load.get(node.id) ?? 0) + 1);
    ctx.emit({ type: 'gather', entities: [worker.id], targetEntity: node.id });
  }

  reassignExcess(ctx, workers, assigned, desired, resources, load);
}

/**
 * Alvo de trabalhadores por recurso derivado do déficit de estoque: o recurso
 * que mais falta (ex.: ouro em 20) concentra os trabalhadores; estoque no teto
 * mantém apenas 1. Sem alvo fixo, o excedente real aparece e pode ser movido.
 */
function desiredWorkers(
  ctx: AIContext,
  resources: readonly KnownResource[],
  total: number,
): Record<ResourceKind, number> {
  const desired: Record<ResourceKind, number> = { gold: 0, wood: 0, stone: 0, food: 0 };
  const missing: Record<ResourceKind, number> = { gold: 0, wood: 0, stone: 0, food: 0 };
  for (const kind of RESOURCE_PRIORITY) {
    const node = resources.find((candidate) => candidate.kind === kind && candidate.remaining > 0);
    if (!node) continue;
    missing[kind] = Math.max(1, RESOURCE_THRESHOLDS[kind] - ctx.view.self[kind]);
  }
  for (let index = 0; index < total; index++) {
    let best: ResourceKind = RESOURCE_PRIORITY[0];
    let bestScore = -1;
    for (const kind of RESOURCE_PRIORITY) {
      const score = missing[kind] / (desired[kind] + 1);
      if (score > bestScore + 1e-9) {
        bestScore = score;
        best = kind;
      }
    }
    if (bestScore <= 0) break;
    desired[best] += 1;
  }
  return desired;
}

/**
 * Nó para o próximo trabalhador: percorre os recursos da maior para a menor
 * lacuna e usa o primeiro com nó livre — lotar o nó vizinho de pedra enquanto
 * falta ouro é desperdício.
 */
function pickNode(
  resources: readonly KnownResource[],
  desired: Readonly<Record<ResourceKind, number>>,
  assigned: Readonly<Record<ResourceKind, number>>,
  from: Vec2,
  load: ReadonlyMap<number, number>,
): KnownResource | null {
  const kinds = RESOURCE_PRIORITY.slice().sort(
    (a, b) => desired[b] - assigned[b] - (desired[a] - assigned[a]),
  );
  for (const kind of kinds) {
    const node = selectNode(resources, kind, from, load);
    if (node) return node;
  }
  return selectNode(resources, null, from, load, true);
}

/**
 * Nós conhecidos que estão no mesmo componente andável da base. O gerador
 * pode revelar ouro numa bolha cercada por montanha; mandar trabalhador para lá
 * travaria a economia, então a busca por componente é obrigatória.
 */
function reachableResources(ctx: AIContext): KnownResource[] {
  const { nav } = ctx;
  const cells = ctx.view.mapSize;
  const mask = new Uint8Array(cells * cells);
  const hall = findFirstBuilding(ctx.view, 'townhall');
  const start = findOpenPoint(nav, hall?.x ?? 0, hall?.z ?? 0);
  if (start) {
    const cell = nav.worldToCell(start.x, start.z);
    const queue: number[] = [cell.cz * cells + cell.cx];
    mask[queue[0]] = 1;
    let head = 0;
    while (head < queue.length) {
      const current = queue[head++];
      const cx = current % cells;
      const cz = (current - cx) / cells;
      if (cx > 0 && mask[current - 1] === 0 && nav.isWalkable(cx - 1, cz)) {
        mask[current - 1] = 1;
        queue.push(current - 1);
      }
      if (cx < cells - 1 && mask[current + 1] === 0 && nav.isWalkable(cx + 1, cz)) {
        mask[current + 1] = 1;
        queue.push(current + 1);
      }
      if (cz > 0 && mask[current - cells] === 0 && nav.isWalkable(cx, cz - 1)) {
        mask[current - cells] = 1;
        queue.push(current - cells);
      }
      if (cz < cells - 1 && mask[current + cells] === 0 && nav.isWalkable(cx, cz + 1)) {
        mask[current + cells] = 1;
        queue.push(current + cells);
      }
    }
  }
  return ctx.view.resources.filter((node) => {
    const cell = nav.worldToCell(node.x, node.z);
    return mask[cell.cz * cells + cell.cx] === 1;
  });
}

/** Ouro/pedra sem nó alcançável conhecido: manda batedores, mesmo havendo madeira perto. */
function scoutMissingResources(
  ctx: AIContext,
  workers: readonly KnownUnit[],
  resources: readonly KnownResource[],
): void {
  const { board } = ctx;
  if (!needsScouting(ctx, resources)) return;

  let scouting = 0;
  for (const worker of workers) {
    if (worker.orderType === 'move' || worker.orderType === 'attackMove') scouting += 1;
  }
  for (let i = scouting; i < MAX_SCOUTS; i++) {
    const worker = pickScout(ctx, workers, board.reservedWorkers);
    if (!worker) return;
    if (!scout(ctx, worker, board.scoutSlot++)) continue;
    board.reservedWorkers.add(worker.id);
  }
}

/**
 * Batedor quando falta o recurso crítico OU quando o ouro já descoberto não
 * sustenta as próximas unidades: só um nó perto da base esgotaria a economia.
 */
function needsScouting(ctx: AIContext, resources: readonly KnownResource[]): boolean {
  const { view, rules, board } = ctx;
  if (
    SCOUT_KINDS.some(
      (kind) => !resources.some((node) => node.kind === kind && node.remaining > 0),
    )
  ) {
    return true;
  }
  const knownGold = resources.reduce(
    (total, node) => total + (node.kind === 'gold' ? node.remaining : 0),
    0,
  );
  const lineGold = rules.units[primaryUnit(board.profile)].cost.gold;
  return knownGold < RESERVED_LINE_UNITS * lineGold;
}

/** Ocioso primeiro; depois o coletor do recurso mais abundante (nunca o de ouro). */
function pickScout(
  ctx: AIContext,
  workers: readonly KnownUnit[],
  reserved: ReadonlySet<number>,
): KnownUnit | null {
  let best: KnownUnit | null = null;
  let bestStock = Number.NEGATIVE_INFINITY;
  for (const worker of workers) {
    if (reserved.has(worker.id)) continue;
    if (worker.orderType === 'move' || worker.orderType === 'attackMove') continue;
    if (worker.orderType === 'idle') return worker;
    const kind = worker.gatherKind;
    if (!kind || kind === 'gold') continue;
    const stock = ctx.view.self[kind];
    if (stock > bestStock) {
      best = worker;
      bestStock = stock;
    }
  }
  return best;
}

/** Recurso abaixo do alvo com nó conhecido recebe trabalhador excedente (não só o ocioso). */
function reassignExcess(
  ctx: AIContext,
  workers: readonly KnownUnit[],
  assigned: Record<ResourceKind, number>,
  desired: Readonly<Record<ResourceKind, number>>,
  resources: readonly KnownResource[],
  load: Map<number, number>,
): void {
  const { view, board } = ctx;
  const hall = findFirstBuilding(view, 'townhall');
  const from: Vec2 = hall ?? { x: 0, z: 0 };
  for (const kind of RESOURCE_PRIORITY) {
    while (assigned[kind] < desired[kind]) {
      const node = selectNode(resources, kind, from, load);
      if (!node) break;
      const donor = surplusWorker(workers, assigned, desired, kind, board.reservedWorkers);
      if (!donor || !donor.gatherKind) break;
      board.reservedWorkers.add(donor.id);
      assigned[donor.gatherKind] -= 1;
      assigned[kind] += 1;
      if (donor.gatherNode !== null) {
        load.set(donor.gatherNode, Math.max(0, (load.get(donor.gatherNode) ?? 0) - 1));
      }
      load.set(node.id, (load.get(node.id) ?? 0) + 1);
      ctx.emit({ type: 'gather', entities: [donor.id], targetEntity: node.id });
    }
  }
}

/** Coletor de um recurso acima do alvo (nunca construtor nem batedor). */
function surplusWorker(
  workers: readonly KnownUnit[],
  assigned: Readonly<Record<ResourceKind, number>>,
  desired: Readonly<Record<ResourceKind, number>>,
  targetKind: ResourceKind,
  reserved: ReadonlySet<number>,
): KnownUnit | null {
  let best: KnownUnit | null = null;
  let bestSurplus = 0;
  for (const worker of workers) {
    if (reserved.has(worker.id) || worker.orderType !== 'gather') continue;
    const kind = worker.gatherKind;
    if (!kind || kind === targetKind) continue;
    const surplus = assigned[kind] - desired[kind];
    if (surplus <= 0 || surplus <= bestSurplus) continue;
    best = worker;
    bestSurplus = surplus;
  }
  return best;
}

/** Leque de varredura: para na primeira célula ainda não vista do mesmo componente. */
function scout(ctx: AIContext, worker: KnownUnit, slot: number): boolean {
  const hall = findFirstBuilding(ctx.view, 'townhall');
  if (!hall) return false;
  const target = scoutTarget(ctx, hall, worker, slot);
  if (!target) return false;
  ctx.emit({ type: 'move', entities: [worker.id], targetX: target.x, targetZ: target.z });
  return true;
}

function scoutTarget(
  ctx: AIContext,
  hall: Vec2,
  worker: KnownUnit,
  slot: number,
): Vec2 | null {
  const angle = ((slot % SCOUT_SLOTS) / SCOUT_SLOTS) * Math.PI * 2 + ctx.player * 0.37;
  const dx = Math.cos(angle);
  const dz = Math.sin(angle);
  const cellSize = ctx.view.cellSize;
  for (
    let radius = SCOUT_RADIUS_CELLS;
    radius >= SCOUT_MIN_RADIUS_CELLS;
    radius -= SCOUT_RADIUS_STEP
  ) {
    const point = findOpenPoint(
      ctx.nav,
      hall.x + dx * radius * cellSize,
      hall.z + dz * radius * cellSize,
    );
    if (!point) continue;
    const cell = ctx.nav.worldToCell(point.x, point.z);
    if (ctx.view.isExplored(cell.cx, cell.cz)) continue;
    // Só emite se o caminho existe: `move` sem path deixaria a unidade parada.
    if (!ctx.nav.findPath({ x: worker.x, z: worker.z }, point)) continue;
    return point;
  }
  return null;
}

function findOpenPoint(nav: AIContext['nav'], x: number, z: number): Vec2 | null {
  const start = nav.worldToCell(x, z);
  for (let ring = 0; ring <= SCOUT_SEARCH_RINGS; ring++) {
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

/**
 * Nó com menos coletores primeiro (evita aglomerado que trava o movimento por
 * separação), depois o mais próximo. `load` é atualizado a cada atribuição.
 */
function selectNode(
  resources: readonly KnownResource[],
  kind: ResourceKind | null,
  from: Vec2,
  load: ReadonlyMap<number, number>,
  allowOver = false,
): KnownResource | null {
  let under: KnownResource | null = null;
  let underDistance = Number.POSITIVE_INFINITY;
  let over: KnownResource | null = null;
  let overLoad = Number.POSITIVE_INFINITY;
  let overDistance = Number.POSITIVE_INFINITY;
  for (const node of resources) {
    if (node.remaining <= 0) continue;
    if (kind !== null && node.kind !== kind) continue;
    const nodeLoad = load.get(node.id) ?? 0;
    const distance = distanceSq(node, from);
    if (nodeLoad < MAX_GATHERERS_PER_NODE) {
      if (distance < underDistance || (distance === underDistance && (under === null || node.id < under.id))) {
        under = node;
        underDistance = distance;
      }
      continue;
    }
    if (
      nodeLoad < overLoad ||
      (nodeLoad === overLoad && distance < overDistance) ||
      (nodeLoad === overLoad &&
        distance === overDistance &&
        (over === null || node.id < over.id))
    ) {
      over = node;
      overLoad = nodeLoad;
      overDistance = distance;
    }
  }
  return under ?? (allowOver ? over : null);
}

function manageConstruction(ctx: AIContext): void {
  const goal = planConstruction(ctx);
  if (!goal) return;
  const builder = pickBuilder(ctx, goal.anchor);
  if (!builder) return;
  const footprint = ctx.rules.buildings[goal.kind].footprint;
  const site = findBuildSite(ctx, goal.anchor, footprint);
  if (!site) return;
  ctx.board.reservedWorkers.add(builder.id);
  ctx.emit({
    type: 'build',
    entities: [builder.id],
    kind: goal.kind,
    targetX: site.x,
    targetZ: site.z,
  });
}

function planConstruction(ctx: AIContext): BuildCandidate | null {
  const { view, rules, board } = ctx;
  const hall = findFirstBuilding(view, 'townhall');
  if (!hall) return null;

  const candidates: BuildCandidate[] = [];
  const cap = Math.min(POPULATION_CAP_HARD, view.self.populationCap);
  // População viva: a casa entra a duas vagas do limite, sem consumir o ouro da
  // unidade seguinte que ainda está na fila.
  const population = view.self.population;
  const hasIncomplete = (kind: BuildingKind): boolean =>
    findBuildings(view, kind, true).some((building) => !building.complete);

  if (
    cap < POPULATION_CAP_HARD &&
    population >= cap - HOUSE_SAFETY_MARGIN &&
    !hasIncomplete('house')
  ) {
    candidates.push({ kind: 'house', anchor: { x: hall.x, z: hall.z } });
  }

  const military = militaryCount(view);
  const desired = desiredMilitaryBuildings(board.profile, rules);
  const barracksComplete = findBuildings(view, 'barracks').length > 0;
  for (const kind of desired) {
    if (findBuildings(view, kind, true).length > 0) continue;
    if (!militaryBuildingReady(ctx, kind, desired, military, barracksComplete)) continue;
    candidates.push({ kind, anchor: { x: hall.x, z: hall.z } });
  }

  if (
    view.self.food < RESOURCE_THRESHOLDS.food &&
    !hasIncomplete('farm') &&
    findBuildings(view, 'farm', true).length < MAX_FARMS
  ) {
    candidates.push({ kind: 'farm', anchor: { x: hall.x, z: hall.z } });
  }

  // Ouro é a moeda do exército: a mina vem antes da serraria, mas só depois de
  // o quartel já ter posto a força mínima em campo — obra cara antes disso
  // adia a primeira unidade e trava a incursão.
  if (military >= ARMY_BEFORE_SECOND_BUILDING) {
    const mine = proximityGoal(ctx, 'mine', ['gold'], hall);
    if (mine) candidates.push(mine);
    const lumbermill = proximityGoal(ctx, 'lumbermill', ['wood'], hall);
    if (lumbermill) candidates.push(lumbermill);
  }

  if (board.state === 'expand') {
    const expansion = expansionGoal(ctx, hall);
    if (expansion) candidates.push(expansion);
  }

  for (const candidate of candidates) {
    if (affordable(view, rules, board.profile, military, candidate.kind)) return candidate;
  }
  return null;
}

/** Reserva de ouro do exército: nunca gastar o que impede treinar a próxima linha. */
function reservedGold(
  view: AIContext['view'],
  rules: GameRules,
  profile: DifficultyProfile,
  military: number,
): number {
  if (military >= profile.armyCap) return 0;
  return RESERVED_LINE_UNITS * rules.units[primaryUnit(profile)].cost.gold;
}

/** Obra paga respeita a reserva do exército; `house` é a exceção pedida no requisito. */
function affordable(
  view: AIContext['view'],
  rules: GameRules,
  profile: DifficultyProfile,
  military: number,
  kind: BuildingKind,
): boolean {
  const cost = rules.buildings[kind].cost;
  if (!canAffordView(view, cost)) return false;
  if (kind === 'house') return true;
  return view.self.gold >= cost.gold + reservedGold(view, rules, profile, military);
}

function primaryUnit(profile: DifficultyProfile): UnitKind {
  let primary = profile.composition[0];
  for (const share of profile.composition) {
    if (share.weight > primary.weight) primary = share;
  }
  return primary.kind;
}

function militaryCount(view: AIContext['view']): number {
  let alive = 0;
  for (const unit of view.units) {
    if (unit.kind !== 'worker') alive += 1;
  }
  return alive + queuedCombatCount(view);
}

/** Escada do requisito: quartel → 3 unidades → arqueria → estábulo → templo. */
function militaryBuildingReady(
  ctx: AIContext,
  kind: BuildingKind,
  desired: readonly BuildingKind[],
  military: number,
  barracksComplete: boolean,
): boolean {
  if (kind === 'barracks') return true;
  if (!barracksComplete || military < ARMY_BEFORE_SECOND_BUILDING) return false;
  const index = desired.indexOf(kind);
  if (index <= 0) return true;
  return findBuildings(ctx.view, desired[index - 1]).length > 0;
}

function desiredMilitaryBuildings(profile: DifficultyProfile, rules: GameRules): BuildingKind[] {
  const needed = new Set<BuildingKind>();
  for (const share of profile.composition) {
    const building = buildingForUnit(rules, share.kind);
    if (building) needed.add(building);
  }
  return MILITARY_BUILDING_ORDER.filter((kind) => needed.has(kind));
}

function buildingForUnit(rules: GameRules, unit: UnitKind): BuildingKind | null {
  for (const kind of MILITARY_BUILDING_ORDER) {
    if (rules.buildings[kind].trains?.includes(unit)) return kind;
  }
  return null;
}

/**
 * `lumbermill`/`mine` só quando o recurso correspondente mais próximo está a
 * mais de 15 células do townhall e ainda não há ponto de entrega perto dele.
 */
function proximityGoal(
  ctx: AIContext,
  kind: 'lumbermill' | 'mine',
  resourceKinds: readonly ResourceKind[],
  hall: Vec2,
): BuildCandidate | null {
  const { view } = ctx;
  if (findBuildings(view, kind, true).some((building) => !building.complete)) return null;
  const nodes = view.resources.filter((node) => resourceKinds.includes(node.kind));
  if (nodes.length === 0) return null;

  let nearest: KnownResource | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;
  for (const node of nodes) {
    const distance = distanceSq(node, hall);
    if (distance < nearestDistance || (distance === nearestDistance && (nearest === null || node.id < nearest.id))) {
      nearestDistance = distance;
      nearest = node;
    }
  }
  if (nearest === null) return null;

  const farDistance = FAR_FROM_BASE_CELLS * view.cellSize;
  if (nearestDistance <= farDistance * farDistance) return null;

  const hasNearby = findBuildings(view, kind).some((building) =>
    nodes.some((node) => distanceSq(node, building) <= farDistance * farDistance),
  );
  if (hasNearby) return null;

  return { kind, anchor: { x: nearest.x, z: nearest.z } };
}

function expansionGoal(ctx: AIContext, hall: Vec2): BuildCandidate | null {
  const { view } = ctx;
  if (findBuildings(view, 'townhall', true).length >= 2) return null;

  const worldCenter = (view.mapSize * view.cellSize) / 2;
  let anchor: Vec2 = { x: worldCenter, z: worldCenter };
  let bestDistance = -1;
  for (const node of view.resources) {
    const distance = distanceSq(node, hall);
    if (distance > bestDistance) {
      bestDistance = distance;
      anchor = { x: node.x, z: node.z };
    }
  }
  return { kind: 'townhall', anchor };
}

function pickBuilder(ctx: AIContext, anchor: Vec2): { id: number } | null {
  const workers = ctx.view.units
    .filter((unit) => unit.kind === 'worker' && !ctx.board.reservedWorkers.has(unit.id))
    .sort((a, b) => a.id - b.id);
  const idle = workers.find((worker) => worker.orderType === 'idle');
  if (idle) return idle;

  const gatherers = workers
    .filter((worker) => worker.orderType === 'gather')
    .sort((a, b) => distanceSq(a, anchor) - distanceSq(b, anchor) || a.id - b.id);
  if (gatherers[0]) return gatherers[0];

  // Último recurso: interromper um batedor é melhor que ficar sem a obra.
  const scouts = workers
    .filter((worker) => worker.orderType === 'move')
    .sort((a, b) => distanceSq(a, anchor) - distanceSq(b, anchor) || a.id - b.id);
  return scouts[0] ?? null;
}

function findBuildSite(ctx: AIContext, anchor: Vec2, footprint: number): Vec2 | null {
  const nav = ctx.nav;
  const start = nav.worldToCell(anchor.x, anchor.z);
  // Obra nunca pode cobrir um nó de recurso: bloquear o ouro inviabiliza a mina.
  const resourceCells = new Set<number>();
  for (const node of ctx.view.resources) {
    const cell = nav.worldToCell(node.x, node.z);
    resourceCells.add(cell.cz * nav.width + cell.cx);
  }
  let candidates: { cx: number; cz: number }[] = [];

  for (let ring = 0; ring <= BUILD_SEARCH_RINGS && candidates.length === 0; ring++) {
    for (let cz = start.cz - ring; cz <= start.cz + ring; cz++) {
      for (let cx = start.cx - ring; cx <= start.cx + ring; cx++) {
        const onRing = Math.max(Math.abs(cx - start.cx), Math.abs(cz - start.cz)) === ring;
        if (!onRing) continue;
        if (footprintFree(nav, cx, cz, footprint, resourceCells)) candidates.push({ cx, cz });
      }
    }
  }

  if (candidates.length === 0) return null;
  // Entre os primeiros sites válidos, a escolha vem do PRNG da IA (determinístico).
  const pick = candidates[ctx.board.rng.int(Math.min(candidates.length, 3))];
  return nav.cellToWorld(pick.cx, pick.cz);
}

function footprintFree(
  nav: AIContext['nav'],
  cellX: number,
  cellZ: number,
  footprint: number,
  resourceCells: ReadonlySet<number>,
): boolean {
  for (let cz = cellZ; cz < cellZ + footprint; cz++) {
    for (let cx = cellX; cx < cellX + footprint; cx++) {
      if (!nav.isWalkable(cx, cz)) return false;
      if (resourceCells.has(cz * nav.width + cx)) return false;
    }
  }
  return true;
}
