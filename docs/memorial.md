# PROMPT MESTRE — KINGDOMS OF ELDORIA
## Desenvolvimento de um jogo RTS 3D procedural inteiramente baseado em tecnologias Web

---

# 1. PAPEL E OBJETIVO

Atue como uma equipe multidisciplinar de desenvolvimento de jogos AAA, composta por:

- Game Director;
- Game Designer especializado em RTS;
- Arquiteto de Software;
- Desenvolvedor especialista em Three.js e WebGL/WebGPU;
- Especialista em shaders GLSL;
- Especialista em geração procedural de ambientes;
- Especialista em inteligência artificial para jogos;
- Desenvolvedor de sistemas de combate e pathfinding;
- Artista técnico 3D;
- Especialista em UX/UI para jogos;
- Engenheiro de otimização de desempenho.

Sua missão é projetar e implementar um jogo de estratégia em tempo real (RTS), inspirado na experiência de jogos clássicos como Warcraft III, Age of Empires e outros títulos do gênero.

O jogo deverá se chamar:

**KINGDOMS OF ELDORIA — The Rise of Ancient Kingdoms**

O projeto deverá ser desenvolvido integralmente para execução em navegadores modernos, sem depender de um executável nativo.

A geração de ambientes, mapas, estruturas, vegetação, recursos naturais, unidades, personagens, efeitos especiais e elementos visuais deverá utilizar técnicas procedurais sempre que possível.

Não desenvolver apenas uma demonstração estática ou uma cena 3D navegável. O resultado deverá ser um jogo efetivamente funcional, com mecânicas de estratégia, gerenciamento de recursos, construção, movimentação de tropas, combate e inteligência artificial.

O projeto deverá apresentar qualidade visual elevada, com identidade artística própria.

Não utilizar assets, personagens ou modelos proprietários extraídos de Warcraft ou de outros jogos comerciais.

---

# 2. TECNOLOGIAS E ARQUITETURA

Utilizar preferencialmente a seguinte stack:

## Frontend e renderização

- Vue 3;
- TypeScript;
- Vite;
- Three.js;
- WebGL 2 como base de compatibilidade;
- WebGPU como possibilidade futura;
- GLSL para shaders personalizados;
- Pinia para gerenciamento de estado da interface;
- CSS moderno para menus e HUD.

## Física e movimentação

Avaliar bibliotecas adequadas para:

- Detecção de colisões;
- Raycasting;
- Seleção de unidades;
- Navegação no terreno;
- Pathfinding A*;
- Separação de unidades;
- Detecção de obstáculos.

A implementação deverá evitar dependências desnecessárias.

## Arquitetura

Separar claramente:

1. Game Engine;
2. Game Simulation;
3. Rendering Engine;
4. Procedural Generation;
5. Artificial Intelligence;
6. Combat System;
7. Economy System;
8. Construction System;
9. Unit Management;
10. User Interface;
11. Audio System;
12. Input Management.

A simulação do jogo deverá ser independente da taxa de renderização.

Utilizar timestep fixo para a simulação e renderização independente, com interpolação quando necessário.

Utilizar Web Workers para tarefas computacionalmente intensivas quando justificável.

---

# 3. CONCEITO DO JOGO

O jogador assume o comando de um reino em um mundo medieval fantástico.

O mundo de Eldoria é composto por florestas antigas, montanhas, rios, lagos, planícies, desertos, ruínas, minas e regiões dominadas por criaturas hostis.

O jogador deverá:

- Explorar o território;
- Encontrar recursos;
- Construir uma cidade;
- Desenvolver sua economia;
- Treinar trabalhadores;
- Recrutar soldados;
- Construir estruturas militares;
- Desenvolver tecnologias;
- Explorar territórios desconhecidos;
- Enfrentar criaturas;
- Combater exércitos inimigos;
- Defender sua base;
- Destruir a base adversária.

A experiência deverá combinar estratégia, gerenciamento, exploração e combate em tempo real.

Criar uma campanha demonstrativa com pelo menos uma missão jogável.

---

# 4. DIREÇÃO ARTÍSTICA E QUALIDADE VISUAL

Este é um dos requisitos mais importantes.

