/**
 * Vegetação e rochas instanciadas.
 *
 * Orçamento: 4600 árvores em 2 draw calls (tronco + copa) e 2200 rochas em 1
 * draw call — memória de matriz constante, custo de CPU por frame zero. A
 * densidade é definida por célula e modulada por ruído de moita, o que evita o
 * aspecto de ruído branco. O mapa grande reduz a densidade por área para manter
 * a contagem total; memorial §20 e §21.
 *
 * A copa balança no vertex shader (uniform de tempo), sem animação no CPU.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
} from 'three';
import { Biome, heightAt, type WorldData } from '@/core/WorldData';
import { SeededRandom } from '@/core/SeededRandom';
import { fbm2D } from '@/procedural/noise';
import { SEA_LEVEL, SPAWN_SAFE_RADIUS, spawnCenters } from '@/procedural/terrain';
import { VEGETATION_COLORS } from './palette';

export interface Vegetation {
  readonly group: Group;
  update(deltaSeconds: number): void;
  dispose(): void;
}

const TREE_CAPACITY = 4600;
const ROCK_CAPACITY = 2200;

/** Índice = BiomeId. Ordem: TemperateForest, EnchantedForest, Plains, Desert, Mountain, Swamp. */
const TREE_DENSITY: readonly number[] = [0.13, 0.16, 0.022, 0, 0.015, 0.07];
const ROCK_DENSITY: readonly number[] = [0.01, 0.01, 0.016, 0.05, 0.12, 0.02];

const TAU = Math.PI * 2;

function mergeParts(parts: readonly BufferGeometry[]): BufferGeometry {
  const flat: BufferGeometry[] = [];
  for (const part of parts) {
    if (part.index) {
      flat.push(part.toNonIndexed());
      part.dispose();
    } else {
      flat.push(part);
    }
  }

  let vertexCount = 0;
  for (const geometry of flat) {
    vertexCount += geometry.getAttribute('position').count;
  }

  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  let offset = 0;
  for (const geometry of flat) {
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    positions.set(position.array as Float32Array, offset * 3);
    normals.set(normal.array as Float32Array, offset * 3);
    offset += position.count;
    geometry.dispose();
  }

  const merged = new BufferGeometry();
  merged.setAttribute('position', new BufferAttribute(positions, 3));
  merged.setAttribute('normal', new BufferAttribute(normals, 3));
  return merged;
}

/** Árvore unitária: base em y=0, altura ~1.4. O mesmo matrix posiciona tronco e copa. */
function buildTrunkGeometry(): BufferGeometry {
  const trunk = new CylinderGeometry(0.055, 0.095, 0.62, 6, 1);
  trunk.translate(0, 0.31, 0);
  return mergeParts([trunk]);
}

function buildCanopyGeometry(): BufferGeometry {
  return mergeParts([
    new ConeGeometry(0.34, 0.5, 7).translate(0, 0.72, 0),
    new ConeGeometry(0.26, 0.44, 7).translate(0, 0.98, 0),
    new ConeGeometry(0.17, 0.36, 7).translate(0, 1.22, 0),
  ]);
}

function buildRockGeometry(): BufferGeometry {
  return mergeParts([
    new IcosahedronGeometry(0.55, 0).scale(1.2, 0.75, 1).translate(0, 0.34, 0),
    new IcosahedronGeometry(0.36, 0).scale(0.9, 0.7, 1.1).translate(0.5, 0.2, 0.2),
    new IcosahedronGeometry(0.28, 0).scale(1, 0.8, 0.9).translate(-0.42, 0.16, -0.25),
  ]);
}

function canopyHexFor(biome: number): number {
  switch (biome) {
    case Biome.EnchantedForest:
      return VEGETATION_COLORS.canopyEnchanted;
    case Biome.Plains:
      return VEGETATION_COLORS.canopyPlains;
    case Biome.Swamp:
      return VEGETATION_COLORS.canopySwamp;
    case Biome.Mountain:
      return VEGETATION_COLORS.canopyMountain;
    default:
      return VEGETATION_COLORS.canopyTemperate;
  }
}

/**
 * Altura do chão onde cabe o prop, ou `null` se for água, declive forte ou área de spawn.
 * Retorna a altura para o chamador não repetir o heightAt.
 */
function groundForProp(
  world: WorldData,
  x: number,
  z: number,
  spawns: readonly { x: number; z: number }[],
  maxSlope: number,
  spawnClearRadius: number,
): number | null {
  const height = heightAt(world, x, z);
  if (height < SEA_LEVEL + 0.6) return null;

  const eps = 0.75;
  const dx = heightAt(world, x + eps, z) - heightAt(world, x - eps, z);
  const dz = heightAt(world, x, z + eps) - heightAt(world, x, z - eps);
  if (Math.sqrt(dx * dx + dz * dz) / (2 * eps) > maxSlope) return null;

  for (const spawn of spawns) {
    const ox = x - spawn.x;
    const oz = z - spawn.z;
    if (ox * ox + oz * oz < spawnClearRadius * spawnClearRadius) return null;
  }
  return height;
}

