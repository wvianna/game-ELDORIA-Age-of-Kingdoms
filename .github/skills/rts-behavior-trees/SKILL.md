---
name: rts-behavior-trees
description: "Procedimento para a IA adversária do ELDORIA: behavior tree com Selector/Sequence/Decorator, blackboard tipado, percepção filtrada por fog of war, utilidade para estratégia, orçamento de tick e dificuldade parametrizada. Use ao implementar ou depurar o oponente em src/ai, ao investigar IA parada, decisão repetida ou comando inválido."
---

# Árvores de comportamento para RTS

A IA usa os mesmos comandos do jogador. Regras em `.github/instructions/ai.instructions.md`.

## 1. Estrutura mínima

```ts
export type Status = 'success' | 'failure' | 'running';

export interface Node {
  tick(ctx: AIContext): Status;
}

export class Selector implements Node {          // OR: primeiro que não falhar
  constructor(private children: Node[]) {}
  tick(ctx: AIContext): Status {
    for (const c of this.children) {
      const s = c.tick(ctx);
      if (s !== 'failure') return s;             // running para a sequência no filho
    }
    return 'failure';
  }
}

export class Sequence implements Node {          // AND: primeiro que falhar
  constructor(private children: Node[]) {}
  tick(ctx: AIContext): Status {
    for (const c of this.children) {
      const s = c.tick(ctx);
      if (s !== 'success') return s;
    }
    return 'success';
  }
}
```

- `running` precisa de estado no nó (memória do cursor da sequência). Um `Sequence` que reinicia do zero a cada tick nunca termina uma construção.
- Folha nunca lança exceção: devolve `failure` com motivo no blackboard.

## 2. Blackboard tipado, não `any`

```ts
interface AIContext {
  readonly player: FactionView;      // visão filtrada, nunca GameState cru
  readonly rng: SeededRandom;
  readonly now: number;              // em ticks, não relógio
  readonly emit: (cmd: Command) => void;
  readonly memory: AIMemory;         // alvo atual, ponto de expansão, fase
}
```

Campos novos exigem tipo explícito. `any` aqui apaga a única garantia de que a IA não toca estado interno.

## 3. Percepção respeita fog of war

`FactionView` é o filtro: contém apenas entidades visíveis/reveladas ao jogador IA. Se um nó precisa "saber onde o inimigo está", ele consulta `view.knownEnemies`, nunca o array global de unidades.

Teste que prova: com o mapa não explorado, `view.knownEnemies` vazio e a IA não emite `attack` para coordenada desconhecida.

## 4. Três camadas, três frequências

| Camada | Decisão | Frequência |
| --- | --- | --- |
| Estratégia | fase (econômica → militar), expansão, composição-alvo | 2 Hz, escalonada entre jogadores |
| Tática | grupo atacar/defender/recuar, escolha de alvo | 5 Hz |
| Micro | posicionamento, formação, foco de dano | por tick, mas só para grupos ativos |

Rodar a árvore inteira por tick em 500 unidades derruba o frame. Escalone por `entityId % N` para distribuir o custo.

## 5. Utilidade para escolher estratégia

Árvore decide "como"; escore decide "o quê":

```ts
const options = [
  { id: 'expand',  score: economyNeed * 0.6 + safety * 0.4 },
  { id: 'attack',  score: armyAdvantage * 0.7 + enemyWeakness * 0.3 },
  { id: 'defend',  score: threatLevel * 0.8 + baseVulnerability * 0.2 },
].sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
```

`localeCompare` como desempate mantém a ordem determinística — `sort` instável com scores iguais produz partidas diferentes com a mesma seed.

## 6. Dificuldade é parâmetro, não trapaça

```json
{
  "easy":   { "reactionTicks": 20, "expandThreshold": 0.7, "attackAdvantage": 1.5, "microPrecision": 0.3 },
  "normal": { "reactionTicks": 10, "expandThreshold": 0.5, "attackAdvantage": 1.2, "microPrecision": 0.7 },
  "hard":   { "reactionTicks": 4,  "expandThreshold": 0.35, "attackAdvantage": 1.05, "microPrecision": 1.0 }
}
```

Nada de recurso extra ou visão total "escondida". Dificuldade altera latência de reação, agressividade e precisão — coisas que o jogador observa e pode aprender a explorar.

## 7. Determinismo

- Aleatoriedade só por `ctx.rng`.
- Ordem de iteração de grupos/entidades por `entityId`.
- Nada de `Set`/`Map` como fonte de ordem de decisão.
- Duas partidas com a mesma seed e mesmos comandos do jogador produzem a mesma sequência de comandos da IA. Divergiu, há fonte de não determinismo.

## 8. Erros que congelam a IA

| Sintoma | Causa |
| --- | --- |
| IA parada para sempre | `Selector` cujo primeiro filho retorna `running` eterno (ex.: espera recurso sem timeout) |
| Constrói a mesma coisa em loop | nó sem memória de conclusão; reconstrução do alvo por tick |
| Unidade presa | comando emitido com alvo inválido/morto; falta validação antes de `emit` |
| Pico de frame | árvore inteira a 20 Hz em todas as unidades |
| Comportamento errático | `Math.random` no nó; sem histerese entre atacar/recuar |
| IA "vidente" | nó lendo estado global em vez de `FactionView` |

## 9. Teste headless que vale

```ts
it('never emits an invalid command over 3000 ticks', () => {
  const game = createGame({ seed: 42, ai: 'normal' });
  for (let t = 0; t < 3000; t++) {
    const before = game.state.version;
    game.tick();
    for (const cmd of game.ai.commandsThisTick) {
      expect(isValidCommand(game.state, cmd)).toBe(true);
    }
    expect(game.state.version).toBeGreaterThanOrEqual(before);
  }
  expect(game.state.units.every(u => !Number.isNaN(u.position.x))).toBe(true);
});
```

Acrescente: hash de estado igual em duas execuções com a mesma seed; IA com mapa não explorado não emite ataque a alvo desconhecido.
