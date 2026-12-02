<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import type { Snapshot } from '@/core/GameState';
import { Biome, heightAt, type WorldData } from '@/core/WorldData';
import { TERRAIN_COLORS, VEGETATION_COLORS } from '@/world/palette';
import { screenToGround, type GroundPoint, type PickCamera } from '@/ui/input/picking';

const props = withDefaults(
  defineProps<{
    snapshot: Snapshot | null;
    revision: number;
    camera?: PickCamera | null;
    viewport?: { width: number; height: number };
  }>(),
  { camera: null, viewport: () => ({ width: 0, height: 0 }) },
);

const emit = defineEmits<{ focusGround: [point: GroundPoint] }>();

const SIZE = 192;

const canvas = ref<HTMLCanvasElement | null>(null);

let terrainCanvas: HTMLCanvasElement | null = null;
let terrainWorld: WorldData | null = null;
let fogCanvas: HTMLCanvasElement | null = null;
let fogContext: CanvasRenderingContext2D | null = null;
let fogImage: ImageData | null = null;

function biomeColor(biome: number): number {
  switch (biome) {
    case Biome.EnchantedForest:
      return VEGETATION_COLORS.canopyEnchanted;
    case Biome.Plains:
      return TERRAIN_COLORS.grass;
    case Biome.Desert:
      return TERRAIN_COLORS.desert;
    case Biome.Mountain:
      return TERRAIN_COLORS.rock;
    case Biome.Swamp:
      return TERRAIN_COLORS.swamp;
    case Biome.TemperateForest:
    default:
      return TERRAIN_COLORS.forest;
  }
}

