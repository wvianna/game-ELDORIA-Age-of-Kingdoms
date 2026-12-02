import type { FogState, Snapshot, UnitState } from '@/core/GameState';
import type { BuildingKind, EntityId, PlayerId, UnitKind, Vec2 } from '@/core/Types';
import type { ResourceKind, WorldData } from '@/core/WorldData';
import { NavigationGrid } from '@/systems/NavigationGrid';

/** Cópia somente-leitura de uma unidade conhecida pela facção. */
export interface KnownUnit {
  readonly id: EntityId;
  readonly player: PlayerId;
  readonly kind: UnitKind;
  readonly x: number;
  readonly z: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly orderType: 'idle' | 'move' | 'attackMove' | 'attack' | 'gather' | 'build' | 'repair' | 'hold';
  readonly gatherKind: ResourceKind | null;
  /** Nó que a ordem `gather` referencia; nulo fora da coleta. */
  readonly gatherNode: EntityId | null;
  /** Fase do ciclo de coleta; `harvest` significa parado de propósito no nó. */
  readonly gatherPhase: 'toNode' | 'harvest' | 'toDropOff' | null;
}

export interface KnownBuilding {
  readonly id: EntityId;
  readonly player: PlayerId;
  readonly kind: BuildingKind;
  readonly x: number;
  readonly z: number;
  readonly cellX: number;
  readonly cellZ: number;
  readonly footprint: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly complete: boolean;
  readonly trainQueue: readonly UnitKind[];
}

export interface KnownResource {
  readonly id: EntityId;
  readonly kind: ResourceKind;
  readonly x: number;
  readonly z: number;
  readonly remaining: number;
}

/** Estado do próprio jogador, copiado para a IA não tocar em `PlayerState`. */
export interface PlayerView {
  readonly gold: number;
  readonly wood: number;
  readonly stone: number;
  readonly food: number;
  readonly population: number;
  readonly populationCap: number;
  readonly defeated: boolean;
}

/**
 * Visão filtrada por fog of war: é a única porta de entrada da IA para o estado
 * do mundo. Inimigos só entram aqui quando a célula está `visible === 2`;
 * recursos só quando `explored > 0`.
 */
export interface FactionView {
  readonly player: PlayerId;
  readonly tick: number;
  readonly seed: number;
  readonly mapSize: number;
  readonly cellSize: number;
  readonly self: PlayerView;
  readonly units: readonly KnownUnit[];
  readonly buildings: readonly KnownBuilding[];
  readonly enemies: readonly KnownUnit[];
  readonly enemyBuildings: readonly KnownBuilding[];
  readonly resources: readonly KnownResource[];
  isExplored(cx: number, cz: number): boolean;
  isVisible(cx: number, cz: number): boolean;
}

