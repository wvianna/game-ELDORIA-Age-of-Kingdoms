import type { BuildingState, PlayerState, ResourceNodeState, UnitState } from '@/core/GameState';
import type { ResourceKind } from '@/core/WorldData';
import { findSpawnCell } from '@/entities/EntityStore';
import type { System, SystemContext } from './index';

/**
 * Constantes de *algoritmo* de coleta (não balanceamento): capacidade da carga e
 * ritmo de extração. Custo de treino/HP/dano continuam vindo de `GameRules`.
 */
const GATHER_CAPACITY = 10;
const GATHER_RATE = 1.2; // recurso por segundo
/** Distância (mundo) para considerar a unidade no nó. */
const NODE_REACH = 1.5;
/** Folga além da borda do footprint do prédio de entrega. */
const DROP_MARGIN = 1.5;

/**
 * Ciclo do trabalhador: `toNode` → `harvest` → `toDropOff` → `toNode`.
 * O nó é decrementado no ato da coleta (fonte de verdade única) e removido ao
 * esgotar; sem nó, a ordem termina em `idle`.
 */
export class GatherSystem implements System {
  readonly name = 'gather';

  update(ctx: SystemContext, dt: number): void {
    const { state, rules } = ctx;

    for (const unit of state.units.values()) {
      const order = unit.order;
      if (order.type !== 'gather') continue;
      if (!rules.units[unit.kind].canGather) {
        unit.order = { type: 'idle' };
        continue;
      }

      const node = state.resourceNodes.get(order.node) ?? null;
      if (order.phase === 'toNode') {
        this.moveToNode(ctx, unit, node);
      } else if (order.phase === 'harvest') {
        this.harvest(ctx, unit, node, dt);
      } else {
        this.deliver(ctx, unit, node);
      }
    }
  }

  private moveToNode(ctx: SystemContext, unit: UnitState, node: ResourceNodeState | null): void {
    if (!node) {
      unit.order = { type: 'idle' };
      unit.carry = null;
      unit.path = null;
      unit.pathIndex = 0;
      return;
    }
    if (withinReach(unit, node.x, node.z, NODE_REACH)) {
      unit.order = { type: 'gather', node: node.id, phase: 'harvest' };
      unit.path = null;
      unit.pathIndex = 0;
      if (!unit.carry || unit.carry.kind !== node.kind) {
        unit.carry = { kind: node.kind, amount: 0 };
      }
      return;
    }
    if (!unit.path) {
      unit.path = ctx.state.navigation.findPath({ x: unit.x, z: unit.z }, { x: node.x, z: node.z });
      unit.pathIndex = 0;
    }
  }

  private harvest(
    ctx: SystemContext,
    unit: UnitState,
    node: ResourceNodeState | null,
    dt: number,
  ): void {
    if (!node) {
      // Nó esgotado/removido: entrega o que já carrega ou volta ao ócio.
      this.leaveHarvest(unit);
      return;
    }

    if (!unit.carry || unit.carry.kind !== node.kind) {
      unit.carry = { kind: node.kind, amount: 0 };
    }

    const room = GATHER_CAPACITY - unit.carry.amount;
    const take = Math.min(GATHER_RATE * dt, room, node.remaining);
    if (take > 0) {
      unit.carry.amount += take;
      node.remaining -= take;
    }

    if (node.remaining <= 0) {
      node.remaining = 0;
      ctx.state.resourceNodes.delete(node.id);
    }

    if (unit.carry.amount >= GATHER_CAPACITY || node.remaining <= 0) {
      unit.order = { type: 'gather', node: node.id, phase: 'toDropOff' };
      unit.path = null;
      unit.pathIndex = 0;
    }
  }

  private deliver(ctx: SystemContext, unit: UnitState, node: ResourceNodeState | null): void {
    const carry = unit.carry;
    if (!carry || carry.amount <= 0) {
      this.returnToNode(unit, node);
      return;
    }

    const building = nearestDropOff(ctx, unit, carry.kind);
    if (!building) {
      unit.order = { type: 'idle' };
      unit.path = null;
      unit.pathIndex = 0;
      return;
    }

    // O centro do prédio está bloqueado; o ponto de entrega é uma célula livre do
    // anel. Comparar contra ele evita loop em que a unidade chega e não "entra".
    const approach = findSpawnCell(ctx.state, building);
    if (!withinReach(unit, approach.x, approach.z, DROP_MARGIN)) {
      if (!unit.path) {
        unit.path = ctx.state.navigation.findPath(
          { x: unit.x, z: unit.z },
          { x: approach.x, z: approach.z },
        );
        unit.pathIndex = 0;
        if (!unit.path) {
          unit.order = { type: 'idle' };
        }
      }
      return;
    }

    const amount = carry.amount;
    const player = ctx.state.players.find((candidate) => candidate.id === unit.player);
    if (player) {
      addResource(player, carry.kind, amount);
      ctx.events.push({
        type: 'resourcesChanged',
        player: player.id,
        kind: carry.kind,
        delta: amount,
      });
    }
    unit.carry = null;
    this.returnToNode(unit, node);
  }

  private returnToNode(unit: UnitState, node: ResourceNodeState | null): void {
    if (node) {
      unit.order = { type: 'gather', node: node.id, phase: 'toNode' };
    } else {
      unit.order = { type: 'idle' };
    }
    unit.path = null;
    unit.pathIndex = 0;
  }

  private leaveHarvest(unit: UnitState): void {
    const order = unit.order;
    const nodeId = order.type === 'gather' ? order.node : -1;
    if (unit.carry && unit.carry.amount > 0 && nodeId >= 0) {
      unit.order = { type: 'gather', node: nodeId, phase: 'toDropOff' };
    } else {
      unit.order = { type: 'idle' };
      unit.carry = null;
    }
    unit.path = null;
    unit.pathIndex = 0;
  }
}

function withinReach(unit: UnitState, x: number, z: number, reach: number): boolean {
  const dx = x - unit.x;
  const dz = z - unit.z;
  return dx * dx + dz * dz <= reach * reach;
}

function nearestDropOff(
  ctx: SystemContext,
  unit: UnitState,
  kind: ResourceKind,
): BuildingState | null {
  let best: BuildingState | null = null;
  let bestSq = Infinity;
  for (const building of ctx.state.buildings.values()) {
    if (building.player !== unit.player || !building.complete) continue;
    const accepts = ctx.rules.buildings[building.kind].dropOff;
    if (!accepts || !accepts.includes(kind)) continue;
    const dx = building.x - unit.x;
    const dz = building.z - unit.z;
    const distanceSq = dx * dx + dz * dz;
    if (distanceSq < bestSq) {
      bestSq = distanceSq;
      best = building;
    }
  }
  return best;
}

function addResource(player: PlayerState, kind: ResourceKind, amount: number): void {
  switch (kind) {
    case 'gold':
      player.gold += amount;
      break;
    case 'wood':
      player.wood += amount;
      break;
    case 'stone':
      player.stone += amount;
      break;
    case 'food':
      player.food += amount;
      break;
  }
}
