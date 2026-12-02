// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import type { PlayerState, Snapshot } from '@/core/GameState';
import type { WorldData } from '@/core/WorldData';
import ResourceBar from './ResourceBar.vue';

function makeWorld(): WorldData {
  const cells = 4;
  return {
    seed: 3,
    cells,
    cellSize: 1,
    heights: new Float32Array((cells + 1) * (cells + 1)),
    biomes: new Uint8Array(cells * cells),
    walkable: new Uint8Array(cells * cells).fill(1),
    resources: [],
  };
}

function makeSnapshot(tick: number, player: Partial<PlayerState> = {}): Snapshot {
  const world = makeWorld();
  const players: PlayerState[] = [
    {
      id: 0,
      faction: 'dawn',
      isHuman: true,
      gold: 120,
      wood: 80,
      stone: 30,
      food: 45,
      population: 3,
      populationCap: 20,
      defeated: false,
      ...player,
    },
  ];
  return {
    tick,
    seed: world.seed,
    world,
    players,
    units: new Map(),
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

describe('ResourceBar', () => {
  it('renderiza recursos, população e tempo do jogador humano', () => {
    const wrapper = mount(ResourceBar, {
      props: { snapshot: makeSnapshot(300), revision: 1 },
    });

    expect(wrapper.get('[data-testid="res-gold"]').text()).toContain('120');
    expect(wrapper.get('[data-testid="res-wood"]').text()).toContain('80');
    expect(wrapper.get('[data-testid="res-stone"]').text()).toContain('30');
    expect(wrapper.get('[data-testid="res-food"]').text()).toContain('45');
    expect(wrapper.get('[data-testid="res-population"]').text()).toContain('3/20');
    // 300 ticks a 30 Hz = 10 s.
    expect(wrapper.get('[data-testid="res-time"]').text()).toContain('00:10');
  });

  it('atualiza os valores quando o snapshot sincronizado muda', async () => {
    const wrapper = mount(ResourceBar, {
      props: { snapshot: makeSnapshot(300), revision: 1 },
    });

    await wrapper.setProps({
      snapshot: makeSnapshot(630, { gold: 999, population: 4, populationCap: 24 }),
      revision: 2,
    });

    expect(wrapper.get('[data-testid="res-gold"]').text()).toContain('999');
    expect(wrapper.get('[data-testid="res-population"]').text()).toContain('4/24');
    expect(wrapper.get('[data-testid="res-time"]').text()).toContain('00:21');
  });
});
