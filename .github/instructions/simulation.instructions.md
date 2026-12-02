---
description: "Regras da simulação determinística do ELDORIA em core, entities e systems: timestep fixo, seed, headless, parâmetros em src/data/. Use ao implementar ou revisar simulação, entidades, movimento, pathfinding, combate, economia, construção ou população."
applyTo: ["src/core/**", "src/entities/**", "src/systems/**"]
---

# Simulação headless

Fonte das regras gerais: `AGENTS.md` §3 e §6. Aqui só o que é verificável no arquivo.

- Proibido importar `three`, `vue`, DOM, `src/engine/`, `src/world/`, `src/ui/` ou `src/ai/`. A simulação roda em Node sem canvas.
- Tempo vem exclusivamente do `GameLoop` em timestep fixo. Nada de `performance.now()`/`Date.now()`/`requestAnimationFrame` dentro de sistema.
- Aleatoriedade só por `SeededRandom` recebido por parâmetro. Mesma seed + mesma sequência de comandos = mesmo estado.
- Parâmetro de balanceamento vem de `src/data/`; número de gameplay embutido no sistema é defeito.
- Renderização, UI e IA alteram estado apenas por `Command`; um sistema não lê estrutura interna de outro módulo.
- Mudança de comportamento deixa teste de comportamento (movimento, pathfinding, dano, custo, economia) — `AGENTS.md` §8.
