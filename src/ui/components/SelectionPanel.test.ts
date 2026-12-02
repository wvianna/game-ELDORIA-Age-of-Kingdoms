// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { GAME_RULES } from '@/data';
import type { PlayerState, Snapshot, UnitState } from '@/core/GameState';
import type { WorldData } from '@/core/WorldData';
import type { UnitKind } from '@/core/Types';
import SelectionPanel from './SelectionPanel.vue';

function makeWorld(): WorldData {
  const cells = 4;
  return {
    seed: 11,
    cells,
    cellSize: 1,
    heights: new Float32Array((cells + 1) * (cells + 1)),
    biomes: new Uint8Array(cells * cells),
    walkable: new Uint8Array(cells * cells).fill(1),
    resources: [],
  };
}

function makeUnit(id: number, kind: UnitKind, hp: number, maxHp: number): UnitState {
  return {
    id,
    player: 0,
    kind,
    x: id,
    z: 0,
    facing: 0,
    hp,
    maxHp,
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

function makeSnapshot(units: readonly UnitState[]): Snapshot {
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
    },
  ];
  const map = new Map<number, UnitState>();
  for (const unit of units) map.set(unit.id, unit);
  return {
    tick: 0,
    seed: world.seed,
    world,
    players,
    units: map,
    buildings: new Map(),
    resourceNodes: new Map(),
    fog: players.map(() => ({
      explored: new Uint8Array(world.cells * world.cells),
      visible: new Uint8Array(world.cells * world.cells),
    })),
    mapSize: world.cells,
    gameOver: null,
  };
}

describe('SelectionPanel', () => {
  it('com uma unidade mostra nome e vida', () => {
    const snapshot = makeSnapshot([makeUnit(1, 'worker', 45, 60)]);
    const wrapper = mount(SelectionPanel, {
      props: { snapshot, revision: 1, selection: [1], rules: GAME_RULES },
    });

    expect(wrapper.get('[data-testid="selection-name"]').text()).toBe('Trabalhador');
    expect(wrapper.get('[data-testid="selection-hp"]').text()).toContain('45 / 60');
  });

  it('com três unidades mostra a contagem e a soma de vida', () => {
    const snapshot = makeSnapshot([
      makeUnit(1, 'worker', 40, 60),
      makeUnit(2, 'worker', 60, 60),
      makeUnit(3, 'swordsman', 50, 60),
    ]);
    const wrapper = mount(SelectionPanel, {
      props: { snapshot, revision: 1, selection: [1, 2, 3], rules: GAME_RULES },
    });

    expect(wrapper.get('[data-testid="selection-count"]').text()).toBe('3 unidades');
    expect(wrapper.get('[data-testid="selection-hp"]').text()).toContain('150 / 180');
  });
});
