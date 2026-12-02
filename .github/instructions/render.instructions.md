---
description: "Regras de renderização e geração procedural do ELDORIA: estado somente-leitura, seed, assets originais, orçamento de desempenho. Use ao implementar ou revisar engine, world, procedural e effects (Three.js, GLSL, terreno, vegetação, VFX)."
applyTo: ["src/engine/**", "src/world/**", "src/procedural/**", "src/effects/**"]
---

# Renderização lê, não decide

Fonte: `AGENTS.md` §3 e §5, `docs/memorial.md` §4–5 e §20.

- Estado da simulação é somente-leitura. Renderização não muta `GameState` nem emite comando por fora de `src/core/`.
- Nenhuma regra de gameplay aqui. Se precisar decidir algo do jogo, devolva ao Game Director.
- Aleatoriedade procedural só por `SeededRandom`; mesma seed = mesmo terreno, bioma, vegetação e água.
- Geometria e textura procedurais ou originais. Asset extraído de jogo comercial é proibido.
- Antes de aceitar custo: instancing, LOD, merge de geometria; medir draw calls, triângulos e ms/frame.
- Mudança visual é verificada no navegador (console, FPS, screenshot) antes de declarar pronta.
