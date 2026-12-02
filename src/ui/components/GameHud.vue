<script setup lang="ts">
import { computed } from 'vue';
import type { GameRules } from '@/core/Definitions';
import type { GameOverState, PlayerState, Snapshot } from '@/core/GameState';
import type { CommandDraft, InteractionMode } from '@/ui/stores/gameStore';
import { useGameStore } from '@/ui/stores/gameStore';
import type { GroundPoint, PickCamera, ScreenBox } from '@/ui/input/picking';
import ResourceBar from './ResourceBar.vue';
import SelectionPanel from './SelectionPanel.vue';
import CommandPanel from './CommandPanel.vue';
import MinimapPanel from './MinimapPanel.vue';
import DebugPanel from './DebugPanel.vue';
import GameOverOverlay from './GameOverOverlay.vue';

const props = withDefaults(
  defineProps<{
    rules: GameRules;
    camera?: PickCamera | null;
    viewport?: { width: number; height: number };
    paused?: boolean;
    speed?: number;
    selectionBox?: ScreenBox | null;
  }>(),
  {
    camera: null,
    viewport: () => ({ width: 0, height: 0 }),
    paused: false,
    speed: 1,
    selectionBox: null,
  },
);

const emit = defineEmits<{
  command: [command: CommandDraft];
  togglePause: [];
  focusGround: [point: GroundPoint];
}>();

const store = useGameStore();

const snapshot = computed<Snapshot | null>(() => store.live);
const selection = computed(() => store.selected);
const gameOver = computed<GameOverState | null>(() => {
  void store.revision;
  return store.snapshot?.gameOver ?? null;
});
const players = computed<readonly PlayerState[]>(() => {
  void store.revision;
  return store.snapshot?.players ?? [];
});
const tick = computed(() => {
  void store.revision;
  return store.snapshot?.tick ?? 0;
});

const boxStyle = computed(() => {
  const box = props.selectionBox;
  return {
    left: `${box?.x ?? 0}px`,
    top: `${box?.y ?? 0}px`,
    width: `${box?.width ?? 0}px`,
    height: `${box?.height ?? 0}px`,
  };
});

function onMode(mode: InteractionMode | null): void {
  store.setInteraction(mode);
}
</script>

<template>
  <div class="eldoria-hud">
    <div v-if="props.selectionBox" class="selection-box" :style="boxStyle" aria-hidden="true" />

    <ResourceBar :snapshot="snapshot" :revision="store.revision" />
    <DebugPanel
      :stats="store.stats"
      :tick="tick"
      :paused="props.paused"
      :speed="props.speed"
      :selection-count="store.selectionCount"
    />

    <SelectionPanel
      :snapshot="snapshot"
      :revision="store.revision"
      :selection="selection"
      :rules="props.rules"
    />

    <CommandPanel
      :snapshot="snapshot"
      :revision="store.revision"
      :selection="selection"
      :rules="props.rules"
      :interaction="store.interaction"
      @command="emit('command', $event)"
      @mode="onMode"
    />

    <MinimapPanel
      v-if="store.showMinimap"
      :snapshot="snapshot"
      :revision="store.revision"
      :camera="props.camera"
      :viewport="props.viewport"
      @focus-ground="emit('focusGround', $event)"
    />
    <button
      v-else
      type="button"
      class="minimap-toggle eld-panel"
      aria-label="Mostrar minimapa (M)"
      @click="store.toggleMinimap()"
    >
      Mostrar minimapa <kbd>M</kbd>
    </button>

    <button
      v-if="props.paused"
      type="button"
      class="pause-badge eld-panel"
      @click="emit('togglePause')"
    >
      Pausado — continuar <kbd>P</kbd>
    </button>

    <div v-if="store.lastError" class="error-toast eld-panel" role="alert">
      <span data-testid="hud-error">{{ store.lastError }}</span>
      <button type="button" class="error-close" aria-label="Dispensar aviso" @click="store.setError(null)">
        ×
      </button>
    </div>

    <GameOverOverlay
      v-if="gameOver"
      :game-over="gameOver"
      :players="players"
      :rules="props.rules"
    />
  </div>
</template>

<style src="../theme.css"></style>

<style scoped>
.selection-box {
  position: fixed;
  z-index: 25;
  border: 1px solid var(--eld-gold-300, #ecd28b);
  background: rgb(236 210 139 / 12%);
  pointer-events: none;
}

kbd {
  display: inline-block;
  padding: 0 0.25rem;
  border: 1px solid var(--eld-stone-500, #5c5343);
  border-radius: 2px;
  color: var(--eld-gold-300, #ecd28b);
  font-family: var(--eld-font-numeric, monospace);
  font-size: 0.66rem;
}

.minimap-toggle {
  position: absolute;
  right: 0.75rem;
  bottom: 0.75rem;
  padding: 0.4rem 0.7rem;
  color: var(--eld-text-dim, #bdb091);
  font-size: 0.76rem;
  cursor: pointer;
}

.pause-badge {
  position: absolute;
  top: 0.75rem;
  left: 50%;
  transform: translateX(-50%);
  padding: 0.4rem 0.9rem;
  border-color: var(--eld-gold-300, #ecd28b);
  color: var(--eld-gold-300, #ecd28b);
  font-family: var(--eld-font-display, Georgia, serif);
  font-size: 0.8rem;
  letter-spacing: 0.08em;
  cursor: pointer;
}

.error-toast {
  position: absolute;
  left: 50%;
  bottom: 9.5rem;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 0.6rem;
  max-width: min(30rem, calc(100vw - 2rem));
  padding: 0.45rem 0.75rem;
  border-color: var(--eld-danger, #e08a76);
  color: var(--eld-parchment, #f0e2be);
  font-size: 0.78rem;
}

.error-close {
  border: none;
  background: none;
  color: var(--eld-text-dim, #bdb091);
  font-size: 1rem;
  line-height: 1;
  cursor: pointer;
}
</style>
