import type { GameRules } from '@/core/Definitions';
import type { BuildingState, GameState, UnitState } from '@/core/GameState';
import type { BuildingKind, EntityId, PlayerId, UnitKind, Vec2 } from '@/core/Types';

/**
 * Helpers de criação/remoção de entidade. Não implementam regra de jogo: só
 * alocam id estável (crescente, determinístico) e mantêm o grid de navegação
 * sincronizado com o footprint das construções.
 */

export function createUnit(
  state: GameState,
  rules: GameRules,
  player: PlayerId,
  kind: UnitKind,
  x: number,
  z: number,
): UnitState {
  const def = rules.units[kind];
  const id = state.nextEntityId++;
  const unit: UnitState = {
    id,
    player,
    kind,
    x,
    z,
    facing: 0,
    hp: def.hp,
    maxHp: def.hp,
    order: { type: 'idle' },
    path: null,
    pathIndex: 0,
    cooldown: 0,
    carry: null,
    animTime: 0,
    radius: def.radius,
    speed: def.speed,
  };
  state.units.set(id, unit);
  return unit;
}

export function createBuilding(
  state: GameState,
  rules: GameRules,
  player: PlayerId,
  kind: BuildingKind,
  cellX: number,
  cellZ: number,
  complete: boolean,
): BuildingState {
  const def = rules.buildings[kind];
  const nav = state.navigation;
  const footprint = def.footprint;
  const id = state.nextEntityId++;
  const x = (cellX + footprint / 2) * nav.cellSize;
  const z = (cellZ + footprint / 2) * nav.cellSize;

  const building: BuildingState = {
    id,
    player,
    kind,
    cellX,
    cellZ,
    footprint,
    x,
    z,
    hp: def.hp,
    maxHp: def.hp,
    progress: complete ? 1 : 0,
    complete,
    trainQueue: [],
    rallyX: x,
    rallyZ: z,
  };

  // Construção bloqueia o footprint — inclusive depois de concluída.
  for (let cz = cellZ; cz < cellZ + footprint; cz++) {
    for (let cx = cellX; cx < cellX + footprint; cx++) {
      nav.setBlocked(cx, cz, true);
    }
  }

  state.buildings.set(id, building);
  return building;
}

export function removeUnit(state: GameState, id: EntityId): boolean {
  return state.units.delete(id);
}

export function removeBuilding(state: GameState, id: EntityId): boolean {
  const building = state.buildings.get(id);
  if (!building) return false;
  const nav = state.navigation;
  for (let cz = building.cellZ; cz < building.cellZ + building.footprint; cz++) {
    for (let cx = building.cellX; cx < building.cellX + building.footprint; cx++) {
      nav.setBlocked(cx, cz, false);
    }
  }
  return state.buildings.delete(id);
}

/**
 * Primeira célula andável fora do footprint, em anéis crescentes e leitura
 * linha a linha: determinístico. Usada para saída de unidade treinada e para
 * ponto de aproximação quando a construção é alvo.
 */
export function findSpawnCell(state: GameState, building: BuildingState): Vec2 {
  const nav = state.navigation;
  const { cellX, cellZ, footprint } = building;
  const maxRing = 8;
  for (let ring = 1; ring <= maxRing; ring++) {
    const x0 = cellX - ring;
    const z0 = cellZ - ring;
    const x1 = cellX + footprint + ring - 1;
    const z1 = cellZ + footprint + ring - 1;
    for (let cz = z0; cz <= z1; cz++) {
      for (let cx = x0; cx <= x1; cx++) {
        const onRing = cx === x0 || cx === x1 || cz === z0 || cz === z1;
        if (!onRing) continue;
        if (nav.isWalkable(cx, cz)) {
          return nav.cellToWorld(cx, cz);
        }
      }
    }
  }
  return { x: building.x, z: building.z };
}
