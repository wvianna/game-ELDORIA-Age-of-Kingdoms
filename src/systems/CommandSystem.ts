import { isPointCommand, type Command } from '@/core/Command';
import type { GameRules } from '@/core/Definitions';
import type { BuildingState, GameState, UnitState } from '@/core/GameState';
import type { BuildingKind, UnitKind, Vec2 } from '@/core/Types';
import { tryStartConstruction, cancelConstruction } from './ConstructionSystem';
import { tryStartTraining, cancelTraining } from './TrainingSystem';
import type { System, SystemContext } from './index';

/**
 * Fila de comandos por `GameState`. Fica fora do estado para não alterar o
 * contrato de `src/core/`; o WeakMap garante isolamento entre partidas e
 * descarte quando o estado é coletado. Ordem de inserção = ordem de aplicação.
 */
const commandQueues = new WeakMap<GameState, Command[]>();

export function enqueueCommand(state: GameState, command: Command): void {
  let queue = commandQueues.get(state);
  if (!queue) {
    queue = [];
    commandQueues.set(state, queue);
  }
  queue.push(command);
}

export function pendingCommandCount(state: GameState): number {
  return commandQueues.get(state)?.length ?? 0;
}

/**
 * Drena a fila no início do tick, valida dono/tipo e aplica. Comando inválido
 * emite `commandRejected` e não muta estado (tudo-ou-nada por comando).
 */
export class CommandSystem implements System {
  readonly name = 'command';

  update(ctx: SystemContext): void {
    const queue = commandQueues.get(ctx.state);
    if (!queue || queue.length === 0) return;

    const batch = queue.splice(0, queue.length);
    for (const command of batch) {
      this.apply(ctx, command);
    }
  }

  private apply(ctx: SystemContext, command: Command): void {
    const { state, rules } = ctx;
    const player = state.players.find((candidate) => candidate.id === command.player);
    if (!player) {
      this.reject(ctx, command, 'jogador inexistente');
      return;
    }

    switch (command.type) {
      case 'move':
        this.orderMove(ctx, command, 'move');
        return;
      case 'attackMove':
        this.orderMove(ctx, command, 'attackMove');
        return;
      case 'attack':
        this.orderAttack(ctx, command);
        return;
      case 'stop':
        this.orderStop(ctx, command);
        return;
      case 'gather':
        this.orderGather(ctx, command);
        return;
      case 'build':
        this.orderBuild(ctx, command);
        return;
      case 'cancelConstruction':
        this.cancelConstruction(ctx, command);
        return;
      case 'train':
        this.orderTrain(ctx, command);
        return;
      case 'cancelTrain':
        this.orderCancelTrain(ctx, command);
        return;
      case 'setRally':
        this.orderSetRally(ctx, command);
        return;
      case 'repair':
        // Reparo ainda não implementado nesta fase.
        this.reject(ctx, command, 'reparo não implementado');
        return;
      default:
        this.reject(ctx, command, 'comando desconhecido');
        return;
    }
  }

  private orderMove(ctx: SystemContext, command: Command, type: 'move' | 'attackMove'): void {
    if (!isPointCommand(command)) {
      this.reject(ctx, command, 'destino ausente');
      return;
    }
    const units = collectUnits(ctx, command);
    if (!units) {
      this.reject(ctx, command, 'entidade inválida');
      return;
    }
    const goal: Vec2 = { x: command.targetX, z: command.targetZ };
    for (const unit of units) {
      unit.order = { type, x: goal.x, z: goal.z };
      unit.path = ctx.state.navigation.findPath({ x: unit.x, z: unit.z }, goal);
      unit.pathIndex = 0;
    }
  }

  private orderAttack(ctx: SystemContext, command: Command): void {
    const { state } = ctx;
    if (command.targetEntity === undefined) {
      this.reject(ctx, command, 'alvo ausente');
      return;
    }
    const targetId = command.targetEntity;
    const target = state.units.get(targetId) ?? state.buildings.get(targetId);
    if (!target || target.player === command.player) {
      this.reject(ctx, command, 'alvo inválido');
      return;
    }
    const units = collectUnits(ctx, command);
    if (!units) {
      this.reject(ctx, command, 'entidade inválida');
      return;
    }
    for (const unit of units) {
      unit.order = { type: 'attack', target: targetId };
      unit.path = null;
      unit.pathIndex = 0;
    }
  }

  private orderStop(ctx: SystemContext, command: Command): void {
    const units = collectUnits(ctx, command);
    if (!units) {
      this.reject(ctx, command, 'entidade inválida');
      return;
    }
    for (const unit of units) {
      unit.order = { type: 'idle' };
      unit.path = null;
      unit.pathIndex = 0;
    }
  }

