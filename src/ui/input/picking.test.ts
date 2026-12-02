import { describe, expect, it } from 'vitest';
import { Matrix4, PerspectiveCamera } from 'three';
import {
  boundsContain,
  groundBoundsFromScreen,
  intersectGround,
  nearestEntity,
  ndcFromClient,
  pointInRect,
  screenToGround,
  selectionBoxFromPoints,
  type PickCamera,
} from './picking';

/**
 * Câmera sintética: inversa de projeção identidade e mundo rotacionado 90° em X.
 * Com ela o centro da tela projeta um raio vertical passando por (0, 0, 0).
 */
function mockCamera(): PickCamera {
  return {
    projectionMatrixInverse: new Matrix4(),
    matrixWorld: new Matrix4().makeRotationX(Math.PI / 2),
  };
}

const RECT = { left: 100, top: 50, width: 800, height: 400 };

describe('pointInRect', () => {
  it('aceita o interior e as bordas, rejeita o exterior', () => {
    const box = { x: 10, y: 20, width: 30, height: 40 };
    expect(pointInRect(10, 20, box)).toBe(true);
    expect(pointInRect(40, 60, box)).toBe(true);
    expect(pointInRect(25, 40, box)).toBe(true);
    expect(pointInRect(9.9, 40, box)).toBe(false);
    expect(pointInRect(41, 40, box)).toBe(false);
  });
});

describe('selectionBoxFromPoints', () => {
  it('normaliza um arrasto para cima e para a esquerda', () => {
    expect(selectionBoxFromPoints(30, 40, 10, 20)).toEqual({ x: 10, y: 20, width: 20, height: 20 });
  });
});

describe('ndcFromClient', () => {
  it('mapeia o centro para (0, 0) e os cantos para ±1', () => {
    expect(ndcFromClient(500, 250, RECT)).toEqual({ x: 0, y: 0 });
    expect(ndcFromClient(900, 50, RECT)).toEqual({ x: 1, y: 1 });
    expect(ndcFromClient(100, 450, RECT)).toEqual({ x: -1, y: -1 });
  });
});

describe('intersectGround', () => {
  it('devolve null para raio paralelo ou apontando para cima', () => {
    expect(intersectGround(0, 5, 0, 1, 0, 0)).toBeNull();
    expect(intersectGround(0, 5, 0, 0, 1, 0)).toBeNull();
  });

  it('calcula o ponto de impacto no plano y = 0', () => {
    expect(intersectGround(0, 10, 0, 0, -2, 0)).toEqual({ x: 0, z: 0 });
    expect(intersectGround(2, 10, 3, 0, -2, 0)).toEqual({ x: 2, z: 3 });
  });
});

describe('screenToGround', () => {
  it('projeta o centro da tela na origem do mundo com a câmera mockada', () => {
    const point = screenToGround(500, 250, RECT, mockCamera());
    expect(point).not.toBeNull();
    expect(point?.x).toBeCloseTo(0, 6);
    expect(point?.z).toBeCloseTo(0, 6);
  });

  it('projeta a borda direita em x positivo', () => {
    const point = screenToGround(900, 250, RECT, mockCamera());
    expect(point?.x).toBeCloseTo(1, 6);
  });

  it('com altura de terreno, mira a superfície em vez do plano y = 0', () => {
    // Câmera em (10,10,10) olhando para a origem: o centro projeta o raio
    // (0,0,0); no plano y = 2 o mesmo raio passa por (2,2).
    const camera = new PerspectiveCamera(46, 2, 0.5, 1000);
    camera.position.set(10, 10, 10);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();

    const flat = screenToGround(500, 250, RECT, camera);
    expect(flat?.x).toBeCloseTo(0, 4);
    expect(flat?.z).toBeCloseTo(0, 4);

    const relief = screenToGround(500, 250, RECT, camera, () => 2);
    expect(relief?.x).toBeCloseTo(2, 4);
    expect(relief?.z).toBeCloseTo(2, 4);
  });

  it('a caixa de tela cobre o intervalo esperado no chão', () => {
    const bounds = groundBoundsFromScreen(RECT, mockCamera());
    expect(bounds).not.toBeNull();
    expect(bounds?.minX).toBeCloseTo(-1, 6);
    expect(bounds?.maxX).toBeCloseTo(1, 6);
    expect(bounds?.minZ).toBeCloseTo(-1, 6);
    expect(bounds?.maxZ).toBeCloseTo(1, 6);
  });
});

describe('boundsContain', () => {
  it('respeita a margem para unidades parcialmente dentro da caixa', () => {
    const bounds = { minX: 0, maxX: 10, minZ: 0, maxZ: 10 };
    expect(boundsContain(bounds, { x: 5, z: 5 })).toBe(true);
    expect(boundsContain(bounds, { x: 10.4, z: 5 })).toBe(false);
    expect(boundsContain(bounds, { x: 10.4, z: 5 }, 0.5)).toBe(true);
  });
});

describe('nearestEntity', () => {
  it('escolhe a entidade mais próxima dentro do raio + folga', () => {
    const entities = [
      { id: 1, x: 0, z: 0, radius: 0.5 },
      { id: 2, x: 3, z: 0, radius: 0.5 },
    ];
    const picked = nearestEntity({ x: 0.2, z: 0 }, entities, (entity) => entity.radius, 0.5);
    expect(picked?.id).toBe(1);
    expect(nearestEntity({ x: 1.6, z: 0 }, entities, (entity) => entity.radius, 0.5)).toBeNull();
  });
});
