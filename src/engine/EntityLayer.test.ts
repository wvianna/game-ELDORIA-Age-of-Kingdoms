import { describe, expect, it } from 'vitest';
import { InstancedMesh } from 'three';
import { DEFAULT_SEED } from '@/core/Configuration';
import { GAME_RULES } from '@/data';
import { createGameState } from '@/entities/createState';
import { generateWorld } from '@/procedural/terrain';
import { createEntityLayer, needsAnimationUpdate, needsMatrixUpdate } from './EntityLayer';

describe('needsMatrixUpdate', () => {
  it('escreve quando não há cache', () => {
    expect(needsMatrixUpdate(undefined, 1, 2, 3, 0, 1, 0)).toBe(true);
  });

  it('não reenvia quando posição, rotação, escala e slot são iguais', () => {
    const previous = { x: 1, y: 2, z: 3, facing: 0.5, scaleY: 1, slot: 7 };
    expect(needsMatrixUpdate(previous, 1, 2, 3, 0.5, 1, 7)).toBe(false);
  });

  it('reenvia quando uma unidade se move', () => {
    const previous = { x: 1, y: 2, z: 3, facing: 0.5, scaleY: 1, slot: 7 };
    expect(needsMatrixUpdate(previous, 1.5, 2, 3, 0.5, 1, 7)).toBe(true);
    expect(needsMatrixUpdate(previous, 1, 2, 3.5, 0.5, 1, 7)).toBe(true);
  });

  it('reenvia quando o slot muda mesmo sem mover', () => {
    const previous = { x: 1, y: 2, z: 3, facing: 0.5, scaleY: 1, slot: 7 };
    expect(needsMatrixUpdate(previous, 1, 2, 3, 0.5, 1, 8)).toBe(true);
  });

  it('reenvia quando a obra cresce (escala vertical)', () => {
    const previous = { x: 1, y: 2, z: 3, facing: 0, scaleY: 0.5, slot: 0 };
    expect(needsMatrixUpdate(previous, 1, 2, 3, 0, 0.8, 0)).toBe(true);
  });
});

describe('needsAnimationUpdate', () => {
  it('unidade parada não reenvia o atributo de animação', () => {
    const previous = { animTime: 4, moving: false, slot: 2 };
    expect(needsAnimationUpdate(previous, 4.5, false, 2)).toBe(false);
  });

  it('unidade andando reenvia a fase', () => {
    const previous = { animTime: 4, moving: true, slot: 2 };
    expect(needsAnimationUpdate(previous, 4.5, true, 2)).toBe(true);
  });

  it('transição de parada e troca de slot reenviam', () => {
    const previous = { animTime: 4, moving: true, slot: 2 };
    expect(needsAnimationUpdate(previous, 5, false, 2)).toBe(true);
    expect(needsAnimationUpdate(previous, 5, true, 3)).toBe(true);
  });
});

describe('createEntityLayer (sem GPU)', () => {
  function setup() {
    const world = generateWorld(DEFAULT_SEED, 'small');
    const state = createGameState({
      seed: DEFAULT_SEED,
      mapSize: 'small',
      rules: GAME_RULES,
      world,
    });
    const layer = createEntityLayer(world, GAME_RULES);
    const meshes = () =>
      layer.group.children.filter((child): child is InstancedMesh => child instanceof InstancedMesh);
    return { world, state, layer, meshes };
  }

  it('desenha as entidades iniciais do snapshot', () => {
    const { state, layer, meshes } = setup();
    layer.sync(state, [], 0);

    const visible = meshes().filter((mesh) => mesh.visible && mesh.count > 0);
    expect(visible.length).toBeGreaterThan(0);
    expect(visible.some((mesh) => mesh.count >= 4)).toBe(true);

    layer.dispose();
  });

  it('não reenvia instanceMatrix quando nada muda entre dois syncs', () => {
    const { state, layer, meshes } = setup();
    layer.sync(state, [], 0);
    const before = meshes().map((mesh) => mesh.instanceMatrix.version);

    layer.sync(state, [], 0);
    const after = meshes().map((mesh) => mesh.instanceMatrix.version);

    expect(after).toEqual(before);
    layer.dispose();
  });

  it('reenvia instanceMatrix quando uma unidade se move', () => {
    const { state, layer, meshes } = setup();
    layer.sync(state, [], 0);
    const before = meshes().map((mesh) => mesh.instanceMatrix.version);

    const unit = state.units.values().next().value;
    expect(unit).toBeDefined();
    if (unit) unit.x += 2;

    layer.sync(state, [], 0);
    const after = meshes().map((mesh) => mesh.instanceMatrix.version);

    expect(after).not.toEqual(before);
    layer.dispose();
  });
});
