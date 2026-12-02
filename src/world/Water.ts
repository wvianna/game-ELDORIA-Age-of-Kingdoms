/**
 * Água: um plano no nível do mar com ondulação barata no vertex e especular no
 * fragment. Sem reflexão, sem render target — uma draw call, ~33k triângulos no
 * mapa médio. Transparente e sem depth write para o fundo raso aparecer.
 */
import {
  Color,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { WorldData } from '@/core/WorldData';
import { SEA_LEVEL } from '@/procedural/terrain';
import { ENVIRONMENT_COLORS } from './palette';

export interface Water {
  readonly mesh: Mesh;
  update(deltaSeconds: number): void;
  dispose(): void;
}

const VERTEX_SHADER = /* glsl */ `
uniform float uTime;
varying vec3 vWorld;
varying vec3 vWaterNormal;

float waveHeight(vec2 p, float t) {
  return sin(p.x * 0.18 + t * 0.9) * 0.075
       + sin(p.y * 0.23 - t * 0.7) * 0.06
       + sin((p.x + p.y) * 0.11 + t * 1.3) * 0.05;
}

void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  float eps = 0.75;
  float h = waveHeight(world.xz, uTime);
  float hx = waveHeight(world.xz + vec2(eps, 0.0), uTime);
  float hz = waveHeight(world.xz + vec2(0.0, eps), uTime);

  world.y += h;
  vWorld = world.xyz;
  vWaterNormal = normalize(vec3(h - hx, eps, h - hz));
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uHorizon;
uniform vec3 uSunDirection;
uniform float uFogNear;
uniform float uFogFar;
varying vec3 vWorld;
varying vec3 vWaterNormal;

void main() {
  vec3 n = normalize(vWaterNormal);
  vec3 viewDir = normalize(cameraPosition - vWorld);
  float fresnel = pow(1.0 - clamp(dot(n, viewDir), 0.0, 1.0), 3.0);

  vec3 col = mix(uDeep, uShallow, 0.3 + 0.7 * fresnel);
  vec3 halfDir = normalize(uSunDirection + viewDir);
  float spec = pow(max(dot(n, halfDir), 0.0), 120.0);
  col += vec3(1.0, 0.94, 0.8) * spec * 0.9;
  col = mix(col, uHorizon, fresnel * 0.35);

  float fog = smoothstep(uFogNear, uFogFar, length(cameraPosition - vWorld));
  col = mix(col, uHorizon, fog);

  gl_FragColor = vec4(col, 0.84);
}
`;

export function createWater(world: WorldData, sunDirection: Vector3): Water {
  const worldSize = world.cells * world.cellSize;
  const segments = 128;

  const geometry = new PlaneGeometry(worldSize, worldSize, segments, segments);
  const uniforms = {
    uTime: { value: 0 },
    uSunDirection: { value: sunDirection },
    uDeep: { value: new Color(ENVIRONMENT_COLORS.waterDeep) },
    uShallow: { value: new Color(ENVIRONMENT_COLORS.waterShallow) },
    uHorizon: { value: new Color(ENVIRONMENT_COLORS.skyHorizon) },
    uFogNear: { value: worldSize * 0.75 },
    uFogFar: { value: worldSize * 2.1 },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
  });

  const mesh = new Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(worldSize / 2, SEA_LEVEL, worldSize / 2);
  mesh.frustumCulled = false;

  return {
    mesh,
    update(deltaSeconds: number) {
      uniforms.uTime.value += deltaSeconds;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
