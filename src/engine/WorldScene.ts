/**
 * Fachada da cena: gera o mundo, monta terreno/água/vegetação/luz/câmera e
 * expõe update/render/resize/dispose. É o único ponto que a aplicação conhece.
 *
 * A geração é síncrona (mapa médio em poucas centenas de ms). O render lê
 * `WorldData` somente; nenhuma escrita de estado da simulação passa por aqui.
 */
import {
  ACESFilmicToneMapping,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';
import type { MapSize } from '@/core/Configuration';
import type { Snapshot } from '@/core/GameState';
import type { EntityId } from '@/core/Types';
import type { WorldData } from '@/core/WorldData';
import { GAME_RULES } from '@/data';
import { generateWorld } from '@/procedural/terrain';
import { createFogOverlay } from '@/world/FogOverlay';
import { createTerrainMesh } from '@/world/TerrainMesh';
import { createVegetation } from '@/world/Vegetation';
import { createWater } from '@/world/Water';
import { CameraController } from './CameraController';
import { createEntityLayer } from './EntityLayer';
import { createLighting } from './Lighting';

export interface WorldSceneStats {
  framesPerSecond: number;
  drawCalls: number;
  triangles: number;
}

export interface WorldSceneOptions {
  seed: number;
  mapSize: MapSize;
  onStats?: (stats: WorldSceneStats) => void;
}

export interface WorldScene {
  readonly renderer: WebGLRenderer;
  readonly world: WorldData;
  readonly camera: PerspectiveCamera;
  /** Avança câmera e animações por tempo real decorrido. */
  update(deltaSeconds: number): void;
  /** Centraliza a câmera em uma posição de mundo (minimapa, grupos, espaço). */
  focus(x: number, z: number, snap?: boolean): void;
  /** Sincroniza entidades, seleção e nevoa antes de render(). */
  sync(snapshot: Snapshot, selected: readonly EntityId[], fogPlayer?: number): void;
  render(): void;
  resize(width: number, height: number): void;
  dispose(): void;
}

const STATS_INTERVAL_MS = 500;
/** Teto de dt: aba em background não deve dar um salto na câmera ao voltar. */
const MAX_DELTA = 0.1;

export function createWorldScene(canvas: HTMLCanvasElement, options: WorldSceneOptions): WorldScene {
  const { seed, mapSize, onStats } = options;

  const world = generateWorld(seed, mapSize);
  const worldSize = world.cells * world.cellSize;

  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    stencil: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  // Permite ler calls/triangles do frame inteiro depois de render().
  renderer.info.autoReset = false;

  const scene = new Scene();
  const camera = new PerspectiveCamera(46, 1, 0.5, worldSize * 7);

  const lighting = createLighting(scene, worldSize);

  const terrain = createTerrainMesh(world);
  scene.add(terrain.mesh);

  const water = createWater(world, lighting.sunDirection);
  scene.add(water.mesh);

  const vegetation = createVegetation(world);
  scene.add(vegetation.group);

  const entityLayer = createEntityLayer(world, GAME_RULES);
  scene.add(entityLayer.group);

  const fogOverlay = createFogOverlay(world);
  scene.add(fogOverlay.mesh);

  const controller = new CameraController({ camera, domElement: canvas, world });
  lighting.update(controller.target, controller.viewRadius);

  const initialWidth = Math.max(1, canvas.clientWidth || canvas.width);
  const initialHeight = Math.max(1, canvas.clientHeight || canvas.height);
  // Layout do canvas é da aplicação (CSS); aqui só o drawing buffer muda de tamanho.
  renderer.setSize(initialWidth, initialHeight, false);
  camera.aspect = initialWidth / initialHeight;
  camera.updateProjectionMatrix();

  let statsStart = performance.now();
  let statsFrames = 0;

  return {
    renderer,
    world,
    camera,
    update(deltaSeconds: number) {
      const dt = Math.min(Math.max(deltaSeconds, 0), MAX_DELTA);
      controller.update(dt);
      lighting.update(controller.target, controller.viewRadius);
      vegetation.update(dt);
      water.update(dt);
    },
    sync(snapshot: Snapshot, selected: readonly EntityId[], fogPlayer = 0) {
      entityLayer.sync(snapshot, selected, fogPlayer);
      fogOverlay.sync(snapshot, fogPlayer);
    },
    focus(x: number, z: number, snap = false) {
      controller.focus(x, z, snap);
    },
    render() {
      renderer.info.reset();
      renderer.render(scene, camera);

      if (!onStats) return;
      statsFrames++;
      const now = performance.now();
      const elapsed = now - statsStart;
      if (elapsed < STATS_INTERVAL_MS) return;
      onStats({
        framesPerSecond: (statsFrames * 1000) / elapsed,
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
      });
      statsFrames = 0;
      statsStart = now;
    },
    resize(width: number, height: number) {
      const w = Math.max(1, width);
      const h = Math.max(1, height);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    dispose() {
      controller.dispose();
      fogOverlay.dispose();
      entityLayer.dispose();
      vegetation.dispose();
      water.dispose();
      terrain.dispose();
      lighting.dispose();
      scene.clear();
      renderer.dispose();
    },
  };
}
