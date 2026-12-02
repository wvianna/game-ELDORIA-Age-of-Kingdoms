import type { ResourceKind } from './WorldData';
import type { ArmorType, AttackType, BuildingKind, FactionId, UnitKind } from './Types';

/**
 * Definições de conteúdo: o `game-designer` preenche `src/data/`, os sistemas só
 * leem. Nenhum número de balanceamento é hardcoded em sistema (AGENTS.md §6).
 */
export interface Cost {
  readonly gold: number;
  readonly wood: number;
  readonly stone: number;
  readonly food: number;
}

export interface UnitDefinition {
  readonly kind: UnitKind;
  readonly name: string;
  readonly cost: Cost;
  readonly trainTime: number;
  readonly hp: number;
  readonly attack: number;
  readonly armor: number;
  readonly attackType: AttackType;
  readonly armorType: ArmorType;
  readonly speed: number;
  readonly range: number;
  readonly sight: number;
  readonly attackCooldown: number;
  readonly population: number;
  readonly canGather: boolean;
  readonly canBuild: boolean;
  readonly radius: number;
}

export interface BuildingDefinition {
  readonly kind: BuildingKind;
  readonly name: string;
  readonly cost: Cost;
  readonly buildTime: number;
  /** Em células lógicas. */
  readonly footprint: number;
  readonly hp: number;
  readonly armor: number;
  readonly armorType: ArmorType;
  readonly sight: number;
  readonly populationProvided: number;
  /** Nulo para construções que não treinam. */
  readonly trains: readonly UnitKind[] | null;
  /** Nulo para construções que não recebem recursos. */
  readonly dropOff: readonly ResourceKind[] | null;
}

/** Identidade visual e nominal da facção; os números vivem em `GameRules`. */
export interface FactionTheme {
  readonly id: FactionId;
  readonly name: string;
  readonly colorPrimary: number;
  readonly colorSecondary: number;
  readonly unitNames: Readonly<Record<UnitKind, string>>;
  readonly buildingNames: Readonly<Record<BuildingKind, string>>;
}

/**
 * Regras compartilhadas: as duas facções usam a mesma tabela de atributos e se
 * diferenciam por tema visual, nomes e composição de exército.
 */
export interface GameRules {
  readonly units: Readonly<Record<UnitKind, UnitDefinition>>;
  readonly buildings: Readonly<Record<BuildingKind, BuildingDefinition>>;
  /** Multiplicador de dano: `counters[attackType][armorType]`. */
  readonly counters: Readonly<Record<AttackType, Readonly<Record<ArmorType, number>>>>;
  readonly factions: Readonly<Record<FactionId, FactionTheme>>;
}

export interface StartingResources {
  readonly gold: number;
  readonly wood: number;
  readonly stone: number;
  readonly food: number;
}

export const STARTING_RESOURCES: StartingResources = {
  gold: 400,
  wood: 400,
  stone: 200,
  food: 300,
};

export const STARTING_WORKERS = 4;
export const POPULATION_CAP_HARD = 100;
