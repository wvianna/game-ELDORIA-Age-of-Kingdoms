# ELDORIA — Age of Kingdoms

RTS 3D de fantasia medieval para navegador (Vue 3 + TypeScript + Three.js).
Conceito e regras em `docs/memorial.md`; arquitetura e contratos em `AGENTS.md` e `docs/adr/`.

## Requisitos

- Node.js 20+
- Navegador com WebGL 2

## Comandos

```bash
npm install
npm run dev       # servidor local em http://localhost:5173
npm test          # testes (Vitest, headless)
npm run build     # typecheck + build de produção
```

## Parâmetros de URL

| Parâmetro | Valores | Padrão |
| --- | --- | --- |
| `seed` | inteiro | `1337` |
| `size` | `small` (128²), `medium` (256²), `large` (512²) | `medium` |
| `difficulty` | `easy`, `normal`, `hard` | `normal` |

Exemplo: `http://localhost:5173/?seed=42&size=large&difficulty=hard`

## Controles

| Ação | Controle |
| --- | --- |
| Selecionar unidade | Clique esquerdo |
| Selecionar grupo | Arrastar com botão esquerdo |
| Somar/remover da seleção | Shift + clique |
| Mover | Clique direito no chão |
| Mover atacando | Shift + clique direito |
| Atacar | Tecla `A`, depois clique no alvo |
| Parar | `S` |
| Coletar | Clique direito em árvore, mina ou arbusto de alimento |
| Construir | Selecionar trabalhador → painel de comandos |
| Treinar | Selecionar construção concluída |
| Mover câmera | WASD / setas |
| Zoom | Scroll |
| Rotacionar | Botão do meio arrastando |
| Centralizar na seleção | `Espaço` |
| Grupos de controle | `Ctrl` + `1..9` para definir, `1..9` para recuperar |
| Pausar | `P` ou `Esc` |
| Minimapa | `M` |
| Mover câmera pelo minimapa | Clique no minimapa |

## Estado

Jogável de ponta a ponta: mundo procedural por seed, coleta, construção, treinamento,
combate, nevoa de guerra, minimapa, HUD e oponente com três dificuldades. Verificado com
145 testes automatizados, build de produção e partida real em Chromium com WebGL 2.

O que ainda não existe: áudio, modos Sandbox e Tutorial, menu inicial, torres que atacam
e pré-visualização fantasma de construção. Detalhe por fase em `docs/progresso.md`.

## Continuidade

Para retomar o desenvolvimento em outra sessão: `handoff.md` (estado verificado, contratos,
backlog priorizado e decisões pendentes); `docs/adr/README.md` (decisões arquiteturais).
