---
name: threejs-scene-performance
description: "Procedimento para a cena Three.js do ELDORIA: renderer WebGL2, loop de render separado do tick, instancing, LOD, sombras, orçamento de draw calls e profiling com renderer.info. Use ao montar ou otimizar src/engine e src/world, ao investigar queda de FPS, culling errado, memória de GPU crescendo ou cena com aparência genérica."
---

# Cena Three.js e orçamento de GPU

O render lê o estado e desenha; não decide jogo. Regras em `.github/instructions/render.instructions.md`.

## 1. Renderer: uma instância, opções explícitas

```ts
import { WebGLRenderer } from 'three';

export function createRenderer(canvas: HTMLCanvasElement): WebGLRenderer {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,            // desligue em mobile; use FXAA no pós se precisar
    powerPreference: 'high-performance',
    stencil: false,
    depth: true,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); // 3x em tela 4K mata o fill rate
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.info.autoReset = false; // reset manual depois de medir a cena inteira
  return renderer;
}
```

- `setSize` no resize, não a cada frame.
- `renderer.info.autoReset = false` + `reset()` no início do frame permite ler `calls`/`triangles` do frame completo.

## 2. Loop de render separado do tick

```ts
function frame(now: number) {
  loop.advance(now);        // simulação em timestep fixo (skill rts-simulation-core)
  const alpha = loop.alpha; // 0..1 entre o tick anterior e o atual
  applySnapshot(scene, gameState.snapshot(alpha));
  renderer.info.reset();
  renderer.render(scene, camera);
  hud.sample(renderer.info.render); // calls, triangles, memória
  requestAnimationFrame(frame);
}
```

Nunca mova entidade no `requestAnimationFrame`. Se o render também atualiza posição, o movimento aparece duas vezes e a simulação deixa de ser determinística.

## 3. Instancing antes de qualquer otimização de shader

Árvore, rocha, toco, unidade, marcador de seleção: `InstancedMesh` por tipo **e por chunk** (para culling funcionar).

```ts
const trees = new THREE.InstancedMesh(trunkGeo, trunkMat, capacity);
trees.instanceMatrix.setUsage(THREE.DynamicDrawUsage); // só se mudar; senão StaticDrawUsage
trees.count = used;                                    // desenhe só o que existe
trees.frustumCulled = true;                            // culling é por bounding do mesh, então fragmente por chunk
```

- Cor por instância: `instanceColor` (uma draw call, N variações).
- Unidade que troca de LOD sai de um `InstancedMesh` e entra em outro; mantenha matriz e índice.
- 5.000 árvores em 1 draw call por chunk vale mais que qualquer micro-otimização de material.

## 4. Orçamento de referência (desktop 1080p, integrada)

| Métrica | Alvo | Limite |
| --- | --- | --- |
| Draw calls | < 120 | 200 |
| Triângulos | 1,2 M | 2,5 M |
| Texturas | < 60 MB | 120 MB |
| Frame | 16,6 ms | 22 ms (com margem para o tick) |

Mobile: metade das draw calls, sombra em 1024, pixel ratio 1.

Sem número medido, otimização é chute. `renderer.info.render.calls` e `renderer.info.memory` são a fonte.

## 5. Sombras: uma luz direcional bem ajustada

- Uma `DirectionalLight` com `castShadow`. A câmera de sombra segue o alvo da câmera principal (ajuste `shadow.camera.left/right/top/bottom` ao raio visível), não o mapa inteiro — senão a resolução útil cai a nada.
- `shadow.mapSize` 2048; `shadow.bias` pequeno negativo e `normalBias` para evitar peter-panning/ acne.
- Props pequenos (grama, seixos) não projetam sombra: `castShadow = false`.
- Estático recebe sombra, não projeta todo frame se puder usar um bake em textura.

## 6. LOD com histerese

Três níveis por tipo de prop grande. Troque por distância com faixa morta para não piscar na fronteira:

```ts
const lod = distance > 180 ? 2 : distance > 90 ? 1 : 0;
if (lod !== current && Math.abs(distance - thresholdFor(current)) > 8) apply(lod);
```

Vegetação sem LOD em massa é o maior custo de vértice típico de RTS com floresta.

## 7. Ciclo de vida: o que libera memória

Ao descarregar chunk: `geometry.dispose()`, `material.dispose()`, `texture.dispose()`, remova do `scene`. `renderer.info.memory.geometries/textures` deve voltar ao patamar anterior — se cresce a cada chunk, há vazamento.

Texturas de mesmo material devem ser compartilhadas por referência, não recriadas por chunk.

## 8. Aparência "genérica" é defeito de arte, não de código

O memorial §4 exige variação e coerência. Na prática:

- Variação de escala/rotação/tom por instância (dois ou três parâmetros já removem a repetição).
- Agrupamento ecológico: mesma espécie em moitas, não distribuída em ruído branco.
- Contato com o chão: decalque de sombra/oclusão em prop apoiado, senão o objeto "flutua".
- Paleta limitada e definida em `src/data/` (ou constante de tema), não cores soltas por arquivo.

## 9. Erros que custam caro

| Sintoma | Causa comum |
| --- | --- |
| FPS cai ao aproximar | LOD/instancing por chunk ausente; tudo visível sempre |
| Memória de GPU sobe ao explorar | chunk descarregado sem `dispose` |
| Sombras serrilhadas | câmera de sombra cobrindo o mapa inteiro |
| Piscar na borda de visão | culling por mesh pequeno ou LOD sem histerese |
| Frame com pico periódico | criação de material/geometria por frame; pré-aloque |
| Renderização borrada em tela retina | `setPixelRatio` sem cap ou canvas CSS esticado |
