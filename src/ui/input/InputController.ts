import type { GameRules } from '@/core/Definitions';
import type { BuildingState, ResourceNodeState, Snapshot, UnitState } from '@/core/GameState';
import type { EntityId, PlayerId } from '@/core/Types';
import { heightAt } from '@/core/WorldData';
import type { CommandDraft, InteractionMode } from '@/ui/stores/gameStore';
import {
  boundsContain,
  groundBoundsFromScreen,
  nearestEntity,
  screenToGround,
  selectionBoxFromPoints,
  type GroundPoint,
  type PickCamera,
  type ScreenBox,
} from './picking';

/**
 * Entrada do mundo: seleção por clique/caixa, clique direito contextual,
 * atalhos e grupos. Só emite `CommandDraft`; nunca escreve na simulação.
 *
 * WASD/zoom/rotação continuam com o `CameraController`; este controller não
 * chama `preventDefault` nessas teclas.
 */

const DRAG_THRESHOLD_PX = 4;
const UNIT_CLICK_TOLERANCE = 0.8;
const BUILDING_CLICK_TOLERANCE = 0.6;
const NODE_CLICK_TOLERANCE = 1.2;

export interface InputControllerOptions {
  /** Canvas do mundo (área de jogo), não o canvas do minimapa. */
  readonly canvas: HTMLElement;
  readonly camera: PickCamera;
  readonly rules: GameRules;
  readonly getSnapshot: () => Snapshot | null;
  readonly getSelection: () => readonly EntityId[];
  readonly setSelection: (ids: readonly EntityId[], additive?: boolean) => void;
  readonly getInteraction: () => InteractionMode | null;
  readonly setInteraction: (mode: InteractionMode | null) => void;
  readonly onCommand: (command: CommandDraft) => void;
  /** Pedido de câmera (espaço/minimapa); o host aplica no `CameraController`. */
  readonly onFocusGround: (point: GroundPoint) => void;
  readonly onTogglePause: () => void;
  readonly onToggleMinimap: () => void;
  readonly onSelectionBox?: (box: ScreenBox | null) => void;
  readonly onError?: (message: string) => void;
  readonly assignGroup?: (group: number) => void;
  readonly selectGroup?: (group: number) => void;
}

interface PressState {
  readonly pointerId: number;
  readonly x: number;
  readonly y: number;
  readonly shift: boolean;
  dragging: boolean;
}

export class InputController {
  private readonly options: InputControllerOptions;
  private press: PressState | null = null;
  private box: ScreenBox | null = null;
  private lastCursor = '';
  private disposed = false;

  constructor(options: InputControllerOptions) {
    this.options = options;
    const canvas = options.canvas;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
    this.refreshCursor();
  }

  /** Reaplica o cursor após o painel armar/desarmar um modo. */
  refreshCursor(): void {
    const canvas = this.options.canvas;
    const cursor = this.options.getInteraction() ? 'crosshair' : '';
    if (cursor === this.lastCursor) return;
    this.lastCursor = cursor;
    canvas.style.cursor = cursor;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const canvas = this.options.canvas;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('pointercancel', this.onPointerUp);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
    this.options.onSelectionBox?.(null);
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    this.press = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      shift: event.shiftKey,
      dragging: false,
    };
    try {
      this.options.canvas.setPointerCapture(event.pointerId);
    } catch {
      // jsdom e navegadores sem captura: o pointerup ainda chega ao canvas.
    }
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    const press = this.press;
    if (!press) {
      this.refreshCursor();
      return;
    }
    const box = selectionBoxFromPoints(press.x, press.y, event.clientX, event.clientY);
    if (!press.dragging && Math.max(box.width, box.height) < DRAG_THRESHOLD_PX) {
      return;
    }
    press.dragging = true;
    this.box = box;
    this.options.onSelectionBox?.(box);
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    const press = this.press;
    if (!press || press.pointerId !== event.pointerId) return;
    this.press = null;
    try {
      if (this.options.canvas.hasPointerCapture(event.pointerId)) {
        this.options.canvas.releasePointerCapture(event.pointerId);
      }
    } catch {
      // sem captura ativa
    }

    const box = this.box;
    this.box = null;
    this.options.onSelectionBox?.(null);

