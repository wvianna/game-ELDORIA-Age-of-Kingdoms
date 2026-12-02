# Tarefa: Pesquisar, selecionar e instalar Agent Skills para o projeto ELDORIA

Atue como **Game Director / Technical Lead** do projeto ELDORIA: Age of Kingdoms.

Sua tarefa é pesquisar na internet e nos repositórios públicos disponíveis as Agent Skills mais adequadas ao desenvolvimento do jogo e instalá-las no repositório local, respeitando a estrutura e as convenções oficiais do GitHub Copilot e do VS Code.

## 1. Contexto do projeto

ELDORIA: Age of Kingdoms é um jogo RTS 3D para navegador, inspirado em Warcraft III e Age of Empires.

Tecnologias e características previstas:

- Vue 3, TypeScript e Vite.
- Three.js e WebGL 2, com possibilidade de evolução para WebGPU.
- GLSL para shaders e efeitos gráficos.
- Geração procedural do mundo a partir de uma seed.
- Terrenos, biomas, rios, florestas, construções e personagens.
- Sistema RTS de seleção, movimentação, combate, construção e economia.
- Pathfinding A*, steering behaviors e gerenciamento de unidades.
- Inteligência artificial para adversários controlados pelo computador.
- Fog of war, minimapa, HUD e interface de gerenciamento.
- Otimização para execução em navegadores.
- Desenvolvimento orientado por especificações (SDD) e colaboração entre agentes especializados.

## 2. Objetivo

Identificar, avaliar, baixar e instalar um conjunto de Agent Skills que amplie a capacidade dos agentes de desenvolvimento do projeto.

As skills devem fornecer procedimentos técnicos, padrões de implementação, orientações, exemplos e critérios de validação.

Não confunda Agent Skills com agentes: os agentes definem papéis e responsabilidades; as skills fornecem conhecimento e procedimentos reutilizáveis.

## 3. Fontes de pesquisa

Pesquise prioritariamente:

1. Repositórios oficiais e documentação do GitHub.
2. Documentação oficial do VS Code e GitHub Copilot.
3. Repositório GitHub Awesome Copilot.
4. Repositórios públicos especializados em Three.js, desenvolvimento de jogos, geração procedural, IA e engenharia de software.
5. Skills publicadas por desenvolvedores e organizações reconhecidas.

Referências iniciais:

- https://github.com/github/awesome-copilot
- https://code.visualstudio.com/docs/agent-customization/agent-skills
- https://code.visualstudio.com/docs/agents/reference/agent-skills-reference
- https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/customize-cloud-agent/add-skills

Não se limite a essas referências. Pesquise outras fontes quando houver potencial benefício.

## 4. Skills que devem ser pesquisadas

Utilize as categorias abaixo como ponto de partida. Os nomes são sugestões de temas, não uma exigência de que exista uma skill com exatamente esse nome.

### A. Engenharia agêntica e arquitetura

- spec-driven-development
- multi-agent-orchestration
- architecture-design
- code-review-and-integration

### B. Desenvolvimento gráfico 3D

- threejs-game-engine
- procedural-world-generation
- glsl-shader-development
- procedural-3d-art
- game-art-direction

### C. Sistemas RTS

- rts-gameplay-systems
- pathfinding-and-unit-movement
- game-ai-behavior-trees
- game-balancing
- fantasy-world-building

### D. Qualidade e desempenho

- game-testing
- threejs-performance
- web-game-debugging
- game-ui-ux
- game-animation

## 5. Critérios obrigatórios de avaliação

Antes de baixar uma skill, avalie:

1. Se está efetivamente relacionada ao desenvolvimento de jogos ou à tecnologia correspondente.
2. Se possui documentação clara e utilizável por agentes de IA.
3. Se contém instruções práticas, workflows, exemplos ou critérios de validação.
4. Se é compatível com o formato Agent Skills utilizado pelo GitHub Copilot e VS Code.
5. Se possui licença e condições de uso identificáveis.
6. Se apresenta sinais de manutenção e confiabilidade.
7. Se não duplica significativamente uma skill já existente no projeto.
8. Se não contém instruções conflitantes com a arquitetura ou as regras do ELDORIA.

Dê preferência a skills completas, testáveis e especializadas, em vez de arquivos genéricos que apenas descrevem conceitos.

Não instale skills somente porque possuem nomes atraentes.

## 6. Estratégia de instalação

O destino padrão será:

.github/skills/

Cada skill deverá possuir sua própria pasta e um arquivo SKILL.md:

