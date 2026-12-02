import type { GameState } from '@/core/GameState';
import type { System, SystemContext } from './index';

/**
 * Derrota: jogador sem unidades e sem construções. Com exatamente um jogador
 * vivo restante, ele vence. `gameOver` é preenchido uma única vez.
 */
export class VictorySystem implements System {
  readonly name = 'victory';

  update(ctx: SystemContext): void {
    const { state, events } = ctx;

    for (const player of state.players) {
      if (player.defeated) continue;

      let hasEntity = false;
      for (const unit of state.units.values()) {
        if (unit.player === player.id) {
          hasEntity = true;
          break;
        }
      }
      if (!hasEntity) {
        for (const building of state.buildings.values()) {
          if (building.player === player.id) {
            hasEntity = true;
            break;
          }
        }
      }

      if (!hasEntity) {
        player.defeated = true;
        events.push({ type: 'playerDefeated', player: player.id });
      }
    }

    if (state.gameOver !== null) return;

    const alive = state.players.filter((player) => !player.defeated);
    if (state.players.length === 2 && alive.length === 1) {
      state.gameOver = { winner: alive[0].id, tick: state.tick };
    }
  }
}
