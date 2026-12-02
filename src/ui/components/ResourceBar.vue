<script setup lang="ts">
import { computed } from 'vue';
import { TICK_RATE } from '@/core/Configuration';
import type { Snapshot } from '@/core/GameState';

const props = defineProps<{
  snapshot: Snapshot | null;
  /** Contador de sincronização: o snapshot é o mesmo objeto mutável a cada tick. */
  revision: number;
}>();

const human = computed(() => {
  void props.revision;
  return props.snapshot?.players.find((player) => player.isHuman) ?? null;
});

const elapsed = computed(() => {
  void props.revision;
  return formatTime((props.snapshot?.tick ?? 0) / TICK_RATE);
});

function formatTime(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}
</script>

<template>
  <header class="resource-bar eld-panel" aria-label="Recursos do jogador" aria-live="polite">
    <div class="resource" data-testid="res-gold" :aria-label="`Ouro: ${human?.gold ?? 0}`">
      <span class="glyph" aria-hidden="true">◈</span>
      <span class="label">Ouro</span>
      <span class="value eld-numeric">{{ human?.gold ?? 0 }}</span>
    </div>
    <div class="resource" data-testid="res-wood" :aria-label="`Madeira: ${human?.wood ?? 0}`">
      <span class="glyph" aria-hidden="true">⌁</span>
      <span class="label">Madeira</span>
      <span class="value eld-numeric">{{ human?.wood ?? 0 }}</span>
    </div>
    <div class="resource" data-testid="res-stone" :aria-label="`Pedra: ${human?.stone ?? 0}`">
      <span class="glyph" aria-hidden="true">◆</span>
      <span class="label">Pedra</span>
      <span class="value eld-numeric">{{ human?.stone ?? 0 }}</span>
    </div>
    <div class="resource" data-testid="res-food" :aria-label="`Alimento: ${human?.food ?? 0}`">
      <span class="glyph" aria-hidden="true">❧</span>
      <span class="label">Alimento</span>
      <span class="value eld-numeric">{{ human?.food ?? 0 }}</span>
    </div>
    <div class="divider" aria-hidden="true" />
    <div
      class="resource resource--population"
      data-testid="res-population"
      :aria-label="`População: ${human?.population ?? 0} de ${human?.populationCap ?? 0}`"
    >
      <span class="glyph" aria-hidden="true">♟</span>
      <span class="label">População</span>
      <span class="value eld-numeric">
        {{ human?.population ?? 0 }}<span class="cap">/{{ human?.populationCap ?? 0 }}</span>
      </span>
    </div>
    <div class="resource resource--time" data-testid="res-time" :aria-label="`Tempo de partida: ${elapsed}`">
      <span class="glyph" aria-hidden="true">⧖</span>
      <span class="value eld-numeric">{{ elapsed }}</span>
    </div>
  </header>
</template>

<style scoped>
.resource-bar {
  position: absolute;
  top: 0.75rem;
  left: 0.75rem;
  display: flex;
  align-items: center;
  gap: 0.9rem;
  padding: 0.4rem 0.85rem;
  min-height: 2.4rem;
  white-space: nowrap;
}

.resource {
  display: flex;
  align-items: baseline;
  gap: 0.35rem;
}

.glyph {
  color: var(--eld-gold-400, #d9b24a);
  font-size: 0.95rem;
}

.label {
  color: var(--eld-text-dim, #bdb091);
  font-size: 0.72rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.value {
  color: var(--eld-parchment, #f0e2be);
  font-size: 0.95rem;
  font-weight: 700;
}

.cap {
  color: var(--eld-text-dim, #bdb091);
  font-weight: 400;
}

.divider {
  width: 1px;
  align-self: stretch;
  background: var(--eld-stone-500, #5c5343);
}

.resource--time {
  margin-left: auto;
}

.resource--time .value {
  color: var(--eld-gold-300, #ecd28b);
}
</style>
