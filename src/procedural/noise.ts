/**
 * Ruído determinístico sem biblioteca externa (seeded-procedural-generation).
 * Hash inteiro + interpolação polinomial: não usa `Math.sin/cos`, que diferem
 * no último bit entre plataformas e quebrariam o determinismo por seed.
 */

/** FNV-1a 32 bits sobre coordenadas inteiras. Mesma entrada = mesmo inteiro em qualquer motor. */
export function hash2D(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Hash 2D normalizado em [0, 1). Divisão por 2^32 é exata em IEEE-754. */
export function hashUnit2D(x: number, y: number, seed: number): number {
  return hash2D(x, y, seed) / 4294967296;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Value noise com interpolação suave; retorna 0..1. */
export function valueNoise2D(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = smooth(x - x0);
  const fy = smooth(y - y0);

  const a = hashUnit2D(x0, y0, seed);
  const b = hashUnit2D(x0 + 1, y0, seed);
  const c = hashUnit2D(x0, y0 + 1, seed);
  const d = hashUnit2D(x0 + 1, y0 + 1, seed);

  const top = a + (b - a) * fx;
  const bottom = c + (d - c) * fx;
  return top + (bottom - top) * fy;
}

/** Soma de oitavas normalizada em 0..1. Oitavas separadas por primo para não correlacionar. */
export function fbm2D(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amplitude = 0.5;
  let frequency = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++, amplitude *= 0.5, frequency *= 2) {
    sum += valueNoise2D(x * frequency, y * frequency, seed + i * 1013) * amplitude;
    norm += amplitude;
  }
  return sum / norm;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}
