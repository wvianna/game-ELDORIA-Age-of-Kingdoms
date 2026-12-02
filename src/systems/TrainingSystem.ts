import { POPULATION_CAP_HARD } from '@/core/Definitions';
import { canAfford, refund, spend } from '@/core/GameState';
import type { BuildingState, UnitState } from '@/core/GameState';
import type { EntityId, PlayerId, UnitKind, Vec2 } from '@/core/Types';
import { createUnit, findSpawnCell } from '@/entities/EntityStore';
import type { System, SystemContext } from './index';
import type { SystemResult } from './ConstructionSystem';

/**
 * Enfileira treino: valida que a construção concluída treina o tipo, que há
 * população disponível (unidades vivas + já enfileiradas) e que o custo cabe.
 * O custo é debitado no enfileiramento; cancelar o item da frente devolve integral.
 */
export function tryStartTraining(
  ctx: SystemContext,
  playerId: PlayerId,
  buildingId: EntityId,
  kind: UnitKind,
): SystemResult {
  const { state, rules } = ctx;
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) return { ok: false, reason: 'jogador inexistente' };

  const building = state.buildings.get(buildingId);
  if (!building || building.player !== playerId) {
    return { ok: false, reason: 'construção inválida' };
  }
  if (!building.complete) return { ok: false, reason: 'construção em andamento' };

  const buildingDef = rules.buildings[building.kind];
  if (!buildingDef.trains || !buildingDef.trains.includes(kind)) {
    return { ok: false, reason: 'construção não treina esta unidade' };
  }

  const unitDef = rules.units[kind];
  if (!canAfford(player, unitDef.cost)) {
    return { ok: false, reason: 'recursos insuficientes' };
  }

  if (!hasPopulationRoom(ctx, playerId, unitDef.population)) {
    return { ok: false, reason: 'limite populacional' };
  }

  spend(player, unitDef.cost);
  building.trainQueue.push({ kind, remaining: unitDef.trainTime, total: unitDef.trainTime });
  return { ok: true };
}

/** Cancela o item da frente da fila e devolve o custo integral. */
export function cancelTraining(
  ctx: SystemContext,
  playerId: PlayerId,
  buildingId: EntityId,
): SystemResult {
  const { state, rules } = ctx;
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) return { ok: false, reason: 'jogador inexistente' };

  const building = state.buildings.get(buildingId);
  if (!building || building.player !== playerId) {
    return { ok: false, reason: 'construção inválida' };
  }
  const item = building.trainQueue[0];
  if (!item) return { ok: false, reason: 'fila vazia' };

  refund(player, rules.units[item.kind].cost);
  building.trainQueue.shift();
  return { ok: true };
}

export class TrainingSystem implements System {
  readonly name = 'training';

  update(ctx: SystemContext, dt: number): void {
    const { state, rules, events } = ctx;

    for (const building of state.buildings.values()) {
      if (!building.complete) continue;
      const item = building.trainQueue[0];
      if (!item) continue;

      item.remaining -= dt;
      if (item.remaining > 0) continue;

      const spot = findSpawnCell(state, building);
      const unit = createUnit(state, rules, building.player, item.kind, spot.x, spot.z);
      applyRally(state, building, unit);

      building.trainQueue.shift();
      events.push({ type: 'entitySpawned', entity: unit.id, player: unit.player });
      events.push({ type: 'unitTrained', entity: unit.id, kind: item.kind, player: unit.player });
    }
  }
}

function hasPopulationRoom(ctx: SystemContext, playerId: PlayerId, incoming: number): boolean {
  const { state, rules } = ctx;
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) return false;

  let used = 0;
  for (const unit of state.units.values()) {
    if (unit.player === playerId) used += rules.units[unit.kind].population;
  }
  let queued = 0;
  for (const building of state.buildings.values()) {
    if (building.player !== playerId) continue;
    for (const item of building.trainQueue) {
      queued += rules.units[item.kind].population;
    }
  }
  const cap = Math.min(POPULATION_CAP_HARD, player.populationCap);
  return used + queued + incoming <= cap;
}

/** Rally point: unidade nova caminha até lá; sem caminho, fica parada onde nasceu. */
function applyRally(state: SystemContext['state'], building: BuildingState, unit: UnitState): void {
  const dx = building.rallyX - unit.x;
  const dz = building.rallyZ - unit.z;
  if (dx * dx + dz * dz < 0.25) {
    unit.order = { type: 'idle' };
    return;
  }
  const rally: Vec2 = { x: building.rallyX, z: building.rallyZ };
  const path = state.navigation.findPath({ x: unit.x, z: unit.z }, rally);
  if (path && path.length > 0) {
    unit.order = { type: 'move', x: rally.x, z: rally.z };
    unit.path = path;
    unit.pathIndex = 0;
  } else {
    unit.order = { type: 'idle' };
  }
}
