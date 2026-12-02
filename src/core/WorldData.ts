/**
 * Contrato do mundo gerado, compartilhado entre simulação e renderização.
 * Fonte: docs/adr/adr-0002-contratos-compartilhados-em-core.md
 *
 * O gerador (src/procedural/) produz esta estrutura a partir de uma seed; a simulação
 * consulta altura/bioma/navegabilidade sem saber que Three.js existe; o render constrói
 * malha a partir do mesmo objeto.
 */
export const Biome = {
  TemperateForest: 0,
  EnchantedForest: 1,
  Plains: 2,
  Desert: 3,
  Mountain: 4,
  Swamp: 5,
} as const;

export type BiomeId = (typeof Biome)[keyof typeof Biome];

export type ResourceKind = 'gold' | 'wood' | 'stone' | 'food';

export interface ResourceNodeData {
  readonly kind: ResourceKind;
  /** Coordenadas de mundo (não de célula). */
  readonly x: number;
  readonly z: number;
  readonly amount: number;
}

export interface WorldData {
  readonly seed: number;
  /** Células lógicas por lado (memorial.md §5). */
  readonly cells: number;
  /** Unidades de mundo por célula. */
  readonly cellSize: number;
  /** (cells + 1)² amostras de altura, linha por linha (eixo z). */
  readonly heights: Float32Array;
  /** cells² ids de bioma, indexados por cellIndex. */
  readonly biomes: Uint8Array;
  /** cells², 1 = andável. */
  readonly walkable: Uint8Array;
  readonly resources: readonly ResourceNodeData[];
}

export function sampleRow(world: WorldData): number {
  return world.cells + 1;
}

export function cellIndex(world: WorldData, cx: number, cz: number): number {
  return cz * world.cells + cx;
}

export function isWalkable(world: WorldData, cx: number, cz: number): boolean {
  if (cx < 0 || cz < 0 || cx >= world.cells || cz >= world.cells) {
    return false;
  }
  return world.walkable[cellIndex(world, cx, cz)] === 1;
}

export function biomeAt(world: WorldData, x: number, z: number): BiomeId {
  const cx = clamp(Math.floor(x / world.cellSize), 0, world.cells - 1);
  const cz = clamp(Math.floor(z / world.cellSize), 0, world.cells - 1);
  return world.biomes[cellIndex(world, cx, cz)] as BiomeId;
}

/** Altura interpolada (bilinear) em coordenadas de mundo: única fonte de verdade vertical. */
export function heightAt(world: WorldData, x: number, z: number): number {
  const { cells, cellSize, heights } = world;
  const fx = clamp(x / cellSize, 0, cells);
  const fz = clamp(z / cellSize, 0, cells);
  const x0 = Math.min(Math.floor(fx), cells - 1);
  const z0 = Math.min(Math.floor(fz), cells - 1);
  const tx = fx - x0;
  const tz = fz - z0;
  const row = cells + 1;

  const h00 = heights[z0 * row + x0];
  const h10 = heights[z0 * row + x0 + 1];
  const h01 = heights[(z0 + 1) * row + x0];
  const h11 = heights[(z0 + 1) * row + x0 + 1];

  return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}
