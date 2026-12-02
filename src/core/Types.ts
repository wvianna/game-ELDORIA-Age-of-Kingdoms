/**
 * Tipos base da simulação. Nenhum import de Three.js, Vue ou DOM aqui.
 */
export type EntityId = number;
export type PlayerId = number;
export type FactionId = 'dawn' | 'horde';

export type UnitKind =
  | 'worker'
  | 'swordsman'
  | 'archer'
  | 'spearman'
  | 'knight'
  | 'mage'
  | 'priest'
  | 'catapult';

export type BuildingKind =
  | 'townhall'
  | 'house'
  | 'barracks'
  | 'archery'
  | 'stable'
  | 'forge'
  | 'tower'
  | 'temple'
  | 'farm'
  | 'lumbermill'
  | 'mine';

/** Categoria de ataque/armadura: define a matriz de vantagem (memorial §11). */
export type AttackType = 'melee' | 'pierce' | 'siege' | 'magic';
export type ArmorType = 'light' | 'medium' | 'heavy' | 'building';

export interface Vec2 {
  x: number;
  z: number;
}

export const UNIT_ATTACK_RANGE: Readonly<Record<UnitKind, number>> = {
  worker: 1.1,
  swordsman: 1.3,
  archer: 7,
  spearman: 1.8,
  knight: 1.4,
  mage: 8,
  priest: 7,
  catapult: 13,
};

export const UNIT_RADIUS: Readonly<Record<UnitKind, number>> = {
  worker: 0.42,
  swordsman: 0.5,
  archer: 0.46,
  spearman: 0.5,
  knight: 0.66,
  mage: 0.46,
  priest: 0.46,
  catapult: 0.85,
};

/** Raio de visão por tipo de unidade (memorial §13). */
export const UNIT_SIGHT: Readonly<Record<UnitKind, number>> = {
  worker: 8,
  swordsman: 9,
  archer: 12,
  spearman: 9,
  knight: 11,
  mage: 11,
  priest: 11,
  catapult: 9,
};

export const BUILDING_SIGHT = 13;
