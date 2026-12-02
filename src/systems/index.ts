import type { GameRules } from '@/core/Definitions';
import type { GameState } from '@/core/GameState';
import type { EventBus, EventQueue } from '@/core/EventBus';
import { CommandSystem } from './CommandSystem';
import { PopulationSystem } from './PopulationSystem';
import { GatherSystem } from './GatherSystem';
import { ConstructionSystem } from './ConstructionSystem';
import { TrainingSystem } from './TrainingSystem';
import { CombatSystem } from './CombatSystem';
import { MovementSystem } from './MovementSystem';
import { FogSystem } from './FogSystem';
import { VictorySystem } from './VictorySystem';

export { enqueueCommand, pendingCommandCount } from './CommandSystem';

export interface SystemContext {
  readonly state: GameState;
  readonly events: EventQueue;
  readonly bus: EventBus;
  readonly rules: GameRules;
}

export interface System {
  readonly name: string;
  update(ctx: SystemContext, dt: number): void;
}

/**
 * Ordem determinística dos sistemas (ADR-0001). Justificativa:
 * 1. command      — drena e valida comandos antes de qualquer leitura do tick;
 * 2. population   — recalcula teto/população antes de decisões de treino;
 * 3. gather       — economia (ordens de coleta/entrega) antes de usar recursos;
 * 4. construction — progresso de obra antes de liberar prédios para treino;
 * 5. training     — spawna unidades já com população contabilizada no tick;
 * 6. combat       — resolve dano/morte antes do deslocamento;
 * 7. movement     — último a mover posição, então o snapshot fecha o tick;
 * 8. fog          — visibilidade derivada das posições finais do tick;
 * 9. victory      — derrota/vitória observa o estado já estabilizado.
 */
export function createSystems(): System[] {
  return [
    new CommandSystem(),
    new PopulationSystem(),
    new GatherSystem(),
    new ConstructionSystem(),
    new TrainingSystem(),
    new CombatSystem(),
    new MovementSystem(),
    new FogSystem(),
    new VictorySystem(),
  ];
}