  private orderGather(ctx: SystemContext, command: Command): void {
    const { state, rules } = ctx;
    if (command.targetEntity === undefined) {
      this.reject(ctx, command, 'nó ausente');
      return;
    }
    const nodeId = command.targetEntity;
    const node = state.resourceNodes.get(nodeId);
    if (!node) {
      this.reject(ctx, command, 'nó inexistente');
      return;
    }
    const units = collectUnits(ctx, command);
    if (!units) {
      this.reject(ctx, command, 'entidade inválida');
      return;
    }
    for (const unit of units) {
      if (!rules.units[unit.kind].canGather) {
        this.reject(ctx, command, 'unidade não coleta');
        return;
      }
    }
    for (const unit of units) {
      unit.order = { type: 'gather', node: node.id, phase: 'toNode' };
      unit.path = state.navigation.findPath({ x: unit.x, z: unit.z }, { x: node.x, z: node.z });
      unit.pathIndex = 0;
    }
  }

  private orderBuild(ctx: SystemContext, command: Command): void {
    if (!isPointCommand(command)) {
      this.reject(ctx, command, 'destino ausente');
      return;
    }
    if (!isBuildingKind(ctx.rules, command.kind)) {
      this.reject(ctx, command, 'tipo de construção inválido');
      return;
    }
    const units = collectUnits(ctx, command);
    if (!units) {
      this.reject(ctx, command, 'entidade inválida');
      return;
    }
    const result = tryStartConstruction(
      ctx,
      command.player,
      units.map((unit) => unit.id),
      command.kind,
      command.targetX,
      command.targetZ,
    );
    if (!result.ok) {
      this.reject(ctx, command, result.reason ?? 'construção rejeitada');
    }
  }

  private cancelConstruction(ctx: SystemContext, command: Command): void {
    const buildings = collectBuildings(ctx, command);
    if (!buildings) {
      this.reject(ctx, command, 'construção inválida');
      return;
    }
    for (const building of buildings) {
      const result = cancelConstruction(ctx, command.player, building.id);
      if (!result.ok) {
        this.reject(ctx, command, result.reason ?? 'cancelamento rejeitado');
        return;
      }
    }
  }

  private orderTrain(ctx: SystemContext, command: Command): void {
    if (!isUnitKind(ctx.rules, command.kind)) {
      this.reject(ctx, command, 'tipo de unidade inválido');
      return;
    }
    const buildings = collectBuildings(ctx, command);
    if (!buildings) {
      this.reject(ctx, command, 'construção inválida');
      return;
    }
    for (const building of buildings) {
      const result = tryStartTraining(ctx, command.player, building.id, command.kind);
      if (!result.ok) {
        this.reject(ctx, command, result.reason ?? 'treino rejeitado');
        return;
      }
    }
  }

  private orderCancelTrain(ctx: SystemContext, command: Command): void {
    const buildings = collectBuildings(ctx, command);
    if (!buildings) {
      this.reject(ctx, command, 'construção inválida');
      return;
    }
    for (const building of buildings) {
      const result = cancelTraining(ctx, command.player, building.id);
      if (!result.ok) {
        this.reject(ctx, command, result.reason ?? 'cancelamento rejeitado');
        return;
      }
    }
  }

  private orderSetRally(ctx: SystemContext, command: Command): void {
    if (!isPointCommand(command)) {
      this.reject(ctx, command, 'ponto de reunião ausente');
      return;
    }
    const buildings = collectBuildings(ctx, command);
    if (!buildings) {
      this.reject(ctx, command, 'construção inválida');
      return;
    }
    for (const building of buildings) {
      building.rallyX = command.targetX;
      building.rallyZ = command.targetZ;
    }
  }

  private reject(ctx: SystemContext, command: Command, reason: string): void {
    ctx.events.push({ type: 'commandRejected', player: command.player, reason });
  }
}

function collectUnits(ctx: SystemContext, command: Command): UnitState[] | null {
  if (command.entities.length === 0) return null;
  const units: UnitState[] = [];
  for (const id of command.entities) {
    const unit = ctx.state.units.get(id);
    if (!unit || unit.player !== command.player) return null;
    units.push(unit);
  }
  return units;
}

function collectBuildings(ctx: SystemContext, command: Command): BuildingState[] | null {
  if (command.entities.length === 0) return null;
  const buildings: BuildingState[] = [];
  for (const id of command.entities) {
    const building = ctx.state.buildings.get(id);
    if (!building || building.player !== command.player) return null;
    buildings.push(building);
  }
  return buildings;
}

function isBuildingKind(rules: GameRules, kind: BuildingKind | UnitKind | undefined): kind is BuildingKind {
  return kind !== undefined && Object.prototype.hasOwnProperty.call(rules.buildings, kind);
}

function isUnitKind(rules: GameRules, kind: BuildingKind | UnitKind | undefined): kind is UnitKind {
  return kind !== undefined && Object.prototype.hasOwnProperty.call(rules.units, kind);
}
