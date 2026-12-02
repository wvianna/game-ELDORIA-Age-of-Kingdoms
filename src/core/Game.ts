import { DEFAULT_MAP_SIZE, DEFAULT_SEED, type MapSize } from './Configuration';
import type { GameRules } from './Definitions';
import type { Command } from './Command';
import type { DomainEvent } from './EventBus';
import { EventBus, EventQueue } from './EventBus';
import { FIXED_DT } from './Configuration';
import type { GameState, Snapshot } from './GameState';
import type { WorldData } from './WorldData';
import { GameLoop } from './GameLoop';
import { GAME_RULES } from '@/data';
import { createGameState } from '@/entities/createState';
import { createSystems, enqueueCommand, type System, type SystemContext } from '@/systems';

export interface GameOptions {
  /**
   * Mundo já gerado (ADR-0002). Quem chama gera em `src/procedural/` e injeta;
   * `core/` e `systems/` nunca importam `procedural/`.
   */
  world: WorldData;
  seed?: number;
  mapSize?: MapSize;
  humanPlayers?: number;
  rules?: GameRules;
}

/**
 * Orquestrador único da partida (ADR-0001). É a fronteira que UI e render
 * conhecem: eles enxergam `snapshot()` e `queueCommand()`, nunca os sistemas.
 */
export class Game {
  readonly state: GameState;
  readonly rules: GameRules;
  readonly bus: EventBus;

  private readonly events = new EventQueue();
  private readonly systems: System[];
  private readonly loop = new GameLoop();
  private readonly ctx: SystemContext;

  constructor(options: GameOptions) {
    const rules = options.rules ?? GAME_RULES;
    this.rules = rules;
    this.bus = new EventBus();
    this.state = createGameState({
      seed: options.seed ?? options.world.seed ?? DEFAULT_SEED,
      mapSize: options.mapSize ?? DEFAULT_MAP_SIZE,
      rules,
      world: options.world,
      humanPlayers: options.humanPlayers ?? 1,
    });
    this.systems = createSystems();
    this.ctx = { state: this.state, events: this.events, bus: this.bus, rules };
    this.loop.start();
  }

  /** Snapshot somente-leitura; é o que render e UI consomem. */
  snapshot(): Snapshot {
    return this.state;
  }

  /** Recebe o comando sem `issuedAt`: o tick de emissão é carimbado aqui. */
  queueCommand(command: Omit<Command, 'issuedAt'>): void {
    enqueueCommand(this.state, { ...command, issuedAt: this.state.tick });
  }

  /** Avança a simulação até `nowMs` executando zero ou mais ticks fixos. */
  advance(nowMs: number): number {
    const steps = this.loop.advance(nowMs);
    for (let i = 0; i < steps; i++) {
      this.step();
    }
    return steps;
  }

  /** Executa exatamente um tick. Usado por testes e por scripts de IA. */
  step(): void {
    for (const system of this.systems) {
      system.update(this.ctx, FIXED_DT);
    }
    this.state.tick += 1;
    this.events.push({ type: 'tick', tick: this.state.tick });
    this.events.drain(this.bus);
  }

  on<K extends DomainEvent['type']>(
    type: K,
    handler: (event: Extract<DomainEvent, { type: K }>) => void,
  ): () => void {
    return this.bus.on(type, handler);
  }

  setPaused(paused: boolean): void {
    this.loop.setPaused(paused);
  }

  get paused(): boolean {
    return this.loop.isPaused;
  }

  setSpeed(speed: number): void {
    this.loop.setSpeed(speed);
  }

  get speed(): number {
    return this.loop.currentSpeed;
  }
}
