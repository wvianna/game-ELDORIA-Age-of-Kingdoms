<script setup lang="ts">
import type { HudStats } from '@/ui/stores/gameStore';

defineProps<{
  stats: HudStats;
  tick: number;
  paused: boolean;
  speed: number;
  selectionCount: number;
}>();
</script>

<template>
  <aside class="debug-panel" aria-label="Métricas de desempenho" data-testid="debug-panel">
    <span class="line fps">{{ Math.round(stats.framesPerSecond) }} FPS</span>
    <span class="line">{{ stats.drawCalls }} calls</span>
    <span class="line">{{ (stats.triangles / 1000).toFixed(0) }}k tri</span>
    <span class="line muted">tick {{ tick }}</span>
    <span class="line muted">{{ paused ? 'pausado' : `x${speed.toFixed(1)}` }}</span>
    <span class="line muted">sel {{ selectionCount }}</span>
  </aside>
</template>

<style scoped>
.debug-panel {
  position: absolute;
  top: 0.75rem;
  right: 0.75rem;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.05rem;
  padding: 0.3rem 0.55rem;
  border: 1px solid rgb(107 90 52 / 70%);
  border-radius: 3px;
  background: rgb(12 16 22 / 72%);
  color: var(--eld-text-dim, #bdb091);
  font-family: var(--eld-font-numeric, monospace);
  font-size: 0.7rem;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}

.fps {
  color: #9fd486;
  font-weight: 700;
}

.muted {
  color: #8b8271;
}
</style>
