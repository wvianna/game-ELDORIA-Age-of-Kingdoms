---
name: simulation-testing
description: "Procedimento para testar a simulação do ELDORIA sem navegador: runner de script de comandos, hash de estado para provar determinismo, testes de invariante, soak test e orçamento de tempo por tick. Use ao testar src/core, src/entities, src/systems e src/ai, ao investigar dessincronização entre execuções ou ao cobrir o fluxo coletar → construir → treinar → combater."
---

# Testar a simulação headless

Nada aqui monta componente Vue nem lê DOM. Regras em `.github/instructions/tests.instructions.md`.

## 1. Runner de script de comandos

Um teste de simulação é um roteiro de comandos com tick marcado. Guarde como fixture tipada:

```ts
export interface ScriptedCommand {
  tick: number;
  cmd: Command;
}

export function runScript(seed: number, script: ScriptedCommand[], ticks: number) {
  const game = createGame({ seed });
  let next = 0;
  for (let t = 0; t < ticks; t++) {
    while (next < script.length && script[next].tick === t) {
      game.enqueue(script[next++].cmd);
    }
    game.tick();
  }
  return game;
}
```

O script é dado de teste, versionado junto. Reaproveite o mesmo script entre testes de comportamento, determinismo e regressão.

## 2. Hash de estado: a única prova real de determinismo

```ts
export function hashState(state: GameState): number {
  let h = 0x811c9dc5; // FNV-1a
  const mix = (n: number) => {
    h ^= n | 0;
    h = Math.imul(h, 0x01000193) >>> 0;
  };
  const q = (v: number) => Math.round(v * 1024); // quantiza float

  mix(state.tick);
  for (const e of state.entities) {         // ordem estável por id
    mix(e.id);
    mix(q(e.position.x)); mix(q(e.position.z));
    mix(e.hp);
  }
  mix(state.resources.food); mix(state.resources.wood);
  return h >>> 0;
}
```

Provas mínimas:

```ts
it('same seed + same script = same state', () => {
  const a = runScript(7, SCRIPT, 600);
  const b = runScript(7, SCRIPT, 600);
  expect(hashState(a.state)).toBe(hashState(b.state));
});

it('different seed diverges', () => {
  const a = runScript(7, SCRIPT, 600);
  const b = runScript(8, SCRIPT, 600);
  expect(hashState(a.state)).not.toBe(hashState(b.state));
});
```

Se a segunda falhar, seu jogo ignora a seed. Se a primeira falhar, existe fonte de não determinismo: relógio, `Math.random`, ordem de `Set`/`Map` ou float acumulado.

## 3. Testes de invariante (valem mais que snapshot)

Rode um cenário longo e asserte propriedades que sempre devem valer:

```ts
it('never breaks invariants over 5000 ticks', () => {
  const game = runScript(123, SCRIPT, 5000);
  const s = game.state;

  expect(s.resources.food).toBeGreaterThanOrEqual(0);
  expect(s.resources.wood).toBeGreaterThanOrEqual(0);
  expect(s.population.used).toBeLessThanOrEqual(s.population.cap);
  expect(s.entities.every(e => Number.isFinite(e.position.x) && Number.isFinite(e.position.z))).toBe(true);
  expect(s.entities.filter(e => e.hp <= 0)).toHaveLength(0); // morto é removido
  expect(s.entities.length).toBeLessThan(2000);              // sem vazamento de entidade
});
```

Invariantes por sistema: recurso nunca negativo, população nunca acima do teto, entidade morta removida, pathfinding sempre devolve caminho vazio ou válido (nunca `undefined` mascarado).

## 4. Fluxos de integração exigidos

Cobrir o caminho do memorial §23 com um teste cada:

1. iniciar partida → estado inicial válido (recursos, base, trabalhadores).
2. trabalhador coleta → recurso sobe após N ticks.
3. construir → custo debitado na hora, obra conclui no tempo previsto.
4. treinar → custo e tempo respeitados, unidade aparece na saída correta.
5. mover → posição muda e converge para o destino.
6. combater → HP cai conforme dano esperado, morte remove entidade.

Cada um com `expect` de estado, não de log.

## 5. Testes de limite, não só de caminho feliz

- Construir sem recurso: comando descartado, sem débito, sem exceção.
- Treinar acima do teto populacional: rejeitado com evento.
- Mover para célula bloqueada: caminho mais próximo ou rejeição explícita.
- Ordem em unidade morta: no-op estável.
- Dano em alvo já morto no mesmo tick: não duplica morte.

## 6. Orçamento de tempo por tick

Teste de performance é útil como guarda de regressão, com margem para CI lento:

```ts
it('simulates 500 units within budget', () => {
  const game = createGame({ seed: 1, units: 500 });
  for (let i = 0; i < 50; i++) game.tick();  // warmup JIT
  const t0 = performance.now();
  for (let i = 0; i < 200; i++) game.tick();
  const msPerTick = (performance.now() - t0) / 200;

  expect(msPerTick).toBeLessThan(12); // alvo real é 8 ms
});
```

Reporte o pior caso em partida longa, não só a média do cenário artificial.

## 7. O que não fazer

| Prática | Problema |
| --- | --- |
| Mockar `MovementSystem` para o teste passar | Prova nada sobre o jogo |
| Asserir `console.log` ou snapshot de objeto inteiro | Quebra em qualquer campo novo |
| Usar `Date.now()`/`setTimeout` no teste | Não determinístico e lento |
| Testar 1 tick | Não cobre acumulação nem estado `running` |
| Ignorar o teste de seed | Determinismo vira promessa não verificada |
| Tolerância de float zero em posição | Ruído de arredondamento; quantize antes de comparar |
