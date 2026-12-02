# ADR-0003 — Mundo conectado por construção

- Status: aceito
- Data: 2026-12-02
- Decisor: Game Director
- Afeta: `src/procedural/`, `src/ai/`, jogabilidade

## Contexto

A primeira geração por ruído produzia um arquipélago: em 12 seeds de mapa `small`, as duas
bases caíram em componentes de navegação distintos (26–187 componentes por mapa, maior
componente entre 33% e 60% do andável, e 0–4 nós de ouro alcançáveis pela base da IA).
`NavigationGrid.findPath` entre as bases retornava `null` em todas as seeds, então nenhum
exército podia cruzar o mapa e a IA nunca saía do estado econômico. O memorial §5 exige mapa
explorável e §27.12/§27.14 exigem partida que termina em vitória ou derrota.

## Decisão

1. A máscara de terra usa envelope radial central modulado por ruído: um continente com
   litoral ondulado, lagos e oceano na borda — não ilhas independentes.
2. Depois de gerar alturas, um corredor é esculpido entre os dois spawn centers: traçado com
   desvio lateral por `fbm2D` e taper parabólico nas pontas (para encaixar nos platôs),
   largura total de 6 células com piso exato e falloff de 7 células.
3. A garantia é **por construção**, não por sorte: flood-fill a partir do spawn 0; se o spawn 1
   não estiver na mesma componente, o corredor é alargado e o cálculo refeito (até 3 tentativas)
   e, em último caso, um BFS entre componentes escava faixa 3×3 no caminho mais curto.
4. Recursos iniciais são posicionados dirigidamente: cada base recebe 2 nós de madeira, 1 de
   alimento, 1 de pedra e 1 de ouro no mesmo componente, a no máximo 45 células.

## Consequências

Positivas: mapa sempre jogável, economia inicial viável, IA capaz de marchar e atacar, e o
teste de conectividade cobre 12 seeds usando o mesmo A* do jogo.

Negativas: a geração ficou mais cara (~57 ms no mapa médio, antes ~44 ms) e o mundo mudou de
arquipélago para continente — decisão visual relevante, ainda não apreciada por olho humano.
O corredor é visível como vale/passo; em regiões altas vira desfiladeiro com paredes suaves.

## Alternativas rejeitadas

- Sorteio de seeds até achar uma conectada: inaceitável quando o jogador escolhe a seed.
- Permitir travessia de água: muda o combate e a leitura do terreno, e o memorial §8 proíbe
  atravessar montanhas sem tratar a água.
- Corrigir apenas na IA (escolher outro alvo): mascararia o defeito, e o jogador humano também
  ficaria preso na própria ilha.

## Notas de implementação

`src/procedural/connectivity.ts` concentra flood-fill, componentes, traçado e escultura.
Testes em `src/procedural/terrain.test.ts` cobrem 4 invariantes × 12 seeds.
