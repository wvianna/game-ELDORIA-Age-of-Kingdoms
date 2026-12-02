import { markRaw } from 'vue';
import { defineStore } from 'pinia';
import type { Command } from '@/core/Command';
import type { PlayerState, Snapshot } from '@/core/GameState';
import type { BuildingKind, EntityId } from '@/core/Types';

/**
 * Estado de tela da partida. A store nunca conhece `Game`: o host chama
 * `sync(snapshot)` e traduz as ações de UI em `Command`. Fonte: AGENTS.md §5.
 */

/** O snapshot é o mesmo objeto mutável; o HUD não precisa de mais que 10 Hz. */
export const HUD_SYNC_INTERVAL_MS = 100;

/** Grupos de controle 1..9, como no memorial §15. */
export const CONTROL_GROUP_COUNT = 9;

/** Comando de UI ainda sem jogador/tick; o host completa `issuedAt` ao enfileirar. */
export type CommandDraft = Omit<Command, 'issuedAt'>;

/** Modo de interação armado no painel de comandos e consumido pelo próximo clique. */
export type InteractionMode =
  | { readonly type: 'move' }
  | { readonly type: 'attack' }
  | { readonly type: 'attackMove' }
  | { readonly type: 'gather' }
  | { readonly type: 'build'; readonly kind: BuildingKind };

export interface HudStats {
  framesPerSecond: number;
  drawCalls: number;
  triangles: number;
}

interface GameStoreState {
  snapshot: Snapshot | null;
  /** Incrementa a cada sync aceito; é o relógio reativo do HUD. */
  revision: number;
  lastSyncAt: number;
  selected: EntityId[];
  controlGroups: Record<number, EntityId[]>;
  interaction: InteractionMode | null;
  lastError: string | null;
  showMinimap: boolean;
  paused: boolean;
  speed: number;
  stats: HudStats;
}

function isAlive(snapshot: Snapshot | null, id: EntityId): boolean {
  return snapshot !== null && (snapshot.units.has(id) || snapshot.buildings.has(id));
}

export const useGameStore = defineStore('game', {
  state: (): GameStoreState => ({
    snapshot: null,
    revision: 0,
    lastSyncAt: Number.NEGATIVE_INFINITY,
    selected: [],
    controlGroups: {},
    interaction: null,
    lastError: null,
    showMinimap: true,
    paused: false,
    speed: 1,
    stats: { framesPerSecond: 0, drawCalls: 0, triangles: 0 },
  }),

  getters: {
    /**
     * Snapshot para leitura. Depende de `revision` de propósito: o objeto
     * devolvido por `Game.snapshot()` é sempre o mesmo, então a reatividade
     * vem do contador, não da referência.
     */
    live(state): Snapshot | null {
      void state.revision;
      return state.snapshot;
    },

    humanPlayer(): PlayerState | null {
      return this.live?.players.find((player) => player.isHuman) ?? null;
    },

    selectionCount(state): number {
      return state.selected.length;
    },
  },

  actions: {
    /** Troca o snapshot no máximo a cada `HUD_SYNC_INTERVAL_MS`. Retorna se aceitou. */
    sync(snapshot: Snapshot, nowMs: number = performance.now()): boolean {
      if (nowMs - this.lastSyncAt < HUD_SYNC_INTERVAL_MS) {
        return false;
      }
      this.lastSyncAt = nowMs;
      this.snapshot = markRaw(snapshot);
      this.revision += 1;
      this.selected = this.selected.filter((id) => isAlive(snapshot, id));
      return true;
    },

    /** Seleção determinística (ordenada por id) — memória do contrato de comando. */
    select(ids: readonly EntityId[], additive = false): void {
      const incoming = [...new Set(ids)].sort((a, b) => a - b);
      if (!additive) {
        this.selected = incoming;
        return;
      }
      const next = new Set(this.selected);
      for (const id of incoming) {
        if (next.has(id)) next.delete(id);
        else next.add(id);
      }
      this.selected = [...next].sort((a, b) => a - b);
    },

    clearSelection(): void {
      this.selected = [];
    },

    assignGroup(group: number): void {
      if (!Number.isInteger(group) || group < 1 || group > CONTROL_GROUP_COUNT) return;
      this.controlGroups[group] = [...this.selected].sort((a, b) => a - b);
    },

    /** Recupera o grupo descartando entidades que morreram desde a criação. */
    selectGroup(group: number): void {
      const stored = this.controlGroups[group] ?? [];
      this.selected = stored
        .filter((id) => isAlive(this.snapshot, id))
        .sort((a, b) => a - b);
    },

    setInteraction(mode: InteractionMode | null): void {
      this.interaction = mode;
    },

    toggleMinimap(): void {
      this.showMinimap = !this.showMinimap;
    },

    setError(message: string | null): void {
      this.lastError = message;
    },

    setPaused(paused: boolean): void {
      this.paused = paused;
    },

    setSpeed(speed: number): void {
      this.speed = speed;
    },

    setStats(stats: HudStats): void {
      this.stats = stats;
    },
  },
});
