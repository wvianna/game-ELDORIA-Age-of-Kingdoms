# Agent Skills do ELDORIA

Skills são conhecimento e procedimento reutilizável; os agentes (`.github/agents/`) definem papel e escopo. Uma skill não substitui as regras de `AGENTS.md` nem as instruções por diretório em `.github/instructions/`.

## Mapa skill → agente

| Skill | Agentes | Usar quando |
| --- | --- | --- |
| `create-specification` | `game-director`, `game-designer` | Iniciar funcionalidade não trivial; escrever ou revisar spec com requisito numerado, contrato e critério Given-When-Then |
| `create-architectural-decision-record` | `game-director` | Registrar decisão que muda camada, contrato, dependência, dado persistido ou adoção de WebGPU |
| `integration-contract-review` | `game-director`, `qa-performance` | Revisar entrega/PR: direção de dependência, contrato, ciclo, consumidores e determinismo |
| `rts-simulation-core` | `gameplay-engineer`, `game-ai` | Loop determinístico, entidades, comandos, grid espacial, movimento/pathfinding, snapshot |
| `simulation-testing` | `gameplay-engineer`, `game-ai`, `qa-performance` | Provar determinismo por hash, invariantes, soak e orçamento de tick; cobrir coletar → construir → treinar → combater |
| `seeded-procedural-generation` | `graphics-procedural`, `gameplay-engineer` | Terreno, biomas, vegetação e textura por seed; costura de chunk e mundo que muda entre execuções |
| `threejs-scene-performance` | `graphics-procedural`, `qa-performance` | Montar/otimizar cena, instancing, LOD, sombras, draw calls, memória de GPU, queda de FPS |
| `glsl-shader-authoring` | `graphics-procedural` | Terreno, água, vegetação animada, seleção, fog of war ou efeito; shader que compila e renderiza errado |
| `game-hud-ui` | `qa-performance`, `graphics-procedural` (HUD sobre o mundo) | HUD, minimapa, painel de comandos, seleção em caixa, legibilidade |
| `unit-test-vue-pinia` | `qa-performance` | Testar componentes, composables e stores Pinia da UI |
| `rts-behavior-trees` | `game-ai` | Behavior tree, blackboard, percepção com fog of war, dificuldade |
| `rts-balance-tuning` | `game-designer`, `game-ai` ao avaliar dificuldade | Custos e atributos, matriz de counters, curva econômica, invariantes de balanceamento |

Regra de uso: `unit-test-vue-pinia` cobre **apenas** `src/ui/**`. Simulação, IA e geração usam `simulation-testing` — sem montar componente e sem Pinia (`AGENTS.md` §8, `.github/instructions/tests.instructions.md`).

## Proveniência e licença

| Skill | Origem | Licença | Adaptada |
| --- | --- | --- | --- |
| `create-specification` | [github/awesome-copilot](https://github.com/github/awesome-copilot) — `skills/create-specification` @ `5b049e4` | MIT (GitHub, Inc.) | Sim — `docs/specs/`, stack de teste do projeto, seção ELDORIA |
| `create-architectural-decision-record` | [github/awesome-copilot](https://github.com/github/awesome-copilot) — `skills/create-architectural-decision-record` @ `5b049e4` | MIT (GitHub, Inc.) | Sim — `docs/adr/`, gatilhos do projeto |
| `unit-test-vue-pinia` | [github/awesome-copilot](https://github.com/github/awesome-copilot) — `skills/unit-test-vue-pinia` @ `5b049e4` | MIT (GitHub, Inc.) | Sim — seção de escopo na UI |
| `rts-simulation-core` | Autoral, para o ELDORIA | — | — |
| `integration-contract-review` | Autoral, para o ELDORIA | — | — |
| `simulation-testing` | Autoral, para o ELDORIA | — | — |
| `seeded-procedural-generation` | Autoral, para o ELDORIA | — | — |
| `threejs-scene-performance` | Autoral, para o ELDORIA | — | — |
| `glsl-shader-authoring` | Autoral, para o ELDORIA | — | — |
| `game-hud-ui` | Autoral, para o ELDORIA | — | — |
| `rts-behavior-trees` | Autoral, para o ELDORIA | — | — |
| `rts-balance-tuning` | Autoral, para o ELDORIA | — | — |

Skills copiadas de upstream têm `PROVENANCE.md` na própria pasta com o commit exato e a lista de adaptações. Ao atualizar de upstream, reaplique as adaptações e atualize o commit registrado.

## Avaliadas e rejeitadas

| Candidata | Motivo |
| --- | --- |
| `game-engine` (awesome-copilot) | Genérica e centrada em Canvas/Phaser; ensina loop com `requestAnimationFrame` como simulação, o que contradiz timestep fixo. O memorial (§4–5, §8) cobre melhor o que o projeto precisa |
| `slang-shader-engineer` (awesome-copilot) | Slang + `slangc` + C++ host. O projeto usa GLSL em WebGL 2; a skill induziria a ferramenta errada |
| `chrome-devtools` (awesome-copilot) | Depende do servidor MCP `chrome-devtools`, que não está configurado no workspace. Instalar sem o MCP promete ferramenta inexistente |
| `web-design-reviewer`, `playwright-explore-website`, `playwright-generate-test`, `webapp-testing` | Exigem automação de navegador (MCP Playwright/DevTools) ausente; virarão candidatas quando o MCP for adicionado |
| `breakdown-feature-implementation`, `create-implementation-plan` | Sobrepostas a `create-specification` e presas a estrutura de monorepo de outro produto |
| `multi-agent-orchestration` (não existe como skill mantida) | O que existiria já está em `AGENTS.md` §4–5 e no frontmatter `agents:` do `game-director`; a skill duplicaria contrato |
| `fantasy-world-building` | Lore e naming pertencem a `docs/` do `game-designer`; não é procedimento repetível o bastante para skill |
| `unit-test-*` para .NET/Java/Python | Stack diferente |

## Lacunas conhecidas

- **Profiling real de GPU com trace** (timer query, Spector/RenderDoc) exige MCP de navegador; `threejs-scene-performance` cobre `renderer.info` e orçamento, não trace.
- **Animação de personagem** (rig, blend de clipes, root motion) não tem skill própria; hoje cabe em `threejs-scene-performance` §5 e no memorial §17.
- **Replay/save determinístico** só tem o hash de `simulation-testing`; se o jogo exigir replay versionado, crie a skill e o ADR correspondente.

## Validação (2026-12-02)

| Verificação | Resultado |
| --- | --- |
| Frontmatter YAML válido nas 12 skills | OK (`yaml.safe_load` sem erro) |
| `name` do frontmatter == nome da pasta | OK nas 12 |
| `description` presente e com gatilho de uso | OK (295–386 caracteres) |
| Tabs em `SKILL.md` | Nenhum |
| Referência cruzada com este README | 12/12 citadas |
| Menções a Unity/Unreal/C#/Blueprint | Nenhuma |
| Dependência de MCP ou ferramenta inexistente | Nenhuma |
| Lint de Markdown (`get_errors`) | Sem erros |
| Reconhecimento pelo VS Code / Copilot | **Confirmado** — as 12 skills aparecem no catálogo da sessão com descrição carregada |

A seleção automática pela descrição só se prova em uso real: a próxima tarefa de implementação deve mostrar a skill certa sendo puxada sem ser nomeada. Se não for, ajuste as palavras-gatilho da `description`, não o corpo.
