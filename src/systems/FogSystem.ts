import type { FogState, GameState } from '@/core/GameState';
import type { GameRules } from '@/core/Definitions';
import type { System, SystemContext } from './index';

/**
 * Visibilidade por jogador. `visible` é recalculado todo tick; `explored` é
 * cumulativo (2 = visível agora, 1 = explorado, 0 = nunca visto).
 *
 * Custo: retângulo delimitador do círculo de visão por fonte, não varredura do
 * mapa inteiro — O(área vista), não O(cells²) por unidade.
 */
function revealCircle(
  fog: FogState,
  x: number,
  z: number,
  radius: number,
  cells: number,
  cellSize: number,
): void {
  const radiusSq = radius * radius;
  const cx0 = Math.max(0, Math.floor((x - radius) / cellSize));
  const cx1 = Math.min(cells - 1, Math.floor((x + radius) / cellSize));
  const cz0 = Math.max(0, Math.floor((z - radius) / cellSize));
  const cz1 = Math.min(cells - 1, Math.floor((z + radius) / cellSize));

  for (let cz = cz0; cz <= cz1; cz++) {
    const wz = (cz + 0.5) * cellSize;
    const dz = wz - z;
    const rowBase = cz * cells;
    for (let cx = cx0; cx <= cx1; cx++) {
      const wx = (cx + 0.5) * cellSize;
      const dx = wx - x;
      if (dx * dx + dz * dz > radiusSq) continue;
      const index = rowBase + cx;
      fog.visible[index] = 2;
      fog.explored[index] = 1;
    }
  }
}

export function updateFog(state: GameState, rules: GameRules): void {
  const cells = state.world.cells;
  const cellSize = state.world.cellSize;

  for (let p = 0; p < state.players.length; p++) {
    const playerId = state.players[p].id;
    const fog = state.fog[p];
    if (!fog) continue;
    fog.visible.fill(0);

    for (const unit of state.units.values()) {
      if (unit.player !== playerId) continue;
      revealCircle(fog, unit.x, unit.z, rules.units[unit.kind].sight, cells, cellSize);
    }
    for (const building of state.buildings.values()) {
      if (building.player !== playerId) continue;
      revealCircle(fog, building.x, building.z, rules.buildings[building.kind].sight, cells, cellSize);
    }
  }
}

export class FogSystem implements System {
  readonly name = 'fog';

  update(ctx: SystemContext): void {
    updateFog(ctx.state, ctx.rules);
  }
}
