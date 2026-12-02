import { describe, expect, it } from 'vitest';
import { findCellPath, type WalkabilityGrid } from './Pathfinding';

interface GridOptions {
  width: number;
  height: number;
  blocked?: readonly number[];
}

function makeGrid(options: GridOptions): WalkabilityGrid {
  const { width, height } = options;
  const blocked = new Set(options.blocked ?? []);
  return {
    width,
    height,
    isWalkable(cx: number, cz: number): boolean {
      if (cx < 0 || cz < 0 || cx >= width || cz >= height) return false;
      return !blocked.has(cz * width + cx);
    },
  };
}

function orthogonalOrValidDiagonal(grid: WalkabilityGrid, from: number, to: number): boolean {
  const fx = from % grid.width;
  const fz = (from - fx) / grid.width;
  const tx = to % grid.width;
  const tz = (to - tx) / grid.width;
  const dx = tx - fx;
  const dz = tz - fz;
  if (Math.abs(dx) > 1 || Math.abs(dz) > 1) return false;
  if (dx !== 0 && dz !== 0) {
    // Diagonal não pode cortar quina bloqueada.
    return grid.isWalkable(fx + dx, fz) && grid.isWalkable(fx, fz + dz);
  }
  return true;
}

describe('findCellPath (A* puro)', () => {
  it('retorna [] quando origem e destino coincidem', () => {
    const grid = makeGrid({ width: 4, height: 4 });
    expect(findCellPath(grid, 5, 5)).toEqual([]);
  });

  it('retorna null quando o destino não é andável', () => {
    const grid = makeGrid({ width: 4, height: 4, blocked: [6] });
    expect(findCellPath(grid, 0, 6)).toBeNull();
  });

  it('produz caminho válido: passos vizinhos, andáveis e sem cortar quina', () => {
    const width = 8;
    const grid = makeGrid({ width, height: 8, blocked: [19, 20, 10, 18] });
    const path = findCellPath(grid, 0, 63);

    expect(path).not.toBeNull();
    let previous = 0;
    for (const cell of path!) {
      expect(grid.isWalkable(cell % width, Math.floor(cell / width))).toBe(true);
      expect(orthogonalOrValidDiagonal(grid, previous, cell)).toBe(true);
      previous = cell;
    }
    expect(path![path!.length - 1]).toBe(63);
  });

  it('é determinístico para a mesma entrada', () => {
    const grid = makeGrid({ width: 10, height: 10, blocked: [23, 24, 34, 45, 56] });
    const first = findCellPath(grid, 0, 99);
    const second = findCellPath(grid, 0, 99);
    expect(first).toEqual(second);
  });
});
