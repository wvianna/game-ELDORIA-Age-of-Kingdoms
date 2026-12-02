import { Matrix4, Vector3 } from 'three';

/**
 * Projeção tela → plano do chão e testes de contenção usados pela seleção.
 * Funções puras: nenhuma delas conhece `Game`, o render ou a câmera concreta.
 */

/** Só as duas matrizes que `Vector3.unproject` realmente lê. */
export interface PickCamera {
  readonly projectionMatrixInverse: Matrix4;
  readonly matrixWorld: Matrix4;
}

export interface ScreenRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Retângulo em coordenadas de cliente, como o overlay do HUD o desenha. */
export interface ScreenBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface GroundPoint {
  readonly x: number;
  readonly z: number;
}

export interface GroundBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export function pointInRect(px: number, py: number, rect: ScreenBox): boolean {
  return (
    px >= rect.x &&
    px <= rect.x + rect.width &&
    py >= rect.y &&
    py <= rect.y + rect.height
  );
}

/** Retângulo normalizado a partir de dois cantos arrastados. */
export function selectionBoxFromPoints(ax: number, ay: number, bx: number, by: number): ScreenBox {
  const x = Math.min(ax, bx);
  const y = Math.min(ay, by);
  return { x, y, width: Math.abs(bx - ax), height: Math.abs(by - ay) };
}

export function ndcFromClient(clientX: number, clientY: number, rect: ScreenRect): { x: number; y: number } {
  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  return { x, y };
}

/** Interseção raio-plano horizontal (`y = groundY`). Raio paralelo ou para cima → null. */
export function intersectGround(
  originX: number,
  originY: number,
  originZ: number,
  dirX: number,
  dirY: number,
  dirZ: number,
  groundY = 0,
): GroundPoint | null {
  if (Math.abs(dirY) < 1e-6) return null;
  const t = (groundY - originY) / dirY;
  if (t < 0) return null;
  return { x: originX + dirX * t, z: originZ + dirZ * t };
}

/** Altura do terreno sob uma coordenada de mundo. */
export type TerrainHeight = (x: number, z: number) => number;

/**
 * Ponto do chão sob um pixel do canvas, via as matrizes da câmera.
 *
 * Sem `terrainHeight` o alvo é o plano `y = 0`. Com ele, o ponto é refinado
 * iterativamente contra a altura do terreno: mirar num morro usando o plano
 * zero desloca o alvo horizontalmente por `altura / tan(inclinação)`, o que faz
 * cliques em unidades e árvores errarem em relevo.
 */
export function screenToGround(
  clientX: number,
  clientY: number,
  rect: ScreenRect,
  camera: PickCamera,
  terrainHeight?: TerrainHeight,
): GroundPoint | null {
  if (rect.width <= 0 || rect.height <= 0) return null;
  const ndc = ndcFromClient(clientX, clientY, rect);
  const near = new Vector3(ndc.x, ndc.y, -1)
    .applyMatrix4(camera.projectionMatrixInverse)
    .applyMatrix4(camera.matrixWorld);
  const far = new Vector3(ndc.x, ndc.y, 1)
    .applyMatrix4(camera.projectionMatrixInverse)
    .applyMatrix4(camera.matrixWorld);
  const dx = far.x - near.x;
  const dy = far.y - near.y;
  const dz = far.z - near.z;

  let point = intersectGround(near.x, near.y, near.z, dx, dy, dz);
  if (!point || !terrainHeight) return point;

  // Quatro passos bastam para encostar na superfície em encostas normais; o
  // custo é 4 avaliações de heightAt por clique, não por frame.
  for (let i = 0; i < 4; i++) {
    const next = intersectGround(near.x, near.y, near.z, dx, dy, dz, terrainHeight(point.x, point.z));
    if (!next) break;
    const moved = Math.hypot(next.x - point.x, next.z - point.z);
    point = next;
    if (moved < 1e-4) break;
  }
  return point;
}

/**
 * Caixa de tela → AABB no chão. A perspectiva gera um trapézio; o AABB é a
 * aproximação barata usada para decidir a seleção, sem raycast por malha.
 */
export function groundBoundsFromScreen(
  rect: ScreenRect,
  camera: PickCamera,
  terrainHeight?: TerrainHeight,
): GroundBounds | null {
  const corners = [
    screenToGround(rect.left, rect.top, rect, camera, terrainHeight),
    screenToGround(rect.left + rect.width, rect.top, rect, camera, terrainHeight),
    screenToGround(rect.left + rect.width, rect.top + rect.height, rect, camera, terrainHeight),
    screenToGround(rect.left, rect.top + rect.height, rect, camera, terrainHeight),
  ];
  if (corners.some((corner) => corner === null)) return null;

  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;
  for (const corner of corners) {
    if (!corner) continue;
    minX = Math.min(minX, corner.x);
    maxX = Math.max(maxX, corner.x);
    minZ = Math.min(minZ, corner.z);
    maxZ = Math.max(maxZ, corner.z);
  }
  return { minX, maxX, minZ, maxZ };
}

export function boundsContain(bounds: GroundBounds, point: GroundPoint, margin = 0): boolean {
  return (
    point.x >= bounds.minX - margin &&
    point.x <= bounds.maxX + margin &&
    point.z >= bounds.minZ - margin &&
    point.z <= bounds.maxZ + margin
  );
}

/** Entidade mais próxima do ponto, respeitando raio próprio + folga de clique. */
export function nearestEntity<T extends { readonly x: number; readonly z: number }>(
  point: GroundPoint,
  candidates: Iterable<T>,
  radiusOf: (item: T) => number,
  tolerance = 0.8,
): T | null {
  let best: T | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const item of candidates) {
    const dx = item.x - point.x;
    const dz = item.z - point.z;
    const distance = Math.sqrt(dx * dx + dz * dz);
    if (distance > radiusOf(item) + tolerance) continue;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = item;
    }
  }
  return best;
}
