---
name: rts-balance-tuning
description: "Método numérico para balancear unidades, construções e economia do ELDORIA: TTK, DPS, HP efetivo, eficiência por custo, curva de retorno econômico, matriz de counters e invariantes verificáveis por teste. Use ao definir ou revisar custos e atributos do game-designer, ou ao investigar facção dominante e unidade que ganha de todas."
---

# Balanceamento numérico de RTS

Parâmetros vivem em `src/data/`; este é o método para escolhê-los e para provar que não quebraram.

## 1. Métricas que se comparam

| Métrica | Fórmula | Para que serve |
| --- | --- | --- |
| DPS | `dano / intervalo` (com armadura: `dano * (1 - red) / intervalo`) | Poder ofensivo contínuo |
| HP efetivo (EHP) | `hp / (1 - red)` | Sobrevivência real |
| TTK | `alvoEHP / atacanteDPS` | Ritmo de combate |
| Eficiência de custo | `(DPS * EHP) / custoTotal` | Comparar unidades de preço diferente |
| Eficiência de suprimento | `(DPS * EHP) / pop` | Teto do exército |
| Retorno econômico | `custo / taxaDeColeta` | Quanto tempo o investimento leva para se pagar |

`custoTotal` inclui recurso **e** tempo de construção/produção valorizado (ex.: 1 s de fila ≈ taxa de coleta perdida).

## 2. Alvos de ritmo (ponto de partida, não dogma)

- Infantaria básica x infantaria básica: TTK 8–15 s. Abaixo de 6 s o jogador não reage; acima de 20 s a luta arrasta.
- Unidade de cerco: TTK contra construção 15–30 s; contra unidade, fraca de propósito.
- Vantagem de unidade à distância sobre corpo a corpo: 10–20% de eficiência, compensada por fragilidade.
- Primeira unidade treinável em 30–60 s a partir do início de partida. Menos que isso remove decisão; mais que isso entedia.
- Nenhuma unidade acima de ~1,35× a mediana de eficiência no seu papel sem um custo/pop que justifique.

## 3. Matriz de counters em dados, não em `if`

```json
{
  "spearman": { "vs": { "archer": 1.5, "cavalry": 0.6, "swordsman": 1.0 } },
  "archer":  { "vs": { "spearman": 0.7, "cavalry": 1.4, "swordsman": 0.8 } }
}
```

Multiplicador aplicado no cálculo de dano, uma vez. Counter implementado como `if (atacante === 'spearman' && alvo === 'cavalry')` espalha regra por três sistemas e quebra quando entra facção nova.

## 4. Progressão: aditivo, com teto

- Upgrades somam percentual ao valor base, não multiplicam entre si. `dano = base * (1 + somaDosUpgrades)`; multiplicativo composto explode (três upgrades de +20% viram +72%).
- Teto por linha de upgrade (ex.: +60% no ataque de infantaria) validado em teste.
- Custo do upgrade deve ter retorno em N unidades: se o jogador nunca treina o suficiente para pagar, o upgrade é decorativo.

## 5. Curva econômica

- Saturação de trabalhador por nó de recurso: além de K trabalhadores, o ganho marginal é ~0. Descubra K e torne visível na UI (ou o jogador empilha à toa).
- Expansão deve ser atrativa mas arriscada: recurso por segundo da base nova > custo de defesa dela.
- Custo de oportunidade explícito: exército × economia. Se um sempre vence, o custo de um dos dois está errado.

## 6. Tabela única, gerada a partir dos dados

Nunca mantenha uma planilha paralela à mão: ela diverge. Gere a tabela de balanceamento a partir de `src/data/` (script de teste que lê os dados e imprime/valida), e versione o resultado no documento de design.

O que o teste automatizado deve afirmar:

```ts
it('no unit exceeds the role median efficiency by 35%', () => {
  for (const role of roles) {
    const median = medianEfficiency(unitsIn(role));
    for (const u of unitsIn(role)) {
      expect(efficiency(u)).toBeLessThanOrEqual(median * 1.35);
    }
  }
});

it('every counter matchup has an inverse within tolerance', () => {
  // se A tem 1.5 contra B, B deve ter <= 0.75 contra A
});
```

Invariantes que valem teste: TTK dentro da faixa por papel; nenhum custo negativo ou zero; nenhuma unidade com DPS 0 no papel de dano; soma de upgrades dentro do teto; retorno econômico finito.

## 7. Como ajustar sem perder o fio

1. Mude **uma** variável por vez e registre ao lado do valor antigo no documento de design.
2. Recalcule as métricas derivadas (TTK, eficiência) — não confie na intuição.
3. Verifique os invariantes.
4. Só então valide em partida simulada (IA contra IA, seed fixa) e compare duração média e taxa de vitória por facção.
5. Ganho de 5% em eficiência raramente é perceptível; procure ordens de grandeza, não ruído.

## 8. Erros clássicos

| Erro | Efeito |
| --- | --- |
| Comparar unidades de custo diferente por DPS puro | Unidade cara sempre "perde" no papel |
| Ignorar tempo de produção | Unidade forte e lenta domina partidas longas |
| Buffar dano e nerfar HP na mesma iteração | Não se sabe qual mudança causou o efeito |
| Counter > 2× | Composição única vira obrigatória |
| Balancear por média, ignorando o pior caso | Uma composição domina e a média esconde |
| Números duplicados em teste e em `src/data/` | Teste passa com dado velho |
