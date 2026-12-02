/**
 * Gerador puro do mundo: alturas, biomas, navegabilidade e recursos.
 * Não importa Three.js nem toca DOM — precisa rodar em Node para os testes de
 * determinismo (AGENTS.md §8) e é a única fonte de verdade vertical do mapa.
 *
 * Orçamento do gerador: mapa médio (256²) entre 60 e 150 ms em desktop comum.
 * A resolução visual é decidida no render (src/world/TerrainMesh.ts), não aqui.
 */
import { CELL_SIZE, MAP_CELLS, type MapSize } from '@/core/Configuration';
import { SeededRandom } from '@/core/SeededRandom';
import { Biome, type BiomeId, type ResourceKind, type ResourceNodeData, type WorldData } from '@/core/WorldData';
import {
  applyCorridorField,
  bridgeComponents,
  buildCorridorField,
  corridorCells,
  findComponents,
  planCorridorTrace,
  type WorldComponents,
} from './connectivity';
import { fbm2D, hashUnit2D, smoothstep } from './noise';

/** Nível do mar em unidades de mundo. Água e render usam este valor. */
export const SEA_LEVEL = 0;

/** Posição dos dois cantos de spawn, em fração do lado do mapa. Diagonais opostas. */
export const SPAWN_RATIO = 0.24;

/** Raio em células que o teste garante 100% andável em torno de cada spawn (memorial §5). */
export const SPAWN_SAFE_RADIUS = 14;

const SPAWN_FLAT_RADIUS = 18;
const SPAWN_BLEND_RADIUS = 32;
/** Elevação regional em torno do spawn: garante continente, não ilha artificial. */
const SPAWN_UPLIFT = 10;
const SPAWN_UPLIFT_RATIO = 0.22;

/** Corredor entre spawns: meia-largura base e incremento por tentativa, em células. */
const CORRIDOR_BASE_HALF_WIDTH = 3;
const CORRIDOR_WIDTH_STEP = 1.4;
const CORRIDOR_FALLOFF = 7;
const CORRIDOR_MAX_ATTEMPTS = 3;
/** Maior raio rasterizado uma vez e reaplicado em todas as tentativas. */
const CORRIDOR_MAX_OUTER =
  CORRIDOR_BASE_HALF_WIDTH + CORRIDOR_WIDTH_STEP * (CORRIDOR_MAX_ATTEMPTS - 1) + CORRIDOR_FALLOFF + 1;

/** Declive máximo (passos de altura por célula) para uma célula ser andável. */
const WALKABLE_SLOPE = 1.05;
const MOUNTAIN_HEIGHT = 26;

/** Recursos garantidos por base: janela de distância do spawn, em células. */
const RESOURCE_MAX_DISTANCE = 45;
const RESOURCE_MIN_DISTANCE = SPAWN_SAFE_RADIUS + 1;

export interface SpawnCenter {
  readonly x: number;
  readonly z: number;
}

/** Derivado só de `cells`/`cellSize`: render, vegetação e teste concordam sem estado extra. */
export function spawnCenters(cells: number, cellSize: number): readonly SpawnCenter[] {
  const near = SPAWN_RATIO * cells * cellSize;
  const far = (1 - SPAWN_RATIO) * cells * cellSize;
  return [
    { x: near, z: near },
    { x: far, z: far },
  ];
}

const RESOURCE_KINDS: readonly ResourceKind[] = ['wood', 'food', 'stone', 'gold'];

const RESOURCE_BIOMES: Readonly<Record<ResourceKind, readonly BiomeId[]>> = {
  wood: [Biome.TemperateForest, Biome.EnchantedForest, Biome.Swamp, Biome.Plains],
  food: [Biome.Plains, Biome.TemperateForest, Biome.Swamp, Biome.Desert],
  stone: [Biome.Mountain, Biome.Plains, Biome.Desert, Biome.Swamp],
  gold: [Biome.Mountain, Biome.Desert, Biome.Plains],
};

const RESOURCE_AMOUNT: Readonly<Record<ResourceKind, readonly [number, number]>> = {
  wood: [120, 260],
  food: [80, 180],
  stone: [100, 220],
  gold: [60, 140],
};

