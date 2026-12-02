/**
 * A* puro sobre uma máscara de andabilidade. Sem estado entre chamadas — o grid
 * de navegação é quem guarda os bloqueios (ADR-0002).
 *
 * Determinismo: a fila de prioridade desempata por índice de célula crescente,
 * nunca por inserção nem por aleatoriedade. Mesma entrada produz o mesmo caminho.
 */

export interface WalkabilityGrid {
  readonly width: number;
  readonly height: number;
  isWalkable(cx: number, cz: number): boolean;
}

const DIAGONAL_COST = Math.SQRT2;

/** Ordem fixa de vizinhança: ortogonais antes das diagonais. */
const NEIGHBORS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/** Min-heap binário de índices; prioridade lida de `key` (menor primeiro, empate por índice). */
class MinHeap {
  private readonly heap: number[] = [];

  constructor(private readonly key: Float64Array) {}

  get size(): number {
    return this.heap.length;
  }

  push(value: number): void {
    this.heap.push(value);
    this.siftUp(this.heap.length - 1);
  }

  pop(): number {
    const top = this.heap[0];
    const last = this.heap.pop() as number;
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this.siftDown(0);
    }
    return top;
  }

  private less(a: number, b: number): boolean {
    const ka = this.key[a];
    const kb = this.key[b];
    if (ka !== kb) return ka < kb;
    return a < b;
  }

  private siftUp(start: number): void {
    let i = start;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.less(this.heap[i], this.heap[parent])) break;
      const tmp = this.heap[i];
      this.heap[i] = this.heap[parent];
      this.heap[parent] = tmp;
      i = parent;
    }
  }

  private siftDown(start: number): void {
    let i = start;
    const n = this.heap.length;
    for (;;) {
      const left = i * 2 + 1;
      const right = left + 1;
      let smallest = i;
      if (left < n && this.less(this.heap[left], this.heap[smallest])) smallest = left;
      if (right < n && this.less(this.heap[right], this.heap[smallest])) smallest = right;
      if (smallest === i) break;
      const tmp = this.heap[i];
      this.heap[i] = this.heap[smallest];
      this.heap[smallest] = tmp;
      i = smallest;
    }
  }
}

/** Heurística octile: admissível para 8 vizinhos com custo 1 e √2. */
function octile(ax: number, az: number): number {
  const dx = ax < 0 ? -ax : ax;
  const dz = az < 0 ? -az : az;
  const min = dx < dz ? dx : dz;
  const max = dx < dz ? dz : dx;
  return max + (DIAGONAL_COST - 1) * min;
}

/**
 * Caminho de células (`cz * width + cx`), excluindo a origem.
 * Retorna `[]` quando origem e destino coincidem e `null` quando inalcançável
 * ou quando o destino não é andável.
 */
export function findCellPath(
  grid: WalkabilityGrid,
  fromCell: number,
  toCell: number,
): number[] | null {
  const width = grid.width;
  const height = grid.height;
  const total = width * height;
  if (fromCell < 0 || fromCell >= total || toCell < 0 || toCell >= total) return null;

  const targetX = toCell % width;
  const targetZ = (toCell - targetX) / width;
  if (!grid.isWalkable(targetX, targetZ)) return null;
  if (fromCell === toCell) return [];

  const startX = fromCell % width;
  const startZ = (fromCell - startX) / width;

  const gScore = new Float64Array(total).fill(Infinity);
  const fScore = new Float64Array(total).fill(Infinity);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const open = new MinHeap(fScore);

  gScore[fromCell] = 0;
  fScore[fromCell] = octile(targetX - startX, targetZ - startZ);
  open.push(fromCell);

  let reached = false;
  while (open.size > 0) {
    const current = open.pop();
    if (closed[current]) continue;
    if (current === toCell) {
      reached = true;
      break;
    }
    closed[current] = 1;

    const cx = current % width;
    const cz = (current - cx) / width;

    for (const [dx, dz] of NEIGHBORS) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= width || nz >= height) continue;
      const next = nz * width + nx;
      if (closed[next]) continue;
      if (!grid.isWalkable(nx, nz)) continue;

      const diagonal = dx !== 0 && dz !== 0;
      // Sem cortar quina: as duas ortogonais que formam a diagonal precisam estar livres.
      if (diagonal && (!grid.isWalkable(cx + dx, cz) || !grid.isWalkable(cx, cz + dz))) {
        continue;
      }

      const stepCost = diagonal ? DIAGONAL_COST : 1;
      const tentative = gScore[current] + stepCost;
      if (tentative < gScore[next]) {
        gScore[next] = tentative;
        cameFrom[next] = current;
        fScore[next] = tentative + octile(targetX - nx, targetZ - nz);
        open.push(next);
      }
    }
  }

  if (!reached) return null;

  const path: number[] = [];
  let node = toCell;
  while (node !== -1 && node !== fromCell) {
    path.push(node);
    node = cameFrom[node];
  }
  if (node !== fromCell) return null;
  path.reverse();
  return path;
}
