/**
 * PRNG determinístico (mulberry32).
 * Mesma seed produz a mesma sequência em qualquer máquina — base do mundo reproduzível
 * (memorial.md §5, §21) e dos testes de determinismo.
 */
export class SeededRandom {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** Próximo float em [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Inteiro em [0, maxExclusive). */
  int(maxExclusive: number): number {
    return Math.floor(this.next() * maxExclusive);
  }

  /** Float em [min, max). */
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new Error('SeededRandom.pick: lista vazia');
    }
    return items[this.int(items.length)];
  }

  /**
   * Sub-stream independente, derivada do estado atual e de um rótulo.
   * Usar uma stream por chunk/uso impede que mudar a ordem de consumo em um gerador
   * altere o resultado dos outros.
   */
  fork(label: string): SeededRandom {
    return new SeededRandom((this.state ^ hashString(label)) >>> 0);
  }
}

/** FNV-1a 32 bits: hash estável de string, independente de plataforma. */
export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}