.github/skills/
  nome-da-skill/
    SKILL.md
    references/       (se necessário)
    examples/         (se necessário)
    scripts/          (se necessário)

Respeite o formato oficial de Agent Skills, incluindo frontmatter YAML com, no mínimo:

---
name: nome-da-skill
description: Descrição objetiva da finalidade e das situações em que a skill deve ser utilizada.
---

Não invente compatibilidade com funcionalidades que o VS Code ou o Copilot não oferecem.

Quando uma skill existente estiver em formato incompatível, avalie se é possível adaptá-la sem perder seu conteúdo técnico. Preserve a atribuição, licença e avisos de direitos autorais aplicáveis.

Não copie repositórios inteiros desnecessariamente. Instale somente os arquivos relevantes.

## 7. Adaptação ao ELDORIA

Não faça apenas uma cópia indiscriminada das skills encontradas.

Avalie se cada skill precisa de adaptação para o contexto do projeto, considerando:

- Vue 3 e TypeScript.
- Three.js.
- Geração procedural determinística por seed.
- Execução no navegador.
- Arquitetura modular.
- Sistemas RTS.
- Desenvolvimento por agentes especializados.
- Testes automatizados e validação de desempenho.

As adaptações devem complementar o conhecimento original, sem eliminar informações técnicas relevantes.

As skills devem evitar assumir que o jogo é um projeto Unity ou Unreal. Nosso ambiente principal é Web, Vue e Three.js.

## 8. Mapeamento entre skills e agentes

Considere os seguintes agentes existentes ou planejados:

1. game-director
2. game-designer
3. graphics-procedural
4. gameplay-engineer
5. game-ai
6. qa-performance

Para cada skill instalada, indique quais agentes devem utilizá-la e em quais situações.

Evite duplicar integralmente nas skills as instruções específicas já presentes nos arquivos dos agentes.

As skills devem ser reutilizáveis por mais de um agente sempre que isso fizer sentido.

## 9. Regras de segurança e preservação do projeto

Antes de iniciar:

- Inspecione a estrutura existente do repositório.
- Verifique quais agentes, skills e instruções já existem.
- Leia o AGENTS.md e os arquivos de configuração relevantes.
- Consulte o estado do Git e examine `git diff`.
- Não sobrescreva arquivos existentes sem avaliar seu conteúdo.
- Não remova, renomeie ou altere agentes existentes.
- Não instale dependências de software sem necessidade.
- Não execute scripts de terceiros sem inspecionar seu conteúdo.
- Não utilize comandos destrutivos.
- Não faça commits automaticamente.

Não realize uma varredura contínua ou alterações fora do escopo desta tarefa. Trabalhe somente na tarefa ativa.

## 10. Validação

Depois da instalação:

1. Verifique se todas as pastas e arquivos foram criados corretamente.
2. Valide o frontmatter YAML.
3. Verifique a correspondência entre o nome da skill e o nome da pasta.
4. Verifique se as descrições são claras e permitem identificar quando a skill deve ser utilizada.
5. Verifique referências, links e caminhos locais.
6. Identifique skills redundantes ou conflitantes.
7. Confira se não existem instruções inadequadas para o ambiente Web/Three.js.
8. Confirme se o VS Code e o GitHub Copilot conseguem reconhecer as skills instaladas, quando houver mecanismo disponível para essa validação.

Não declare uma skill como validada apenas porque seu arquivo foi criado.

## 11. Relatório final

Ao concluir, apresente um relatório contendo:

### A. Skills encontradas
Nome, origem, URL do repositório, licença identificada e breve descrição.

### B. Skills instaladas
Nome, caminho local e agentes recomendados.

### C. Skills adaptadas
Explique quais foram modificadas e por quê.

### D. Skills rejeitadas
Informe as skills relevantes que foram avaliadas, mas não instaladas, explicando os motivos.

### E. Estrutura final
Apresente a árvore de diretórios de `.github/skills/`.

### F. Validação
Apresente os resultados das verificações realizadas e eventuais pendências.

### G. Recomendações
Identifique lacunas de conhecimento que ainda possam exigir novas skills.

## 12. Critério de conclusão

A tarefa estará concluída quando houver um conjunto coerente de Agent Skills instalado no repositório, reconhecível pelo ambiente de desenvolvimento, com documentação adequada e alinhado à arquitetura do ELDORIA.

**Priorize qualidade, confiabilidade e utilidade prática. Não maximize artificialmente a quantidade de skills.**

Execute a pesquisa, faça a seleção fundamentada e realize a instalação. Não se limite a apresentar sugestões ou instruções para que o usuário faça manualmente.