import type { Command } from '@/core/Command';
import { POPULATION_CAP_HARD, type Cost, type GameRules } from '@/core/Definitions';
import type { NavigationGrid } from '@/core/GameState';
import { hashString, SeededRandom } from '@/core/SeededRandom';
import type { BuildingKind, EntityId, PlayerId, UnitKind, Vec2 } from '@/core/Types';
import type { FactionView, KnownBuilding } from './perception';

export type Difficulty = 'easy' | 'normal' | 'hard';

/** Fases da máquina de estados tática (memorial §12). */
export type AIState = 'economy' | 'expand' | 'defend' | 'attack' | 'retreat';

export interface CompositionShare {
  readonly kind: UnitKind;
  readonly weight: number;
}

/**
 * Dificuldade como parâmetro de comportamento, nunca bônus oculto
 * (`.github/instructions/ai.instructions.md`). Os valores vivem na camada de IA
 * porque a tarefa restringe os arquivos editáveis a `src/ai/`.
 */
export interface DifficultyProfile {
  /** Cadência de decisão em ticks. */
  readonly decisionIntervalTicks: number;
  /** Teto de unidades de combate (trabalhadores não contam). */
  readonly armyCap: number;
  /** Multiplicador de agressividade: reduz a vantagem exigida para atacar. */
  readonly aggression: number;
  /** Vantagem de força exigida antes de aplicar `aggression`. */
  readonly baseAttackForceRatio: number;
  /** HP média do grupo abaixo da qual a IA recua. */
  readonly retreatHpRatio: number;
  /** Unidades de combate vivas a partir das quais a IA inicia a incursão. */
  readonly incursionMinimum: number;
  readonly composition: readonly CompositionShare[];
}

export const DIFFICULTY_PROFILES: Readonly<Record<Difficulty, DifficultyProfile>> = {
  easy: {
    decisionIntervalTicks: 60,
    armyCap: 8,
    aggression: 0.8,
    baseAttackForceRatio: 1.2,
    retreatHpRatio: 0.35,
    incursionMinimum: 3,
    composition: [
      { kind: 'swordsman', weight: 0.6 },
      { kind: 'archer', weight: 0.4 },
    ],
  },
  normal: {
    decisionIntervalTicks: 30,
    armyCap: 18,
    aggression: 1,
    baseAttackForceRatio: 1.2,
    retreatHpRatio: 0.35,
    incursionMinimum: 4,
    composition: [
      { kind: 'swordsman', weight: 0.4 },
      { kind: 'archer', weight: 0.3 },
      { kind: 'spearman', weight: 0.2 },
      { kind: 'knight', weight: 0.1 },
    ],
  },
  hard: {
    decisionIntervalTicks: 15,
    armyCap: 30,
    aggression: 1.14,
    baseAttackForceRatio: 1.2,
    retreatHpRatio: 0.35,
    incursionMinimum: 6,
    composition: [
      { kind: 'swordsman', weight: 0.3 },
      { kind: 'archer', weight: 0.25 },
      { kind: 'knight', weight: 0.2 },
      { kind: 'mage', weight: 0.15 },
      { kind: 'spearman', weight: 0.1 },
    ],
  },
};

/** Vantagem efetiva: easy 1.5×, normal 1.2×, hard ≈1.05×. */
export function attackForceRatio(profile: DifficultyProfile): number {
  return profile.baseAttackForceRatio / profile.aggression;
}

