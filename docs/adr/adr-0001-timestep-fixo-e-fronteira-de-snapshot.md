# ADR-0001 — Timestep fixo e fronteira de snapshot

- Status: aceito
- Data: 2026-12-02
- Decisor: Game Director
- Afeta: `src/core/`, `src/systems/`, `src/entities/`, `src/engine/`, `src/ui/`, `src/ai/`

## Contexto

`docs/memorial.md` §2 exige simulação independente da taxa de renderização, com timestep fixo,
e §25.6 proíbe misturar lógica de simulação com renderização. `AGENTS.md` §5 fixa o sentido:
simulação → renderização por estado somente-leitura; renderização/UI/IA → simulação apenas por
`Command`.

## Decisão

1. `GameLoop` acumula tempo real (`deltaSeconds`) e consome em passos fixos de `FIXED_DT = 1/30 s`.
   Cada passo executa `systems` em ordem determinística declarada em `src/core/Game.ts`.
2. Nenhum sistema lê relógio de parede. `performance.now()` existe apenas no `GameLoop`, que é
   a única fronteira entre tempo real e tempo de simulação.
3. Render lê `Snapshot` (`src/core/Snapshot.ts`): objetos congelados (somente leitura) com tick,
   entidades, recursos e visibilidade. Render interpola entre `prevTick` e `tick` para suavidade.
4. Render, UI e IA produzem `Command` em `src/core/Command.ts` e os entregam na fila do tick
   seguinte; nunca mutam `GameState`.
5. `GameState` é mutável apenas dentro de `src/core/` e `src/systems/`.

## Consequências

Positivas: determinismo testável headless, replay por seed + comandos, render e simulação com
taxas diferentes sem acoplamento.

Negativas: um tick de 1/30 s adiciona até 33 ms de latência visual — mitigado por interpolação
no render. Simulação com muitos sistemas pode passar de 33 ms; o orçamento é medido em teste
(`simulation-testing`), não presumido.

## Alternativas rejeitadas

- Simular dentro de `requestAnimationFrame` com `delta` variável: quebra determinismo e impediria
  comparação de hashes de estado entre execuções.
- Render mandar posição final direto para `GameState`: acopla apresentação à regra de jogo e
  permite estado divergente entre máquinas.

## Notas de implementação

`FIXED_DT` e `MAX_CATCHUP_TICKS` vêm de `src/core/Configuration.ts`, nunca de literal espalhado.
