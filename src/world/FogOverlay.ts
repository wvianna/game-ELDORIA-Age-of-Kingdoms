/**
 * Nevoa de guerra: plano que acompanha o heightmap na mesma resolução visual do
 * terreno, com máscara `cells × cells` em `DataTexture` (1 byte por célula).
 *
 * Estados (memorial §13): 0 = nunca visto (preto opaco), 1 = explorado sem visão
 * (preto 55%), 2 = visível (transparente). A textura usa filtro linear, então a
 * borda entre células é suavizada sem quadriculado duro. Upload só ocorre quando
 * o estado muda (hash + tick), nunca por frame.
 *
 * O plano fica acima da água também: y = max(terreno, nível do mar) + folga,
 * senão ondas cobririam a nevoa em células costeiras.
 */
import {
  BufferAttribute,
  BufferGeometry,
  ClampToEdgeWrapping,
  DataTexture,
  LinearFilter,
  Mesh,
  RedFormat,
  ShaderMaterial,
  UnsignedByteType,
} from 'three';
import type { Snapshot } from '@/core/GameState';
import { heightAt } from '@/core/WorldData';
import { SEA_LEVEL } from '@/procedural/terrain';

export interface FogOverlay {
  readonly mesh: Mesh;
  sync(snapshot: Snapshot, player: number): void;
  dispose(): void;
}

export type FogTextureValue = 0 | 1 | 2;

/** Estado por célula no formato consumido pela textura de nevoa. */
export function fogTextureValue(explored: number, visible: number): FogTextureValue {
  if (visible >= 2) return 2;
  return explored >= 1 ? 1 : 0;
}

/** Alfa correspondente ao estado discreto (0 opaco, 1 = 55%, 2 = transparente). */
export function fogAlphaForValue(value: number): number {
  if (value <= 0) return 1;
  if (value >= 2) return 0;
  return 0.55;
}

const TARGET_VERTS_PER_SIDE = 257;
/** Água tem ondas de ~0.19; a folga garante que a nevoa cubra a superfície. */
const FOG_LIFT = 0.32;

const FOG_VERTEX = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FOG_FRAGMENT = /* glsl */ `
uniform sampler2D uFog;
varying vec2 vUv;

void main() {
  // Byte 0/1/2 normalizado pelo upload: 127.5 devolve 0.0, 0.5 e 1.0.
  float state = texture2D(uFog, vUv).r * 127.5;
  float alpha = mix(1.0 - 0.9 * state, 1.1 * (1.0 - state), step(0.5, state));
  gl_FragColor = vec4(0.0, 0.0, 0.0, alpha);
}
`;

function buildFogGeometry(world: Snapshot['world']): BufferGeometry {
  const { cells, cellSize } = world;
  const worldSize = cells * cellSize;
  const step = Math.max(1, Math.ceil(cells / (TARGET_VERTS_PER_SIDE - 1)));
  const count = Math.floor(cells / step) + 1;
  const vertexCount = count * count;

  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);

  for (let iz = 0; iz < count; iz++) {
    const z = Math.min(iz * step * cellSize, worldSize);
    for (let ix = 0; ix < count; ix++) {
      const x = Math.min(ix * step * cellSize, worldSize);
      const i = iz * count + ix;
      positions[i * 3] = x;
      positions[i * 3 + 1] = Math.max(heightAt(world, x, z), SEA_LEVEL) + FOG_LIFT;
      positions[i * 3 + 2] = z;
      uvs[i * 2] = x / worldSize;
      uvs[i * 2 + 1] = z / worldSize;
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
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  geometry.setIndex(new BufferAttribute(indices, 1));
  return geometry;
}

export function createFogOverlay(world: Snapshot['world']): FogOverlay {
  const cells = world.cells;
  const cellCount = cells * cells;
  const data = new Uint8Array(cellCount);

  const texture = new DataTexture(data, cells, cells, RedFormat, UnsignedByteType);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.flipY = false;
  texture.needsUpdate = true;

  const geometry = buildFogGeometry(world);
  const material = new ShaderMaterial({
    uniforms: { uFog: { value: texture } },
    vertexShader: FOG_VERTEX,
    fragmentShader: FOG_FRAGMENT,
    transparent: true,
    depthWrite: false,
    fog: false,
  });

  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  // Sem o primeiro sync não há máscara; esconder evita tela preta até a partida existir.
  mesh.visible = false;

  let lastHash = -1;
  let lastTick = -1;
  let lastPlayer = -1;

  return {
    mesh,
    sync(snapshot: Snapshot, player: number): void {
      const fog = snapshot.fog[player];
      if (!fog) {
        mesh.visible = false;
        lastTick = -1;
        lastPlayer = -1;
        return;
      }

      if (snapshot.tick === lastTick && player === lastPlayer) {
        mesh.visible = true;
        return;
      }

      let hash = 0x811c9dc5;
      for (let i = 0; i < cellCount; i++) {
        const value = fogTextureValue(fog.explored[i], fog.visible[i]);
        data[i] = value;
        hash ^= value;
        hash = Math.imul(hash, 0x01000193);
      }
      hash >>>= 0;

      if (hash !== lastHash) {
        texture.needsUpdate = true;
        lastHash = hash;
      }
      lastTick = snapshot.tick;
      lastPlayer = player;
      mesh.visible = true;
    },
    dispose(): void {
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
