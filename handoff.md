# Handoff — ELDORIA: Age of Kingdoms

Documento de passagem de bastão entre sessões agênticas. **Leia este arquivo primeiro**;
os normativos continuam sendo `AGENTS.md`, `docs/memorial.md` e `docs/adr/`.
Este arquivo descreve o estado **real e verificado**, não o estado desejado.

Última atualização: 2026-12-02.

---

## 0. Prompt de retomada (copie e cole)

```text
Leia handoff.md na raiz, depois AGENTS.md e os ADRs 0001–0003.
O jogo está funcional de ponta a ponta (145 testes verdes, build verde, partida validada
em Chromium com WebGL 2). Continue pela lista da seção 7, respeitando os contratos da
seção 4. Não altere contrato de interface sem ADR e sem atualizar AGENTS.md.
```

---

## 1. Estado verificado (2026-12-02)

| Verificação | Resultado | Como foi obtido |
| --- | --- | --- |
| `npm test` | **15 arquivos / 145 testes verdes** | execução real via terminal |
| `npm run build` | exit 0, `dist/` gerado (685 kB JS / 194 kB gzip) | execução real |
| `npm run dev` | serve `/`, `main.ts`, `App.vue`, `GameHud.vue`, `WorldScene.ts`, `AIController.ts` com HTTP 200 | `curl` |
| Partida no navegador | Chromium headless + SwiftShader, WebGL 2, **console sem erro** | skill `browser-automation` |
| Cena renderizada | 14 draw calls / 139.924 triângulos no início | `renderer.info` |
| Fluxos no navegador | seleção por clique e caixa, `move`, coleta (madeira 400→410), minimapa, `M`, `P` | interação real com screenshot |
| Determinismo | duas execuções de 9000 ticks com a mesma seed = mesmo estado | teste `smoke.test.ts` |
| IA funcional | `train` no tick 1080, unidade no 1740, `attackMove` no 4951, primeiro dano no 6754 | teste headless, seed 1234, `normal` |

**Não verificado (não tratar como pronto):**

- FPS em GPU real — só SwiftShader (6–9 FPS). Não é medida válida de hardware.
- Apreciação visual humana do quadro: ninguém olhou a tela com olho humano.
- Memória de heap e custo ms/tick no navegador.
- Rotação/zoom com botão do meio, WASD e grupos de controle não foram exercitados no browser.

**Não existe captura de tela versionada.** A evidência de render é textual: grafo de cena,
`renderer.info`, contagem de pixels por classificação e efeito de ocultar grupos. O README
não usa imagem por decisão do projeto; não adicione screenshots sem pedido explícito.
`images/` contém apenas referências de direção artística e **nunca** vira asset do jogo.

---

## 2. Como rodar

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # Vitest, ambiente node por padrão
npm run build    # vue-tsc --noEmit && vite build
```

Parâmetros de URL: `?seed=<int>&size=small|medium|large&difficulty=easy|normal|hard`
(padrão: seed 1337, medium, normal).

---

## 3. Mapa do repositório e dono de cada área

| Caminho | Conteúdo | Agente dono |
| --- | --- | --- |
| `src/core/` | `Game` (orquestrador), `GameLoop`, `GameState`, `WorldData`, `SeededRandom`, `Command`, `EventBus`, `Types`, `Definitions` | gameplay-engineer (contratos: Game Director) |
| `src/procedural/` | `noise`, `terrain` (`generateWorld`), `connectivity` | graphics-procedural |
| `src/world/` | `TerrainMesh`, `Water`, `Vegetation`, `FogOverlay`, `UnitModels`, `palette` | graphics-procedural |
| `src/engine/` | `WorldScene`, `CameraController`, `Lighting`, `EntityLayer` | graphics-procedural |
| `src/entities/` | `createState`, `spawn`, `EntityStore` | gameplay-engineer |
| `src/systems/` | 9 sistemas + `NavigationGrid` + `Pathfinding` | gameplay-engineer |
| `src/data/` | `units`, `buildings`, `counters`, `factions`, `index` (`GAME_RULES`), `documentacao.md` | game-designer |
| `src/ai/` | `AIController`, `BehaviorTree`, `Blackboard`, `perception`, `EconomyAI`, `MilitaryAI`, `TacticalAI` | game-ai |
| `src/ui/` | `GameHud` + 5 componentes, `gameStore` (Pinia), `InputController`, `picking`, `theme.css` | qa-performance |
| `src/app/` | `main.ts` (bootstrap + Pinia), `App.vue` (composition root) | Game Director |
| `docs/` | `memorial.md`, `progresso.md`, `adr/`, `relatorio-skills.md` | Game Director |
| `.github/` | 6 agentes, 5 instruction files, 12 skills | Game Director |

---

## 4. Contratos que NÃO podem quebrar

Qualquer mudança aqui exige ADR novo + atualização de `AGENTS.md` §5 + aviso aos consumidores.

### 4.1 `src/core/Game.ts` — fronteira única de simulação

```ts
new Game({ world: WorldData, seed?, mapSize?, humanPlayers?, rules? })
game.snapshot(): Snapshot                  // somente leitura, mesmo objeto por tick
game.queueCommand(cmd: Omit<Command,'issuedAt'>): void   // carimba issuedAt
game.advance(nowMs: number): number         // 0..MAX_CATCHUP_TICKS passos fixos
game.step(): void                           // exatamente um tick (testes e IA)
game.on<K extends DomainEvent['type']>(type: K, h): () => void
game.setPaused(b), game.paused, game.setSpeed(n), game.speed
game.state, game.rules, game.bus
```

### 4.2 `src/core/Command.ts`

`CommandType` = `move | attack | attackMove | stop | gather | build | repair | train |
cancelTrain | setRally | cancelConstruction`.

`repair` **existe no tipo mas é rejeitado** por `CommandSystem` ("reparo não implementado").
`hold` existe em `UnitOrder` mas não em `CommandType`, então não há comando de manter posição.

### 4.3 `src/engine/WorldScene.ts` — fronteira de render

```ts
createWorldScene(canvas, { seed, mapSize, onStats }): WorldScene   // síncrono

