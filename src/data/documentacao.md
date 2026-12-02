# Balanceamento de dados — ELDORIA

Fonte única: `src/data/`. Os números abaixo são derivados dessas tabelas; o teste
`rules.test.ts` falha se os invariantes quebrarem. Nada aqui é lido pela simulação —
é o registro de projeto.

## 1. Fórmulas usadas

Armadura é **plana e redutiva**, não percentual:

```text
danoPorGolpe = max(1, ataque − armaduraDoAlvo) × counters[tipoDeAtaque][tipoDeArmadura]
DPS          = danoPorGolpe / attackCooldown
TTK          = hpDoAlvo / DPS
EHP          = hp / (1 − armadura / ataqueDeReferência)
Eficiência   = (DPS × EHP) / custoTotal
Eficiência/pop = (DPS × EHP) / population
```

`EHP` e `eficiência` usam ataque de referência **15** (espadachim) para comparar
unidades; não substituem simulação. `custoTotal` = ouro + madeira + pedra + comida.

## 2. Unidades

| Unidade | Ouro | Madeira | Pedra | Comida | Treino (s) | HP | Ataque | Armadura | Ataque/armadura | Vel. | Alcance | Visão | CD (s) | Pop | DPS bruto |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Trabalhador | 50 | 0 | 0 | 0 | 18 | 60 | 5 | 0 | melee/light | 2.6 | 1.1 | 8 | 1.5 | 1 | 3,33 |
| Espadachim | 90 | 20 | 0 | 20 | 22 | 150 | 15 | 3 | melee/heavy | 2.2 | 1.3 | 9 | 1.15 | 2 | 13,04 |
| Arqueiro | 70 | 45 | 0 | 15 | 20 | 100 | 11 | 1 | pierce/light | 2.3 | 7 | 12 | 1.1 | 2 | 10,00 |
| Lanceiro | 60 | 20 | 0 | 15 | 19 | 130 | 15 | 2 | melee/medium | 2.2 | 1.8 | 9 | 1.2 | 2 | 12,50 |
| Cavaleiro | 140 | 20 | 0 | 60 | 35 | 190 | 21 | 4 | melee/heavy | 3.4 | 1.4 | 11 | 1.4 | 3 | 15,00 |
| Mago | 130 | 30 | 0 | 20 | 32 | 80 | 26 | 0 | magic/light | 2.1 | 8 | 11 | 2.4 | 2 | 10,83 |
| Sacerdote | 105 | 25 | 0 | 25 | 28 | 85 | 7 | 1 | magic/light | 2.2 | 7 | 11 | 2.0 | 2 | 3,50 |
| Catapulta | 180 | 90 | 60 | 0 | 45 | 110 | 60 | 2 | siege/building | 1.2 | 13 | 9 | 3.0 | 4 | 20,00 |

Custo total (O+M+P+A): trabalhador 50, espadachim 130, arqueiro 130, lanceiro 95,
cavaleiro 220, mago 180, sacerdote 155, catapulta 330.

### Justificativa por unidade

- **Trabalhador — 50 ouro, 18 s, pop 1.** Mais barato em ouro (invariante) para que
  4 trabalhadores iniciais não travem a economia; sem custo de madeira/pedra/comida
  para não atrasar a primeira casa. DPS 3,33 só serve de defesa desesperada.
- **Espadachim — 130 total, 22 s, pop 2.** TTK espelho de 14,4 s, dentro da faixa de
  8–15 s para infantaria básica. Armadura heavy: resiste a flechas (0,7×) e perde
  para magia (1,3×).
- **Arqueiro — 130 total, 20 s, pop 2.** DPS 10 e alcance 7 pagos com 100 HP e
  armadura light. Contra espadachim sem counter leva 20,6 s e morre em 8,2 s: a
  vantagem dele vem de alcance/posição, não de troca frontal.
- **Lanceiro — 95 total, 19 s, pop 2.** Unidade mais eficiente por custo contra
  cavalaria em grupo: alcance 1,8 > 1,4 do cavaleiro e dois lanceiros (190 de custo)
  matam um cavaleiro (220) em ~9,0 s, antes de perderem o primeiro em ~9,6 s.
  Contra-cavalaria exato por unidade exigiria tabela unidade×unidade fora da matriz
  atual — pendência registrada no §6.
