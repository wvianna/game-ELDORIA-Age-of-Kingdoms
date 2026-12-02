import { STARTING_WORKERS, type GameRules } from '@/core/Definitions';
import type { GameState } from '@/core/GameState';
import type { Vec2 } from '@/core/Types';
import { spawnCenters } from '@/procedural/terrain';
import { createBuilding, createUnit } from './EntityStore';

/**
 * Posicionamento inicial: uma prefeitura completa por jogador em um dos cantos
 * de spawn (`spawnCenters`) e `workers` trabalhadores ao redor do footprint.
 * O raio de spawn do gerador garante terreno andável e livre de floresta densa.
 */
export function spawnInitial(
  state: GameState,
  rules: GameRules,
  workers: number = STARTING_WORKERS,
): void {
  const { cells, cellSize } = state.world;
  const centers = spawnCenters(cells, cellSize);
  const townhall = rules.buildings.townhall;
  const footprint = townhall.footprint;

  for (let i = 0; i < state.players.length; i++) {
    const player = state.players[i];
    const spawn = centers[i % centers.length];

    const centerCell = Math.floor(spawn.x / cellSize);
    const cellX = clamp(centerCell - Math.floor(footprint / 2), 0, cells - footprint);
    const cellZ = clamp(Math.floor(spawn.z / cellSize) - Math.floor(footprint / 2), 0, cells - footprint);

    createBuilding(state, rules, player.id, 'townhall', cellX, cellZ, true);

    const spots = workerSpots(state, cellX, cellZ, footprint, workers);
    for (let w = 0; w < workers; w++) {
      const spot = spots[w];
      if (spot) {
        createUnit(state, rules, player.id, 'worker', spot.x, spot.z);
      }
    }
  }
}

/** Células andáveis no anel ao redor do footprint, sem repetição, ordem estável. */
function workerSpots(
  state: GameState,
  cellX: number,
  cellZ: number,
  footprint: number,
  count: number,
): Vec2[] {
  const nav = state.navigation;
  const spots: Vec2[] = [];
  for (let ring = 1; ring <= 4 && spots.length < count; ring++) {
    const x0 = cellX - ring;
    const z0 = cellZ - ring;
    const x1 = cellX + footprint + ring - 1;
    const z1 = cellZ + footprint + ring - 1;
    for (let cz = z0; cz <= z1 && spots.length < count; cz++) {
      for (let cx = x0; cx <= x1 && spots.length < count; cx++) {
        const onRing = cx === x0 || cx === x1 || cz === z0 || cz === z1;
        if (!onRing) continue;
        if (!nav.isWalkable(cx, cz)) continue;
        spots.push(nav.cellToWorld(cx, cz));
      }
    }
  }
  return spots;
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}
