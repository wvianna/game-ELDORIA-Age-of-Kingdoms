import type { UnitState } from '@/core/GameState';
import type { System, SystemContext } from './index';

/** Distância que conta como "chegou ao waypoint", em unidades de mundo. */
const WAYPOINT_EPS = 0.08;
/** Lado da célula do hash espacial de separação (≈ 2× o maior raio de unidade). */
const SEPARATION_CELL = 2;
/** Empurrão máximo por tick para não explodir posição presa em aglomerado. */
const MAX_PUSH = 0.12;

/**
 * Steer em linha reta para o waypoint; separação simples entre unidades do
 * mesmo jogador via hash espacial (O(n) médio, sem alocar array por unidade).
 * Altura não é assunto da simulação — o render aplica `heightAt`.
 */
export class MovementSystem implements System {
  readonly name = 'movement';

  update(ctx: SystemContext, dt: number): void {
    const { state } = ctx;
    const units = state.units.values();

    for (const unit of units) {
      unit.animTime += dt;
      this.followPath(unit, dt);
    }

    this.separate(ctx);
  }

  private followPath(unit: UnitState, dt: number): void {
    const path = unit.path;
    if (!path) return;

    if (unit.pathIndex >= path.length) {
      this.finishPath(unit);
      return;
    }

    const waypoint = path[unit.pathIndex];
    const dx = waypoint.x - unit.x;
    const dz = waypoint.z - unit.z;
    const distance = Math.sqrt(dx * dx + dz * dz);
    const step = unit.speed * dt;

    if (distance > 1e-6) {
      unit.facing = Math.atan2(dz, dx);
    }

    if (distance <= step || distance <= WAYPOINT_EPS) {
      unit.x = waypoint.x;
      unit.z = waypoint.z;
      unit.pathIndex += 1;
      if (unit.pathIndex >= path.length) {
        this.finishPath(unit);
      }
      return;
    }

    const inv = step / distance;
    unit.x += dx * inv;
    unit.z += dz * inv;
  }

  private finishPath(unit: UnitState): void {
    unit.path = null;
    unit.pathIndex = 0;
    if (unit.order.type === 'move') {
      unit.order = { type: 'idle' };
    }
  }

  private separate(ctx: SystemContext): void {
    const { state } = ctx;
    const units = [...state.units.values()];
    if (units.length < 2) return;

    const stride = Math.ceil((state.world.cells * state.world.cellSize) / SEPARATION_CELL) + 2;
    const buckets = new Map<number, UnitState[]>();

    for (const unit of units) {
      const key = bucketKey(unit, stride);
      const bucket = buckets.get(key);
      if (bucket) bucket.push(unit);
      else buckets.set(key, [unit]);
    }

    for (const unit of units) {
      const cx = Math.floor(unit.x / SEPARATION_CELL);
      const cz = Math.floor(unit.z / SEPARATION_CELL);
      for (let oz = -1; oz <= 1; oz++) {
        for (let ox = -1; ox <= 1; ox++) {
          const bucket = buckets.get((cz + oz) * stride + (cx + ox));
          if (!bucket) continue;
          for (const other of bucket) {
            // Processa cada par uma vez; ordem estável por id.
            if (other.id <= unit.id) continue;
            if (other.player !== unit.player) continue;
            this.pushApart(unit, other);
          }
        }
      }
    }
  }

  private pushApart(a: UnitState, b: UnitState): void {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const minDistance = a.radius + b.radius;
    const distanceSq = dx * dx + dz * dz;
    if (distanceSq >= minDistance * minDistance || distanceSq < 1e-8) return;

    const distance = Math.sqrt(distanceSq);
    const overlap = minDistance - distance;
    const push = Math.min(overlap, MAX_PUSH);
    const nx = dx / distance;
    const nz = dz / distance;
    // Só o id maior cede espaço. Empurrar os dois lados deixa separação e
    // caminhada se anularem quando duas unidades miram o mesmo waypoint em
    // sentidos opostos — o grupo trava a caminho da entrega e nunca deposita.
    b.x += nx * push;
    b.z += nz * push;
  }
}

function bucketKey(unit: UnitState, stride: number): number {
  const cx = Math.floor(unit.x / SEPARATION_CELL);
  const cz = Math.floor(unit.z / SEPARATION_CELL);
  return cz * stride + cx;
}
