import type { BuildingKind, EntityId, PlayerId, UnitKind } from './Types';
import type { ResourceKind } from './WorldData';

/** Eventos de domínio: nenhum módulo importa estado de outro diretamente (AGENTS.md §5). */
export type DomainEvent =
  | { readonly type: 'entitySpawned'; readonly entity: EntityId; readonly player: PlayerId }
  | { readonly type: 'entityDied'; readonly entity: EntityId; readonly player: PlayerId }
  | { readonly type: 'unitTrained'; readonly entity: EntityId; readonly kind: UnitKind; readonly player: PlayerId }
  | { readonly type: 'buildingComplete'; readonly entity: EntityId; readonly kind: BuildingKind }
  | { readonly type: 'buildingCancelled'; readonly entity: EntityId }
  | { readonly type: 'resourcesChanged'; readonly player: PlayerId; readonly kind: ResourceKind; readonly delta: number }
  | { readonly type: 'attackLanded'; readonly attacker: EntityId; readonly target: EntityId; readonly damage: number }
  | { readonly type: 'commandRejected'; readonly player: PlayerId; readonly reason: string }
  | { readonly type: 'playerDefeated'; readonly player: PlayerId }
  | { readonly type: 'tick'; readonly tick: number };

type Handler<T> = (event: T) => void;

/**
 * Barramento síncrono e determinístico: handlers são chamados na ordem de registro,
 * sem Promises nem timers, para não introduzir não-determinismo na simulação.
 */
export class EventBus {
  private readonly handlers = new Map<DomainEvent['type'], Set<Handler<DomainEvent>>>();

  on<K extends DomainEvent['type']>(
    type: K,
    handler: Handler<Extract<DomainEvent, { type: K }>>,
  ): () => void {
    let set = this.handlers.get(type);
    if (!set) {
      set = new Set();
      this.handlers.set(type, set);
    }
    const entry = handler as Handler<DomainEvent>;
    set.add(entry);
    return () => set?.delete(entry);
  }

  emit(event: DomainEvent): void {
    const set = this.handlers.get(event.type);
    if (!set) return;
    for (const handler of set) {
      handler(event);
    }
  }

  clear(): void {
    this.handlers.clear();
  }
}

/** Fila de eventos do tick: drenada no fim de cada passo, fora da iteração de sistemas. */
export class EventQueue {
  private events: DomainEvent[] = [];

  push(event: DomainEvent): void {
    this.events.push(event);
  }

  drain(into: EventBus): void {
    const batch = this.events;
    this.events = [];
    for (const event of batch) {
      into.emit(event);
    }
  }
}
