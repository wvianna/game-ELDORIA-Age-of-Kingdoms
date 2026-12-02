---
name: glsl-shader-authoring
description: "Procedimento para escrever e depurar shaders GLSL no ELDORIA com Three.js em WebGL2: escolha entre ShaderMaterial, onBeforeCompile e material nativo, uniforms por frame, precisão, variação procedural barata, derivação de altura e leitura de artefatos. Use ao criar terreno, água, vegetação animada, seleção, fog of war ou efeitos, ou ao corrigir shader que compila mas renderiza errado."
---

# Shaders GLSL no Three.js

Alvo: WebGL 2 (GLSL ES 3.00), com fallback aceitável para WebGL 1 se necessário. WebGPU só atrás de flag.

## 1. Escolha da superfície, na ordem

1. **Material nativo** (`MeshStandardMaterial` + texturas/mapas) resolve a maioria dos casos e já integra luz, sombra e fog. Comece aqui.
2. **`onBeforeCompile`** quando precisa de um trecho no pipeline existente (deslocar vértice, misturar cor por bioma). Preserva iluminação e sombras do Three.
3. **`ShaderMaterial`** quando o objeto não segue o pipeline padrão (água, céu, decalque de seleção, overlay de fog of war).
4. **`RawShaderMaterial`** raramente: você perde o preâmbulo do Three e reescreve attribute/uniform de matriz.

Trocar de nível 1 para 3 "porque shader é mais bonito" normalmente custa iluminação, sombra e manutenção.

## 2. Uniforms: atualize valor, não recrie material

```ts
const uniforms = {
  uTime:        { value: 0 },
  uSunDir:      { value: new THREE.Vector3(0.3, 1, 0.2).normalize() },
  uFogRevealed: { value: fogTexture },
};

// por frame — NUNCA `material.uniforms = {...}` nem new ShaderMaterial
uniforms.uTime.value = elapsedSeconds;
```

Recriar material a cada frame causa recompilação de programa e pico de frame. `material.needsUpdate = true` também recompila: use só quando o código do shader mudou.

## 3. Precisão e portabilidade

- `highp` em posição/UV de terreno (grids grandes); `mediump` em cor. No WebGL2 declare no topo quando o padrão não servir.
- Evite `if` por pixel quando `mix`, `step` e `smoothstep` expressam o mesmo — em GPU integrada o custo aparece.
- Sempre declare a precisão de `sampler2D` antes do uso.
- Não use `#version` manualmente com `ShaderMaterial`: o Three injeta o preâmbulo e o prefixo de versão conforme o contexto.

## 4. Ruído barato no shader

Hash inteiro + interpolação, sem textura e sem `sin` de coordenada grande:

```glsl
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1,0)), u.x),
             mix(hash21(i + vec2(0,1)), hash21(i + vec2(1,1)), u.x), u.y);
}
```

3–4 oitavas no máximo para detalhe de superfície; mais que isso é custo sem ganho visível. `sin(dot(p, k))` com `p` grande perde precisão e gera banding.

## 5. A altura do shader tem de casar com a do CPU

Se o shader desloca o vértice (terreno, água, grama) e a simulação usa outra altura, unidades flutuam ou afundam.

- Fonte única: a mesma função de altura, avaliada no CPU em `src/procedural/` e portada para GLSL com os mesmos coeficientes vindos de `src/data/`.
- Teste que prova: altura do shader em um conjunto de UVs comparada à do CPU dentro de tolerância (0,01), com os mesmos uniforms.
- Quando não for possível unificar, o CPU manda a altura por atributo/textura em vez de recalcular.

## 6. Fog of war e máscaras

Máscara em textura (R = revelado, G = visível) atualizada pela simulação, lida no fragment shader:

```glsl
vec2 uvMask = vWorldXZ / uWorldSize;
float vis = texture(uVisibility, uvMask).g;
float revealed = texture(uVisibility, uvMask).r;
// não revelado: preto; revelado mas fora de visão: memória dessaturada
```

Não calcule visibilidade no shader a partir de posições de unidade: isso duplica a regra da simulação e diverge do que a IA "vê".

## 7. Depurar shader que compila e renderiza errado

1. **Vermelho chapado** no `main`: se aparece, o problema está no input (attribute/uniform/UV), não na matemática.
2. **Saída de debug**: cor = normal, UV, altura, `vis`; um por vez.
3. **Precisão**: listras/banding em coordenada grande → reduza a coordenada antes do ruído ou use `highp`.
4. **Culling**: shader que empurra vértice além do `boundingSphere` some. Recalcule o bound ou desative `frustumCulled` no objeto.
5. **Ordem/transparência**: água/partícula com `transparent: true` precisa de `depthWrite: false` e ordem de render explícita.
6. **Console**: erro de compilação mostra o log completo do driver com número de linha já deslocado pelo preâmbulo do Three — procure o token, não a linha.

## 8. Orçamento e limites práticos

- Vertex shader com textura de altura: 1 fetch por vértice é aceitável; loops grandes não.
- Fragment: alvo < 60 instruções médias em material de terreno em tela cheia.
- Uniforms: mantenha abaixo de ~30 por material; Vetor4/Matrix custam slot.
- Teste em GPU integrada ou emulada antes de declarar pronto. Shader que roda a 60 fps na dedicada pode travar em notebook.
