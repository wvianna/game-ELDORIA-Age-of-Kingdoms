import type { BuildingKind, EntityId, PlayerId, UnitKind, Vec2 } from './Types';

/**
 * Toda intenção de jogador, IA e UI passa por aqui (AGENTS.md §5).
 * Comandos entram na fila e são aplicados no início do tick seguinte.
 */
export type CommandType =
  | 'move'
  | 'attack'
  | 'attackMove'
  | 'stop'
  | 'gather'
  | 'build'
  | 'repair'
  | 'train'
  | 'cancelTrain'
  | 'setRally'
  | 'cancelConstruction';

export interface Command {
  readonly type: CommandType;
  readonly player: PlayerId;
  /** Unidades/construções alvo do comando. */
  readonly entities: readonly EntityId[];
  readonly targetX?: number;
  readonly targetZ?: number;
  readonly targetEntity?: EntityId;
  /** Preenchido em `build` (BuildingKind) e `train` (UnitKind). */
  readonly kind?: BuildingKind | UnitKind;
  /** Tick em que o comando foi emitido; usado para prova de determinismo. */
  readonly issuedAt: number;
}

export interface CommandResult {
  readonly command: Command;
  readonly accepted: boolean;
  readonly reason?: string;
}

export function commandKey(command: Omit<Command, 'issuedAt'>): string {
  const targets = command.entities.join(',');
  const point =
    command.targetX === undefined || command.targetZ === undefined
      ? ''
      : `${command.targetX.toFixed(3)},${command.targetZ.toFixed(3)}`;
  return `${command.type}|${command.player}|${targets}|${point}|${command.targetEntity ?? ''}|${command.kind ?? ''}`;
}

/** Comandos que aceitam posição de destino no chão. */
export function isPointCommand(command: Command): command is Command & Vec2 & { targetX: number; targetZ: number } {
  return command.targetX !== undefined && command.targetZ !== undefined;
}
