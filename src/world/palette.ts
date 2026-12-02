/**
 * Paleta única do mundo (memorial §4). Shaders e instancing leem daqui para não
 * espalhar hex soltos por arquivo — uma cor muda em um lugar só.
 */

/** Cores base do terreno misturadas no shader por altura, inclinação e bioma. */
export const TERRAIN_COLORS = {
  sand: 0xd8c48f,
  grass: 0x5f8a3f,
  forest: 0x3c6338,
  rock: 0x7b7468,
  snow: 0xeef3f2,
  desert: 0xc7a15f,
  swamp: 0x55613b,
  underwater: 0x4f6f63,
} as const;

/** Céu, sol, névoa e água — a neblina combina com a cor do horizonte. */
export const ENVIRONMENT_COLORS = {
  skyZenith: 0x4d86c6,
  skyHorizon: 0xdcd5c0,
  sun: 0xfff0cf,
  sunLight: 0xffe9c4,
  hemiSky: 0xa8c8e8,
  hemiGround: 0x4a3d2b,
  waterDeep: 0x1f4f5e,
  waterShallow: 0x67a8a2,
} as const;

/** Tronco, copa por bioma e rocha. Copa recebe variação por instância. */
export const VEGETATION_COLORS = {
  trunk: 0x5a4230,
  canopyTemperate: 0x3f7a34,
  canopyEnchanted: 0x2f7a67,
  canopyPlains: 0x6b8f3c,
  canopySwamp: 0x4b6a33,
  canopyMountain: 0x33583a,
  rock: 0x8a857c,
} as const;