- **Cavaleiro — 220 total, 35 s, pop 3.** Maior HP não-siege (190) e maior velocidade
  (3,4). TTK espelho 15,7 s e eficiência/pop 1.295 (a maior): stats de elite pagos
  com custo e 3 de população.
- **Mago — 180 total, 32 s, pop 2.** 26 de dano em magic; contra armadura heavy o
  counter 1,3× eleva o DPS efetivo a 11,92 e mata o cavaleiro em ~15,9 s. Com 80 HP
  morre em 5,3 s para um espadachim: precisa de linha de frente.
- **Sacerdote — 155 total, 28 s, pop 2.** Dano 7 (DPS 3,5) e 85 HP: unidade de apoio,
  não de dano. Cura fica para fase posterior; nenhum campo de cura foi inventado.
- **Catapulta — 330 total, 45 s, pop 4.** Alcance máximo (13) e velocidade mínima
  (1,2). Contra construção: 27,8 s para o quartel e 76,9 s para o centro do reino com
  um só exemplar; contra light o counter 0,6× reduz o DPS a 12,0. Precisa de escolta.

### Eficiência (referência: ataque 15)

| Unidade | EHP | Eficiência (DPS×EHP/custo) | Eficiência/pop |
| --- | ---: | ---: | ---: |
| Trabalhador | 60,0 | 4,00 | 200,0 |
| Espadachim | 187,5 | 18,81 | 1.222,8 |
| Arqueiro | 107,1 | 8,24 | 535,7 |
| Lanceiro | 150,0 | 19,74 | 937,5 |
| Cavaleiro | 259,1 | 17,67 | 1.295,5 |
| Mago | 80,0 | 4,81 | 433,3 |
| Sacerdote | 91,1 | 2,06 | 159,4 |
| Catapulta | 126,9 | 7,69 | 634,6 |

A dispersão é intencional: eficiência não mede alcance, cerco, velocidade nem
utilidade. A unidade mais eficiente (lanceiro, 19,74) fica a 1,12× do espadachim
(18,81) — dentro da tolerância de 1,35× do método; mago e catapulta compensam a
eficiência baixa com função específica (heavy e construção).

## 3. TTK das relações principais

Sem counters (coluna "plano") e com a matriz aplicada:

| Atacante → alvo | Dano/golpe | DPS efetivo | TTK |
| --- | ---: | ---: | ---: |
| Espadachim → arqueiro | 14,0 | 12,17 | 8,2 s |
| Arqueiro → espadachim | 8,0 | 7,27 | 20,6 s |
| Espadachim → arqueiro (counter 1,3×) | 18,2 | 15,83 | 6,3 s |
| Arqueiro → espadachim (counter 0,7×) | 5,6 | 5,09 | 29,5 s |
| Espadachim → espadachim | 12,0 | 10,43 | 14,4 s |
| Lanceiro → lanceiro | 13,0 | 10,83 | 12,0 s |
| Cavaleiro → cavaleiro | 17,0 | 12,14 | 15,7 s |
| Lanceiro → cavaleiro (counter 1,15×) | 12,7 | 10,54 | 18,0 s |
| Cavaleiro → lanceiro | 19,0 | 13,57 | 9,6 s |
| Mago → cavaleiro (counter 1,3×) | 28,6 | 11,92 | 15,9 s |
| Cavaleiro → mago (counter 1,3×) | 27,3 | 19,50 | 4,1 s |
| Arqueiro → cavaleiro (counter 0,7×) | 4,9 | 4,45 | 42,7 s |
| Catapulta → quartel (counter 1,8×) | 97,2 | 32,40 | 27,8 s |
| Catapulta → torre (counter 1,8×) | 93,6 | 31,20 | 22,4 s |
| Catapulta → centro do reino (counter 1,8×) | 93,6 | 31,20 | 76,9 s |

A invariante de ritmo — espadachim mata arqueiro em 8,2 s, arqueiro mata espadachim
em 20,6 s — confirma a vantagem melee contra alvo frágil sem depender de counter.

## 4. Construções