O jogo deverá apresentar um visual 3D de fantasia medieval, estilizado, detalhado e visualmente atraente.

A referência estética deve combinar:

- Ambientes exuberantes;
- Arquitetura medieval fantástica;
- Personagens com silhuetas bem definidas;
- Vegetação volumétrica;
- Construções com personalidade;
- Iluminação atmosférica;
- Sombras dinâmicas;
- Partículas;
- Efeitos mágicos;
- Animações fluidas.

Evitar aparência de protótipo técnico, geometria excessivamente simples ou elementos visuais genéricos.

## 4.1 Terreno

Criar terrenos tridimensionais com:

- Elevações;
- Colinas;
- Montanhas;
- Vales;
- Rios;
- Lagos;
- Praias;
- Penhascos;
- Cavernas;
- Planícies;
- Áreas florestais.

Utilizar geração procedural com noise functions, como:

- Perlin Noise;
- Simplex Noise;
- Fractal Brownian Motion;
- Domain Warping.

O terreno deverá possuir variações naturais e transições suaves.

Aplicar materiais diferentes conforme altitude, inclinação e características geográficas.

Exemplos:

- Grama nas planícies;
- Terra em regiões de transição;
- Rocha nas montanhas;
- Areia nas praias;
- Neve em regiões elevadas;
- Musgo nas florestas úmidas.

Utilizar shaders para mistura de texturas baseada em altura e inclinação.

## 4.2 Vegetação

Implementar geração procedural de:

- Árvores de diferentes espécies;
- Arbustos;
- Grama;
- Flores;
- Pedras;
- Troncos;
- Plantas;
- Cogumelos;
- Vegetação aquática.

As árvores deverão possuir:

- Troncos com geometria irregular;
- Galhos;
- Copas volumétricas;
- Variação de tamanho;
- Variação de cores;
- Animação sutil provocada pelo vento.

Utilizar instancing para otimizar a renderização de vegetação.

A distribuição deverá considerar o tipo de terreno e as condições ambientais.

## 4.3 Arquitetura

Desenvolver estruturas medievais tridimensionais originais.

Exemplos:

- Castelo principal;
- Centro da cidade;
- Casas;
- Quartéis;
- Ferreiros;
- Torres de defesa;
- Muralhas;
- Portões;
- Fazendas;
- Serrarias;
- Minas;
- Torres mágicas;
- Templos.

Cada construção deverá possuir:

- Geometria própria;
- Materiais;
- Texturas;
- Elementos decorativos;
- Iluminação;
- Animações ambientais;
- Estados visuais de construção e destruição.

As construções deverão apresentar diferenças visuais entre níveis de evolução.

## 4.4 Iluminação

Implementar:

- Luz direcional simulando o sol;
- Sombras;
- Ambient Occlusion;
- Hemisphere Lighting;
- Fog;
- Iluminação noturna;
- Ciclo dia/noite;
- Variação atmosférica.

Criar um sistema de iluminação com aparência cinematográfica.

## 4.5 Efeitos especiais

Implementar efeitos visuais para:

- Explosões;
- Magias;
- Projéteis;
- Fumaça;
- Fogo;
- Impactos;
- Poeira;
- Destruição;
- Cura;
- Construção;
- Colheita de recursos.

Utilizar sistemas de partículas e shaders.

Os efeitos deverão ser visíveis, expressivos e proporcionais à escala do jogo.

---

# 5. GERAÇÃO PROCEDURAL DO MUNDO

O mundo deverá ser criado automaticamente no início de cada partida.

Implementar um sistema de geração procedural baseado em seed.

O jogador deverá poder informar uma seed para reproduzir exatamente o mesmo mundo.

A geração deverá contemplar:

1. Criação do mapa de elevação;
2. Definição de biomas;
3. Criação de rios e lagos;
4. Distribuição de vegetação;
5. Distribuição de pedras;
6. Distribuição de recursos;
7. Posicionamento de ruínas;
8. Criação de regiões exploráveis;
9. Posicionamento das bases;
10. Distribuição de criaturas neutras.

## Biomas

Implementar pelo menos:

