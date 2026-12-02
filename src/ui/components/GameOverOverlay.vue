<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { GameRules } from '@/core/Definitions';
import type { GameOverState, PlayerState } from '@/core/GameState';

const props = defineProps<{
  gameOver: GameOverState;
  players: readonly PlayerState[];
  rules: GameRules;
}>();

const emit = defineEmits<{ close: [] }>();

const closed = ref(false);

watch(
  () => props.gameOver,
  () => {
    closed.value = false;
  },
);

const human = computed(() => props.players.find((player) => player.isHuman) ?? null);
const winner = computed(() => props.players.find((player) => player.id === props.gameOver.winner) ?? null);
const won = computed(() => human.value !== null && winner.value?.id === human.value.id);

const winnerName = computed(() => {
  const player = winner.value;
  if (!player) return 'Reino desconhecido';
  return props.rules.factions[player.faction]?.name ?? player.faction;
});

function dismiss(): void {
  closed.value = true;
  emit('close');
}
</script>

<template>
  <div v-if="!closed" class="overlay" role="alertdialog" aria-labelledby="game-over-title" aria-modal="true">
    <div class="card eld-panel">
      <p class="kicker">{{ won ? 'Vitória' : 'Derrota' }}</p>
      <h2 id="game-over-title" class="eld-title" data-testid="game-over-title">
        {{ winnerName }} domina Eldoria
      </h2>
      <p class="detail">
        A partida terminou no tick {{ gameOver.tick }}. Não há reinício implementado no contrato da simulação.
      </p>
      <button type="button" class="dismiss" @click="dismiss">Ver o mapa</button>
    </div>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: grid;
  place-items: center;
  background: radial-gradient(circle at 50% 40%, rgb(20 14 7 / 72%), rgb(5 4 2 / 88%));
  pointer-events: auto;
}

.card {
  width: min(28rem, calc(100vw - 2rem));
  padding: 1.4rem 1.6rem;
  text-align: center;
}

.kicker {
  margin: 0 0 0.35rem;
  color: var(--eld-gold-400, #d9b24a);
  font-size: 0.78rem;
  letter-spacing: 0.22em;
  text-transform: uppercase;
}

h2 {
  margin: 0 0 0.6rem;
  font-size: 1.35rem;
}

.detail {
  margin: 0 0 1rem;
  color: var(--eld-text-dim, #bdb091);
  font-size: 0.82rem;
}

.dismiss {
  padding: 0.45rem 1.1rem;
  border: 1px solid var(--eld-gold-500, #b8943f);
  border-radius: 3px;
  background: linear-gradient(180deg, #3a2a16, #1d140b);
  color: var(--eld-parchment, #f0e2be);
  font-size: 0.85rem;
  cursor: pointer;
}

.dismiss:hover {
  border-color: var(--eld-gold-300, #ecd28b);
}
</style>