    if (press.dragging && box) {
      this.selectInBox(box, press.shift);
      return;
    }
    this.handleLeftClick(event.clientX, event.clientY, press.shift);
  };

  private readonly onContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
    this.options.setInteraction(null);
    this.refreshCursor();
    this.handleRightClick(event.clientX, event.clientY, event.shiftKey);
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat || isFormTarget(event.target)) return;
    const key = event.key.toLowerCase();

    if (key === 'escape') {
      if (this.options.getInteraction()) {
        this.options.setInteraction(null);
        this.refreshCursor();
      } else {
        this.options.onTogglePause();
      }
      return;
    }
    if (key === 'p') {
      this.options.onTogglePause();
      return;
    }
    if (key === 'm') {
      this.options.onToggleMinimap();
      return;
    }
    if (key === ' ') {
      if (isButton(event.target)) return;
      event.preventDefault();
      this.focusSelection();
      return;
    }
    if (key === 'a') {
      const current = this.options.getInteraction();
      const next: InteractionMode | null = current?.type === 'attackMove' ? null : { type: 'attackMove' };
      this.options.setInteraction(next);
      this.refreshCursor();
      return;
    }
    if (key === 's') {
      this.stopSelection();
      return;
    }
    if (key === 'delete') {
      this.cancelSelection();
      return;
    }
    if (/^[1-9]$/.test(key)) {
      const group = Number(key);
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) this.options.assignGroup?.(group);
      else this.options.selectGroup?.(group);
    }
  };

  private handleLeftClick(clientX: number, clientY: number, shift: boolean): void {
    const snapshot = this.options.getSnapshot();
    if (!snapshot) return;
    const point = this.groundAt(clientX, clientY);
    if (!point) return;

    const mode = this.options.getInteraction();
    if (mode) {
      this.runMode(snapshot, point, mode);
      return;
    }

    const unit = this.pickUnit(snapshot, point);
    const target = unit ?? this.pickBuilding(snapshot, point);
    if (target) {
      this.options.setSelection([target.id], shift);
    } else if (!shift) {
      this.options.setSelection([]);
    }
  }

  private handleRightClick(clientX: number, clientY: number, shift: boolean): void {
    const snapshot = this.options.getSnapshot();
    if (!snapshot) return;
    const player = humanPlayerId(snapshot);
    if (player === null) return;
    const point = this.groundAt(clientX, clientY);
    if (!point) return;

    if (this.attackEnemyAt(snapshot, point)) return;

    const unit = this.pickUnit(snapshot, point);
    if (unit) {
      this.issue('move', this.ownUnits(snapshot, player).map((owned) => owned.id), {
        targetX: unit.x,
        targetZ: unit.z,
      });
      return;
    }

    const building = this.pickBuilding(snapshot, point);
    if (building) {
      if (!building.complete) {
        this.options.onError?.('Retomar obra e reparo ainda não existem no contrato de comandos.');
        return;
      }
      this.issue('move', this.ownUnits(snapshot, player).map((owned) => owned.id), {
        targetX: building.x,
        targetZ: building.z,
      });
      return;
    }

    const node = this.pickNode(snapshot, point);
    if (node) {
      this.gather(node, snapshot, player);
      return;
    }

    this.issue(shift ? 'attackMove' : 'move', this.ownUnits(snapshot, player).map((owned) => owned.id), {
      targetX: point.x,
      targetZ: point.z,
    });
  }

  private runMode(snapshot: Snapshot, point: GroundPoint, mode: InteractionMode): void {
    const player = humanPlayerId(snapshot);
    if (player === null) return;

    switch (mode.type) {
      case 'move': {
        if (!this.attackEnemyAt(snapshot, point)) {
          this.issue('move', this.ownUnits(snapshot, player).map((unit) => unit.id), {
            targetX: point.x,
            targetZ: point.z,
          });
        }
        this.clearMode();
        return;
      }
      case 'attack':
      case 'attackMove': {
        if (!this.attackEnemyAt(snapshot, point)) {
          this.issue('attackMove', this.ownUnits(snapshot, player).map((unit) => unit.id), {
            targetX: point.x,
            targetZ: point.z,
          });
        }
        this.clearMode();
        return;
      }
      case 'gather': {
        const node = this.pickNode(snapshot, point);
        if (!node) {
          this.options.onError?.('Selecione um nó de recurso para coletar.');
          return;
        }
        this.gather(node, snapshot, player);
        this.clearMode();
        return;
      }
      case 'build': {
        const workers = this.ownUnits(snapshot, player).filter(
          (unit) => this.options.rules.units[unit.kind].canBuild,
        );
        if (workers.length === 0) {
          this.options.onError?.('Nenhum trabalhador selecionado para construir.');
          this.clearMode();
          return;
        }
        this.issue('build', workers.map((unit) => unit.id), {
          targetX: point.x,
          targetZ: point.z,
          kind: mode.kind,
        });
        this.clearMode();
        return;
      }
      default:
        this.clearMode();
    }
  }
  private selectInBox(box: ScreenBox, additive: boolean): void {
    const snapshot = this.options.getSnapshot();
    if (!snapshot) return;
    const player = humanPlayerId(snapshot);
    if (player === null) return;

    const rect = this.options.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const bounds = groundBoundsFromScreen(
      { left: box.x, top: box.y, width: box.width, height: box.height },
      this.options.camera,
      (x, z) => heightAt(snapshot.world, x, z),
    );
    if (!bounds) return;

    const ids: EntityId[] = [];
    for (const unit of snapshot.units.values()) {
      if (unit.player !== player) continue;
      if (boundsContain(bounds, unit, unit.radius)) ids.push(unit.id);
    }
    this.options.setSelection(ids, additive);
  }

  private attackEnemyAt(snapshot: Snapshot, point: GroundPoint): boolean {
    const player = humanPlayerId(snapshot);
    if (player === null) return false;
    const unit = this.pickUnit(snapshot, point);
    if (unit && unit.player !== player) {
      this.attack(unit.id, snapshot, player);
      return true;
    }
    const building = this.pickBuilding(snapshot, point);
    if (building && building.player !== player) {
      this.attack(building.id, snapshot, player);
      return true;
    }
    return false;
  }

  private attack(targetEntity: EntityId, snapshot: Snapshot, player: PlayerId): void {
    this.issue('attack', this.ownUnits(snapshot, player).map((unit) => unit.id), { targetEntity });
  }

  private gather(node: ResourceNodeState, snapshot: Snapshot, player: PlayerId): void {
    const workers = this.ownUnits(snapshot, player).filter(
      (unit) => this.options.rules.units[unit.kind].canGather,
    );
    if (workers.length === 0) {
      this.options.onError?.('Nenhum trabalhador selecionado para coletar.');
      return;
    }
    this.issue('gather', workers.map((unit) => unit.id), { targetEntity: node.id });
  }

  private stopSelection(): void {
    const snapshot = this.options.getSnapshot();
    if (!snapshot) return;
    const player = humanPlayerId(snapshot);
    if (player === null) return;
    this.issue('stop', this.ownUnits(snapshot, player).map((unit) => unit.id));
  }

  /** Delete: cancela obra em andamento; sem obra, cancela treino; sem fila, para. */
  private cancelSelection(): void {
    const snapshot = this.options.getSnapshot();
    if (!snapshot) return;
    const player = humanPlayerId(snapshot);
    if (player === null) return;

    const buildings = this.ownBuildings(snapshot, player);
    const unfinished = buildings.filter((building) => !building.complete);
    if (unfinished.length > 0) {
      this.issue('cancelConstruction', unfinished.map((building) => building.id));
      return;
    }
    const queued = buildings.filter((building) => building.trainQueue.length > 0);
    if (queued.length > 0) {
      this.issue('cancelTrain', queued.map((building) => building.id));
      return;
    }
    this.issue('stop', this.ownUnits(snapshot, player).map((unit) => unit.id));
  }

  private focusSelection(): void {
    const snapshot = this.options.getSnapshot();
    if (!snapshot) return;
    let x = 0;
    let z = 0;
    let count = 0;
    for (const id of this.options.getSelection()) {
      const entity = snapshot.units.get(id) ?? snapshot.buildings.get(id);
      if (!entity) continue;
      x += entity.x;
      z += entity.z;
      count += 1;
    }
    if (count === 0) return;
    this.options.onFocusGround({ x: x / count, z: z / count });
  }

  private issue(
    type: CommandDraft['type'],
    entities: readonly EntityId[],
    extra: Partial<Omit<CommandDraft, 'type' | 'player' | 'entities'>> = {},
  ): void {
    const snapshot = this.options.getSnapshot();
    if (!snapshot || entities.length === 0) return;
    const player = humanPlayerId(snapshot);
    if (player === null) return;
    this.options.onCommand({
      type,
      player,
      entities: [...entities].sort((a, b) => a - b),
      ...extra,
    });
  }

  private ownUnits(snapshot: Snapshot, player: PlayerId): UnitState[] {
    const ids = this.options.getSelection();
    const out: UnitState[] = [];
    for (const id of ids) {
      const unit = snapshot.units.get(id);
      if (unit && unit.player === player) out.push(unit);
    }
    return out;
  }

  private ownBuildings(snapshot: Snapshot, player: PlayerId): BuildingState[] {
    const ids = this.options.getSelection();
    const out: BuildingState[] = [];
    for (const id of ids) {
      const building = snapshot.buildings.get(id);
      if (building && building.player === player) out.push(building);
    }
    return out;
  }

  private pickUnit(snapshot: Snapshot, point: GroundPoint): UnitState | null {
    return nearestEntity(point, snapshot.units.values(), (unit) => unit.radius, UNIT_CLICK_TOLERANCE);
  }

  private pickBuilding(snapshot: Snapshot, point: GroundPoint): BuildingState | null {
    const cellSize = snapshot.world.cellSize;
    return nearestEntity(
      point,
      snapshot.buildings.values(),
      (building) => (building.footprint * cellSize) / 2,
      BUILDING_CLICK_TOLERANCE,
    );
  }

  private pickNode(snapshot: Snapshot, point: GroundPoint): ResourceNodeState | null {
    return nearestEntity(point, snapshot.resourceNodes.values(), () => 1.2, NODE_CLICK_TOLERANCE);
  }

  private groundAt(clientX: number, clientY: number): GroundPoint | null {
    const rect = this.options.canvas.getBoundingClientRect();
    const world = this.options.getSnapshot()?.world;
    return screenToGround(
      clientX,
      clientY,
      { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
      this.options.camera,
      world ? (x, z) => heightAt(world, x, z) : undefined,
    );
  }

  private clearMode(): void {
    this.options.setInteraction(null);
    this.refreshCursor();
  }
}

function humanPlayerId(snapshot: Snapshot): PlayerId | null {
  const human = snapshot.players.find((player) => player.isHuman);
  return human ? human.id : null;
}

function isFormTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.isContentEditable
  );
}

function isButton(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.tagName === 'BUTTON';
}
