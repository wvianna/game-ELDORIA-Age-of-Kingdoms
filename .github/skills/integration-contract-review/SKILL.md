---
name: integration-contract-review
description: "Revisa a integração entre módulos do ELDORIA antes de aceitar uma entrega: direção de dependência entre camadas, contrato declarado por interface, ausência de import circular, consumidores avisados e determinismo preservado. Use ao revisar PR ou entrega de especialista, ao aprovar mudança de contrato ou ao diagnosticar acoplamento indevido entre simulação, render, IA e UI."
---

# Revisão de integração entre módulos

Regras normativas em `AGENTS.md` §3 e §5. Esta skill é o **procedimento de verificação** — o que olhar e como provar que a regra foi cumprida.

## 1. Direção de dependência

Permitido:

```text
app/ → ui/, engine/
engine/, world/, procedural/, effects/, ui/ → core/, entities/, data/
systems/, ai/ → core/, entities/, data/
```

Proibido, verificado no código:

| De → Para | O que procurar |
| --- | --- |
| `systems/`, `core/`, `ai/` → `three`, `vue`, DOM | `import` de `three`, `vue`, `document`, `window`, `canvas` |
| `engine/`, `world/` → `systems/`, `ai/` | import de lógica de jogo dentro do render |
| `ui/` → `systems/` (escrita) | chamada de método de sistema que muta estado |
| qualquer módulo → `ui/` | import de componente Vue fora de `app/` |

```bash
# verificação mecânica antes de aprovar
grep -rnE "\bfrom ['\"]three['\"]|\bfrom ['\"]vue['\"]|document\.|window\." src/core src/entities src/systems src/ai
grep -rn "from ['\"].*src/systems\|from ['\"].*src/ai" src/engine src/world src/procedural src/effects
```

Resultado esperado: nenhuma linha nos dois comandos. Exceção legítima (ex.: tipo importado) precisa de `import type` e justificativa no ADR.

## 2. Contrato declarado, não estrutura vazada

- Toda troca entre módulos passa por interface em `src/core/` ou tipo exportado publicamente.
- Consumidor não acessa campo interno (`unit._path`, `state._grid`): prefixo `_` ou comentário "internal" fora do módulo é sinal de violação.
- Renderização e IA recebem snapshot/DTO somente-leitura; nenhum dos dois guarda referência viva ao objeto de entidade.
- Novo `Command` ou mudança de campo de snapshot é contrato: exige registro em `AGENTS.md` §5 e aviso aos consumidores no mesmo turno.

Diferença que vale checar: adicionar campo opcional a um DTO de leitura é compatível; renomear/remover campo ou mudar unidade (segundos → ms) quebra todo consumidor.

## 3. Ciclo de importação

Um ciclo entre `systems/` e `entities/` passa no TypeScript e quebra na inicialização ou cria ordem de módulo imprevisível.

- Verifique com o grafo de imports (script próprio, `madge` se já estiver no projeto — não adicione dependência só para isso).
- Alternativa sem ferramenta: `grep` das importações e conferir manualmente os pares. Com ~30 arquivos é viável.
- Tipo compartilhado que causa ciclo deve morar em `src/core/` (tipos puros), não em `systems/`.

## 4. Determinismo preservado

Toda entrega que toca simulação ou IA passa por:

1. Teste de mesma seed + mesmo script → mesmo hash de estado.
2. Nenhum `Math.random`, `Date.now`, `performance.now` ou `requestAnimationFrame` em `src/core`, `src/entities`, `src/systems`, `src/ai`.
3. Nenhum `Promise`/worker dentro do tick.
4. Iteração de coleção ordenada por id antes de aplicar efeito.

```bash
grep -rnE "Math\.random|Date\.now|performance\.now|requestAnimationFrame" src/core src/entities src/systems src/ai
```

## 5. Consumidores foram atualizados

Para cada contrato alterado, liste quem consome e confirme que foi tocado ou que segue compatível:

| Contrato | Consumidores típicos |
| --- | --- |
| `Command` | `ui/`, `ai/`, `core/` |
| snapshot de estado | `engine/`, `ui/` (minimapa) |
| evento de `EventBus` | `ui/`, `effects/` |
| dado de `src/data/` | `systems/`, `ui/` (custo exibido), `ai/` |

Custo mostrado na UI e custo cobrado pela simulação vêm do mesmo arquivo de dados — divergência é defeito de integração, não de UI.

## 6. Checklist de aprovação

- [ ] Build e testes passam (`npm run build`, `npm test`).
- [ ] Nenhum import proibido no `grep` das seções 1 e 4.
- [ ] Nenhum ciclo novo entre módulos.
- [ ] Contrato novo/alterado declarado como interface e registrado em `AGENTS.md` §5.
- [ ] Consumidores afetados atualizados no mesmo turno.
- [ ] Determinismo provado por hash quando a simulação foi tocada.
- [ ] Sem mock de sistema para o teste passar.
- [ ] Documentação e ADR (quando aplicável) no mesmo turno.

Reprove com o item específico e o caminho do arquivo — "está acoplado" sem apontar onde obriga o autor a adivinhar.

## 7. Falhas de integração mais comuns

| Sintoma | Causa |
| --- | --- |
| Unidade flutua/afunda | altura do render ≠ altura da simulação |
| HUD mostra custo diferente do cobrado | dado duplicado em vez de `src/data/` |
| Render some ao dar zoom | bounding calculado antes de deslocar vértice |
| Partida divergente em duas máquinas | ordem de `Set`/`Map` ou float não quantizado |
| IA "sabe" o que não vê | nó lendo estado global em vez do `FactionView` |
| Teste verde, jogo quebrado | teste monta sistema real de um lado e mock do outro |
