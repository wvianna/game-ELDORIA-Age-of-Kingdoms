/**
 * Conectividade do mundo procedural: traçado do corredor entre spawns, campo de
 * distância usado para esculpir o vale, componentes conexos e ponte de emergência.
 *
 * Puro e determinístico (seed derivada por `SeededRandom.fork`), sem Three.js/DOM:
 * roda headless nos testes como o restante do gerador.
 */

import type { SeededRandom } from '@/core/SeededRandom';
import { fbm2D, smoothstep } from './noise';

export interface Point2 {
  readonly x: number;
  readonly z: number;
}

/** Passo de amostragem do traçado, em células. Fino o bastante para não facetar o vale. */
const TRACE_STEP_CELLS = 0.5;

/** Amplitude máxima do desvio lateral, em células. Evita serpentina exagerada. */
const MAX_WOBBLE_CELLS = 14;

/**
 * Traçado do corredor entre dois pontos: reta interpolada + desvio lateral por
 * `fbm2D`, zerado nas extremidades para encaixar nos platôs de spawn.
 * A mesma seed gera sempre o mesmo traçado.
 */
export function planCorridorTrace(
  stage: SeededRandom,
  from: Point2,
  to: Point2,
  cellSize: number,
): readonly Point2[] {
  const wobbleSeed = stage.int(0x7fffffff);
  const wobbleSeed2 = stage.int(0x7fffffff);
  const phase = stage.range(0, Math.PI * 2);

  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const distance = Math.sqrt(dx * dx + dz * dz);
  if (distance <= cellSize) return [from, to];

  // Perpendicular unitária: o desvio lateral corre ao longo dela.
  const nx = -dz / distance;
  const nz = dx / distance;
  const amplitude = Math.min(MAX_WOBBLE_CELLS, (distance / cellSize) * 0.13) * cellSize;
  const steps = Math.max(2, Math.ceil(distance / (cellSize * TRACE_STEP_CELLS)));
  const points: Point2[] = new Array(steps + 1);

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    // Parábola 4t(1-t): zero nas pontas, um no meio — sem trig, determinismo por bit.
    const taper = 4 * t * (1 - t);
    const wobble =
      (fbm2D(t * 5.3 + phase, t * 4.1 + 2.7, wobbleSeed, 3) - 0.5) * 0.75 +
      (fbm2D(t * 2.1 + 9.4, t * 2.9 + phase, wobbleSeed2, 2) - 0.5) * 0.25;
    const offset = wobble * amplitude * taper;
    points[i] = {
      x: from.x + dx * t + nx * offset,
      z: from.z + dz * t + nz * offset,
    };
  }
  return points;
}

export interface CorridorField {
  /** Distância de cada amostra de altura ao eixo do corredor, em unidades de mundo. */
  readonly distance: Float32Array;
  /** Altura alvo do piso naquela amostra (perfil suave entre os dois platôs). */
  readonly target: Float32Array;
}

/**
 * Rasteriza o traçado em um campo de distância + altura alvo sobre a malha de
 * alturas (cells+1)². O campo é independente da largura final: as tentativas de
 * alargamento reaplicam o mesmo campo com `inner` maior.
 */
export function buildCorridorField(
  trace: readonly Point2[],
  cells: number,
  cellSize: number,
  maxOuterCells: number,
  startFloor: number,
  endFloor: number,
  floorSeed: number,
): CorridorField {
  const row = cells + 1;
  const distance = new Float32Array(row * row).fill(Infinity);
  const target = new Float32Array(row * row);
  const outer = maxOuterCells * cellSize;

  for (let s = 0; s < trace.length - 1; s++) {
    const a = trace[s];
    const b = trace[s + 1];
    const segX = b.x - a.x;
    const segZ = b.z - a.z;
    const segLenSq = segX * segX + segZ * segZ;
    const minX = Math.max(0, Math.floor((Math.min(a.x, b.x) - outer) / cellSize));
    const maxX = Math.min(cells, Math.ceil((Math.max(a.x, b.x) + outer) / cellSize));
    const minZ = Math.max(0, Math.floor((Math.min(a.z, b.z) - outer) / cellSize));
    const maxZ = Math.min(cells, Math.ceil((Math.max(a.z, b.z) + outer) / cellSize));

    for (let sz = minZ; sz <= maxZ; sz++) {
      const pz = sz * cellSize;
      for (let sx = minX; sx <= maxX; sx++) {
        const px = sx * cellSize;
        const t = segLenSq > 0 ? ((px - a.x) * segX + (pz - a.z) * segZ) / segLenSq : 0;
        const clamped = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = a.x + segX * clamped - px;
        const qz = a.z + segZ * clamped - pz;
        const d = Math.sqrt(qx * qx + qz * qz);
        const index = sz * row + sx;
        if (d >= distance[index]) continue;

        distance[index] = d;
        // Piso com ondulação de baixa frequência: vale natural, não canaleta reta.
        const along = (s + clamped) / (trace.length - 1);
        const floor = startFloor + (endFloor - startFloor) * along;
        const ripple = (fbm2D(px * 0.045 + 3.7, pz * 0.045 + 8.1, floorSeed, 2) - 0.5) * 0.9;
        target[index] = floor + ripple;
      }
    }
  }

  return { distance, target };
}

