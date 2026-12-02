import { describe, expect, it } from 'vitest';
import { fogAlphaForValue, fogTextureValue } from './FogOverlay';

describe('fogTextureValue', () => {
  it('distingue nunca visto, explorado e visível', () => {
    expect(fogTextureValue(0, 0)).toBe(0);
    expect(fogTextureValue(1, 0)).toBe(1);
    expect(fogTextureValue(1, 2)).toBe(2);
  });

  it('visibilidade presente vence o histórico de exploração', () => {
    expect(fogTextureValue(0, 2)).toBe(2);
    expect(fogTextureValue(1, 2)).toBe(2);
  });

  it('trata valores cumulativos como explorado', () => {
    expect(fogTextureValue(0, 1)).toBe(0);
    expect(fogTextureValue(2, 0)).toBe(1);
  });
});

describe('fogAlphaForValue', () => {
  it('nunca visto é opaco, explorado é 55% e visível é transparente', () => {
    expect(fogAlphaForValue(0)).toBe(1);
    expect(fogAlphaForValue(1)).toBeCloseTo(0.55, 5);
    expect(fogAlphaForValue(2)).toBe(0);
  });
});
