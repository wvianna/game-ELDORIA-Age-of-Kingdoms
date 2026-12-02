# Progresso

Registro por fase (`docs/memorial.md` §24). Fase só é declarada concluída com o critério
de aceitação verificado. Verificação de 2026-12-02: `npm test` 15 arquivos / 145 testes
verdes, `npm run build` verde, partida validada em Chromium headless com WebGL 2.

## Fase 1 — Fundação gráfica (concluída)

Mundo 3D procedural, explorável, sem erro de console.

- `src/core/`: `Configuration`, `SeededRandom` (mulberry32), `WorldData`.
- `src/procedural/`: noise determinístico, `generateWorld(seed, size)`, `connectivity` (corredor entre bases).
- `src/world/`: terreno com mistura altura/inclinação/bioma, água animada, vegetação e rochas instanciadas, nevoa de guerra.
- `src/engine/`: renderer WebGL2, iluminação com sombra e névoa, câmera RTS com `focus`, camada de entidades instalada, `createWorldScene`.
- Resultado medido: 14 draw calls / 139.924 triângulos no início da partida.

## Fase 2 — Entidades e movimentação (concluída)

- `GameLoop` de timestep fixo (1/30 s) + `Game` como orquestrador único.
- Armazenamento de entidades por `Map` com id estável; `Command` como única porta de entrada.
- A* octile com heap e desempate por índice; `NavigationGrid` com bloqueio por footprint.
- Movimento com separação e desempate por id (evita travamento de duas unidades indo ao mesmo ponto).
- Seleção individual, em caixa, grupos de controle e centralização de câmera.
- Resultado verificado: 4 trabalhadores recebem `move` e se deslocam; seleção por caixa retorna os 4.

## Fase 3 — Economia (concluída)

- Quatro recursos, taxas em `src/data/`, `GatherSystem` com ida/volta e capacidade de carga.
- Construção com validação de footprint, consumo, progresso por trabalhador e refund de cancelamento.
- Treinamento com fila, população e ponto de reunião.
- Resultado verificado no navegador: madeira 400 → 410 após ordem de coleta, com nó reduzindo de 201 para 177.

## Fase 4 — Combate (concluída, sem cerco de muralha)

- Dano = `max(1, ataque × counter[tipo][armadura] − armadura)`, cooldown por unidade.
- `attack`, `attackMove` com aquisição automática, morte e remoção.
- Resultado verificado em headless: primeiro dano na base humana no tick 6754 (seed 1234, `normal`).

## Fase 5 — Inteligência artificial (concluída)

- Behavior tree + máquina de estados tática, percepção filtrada por fog (`visible === 2`).
- Economia, reserva de ouro, batedor de recurso, reatribuição de coletores, composição por dificuldade.
- Três dificuldades: cadência 60/30/15 ticks, cap de exército 8/18/30, incursão mínima 3/4/6.
- Resultado verificado: primeiro `train` no tick 1080, primeira unidade no 1740, primeiro `attackMove` no 4951.

## Fase 6 — Experiência completa (parcial)

Feito:

- Fog of war em três estados com textura atualizada só quando muda; minimapa com terreno, névoa, unidades, construções, recursos e retângulo da câmera.
- HUD: recursos, população, tempo, painel de seleção, painel de comandos contextual, pausa (`P`), velocidade.
- Skirmish por URL (`?seed=&size=&difficulty=`), fim de partida com `GameOverOverlay`.
- Atalhos: `A` atacar, `S` parar, `M` minimapa, `P` pausa, `Ctrl+1..9` e `1..9` grupos, `Espaço` centraliza.

Não feito (registrado, não fabricado):

- Áudio (memorial §18): nenhum som implementado.
- Modo Sandbox e Tutorial (§19).
- Menu inicial e tela de configuração de partida — a partida é configurada pela URL.
- Pré-visualização fantasma de construção com cor de validade (§9).
- `repair` e `hold` existem em `UnitOrder` mas não em `Command`; a torre não ataca (§11) porque `BuildingDefinition` não tem campo de ataque.

## Fase 7 — Refinamento visual (não iniciada)

Ciclo dia/noite, VFX de combate, LOD, animação de ataque/morte por osso, painel de memória.

## Dívida técnica registrada

- Separação de unidades pode empurrar para célula bloqueada (movimento não reconsulta o grid).
- `attackMove` varre todos os inimigos por unidade — O(n·m), ok até ~500 unidades.
- Chunk único de 685 kB por causa do Three.js; candidato a code-splitting.
- FPS medido só em SwiftShader (6–9), sem hardware real.