export function generateWorld(seed: number, mapSize: MapSize): WorldData {
  const cells = MAP_CELLS[mapSize];
  const cellSize = CELL_SIZE;
  const row = cells + 1;

  // Alturas base antes do corredor: cada tentativa de conexão parte daqui.
  const baseHeights = new Float32Array(row * row);
  const biomes = new Uint8Array(cells * cells);
  const walkable = new Uint8Array(cells * cells);

  const root = new SeededRandom(seed);
  const heightStage = root.fork('height');
  const biomeStage = root.fork('biome');
  const resourceStage = root.fork('resources');
  const detailStage = root.fork('detail');
  const corridorStage = root.fork('corridor');

  // Sementes de ruído tiradas em ordem fixa: mudar um campo não desloca os outros.
  const sWarpX = heightStage.int(0x7fffffff);
  const sWarpZ = heightStage.int(0x7fffffff);
  const sContinent = heightStage.int(0x7fffffff);
  const sHills = heightStage.int(0x7fffffff);
  const sRidge = heightStage.int(0x7fffffff);
  const sMountain = heightStage.int(0x7fffffff);
  const sDetail = detailStage.int(0x7fffffff);
  const sMoisture = biomeStage.int(0x7fffffff);
  const upliftRadius = Math.max(SPAWN_BLEND_RADIUS, cells * SPAWN_UPLIFT_RATIO);
  const sTemperature = biomeStage.int(0x7fffffff);

  const spawns = spawnCenters(cells, cellSize);

  for (let z = 0; z < row; z++) {
    const v = z / cells;
    for (let x = 0; x < row; x++) {
      const u = x / cells;

      // Domain warp: costas e vales deixam de ser círculos de ruído.
      const wx = u * 3 + (fbm2D(u * 2.4 + 17.3, v * 2.4 + 5.1, sWarpX, 3) - 0.5) * 0.9;
      const wz = v * 3 + (fbm2D(u * 2.4 - 9.7, v * 2.4 + 23.9, sWarpZ, 3) - 0.5) * 0.9;

      // Continente central com litoral ondulado por ruído: um corpo de terra
      // contínuo com lagos, em vez de arquipélago de retalhos aleatórios.
      const continent = fbm2D(wx, wz, sContinent, 4);
      const radial = Math.sqrt((u - 0.5) * (u - 0.5) + (v - 0.5) * (v - 0.5)) * 2;
      const land = smoothstep(0.52, 0.92, 1 - radial * 0.52 + (continent - 0.5) * 0.55);
      const hills = fbm2D(wx * 2.3, wz * 2.3, sHills, 4) - 0.5;
      const ridge = 1 - Math.abs(fbm2D(wx * 3.6, wz * 3.6, sRidge, 4) * 2 - 1);
      const mountainMask = smoothstep(0.6, 0.88, fbm2D(wx * 0.8, wz * 0.8, sMountain, 3));
      const detail = fbm2D(wx * 8, wz * 8, sDetail, 3) - 0.5;

      let h = -7 + land * (14 + hills * 12 + detail * 3) + mountainMask * ridge * ridge * 30 + detail * 1.5;

      // Borda vira oceano: o mapa termina em água, não em parede de terreno.
      const edge = smoothstep(0.85, 1, Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2);
      h -= edge * 24;

      // Elevação regional: o spawn fica em terra firme mesmo cercado de oceano.
      const sampleX = x * cellSize;
      const sampleZ = z * cellSize;
      for (const spawn of spawns) {
        const dx = sampleX - spawn.x;
        const dz = sampleZ - spawn.z;
        const distance = Math.sqrt(dx * dx + dz * dz);
        if (distance < upliftRadius) {
          h += SPAWN_UPLIFT * (1 - smoothstep(SPAWN_FLAT_RADIUS, upliftRadius, distance));
        }
      }

      baseHeights[z * row + x] = h;
    }
  }

  // Nível da base = média do terreno local. O platô acompanha a elevação em vez
  // de usar altura fixa, o que criaria um anel de penhasco em volta da base.
  const spawnLevels = spawns.map((spawn) => {
    const centerX = Math.round(spawn.x / cellSize);
    const centerZ = Math.round(spawn.z / cellSize);
    let sum = 0;
    let samples = 0;
    for (let dz = -3; dz <= 3; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        const sx = Math.max(0, Math.min(cells, centerX + dx));
        const sz = Math.max(0, Math.min(cells, centerZ + dz));
        sum += baseHeights[sz * row + sx];
        samples++;
      }
    }
    return sum / samples;
  });

  const blendRadiusSq = SPAWN_BLEND_RADIUS * SPAWN_BLEND_RADIUS;
  for (let z = 0; z < row; z++) {
    for (let x = 0; x < row; x++) {
      const index = z * row + x;
      let h = baseHeights[index];
      const sampleX = x * cellSize;
      const sampleZ = z * cellSize;
      for (let s = 0; s < spawns.length; s++) {
        const spawn = spawns[s];
        const dx = sampleX - spawn.x;
        const dz = sampleZ - spawn.z;
        const distanceSq = dx * dx + dz * dz;
        if (distanceSq >= blendRadiusSq) continue;
        const blend = smoothstep(SPAWN_FLAT_RADIUS, SPAWN_BLEND_RADIUS, Math.sqrt(distanceSq));
        h = spawnLevels[s] + (h - spawnLevels[s]) * blend;
      }
      baseHeights[index] = h;
    }
  }

  // Corredor de conexão: traçado ondulado e piso entre os dois platôs, esculpido
  // sobre uma cópia das alturas base a cada tentativa de alargamento.
  const trace = planCorridorTrace(corridorStage, spawns[0], spawns[1], cellSize);
  const corridorFloorSeed = corridorStage.int(0x7fffffff);
  const corridorField = buildCorridorField(
    trace,
    cells,
    cellSize,
    CORRIDOR_MAX_OUTER,
    Math.max(SEA_LEVEL + 2, spawnLevels[0]),
    Math.max(SEA_LEVEL + 2, spawnLevels[1]),
    corridorFloorSeed,
  );

  const heights = new Float32Array(row * row);

  const classify = (corridorMask: Uint8Array): void => {
    // Biomas e navegabilidade por célula lógica.
    for (let cz = 0; cz < cells; cz++) {
      const v = (cz + 0.5) / cells;
      for (let cx = 0; cx < cells; cx++) {
        const u = (cx + 0.5) / cells;
        const h00 = heights[cz * row + cx];
        const h10 = heights[cz * row + cx + 1];
        const h01 = heights[(cz + 1) * row + cx];
        const h11 = heights[(cz + 1) * row + cx + 1];
        const h = (h00 + h10 + h01 + h11) * 0.25;

        const slope =
          Math.max(
            Math.abs(h10 - h00),
            Math.abs(h11 - h10),
            Math.abs(h01 - h00),
            Math.abs(h11 - h01),
          ) / cellSize;

        const moisture = fbm2D(u * 3.8 + 4.1, v * 3.8 + 12.7, sMoisture, 4);
        const temperature = fbm2D(u * 2.6 + 30.2, v * 2.6 + 7.9, sTemperature, 3);

        const idx = cz * cells + cx;
        let biome: BiomeId;
        if (h < SEA_LEVEL + 0.7) {
          biome = moisture > 0.58 ? Biome.Swamp : Biome.Plains;
        } else if (h > MOUNTAIN_HEIGHT || slope > WALKABLE_SLOPE) {
          biome = Biome.Mountain;
        } else if (temperature > 0.62 && moisture < 0.42) {
          biome = Biome.Desert;
        } else if (moisture > 0.7) {
          biome = Biome.EnchantedForest;
        } else if (moisture > 0.5) {
          biome = Biome.TemperateForest;
        } else {
          biome = Biome.Plains;
        }

        // O corredor é andável por construção; o resto depende de água e declive.
        let isWalkable = corridorMask[idx] === 1 || (h > SEA_LEVEL + 0.45 && slope < WALKABLE_SLOPE) ? 1 : 0;
        if (corridorMask[idx] === 1 && biome === Biome.Mountain) biome = Biome.Plains;

        // Garantia dura do contrato: raio de spawn sempre andável e sem floresta densa.
        const wx = (cx + 0.5) * cellSize;
        const wz = (cz + 0.5) * cellSize;
        for (const spawn of spawns) {
          const dx = wx - spawn.x;
          const dz = wz - spawn.z;
          const distance = Math.sqrt(dx * dx + dz * dz);
          if (distance <= SPAWN_SAFE_RADIUS * cellSize) {
            isWalkable = 1;
          }
          if (distance <= (SPAWN_SAFE_RADIUS + 8) * cellSize) {
            biome = Biome.Plains;
          }
        }

        biomes[idx] = biome;
        walkable[idx] = isWalkable;
      }
    }
  };

  const spawnCell = (spawn: SpawnCenter): number => {
    const cx = Math.max(0, Math.min(cells - 1, Math.floor(spawn.x / cellSize)));
    const cz = Math.max(0, Math.min(cells - 1, Math.floor(spawn.z / cellSize)));
    return cz * cells + cx;
  };
  const startCell = spawnCell(spawns[0]);
  const endCell = spawnCell(spawns[1]);

  let components: WorldComponents = { labels: new Int32Array(cells * cells).fill(-1), sizes: [] };
  let startLabel = -1;
  let endLabel = -1;

  for (let attempt = 0; attempt < CORRIDOR_MAX_ATTEMPTS; attempt++) {
    heights.set(baseHeights);
    const halfWidth = CORRIDOR_BASE_HALF_WIDTH + attempt * CORRIDOR_WIDTH_STEP;
    applyCorridorField(heights, corridorField, cellSize, halfWidth, CORRIDOR_FALLOFF);
    classify(corridorCells(corridorField, cells, cellSize, halfWidth));
    components = findComponents(walkable, cells);
    startLabel = components.labels[startCell];
    endLabel = components.labels[endCell];
    if (startLabel !== -1 && startLabel === endLabel) break;
  }

  // Nunca devolver mapa com spawns desconexos: ponte escavada é a última defesa.
  if (startLabel === -1 || startLabel !== endLabel) {
    bridgeComponents(
      walkable,
      heights,
      biomes,
      cells,
      cellSize,
      components.labels,
      startLabel,
      endLabel,
      SEA_LEVEL + 1.6,
    );
    components = findComponents(walkable, cells);
    startLabel = components.labels[startCell];
    endLabel = components.labels[endCell];
  }

  const spawnComponents: readonly number[] = [startLabel, endLabel];

  // Recursos por rejeição: nunca em água, declive íngreme, spawn ou célula ocupada.
  const area = cells * cells;
  const targets: Record<ResourceKind, number> = {
    wood: Math.max(12, Math.round(area / 900)),
    food: Math.max(8, Math.round(area / 1200)),
    stone: Math.max(6, Math.round(area / 1800)),
    gold: Math.max(4, Math.round(area / 3000)),
  };

  const resources: ResourceNodeData[] = [];
  const used = new Set<number>();

  const isNearSpawn = (x: number, z: number, radius: number): boolean => {
    for (const spawn of spawns) {
      const dx = x - spawn.x;
      const dz = z - spawn.z;
      if (dx * dx + dz * dz < radius * radius) {
        return true;
      }
    }
    return false;
  };

  const push = (kind: ResourceKind, cx: number, cz: number): void => {
    const range = RESOURCE_AMOUNT[kind];
    resources.push({
      kind,
      x: (cx + 0.5) * cellSize,
      z: (cz + 0.5) * cellSize,
      amount: Math.round(resourceStage.range(range[0], range[1])),
    });
  };

  const placeByRejection = (kind: ResourceKind, relaxed: boolean): boolean => {
    const allowed = RESOURCE_BIOMES[kind];
    for (let attempt = 0; attempt < 240; attempt++) {
      const cx = resourceStage.int(cells);
      const cz = resourceStage.int(cells);
      const idx = cz * cells + cx;
      if (walkable[idx] !== 1 || used.has(idx)) continue;
      if (!relaxed && !allowed.includes(biomes[idx] as BiomeId)) continue;
      if (isNearSpawn((cx + 0.5) * cellSize, (cz + 0.5) * cellSize, SPAWN_SAFE_RADIUS + 3)) continue;
      used.add(idx);
      push(kind, cx, cz);
      return true;
    }
    return false;
  };

  // Rede de segurança: qualquer seed entrega os quatro recursos exigidos.
  const placeByScan = (kind: ResourceKind, allowSpawn: boolean): boolean => {
    const start = resourceStage.int(area);
    for (let k = 0; k < area; k++) {
      const idx = (start + k) % area;
      if (walkable[idx] !== 1 || used.has(idx)) continue;
      const cx = idx % cells;
      const cz = (idx / cells) | 0;
      if (!allowSpawn && isNearSpawn((cx + 0.5) * cellSize, (cz + 0.5) * cellSize, SPAWN_SAFE_RADIUS + 3)) {
        continue;
      }
      used.add(idx);
      push(kind, cx, cz);
      return true;
    }
    return false;
  };

  for (const kind of RESOURCE_KINDS) {
    for (let i = 0; i < targets[kind]; i++) {
      if (placeByRejection(kind, false)) continue;
      if (placeByRejection(kind, true)) continue;
      if (placeByScan(kind, false)) continue;
      placeByScan(kind, true);
    }
  }

  // Garantia por construção: cada base tem 2 madeira, 1 alimento, 1 pedra e 1 ouro
  // no próprio componente, a ≤45 células. Ordem determinística por hash da seed.
  const resourceGuaranteeSeed = resourceStage.int(0x7fffffff);
  const ensureSpawnResources = (spawn: SpawnCenter, componentLabel: number): void => {
    if (componentLabel < 0) return;
    const candidates: number[] = [];
    for (let idx = 0; idx < area; idx++) {
      if (walkable[idx] !== 1 || used.has(idx)) continue;
      if (components.labels[idx] !== componentLabel) continue;
      const cx = idx % cells;
      const cz = (idx - cx) / cells;
      const dx = (cx + 0.5) * cellSize - spawn.x;
      const dz = (cz + 0.5) * cellSize - spawn.z;
      const distance = Math.sqrt(dx * dx + dz * dz);
      if (distance > RESOURCE_MAX_DISTANCE * cellSize) continue;
      if (distance < RESOURCE_MIN_DISTANCE * cellSize) continue;
      candidates.push(idx);
    }

    candidates.sort((a, b) => {
      const ax = a % cells;
      const az = (a - ax) / cells;
      const bx = b % cells;
      const bz = (b - bx) / cells;
      const keyA = hashUnit2D(ax, az, resourceGuaranteeSeed);
      const keyB = hashUnit2D(bx, bz, resourceGuaranteeSeed);
      return keyA !== keyB ? keyA - keyB : a - b;
    });

    const required: readonly ResourceKind[] = ['wood', 'wood', 'food', 'stone', 'gold'];
    for (const kind of required) {
      const allowed = RESOURCE_BIOMES[kind];
      let pick = -1;
      for (const idx of candidates) {
        if (used.has(idx) || !allowed.includes(biomes[idx] as BiomeId)) continue;
        pick = idx;
        break;
      }
      if (pick < 0) {
        for (const idx of candidates) {
          if (used.has(idx)) continue;
          pick = idx;
          break;
        }
      }
      if (pick < 0) continue;
      used.add(pick);
      const cx = pick % cells;
      const cz = (pick - cx) / cells;
      push(kind, cx, cz);
    }
  };
  ensureSpawnResources(spawns[0], spawnComponents[0]);
  ensureSpawnResources(spawns[1], spawnComponents[1]);

  return { seed, cells, cellSize, heights, biomes, walkable, resources };
}

/**
 * Traçado do corredor para os testes de largura. Recalculado da seed com o mesmo
 * `fork('corridor')` do gerador: é exatamente o caminho que `generateWorld` usa.
 */
export function corridorTrace(seed: number, cells: number, cellSize: number): readonly SpawnCenter[] {
  const stage = new SeededRandom(seed).fork('corridor');
  const spawns = spawnCenters(cells, cellSize);
  return planCorridorTrace(stage, spawns[0], spawns[1], cellSize);
}
