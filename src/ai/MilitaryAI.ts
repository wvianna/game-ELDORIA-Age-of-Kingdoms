import type { UnitKind } from '@/core/Types';
import {
  canAffordView,
  hasPopulationRoom,
  type AIContext,
} from './Blackboard';
import type { KnownBuilding } from './perception';

interface Deficit {
  readonly kind: UnitKind;
  readonly deficit: number;
  readonly order: number;
}

/** Fila de treino respeitando composição-alvo, cap de exército e população. */
export function runMilitary(ctx: AIContext): void {
  const { view, rules, board } = ctx;
  const counts = new Map<UnitKind, number>();
  for (const unit of view.units) {
    if (unit.kind === 'worker') continue;
    counts.set(unit.kind, (counts.get(unit.kind) ?? 0) + 1);
  }
  for (const building of view.buildings) {
    for (const queued of building.trainQueue) {
      if (queued === 'worker') continue;
      counts.set(queued, (counts.get(queued) ?? 0) + 1);
    }
  }

  let total = 0;
  for (const count of counts.values()) total += count;
  if (total >= board.profile.armyCap) return;

  const deficits: Deficit[] = [];
  board.profile.composition.forEach((share, order) => {
    const target = share.weight * board.profile.armyCap;
    const current = counts.get(share.kind) ?? 0;
    deficits.push({ kind: share.kind, deficit: target - current, order });
  });
  deficits.sort((a, b) => b.deficit - a.deficit || a.order - b.order);

  for (const entry of deficits) {
    if (entry.deficit <= 0) continue;
    const building = trainingBuilding(ctx, entry.kind);
    if (!building) continue;
    if (building.trainQueue.length >= 2) continue;
    if (!canAffordView(view, rules.units[entry.kind].cost)) continue;
    if (!hasPopulationRoom(view, rules, rules.units[entry.kind].population)) continue;
    ctx.emit({ type: 'train', entities: [building.id], kind: entry.kind });
    return;
  }
}

/** Construção concluída própria que treina a unidade, com a fila mais curta. */
function trainingBuilding(ctx: AIContext, kind: UnitKind): KnownBuilding | null {
  const { view, rules } = ctx;
  let best: KnownBuilding | null = null;
  for (const building of view.buildings) {
    if (!building.complete) continue;
    const trains = rules.buildings[building.kind].trains;
    if (!trains || !trains.includes(kind)) continue;
    if (
      best === null ||
      building.trainQueue.length < best.trainQueue.length ||
      (building.trainQueue.length === best.trainQueue.length && building.id < best.id)
    ) {
      best = building;
    }
  }
  return best;
}