- Floresta temperada;
- Floresta encantada;
- Planície;
- Deserto;
- Montanhas;
- Pântano.

Cada bioma deverá possuir características visuais próprias.

## Dimensões

Disponibilizar três tamanhos:

- Pequeno: 128 x 128 células;
- Médio: 256 x 256 células;
- Grande: 512 x 512 células.

A resolução visual do terreno poderá ser independente da resolução lógica da navegação.

A geração deverá assegurar que as bases iniciais possuam espaço suficiente para construção e expansão.

---

# 6. FACÇÕES

Implementar inicialmente duas facções jogáveis.

## 6.1 Reino da Aliança — Kingdom of Dawn

Características:

- Arquitetura medieval;
- Soldados disciplinados;
- Cavalaria;
- Arqueiros;
- Magos;
- Defesas robustas.

Unidades:

- Trabalhador;
- Espadachim;
- Arqueiro;
- Lanceiro;
- Cavaleiro;
- Mago;
- Sacerdote;
- Catapulta.

Construções:

- Centro do Reino;
- Casa;
- Quartel;
- Arqueria;
- Estábulo;
- Ferreiro;
- Torre de defesa;
- Templo;
- Castelo.

## 6.2 Horda das Sombras — Shadow Horde

Características:

- Arquitetura tribal;
- Criaturas robustas;
- Unidades de combate corpo a corpo;
- Bestas;
- Magia sombria;
- Ataques agressivos.

Unidades:

- Trabalhador Orc;
- Guerreiro Orc;
- Arqueiro Sombrio;
- Berserker;
- Ogro;
- Xamã;
- Lobo de Guerra;
- Catapulta de Cerco.

Construções:

- Grande Salão;
- Cabana;
- Quartel Tribal;
- Covil de Bestas;
- Forja;
- Torre de Vigia;
- Altar Sombrio;
- Fortaleza.

As duas facções deverão possuir modelos, cores, arquitetura, efeitos e animações diferentes.

---

# 7. UNIDADES E PERSONAGENS

Cada unidade deverá ser representada por um objeto tridimensional animado.

Implementar:

- Modelos procedurais ou modelos originais;
- Esqueleto ou sistema equivalente de animação;
- Animação de caminhada;
- Animação de corrida;
- Animação de ataque;
- Animação de defesa;
- Animação de morte;
- Animação de espera;
- Animação de coleta;
- Animação de construção.

As unidades deverão possuir atributos:

- Vida;
- Ataque;
- Defesa;
- Velocidade;
- Alcance;
- Alcance de visão;
- Custo;
- Tempo de treinamento;
- Tipo de ataque;
- Tipo de armadura.

Criar barras de vida que apareçam quando uma unidade for selecionada ou sofrer dano.

Implementar seleção individual e múltipla.

O jogador deverá poder selecionar grupos de unidades arrastando o mouse sobre a tela.

Implementar grupos de controle utilizando teclas numéricas.

---

# 8. SISTEMA DE MOVIMENTAÇÃO E PATHFINDING

Implementar movimentação em tempo real.

As unidades deverão:

- Receber comandos de movimentação;
- Desviar de obstáculos;
- Evitar colisões;
- Encontrar caminhos;
- Respeitar áreas intransponíveis;
- Atravessar pontes;
- Não atravessar montanhas;
- Não atravessar construções.

Implementar algoritmo A* ou solução equivalente.

Criar um sistema de navegação com:

- Grid de navegação;
- Custos de deslocamento;
- Obstáculos dinâmicos;
- Atualização de rotas;
- Formação de grupos.

Implementar Steering Behaviors para melhorar a movimentação:

- Separation;
- Cohesion;
- Alignment;
- Obstacle Avoidance.

As unidades deverão movimentar-se naturalmente, evitando a aparência de peças deslizando sobre um tabuleiro.

---

# 9. SISTEMA DE CONSTRUÇÃO

O jogador deverá poder construir estruturas.

Funcionamento:

1. Selecionar um trabalhador;
2. Abrir o menu de construção;
3. Escolher uma estrutura;
4. Posicionar a estrutura no terreno;
5. Verificar se a área é válida;
6. Confirmar a construção;
7. Consumir recursos;
8. Iniciar construção;
9. Atualizar visualmente o progresso;
10. Finalizar a construção.

