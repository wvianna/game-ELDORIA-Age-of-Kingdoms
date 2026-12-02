# AGENTS.md — ELDORIA: Age of Kingdoms

Referência compartilhada por todos os agentes. Documentos normativos do projeto:

- `docs/memorial.md` — prompt mestre (conceito, direção artística, sistemas, fases).
- `docs/perfil-agents.md` — definição da equipe de agentes.
- `handoff.md` — estado corrente para retomada entre sessões.
- `images/` — referências visuais de direção artística. São **apenas** referência conceitual: nunca copiar, extrair ou redistribuir como asset do jogo.

Em conflito, vale o `docs/memorial.md`; mudança de contrato exige aprovação do Game Director e atualização deste arquivo.

## 1. Visão geral

RTS 3D inspirado em Warcraft III e Age of Empires, executado inteiramente no navegador, com mundo gerado proceduralmente e identidade artística própria. Não usar assets de jogos comerciais.

Objetivo: jogo funcional (coleta, construção, produção, movimentação, combate, IA), não uma cena demonstrativa. Estado atual: fases 1–5 concluídas e fase 6 parcial; ver `docs/progresso.md`.

## 2. Stack

- Vue 3, TypeScript, Vite
- Three.js, WebGL 2 (WebGPU atrás de flag, quando estável)
- GLSL para shaders
- Pinia para estado de interface
- CSS moderno para HUD e menus
- `npm install` / `npm run dev` / `npm test` / `npm run build`

Nova dependência só com justificativa registrada; preferir implementação própria quando o custo for pequeno.

## 3. Arquitetura

Camadas, com dependência apontando para dentro (nunca circular):

```text
app/ (bootstrap, Vue)  →  ui/ (HUD, menus)
                         ↘
core/ (Game, GameLoop, GameState, EventBus) → systems/ (movement, combat, economy, population)
                                                ↓
entities/ (Entity, Unit, Building) → data/ (unidades, construções, facções)
                                                ↑
ai/ (AIController)  ────────────────────────────┘
world/ + engine/ + procedural/ + effects/ (renderização e geração; leem estado)
factions/ (definição de facção, sem regra de sistema)
```

Regras de camada:

- `world/`, `engine/`, `procedural/`, `effects/` podem importar de `core/` e `entities/`; o inverso é proibido.
- `systems/` e `ai/` não importam Three.js, DOM nem `ui/`.
- `ui/` e `engine/` não escrevem no estado da simulação; emitem comandos.
- Estrutura prevista em `docs/memorial.md` §22 pode ser adaptada, preservando a separação.

## 4. Hierarquia e agentes

| Agente | Domínio | Delega? |
| --- | --- | --- |
| `game-director` | Coordenação, especificação, arquitetura, integração | Sim, para os cinco abaixo |
| `game-designer` | Regras, facções, custos, balanceamento, documentos de design | Não |
| `graphics-procedural` | Render, terreno/biomas procedurais, shaders, materiais, iluminação, VFX | Não |
| `gameplay-engineer` | Simulação, entidades, movimento, pathfinding, combate, economia, construção | Não |
| `game-ai` | Oponente, behavior trees, IA estratégica/econômica/tática, dificuldade | Não |
| `qa-performance` | HUD/UI Vue, testes automatizados, integração, profiling no navegador | Não |

Somente o `game-director` distribui trabalho. Especialista com tarefa fora do domínio devolve ao director em vez de implementar.

## 5. Contratos de integração

Todo contrato é uma interface TypeScript explícita; nada de acessar estrutura interna de outro módulo.

1. **Simulação → Renderização**: estado somente-leitura por frame (snapshot ou consulta tipada). Renderização nunca altera o estado.
2. **Renderização/UI → Simulação**: apenas comandos enfileirados (`Command`: mover, construir, treinar, atacar, cancelar). Sem escrita direta.
3. **IA → Simulação**: os mesmos comandos públicos do jogador. A IA não recebe informação não revelada (fog of war).
4. **UI → Simulação**: comandos para agir; leitura via seletores/Pinia para exibir.
5. **Eventos de domínio** (unidade criada, construção concluída, recurso alterado) pelo `EventBus`; nenhum módulo importa estado de outro diretamente.
6. Contratos consumidos por mais de um módulo ficam em `src/core/` e são registrados neste arquivo quando mudarem.

## 6. Convenções de código

- TypeScript com `strict`; `any` só com justificativa em comentário na mesma linha.
- Arquivos de classe/sistema em PascalCase (`MovementSystem.ts`); componentes Vue em PascalCase (`CommandPanel.vue`); dados em `src/data/` no formato consumível pelos sistemas.
- Um sistema por arquivo; nenhuma lógica de simulação em arquivo de render e vice-versa.
- Parâmetros de balanceamento vêm de `src/data/`, nunca hardcoded.
- Mundo reprodutível por seed: toda aleatoriedade passa por `SeededRandom`.
- Simulação em timestep fixo; renderização interpolada.
- Sem números mágicos sem nome; sem código morto; sem abstração "para depois".
- Comentário só explica o porquê que o código não mostra.

## 7. Documentação

- Funcionalidade significativa tem documento em `docs/`.
- Decisão arquitetural relevante é registrada (contexto, decisão, consequência) e referenciada aqui.
- Índice de decisões em `docs/adr/README.md`; progresso por fase em `docs/progresso.md`.
- Estado corrente para retomada entre sessões fica em `handoff.md` (raiz) e deve ser atualizado ao encerrar trabalho relevante.
- Alteração de contrato exige aviso aos módulos consumidores no mesmo turno de trabalho.
- Regras por diretório ficam em `.github/instructions/` (`simulation`, `ai`, `render`, `ui`, `tests`) e entram sozinhas por `applyTo`; não as duplique no corpo dos agentes.
- Skills reutilizáveis ficam em `.github/skills/`, com mapa skill → agente e proveniência em `.github/skills/README.md`.
- Manter `docs/memorial.md` como fonte do conceito; não divergir dele silenciosamente.

## 8. Testes

- `npm test` deve rodar a suíte completa; `npm run build` deve passar antes de considerar tarefa concluída.
- Cobrir: seed/determinismo, geração de mapa, custos, produção, movimentação, pathfinding, colisão, combate/dano, economia e decisões de IA.
- Teste verifica comportamento (estado ou efeito), não existência de arquivo ou componente.
- Nova lógica não trivial deixa ao menos um teste; correção de bug deixa teste que falharia antes.
- Testes de integração para os fluxos: iniciar partida → coletar → construir → treinar → combater.

## 9. Validação e definição de pronto

Tarefa concluída quando:

1. Build e testes passam.
2. Critérios de aceitação verificáveis da especificação foram atendidos.
3. Nenhum mock, botão inerte ou dado falso foi introduzido.
4. Contratos afetados foram atualizados e os consumidores foram avisados.
5. Documentação e registro de progresso atualizados.
6. Se a mudança é visual ou de performance, foi verificada no navegador quando a ferramenta estiver disponível.

## 10. Git e segurança

- Não executar operação destrutiva (`reset --hard`, `checkout --`, `clean -fd`, force push).
- Não commitar sem pedido explícito.
- Verificar estado e diff antes de alterações amplas; não sobrescrever trabalho de outro agente.
- Não versionar artefatos: `dist/`, `node_modules/`, `coverage/`, capturas de tela, relatórios de teste de navegador e logs. O `.gitignore` já cobre esses caminhos; script de QA é efêmero e fica fora do repositório.
- O repositório ainda não é um repositório git; inicializar só quando solicitado.
