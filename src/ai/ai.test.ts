import { describe, expect, it, vi } from 'vitest';
import { commandKey } from '@/core/Command';
import { Game } from '@/core/Game';
import type { GameState, UnitState } from '@/core/GameState';
import type { WorldData } from '@/core/WorldData';
import { GAME_RULES } from '@/data';
import { createBuilding, createUnit, removeUnit } from '@/entities/EntityStore';
import { generateWorld } from '@/procedural/terrain';
import { createAIController } from './AIController';
import { Action, Condition, Inverter, Selector, Sequence } from './BehaviorTree';
import { createBlackboard, type AIContext } from './Blackboard';
import { buildView, createNavigation } from './perception';
import { evaluateTactical } from './TacticalAI';

const worlds = new Map<number, WorldData>();

function worldOf(seed: number): WorldData {
  let world = worlds.get(seed);
  if (!world) {
    world = generateWorld(seed, 'small');
    worlds.set(seed, world);
  }
  return world;
}

function makeGame(seed: number): Game {
  return new Game({
    world: worldOf(seed),
    seed,
    mapSize: 'small',
    rules: GAME_RULES,
    humanPlayers: 1,
  });
}

function townhall(state: GameState, player: number) {
  const building = [...state.buildings.values()].find(
    (candidate) => candidate.player === player && candidate.kind === 'townhall',
  );
  if (!building) throw new Error(`townhall do jogador ${player} ausente`);
  return building;
}

/** Marca um nó como explorado — o gerador nunca coloca recurso dentro da visão inicial. */
function revealNearestResource(state: GameState, player: number, hall: { x: number; z: number }): void {
  let nearest: { x: number; z: number; id: number } | null = null;
  let best = Number.POSITIVE_INFINITY;
  for (const node of state.resourceNodes.values()) {
    const dx = node.x - hall.x;
    const dz = node.z - hall.z;
    const distance = dx * dx + dz * dz;
    if (distance < best) {
      best = distance;
      nearest = node;
    }
  }
  if (!nearest) throw new Error('nenhum recurso no mundo');
  const index = Math.floor(nearest.z) * state.world.cells + Math.floor(nearest.x);
  state.fog[player].explored[index] = 1;
}

function freeRect(state: GameState, footprint: number): { cx: number; cz: number } {
  const nav = state.navigation;
  for (let cz = 0; cz <= nav.height - footprint; cz++) {
    for (let cx = 0; cx <= nav.width - footprint; cx++) {
      let free = true;
      for (let z = cz; z < cz + footprint && free; z++) {
        for (let x = cx; x < cx + footprint; x++) {
          if (!nav.isWalkable(x, z)) {
            free = false;
            break;
          }
        }
      }
      if (free) return { cx, cz };
    }
  }
  throw new Error('nenhum footprint livre');
}

type QueuedCommand = Parameters<Game['queueCommand']>[0];

function commandsOf(spy: { mock: { calls: [QueuedCommand][] } }): QueuedCommand[] {
  return spy.mock.calls.map((call) => call[0]);
}

function makeContext(game: Game, board = createBlackboard(1, 'easy', game.snapshot().seed)): AIContext {
  const view = buildView(game.snapshot(), 1);
  return {
    player: 1,
    tick: game.snapshot().tick,
    rules: game.rules,
    view,
    board,
    nav: createNavigation(game.snapshot().world, view),
    emit: () => undefined,
  };
}

describe('BehaviorTree', () => {
  it('compõe sequência, seletor, inversor e condição', () => {
    const success = new Action<number>('ok', () => 'success');
    const failure = new Action<number>('fail', () => 'failure');

    expect(new Sequence<number>([success, success]).tick(0)).toBe('success');
    expect(new Sequence<number>([success, failure]).tick(0)).toBe('failure');
    expect(new Selector<number>([failure, success]).tick(0)).toBe('success');
    expect(new Inverter<number>(failure).tick(0)).toBe('success');
    expect(new Condition<number>('positivo', (value) => value > 0).tick(1)).toBe('success');
    expect(new Condition<number>('positivo', (value) => value > 0).tick(0)).toBe('failure');
  });

  it('running preserva o cursor da sequência até o filho concluir', () => {
    let ticks = 0;
    const pending = new Action<number>('pendente', () => {
      ticks += 1;
      return ticks < 2 ? 'running' : 'success';
    });
    const sequence = new Sequence<number>([pending, new Action<number>('fim', () => 'success')]);

    expect(sequence.tick(0)).toBe('running');
    expect(sequence.tick(0)).toBe('success');
  });
});

describe('percepção honesta', () => {
  it('inimigo fora da visão não entra na visão da IA; visível entra', () => {
    const game = makeGame(101);
    const state = game.state;
    const hall = townhall(state, 1);
    const visible = createUnit(state, game.rules, 0, 'swordsman', hall.x + 3, hall.z + 3);
    const hidden = createUnit(state, game.rules, 0, 'swordsman', 8, 8);

    game.step();

    const hiddenCell = Math.floor(hidden.z) * state.world.cells + Math.floor(hidden.x);
    expect(state.fog[1].visible[hiddenCell]).toBe(0);
    expect(state.fog[1].explored[hiddenCell]).toBe(0);

    const view = buildView(game.snapshot(), 1);
    const ids = view.enemies.map((enemy) => enemy.id);
    expect(ids).toContain(visible.id);
    expect(ids).not.toContain(hidden.id);
  });
});

