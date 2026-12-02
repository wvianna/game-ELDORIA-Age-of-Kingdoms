# Relatório — Agent Skills instaladas

Execução de `docs/obter-skills.md` em 2026-12-02. Mapa atualizado, proveniência e lacunas vivem em `.github/skills/README.md`; este arquivo registra a decisão e o resultado datado.

## 1. Contexto da pesquisa

- Fonte primária: checkout local do **GitHub Awesome Copilot** em `~/.vscode/agent-plugins/github.com/github/awesome-copilot`, commit `5b049e4`, licença MIT (Copyright GitHub, Inc.). ~250 skills catalogadas.
- Confirmado o formato contra a documentação oficial do VS Code (Agent Skills = padrão aberto, `SKILL.md` por pasta, `name` igual ao diretório, carregamento em três níveis).
- Busca em código do GitHub exige autenticação e o CLI do Firecrawl não está instalado; nenhuma skill de terceiro fora do awesome-copilot foi baixada.

## 2. Instaladas

Doze skills em `.github/skills/`. Três são adaptações de upstream com `PROVENANCE.md`:

| Skill | Origem |
| --- | --- |
| `create-specification` | awesome-copilot (adaptada) |
| `create-architectural-decision-record` | awesome-copilot (adaptada) |
| `unit-test-vue-pinia` | awesome-copilot (adaptada) |
| `integration-contract-review` | autoral |
| `rts-simulation-core` | autoral |
| `simulation-testing` | autoral |
| `seeded-procedural-generation` | autoral |
| `threejs-scene-performance` | autoral |
| `glsl-shader-authoring` | autoral |
| `game-hud-ui` | autoral |
| `rts-behavior-trees` | autoral |
| `rts-balance-tuning` | autoral |

Distribuição por agente: `game-director` 3, `game-designer` 2, `graphics-procedural` 4, `gameplay-engineer` 3, `game-ai` 4, `qa-performance` 4. Detalhe em `.github/skills/README.md`.

## 3. Rejeitadas e por quê

| Candidata | Motivo |
| --- | --- |
| `game-engine` | Genérica, Canvas/Phaser, ensina `requestAnimationFrame` como simulação — contradiz timestep fixo |
| `slang-shader-engineer` | Slang + `slangc` + host C++; o projeto usa GLSL em WebGL 2 |
| `chrome-devtools`, `web-design-reviewer`, `playwright-*`, `webapp-testing` | Dependem de MCP de navegador não configurado |
| `breakdown-feature-implementation`, `create-implementation-plan` | Sobrepostas a `create-specification`; presas a monorepo de outro produto |
| `multi-agent-orchestration` | Já resolvido por `AGENTS.md` §4–5 e pelo `agents:` do `game-director` |
| `fantasy-world-building` | Lore é documento de design, não procedimento |

## 4. Validação

Todas as verificações da seção 10 da tarefa passaram; tabela com o resultado em `.github/skills/README.md` §Validação. O reconhecimento pelo VS Code está confirmado: as doze skills aparecem no catálogo da sessão.

Não validado: seleção automática pela descrição em tarefa real. É o único critério que só o uso prova.

## 5. Lacunas restantes

1. Profiling de GPU com trace — exige MCP de navegador.
2. Animação de personagem (rig, blend, root motion) — hoje coberta parcialmente.
3. Replay/save versionado — só há o hash de determinismo.

## 6. Manutenção

- Skills copiadas ficam presas ao commit registrado em cada `PROVENANCE.md`. Atualizar de upstream exige reaplicar as adaptações listadas ali.
- Skill nova só entra se cobrir um procedimento **repetível** que ainda não existe; antes disso, verifique se o conteúdo pertence a `AGENTS.md`, a `.github/instructions/` ou a `docs/` de design.
- Skills autorais não têm upstream: alteração é edição direta, com o mesmo critério de teste da `AGENTS.md` §8.
