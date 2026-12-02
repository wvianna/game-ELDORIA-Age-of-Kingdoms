---
name: rts-simulation-core
description: "Procedimento para o núcleo RTS determinístico do ELDORIA: GameLoop de timestep fixo, armazenamento de entidades estável, buffer de comandos, grid espacial, movimento/pathfinding e fronteira de snapshot para o render. Use ao implementar ou revisar src/core, src/entities e src/systems, ou ao investigar dessincronização, ordem de iteração e custo por tick."
---

# Núcleo de simulação RTS

Objetivo: simulação determinística, headless e barata o suficiente para centenas de unidades, que o render apenas lê. Regras de camada em `AGENTS.md` §3; regras por diretório em `.github/instructions/simulation.instructions.md`.

## 1. Loop de timestep fixo

```ts
export const TICK_HZ = 20;
const TICK_MS = 1000 / TICK_HZ;

export class GameLoop {
  private acc = 0;
  private last = 0;
  constructor(private sim: Simulation, private maxCatchUp = 5) {}

  frame(now: number): void {
    if (!this.last) this.last = now;
    this.acc += now - this.last;
    this.last = now;
    let steps = 0;
    while (this.acc >= TICK_MS && steps++ < this.maxCatchUp) {
      this.sim.tick();          // 1 tick = 1/TICK_HZ s, sempre
      this.acc -= TICK_MS;
    }
    if (steps === this.maxCatchUp) this.acc = 0; // descarta atraso, não acumula dívida infinita
    const alpha = this.acc / TICK_MS;            // render interpola com alpha
    this.sim.snapshot(alpha);
  }
}
```

- `now` é `performance.now()` — só aqui, na camada de app. Sistema nenhum lê relógio.
- Passo maior que a tela: interpolar, nunca reduzir `TICK_MS` em tempo real (quebra determinismo).
- `maxCatchUp` evita espiral da morte após aba em background.

## 2. Identidade estável de entidade

Índice denso + geração; handle é número. Nunca exponha a referência do objeto.

```ts
type EntityId = number; // (index << 8) | generation
const MAX_GEN = 256;

class EntityPool<T> {
  private items: (T | null)[] = [];
  private gen = new Uint8Array(0);
  private free: number[] = [];

  spawn(make: () => T): EntityId { /* reusa slot livre ou push; retorna handle */ }
  get(id: EntityId): T | undefined { /* valida geração; retorna undefined se morto */ }
  kill(id: EntityId): void { /* zera slot, incrementa geração, empurra para free */ }
}
```

- Iterar por índice do array, não por `Map`. `Map` preserva inserção, mas ordem de remoção/inserção muda entre versões se você trocar estrutura — array + filtro de `null` é previsível.
- Entidade morta com handle antigo deve devolver `undefined`, não outro dono do slot.

## 3. Comandos: uma entrada, uma saída

```ts
type Command =
  | { t: 'move'; ids: EntityId[]; to: { x: number; z: number } }
  | { t: 'attack'; ids: EntityId[]; target: EntityId }
  | { t: 'build'; ids: EntityId[]; building: string; at: { x: number; z: number } }
  | { t: 'train'; building: EntityId; unit: string }
  | { t: 'cancel'; ids: EntityId[] };
```

- Jogador, UI e IA empilham o mesmo tipo; `GameState.enqueue(cmd)` só enfileira.
- A fila é drenada **no início do tick**, em ordem estável (player, sequência). Comando inválido é descartado com evento, não lança exceção no meio do tick.
- Nenhum sistema lê entrada de usuário nem DOM.

## 4. Determinismo — checklist verificável

| Risco | Regra |
| --- | --- |
| `Math.random()` | só `SeededRandom` injetado |
| Relógio | tempo = contador de tick |
| Ordem de iteração | arrays/índices; ordenar por `EntityId` antes de aplicar efeitos de área |
| Acúmulo de float | quantizar posição ao gravar (`Math.round(v * 1024) / 1024`) se o resultado entrar em comparação |
| Paralelismo | nenhum `Promise`/worker no meio do tick |
| Config viva | parâmetros lidos de `src/data/` uma vez na inicialização |

Teste canônico: rodar duas partidas com a mesma seed e os mesmos comandos e comparar um hash do estado (`tick`, posições quantizadas, HP, estoque). Divergiu, é bug.

## 5. Consultas espaciais

Grid uniforme de células do tamanho de ~2× o raio médio de unidade; cada tick, reinserir quem se moveu (ou marcar célula suja). Separação, alvo mais próximo e dano em área consultam o grid, não todos contra todos.

A* numa grade de navegação (custo por célula + diagonal), fila de prioridade binária, limite de expansão de nós por tick para não estourar o frame. Suavizar caminho por teste de linha de visão; não recalcular todo caminho a cada tick — invalidar quando o destino muda ou um bloco novo aparece.

## 6. Fronteira com o render

- `snapshot(alpha)` devolve dados somente-leitura (DTO/typed arrays) com posição interpolada entre tick atual e anterior.
- Render não guarda referência ao objeto de entidade e não chama método de sistema que muta estado.
- Eventos de domínio (unidade criada, construção concluída, recurso alterado) saem pelo `EventBus`, não por callback direto na UI.

## 7. Custo por tick — medir, não estimar

Ordem de grandeza aceitável: 500 unidades e 20 Hz em < 8 ms/tick no desktop de referência. Meça com soma de tempo por sistema (movimento, pathfinding, combate, economia) e reporte o pior caso, não a média.

## 8. Erros comuns que quebram o projeto

- Colocar `three` na simulação "só para usar `Vector3`": use um `Vec3` próprio ou `{x,y,z}` puro.
- Atualizar posição no `requestAnimationFrame` e no tick: movimento aparece duas vezes e deixa de ser determinístico.
- `for (const e of map.values())` removendo itens durante a iteração.
- Recalcular pathfinding de todas as unidades no mesmo tick: espalhe por tick com fila.
