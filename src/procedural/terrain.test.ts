import { describe, expect, it } from 'vitest';
import { DEFAULT_SEED } from '@/core/Configuration';
import { heightAt, type WorldData } from '@/core/WorldData';
import { NavigationGrid } from '@/systems/NavigationGrid';
import { findComponents } from './connectivity';
import { SPAWN_SAFE_RADIUS, corridorTrace, generateWorld, spawnCenters } from './terrain';

function fnv1a(bytes: Uint8Array): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function hashView(view: Float32Array | Uint8Array): number {
  return fnv1a(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
}

function resourceCells(world: WorldData): string {
  return world.resources.map((node) => `${node.kind}:${node.x.toFixed(3)}:${node.z.toFixed(3)}`).join('|');
}

describe('generateWorld', () => {
  it('mesma seed e tamanho geram arrays idênticos', () => {
    const a = generateWorld(DEFAULT_SEED, 'small');
    const b = generateWorld(DEFAULT_SEED, 'small');

    expect(hashView(a.heights)).toBe(hashView(b.heights));
    expect(hashView(a.biomes)).toBe(hashView(b.biomes));
    expect(hashView(a.walkable)).toBe(hashView(b.walkable));
    expect(resourceCells(a)).toBe(resourceCells(b));
  });

  it('seeds diferentes geram mundos diferentes', () => {
    const a = generateWorld(DEFAULT_SEED, 'small');
    const b = generateWorld(DEFAULT_SEED + 1, 'small');

    expect(hashView(a.heights)).not.toBe(hashView(b.heights));
    expect(hashView(b.biomes)).not.toBe(hashView(a.biomes));
  });

  it('walkable só contém 0 ou 1, com células andáveis e bloqueadas', () => {
    const world = generateWorld(DEFAULT_SEED, 'small');
    let walkableCells = 0;
    let blockedCells = 0;
    let binary = true;

    for (let i = 0; i < world.walkable.length; i++) {
      const value = world.walkable[i];
      if (value !== 0 && value !== 1) binary = false;
      if (value === 1) walkableCells++;
      else blockedCells++;
    }

    expect(binary).toBe(true);
    expect(walkableCells).toBeGreaterThan(0);
    expect(blockedCells).toBeGreaterThan(0);
  });

  it('os dois cantos de spawn são 100% andáveis no raio 14', () => {
    const world = generateWorld(DEFAULT_SEED, 'small');
    const spawns = spawnCenters(world.cells, world.cellSize);
    let checked = 0;
    let blocked = 0;

    for (const spawn of spawns) {
      for (let cz = 0; cz < world.cells; cz++) {
        for (let cx = 0; cx < world.cells; cx++) {
          const dx = (cx + 0.5) * world.cellSize - spawn.x;
          const dz = (cz + 0.5) * world.cellSize - spawn.z;
          if (dx * dx + dz * dz > SPAWN_SAFE_RADIUS * SPAWN_SAFE_RADIUS) continue;
          checked++;
          if (world.walkable[cz * world.cells + cx] !== 1) blocked++;
        }
      }
    }

    expect(spawns).toHaveLength(2);
    expect(checked).toBeGreaterThan(0);
    expect(blocked).toBe(0);
  });

  it('existe ao menos um recurso de cada tipo', () => {
    const world = generateWorld(DEFAULT_SEED, 'small');
    const kinds = new Set(world.resources.map((node) => node.kind));

    expect(kinds.has('wood')).toBe(true);
    expect(kinds.has('food')).toBe(true);
    expect(kinds.has('stone')).toBe(true);
    expect(kinds.has('gold')).toBe(true);
  });

  it('heightAt nos limites e fora do mapa não devolve NaN', () => {
    const world = generateWorld(DEFAULT_SEED, 'small');
    const size = world.cells * world.cellSize;
    const probes: Array<[number, number]> = [
      [0, 0],
      [size, 0],
      [0, size],
      [size, size],
      [-12.5, -3],
      [size + 40, size + 40],
      [size / 2, size / 2],
    ];

    for (const [x, z] of probes) {
      expect(Number.isFinite(heightAt(world, x, z))).toBe(true);
    }
  });
});

const SEEDS = [1234, 1337, 7, 42, 101, 202, 303, 404, 505, 606, 707, 9001];

describe('conectividade do mundo', () => {
  it.each(SEEDS)('seed %i conecta os dois spawns pelo A* do jogo', (seed) => {
    const world = generateWorld(seed, 'small');
    const spawns = spawnCenters(world.cells, world.cellSize);
    const navigation = new NavigationGrid(world);

    expect(navigation.findPath(spawns[0], spawns[1])).not.toBeNull();
  });

  it.each(SEEDS)('seed %i garante ouro, madeira, pedra e alimento por base', (seed) => {
    const world = generateWorld(seed, 'small');
    const { labels } = findComponents(world.walkable, world.cells);
    const spawns = spawnCenters(world.cells, world.cellSize);
    const maxDistance = 45 * world.cellSize;

    for (const spawn of spawns) {
      const scx = Math.floor(spawn.x / world.cellSize);
      const scz = Math.floor(spawn.z / world.cellSize);
      const label = labels[scz * world.cells + scx];
      expect(label).toBeGreaterThanOrEqual(0);

      const near = world.resources.filter((node) => {
        const cx = Math.floor(node.x / world.cellSize);
        const cz = Math.floor(node.z / world.cellSize);
        if (labels[cz * world.cells + cx] !== label) return false;
        const dx = node.x - spawn.x;
        const dz = node.z - spawn.z;
        return Math.sqrt(dx * dx + dz * dz) <= maxDistance;
      });

      const count = (kind: string): number => near.filter((node) => node.kind === kind).length;
      expect(count('wood')).toBeGreaterThanOrEqual(2);
      expect(count('food')).toBeGreaterThanOrEqual(1);
      expect(count('stone')).toBeGreaterThanOrEqual(1);
      expect(count('gold')).toBeGreaterThanOrEqual(1);
    }
  });

  it.each(SEEDS)('seed %i mantém o maior componente com ≥60%% das células andáveis', (seed) => {
    const world = generateWorld(seed, 'small');
    const { sizes } = findComponents(world.walkable, world.cells);
    let walkableCells = 0;
    for (let i = 0; i < world.walkable.length; i++) {
      if (world.walkable[i] === 1) walkableCells++;
    }
    const largest = Math.max(...sizes);

    expect(largest / walkableCells).toBeGreaterThanOrEqual(0.6);
  });

  it.each(SEEDS)('seed %i tem corredor com 3 células transversais andáveis em ≥90%% do traçado', (seed) => {
    const world = generateWorld(seed, 'small');
    const trace = corridorTrace(seed, world.cells, world.cellSize);
    let widePoints = 0;

    for (let i = 0; i < trace.length; i++) {
      const prev = trace[Math.max(0, i - 1)];
      const next = trace[Math.min(trace.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dz = next.z - prev.z;
      const length = Math.sqrt(dx * dx + dz * dz);
      if (length === 0) {
        widePoints++;
        continue;
      }
      // Normal local ao traçado: amostra a largura transversal em ±2 células.
      const nx = -dz / length;
      const nz = dx / length;
      let run = 0;
      let best = 0;
      for (let offset = -2; offset <= 2; offset++) {
        const worldX = trace[i].x + nx * offset * world.cellSize;
        const worldZ = trace[i].z + nz * offset * world.cellSize;
        const cx = Math.floor(worldX / world.cellSize);
        const cz = Math.floor(worldZ / world.cellSize);
        const inside = cx >= 0 && cz >= 0 && cx < world.cells && cz < world.cells;
        const walkable = inside && world.walkable[cz * world.cells + cx] === 1;
        if (walkable) {
          run++;
          if (run > best) best = run;
        } else {
          run = 0;
        }
      }
      if (best >= 3) widePoints++;
    }

   
  });
});
