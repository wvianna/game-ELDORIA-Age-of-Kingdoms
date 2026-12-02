/**
 * Iluminação cinematográfica e céu da cena.
 *
 * HemisphereLight suaviza as sombras próprias, DirectionalLight faz o sol com
 * sombra cuja câmera ortográfica cobre só o alvo da câmera principal — nunca o
 * mapa inteiro, senão a resolução útil da sombra vira ruído (skill threejs-scene).
 * O céu é um domo com gradiente e brilho de sol; a névoa usa a cor do horizonte.
 */
import {
  BackSide,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { ENVIRONMENT_COLORS } from '@/world/palette';

export interface Lighting {
  /** Direção do sol, normalizada e somente leitura — a água usa para o especular. */
  readonly sunDirection: Vector3;
  update(focus: Vector3, viewRadius: number): void;
  dispose(): void;
}

const SKY_VERTEX = /* glsl */ `
varying vec3 vSkyDirection;

void main() {
  vSkyDirection = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAGMENT = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunColor;
uniform vec3 uSunDirection;
varying vec3 vSkyDirection;

void main() {
  vec3 direction = normalize(vSkyDirection);
  float up = clamp(direction.y, -1.0, 1.0);

  vec3 col = mix(uHorizon, uZenith, smoothstep(0.02, 0.62, up));
  col = mix(col, uHorizon * 0.78, 1.0 - smoothstep(-0.18, 0.02, up));

  float sun = max(dot(direction, uSunDirection), 0.0);
  col += uSunColor * pow(sun, 256.0) * 1.6;
  col += uSunColor * pow(sun, 6.0) * 0.1;

  gl_FragColor = vec4(col, 1.0);
}
`;

const SUN_DISTANCE = 220;
const SHADOW_RADIUS_DEFAULT = 80;

export function createLighting(scene: Scene, worldSize: number): Lighting {
  const horizon = new Color(ENVIRONMENT_COLORS.skyHorizon);
  const sunDirection = new Vector3(0.55, 0.78, 0.35).normalize();

  scene.background = horizon.clone();
  scene.fog = new Fog(horizon, worldSize * 0.75, worldSize * 2.1);

  const hemisphere = new HemisphereLight(ENVIRONMENT_COLORS.hemiSky, ENVIRONMENT_COLORS.hemiGround, 0.85);
  scene.add(hemisphere);

  const sun = new DirectionalLight(ENVIRONMENT_COLORS.sunLight, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 620;
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.35;
  scene.add(sun);
  scene.add(sun.target);

  const skyGeometry = new SphereGeometry(worldSize * 2.6, 32, 16);
  const skyMaterial = new ShaderMaterial({
    uniforms: {
      uZenith: { value: new Color(ENVIRONMENT_COLORS.skyZenith) },
      uHorizon: { value: horizon.clone() },
      uSunColor: { value: new Color(ENVIRONMENT_COLORS.sun) },
      uSunDirection: { value: sunDirection },
    },
    vertexShader: SKY_VERTEX,
    fragmentShader: SKY_FRAGMENT,
    side: BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
  });
  const sky = new Mesh(skyGeometry, skyMaterial);
  sky.position.set(worldSize / 2, 0, worldSize / 2);
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  scene.add(sky);

  let shadowRadius = 0;

  const applyShadowRadius = (radius: number): void => {
    if (Math.abs(radius - shadowRadius) < 4) return;
    shadowRadius = radius;
    const camera = sun.shadow.camera;
    camera.left = -radius;
    camera.right = radius;
    camera.top = radius;
    camera.bottom = -radius;
    camera.updateProjectionMatrix();
  };

  applyShadowRadius(SHADOW_RADIUS_DEFAULT);

  return {
    sunDirection,
    update(focus: Vector3, viewRadius: number) {
      sun.target.position.copy(focus);
      sun.position.copy(focus).addScaledVector(sunDirection, SUN_DISTANCE);
      applyShadowRadius(Math.min(180, Math.max(40, viewRadius)));
    },
    dispose() {
      scene.remove(hemisphere);
      scene.remove(sun);
      scene.remove(sun.target);
      scene.remove(sky);
      skyGeometry.dispose();
      skyMaterial.dispose();
      scene.fog = null;
    },
  };
}
