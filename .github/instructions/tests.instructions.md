---
description: "Regras de teste do ELDORIA: comportamento real, determinismo por seed, integração dos fluxos de jogo. Use ao escrever ou revisar testes automatizados."
applyTo: ["tests/**", "src/tests/**", "**/*.test.ts", "**/*.spec.ts"]
---

# Teste verifica comportamento

Fonte: `AGENTS.md` §8–9, `docs/memorial.md` §23.

- Asserte estado, efeito ou comando emitido. Nunca "o arquivo existe" nem snapshot de markup.
- Simulação testada headless com seed fixa; determinismo compara duas execuções da mesma seed.
- Bug corrigido deixa teste que falharia antes da correção.
- Fluxo de integração coberto: iniciar partida → coletar → construir → treinar → combater.
- Mock só em borda externa (rede, relógio, storage). Mockar a simulação para o teste passar é defeito.