/**
 * Aproxima as amostras de altura do piso do corredor: dentro de `halfWidth` o
 * piso é exato; fora, transição suave até `falloff`. Aplicar sobre uma cópia das
 * alturas base mantém as tentativas independentes.
 */
export function applyCorridorField(
  heights: Float32Array,
  field: CorridorField,
  cellSize: number,
  halfWidthCells: number,
  falloffCells: number,
): void {
  const inner = halfWidthCells * cellSize;
  const outer = (halfWidthCells + falloffCells) * cellSize;
  for (let i = 0; i < heights.length; i++) {
    const d = field.distance[i];
    if (!(d <= outer)) continue;
    const weight = 1 - smoothstep(inner, outer, d);
    const h = heights[i];
    heights[i] = h + (field.target[i] - h) * weight;
  }
}

/**
 * Máscara de células que o corredor torna obrigatoriamente andáveis. Usa o menor
 * dos quatro cantos: uma célula tocada pelo vale nunca fica bloqueada por declive.
 */
export function corridorCells(
  field: CorridorField,
  cells: number,
  cellSize: number,
  halfWidthCells: number,
): Uint8Array {
  const row = cells + 1;
  const mask = new Uint8Array(cells * cells);
  const threshold = (halfWidthCells + 0.9) * cellSize;
  for (let cz = 0; cz < cells; cz++) {
    for (let cx = 0; cx < cells; cx++) {
      const i = cz * row + cx;
      const d = Math.min(
        field.distance[i],
        field.distance[i + 1],
        field.distance[i + row],
        field.distance[i + row + 1],
      );
      if (d <= threshold) mask[cz * cells + cx] = 1;
    }
  }
  return mask;
}

export interface WorldComponents {
  /** Rótulo do componente por célula; -1 para célula bloqueada. */
  readonly labels: Int32Array;
  /** Tamanho de cada componente, indexado pelo rótulo. */
  readonly sizes: number[];
}

/** Flood-fill 4-vizinhos: conservador em relação ao A* 8-vizinhos do jogo. */
export function findComponents(walkable: Uint8Array, cells: number): WorldComponents {
  const total = cells * cells;
  const labels = new Int32Array(total).fill(-1);
  const sizes: number[] = [];
  const stack: number[] = [];

  for (let start = 0; start < total; start++) {
    if (walkable[start] !== 1 || labels[start] !== -1) continue;
    const label = sizes.length;
    labels[start] = label;
    stack.push(start);
    let size = 0;

    while (stack.length > 0) {
      const index = stack.pop() as number;
      size++;
      const cx = index % cells;

      if (cx > 0 && walkable[index - 1] === 1 && labels[index - 1] === -1) {
        labels[index - 1] = label;
        stack.push(index - 1);
      }
      if (cx < cells - 1 && walkable[index + 1] === 1 && labels[index + 1] === -1) {
        labels[index + 1] = label;
        stack.push(index + 1);
      }
      if (index >= cells && walkable[index - cells] === 1 && labels[index - cells] === -1) {
        labels[index - cells] = label;
        stack.push(index - cells);
      }
      if (index < total - cells && walkable[index + cells] === 1 && labels[index + cells] === -1) {
        labels[index + cells] = label;
        stack.push(index + cells);
      }
    }
    sizes.push(size);
  }

  return { labels, sizes };
}

/**
 * Última linha de defesa: BFS da componente A até tocar a B por qualquer célula
 * (andável ou não) e escava uma faixa de 3×3 ao longo do caminho mais curto.
 * Só roda se as tentativas de alargamento falharem.
 */
export function bridgeComponents(
  walkable: Uint8Array,
  heights: Float32Array,
  biomes: Uint8Array,
  cells: number,
  cellSize: number,
  labels: Int32Array,
  fromLabel: number,
  toLabel: number,
  floor: number,
): void {
  if (fromLabel < 0 || toLabel < 0 || fromLabel === toLabel) return;

  const total = cells * cells;
  const row = cells + 1;
  const parent = new Int32Array(total).fill(-2);
  const queue: number[] = [];

  for (let i = 0; i < total; i++) {
    if (labels[i] === fromLabel) {
      parent[i] = -1;
      queue.push(i);
    }
  }

  let head = 0;
  let meet = -1;
  while (head < queue.length) {
    const index = queue[head++];
    if (labels[index] === toLabel) {
      meet = index;
      break;
    }
    const cx = index % cells;
    const cz = (index - cx) / cells;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue;
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= cells || nz >= cells) continue;
        const next = nz * cells + nx;
        if (parent[next] !== -2) continue;
        parent[next] = index;
        queue.push(next);
      }
    }
  }

  if (meet < 0) return;

  // Escava a faixa de 3×3 e eleva os cantos acima do mar.
  const raiseCorner = (sx: number, sz: number): void => {
    if (sx > cells || sz > cells) return;
    const i = sz * row + sx;
    if (heights[i] < floor) heights[i] = floor;
  };

  let node = meet;
  while (node !== -1) {
    const cx = node % cells;
    const cz = (node - cx) / cells;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= cells || nz >= cells) continue;
        walkable[nz * cells + nx] = 1;
        biomes[nz * cells + nx] = 2; // Plains
        for (let sz = nz; sz <= nz + 1; sz++) {
          for (let sx = nx; sx <= nx + 1; sx++) raiseCorner(sx, sz);
        }
      }
    }
    node = parent[node];
  }
}
