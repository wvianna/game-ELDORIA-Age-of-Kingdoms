import { commandKey, type Command } from '@/core/Command';
import type { Game } from '@/core/Game';
import { SeededRandom } from '@/core/SeededRandom';
import type { PlayerId } from '@/core/Types';
import { Action, Sequence, type Node } from './BehaviorTree';
import {
  createBlackboard,
  deriveSeed,
  type AIContext,
  type Blackboard,
  type Difficulty,
  type EmitCommand,
} from './Blackboard';
import { runEconomy } from './EconomyAI';
import { runMilitary } from './MilitaryAI';
import { buildView, createNavigation, type KnownUnit } from './perception';
import { evaluateTactical, executeTactical } from './TacticalAI';

export type { Difficulty } from './Blackboard';

export interface AIController {
  readonly player: PlayerId;
  readonly difficulty: Difficulty;
  /** Chamado uma vez por tick pela camada de aplicação; a IA decide internamente a cadência. */
  update(game: Game): void;
  /** Para testes: força uma decisão sem esperar o intervalo de ticks. */
  think(game: Game): void;
}

/** Assinaturas antigas ficam na memória só até este tempo depois do cooldown. */
const COOLDOWN_SLACK_TICKS = 120;

/**
 * Fachada da IA: percepção filtrada por fog, máquina de estados tática e uma
 * behavior tree de três ramos (economia, militar, tático). Tudo que sai daqui
 * é `Command` enfileirado no `Game` — a IA não escreve no estado.
 */
class AIControllerImpl implements AIController {
  readonly player: PlayerId;
  readonly difficulty: Difficulty;

  private readonly board: Blackboard;
  private readonly tree: Node<AIContext>;

  constructor(player: PlayerId, difficulty: Difficulty) {
    this.player = player;
    this.difficulty = difficulty;
    this.board = createBlackboard(player, difficulty);
    this.tree = new Sequence<AIContext>([
      new Action<AIContext>('economy', (ctx) => {
        runEconomy(ctx);
        return 'success';
      }),
      new Action<AIContext>('military', (ctx) => {
        runMilitary(ctx);
        return 'success';
      }),
      new Action<AIContext>('tactical', (ctx) => {
        executeTactical(ctx);
        return 'success';
      }),
    ]);
  }

  update(game: Game): void {
    const tick = game.snapshot().tick;
    if (
      this.board.lastThinkTick >= 0 &&
      tick - this.board.lastThinkTick < this.board.profile.decisionIntervalTicks
    ) {
      return;
    }
    this.think(game);
  }

  think(game: Game): void {
    const snapshot = game.snapshot();
    if (!this.board.seeded) {
      this.board.rng = new SeededRandom(deriveSeed(snapshot.seed, this.player));
      this.board.seeded = true;
    }

    this.board.lastThinkTick = snapshot.tick;
    this.board.lastThinkSignatures = [];
    this.board.reservedWorkers.clear();
    this.pruneCooldowns(snapshot.tick);

    const view = buildView(snapshot, this.player);
    if (view.self.defeated) return;

    const nav = createNavigation(snapshot.world, view);
    const emit = this.makeEmit(game, snapshot.tick);
    const ctx: AIContext = {
      player: this.player,
      tick: snapshot.tick,
      rules: game.rules,
      view,
      board: this.board,
      nav,
      emit,
    };

    evaluateTactical(ctx);
    this.tree.tick(ctx);
    breakStalls(ctx);
  }

  private makeEmit(game: Game, tick: number): EmitCommand {
    return (draft) => {
      const command: Command = { ...draft, player: this.player, issuedAt: tick };
      const signature = commandKey(command);
      if (this.board.lastThinkSignatures.includes(signature)) return;

      // Cooldown por objetivo (tipo + entidades + kind), não por coordenada:
      // repetir a mesma obra/ordem com outro canto sorteado também é duplicata.
      const objective = commandObjective(command);
      const until = this.board.commandCooldowns.get(objective);
      if (until !== undefined && tick < until) return;

      this.board.commandCooldowns.set(objective, tick + this.board.profile.decisionIntervalTicks * 2);
      this.board.lastThinkSignatures.push(signature);
      game.queueCommand(command);
    };
  }

  private pruneCooldowns(tick: number): void {
    for (const [signature, until] of this.board.commandCooldowns) {
      if (until + COOLDOWN_SLACK_TICKS < tick) this.board.commandCooldowns.delete(signature);
    }
  }
}

export function createAIController(player: PlayerId, difficulty: Difficulty): AIController {
  return new AIControllerImpl(player, difficulty);
}

function commandObjective(command: Command): string {
  return `${command.type}|${command.entities.join(',')}|${command.kind ?? ''}`;
}

/**
 * Distância (em células) abaixo da qual a unidade é considerada parada entre
 * dois thinks. A separação do movimento pode anular o passo quando várias
 * unidades convergem; um destino lateral determinístico desfaz o impasse.
 */
const STALL_EPSILON = 0.35;
const STALL_THINKS = 3;
const UNSTUCK_RADII_CELLS: readonly number[] = [3, 5, 2];

function breakStalls(ctx: AIContext): void {
  const board = ctx.board;
  const seen = new Set<number>();
  for (const unit of ctx.view.units) {
    seen.add(unit.id);
    const entry = board.stalls.get(unit.id);
    if (!entry) {
      board.stalls.set(unit.id, { x: unit.x, z: unit.z, stationary: 0, shakes: 0 });
      continue;
    }
    const dx = unit.x - entry.x;
    const dz = unit.z - entry.z;
    entry.x = unit.x;
    entry.z = unit.z;
    // O construtor do think não pode ser desviado: o `move` cancelaria a obra.
    if (
      board.reservedWorkers.has(unit.id) ||
      dx * dx + dz * dz > STALL_EPSILON * STALL_EPSILON ||
      !shouldMove(unit)
    ) {
      entry.stationary = 0;
      continue;
    }
    entry.stationary += 1;
    if (entry.stationary < STALL_THINKS) continue;
    entry.stationary = 0;
    entry.shakes += 1;
    shake(ctx, unit, entry.shakes);
  }
  for (const id of board.stalls.keys()) {
    if (!seen.has(id)) board.stalls.delete(id);
  }
}

/** Coleta no nó e ataque em alcance são paradas legítimas; o resto é impasse. */
function shouldMove(unit: KnownUnit): boolean {
  if (unit.gatherPhase === 'harvest' || unit.orderType === 'attack') return false;
  return unit.orderType === 'gather' || unit.orderType === 'move' || unit.orderType === 'attackMove';
}

function shake(ctx: AIContext, unit: KnownUnit, shakes: number): void {
  const base = unit.id * 0.7 + shakes * 2.1;
  const radius = UNSTUCK_RADII_CELLS[shakes % UNSTUCK_RADII_CELLS.length] * ctx.view.cellSize;
  for (let attempt = 0; attempt < 4; attempt++) {
    const angle = base + (attempt * Math.PI) / 2;
    const cell = ctx.nav.worldToCell(
      unit.x + Math.cos(angle) * radius,
      unit.z + Math.sin(angle) * radius,
    );
    if (!ctx.nav.isWalkable(cell.cx, cell.cz)) continue;
    const point = ctx.nav.cellToWorld(cell.cx, cell.cz);
    if (!ctx.nav.findPath({ x: unit.x, z: unit.z }, point)) continue;
    ctx.emit({ type: 'move', entities: [unit.id], targetX: point.x, targetZ: point.z });
    return;
  }
}
