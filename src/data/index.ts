import type { GameRules } from '@/core/Definitions';
import { BUILDING_DEFINITIONS } from './buildings';
import { COUNTER_MATRIX } from './counters';
import { FACTION_THEMES } from './factions';
import { UNIT_DEFINITIONS } from './units';

/** Única porta de entrada da simulação para os parâmetros de gameplay. */
export const GAME_RULES: GameRules = {
  units: UNIT_DEFINITIONS,
  buildings: BUILDING_DEFINITIONS,
  counters: COUNTER_MATRIX,
  factions: FACTION_THEMES,
};
