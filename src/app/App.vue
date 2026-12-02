<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { DEFAULT_MAP_SIZE, DEFAULT_SEED, type MapSize } from '@/core/Configuration';
import { Game } from '@/core/Game';
import { createWorldScene, type WorldScene } from '@/engine/WorldScene';
import { createAIController, type AIController, type Difficulty } from '@/ai/AIController';
import { useGameStore } from '@/ui/stores/gameStore';
import { InputController } from '@/ui/input/InputController';
import GameHud from '@/ui/components/GameHud.vue';
import type { GroundPoint, ScreenBox } from '@/ui/input/picking';

const HUMAN_PLAYER = 0;
const AI_PLAYER = 1;

const canvas = ref<HTMLCanvasElement | null>(null);
const store = useGameStore();
const loading = ref(true);
const error = ref<string | null>(null);
const selectionBox = ref<ScreenBox | null>(null);
const viewport = ref({ width: 0, height: 0 });

// Objetos de jogo fora da reatividade do Vue: proxiar cena e estado da simulação
// custa caro e quebra comparações de identidade que o render usa como cache.
const scene = shallowRef<WorldScene | null>(null);
const game = shallowRef<Game | null>(null);

let rafId = 0;
let lastFrameMs = 0;
let observer: ResizeObserver | null = null;
let input: InputController | null = null;
let ai: AIController | null = null;

function readParams(): { seed: number; mapSize: MapSize; difficulty: Difficulty } {
  const params = new URLSearchParams(window.location.search);
  const parsedSeed = Number.parseInt(params.get('seed') ?? '', 10);
  const size = params.get('size');
  const mapSize: MapSize =
    size === 'small' || size === 'medium' || size === 'large' ? size : DEFAULT_MAP_SIZE;
  const rawDifficulty = params.get('difficulty');
  const difficulty: Difficulty =
    rawDifficulty === 'easy' || rawDifficulty === 'hard' ? rawDifficulty : 'normal';
  return {
    seed: Number.isFinite(parsedSeed) ? parsedSeed : DEFAULT_SEED,
    mapSize,
    difficulty,
  };
}

function resize(): void {
  const element = canvas.value;
  if (!element || !scene.value) return;
  const width = element.clientWidth;
  const height = element.clientHeight;
  scene.value.resize(width, height);
  viewport.value = { width, height };
}

function focusGround(point: GroundPoint): void {
  scene.value?.focus(point.x, point.z);
}

function togglePause(): void {
  const match = game.value;
  if (!match) return;
  match.setPaused(!match.paused);
  store.setPaused(match.paused);
}

function frame(now: number): void {
  rafId = requestAnimationFrame(frame);
  const current = scene.value;
  const match = game.value;
  if (!current || !match) return;

  // Teto de 100 ms: voltar de uma aba em background não deve teleportar nada.
  const delta = lastFrameMs === 0 ? 0 : Math.min((now - lastFrameMs) / 1000, 0.1);
  lastFrameMs = now;

  match.advance(now);
  ai?.update(match);
  current.update(delta);

  const snapshot = match.snapshot();
  store.sync(snapshot, now);
  current.sync(snapshot, store.selected, HUMAN_PLAYER);
  current.render();
}

onMounted(() => {
  const element = canvas.value;
  if (!element) return;

  const { seed, mapSize, difficulty } = readParams();

  try {
    const worldScene = createWorldScene(element, {
      seed,
      mapSize,
      onStats: (stats) => store.setStats(stats),
    });
    scene.value = worldScene;

    const match = new Game({ world: worldScene.world, seed, mapSize, humanPlayers: 1 });
    game.value = match;
    ai = createAIController(AI_PLAYER, difficulty);

    // Sem isso a partida abre no centro do mapa, que ainda é nevoa preta: o
    // jogador não vê a própria base até arrastar a câmera.
    const initial = match.snapshot();
    const human = initial.players.find((player) => player.isHuman);
    const hall = human
      ? [...initial.buildings.values()].find(
          (building) => building.player === human.id && building.kind === 'townhall',
        )
      : undefined;
    if (hall) worldScene.focus(hall.x, hall.z, true);

    match.on('commandRejected', (event) => store.setError(event.reason));

    input = new InputController({
      canvas: element,
      camera: worldScene.camera,
      rules: match.rules,
      getSnapshot: () => match.snapshot(),
      getSelection: () => store.selected,
      setSelection: (ids, additive) => store.select(ids, additive),
      getInteraction: () => store.interaction,
      setInteraction: (mode) => store.setInteraction(mode),
      onCommand: (draft) => match.queueCommand({ ...draft }),
      onFocusGround: focusGround,
      onTogglePause: togglePause,
      onToggleMinimap: () => store.toggleMinimap(),
      onSelectionBox: (box) => {
        selectionBox.value = box;
      },
      onError: (message) => store.setError(message),
      assignGroup: (group) => store.assignGroup(group),
      selectGroup: (group) => store.selectGroup(group),
    });
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause);
    loading.value = false;
    return;
  }

  resize();
  observer = new ResizeObserver(resize);
  observer.observe(element);
  store.sync(game.value.snapshot(), 0);
  loading.value = false;
  rafId = requestAnimationFrame(frame);
});

onBeforeUnmount(() => {
  cancelAnimationFrame(rafId);
  observer?.disconnect();
  input?.dispose();
  scene.value?.dispose();
  scene.value = null;
  game.value = null;
  ai = null;
});

function onCommand(draft: Parameters<Game['queueCommand']>[0]): void {
  game.value?.queueCommand({ ...draft });
}
</script>

<template>
  <div class="stage">
    <canvas ref="canvas" class="viewport" />

    <GameHud
      v-if="scene && game && !loading && !error"
      :rules="game.rules"
      :camera="scene.camera"
      :viewport="viewport"
      :paused="store.paused"
      :speed="store.speed"
      :selection-box="selectionBox"
      @command="onCommand"
      @toggle-pause="togglePause"
      @focus-ground="focusGround"
    />

    <div v-if="loading" class="curtain">Gerando o mundo de Eldoria…</div>

    <div v-else-if="error" class="curtain curtain--error">
      <p>Não foi possível iniciar a partida.</p>
      <p class="detail">{{ error }}</p>
      <p class="detail">Seu navegador precisa de WebGL 2 habilitado.</p>
    </div>
  </div>
</template>

<style scoped>
.stage {
  position: relative;
  width: 100%;
  height: 100%;
  background: #0b0d10;
}

.viewport {
  display: block;
  width: 100%;
  height: 100%;
}

.curtain {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  background: radial-gradient(circle at 50% 40%, #1c2430, #07090c 70%);
  color: #d8c9a3;
  font-size: 1.1rem;
  letter-spacing: 0.04em;
}

.curtain--error {
  color: #f0c9a0;
  text-align: center;
  padding: 2rem;
}

.detail {
  max-width: 32rem;
  font-size: 0.85rem;
  color: #9aa4b0;
}
</style>
