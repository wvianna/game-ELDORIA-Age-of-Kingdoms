import type { BuildingKind, EntityId, PlayerId, Vec2 } from '@/core/Types';
import { canAfford, refund, spend } from '@/core/GameState';
import type { GameState } from '@/core/GameState';
import { createBuilding, removeBuilding } from '@/entities/EntityStore';
import type { System, SystemContext } from './index';

/** Reembolso ao cancelar uma obra em andamento. */
const CANCEL_REFUND = 0.75;

export interface SystemResult {
  readonly ok: boolean;
  readonly reason?: string;
}

/**
 * Inicia uma obra: valida o footprint inteiro (dentro do mapa, andável e livre),
 * cobra o custo, cria a construção incompleta (bloqueando o grid) e atribui
 * ordem `build` aos trabalhadores. Construção concluída continua bloqueando.
 */
export function tryStartConstruction(
  ctx: SystemContext,
  playerId: PlayerId,
  workers: readonly EntityId[],
  kind: BuildingKind,
  x: number,
  z: number,
): SystemResult {
  const { state, rules } = ctx;
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) return { ok: false, reason: 'jogador inexistente' };

  const def = rules.buildings[kind];
  const nav = state.navigation;
  const footprint = def.footprint;
  const cellX = Math.floor(x / nav.cellSize);
  const cellZ = Math.floor(z / nav.cellSize);

  if (cellX < 0 || cellZ < 0 || cellX + footprint > nav.width || cellZ + footprint > nav.height) {
    return { ok: false, reason: 'fora do mapa' };
  }
  for (let cz = cellZ; cz < cellZ + footprint; cz++) {
    for (let cx = cellX; cx < cellX + footprint; cx++) {
      if (!nav.isWalkable(cx, cz)) {
        return { ok: false, reason: 'terreno ocupado ou bloqueado' };
      }
    }
  }

  const builders: EntityId[] = [];
  for (const id of workers) {
    const unit = state.units.get(id);
    if (!unit || unit.player !== playerId || !rules.units[unit.kind].canBuild) {
      return { ok: false, reason: 'trabalhador inválido' };
    }
    builders.push(id);
  }
  if (builders.length === 0) return { ok: false, reason: 'sem trabalhadores' };

  if (!canAfford(player, def.cost)) {
    return { ok: false, reason: 'recursos insuficientes' };
  }
  spend(player, def.cost);

  const building = createBuilding(state, rules, playerId, kind, cellX, cellZ, false);
  const workPoint = adjacentWorkPoint(ctx.state, cellX, cellZ, footprint);

  for (const id of builders) {
    const unit = state.units.get(id);
    if (!unit) continue;
    unit.order = { type: 'build', building: building.id };
    unit.path = workPoint
      ? nav.findPath({ x: unit.x, z: unit.z }, workPoint)
      : null;
    unit.pathIndex = 0;
  }

  return { ok: true };
}

/** Cancela obra: remove, desbloqueia o grid e devolve 75% do custo (arredondado para baixo). */
export function cancelConstruction(
  ctx: SystemContext,
  playerId: PlayerId,
  buildingId: EntityId,
): SystemResult {
  const { state, rules, events } = ctx;
  const player = state.players.find((candidate) => candidate.id === playerId);
  const building = state.buildings.get(buildingId);
  if (!player) return { ok: false, reason: 'jogador inexistente' };
  if (!building || building.player !== playerId) {
    return { ok: false, reason: 'construção inválida' };
  }

  const cost = rules.buildings[building.kind].cost;
  refund(player, {
    gold: Math.floor(cost.gold * CANCEL_REFUND),
    wood: Math.floor(cost.wood * CANCEL_REFUND),
    stone: Math.floor(cost.stone * CANCEL_REFUND),
    food: Math.floor(cost.food * CANCEL_REFUND),
  });

  for (const unit of state.units.values()) {
    if (unit.order.type === 'build' && unit.order.building === buildingId) {
      unit.order = { type: 'idle' };
      unit.path = null;
      unit.pathIndex = 0;
    }
  }

  removeBuilding(state, buildingId);
  events.push({ type: 'buildingCancelled', entity: buildingId });
  return { ok: true };
}

/** Avança `progress` por trabalhador com ordem `build`; conclui em 1. */
export class ConstructionSystem implements System {
  readonly name = 'construction';

  update(ctx: SystemContext, dt: number): void {
    const { state, rules, events } = ctx;

    for (const building of state.buildings.values()) {
      if (building.complete) continue;

      let builders = 0;
      for (const unit of state.units.values()) {
        if (unit.player !== building.player) continue;
        if (unit.order.type !== 'build' || unit.order.building !== building.id) continue;
        if (!rules.units[unit.kind].canBuild) continue;
        builders += 1;
      }
      if (builders === 0) continue;

      const buildTime = rules.buildings[building.kind].buildTime;
      if (buildTime > 0) {
        building.progress = Math.min(1, building.progress + (builders * dt) / buildTime);
      } else {
        building.progress = 1;
      }

      if (building.progress >= 1) {
        building.complete = true;
        building.progress = 1;
        events.push({ type: 'buildingComplete', entity: building.id, kind: building.kind });

        for (const unit of state.units.values()) {
          if (unit.order.type === 'build' && unit.order.building === building.id) {
            unit.order = { type: 'idle' };
            unit.path = null;
            unit.pathIndex = 0;
          }
        }
      }
    }
  }
}

/** Ponto andável imediatamente fora do footprint, para o trabalhador se aproximar. */
function adjacentWorkPoint(state: GameState, cellX: number, cellZ: number, footprint: number): Vec2 | null {
  const nav = state.navigation;
  const ring = 2;
  for (let cz = cellZ - ring; cz < cellZ + footprint + ring; cz++) {
    for (let cx = cellX - ring; cx < cellX + footprint + ring; cx++) {
      const inside = cx >= cellX && cx < cellX + footprint && cz >= cellZ && cz < cellZ + footprint;
      if (inside) continue;
      if (nav.isWalkable(cx, cz)) return nav.cellToWorld(cx, cz);
    }
  }
  return null;
}