| Construção | Ouro | Madeira | Pedra | Comida | Total | Obra (s) | Pegada | HP | Arm. | Visão | Pop | Treina | Entrega |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Centro do Reino | 300 | 250 | 100 | 0 | 650 | 90 | 4 | 2400 | 8 | 13 | +10 | trabalhador | ouro, madeira, pedra, comida |
| Casa | 50 | 40 | 0 | 0 | 90 | 18 | 2 | 500 | 4 | 13 | +8 | — | — |
| Quartel | 120 | 100 | 20 | 0 | 240 | 35 | 3 | 900 | 6 | 13 | 0 | espadachim, lanceiro | — |
| Arqueria | 110 | 90 | 15 | 0 | 215 | 32 | 3 | 750 | 5 | 13 | 0 | arqueiro | — |
| Estábulo | 150 | 110 | 20 | 0 | 280 | 40 | 3 | 1000 | 6 | 13 | 0 | cavaleiro | — |
| Ferreiro | 160 | 120 | 60 | 0 | 340 | 38 | 3 | 850 | 6 | 13 | 0 | catapulta | 0 |
| Torre de Defesa | 100 | 60 | 80 | 0 | 240 | 30 | 2 | 700 | 8 | 16 | 0 | — | — |
| Templo | 140 | 80 | 40 | 0 | 260 | 36 | 3 | 800 | 5 | 13 | 0 | mago, sacerdote | — |
| Fazenda | 60 | 30 | 0 | 0 | 90 | 16 | 2 | 350 | 3 | 13 | 0 | — | — |
| Serraria | 80 | 60 | 10 | 0 | 150 | 20 | 2 | 400 | 4 | 13 | 0 | — | madeira |
| Mina | 80 | 40 | 30 | 0 | 150 | 22 | 2 | 450 | 4 | 13 | 0 | — | ouro, pedra |

- **Centro do Reino 650** é a construção mais cara por ampla margem (1,9× o
  ferreiro): perder o centro decide a partida. +10 de população, treina trabalhador
  e recebe os quatro recursos.
- **Casa 90 / +8 pop.** População é o gargalo do exército; a casa precisa ser barata
  o bastante para não competir com a primeira unidade militar.
- **Primeira unidade militar:** quartel (35 s) + espadachim (22 s) = 57 s, dentro da
  janela de 30–60 s do método. O quartel custa 240, deixando folga nos 400 de ouro
  iniciais para casa e trabalhador.
- **Torre 240, HP 700, armadura 8, visão 16.** Defesa contra cerco: catapulta leva
  22,4 s para derrubá-la, tempo para a guarnição reagir; visão maior que a unidade
  máxima (12) para cumprir papel de alerta.
- **Produção:** somente quartel, arqueria, estábulo, templo, ferreiro e centro do
  reino treinam; serraria e mina só entregam recurso (madeira / ouro+pedra), o que
  força posicionamento econômico perto de nós.

## 5. Matriz de counters

| Ataque \ Armadura | light | medium | heavy | building |
| --- | ---: | ---: | ---: | ---: |
| melee | 1,30 | 1,00 | 1,15 | 0,60 |
| pierce | 1,25 | 1,15 | 0,70 | 0,50 |
| siege | 0,60 | 0,80 | 1,00 | 1,80 |
| magic | 1,00 | 1,00 | 1,30 | 1,00 |

Relações verificadas em teste: melee forte contra light e fraco contra building;
pierce forte contra light/medium e fraco contra heavy/building; siege muito forte
contra building e fraco contra light; magic neutro exceto contra heavy (1,3×).
Nenhum multiplicador passa de 1,8×, evitando composição obrigatória.

## 6. Decisões pendentes de confirmação

1. **Contra-cavalaria do lanceiro.** A matriz é AttackType × ArmorType e não
   distingue cavalaria. O bônus atual é indireto: alcance 1,8, custo 95 e melee 1,15×
   contra heavy. Counter explícito lanceiro×cavaleiro exigiria tabela unidade×unidade
   em `GameRules` (mudança de contrato).
2. **Pegada da arqueria = 3.** O memorial não especifica; foi equiparada a quartel e
   estábulo. Se a identidade visual pedir 2, é só ajustar `footprint` e o teste não
   depende do valor.
3. **Nomes ausentes no memorial.** Fazenda/Serraria/Mina não têm nome da Horda;
   foram criados "Curral de Caça", "Serraria Tribal" e "Mina Sombria". "Fortaleza"
   (Horda) e "Castelo" (Dawn) não têm `BuildingKind` correspondente e ficaram fora.
4. **Sacerdote sem cura.** Contrato não possui campo de cura; a unidade é de dano
   baixo até a fase de suporte.
