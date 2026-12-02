import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import type { PlayerState, Snapshot, UnitState } from '@/core/GameState';
import type { WorldData } from '@/core/WorldData';
import { HUD_SYNC_INTERVAL_MS, useGameStore } from './gameStore';

function makeWorld(): WorldData {
  const cells = 4;
  return {
    seed: 7,
    cells,
    cellSize: 1,
    heights: new Float32Array((cells + 1) * (cells + 1)),
    biomes: new Uint8Array(cells * cells),
    walkable: new Uint8Array(cells * cells).fill(1),
    resources: [],
  };
}

function makePlayer(): PlayerState {
  return {
    id: 0,
    faction: 'dawn',
    isHuman: true,
    gold: 400,
    wood: 400,
    stone: 200,
    food: 300,
    population: 2,
    populationCap: 20,
    defeated: false,
  };
}

function makeUnit(id: number): UnitState {
  return {
    id,
    player: 0,
    kind: 'worker',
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

function makeSnapshot(unitIds: readonly number[]): Snapshot {
  const world = makeWorld();
  const players = [makePlayer()];
  const units = new Map<number, UnitState>();
  for (const id of unitIds) units.set(id, makeUnit(id));
  return {
    tick: 0,
    seed: world.seed,
    world,
    players,
    units,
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

beforeEach(() => {
  setActivePinia(createPinia());
});

describe('gameStore — grupos de controle', () => {
  it('guarda a seleção atual e a recupera ordenada por id', () => {
    const store = useGameStore();
    store.sync(makeSnapshot([1, 2, 3]), 1000);

    store.select([3, 1]);
    store.assignGroup(2);
    store.select([]);
    expect(store.selected).toEqual([]);

    store.selectGroup(2);
    expect(store.selected).toEqual([1, 3]);
  });

  it('descarta do grupo ids que morreram desde a criação', () => {
    const store = useGameStore();
    store.sync(makeSnapshot([1, 2]), 1000);
    store.select([1, 2]);
    store.assignGroup(1);

    store.sync(makeSnapshot([1]), 1200);
    store.selectGroup(1);

    expect(store.selected).toEqual([1]);
  });

  it('seleção aditiva alterna um id já selecionado', () => {
    const store = useGameStore();
    store.sync(makeSnapshot([1, 2]), 1000);

    store.select([1]);
    store.select([2], true);
    expect(store.selected).toEqual([1, 2]);

    store.select([1], true);
    expect(store.selected).toEqual([2]);
  });
});

describe('gameStore — sincronização do HUD', () => {
  it('limita a troca de snapshot a 10 Hz', () => {
    const store = useGameStore();

    expect(store.sync(makeSnapshot([1]), 1000)).toBe(true);
    expect(store.sync(makeSnapshot([1]), 1000 + HUD_SYNC_INTERVAL_MS - 1)).toBe(false);
    expect(store.revision).toBe(1);

    expect(store.sync(makeSnapshot([1]), 1000 + HUD_SYNC_INTERVAL_MS)).toBe(true);
    expect(store.revision).toBe(2);
  });

  it('expõe o jogador humano a partir do snapshot', () => {
    const store = useGameStore();
    store.sync(makeSnapshot([1]), 1000);

    expect(store.humanPlayer?.id).toBe(0);
    expect(store.humanPlayer?.gold).toBe(400);
  });
});