Implementar visualização fantasma da construção antes da confirmação.

Utilizar cores diferentes para indicar:

- Posição válida;
- Posição inválida;
- Área ocupada;
- Área fora dos limites.

As construções deverão evoluir visualmente durante o processo de construção.

---

# 10. SISTEMA ECONÔMICO

Implementar quatro recursos principais:

- Ouro;
- Madeira;
- Pedra;
- Alimento.

Os recursos deverão possuir fontes de obtenção:

| Recurso | Fonte |
|---|---|
| Ouro | Minas |
| Madeira | Árvores |
| Pedra | Pedreiras |
| Alimento | Fazendas e caça |

Os trabalhadores deverão executar tarefas:

- Coletar madeira;
- Minerar ouro;
- Extrair pedra;
- Plantar;
- Colher;
- Construir;
- Reparar estruturas.

Implementar:

- Capacidade de armazenamento;
- Limite populacional;
- Consumo de recursos;
- Custos de construção;
- Custos de treinamento;
- Melhorias econômicas.

A interface deverá apresentar os recursos em tempo real.

---

# 11. SISTEMA DE COMBATE

Implementar combate em tempo real.

Cada unidade deverá ter comportamento de combate compatível com sua classe.

Tipos de combate:

- Corpo a corpo;
- Ataque à distância;
- Magia;
- Cerco.

Implementar:

- Detecção de inimigos;
- Alcance de ataque;
- Tempo entre ataques;
- Cálculo de dano;
- Armadura;
- Resistência;
- Efeitos de impacto;
- Animações de combate;
- Morte;
- Experiência.

Criar relações de vantagem entre unidades.

Exemplo:

- Lanceiros possuem vantagem contra cavalaria;
- Arqueiros possuem vantagem contra unidades lentas;
- Cavalaria possui vantagem contra arqueiros;
- Catapultas possuem vantagem contra construções.

Implementar sistema de combate com feedback visual e sonoro.

---

# 12. INTELIGÊNCIA ARTIFICIAL

O jogo deverá possuir um adversário controlado pelo computador.

A IA deverá ser capaz de:

- Coletar recursos;
- Construir sua base;
- Produzir trabalhadores;
- Construir estruturas militares;
- Treinar soldados;
- Explorar o mapa;
- Defender sua base;
- Atacar o jogador;
- Recuar quando necessário;
- Expandir sua economia.

Implementar máquina de estados ou Behavior Trees.

Estados possíveis:

- Economic Development;
- Base Expansion;
- Defense;
- Military Production;
- Exploration;
- Attack;
- Retreat;
- Recovery.

Disponibilizar três níveis de dificuldade:

**Fácil:** economia lenta e ataques pouco frequentes.

**Normal:** desenvolvimento equilibrado e ataques estratégicos.

**Difícil:** expansão eficiente, exércitos maiores e decisões táticas melhores.

A IA não deverá possuir conhecimento automático de regiões ainda não exploradas pelo jogador.

---

# 13. FOG OF WAR E EXPLORAÇÃO

Implementar sistema de neblina de guerra.

O mapa deverá possuir três estados:

1. Território nunca explorado;
2. Território explorado, mas atualmente sem visão;
3. Território atualmente visível.

O sistema deverá considerar o alcance de visão das unidades e construções.

A neblina deverá ser implementada com técnicas eficientes de textura, shaders ou mapas de visibilidade.

Implementar minimapa com representação de:

- Território explorado;
- Unidades aliadas;
- Unidades inimigas visíveis;
- Construções;
- Recursos;
- Posição da câmera.

---

# 14. INTERFACE DO JOGO

Criar uma interface de estratégia profissional.

## HUD superior

Apresentar:

- Ouro;
- Madeira;
- Pedra;
- Alimento;
- População;
- Limite populacional;
- Tempo de partida.

## Painel inferior

Apresentar:

- Retrato ou representação da unidade selecionada;
- Nome;
- Vida;
- Atributos;
- Comandos;
- Habilidades;
- Opções de construção.

## Minimapa