/** Terreno é assado uma única vez por mundo; nunca por frame. */
function ensureTerrain(world: WorldData): void {
  if (terrainWorld === world && terrainCanvas && fogCanvas && fogImage) return;
  const doc = canvas.value?.ownerDocument ?? document;
  const cells = world.cells;

  const offscreen = doc.createElement('canvas');
  offscreen.width = cells;
  offscreen.height = cells;
  const context = offscreen.getContext('2d');
  if (!context) return;

  const image = context.createImageData(cells, cells);
  const row = cells + 1;
  for (let cz = 0; cz < cells; cz++) {
    for (let cx = 0; cx < cells; cx++) {
      const index = cz * cells + cx;
      const color = biomeColor(world.biomes[index]);
      const height = clamp(world.heights[cz * row + cx] ?? 0, 0, 1);
      const shade = 0.72 + height * 0.45;
      const p = index * 4;
      image.data[p] = clamp(((color >> 16) & 0xff) * shade, 0, 255);
      image.data[p + 1] = clamp(((color >> 8) & 0xff) * shade, 0, 255);
      image.data[p + 2] = clamp((color & 0xff) * shade, 0, 255);
      image.data[p + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);

  const fog = doc.createElement('canvas');
  fog.width = cells;
  fog.height = cells;
  const fogCtx = fog.getContext('2d');
  if (!fogCtx) return;

  terrainCanvas = offscreen;
  terrainWorld = world;
  fogCanvas = fog;
  fogContext = fogCtx;
  fogImage = fogCtx.createImageData(cells, cells);
}

function draw(): void {
  const snapshot = props.snapshot;
  const element = canvas.value;
  if (!snapshot || !element) return;
  const context = element.getContext('2d');
  if (!context) return;

  ensureTerrain(snapshot.world);
  context.clearRect(0, 0, SIZE, SIZE);
  if (terrainCanvas) {
    context.imageSmoothingEnabled = false;
    context.drawImage(terrainCanvas, 0, 0, SIZE, SIZE);
  }

  drawFog(context, snapshot);
  drawResourceNodes(context, snapshot);
  drawBuildings(context, snapshot);
  drawUnits(context, snapshot);
  drawCamera(context, snapshot);
}

function drawFog(context: CanvasRenderingContext2D, snapshot: Snapshot): void {
  const playerIndex = snapshot.players.findIndex((player) => player.isHuman);
  const fog = snapshot.fog[playerIndex];
  if (!fog || !fogImage || !fogContext || !fogCanvas) return;

  const cells = snapshot.world.cells;
  const data = fogImage.data;
  for (let index = 0; index < cells * cells; index++) {
    const visible = fog.visible[index] === 2;
    const explored = visible || fog.explored[index] === 1;
    const offset = index * 4;
    data[offset] = 0;
    data[offset + 1] = 0;
    data[offset + 2] = 0;
    data[offset + 3] = visible ? 0 : explored ? 140 : 255;
  }
  fogContext.putImageData(fogImage, 0, 0);
  context.imageSmoothingEnabled = false;
  context.drawImage(fogCanvas, 0, 0, SIZE, SIZE);
}

function drawUnits(context: CanvasRenderingContext2D, snapshot: Snapshot): void {
  const human = snapshot.players.find((player) => player.isHuman);
  if (!human) return;
  const fog = snapshot.fog[snapshot.players.indexOf(human)];
  for (const unit of snapshot.units.values()) {
    const ally = unit.player === human.id;
    if (!ally && !isVisible(fog, snapshot.world, unit.x, unit.z)) continue;
    const point = toMinimap(snapshot.world, unit.x, unit.z);
    context.fillStyle = ally ? '#9ad97f' : '#e2735e';
    context.fillRect(point.x - 1.5, point.y - 1.5, 3, 3);
  }
}

function drawBuildings(context: CanvasRenderingContext2D, snapshot: Snapshot): void {
  const humanIndex = snapshot.players.findIndex((player) => player.isHuman);
  const human = snapshot.players[humanIndex];
  const fog = snapshot.fog[humanIndex];
  for (const building of snapshot.buildings.values()) {
    if (!isExplored(fog, snapshot.world, building.x, building.z)) continue;
    const point = toMinimap(snapshot.world, building.x, building.z);
    const size = Math.max(3, (building.footprint / snapshot.world.cells) * SIZE);
    context.fillStyle = building.player === human?.id ? '#d9b24a' : '#c05545';
    context.fillRect(point.x - size / 2, point.y - size / 2, size, size);
  }
}

function drawResourceNodes(context: CanvasRenderingContext2D, snapshot: Snapshot): void {
  const fog = snapshot.fog[snapshot.players.findIndex((player) => player.isHuman)];
  for (const node of snapshot.resourceNodes.values()) {
    if (!isExplored(fog, snapshot.world, node.x, node.z)) continue;
    const point = toMinimap(snapshot.world, node.x, node.z);
    context.fillStyle =
      node.kind === 'gold'
        ? '#e8c85c'
        : node.kind === 'wood'
          ? '#7aa04f'
          : node.kind === 'stone'
            ? '#a8a294'
            : '#c98f6a';
    context.fillRect(point.x - 1, point.y - 1, 2, 2);
  }
}

function drawCamera(context: CanvasRenderingContext2D, snapshot: Snapshot): void {
  const camera = props.camera;
  const width = props.viewport.width;
  const height = props.viewport.height;
  if (!camera || width <= 0 || height <= 0) return;

  const rect = { left: 0, top: 0, width, height };
  const groundAt = (x: number, z: number): number => heightAt(snapshot.world, x, z);
  const corners = [
    screenToGround(0, 0, rect, camera, groundAt),
    screenToGround(width, 0, rect, camera, groundAt),
    screenToGround(width, height, rect, camera, groundAt),
    screenToGround(0, height, rect, camera, groundAt),
  ];
  if (corners.some((corner) => corner === null)) return;

  context.beginPath();
  corners.forEach((corner, index) => {
    if (!corner) return;
    const point = toMinimap(snapshot.world, corner.x, corner.z);
    if (index === 0) context.moveTo(point.x, point.y);
    else context.lineTo(point.x, point.y);
  });
  context.closePath();
  context.fillStyle = 'rgba(236, 210, 139, 0.12)';
  context.fill();
  context.strokeStyle = '#ecd28b';
  context.lineWidth = 1.5;
  context.stroke();
}

function onClick(event: PointerEvent): void {
  if (event.button !== 0) return;
  const snapshot = props.snapshot;
  const element = canvas.value;
  if (!snapshot || !element) return;
  const bounds = element.getBoundingClientRect();
  if (bounds.width <= 0 || bounds.height <= 0) return;
  const fx = clamp((event.clientX - bounds.left) / bounds.width, 0, 1);
  const fz = clamp((event.clientY - bounds.top) / bounds.height, 0, 1);
  const worldSize = snapshot.world.cells * snapshot.world.cellSize;
  emit('focusGround', { x: fx * worldSize, z: fz * worldSize });
}

function isVisible(
  fog: { visible: Uint8Array } | undefined,
  world: WorldData,
  x: number,
  z: number,
): boolean {
  if (!fog) return false;
  return fog.visible[cellAt(world, x, z)] === 2;
}

function isExplored(
  fog: { explored: Uint8Array; visible: Uint8Array } | undefined,
  world: WorldData,
  x: number,
  z: number,
): boolean {
  if (!fog) return false;
  const cell = cellAt(world, x, z);
  return fog.explored[cell] === 1 || fog.visible[cell] === 2;
}

function cellAt(world: WorldData, x: number, z: number): number {
  const cx = clamp(Math.floor(x / world.cellSize), 0, world.cells - 1);
  const cz = clamp(Math.floor(z / world.cellSize), 0, world.cells - 1);
  return cz * world.cells + cx;
}

function toMinimap(world: WorldData, x: number, z: number): { x: number; y: number } {
  const worldSize = world.cells * world.cellSize;
  return {
    x: clamp((x / worldSize) * SIZE, 0, SIZE),
    y: clamp((z / worldSize) * SIZE, 0, SIZE),
  };
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

watch(
  () => [props.revision, props.snapshot, props.camera, props.viewport.width, props.viewport.height] as const,
  () => draw(),
);

onMounted(draw);
</script>

<template>
  <aside class="minimap eld-panel" aria-label="Minimapa">
    <canvas
      ref="canvas"
      class="minimap-canvas"
      :width="SIZE"
      :height="SIZE"
      role="img"
      aria-label="Mapa tático; clique para mover a câmera"
      @pointerdown="onClick"
    />
    <div class="minimap-legend" aria-hidden="true">
      <span><i class="dot dot--ally" />aliados</span>
      <span><i class="dot dot--enemy" />inimigos</span>
      <span><i class="dot dot--node" />recursos</span>
    </div>
  </aside>
</template>

<style scoped>
.minimap {
  position: absolute;
  right: 0.75rem;
  bottom: 0.75rem;
  padding: 0.35rem;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.minimap-canvas {
  display: block;
  width: 180px;
  height: 180px;
  border: 1px solid var(--eld-stone-700, #3c352a);
  background: #0b0906;
  image-rendering: pixelated;
  cursor: crosshair;
}

.minimap-legend {
  display: flex;
  justify-content: space-between;
  gap: 0.4rem;
  padding: 0 0.15rem;
  color: var(--eld-text-dim, #bdb091);
  font-size: 0.62rem;
}

.minimap-legend span {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
}

.dot {
  width: 6px;
  height: 6px;
  border-radius: 1px;
}

.dot--ally {
  background: #9ad97f;
}

.dot--enemy {
  background: #e2735e;
}

.dot--node {
  background: #e8c85c;
}
</style>
