import type { GameRules, UnitDefinition } from '@/core/Definitions';
import type { BuildingState, GameState, UnitState } from '@/core/GameState';
import type { EntityId } from '@/core/Types';
import { removeBuilding, removeUnit, findSpawnCell } from '@/entities/EntityStore';
import type { System, SystemContext } from './index';

/** Distância para considerar que a unidade ataqueMove chegou ao destino. */
const MOVE_ARRIVE = 0.3;

/**
 * Combate: perseguição até `range`, dano com matriz de contagem e morte.
 * Dano = `max(1, attack * counters[attackType][armorType] - armor)`.
 * Construções não atacam nesta fase (torre inclusa) — sem campo de ataque em
 * `BuildingDefinition`; registrado como pendência.
 */
export class CombatSystem implements System {
  readonly name = 'combat';

  update(ctx: SystemContext, dt: number): void {
    const { state } = ctx;

    for (const unit of state.units.values()) {
      if (unit.cooldown > 0) unit.cooldown = Math.max(0, unit.cooldown - dt);
    }

    // Ordem fixa por id: ataca em ordem determinística (Map preserva inserção).
    for (const unit of state.units.values()) {
      if (unit.order.type === 'attack') {
        this.resolveAttack(ctx, unit, unit.order.target);
      }
    }
    for (const unit of state.units.values()) {
      if (unit.order.type === 'attackMove') {
        this.resolveAttackMove(ctx, unit);
      }
    }
  }

  private resolveAttack(ctx: SystemContext, unit: UnitState, targetId: EntityId): void {
    const { state, rules, events } = ctx;
    const targetUnit = state.units.get(targetId);
    const targetBuilding = targetUnit ? undefined : state.buildings.get(targetId);
    const target = targetUnit ?? targetBuilding;
    if (!target || target.player === unit.player) {
      unit.order = { type: 'idle' };
      unit.path = null;
      unit.pathIndex = 0;
      return;
    }

    const def = rules.units[unit.kind];
    const targetRadius = targetUnit
      ? targetUnit.radius
      : (targetBuilding!.footprint * state.world.cellSize) / 2;
    const dx = target.x - unit.x;
    const dz = target.z - unit.z;
    const reach = def.range + targetRadius;

    if (dx * dx + dz * dz > reach * reach) {
      if (!unit.path) {
        const goal =
          targetBuilding !== undefined
            ? findSpawnCell(state, targetBuilding)
            : { x: target.x, z: target.z };
        unit.path = state.navigation.findPath({ x: unit.x, z: unit.z }, goal);
        unit.pathIndex = 0;
        if (!unit.path) {
          unit.order = { type: 'idle' };
        }
      }
      return;
    }

    // Em alcance: para de andar e ataca quando o cooldown zera.
    unit.path = null;
    unit.pathIndex = 0;
    if (unit.cooldown > 0) return;

    const damage = damageAgainst(rules, def, targetUnit, targetBuilding!);
    if (targetUnit) {
      targetUnit.hp -= damage;
      if (targetUnit.hp <= 0) {
        removeUnit(state, targetUnit.id);
        events.push({ type: 'entityDied', entity: targetUnit.id, player: targetUnit.player });
        unit.order = { type: 'idle' };
      }
    } else if (targetBuilding) {
      targetBuilding.hp -= damage;
      if (targetBuilding.hp <= 0) {
        removeBuilding(state, targetBuilding.id);
        events.push({ type: 'entityDied', entity: targetBuilding.id, player: targetBuilding.player });
        unit.order = { type: 'idle' };
      }
    }

    events.push({ type: 'attackLanded', attacker: unit.id, target: targetId, damage });
    unit.cooldown = def.attackCooldown;
  }

  private resolveAttackMove(ctx: SystemContext, unit: UnitState): void {
    const { state, rules } = ctx;
    const order = unit.order;
    if (order.type !== 'attackMove') return;

    const def = rules.units[unit.kind];
    const enemy = nearestEnemy(state, rules, unit, def.sight);
    if (enemy !== null) {
      unit.order = { type: 'attack', target: enemy };
      unit.path = null;
      unit.pathIndex = 0;
      return;
    }

    if (unit.path) return;

    const dx = order.x - unit.x;
    const dz = order.z - unit.z;
    if (dx * dx + dz * dz <= MOVE_ARRIVE * MOVE_ARRIVE) {
      unit.order = { type: 'idle' };
      return;
    }
    const path = state.navigation.findPath(
      { x: unit.x, z: unit.z },
      { x: order.x, z: order.z },
    );
    if (path && path.length > 0) {
      unit.path = path;
      unit.pathIndex = 0;
    } else {
      unit.order = { type: 'idle' };
    }
  }
}

function damageAgainst(
  rules: GameRules,
  attacker: UnitDefinition,
  targetUnit: UnitState | undefined,
  targetBuilding: BuildingState,
): number {
  const armorType = targetUnit
    ? rules.units[targetUnit.kind].armorType
    : rules.buildings[targetBuilding.kind].armorType;
  const armor = targetUnit
    ? rules.units[targetUnit.kind].armor
    : rules.buildings[targetBuilding.kind].armor;
  const counter = rules.counters[attacker.attackType][armorType];
  return Math.max(1, attacker.attack * counter - armor);
}

/** Inimigo mais próximo dentro do raio de visão; desempate por id via ordem de inserção. */
function nearestEnemy(
  state: GameState,
  rules: GameRules,
  unit: UnitState,
  sight: number,
): EntityId | null {
  void rules;
  let best: EntityId | null = null;
  let bestSq = sight * sight;

  for (const other of state.units.values()) {
    if (other.player === unit.player) continue;
    const dx = other.x - unit.x;
    const dz = other.z - unit.z;
    const distanceSq = dx * dx + dz * dz;
    if (distanceSq < bestSq) {
      bestSq = distanceSq;
      best = other.id;
    }
  }
  for (const building of state.buildings.values()) {
    if (building.player === unit.player) continue;
    const dx = building.x - unit.x;
    const dz = building.z - unit.z;
    const distanceSq = dx * dx + dz * dz;
    if (distanceSq < bestSq) {
      bestSq = distanceSq;
      best = building.id;
    }
  }
  return best;
}