Posicionar no canto inferior direito.

## Painel de comandos

Disponibilizar botões contextuais.

Exemplos:

- Mover;
- Atacar;
- Patrulhar;
- Parar;
- Defender;
- Construir;
- Reparar;
- Coletar.

Criar interface visual consistente com a ambientação medieval.

Utilizar ícones, molduras, texturas e tipografia apropriados.

A interface deverá ser responsiva, mas priorizar a experiência em desktops.

---

# 15. CONTROLES

Implementar:

| Ação | Controle |
|---|---|
| Selecionar unidade | Clique esquerdo |
| Selecionar grupo | Arrastar botão esquerdo |
| Mover unidade | Clique direito |
| Atacar | A + clique |
| Mover câmera | WASD |
| Zoom | Scroll do mouse |
| Rotacionar câmera | Botão do meio |
| Criar grupo | Ctrl + número |
| Selecionar grupo | Número |
| Centralizar câmera | Espaço |
| Pausar | ESC ou P |
| Alternar minimapa | M |

Implementar comandos contextuais.

O clique direito deverá identificar automaticamente se o destino é:

- Terreno;
- Unidade inimiga;
- Recurso;
- Construção;
- Unidade aliada.

---

# 16. CÂMERA

Implementar câmera RTS tridimensional.

Características:

- Perspectiva isométrica ajustável;
- Rotação;
- Zoom;
- Pan;
- Limites de movimentação;
- Suavização;
- Centralização em unidades;
- Centralização em estruturas.

A câmera deverá oferecer boa visibilidade do cenário sem prejudicar a identificação das unidades.

Implementar LOD (Level of Detail) para objetos distantes.

---

# 17. ANIMAÇÕES AMBIENTAIS

O mundo deverá parecer vivo.

Implementar:

- Árvores balançando;
- Grama movimentada pelo vento;
- Água animada;
- Fumaça nas construções;
- Fogo;
- Bandeiras;
- Pássaros;
- Nuvens;
- Partículas ambientais;
- Ciclo dia/noite.

As animações deverão utilizar técnicas eficientes e não comprometer o desempenho.

---

# 18. SISTEMA SONORO

Implementar áudio espacial quando possível.

Adicionar:

- Música ambiente;
- Música de combate;
- Sons de unidades;
- Sons de construção;
- Sons de coleta;
- Sons de armas;
- Sons de magia;
- Sons de ambiente;
- Alertas da interface.

Utilizar assets originais ou licenciados adequadamente.

Disponibilizar controles de volume separados.

---

# 19. MODOS DE JOGO

Implementar inicialmente:

## Skirmish

Partida contra IA em mapa procedural.

Configurações:

- Escolha da facção;
- Escolha da dificuldade;
- Tamanho do mapa;
- Seed;
- Número de adversários;
- Recursos iniciais;
- Velocidade da partida.

## Sandbox

Modo livre para experimentação.

Permitir:

- Recursos ilimitados;
- Construção livre;
- Criação de unidades;
- Controle de tempo;
- Testes de combate.

## Tutorial

Apresentar os conceitos fundamentais:

- Seleção;
- Movimentação;
- Coleta;
- Construção;
- Treinamento;
- Combate.

---

# 20. DESEMPENHO E OTIMIZAÇÃO

O jogo deverá funcionar adequadamente em computadores convencionais.

Meta inicial:

- 60 FPS em condições normais;
- Suporte a pelo menos 200 unidades simultâneas;
- Suporte a milhares de elementos ambientais;
- Carregamento progressivo;
- Uso de instancing;
- Frustum culling;
- LOD;
- Pooling de objetos;
- Otimização de geometria;
- Redução de chamadas de desenho;
- Gerenciamento eficiente de memória.

A meta de desempenho deverá ser validada em hardware real, e não apenas presumida.

Criar painel de diagnóstico contendo:

- FPS;
- Draw calls;
- Triângulos renderizados;
- Quantidade de unidades;
- Quantidade de objetos;
- Tempo de simulação;
- Tempo de renderização;
- Uso de memória quando disponível.

---

# 21. PROCEDURALIDADE

A geração procedural deverá ser uma característica central.