interface WorldScene {
  renderer: WebGLRenderer;
  world: WorldData;            // o MESMO objeto injetado no Game
  camera: PerspectiveCamera;
  update(dtSeconds): void;
  focus(x, z, snap?): void;
  sync(snapshot: Snapshot, selected: readonly EntityId[], fogPlayer?): void;
  render(): void;
  resize(w, h): void;
  dispose(): void;
}
```

### 4.4 Contratos compartilhados em `src/core/` (ADR-0002)

`SeededRandom`, `WorldData` e `heightAt` moram em `core/` porque `systems/` não pode importar
`procedural/`. O mundo é **gerado fora** e injetado: `createWorldScene` gera, `App.vue` passa
`scene.world` para `new Game(...)`.

### 4.5 Regras de camada verificáveis por grep

- `src/systems/**`, `src/entities/**`, `src/core/**` não podem importar `three`, `vue`, `@/engine`, `@/world`, `@/ui`, `@/ai`, `@/procedural` *(exceção histórica: `entities/createState` foi corrigido; manter assim)*.
- `src/ai/**` não importa `three`, `vue`, DOM.
- Nenhum `Math.random`, `Date.now` ou `performance.now` dentro de sistemas.
- Balanceamento só em `src/data/`; sistema com número de gameplay hardcoded é defeito.

### 4.6 Ordem dos sistemas (determinismo)

`command → population → gather → construction → training → combat → movement → fog → victory`
(justificativa em `src/systems/index.ts`).

### 4.7 Ordem do frame em `src/app/App.vue`

```ts
game.advance(now)                       // simulação, timestep fixo
ai?.update(game)                        // IA decide por comandos
scene.update(delta)                     // câmera, vento, água
store.sync(game.snapshot(), now)        // HUD a 10 Hz
scene.sync(snapshot, store.selected, 0) // entidades, seleção, neblina
scene.render()
```

Inverter `sync` e `render`, ou chamar `store.sync` a 60 Hz, é regressão de desempenho.

---

## 5. Fluxo para adicionar uma mecânica

1. Parâmetro novo → `src/data/` (nunca literal no sistema).
2. Estado novo → `src/core/GameState.ts`; se cruzar camada, ADR.
3. Regra nova → um sistema em `src/systems/` na ordem determinística.
4. Entrada → `CommandType` novo + validação em `CommandSystem`.
5. Teste de comportamento em `src/simulation/` (seed fixa, headless).
6. UI/render só leem snapshot e emitem `Command`.
7. Atualizar `docs/progresso.md`; contrato mudou → ADR + `AGENTS.md`.

---

## 6. O que existe hoje (resumo funcional)

- Mundo procedural por seed com corredor garantido entre bases e recursos obrigatórios por base.
- 2 facções com tema visual e nomes próprios; **mesma tabela de atributos** (ver 7.P1).
- 8 unidades, 11 construções, 4 recursos, população, fog em 3 estados.
- Coleta com ida/volta, construção com progresso, treino com fila, combate com counters.
- IA com behavior tree + FSM tática, 3 dificuldades, percepção filtrada por fog.
- HUD completo, minimapa, seleção/clique contextual, grupos, pausa, fim de partida.
- `README.md` documenta requisitos, instalação, laço de jogo, controles, scripts, estrutura e
  limitações — **sem imagens**, por decisão do projeto. Todo atalho listado foi conferido em
  `src/ui/input/InputController.ts`; ao mudar binding, atualize o README no mesmo turno.
- Detalhe por fase: `docs/progresso.md`.

---

## 7. Backlog priorizado (com critério verificável)

### P0 — bloqueiam "jogo comercializável"

1. **Menu inicial e tela de partida** (memorial §19): escolher facção, dificuldade, tamanho,
   seed, recursos iniciais. *Aceite:* dá para iniciar uma partida sem editar a URL, e o botão
   "jogar" cria `Game` com os parâmetros escolhidos.
2. **Reiniciar partida** ao fim do jogo. *Aceite:* botão no `GameOverOverlay` recria o estado
   com nova seed e o `Game` antigo é descartado sem vazar listener/timer.
3. **Áudio** (§18): mínimo música ambiente + efeitos de ataque/construção/coleta com volumes
   separados. *Aceite:* existe mudo global e três sliders funcionando.

### P1 — lacunas de regra

1. **Facções realmente distintas** (§6): hoje `GameRules.factions` é só tema; as duas facções
   usam os mesmos números. *Aceite:* um teste mostra diferença mensurável de atributo/composição
   entre `dawn` e `horde`; exige decisão de contrato (multiplicador por facção ou tabela própria).
2. **Torres que atacam** (§11): `BuildingDefinition` não tem campo de ataque. *Aceite:* torre
   causa dano em unidade inimiga dentro do alcance, com teste headless.
3. **`repair` e `hold`** (§9/§15): `repair` é rejeitado; `hold` não existe como comando.
   *Aceite:* trabalhador recupera HP de construção danificada; unidade em `hold` não persegue.
4. **Pré-visualização fantasma de construção** (§9) com cor de válido/inválido/ocupado.
   *Aceite:* mover o mouse durante o modo construir muda a cor e o `build` só é aceito no verde.
5. **Cura do sacerdote** (§7): sem campo de cura no contrato. *Aceite:* `heal` em `CommandType`,
   aliado recupera HP, custo/cooldown em `src/data/`.

### P2 — modo de jogo e polimento

1. **Sandbox** (recursos ilimitados, controle de tempo) e **Tutorial** (§19).
2. **Ciclo dia/noite**, VFX de combate, animação de ataque/morte por osso (§4.5/§17).
3. **LOD** de vegetação e code-splitting do Three.js (chunk de 685 kB).
4. **Painel de diagnóstico** com memória e ms/tick (§20).

---

## 8. Decisões pendentes do humano

- **Visual do mundo**: o gerador passou de arquipélago para continente com corredor entre bases
  (ADR-0003). Ninguém avaliou com olho humano. Se o corredor parecer artificial, o ajuste é em
  `src/procedural/connectivity.ts`, não na IA.
- **Identidade artística vs Warcraft III**: as imagens em `images/` nunca foram lidas pelas
  ferramentas (não devolvem pixels nesta configuração). A direção atual vem do memorial §4 e da
  referência declarada pelo usuário, não de comparação com as imagens.
- **Facções**: manter espelhado (simples, balanceado) ou diferenciar de verdade (§7.P1)?
  Diferenciar muda contrato de `GameRules`.
- **Tamanho do exército no mapa small**: a IA só fecha o ciclo com incursão de 3/4/6 unidades
  porque o ouro alcançável é limitado. Aumentar exige repensar economia inicial ou mapa.

---

## 9. Dívida técnica conhecida

- Separação de unidades pode empurrar para célula bloqueada (movimento não reconsulta o grid).
- `attackMove` varre todos os inimigos por unidade — O(n·m); ok até ~500 unidades.
- `GatherSystem` só coleta de nós; `farm` construída pela IA não gera alimento.
- Chunk único de 685 kB (Three.js inteiro).
- `CameraController` e `InputController` disputam `A`/`S` (pan vs. atacar/parar); ambos reagem.
- `spawn.ts` cria 1 townhall + 4 workers fixos; sem variação por facção.
- Cobertura de UI é de componente isolado; não há teste de integração HUD + `Game`.

---

## 10. Ambiente e ferramentas

- **Não é repositório git.** Nenhum commit; não rodar operação destrutiva.
- Terminal: disponível de forma intermitente entre sessões. Quando indisponível, `get_errors`
  cobre tipos, mas **não** substitui `npm test`.
- Validação visual: skill `browser-automation` (Chromium + `--enable-unsafe-swiftshader`).
  Scripts usados nas rodadas de QA ficaram em `/tmp/qa*.mjs` e `/tmp/eldoria-step*.mjs` — são
  efêmeros e **não** entram no repositório. Recrie quando precisar.
- Artefatos proibidos no versionamento: `dist/`, `coverage/`, `test-results/`,
  `playwright-report/`, `screenshots/`, `artifacts/`, logs e `.env*`. O `.gitignore` cobre
  esses caminhos; não os comente para "commitar o necessário".
- `images/` (9 arquivos `referencia*.jpeg`) é referência conceitual de direção artística:
  não é asset, não é screenshot do jogo e não deve ser embutida no README.
- Markdownlint acusa dezenas de avisos em `docs/memorial.md` e `docs/perfil-agents.md`:
  **pré-existentes e normativos, não corrigir**.
- `npx tsc --noEmit` puro não resolve SFC `.vue`; o typecheck real é `npm run typecheck`
  (`vue-tsc`).
