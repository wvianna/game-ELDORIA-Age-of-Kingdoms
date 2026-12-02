/**
 * Constantes compartilhadas de tempo e dimensão.
 * Fonte: docs/adr/adr-0001-timestep-fixo-e-fronteira-de-snapshot.md
 */
export const TICK_RATE = 30;
export const FIXED_DT = 1 / TICK_RATE;

/** Teto de passos por frame: impede que uma aba em background acumule minutos de simulação. */
export const MAX_CATCHUP_TICKS = 5;

/** Unidades de mundo por célula lógica. Terreno e navegação usam a mesma escala. */
export const CELL_SIZE = 1;

export type MapSize = 'small' | 'medium' | 'large';

/** memorial.md §5: Pequeno 128, Médio 256, Grande 512 células. */
export const MAP_CELLS: Readonly<Record<MapSize, number>> = {
  small: 128,
  medium: 256,
  large: 512,
};

export const DEFAULT_SEED = 1337;
export const DEFAULT_MAP_SIZE: MapSize = 'medium';
