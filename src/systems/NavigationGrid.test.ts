import { describe, expect, it } from 'vitest';
import type { WorldData } from '@/core/WorldData';
import { NavigationGrid } from './NavigationGrid';

function makeWorld(cells: number, blocked: readonly number[] = []): WorldData {
  const walkable = new Uint8Array(cells * cells).fill(1);
  for (const index of blocked) walkable[index] = 0;
  return {
    seed: 1,
    cells,
    cellSize: 1,
    heights: new Float32Array((cells + 1) * (cells + 1)),
    biomes: new Uint8Array(cells * cells),
    walkable,
    resources: [],
  };
}

function idx(width: number, cx: number, cz: number): number {
  return cz * width + cx;
}

describe('NavigationGrid', () => {
  it('encontra caminho direto em terreno livre', () => {
    const grid = new NavigationGrid(makeWorld(8));
    const from = grid.cellToWorld(0, 0);
    const to = grid.cellToWorld(7, 7);

    const path = grid.findPath(from, to);

    expect(path).not.toBeNull();
    expect(path!.length).toBeGreaterThan(0);
    expect(path![path!.length - 1]).toEqual(to);
  });

  it('retorna null quando o destino está bloqueado', () => {
    const grid = new NavigationGrid(makeWorld(8, [idx(8, 3, 3)]));
    const path = grid.findPath(grid.cellToWorld(0, 0), grid.cellToWorld(3, 3));

    expect(path).toBeNull();
  });

  it('não atravessa diagonal com as duas ortogonais bloqueadas', () => {
    // Em (1,1) para (2,2): as ortogonais (2,1) e (1,2) estão bloqueadas.
    const width = 5;
    const grid = new NavigationGrid(makeWorld(width, [idx(width, 2, 1), idx(width, 1, 2)]));
    const path = grid.findPath(grid.cellToWorld(1, 1), grid.cellToWorld(2, 2));

    expect(path).not.toBeNull();
    // Não pode ser um único passo diagonal (2,2).
    expect(path!.length).toBeGreaterThan(1);
    expect(path![0]).not.toEqual(grid.cellToWorld(2, 2));
  });

  it('célula de destino isolada por quinas continua inalcançável', () => {
    // (0,0) só alcançável pela diagonal a partir de (1,1), proibida.
    const width = 5;
    const grid = new NavigationGrid(makeWorld(width, [idx(width, 1, 0), idx(width, 0, 1)]));
    const path = grid.findPath(grid.cellToWorld(1, 1), grid.cellToWorld(0, 0));

    expect(path).toBeNull();
  });

  it('setBlocked altera o resultado do caminho', () => {
    const width = 6;
    const world = makeWorld(width);
    const grid = new NavigationGrid(world);
    const from = grid.cellToWorld(0, 0);
    const to = grid.cellToWorld(5, 5);

    const before = grid.findPath(from, to);
    expect(before).not.toBeNull();

    for (let cz = 0; cz < 5; cz++) grid.setBlocked(3, cz, true);
    const after = grid.findPath(from, to);

    expect(after).not.toBeNull();
    expect(after!.length).toBeGreaterThan(before!.length);
    expect(grid.isWalkable(3, 0)).toBe(false);
  });

  it('worldToCell e cellToWorld são inversos no centro da célula', () => {
    const grid = new NavigationGrid(makeWorld(10));
    const world = grid.cellToWorld(4, 6);
    const cell = grid.worldToCell(world.x, world.z);

    expect(cell).toEqual({ cx: 4, cz: 6 });
  });
});