describe('economia', () => {
  it('trabalhador ocioso recebe ordem de coleta', () => {
    const game = makeGame(202);
    const state = game.state;
    // O fog só é preenchido depois do primeiro tick; sem visão não há recurso honesto.
    game.step();
    revealNearestResource(state, 1, townhall(state, 1));
    const ai = createAIController(1, 'normal');
    const spy = vi.spyOn(game, 'queueCommand');

    ai.think(game);

    const gathers = commandsOf(spy).filter((command) => command.type === 'gather' && command.player === 1);
    expect(gathers.length).toBeGreaterThan(0);
    for (const command of gathers) {
      expect(command.entities.length).toBeGreaterThan(0);
      for (const id of command.entities) {
        const unit = game.state.units.get(id);
        expect(unit?.player).toBe(1);
        expect(unit?.kind).toBe('worker');
      }
    }
  });
});

describe('militar', () => {
  it('com recursos e barracks completa, emite train', () => {
    const game = makeGame(303);
    const state = game.state;
    const spot = freeRect(state, 3);
    const barracks = createBuilding(state, game.rules, 1, 'barracks', spot.cx, spot.cz, true);
    const ai = createAIController(1, 'normal');
    const spy = vi.spyOn(game, 'queueCommand');

    ai.think(game);

    const train = commandsOf(spy).find(
      (command) => command.type === 'train' && command.player === 1 && command.kind === 'swordsman',
    );
    expect(train).toBeDefined();
    expect(train?.entities).toContain(barracks.id);
  });
});

describe('tática', () => {
  it('exército cheio sem inimigos ataca; exército destruído volta para economia', () => {
    const game = makeGame(404);
    const state = game.state;
    const hall = townhall(state, 1);
    const army: UnitState[] = [];
    for (let i = 0; i < 8; i++) {
      army.push(
        createUnit(
          state,
          game.rules,
          1,
          'swordsman',
          hall.x + 4 + (i % 4) * 0.8,
          hall.z + 4 + Math.floor(i / 4) * 0.8,
        ),
      );
    }
    game.step();

    const ctx = makeContext(game);
    expect(evaluateTactical(ctx)).toBe('attack');

    for (const unit of army) removeUnit(state, unit.id);
    const emptyView = buildView(game.snapshot(), 1);
    expect(evaluateTactical({ ...ctx, view: emptyView })).toBe('economy');
  });

  it('defende quando há inimigo visível perto do townhall', () => {
    const game = makeGame(414);
    const state = game.state;
    const hall = townhall(state, 1);
    createUnit(state, game.rules, 1, 'swordsman', hall.x + 2, hall.z + 6);
    createUnit(state, game.rules, 0, 'swordsman', hall.x + 10, hall.z + 2);
    game.step();

    const ctx = makeContext(game);
    expect(evaluateTactical(ctx)).toBe('defend');
  });
});

describe('contratos de comando', () => {
  it('nunca referencia entidade de outro jogador', () => {
    const game = makeGame(505);
    const ai = createAIController(1, 'hard');
    const spy = vi.spyOn(game, 'queueCommand');

    ai.think(game);
    const commands = commandsOf(spy);
    expect(commands.length).toBeGreaterThan(0);

    for (const command of commands) {
      expect(command.player).toBe(1);
      for (const id of command.entities) {
        const owner = game.state.units.get(id)?.player ?? game.state.buildings.get(id)?.player;
        expect(owner).toBe(1);
      }
      if (command.targetEntity !== undefined) {
        const target =
          game.state.units.get(command.targetEntity) ??
          game.state.buildings.get(command.targetEntity) ??
          game.state.resourceNodes.get(command.targetEntity);
        expect(target).toBeDefined();
      }
      if (command.type === 'build') {
        expect(command.targetX).toBeTypeOf('number');
        expect(command.targetZ).toBeTypeOf('number');
      }
    }
  });

  it('dois think consecutivos não repetem comandos idênticos', () => {
    const game = makeGame(606);
    const ai = createAIController(1, 'normal');
    const spy = vi.spyOn(game, 'queueCommand');

    ai.think(game);
    const firstCount = spy.mock.calls.length;
    expect(firstCount).toBeGreaterThan(0);

    ai.think(game);
    expect(spy.mock.calls.length).toBe(firstCount);
  });
});

describe('soak headless', () => {
  it('3000 ticks com seed fixa não travam nem emitem comando inválido', () => {
    const game = makeGame(707);
    const ai = createAIController(1, 'hard');
    const spy = vi.spyOn(game, 'queueCommand');

    for (let tick = 0; tick < 3000; tick++) {
      ai.update(game);
      game.step();
    }

    const commands = commandsOf(spy);
    expect(commands.length).toBeGreaterThan(0);
    for (const command of commands) {
      expect(command.player).toBe(1);
      for (const id of command.entities) {
        const owner = game.state.units.get(id)?.player ?? game.state.buildings.get(id)?.player;
        expect(owner).toBe(1);
      }
    }
    for (const unit of game.state.units.values()) {
      expect(Number.isFinite(unit.x)).toBe(true);
      expect(Number.isFinite(unit.z)).toBe(true);
      expect(Number.isFinite(unit.hp)).toBe(true);
    }
  });

  it('mesma seed produz a mesma sequência de comandos', () => {
    const run = (): string[] => {
      const game = makeGame(808);
      const ai = createAIController(1, 'normal');
      const spy = vi.spyOn(game, 'queueCommand');
      for (let tick = 0; tick < 180; tick++) {
        ai.update(game);
        game.step();
      }
      return spy.mock.calls.map((call) => commandKey(call[0]));
    };

    expect(run()).toEqual(run());
  });
});
