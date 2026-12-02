import { POPULATION_CAP_HARD, type GameRules } from '@/core/Definitions';
import type { GameState } from '@/core/GameState';
import type { System, SystemContext } from './index';

/**
 * População = soma de `population` das unidades vivas.
 * Teto = soma de `populationProvided` das construções completas, limitado pelo
 * teto duro. Sempre recalculado; nenhum sistema soma incrementos soltos, que
 * derivariam com morte/cancelamento.
 */
export function recalculatePopulation(state: GameState, rules: GameRules): void {
  const totals = new Map<number, { used: number; provided: number }>();
  for (const player of state.players) {
    totals.set(player.id, { used: 0, provided: 0 });
  }

  for (const unit of state.units.values()) {
    const entry = totals.get(unit.player);
    if (entry) entry.used += rules.units[unit.kind].population;
  }
  for (const building of state.buildings.values()) {
    if (!building.complete) continue;
    const entry = totals.get(building.player);
    if (entry) entry.provided += rules.buildings[building.kind].populationProvided;
  }

  for (const player of state.players) {
    const entry = totals.get(player.id) ?? { used: 0, provided: 0 };
    player.population = entry.used;
    player.populationCap = Math.min(POPULATION_CAP_HARD, entry.provided);
  }
}

export class PopulationSystem implements System {
  readonly name = 'population';

  update(ctx: SystemContext): void {
    recalculatePopulation(ctx.state, ctx.rules);
  }
}
