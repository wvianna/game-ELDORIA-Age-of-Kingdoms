import type { NavigationGrid as NavigationGridContract } from '@/core/GameState';
import type { Vec2 } from '@/core/Types';
import type { WorldData } from '@/core/WorldData';
import { findCellPath as astar } from './Pathfinding';

/**
 * Grid de navegação da simulação (ADR-0002). Deriva andabilidade de
 * `WorldData.walkable` e mantém uma camada de bloqueio dinâmico para footprints
 * de construção. Não importa Three.js/DOM: roda headless.
 */
export class NavigationGrid implements NavigationGridContract {
  readonly width: number;
  readonly height: number;
  readonly cellSize: number;

  private readonly base: Uint8Array;
  private readonly blocked: Uint8Array;

  constructor(world: WorldData) {
    this.width = world.cells;
    this.height = world.cells;
    this.cellSize = world.cellSize;
    this.base = world.walkable;
    this.blocked = new Uint8Array(this.width * this.height);
  }

  isWalkable(cx: number, cz: number): boolean {
    if (cx < 0 || cz < 0 || cx >= this.width || cz >= this.height) return false;
    const index = cz * this.width + cx;
    return this.base[index] === 1 && this.blocked[index] === 0;
  }

  setBlocked(cx: number, cz: number, blocked: boolean): void {
    if (cx < 0 || cz < 0 || cx >= this.width || cz >= this.height) return;
    this.blocked[cz * this.width + cx] = blocked ? 1 : 0;
  }

  worldToCell(x: number, z: number): { cx: number; cz: number } {
    const cx = Math.min(this.width - 1, Math.max(0, Math.floor(x / this.cellSize)));
    const cz = Math.min(this.height - 1, Math.max(0, Math.floor(z / this.cellSize)));
    return { cx, cz };
  }

  cellToWorld(cx: number, cz: number): Vec2 {
    return { x: (cx + 0.5) * this.cellSize, z: (cz + 0.5) * this.cellSize };
  }

  findPath(from: Vec2, to: Vec2): Vec2[] | null {
    const start = this.worldToCell(from.x, from.z);
    const goal = this.worldToCell(to.x, to.z);
    const fromCell = start.cz * this.width + start.cx;
    const toCell = goal.cz * this.width + goal.cx;
    const cells = astar(this, fromCell, toCell);
    if (cells === null) return null;
    const path: Vec2[] = new Array(cells.length);
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      const cx = cell % this.width;
      const cz = (cell - cx) / this.width;
      path[i] = this.cellToWorld(cx, cz);
    }
    return path;
  }

  findCellPath(fromCell: number, toCell: number): number[] | null {
    return astar(this, fromCell, toCell);
  }
}