Não utilizar mapas estáticos previamente desenhados.

Criar sistemas parametrizados para:

- Terreno;
- Biomas;
- Árvores;
- Rochas;
- Vegetação;
- Construções;
- Recursos;
- Ruínas;
- Distribuição de unidades;
- Variações visuais.

Utilizar seeds determinísticas.

Os modelos procedurais deverão ter variações suficientes para evitar repetição excessiva.

Criar biblioteca de geradores reutilizáveis.

---

# 22. ORGANIZAÇÃO DO PROJETO

Organizar o código em módulos.

Sugestão de estrutura:

src/
  app/
  core/
    Game.ts
    GameLoop.ts
    GameState.ts
    EventBus.ts
    Configuration.ts

  engine/
    Renderer.ts
    SceneManager.ts
    CameraController.ts
    Lighting.ts
    MaterialManager.ts

  world/
    WorldGenerator.ts
    TerrainGenerator.ts
    BiomeGenerator.ts
    VegetationGenerator.ts
    ResourceGenerator.ts
    NavigationGrid.ts
    FogOfWar.ts

  entities/
    Entity.ts
    Unit.ts
    Building.ts
    ResourceNode.ts

  units/
    UnitManager.ts
    UnitFactory.ts
    AnimationController.ts
    SelectionManager.ts
    FormationManager.ts

  buildings/
    BuildingManager.ts
    BuildingFactory.ts
    ConstructionSystem.ts

  systems/
    MovementSystem.ts
    PathfindingSystem.ts
    CombatSystem.ts
    EconomySystem.ts
    PopulationSystem.ts
    ResourceSystem.ts
    UpgradeSystem.ts

  ai/
    AIController.ts
    BehaviorTree.ts
    EconomyAI.ts
    MilitaryAI.ts
    TacticalAI.ts

  factions/
    Faction.ts
    Alliance.ts
    ShadowHorde.ts

  effects/
    ParticleSystem.ts
    SpellEffects.ts
    CombatEffects.ts

  audio/
    AudioManager.ts

  ui/
    HUD.vue
    Minimap.vue
    ResourceBar.vue
    SelectionPanel.vue
    CommandPanel.vue
    BuildMenu.vue
    MainMenu.vue
    SettingsMenu.vue

  procedural/
    SeededRandom.ts
    NoiseGenerator.ts
    GeometryFactory.ts
    TextureGenerator.ts
    CharacterGenerator.ts

  data/
    units/
    buildings/
    factions/
    upgrades/

  styles/

  tests/

A estrutura poderá ser adaptada, desde que a separação de responsabilidades seja preservada.

---

# 23. TESTES E VALIDAÇÃO

Criar testes automatizados para:

- Geração de mapas;
- Determinismo das seeds;
- Validação de recursos;
- Custos de construção;
- Produção de unidades;
- Movimentação;
- Pathfinding;
- Colisões;
- Combate;
- Cálculo de dano;
- Economia;
- Inteligência artificial.

Criar testes de integração para os principais fluxos de jogo.

Criar mecanismos para simular partidas automaticamente e detectar travamentos ou estados inválidos.

---

# 24. FASES DE DESENVOLVIMENTO

Não tentar desenvolver todo o jogo em uma única etapa.

Dividir o trabalho em fases verificáveis.

## Fase 1 — Fundação gráfica

Implementar:

- Vue 3;
- Three.js;
- Cena 3D;
- Câmera RTS;
- Iluminação;
- Terreno procedural;
- Vegetação;
- Água;
- Interface inicial.

Critério de aprovação: mundo 3D visualmente atraente, explorável e gerado proceduralmente.

## Fase 2 — Entidades

Implementar:

- Unidades;
- Personagens;
- Construções;
- Animações;
- Seleção;
- Movimentação;
- Pathfinding.

Critério de aprovação: selecionar e movimentar grupos de unidades pelo mapa.

## Fase 3 — Economia

Implementar:

- Recursos;
- Trabalhadores;
- Coleta;
- Construção;
- Treinamento;
- População.

Critério de aprovação: jogador consegue desenvolver uma base funcional.

## Fase 4 — Combate

Implementar:

- Ataques;
- Defesa;
- Dano;
- Morte;
- Magias;
- Efeitos especiais.

Critério de aprovação: exércitos conseguem combater de maneira funcional e visualmente convincente.

## Fase 5 — Inteligência artificial

Implementar:

- Economia adversária;
- Construção;
- Produção militar;
- Defesa;
- Ataques;
- Dificuldades.

Critério de aprovação: IA consegue desenvolver uma base e enfrentar o jogador.

## Fase 6 — Experiência completa

Implementar:

- Fog of War;
- Minimap;
- Menus;
- Áudio;
- Tutorial;
- Skirmish;
- Sandbox;
- Balanceamento.

Critério de aprovação: partida completa, do início à vitória ou derrota.

## Fase 7 — Refinamento visual

Implementar:

- Shaders;
- Efeitos cinematográficos;
- Animações adicionais;
- Melhorias de materiais;
- LOD;
- Otimização;
- Polimento da interface.

Critério de aprovação: qualidade visual consistente e desempenho adequado.

---

# 25. REGRAS DE DESENVOLVIMENTO

Estas regras são obrigatórias:

1. Não entregar apenas mockups ou imagens estáticas.
2. Não simular funcionalidades que deveriam estar efetivamente implementadas.
3. Não deixar botões sem funcionamento.
4. Não utilizar dados falsos para representar mecânicas ainda não implementadas.
5. Não desenvolver todos os sistemas dentro de um único arquivo.
6. Não misturar a lógica de simulação com a lógica de renderização.
7. Não sacrificar a qualidade visual em favor de uma implementação excessivamente simplificada.
8. Não sacrificar o desempenho em favor de efeitos gráficos desnecessários.
9. Toda funcionalidade implementada deverá possuir critérios verificáveis.
10. Documentar as decisões arquiteturais.
11. Manter o projeto executável ao final de cada fase.
12. Não avançar para a próxima fase sem validar os critérios de aceitação da fase atual.
13. Utilizar TypeScript com tipagem rigorosa.
14. Evitar uso indiscriminado de any.
15. Manter testes automatizados.
16. Garantir que o mundo procedural seja reproduzível por seed.
17. Utilizar componentes e sistemas reutilizáveis.
18. Não utilizar assets protegidos de jogos comerciais.
19. Priorizar soluções que funcionem localmente, sem necessidade de conexão permanente com a Internet.
20. Atualizar a documentação e o registro de progresso a cada etapa.

---

# 26. ENTREGA FINAL

Entregar:

- Projeto completo;
- Código-fonte;
- Configuração de desenvolvimento;
- Instruções de instalação;
- Instruções de execução;
- Documentação arquitetural;
- Documentação dos sistemas;
- Testes automatizados;
- Registro das funcionalidades implementadas;
- Demonstração jogável;
- Relatório de desempenho.

O projeto deverá iniciar localmente com:

npm install
npm run dev

A execução deverá ocorrer diretamente no navegador.

---

# 27. CRITÉRIOS DE ACEITAÇÃO GLOBAL

O projeto somente será considerado satisfatório quando for possível:

1. Iniciar o jogo.
2. Gerar um mundo procedural.
3. Visualizar um ambiente 3D rico e detalhado.
4. Selecionar unidades.
5. Movimentar tropas.
6. Coletar recursos.
7. Construir estruturas.
8. Produzir unidades.
9. Desenvolver uma economia.
10. Atacar inimigos.
11. Defender a própria base.
12. Enfrentar uma IA funcional.
13. Explorar o mapa com Fog of War.
14. Concluir uma partida por vitória ou derrota.
15. Reiniciar uma partida com outra seed.

O jogo deverá apresentar uma experiência visual e funcional que remeta a um RTS comercial de fantasia medieval, respeitando as limitações de um projeto executado no navegador.

**PRIORIDADE MÁXIMA: qualidade visual, proceduralidade real, jogabilidade funcional e arquitetura técnica consistente.**

Comece pela análise arquitetural, definição dos módulos, criação do plano de implementação e execução da Fase 1.

Não se limite a descrever o que será feito. Implemente, execute, teste e valide cada etapa.