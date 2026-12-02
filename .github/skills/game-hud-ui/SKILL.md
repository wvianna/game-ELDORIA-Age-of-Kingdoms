---
name: game-hud-ui
description: "Procedimento para o HUD RTS do ELDORIA em Vue 3: zonas de tela, barra de recursos, minimapa a partir do snapshot, painel de comandos dependente da seleção, seleção em caixa e leitura de estado sem escrever na simulação. Use ao implementar ou revisar src/ui (HUD, minimapa, painéis, menus) ou ao corrigir HUD que trava, some ou mostra dado errado."
---

# HUD de RTS em Vue 3

A UI lê snapshot e emite `Command`. Regras em `.github/instructions/ui.instructions.md`.

## 1. Zonas de tela

```text
┌────────────────────────────────────────────────────────┐
│ recursos · população · tempo · menu          (topo)    │
├────────────────────────────────────────────────────────┤
│                                                        │
│                  mundo 3D (canvas)                     │
│                                                        │
├───────────────┬────────────────────────┬───────────────┤
│ minimapa      │ painel de comandos     │ seleção/info  │
└───────────────┴────────────────────────┴───────────────┘
```

- HUD é overlay `position: fixed` sobre o canvas; o canvas ocupa a tela inteira e recebe o input do mundo.
- Áreas clicáveis do HUD têm `pointer-events: auto`; o resto do overlay tem `pointer-events: none`, senão o jogador não consegue clicar no chão "através" do HUD.
- Nenhum elemento do HUD cobre a área de jogo sem necessidade: em RTS, pixels centrais são do campo de batalha.

## 2. Dados: um snapshot, um relógio

```ts
// HUD não observa GameState profundamente — isso re-renderiza a cada tick
const view = shallowRef<HudSnapshot>(emptyHudSnapshot());

const stop = engine.onSnapshot((snap) => { view.value = snap; }); // ~10 Hz é suficiente
```

- Atualize o HUD a 10 Hz (recursos, população), não a 60. Números mudando a 60 Hz são ilegíveis e custam reatividade.
- Selecione dados derivados com `computed`, nunca dentro do template com lógica complexa.
- Não copie o objeto de entidade para o store: copie os campos que a UI mostra.

## 3. Barra de recursos

- Mostra valor atual **e** limite quando existe (população `18/40`, madeira/ouro sem teto).
- `aria-live="polite"` no contêiner para leitor de tela anunciar mudança relevante sem interromper.
- Cor sozinha não indica falta de recurso: use também ícone/texto (acessibilidade e daltonismo).
- Formate número no componente, nunca mute o dado.

## 4. Minimapa

Renderize o terreno **uma vez** fora do frame, depois só os pontos móveis:

```ts
// 1x, ao carregar o mapa: heightmap → ImageData 256×256 → canvas offscreen
function bakeTerrain(heightmap: Float32Array, size: number, out: HTMLCanvasElement) {
  const ctx = out.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < heightmap.length; i++) {
    const v = Math.round(heightmap[i] * 255);
    img.data[i * 4] = v * 0.55; img.data[i * 4 + 1] = v * 0.75;
    img.data[i * 4 + 2] = v * 0.45; img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

// por frame: desenha terreno em cache + unidades + retângulo da câmera
```

- Unidade como retângulo de 2–3 px agrupado por facção; não desenhe 500 sprites individuais se der para agregar por célula.
- Fog of war como camada de máscara acima do terreno, vinda do snapshot — não recalculada na UI.
- Clique no minimapa move a câmera; clique com botão direito emite `move` para a seleção (mesmo comando do mundo).

## 5. Painel de comandos: depende da seleção, nunca inerte

```ts
const actions = computed<Action[]>(() => {
  const sel = view.value.selection;
  if (!sel.length) return [];
  if (sel.some(isBuilding)) return buildingActions(sel, view.value);
  return unitActions(sel, view.value);
});
```

- Ação indisponível continua visível e desabilitada, com motivo no `title` ("requer 50 de madeira", "requer ferramentaria"). Botão que some confunde; botão que não faz nada é defeito.
- Custo exibido vem de `src/data/`, igual ao que a simulação vai cobrar.
- Atalhos de teclado mapeados em um só lugar e mostrados no tooltip; tecla reservada não muda por tela.

## 6. Seleção em caixa

- Não faça raycast por malha de unidade. Projete o retângulo da tela no plano do chão e teste contenção em 2D — custo constante.
- Clique simples: raycast no chão → entidade mais próxima dentro do raio de clique (com folga para unidade pequena).
- Seleção múltipla mantém ordem por `entityId` para que o comando em grupo seja determinístico.
- Anel/indicador de seleção é overlay no mundo (decalque ou shader), não elemento DOM por unidade.

## 7. Legibilidade

- Fonte de UI ≥ 14 px a 1080p; contraste ≥ 4,5:1 para texto.
- Barra de vida sobre unidade some com zoom distante — mostrar só para selecionadas/feridas.
- Indicador de dano/flash de ataque é feedback, não decoração; não cobre a leitura de HP.
- Estados com quatro canais (cor + forma + ícone + texto), nunca cor isolada.

## 8. Testar sem depender de olhar a tela

- Marque elementos interativos com `data-testid`.
- Teste asserta: comando emitido ao clicar, texto de recurso refletindo o snapshot, ação desabilitada com motivo, minimapa chamando `moveCamera` com a coordenada esperada.
- Verificação visual (quando houver navegador): console sem erro, HUD visível no resize, FPS estável com HUD aberto.

## 9. Erros comuns

| Sintoma | Causa |
| --- | --- |
| FPS do jogo cai com HUD | `watch` profundo no estado da simulação ou re-render por tick |
| Clique no chão não funciona | overlay sem `pointer-events: none` |
| HUD desalinha após resize | posições em `px` fixos em vez de grid/flex |
| Minimapa travando | terreno redesenhado por frame |
| Comando duplicado | handler de teclado + handler de clique no mesmo botão |
| População mostra valor do tick anterior | snapshot cacheado sem recalcular após `train` |
