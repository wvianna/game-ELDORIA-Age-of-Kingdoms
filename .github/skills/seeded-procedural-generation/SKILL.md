---
name: seeded-procedural-generation
description: "Procedimento para geração procedural determinística por seed no ELDORIA: PRNG (mulberry32), hash inteiro 2D/3D, value noise, fbm, domain warp, sub-streams por chunk/uso, custo por vértice e teste de determinismo. Use ao implementar ou revisar terreno, biomas, vegetação, texturas e variação procedural em src/procedural e src/world."
---

# Geração procedural determinística

Mesma seed → mesmo mundo, sempre. Regras de `AGENTS.md` §6 e `.github/instructions/render.instructions.md`.

## 1. PRNG de linha de execução

`Math.random()` é proibido. Um PRNG por escopo, sem estado global:

```ts
// src/procedural/SeededRandom.ts
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
```

- 32 bits, rápido, período suficiente para geração de mundo. Não é criptográfico (não precisa ser).
- Um `SeededRandom` por consumidor. Compartilhar um único gerador entre terreno e vegetação faz a vegetação mudar quando você altera o terreno — bug clássico.

## 2. Sub-streams: o que torna a geração reordenável

Derive seeds independentes do que está sendo gerado, não da ordem de chamada:

```ts
export function hash2D(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 0x27d4eb2d)
        ^ Math.imul(y | 0, 0x165667b1)
        ^ Math.imul(seed | 0, 0x9e3779b1);
  h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

// seed de um chunk para um uso específico
const chunkSeed = hash2D(chunkX, chunkZ, hash2D(usage, 0, worldSeed));
const rng = mulberry32(chunkSeed);
```

- `usage` é uma constante por sistema (`TERRAIN`, `VEGETATION`, `ROCKS`, `WATER`).
- Chunk gerado fora de ordem produz o mesmo resultado; stream para carregar/descarregar chunk não muda o mundo.
- Fronteira de chunk: calcule altura a partir de coordenada global, não local, senão aparece costura.

## 3. Ruído sem biblioteca

Value noise com hash inteiro na grade e interpolação suave:

```ts
const smooth = (t: number) => t * t * (3 - 2 * t);

export function valueNoise2D(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = smooth(x - x0), fy = smooth(y - y0);
  const h = (ix: number, iy: number) => hash2D(ix, iy, seed) / 4294967296;
  const a = h(x0, y0), b = h(x0 + 1, y0);
  const c = h(x0, y0 + 1), d = h(x0 + 1, y0 + 1);
  const top = a + (b - a) * fx;
  const bottom = c + (d - c) * fx;
  return top + (bottom - top) * fy; // 0..1
}

export function fbm2D(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++, amp *= 0.5, freq *= 2) {
    sum += valueNoise2D(x * freq, y * freq, seed + i * 1013) * amp;
    norm += amp;
  }
  return sum / norm;
}
```

- `i * 1013` (primo) separa oitavas sem correlacioná-las.
- Domain warp para rios e costas: `fbm2D(x + 4 * fbm2D(x, y, s1), y + 4 * fbm2D(x, y, s2), s3)`.
- Terreno final: `altura = base + amplitude * (fbm - 0.5)` com curva de potência para planícies jogáveis; bioma decidido por altitude + umidade (dois campos de ruído com seeds distintas).

## 4. Custo

- Amostre ruído na resolução do mesh, não por pixel de textura em tempo de geração pesada.
- `Float32Array` para heightmap; uma passada por chunk; cache por `(chunkX, chunkZ, seed)`.
- Orçamento de referência: chunk 64×64 em ≤ 2 ms no desktop de referência. Medir, não estimar.
- Vegetação por densidade: `rng() < densidade` com rejeição por inclinação/altitude; instancing no render.

## 5. Determinismo: onde ele quebra

| Armadilha | Correção |
| --- | --- |
| `Math.sin/cos` usados para gerar dados **de jogo** | variam entre plataformas em último bit; use hash inteiro e interpolação polinomial |
| Ordem de chamadas altera stream | sub-stream por chunk/uso (§2) |
| `Set`/`Map` como fonte de ordem | ordene por chave antes de gerar |
| `parseFloat` de string formatada | mantenha número, formate só na UI |
| Cache com chave incompleta | chave = seed + chunk + versão do algoritmo (`GENERATOR_VERSION`) |

`GENERATOR_VERSION` constante: mudar o algoritmo invalida mundos salvos; incremente junto com a mudança.

## 6. Teste que prova a promessa

```ts
import { describe, expect, it } from 'vitest';
import { fbm2D } from '../../src/procedural/SeededRandom';

describe('procedural determinism', () => {
  it('same seed, same field', () => {
    const a = Array.from({ length: 64 }, (_, i) => fbm2D(i * 0.37, 12.5, 1234));
    const b = Array.from({ length: 64 }, (_, i) => fbm2D(i * 0.37, 12.5, 1234));
    expect(a).toEqual(b);
  });

  it('different seed, different field', () => {
    expect(fbm2D(3.7, 12.5, 1234)).not.toBe(fbm2D(3.7, 12.5, 1235));
  });
});
```

Chunk fora de ordem merece teste próprio: gerar `(1,0)` antes de `(0,0)` e depois na ordem natural deve produzir o mesmo heightmap.
