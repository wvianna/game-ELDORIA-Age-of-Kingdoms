---
description: "Regras da IA adversária do ELDORIA: comandos públicos, fog of war, dificuldade parametrizada. Use ao implementar ou revisar behavior trees, IA estratégica, econômica ou tática."
applyTo: "src/ai/**"
---

# IA sem privilégios

Fonte: `AGENTS.md` §5 item 3 e `docs/memorial.md` §12–13.

- A IA emite os mesmos `Command` do jogador. Não escreve estado nem chama sistema diretamente.
- Só consulta o que a fog of war revela — a mesma visão do jogador. Ler mapa não explorado é defeito, não otimização.
- Não reimplemente movimento, combate, economia ou construção; use a API pública de `src/systems/`.
- Dificuldade é parâmetro de comportamento em `src/data/`; bônus oculto de recurso ou visão não é dificuldade.
- Teste headless com seed fixa: a partida simulada não trava, não entra em loop nem emite comando inválido.
