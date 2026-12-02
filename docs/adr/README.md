# ADRs — índice

Decisões arquiteturais do ELDORIA. Cada ADR é imutável depois de aceito: para mudar uma
decisão, crie um ADR novo que a substitua e marque o antigo como `substituído por`.

| ADR | Título | Status | Afeta |
| --- | --- | --- | --- |
| [0001](adr-0001-timestep-fixo-e-fronteira-de-snapshot.md) | Timestep fixo e fronteira de snapshot | aceito | `core`, `systems`, `engine`, `ui`, `ai` |
| [0002](adr-0002-contratos-compartilhados-em-core.md) | `SeededRandom` e `WorldData` em `src/core/` | aceito | `core`, `procedural`, `world`, `systems` |
| [0003](adr-0003-mundo-conectado.md) | Mundo conectado por construção | aceito | `procedural`, jogabilidade |

## Quando criar um ADR

Criar quando a mudança:

1. altera a direção de dependência entre camadas;
2. muda um contrato consumido por mais de um módulo (`Command`, `Snapshot`, `WorldData`,
   `GameRules`, `WorldScene`);
3. muda formato de dado persistido (save, replay, seed de mundo);
4. adota WebGPU ou troca a técnica de render/física;
5. muda o modelo de execução (timestep, threads, workers).

Não criar ADR para: parâmetro de balanceamento, refatoração interna de um arquivo, correção
de bug sem mudança de contrato.

## Formato

Contexto → Decisão → Consequências (positivas e negativas) → Alternativas rejeitadas com
motivo → Notas de implementação. Use a skill `.github/skills/create-architectural-decision-record`.
