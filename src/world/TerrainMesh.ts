/**
 * Malha visual do terreno, construída a partir de `WorldData` (somente leitura).
 *
 * Orçamento escolhido: no máximo ~66k vértices / ~131k triângulos, amostrando o
 * heightmap com passo `ceil(cells / 256)`. O mapa grande (512²) usa passo 2: a
 * lógica continua em 512 células, a malha não cresce — memorial §5 e §20.
 *
 * O material é MeshStandardMaterial + onBeforeCompile: preserva luz, sombra e fog
 * do Three e só troca a cor difusa por uma mistura altura/inclinação/bioma.
 * Sem textura externa: variação é ruído barato no fragment shader.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Mesh,
  MeshStandardMaterial,
} from 'three';
import { heightAt, type WorldData } from '@/core/WorldData';
import { TERRAIN_COLORS } from './palette';

export interface TerrainMesh {
  readonly mesh: Mesh;
  dispose(): void;
}

const TARGET_VERTS_PER_SIDE = 257;

export function createTerrainMesh(world: WorldData): TerrainMesh {
  const { cells, cellSize } = world;
  const worldSize = cells * cellSize;
  const step = Math.max(1, Math.ceil(cells / (TARGET_VERTS_PER_SIDE - 1)));
  const count = Math.floor(cells / step) + 1;
  const vertexCount = count * count;

  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const biomeIds = new Float32Array(vertexCount);

  for (let iz = 0; iz < count; iz++) {
    const z = Math.min(iz * step * cellSize, worldSize);
    for (let ix = 0; ix < count; ix++) {
      const x = Math.min(ix * step * cellSize, worldSize);
      const i = iz * count + ix;

      const h = heightAt(world, x, z);
      positions[i * 3] = x;
      positions[i * 3 + 1] = h;
      positions[i * 3 + 2] = z;

      // Gradiente central: normal mais estável que computeVertexNormals em grid irregular.
      const hl = heightAt(world, x - cellSize, z);
      const hr = heightAt(world, x + cellSize, z);
      const hd = heightAt(world, x, z - cellSize);
      const hu = heightAt(world, x, z + cellSize);
      const nx = hl - hr;
      const ny = 2 * cellSize;
      const nz = hd - hu;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      normals[i * 3] = nx * inv;
      normals[i * 3 + 1] = ny * inv;
      normals[i * 3 + 2] = nz * inv;

      const cx = Math.min(cells - 1, Math.floor(x / cellSize));
      const cz = Math.min(cells - 1, Math.floor(z / cellSize));
      biomeIds[i] = world.biomes[cz * cells + cx];
    }
  }

  const indices = new Uint32Array((count - 1) * (count - 1) * 6);
  let cursor = 0;
  for (let iz = 0; iz < count - 1; iz++) {
    for (let ix = 0; ix < count - 1; ix++) {
      const a = iz * count + ix;
      const b = a + 1;
      const c = a + count;
      const d = c + 1;
      indices[cursor++] = a;
      indices[cursor++] = c;
      indices[cursor++] = b;
      indices[cursor++] = b;
      indices[cursor++] = c;
      indices[cursor++] = d;
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setAttribute('aBiome', new BufferAttribute(biomeIds, 1));
  geometry.setIndex(new BufferAttribute(indices, 1));

  const material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0 });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSand = { value: new Color(TERRAIN_COLORS.sand) };
    shader.uniforms.uGrass = { value: new Color(TERRAIN_COLORS.grass) };
    shader.uniforms.uForest = { value: new Color(TERRAIN_COLORS.forest) };
    shader.uniforms.uRock = { value: new Color(TERRAIN_COLORS.rock) };
    shader.uniforms.uSnow = { value: new Color(TERRAIN_COLORS.snow) };
    shader.uniforms.uDesert = { value: new Color(TERRAIN_COLORS.desert) };
    shader.uniforms.uSwamp = { value: new Color(TERRAIN_COLORS.swamp) };
    shader.uniforms.uUnderwater = { value: new Color(TERRAIN_COLORS.underwater) };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aBiome;
        varying float vBiome;
        varying vec3 vTerrainWorld;
        varying vec3 vTerrainNormal;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBiome = aBiome;
        vTerrainWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vTerrainNormal = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSand;
        uniform vec3 uGrass;
        uniform vec3 uForest;
        uniform vec3 uRock;
        uniform vec3 uSnow;
        uniform vec3 uDesert;
        uniform vec3 uSwamp;
        uniform vec3 uUnderwater;
        varying float vBiome;
        varying vec3 vTerrainWorld;
        varying vec3 vTerrainNormal;

        float terrainHash(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float terrainNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(terrainHash(i), terrainHash(i + vec2(1.0, 0.0)), u.x),
            mix(terrainHash(i + vec2(0.0, 1.0)), terrainHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float h = vTerrainWorld.y;
          float slope = 1.0 - clamp(normalize(vTerrainNormal).y, 0.0, 1.0);

          float forest = 1.0 - step(0.5, abs(vBiome - 0.0));
          float enchanted = 1.0 - step(0.5, abs(vBiome - 1.0));
          float desert = 1.0 - step(0.5, abs(vBiome - 3.0));
          float mountain = 1.0 - step(0.5, abs(vBiome - 4.0));
          float swamp = 1.0 - step(0.5, abs(vBiome - 5.0));

          vec3 col = mix(uSand, uGrass, smoothstep(0.5, 2.2, h));
          col = mix(col, uForest, max(forest, enchanted) * smoothstep(1.6, 4.5, h));
          col = mix(col, uDesert, desert);
          col = mix(col, uSwamp, swamp * 0.85);
          col = mix(col, uRock, mountain * smoothstep(16.0, 26.0, h) * 0.85);
          col = mix(col, uRock, smoothstep(0.28, 0.62, slope));
          col = mix(col, uSnow, smoothstep(30.0, 44.0, h) * (1.0 - smoothstep(0.35, 0.7, slope)));
          col = mix(col, uUnderwater, 1.0 - smoothstep(-3.0, 0.0, h));

          float grain = terrainNoise(vTerrainWorld.xz * 0.16) * 0.55
                      + terrainNoise(vTerrainWorld.xz * 0.8) * 0.45;
          col *= 0.88 + 0.24 * grain;

          diffuseColor.rgb = col;
        }`,
      );
  };
  material.customProgramCacheKey = () => 'eldoria-terrain';

  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.frustumCulled = false;

  return {
    mesh,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