function applyWind(material: MeshStandardMaterial, windUniform: { value: number }): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float windPhase = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23;
        #else
          float windPhase = 0.0;
        #endif
        float windHeight = max(transformed.y, 0.0);
        float sway = sin(uWindTime * 1.3 + windPhase) * 0.028
                   + sin(uWindTime * 2.9 + windPhase * 1.9) * 0.012;
        transformed.x += sway * windHeight;
        transformed.z += sway * 0.6 * windHeight;`,
      );
  };
  material.customProgramCacheKey = () => 'eldoria-canopy-wind';
}

export function createVegetation(world: WorldData): Vegetation {
  const { cells, cellSize } = world;
  const spawns = spawnCenters(cells, cellSize);
  const rng = new SeededRandom(world.seed).fork('vegetation');
  const clumpSeed = new SeededRandom(world.seed).fork('vegetation-clump').int(0x7fffffff);
  // Mantém a contagem total aproximadamente constante quando o mapa cresce.
  const densityScale = Math.min(1, 65536 / (cells * cells));

  const trunkGeometry = buildTrunkGeometry();
  const canopyGeometry = buildCanopyGeometry();
  const rockGeometry = buildRockGeometry();

  const trunkMaterial = new MeshStandardMaterial({
    color: VEGETATION_COLORS.trunk,
    roughness: 1,
    metalness: 0,
  });
  const canopyMaterial = new MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0,
    flatShading: true,
  });
  const rockMaterial = new MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.95,
    metalness: 0,
    flatShading: true,
  });

  const windUniform = { value: 0 };
  applyWind(canopyMaterial, windUniform);

  const trunkMesh = new InstancedMesh(trunkGeometry, trunkMaterial, TREE_CAPACITY);
  const canopyMesh = new InstancedMesh(canopyGeometry, canopyMaterial, TREE_CAPACITY);
  const rockMesh = new InstancedMesh(rockGeometry, rockMaterial, ROCK_CAPACITY);

  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  canopyMesh.castShadow = true;
  canopyMesh.receiveShadow = true;
  rockMesh.castShadow = true;
  rockMesh.receiveShadow = true;

  const dummy = new Object3D();
  const color = new Color();
  let treeCount = 0;
  let rockCount = 0;

  for (let cz = 0; cz < cells; cz++) {
    for (let cx = 0; cx < cells; cx++) {
      const idx = cz * cells + cx;
      const biome = world.biomes[idx];
      const wx = (cx + 0.5) * cellSize;
      const wz = (cz + 0.5) * cellSize;

      // Um sorteio por prop e por célula: a ordem de consumo não depende da decisão.
      const treeRoll = rng.next();
      const rockRoll = rng.next();

      const treeDensity = TREE_DENSITY[biome] * densityScale;
      if (treeDensity > 0 && treeRoll < treeDensity * 1.6 && treeCount < TREE_CAPACITY) {
        const clump = fbm2D(wx * 0.055, wz * 0.055, clumpSeed, 3);
        const localDensity = treeDensity * (0.35 + clump * 1.25);
        if (treeRoll < localDensity) {
          const ground = groundForProp(world, wx, wz, spawns, 1, SPAWN_SAFE_RADIUS + 2);
          if (ground !== null) {
            const scale = rng.range(2.1, 3.5);
            const aspect = rng.range(0.85, 1.15);
            dummy.position.set(wx, ground - 0.08, wz);
            dummy.rotation.set(0, rng.range(0, TAU), rng.range(-0.05, 0.05));
            dummy.scale.set(scale * aspect, scale * rng.range(0.9, 1.15), scale * aspect);
            dummy.updateMatrix();
            trunkMesh.setMatrixAt(treeCount, dummy.matrix);
            canopyMesh.setMatrixAt(treeCount, dummy.matrix);
            color.setHex(canopyHexFor(biome));
            color.offsetHSL(rng.range(-0.03, 0.03), rng.range(-0.06, 0.06), rng.range(-0.05, 0.05));
            color.multiplyScalar(rng.range(0.9, 1.1));
            canopyMesh.setColorAt(treeCount, color);
            treeCount++;
          }
        }
      }

      const rockDensity = ROCK_DENSITY[biome] * densityScale;
      if (rockDensity > 0 && rockRoll < rockDensity && rockCount < ROCK_CAPACITY) {
        const ground = groundForProp(world, wx, wz, spawns, 2.2, SPAWN_SAFE_RADIUS + 2);
        if (ground !== null) {
          const scale = rng.range(0.35, 1.1);
          dummy.position.set(wx, ground - 0.12 * scale, wz);
          dummy.rotation.set(rng.range(-0.15, 0.15), rng.range(0, TAU), rng.range(-0.15, 0.15));
          dummy.scale.set(scale * rng.range(0.85, 1.3), scale * rng.range(0.7, 1.1), scale);
          dummy.updateMatrix();
          rockMesh.setMatrixAt(rockCount, dummy.matrix);
          color.setHex(VEGETATION_COLORS.rock);
          color.offsetHSL(0, rng.range(-0.04, 0.04), rng.range(-0.09, 0.09));
          rockMesh.setColorAt(rockCount, color);
          rockCount++;
        }
      }
    }
  }

  trunkMesh.count = treeCount;
  canopyMesh.count = treeCount;
  rockMesh.count = rockCount;
  trunkMesh.instanceMatrix.needsUpdate = true;
  canopyMesh.instanceMatrix.needsUpdate = true;
  rockMesh.instanceMatrix.needsUpdate = true;
  if (canopyMesh.instanceColor) canopyMesh.instanceColor.needsUpdate = true;
  if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
  trunkMesh.computeBoundingSphere();
  canopyMesh.computeBoundingSphere();
  rockMesh.computeBoundingSphere();

  const group = new Group();
  group.add(trunkMesh, canopyMesh, rockMesh);

  return {
    group,
    update(deltaSeconds: number) {
      windUniform.value += deltaSeconds;
    },
    dispose() {
      trunkMesh.dispose();
      canopyMesh.dispose();
      rockMesh.dispose();
      trunkGeometry.dispose();
      canopyGeometry.dispose();
      rockGeometry.dispose();
      trunkMaterial.dispose();
      canopyMaterial.dispose();
      rockMaterial.dispose();
      group.clear();
    },
  };
}
