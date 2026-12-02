import type { BuildingKind, EntityId, FactionId, PlayerId, UnitKind, Vec2 } from './Types';
import type { ResourceKind, WorldData } from './WorldData';

/**
 * Contrato do grid de navegação: a simulação depende desta interface, a
 * implementação (A*, obstáculos dinâmicos) fica em `src/systems/`.
 */
export interface NavigationGrid {
  readonly width: number;
  readonly height: number;
  readonly cellSize: number;
  isWalkable(cx: number, cz: number): boolean;
  setBlocked(cx: number, cz: number, blocked: boolean): void;
  worldToCell(x: number, z: number): { cx: number; cz: number };
  cellToWorld(cx: number, cz: number): Vec2;
  /** Caminho em waypoints de mundo, excluindo a origem; `null` se inalcançável. */
  findPath(from: Vec2, to: Vec2): Vec2[] | null;
  /** Caminho por células lógicas (índices `cz * width + cx`), usado pela IA. */
  findCellPath(fromCell: number, toCell: number): number[] | null;
}

export type UnitOrder =
  | { readonly type: 'idle' }
  | { readonly type: 'move'; readonly x: number; readonly z: number }
  | { readonly type: 'attackMove'; readonly x: number; readonly z: number }
  | { readonly type: 'attack'; target: EntityId }
  | { readonly type: 'gather'; readonly node: EntityId; readonly phase: 'toNode' | 'harvest' | 'toDropOff' }
  | { readonly type: 'build'; readonly building: EntityId }
  | { readonly type: 'repair'; readonly building: EntityId }
  | { readonly type: 'hold' };

export interface CarryLoad {
  readonly kind: ResourceKind;
  amount: number;
}

export interface UnitState {
  readonly id: EntityId;
  readonly player: PlayerId;
  readonly kind: UnitKind;
  x: number;
  z: number;
  facing: number;
  hp: number;
  readonly maxHp: number;
  order: UnitOrder;
  path: Vec2[] | null;
  pathIndex: number;
  /** Segundos restantes até o próximo ataque. */
  cooldown: number;
  carry: CarryLoad | null;
  /** Contador de animação compartilhado com o render (não afeta regra). */
  animTime: number;
  readonly radius: number;
  readonly speed: number;
}

export interface TrainQueueItem {
  readonly kind: UnitKind;
  remaining: number;
  readonly total: number;
}

export interface BuildingState {
  readonly id: EntityId;
  readonly player: PlayerId;
  readonly kind: BuildingKind;
  /** Célula superior esquerda do footprint. */
  readonly cellX: number;
  readonly cellZ: number;
  readonly footprint: number;
  x: number;
  z: number;
  hp: number;
  readonly maxHp: number;
  /** 0 a 1; 1 = concluída. */
  progress: number;
  complete: boolean;
  trainQueue: TrainQueueItem[];
  rallyX: number;
  rallyZ: number;
}

export interface ResourceNodeState {
  readonly id: EntityId;
  readonly kind: ResourceKind;
  readonly x: number;
  readonly z: number;
  remaining: number;
  readonly initial: number;
}

export interface PlayerState {
  readonly id: PlayerId;
  readonly faction: FactionId;
  readonly isHuman: boolean;
  gold: number;
  wood: number;
  stone: number;
  food: number;
  population: number;
  populationCap: number;
  defeated: boolean;
}

export interface FogState {
  /** 0 = nunca visto, 1 = explorado, 2 = visível agora. */
  readonly explored: Uint8Array;
  readonly visible: Uint8Array;
}

/** Visão somente-leitura consumida pelo render e pela UI. */
export interface Snapshot {
  readonly tick: number;
  readonly seed: number;
  readonly world: WorldData;
  readonly players: readonly PlayerState[];
  readonly units: ReadonlyMap<EntityId, UnitState>;
  readonly buildings: ReadonlyMap<EntityId, BuildingState>;
  readonly resourceNodes: ReadonlyMap<EntityId, ResourceNodeState>;
  readonly fog: readonly FogState[];
  readonly mapSize: number;
  readonly gameOver: GameOverState | null;
}

export interface GameOverState {
  readonly winner: PlayerId;
  readonly tick: number;
}

export interface GameState extends Snapshot {
  readonly navigation: NavigationGrid;
  units: Map<EntityId, UnitState>;
  buildings: Map<EntityId, BuildingState>;
  resourceNodes: Map<EntityId, ResourceNodeState>;
  players: PlayerState[];
  fog: FogState[];
  tick: number;
  nextEntityId: number;
  gameOver: GameOverState | null;
}

export type ResourceTotals = Record<ResourceKind, number>;

export function resourcesOf(player: PlayerState): ResourceTotals {
  return { gold: player.gold, wood: player.wood, stone: player.stone, food: player.food };
}

export function canAfford(player: PlayerState, cost: ResourceTotals): boolean {
  return (
    player.gold >= cost.gold &&
    player.wood >= cost.wood &&
    player.stone >= cost.stone &&
    player.food >= cost.food
  );
}

export function spend(player: PlayerState, cost: ResourceTotals): void {
  player.gold -= cost.gold;
  player.wood -= cost.wood;
  player.stone -= cost.stone;
  player.food -= cost.food;
}

export function refund(player: PlayerState, cost: ResourceTotals): void {
  player.gold += cost.gold;
  player.wood += cost.wood;
  player.stone += cost.stone;
  player.food += cost.food;
}