/** Memória de decisão da IA; não é persistida na simulação. */
export interface Blackboard {
  readonly player: PlayerId;
  readonly difficulty: Difficulty;
  readonly profile: DifficultyProfile;
  rng: SeededRandom;
  seeded: boolean;
  state: AIState;
  stateSinceTick: number;
  lastThinkTick: number;
  /** Último ponto de ataque conhecido (posição observada, nunca estado oculto). */
  attackPoint: Vec2 | null;
  /** Base inimiga já descoberta: memória honesta; nula enquanto nunca vista. */
  knownEnemyBase: Vec2 | null;
  /** Direção atual da varredura de recursos (slot do leque), avança a cada batedor. */
  scoutSlot: number;
  /** Assinatura → tick antes do qual o comando idêntico é descartado. */
  readonly commandCooldowns: Map<string, number>;
  lastThinkSignatures: string[];
  /** Trabalhadores já comprometidos neste think (ex.: construtor). */
  readonly reservedWorkers: Set<EntityId>;
  /** Última posição observada por unidade, para detectar impasse de movimento. */
  readonly stalls: Map<EntityId, { x: number; z: number; stationary: number; shakes: number }>;
}

export function createBlackboard(player: PlayerId, difficulty: Difficulty, seed?: number): Blackboard {
  return {
    player,
    difficulty,
    profile: DIFFICULTY_PROFILES[difficulty],
    rng: new SeededRandom(deriveSeed(seed ?? 0, player)),
    seeded: seed !== undefined,
    state: 'economy',
    stateSinceTick: 0,
    lastThinkTick: -1,
    attackPoint: null,
    knownEnemyBase: null,
    scoutSlot: 0,
    commandCooldowns: new Map<string, number>(),
    lastThinkSignatures: [],
    reservedWorkers: new Set<EntityId>(),
    stalls: new Map(),
  };
}

/** Seed derivada da partida e do jogador: mesma partida, mesma IA. */
export function deriveSeed(seed: number, player: PlayerId): number {
  return (seed ^ hashString(`ai:${player}`)) >>> 0;
}

/** Comando sem os campos que a fachada preenche (jogador e tick). */
export type CommandDraft = Omit<Command, 'issuedAt' | 'player'>;
export type EmitCommand = (draft: CommandDraft) => void;

export interface AIContext {
  readonly player: PlayerId;
  readonly tick: number;
  readonly rules: GameRules;
  readonly view: FactionView;
  readonly board: Blackboard;
  readonly nav: NavigationGrid;
  readonly emit: EmitCommand;
}

export function findBuildings(
  view: FactionView,
  kind: BuildingKind,
  includeIncomplete = false,
): KnownBuilding[] {
  const result: KnownBuilding[] = [];
  for (const building of view.buildings) {
    if (building.kind !== kind) continue;
    if (!includeIncomplete && !building.complete) continue;
    result.push(building);
  }
  return result.sort((a, b) => a.id - b.id);
}

export function findFirstBuilding(
  view: FactionView,
  kind: BuildingKind,
  includeIncomplete = false,
): KnownBuilding | null {
  return findBuildings(view, kind, includeIncomplete)[0] ?? null;
}

export function queuedCount(view: FactionView, kind: UnitKind): number {
  let total = 0;
  for (const building of view.buildings) {
    for (const queued of building.trainQueue) {
      if (queued === kind) total += 1;
    }
  }
  return total;
}

export function queuedCombatCount(view: FactionView): number {
  let total = 0;
  for (const building of view.buildings) {
    for (const queued of building.trainQueue) {
      if (queued !== 'worker') total += 1;
    }
  }
  return total;
}

export function queuedPopulation(view: FactionView, rules: GameRules): number {
  let total = 0;
  for (const building of view.buildings) {
    for (const queued of building.trainQueue) {
      total += rules.units[queued].population;
    }
  }
  return total;
}

export function hasPopulationRoom(view: FactionView, rules: GameRules, incoming: number): boolean {
  const cap = Math.min(POPULATION_CAP_HARD, view.self.populationCap);
  return view.self.population + queuedPopulation(view, rules) + incoming <= cap;
}

export function canAffordView(view: FactionView, cost: Cost): boolean {
  return (
    view.self.gold >= cost.gold &&
    view.self.wood >= cost.wood &&
    view.self.stone >= cost.stone &&
    view.self.food >= cost.food
  );
}
