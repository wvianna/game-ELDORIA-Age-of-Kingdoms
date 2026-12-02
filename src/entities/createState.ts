import type { MapSize } from '@/core/Configuration';
import { STARTING_RESOURCES, type GameRules } from '@/core/Definitions';
import type { FogState, GameState, PlayerState, ResourceNodeState } from '@/core/GameState';
import type { FactionId } from '@/core/Types';
import type { WorldData } from '@/core/WorldData';
import { NavigationGrid } from '@/systems/NavigationGrid';
import { recalculatePopulation } from '@/systems/PopulationSystem';
import { spawnInitial } from './spawn';

export interface CreateGameOptions {
  seed: number;
  mapSize: MapSize;
  rules: GameRules;
  /**
   * Mundo já gerado (ADR-0002). A geração vive em `src/procedural/`; simulação
   * nunca importa procedural, só recebe o contrato `WorldData` pronto.
   */
  world: WorldData;
  /** Jogadores humanos começam em índice 0; IA em 1. */
  humanPlayers?: number;
}

const FACTIONS: readonly FactionId[] = ['dawn', 'horde'];
const PLAYER_COUNT = 2;

/**
 * Monta um `GameState` headless completo: mundo por seed, jogadores, recursos
 * iniciais, fog e as bases/trabalhadores iniciais. Nenhum import de render.
 */
export function createGameState(options: CreateGameOptions): GameState {
  const { seed, rules, humanPlayers = 1, world } = options;
  const navigation = new NavigationGrid(world);
  const cellCount = world.cells * world.cells;

  const players: PlayerState[] = [];
  for (let i = 0; i < PLAYER_COUNT; i++) {
    players.push({
      id: i,
      faction: FACTIONS[i % FACTIONS.length],
      isHuman: i < humanPlayers,
      gold: STARTING_RESOURCES.gold,
      wood: STARTING_RESOURCES.wood,
      stone: STARTING_RESOURCES.stone,
      food: STARTING_RESOURCES.food,
      population: 0,
      populationCap: 0,
      defeated: false,
    });
  }

  const fog: FogState[] = players.map(() => ({
    explored: new Uint8Array(cellCount),
    visible: new Uint8Array(cellCount),
  }));

  const resourceNodes = new Map<number, ResourceNodeState>();
  let nextEntityId = 1;
  for (const node of world.resources) {
    const id = nextEntityId++;
    resourceNodes.set(id, {
      id,
      kind: node.kind,
      x: node.x,
      z: node.z,
      remaining: node.amount,
      initial: node.amount,
    });
  }

  const state: GameState = {
    tick: 0,
    seed,
    world,
    players,
    units: new Map(),
    buildings: new Map(),
    resourceNodes,
    fog,
    mapSize: world.cells,
    navigation,
    nextEntityId,
    gameOver: null,
  };

  spawnInitial(state, rules);

  // População inicial já válida para o primeiro comando (Command roda antes de Population).
  recalculatePopulation(state, rules);

  return state;
}
