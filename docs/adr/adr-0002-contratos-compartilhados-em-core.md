# ADR-0002 — `SeededRandom` e `WorldData` como contratos em `src/core/`

- Status: aceito
- Data: 2026-12-02
- Decisor: Game Director
- Afeta: `src/core/`, `src/procedural/`, `src/world/`, `src/systems/`, `src/engine/`

## Contexto

`docs/memorial.md` §22 sugere `src/procedural/SeededRandom.ts` e `src/world/NavigationGrid.ts`.
`AGENTS.md` §3 permite apenas o sentido `world/`, `engine/`, `procedural/`, `effects/` → `core/`,
`entities/`. A simulação (`systems/`) não pode importar `world/` nem `procedural/`, mas precisa
do mesmo PRNG e do mesmo terreno que a renderização usa — senão existem duas fontes de verdade
e o mundo deixa de ser reproduzível por seed (§5, §21, §25.16).

## Decisão

1. `SeededRandom` canônico mora em `src/core/SeededRandom.ts`: PRNG puro, sem dependências,
   importável por qualquer camada. `src/procedural/` o reexporta para uso em noise/vegetação.
2. `WorldData` (`src/core/WorldData.ts`) é o contrato do terreno: dimensões lógicas, `Float32Array`
   de alturas, ids de bioma, máscara de navegabilidade e posições de recursos. É tipo + validação,
   sem geração.
3. `src/world/WorldGenerator.ts` **produz** `WorldData` a partir da seed; `app/` injeta o resultado
   em `Game`. A simulação consome `WorldData` sem saber que Three.js existe; o render constrói
   malha a partir do mesmo objeto.
4. `NavigationGrid` derivado de `WorldData` vive em `src/systems/NavigationGrid.ts` porque é dado
   de simulação (custo de deslocamento, obstáculo), não de apresentação.

## Consequências

Positivas: uma única geração por seed alimenta simulação e render; simulação roda em Node sem
canvas; nenhuma seta de dependência aponta para fora de `core/`.

Negativas: `core/` cresce além de "loop e estado" e passa a conter dois tipos de dado de mundo.
Aceito: são contratos, não comportamento de jogo.

## Alternativas rejeitadas

- PRNG duplicado em `procedural/` e `systems/`: duas sequências divergem e o determinismo quebra
  silenciosamente.
- `systems/` importar `world/`: inverte a seta do `AGENTS.md` §3 e arrasta Three.js para dentro
  dos testes headless.

## Notas de implementação

A resolução visual do terreno (vértices) é independente da resolução lógica de navegação
(memorial §5); ambas derivam do mesmo `WorldData`, com `heightAt(x, z)` bilinear como única
função de consulta de altura.