export function buildView(snapshot: Snapshot, player: PlayerId): FactionView {
  const selfState = snapshot.players.find((candidate) => candidate.id === player);
  if (!selfState) {
    throw new Error(`AI: jogador ${player} não existe no snapshot`);
  }
  const playerIndex = snapshot.players.indexOf(selfState);
  const fog: FogState | undefined = snapshot.fog[playerIndex];
  const cells = snapshot.world.cells;
  const cellSize = snapshot.world.cellSize;

  const inBounds = (cx: number, cz: number): boolean =>
    cx >= 0 && cz >= 0 && cx < cells && cz < cells;
  const indexOf = (cx: number, cz: number): number => cz * cells + cx;

  const isExplored = (cx: number, cz: number): boolean =>
    inBounds(cx, cz) && (fog?.explored[indexOf(cx, cz)] ?? 0) > 0;
  const isVisible = (cx: number, cz: number): boolean =>
    inBounds(cx, cz) && (fog?.visible[indexOf(cx, cz)] ?? 0) === 2;

  const cellOf = (x: number, z: number): { cx: number; cz: number } => ({
    cx: clamp(Math.floor(x / cellSize), 0, cells - 1),
    cz: clamp(Math.floor(z / cellSize), 0, cells - 1),
  });
  const isPointVisible = (x: number, z: number): boolean => {
    const cell = cellOf(x, z);
    return isVisible(cell.cx, cell.cz);
  };
  const isPointExplored = (x: number, z: number): boolean => {
    const cell = cellOf(x, z);
    return isExplored(cell.cx, cell.cz);
  };

  const units: KnownUnit[] = [];
  const enemies: KnownUnit[] = [];
  for (const unit of snapshot.units.values()) {
    const known = toKnownUnit(unit, snapshot);
    if (unit.player === player) {
      units.push(known);
    } else if (isPointVisible(unit.x, unit.z)) {
      enemies.push(known);
    }
  }

  const buildings: KnownBuilding[] = [];
  const enemyBuildings: KnownBuilding[] = [];
  for (const building of snapshot.buildings.values()) {
    const known: KnownBuilding = {
      id: building.id,
      player: building.player,
      kind: building.kind,
      x: building.x,
      z: building.z,
      cellX: building.cellX,
      cellZ: building.cellZ,
      footprint: building.footprint,
      hp: building.hp,
      maxHp: building.maxHp,
      complete: building.complete,
      trainQueue: building.trainQueue.map((item) => item.kind),
    };
    if (building.player === player) {
      buildings.push(known);
    } else if (isPointVisible(building.x, building.z)) {
      enemyBuildings.push(known);
    }
  }

  const resources: KnownResource[] = [];
  for (const node of snapshot.resourceNodes.values()) {
    if (!isPointExplored(node.x, node.z)) continue;
    resources.push({ id: node.id, kind: node.kind, x: node.x, z: node.z, remaining: node.remaining });
  }

  return {
    player,
    tick: snapshot.tick,
    seed: snapshot.seed,
    mapSize: cells,
    cellSize,
    self: {
      gold: selfState.gold,
      wood: selfState.wood,
      stone: selfState.stone,
      food: selfState.food,
      population: selfState.population,
      populationCap: selfState.populationCap,
      defeated: selfState.defeated,
    },
    units: units.sort(byId),
    buildings: buildings.sort(byId),
    enemies: enemies.sort(byId),
    enemyBuildings: enemyBuildings.sort(byId),
    resources: resources.sort(byId),
    isExplored,
    isVisible,
  };
}

/**
 * Grid próprio da IA. Parte do mundo (terreno) e bloqueia footprints conhecidos
 * — inclusive inimigos visíveis — para o planejamento de obra não colidir com
 * nada que a facção saiba que existe.
 */
export function createNavigation(world: WorldData, view: FactionView): NavigationGrid {
  const nav = new NavigationGrid(world);
  for (const building of [...view.buildings, ...view.enemyBuildings]) {
    for (let cz = building.cellZ; cz < building.cellZ + building.footprint; cz++) {
      for (let cx = building.cellX; cx < building.cellX + building.footprint; cx++) {
        nav.setBlocked(cx, cz, true);
      }
    }
  }
  return nav;
}

function toKnownUnit(unit: UnitState, snapshot: Snapshot): KnownUnit {
  let gatherKind: ResourceKind | null = null;
  let gatherNode: EntityId | null = null;
  let gatherPhase: 'toNode' | 'harvest' | 'toDropOff' | null = null;
  if (unit.order.type === 'gather') {
    gatherKind = snapshot.resourceNodes.get(unit.order.node)?.kind ?? null;
    gatherNode = unit.order.node;
    gatherPhase = unit.order.phase;
  }
  return {
    id: unit.id,
    player: unit.player,
    kind: unit.kind,
    x: unit.x,
    z: unit.z,
    hp: unit.hp,
    maxHp: unit.maxHp,
    orderType: unit.order.type,
    gatherKind,
    gatherNode,
    gatherPhase,
  };
}

function byId(a: { id: EntityId }, b: { id: EntityId }): number {
  return a.id - b.id;
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** Distância ao quadrado entre dois pontos de mundo. */
export function distanceSq(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return dx * dx + dz * dz;
}
