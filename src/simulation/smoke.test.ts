import { describe, expect, it } from 'vitest';
import { Game } from '@/core/Game';
import { createAIController } from '@/ai/AIController';
import { generateWorld } from '@/procedural/terrain';

/** Seed fixa dos testes de fumaça: mesma partida, mesmas métricas. */
const SEED = 1234;

interface RunMetrics {
  readonly game: Game;
  /** Primeiro tick em que o jogador 0 perdeu HP (ou uma entidade sua morreu). */
  readonly firstDamageTick: number | null;
  /** Ticks em que alguma unidade de combate da IA tinha ordem attack/attackMove. */
  readonly attackOrderTicks: ReadonlySet<number>;
  /** Soma de todas as reduções de ouro (prova de gasto real, não de renda). */
  readonly goldSpent: number;
  readonly goldNow: number;
  readonly goldEverPositive: boolean;
  /** HP total (unidades + construções) por jogador ao final da execução. */
  readonly totalHp: readonly [number, number];
}

/**
 * Partida headless completa: mundo procedural + Game + IA normal. Amostra a
 * cada tick o que os critérios de aceitação exigem (exército, ouro, ordens e dano).
 */
function play(ticks: number): RunMetrics {
  const world = generateWorld(SEED, 'small');
  const game = new Game({ world, seed: SEED, mapSize: 'small', humanPlayers: 1 });
  const ai = createAIController(1, 'normal');

  let firstDamageTick: number | null = null;
  const attackOrderTicks = new Set<number>();
  let goldSpent = 0;
  let goldEverPositive = false;
  let previousGold = game.state.players[1].gold;

  const recordDamage = (): void => {
    if (firstDamageTick !== null) return;
    for (const unit of game.state.units.values()) {
      if (unit.player === 0 && unit.hp < unit.maxHp) {
        firstDamageTick = game.state.tick;
        return;
      }
    }
    for (const building of game.state.buildings.values()) {
      if (building.player === 0 && building.hp < building.maxHp) {
        firstDamageTick = game.state.tick;
        return;
      }
    }
  };

  const unsubscribe = game.on('entityDied', (event) => {
    if (event.player === 0 && firstDamageTick === null) firstDamageTick = game.state.tick;
  });

  for (let tick = 0; tick < ticks; tick++) {
    ai.update(game);
    game.step();

    const self = game.state.players[1];
    if (self.gold < previousGold) goldSpent += previousGold - self.gold;
    previousGold = self.gold;
    if (self.gold > 0) goldEverPositive = true;

    for (const unit of game.state.units.values()) {
      if (unit.player !== 1 || unit.kind === 'worker') continue;
      if (unit.order.type === 'attack' || unit.order.type === 'attackMove') {
        attackOrderTicks.add(game.state.tick);
      }
    }
    recordDamage();
  }
  unsubscribe();

  return {
    game,
    firstDamageTick,
    attackOrderTicks,
    goldSpent,
    goldNow: game.state.players[1].gold,
    goldEverPositive,
    totalHp: [totalHp(game, 0), totalHp(game, 1)],
  };
}

function totalHp(game: Game, player: number): number {
  let total = 0;
  for (const unit of game.state.units.values()) {
    if (unit.player === player) total += unit.hp;
  }
  for (const building of game.state.buildings.values()) {
    if (building.player === player) total += building.hp;
  }
  return total;
}

function militaryOf(game: Game, player: number): { alive: number; queued: number } {
  let alive = 0;
  let queued = 0;
  for (const unit of game.state.units.values()) {
    if (unit.player === player && unit.kind !== 'worker') alive += 1;
  }
  for (const building of game.state.buildings.values()) {
    if (building.player === player) queued += building.trainQueue.length;
  }
  return { alive, queued };
}

/**
 * Fumaça de integração real: mundo procedural + Game + IA, 3000 ticks sem
 * navegador. Prova que o jogo joga (economia, construção, treino) e que
 * invariantes do estado se mantêm. É a cobertura que os testes de unidade de
 * sistema não dão sozinhos.
 */
describe('fumaça headless: partida completa', () => {
  it('3000 ticks com IA normal constroem ou treinam sem violar invariantes', () => {
    const world = generateWorld(1234, 'small');
    const game = new Game({ world, seed: 1234, mapSize: 'small', humanPlayers: 1 });
    const ai = createAIController(1, 'normal');

    expect(() => {
      for (let tick = 0; tick < 3000; tick++) {
        ai.update(game);
        game.step();
      }
    }).not.toThrow();

    const state = game.state;
    expect(state.tick).toBe(3000);

    // (a) A IA progrediu: construiu algo além da prefeitura inicial ou tem mais de 4 unidades.
    const aiBuildings = [...state.buildings.values()].filter(
      (building) => building.player === 1 && building.complete && building.kind !== 'townhall',
    );
    const aiUnits = [...state.units.values()].filter((unit) => unit.player === 1);
    expect(aiBuildings.length > 0 || aiUnits.length > 4).toBe(true);

    // (b/d) Recursos de ambos os jogadores finitos e não negativos.
    for (const player of state.players) {
      for (const resource of [player.gold, player.wood, player.stone, player.food] as const) {
        expect(Number.isFinite(resource)).toBe(true);
        expect(resource).toBeGreaterThanOrEqual(0);
      }
    }

    // (e) Nenhuma unidade viva com hp inválido.
    for (const unit of state.units.values()) {
      expect(unit.hp).toBeGreaterThan(0);
      expect(unit.hp).toBeLessThanOrEqual(unit.maxHp);
    }

    // (f) Nenhuma unidade fora dos limites do mapa.
    const bound = world.cells * world.cellSize;
    for (const unit of state.units.values()) {
      expect(unit.x).toBeGreaterThanOrEqual(0);
      expect(unit.x).toBeLessThanOrEqual(bound);
      expect(unit.z).toBeGreaterThanOrEqual(0);
      expect(unit.z).toBeLessThanOrEqual(bound);
    }
  });

  it('3000 ticks: a IA tem ao menos 3 unidades militares vivas ou em fila', () => {
    const run = play(3000);
    const { alive, queued } = militaryOf(run.game, 1);

    expect(alive + queued).toBeGreaterThanOrEqual(3);
  });

  it('3000 ticks: o ouro da IA não fica travado', () => {
    const run = play(3000);

    expect(run.goldEverPositive).toBe(true);
    // Ouro gasto + ouro atual acima do estoque inicial prova renda de ouro real.
    expect(run.goldSpent + run.goldNow).toBeGreaterThan(400);
  });

  it('9000 ticks: a IA emite attackMove/attack em direção ao inimigo', () => {
    const run = play(9000);

    expect(run.attackOrderTicks.size).toBeGreaterThan(0);
  });

  it('até 15000 ticks: a IA causa dano ao jogador 0', () => {
    const run = play(15000);

    expect(
      run.firstDamageTick,
      `primeiro dano no tick ${run.firstDamageTick ?? 'nenhum (limite 15000)'}`,
    ).not.toBeNull();
    expect(run.firstDamageTick!).toBeLessThanOrEqual(15000);
  });

  it('determinismo: duas execuções de 9000 ticks são idênticas', () => {
    const first = play(9000);
    const second = play(9000);

    expect(first.firstDamageTick).toBe(second.firstDamageTick);
    expect(first.totalHp).toEqual(second.totalHp);
  });
});
