# ELDORIA — Age of Kingdoms

RTS 3D de fantasia medieval que roda inteiramente no navegador. Mundo gerado
proceduralmente por seed, economia de quatro recursos, construção, treino de exército,
combate em tempo real, nevoa de guerra e um oponente controlado pelo computador com três
níveis de dificuldade.

Stack: Vue 3, TypeScript (strict), Vite, Three.js com WebGL 2, GLSL próprio e Pinia.
Nenhum asset de jogo comercial: geometria, materiais e terreno são gerados em código.

Conceito completo em `docs/memorial.md`; arquitetura e contratos em `AGENTS.md` e `docs/adr/`.

## Requisitos

- Node.js 20 ou superior
- Navegador com WebGL 2 habilitado (Chrome, Edge, Firefox ou Safari atual)
- Nenhuma conexão com a internet é necessária depois do `npm install`

## Instalação e execução

```bash
# 1. instalar dependências
npm install

# 2. subir o servidor de desenvolvimento
npm run dev
```

Abra o endereço exibido no terminal (por padrão <http://localhost:5173/>). O mundo é gerado
no primeiro carregamento e a partida começa imediatamente: você controla o Reino da Aliança
contra a Horda das Sombras.

Para gerar o build de produção e servi-lo localmente:

```bash
npm run build     # typecheck completo + bundle em dist/
npm run preview   # serve dist/ em http://localhost:4173/
```

## Como jogar

Objetivo: destruir todas as unidades e construções do adversário antes que ele faça o mesmo
com você.

1. **Colete.** Selecione os quatro trabalhadores (arraste uma caixa sobre eles) e clique com
   o botão direito em árvores para madeira, em veios para ouro e pedra, e em arbustos para
   alimento. O trabalhador leva a carga ao ponto de entrega mais próximo que aceite aquele
   recurso (Centro do Reino para tudo, serraria para madeira, mina para ouro e pedra).
2. **Construa.** Com trabalhadores selecionados, use o painel de comandos para erguer casas
   (aumentam o limite de população), quartel, arqueria, estábulo, templo e forja. Serraria e
   mina são pontos de entrega mais próximos do recurso, o que encurta a viagem dos
   trabalhadores. A fazenda ainda não produz alimento — a comida vem da coleta.
3. **Treine.** O Centro do Reino treina trabalhadores; quartel (espadachim e lanceiro),
   arqueria (arqueiro), estábulo (cavaleiro), templo (mago e sacerdote) e forja (catapulta)
   treinam as unidades de combate. A fila aparece no painel de seleção, e mais de um
   trabalhador na obra acelera a construção.
4. **Explore.** A nevoa cobre o que ainda não foi visto. Mande unidades para revelar o mapa e
   encontrar a base inimiga.
5. **Ataque.** Junte um exército, selecione o grupo e use `A` + clique para mover atacando, ou
   clique com o botão direito diretamente sobre um inimigo.

A partida é contínua: o oponente coleta, expande, defende e contra-ataca. Ao final, um
resumo informa o vencedor.

## Parâmetros de URL

| Parâmetro | Valores | Padrão |
| --- | --- | --- |
| `seed` | inteiro; a mesma seed gera exatamente o mesmo mundo | `1337` |
| `size` | `small` (128²), `medium` (256²), `large` (512²) | `medium` |
| `difficulty` | `easy`, `normal`, `hard` | `normal` |

Exemplo: <http://localhost:5173/?seed=42&size=large&difficulty=hard>

## Controles

| Ação | Controle |
| --- | --- |
| Selecionar unidade | Clique esquerdo |
| Selecionar grupo | Arrastar com botão esquerdo |
| Somar ou remover da seleção | Shift + clique |
| Mover | Clique direito no chão |
| Mover atacando | Shift + clique direito no chão |
| Atacar alvo específico | Tecla `A` (ativa o modo atacar), depois clique no alvo |
| Parar | `S` |
| Coletar | Clique direito em recurso |
| Construir | Selecionar trabalhador → painel de comandos |
| Treinar unidade | Selecionar construção concluída → botão da unidade |
| Mover câmera | WASD ou setas |
| Zoom | Scroll do mouse |
| Rotacionar câmera | Botão do meio arrastando |
| Centralizar na seleção | `Espaço` |
| Definir grupo de controle | `Ctrl` + `1` a `9` |
| Recuperar grupo de controle | `1` a `9` |
| Pausar ou retomar | `P` ou `Esc` |
| Alternar minimapa | `M` |
| Mover câmera pelo minimapa | Clique no minimapa |
| Cancelar obra ou treino | `Delete` (cancela obra, depois treino na fila; senão para as unidades) |

## Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | servidor de desenvolvimento com hot reload |
| `npm run build` | `vue-tsc --noEmit` + bundle de produção em `dist/` |
| `npm run preview` | serve o conteúdo de `dist/` |
| `npm test` | suíte completa do Vitest (simulação headless, sem navegador) |
| `npm run test:watch` | testes em modo observador |
| `npm run typecheck` | apenas checagem de tipos com `vue-tsc` |

## Estrutura

```text
src/
  core/         Game (orquestrador), GameLoop de timestep fixo, estado, comandos, PRNG
  procedural/   ruído determinístico e geração do mundo por seed
  world/        terreno, água, vegetação, nevoa de guerra, modelos de unidade
  engine/       cena Three.js, câmera RTS, iluminação, camada de entidades
  entities/     criação do estado inicial e das entidades
  systems/      navegação, movimento, coleta, construção, treino, combate, população, vitória
  data/         parâmetros de balanceamento (unidades, construções, counters)
  ai/           behavior tree, percepção por nevoa e IA tática
  ui/           HUD em Vue 3, minimapa, painéis, entrada do mouse e teclado
  app/          composition root (main.ts e App.vue)
```

A simulação não importa Three.js, Vue ou DOM: ela roda em Node e é testada sem navegador.
O render lê um estado somente-leitura; qualquer intenção do jogador entra como comando.

## Solução de problemas

- **Tela escura com mensagem de erro**: o navegador não expôs WebGL 2. Verifique aceleração
  de hardware nas configurações do navegador.
- **Primeiro carregamento demorado**: o mapa `large` gera mais dados. Use `?size=small` para
  testar mais rápido.
- **`npm run build` falha com erro de tipo em `.vue`**: use `npm run typecheck`; o `tsc` puro
  não resolve componentes Vue.
- **Porta 5173 ocupada**: `npm run dev -- --port 5174`.

## Estado atual e limitações

Jogável de ponta a ponta: geração procedural, coleta, construção, treino, combate, nevoa de
guerra, minimapa, HUD e oponente com três dificuldades. Verificado com testes automatizados,
build de produção e partida real em Chromium com WebGL 2.

Ainda não implementado: áudio, modos Sandbox e Tutorial, menu inicial (a partida é
configurada pela URL), torres que atacam, fazendas que produzem alimento, pré-visualização
fantasma de construção, reparo de construção e diferenciação numérica entre facções.
Progresso detalhado em `docs/progresso.md`.

## Continuidade

Para retomar o desenvolvimento em outra sessão: `handoff.md` (estado verificado, contratos,
backlog priorizado e decisões pendentes). Decisões arquiteturais: `docs/adr/README.md`.
