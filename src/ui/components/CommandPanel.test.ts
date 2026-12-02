// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { GAME_RULES } from '@/data';
import type { BuildingState, PlayerState, Snapshot, UnitState } from '@/core/GameState';
import type { WorldData } from '@/core/WorldData';
import type { UnitKind } from '@/core/Types';
import CommandPanel from './CommandPanel.vue';

function makeWorld(): WorldData {
  const cells = 8;
  return {
    seed: 5,
    cells,
    cellSize: 1,
    heights: new Float32Array((cells + 1) * (cells + 1)),
    biomes: new Uint8Array(cells * cells),
    walkable: new Uint8Array(cells * cells).fill(1),
    resources: [],
  };
}

function makeUnit(id: number, kind: UnitKind): UnitState {
  return {
    id,
    player: 0,
    kind,
    x: id,
    z: 0,
    facing: 0,
    hp: 60,
    maxHp: 60,
    order: { type: 'idle' },
    path: null,
    pathIndex: 0,
    cooldown: 0,
    carry: null,
    animTime: 0,
    radius: 0.42,
    speed: 2.6,
  };
}

function makeBarracks(id: number): BuildingState {
  return {
    id,
    player: 0,
    kind: 'barracks',
    cellX: 2,
    cellZ: 2,
    footprint: 3,
    x: 3,
    z: 3,
    hp: 900,
    maxHp: 900,
    progress: 1,
    complete: true,
    trainQueue: [],
    rallyX: 3,
    rallyZ: 3,
  };
}

function makeSnapshot(
  units: readonly UnitState[],
  buildings: readonly BuildingState[],
  player: Partial<PlayerState> = {},
): Snapshot {
  const world = makeWorld();
  const players: PlayerState[] = [
    {
      id: 0,
      faction: 'dawn',
      isHuman: true,
      gold: 400,
      wood: 400,
      stone: 200,
      food: 300,
      population: units.length,
      populationCap: 20,
      defeated: false,
      ...player,
    },
  ];
  return {
    tick: 0,
    seed: world.seed,
    world,
    players,
    units: new Map(units.map((unit) => [unit.id, unit])),
    buildings: new Map(buildings.map((building) => [building.id, building])),
    resourceNodes: new Map(),
    fog: players.map(() => ({
      explored: new Uint8Array(world.cells * world.cells),
      visible: new Uint8Array(world.cells * world.cells),
    })),
    mapSize: world.cells,
    gameOver: null,
  };
}

describe('CommandPanel', () => {
  it('oferece Construir para trabalhador selecionado', () => {
    const snapshot = makeSnapshot([makeUnit(1, 'worker')], []);
    const wrapper = mount(CommandPanel, {
      props: { snapshot, revision: 1, selection: [1], rules: GAME_RULES, interaction: null },
    });

    expect(wrapper.find('[data-testid="cmd-build"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="cmd-gather"]').exists()).toBe(true);
  });

  it('não oferece Construir para unidade de combate', () => {
    const snapshot = makeSnapshot([makeUnit(1, 'swordsman')], []);
    const wrapper = mount(CommandPanel, {
      props: { snapshot, revision: 1, selection: [1], rules: GAME_RULES, interaction: null },
    });

    expect(wrapper.find('[data-testid="cmd-build"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="cmd-gather"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="cmd-attack"]').exists()).toBe(true);
  });

  it('emite train com o kind e a construção corretos ao clicar no treino', async () => {
    const snapshot = makeSnapshot([], [makeBarracks(7)]);
    const wrapper = mount(CommandPanel, {
      props: { snapshot, revision: 1, selection: [7], rules: GAME_RULES, interaction: null },
    });

    await wrapper.get('[data-testid="train-swordsman"]').trigger('click');

    expect(wrapper.emitted('command')?.[0]?.[0]).toMatchObject({
      type: 'train',
      player: 0,
      entities: [7],
      kind: 'swordsman',
    });
  });

  it('desabilita o treino sem recursos e explica o motivo no title', () => {
    const snapshot = makeSnapshot([], [makeBarracks(7)], {
      gold: 0,
      wood: 0,
      stone: 0,
      food: 0,
    });
    const wrapper = mount(CommandPanel, {
      props: { snapshot, revision: 1, selection: [7], rules: GAME_RULES, interaction: null },
    });

    const button = wrapper.get('[data-testid="train-swordsman"]');
    expect(button.attributes('disabled')).toBeDefined();
    expect(button.attributes('title')).toContain('Falta');
  });
});
