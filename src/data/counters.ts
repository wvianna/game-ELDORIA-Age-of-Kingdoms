import type { ArmorType, AttackType } from '@/core/Types';

/**
 * Matriz AttackType × ArmorType (memorial §11), aplicada uma única vez no dano:
 * `max(1, ataque - armadura) × counters[ataque][armadura]`.
 * Mantida em dados para que adicionar facção/unidade não exija `if` em sistema.
 */
export const COUNTER_MATRIX = {
  melee: { light: 1.3, medium: 1.0, heavy: 1.15, building: 0.6 },
  pierce: { light: 1.25, medium: 1.15, heavy: 0.7, building: 0.5 },
  siege: { light: 0.6, medium: 0.8, heavy: 1.0, building: 1.8 },
  magic: { light: 1.0, medium: 1.0, heavy: 1.3, building: 1.0 },
} as const satisfies Record<AttackType, Record<ArmorType, number>>;
