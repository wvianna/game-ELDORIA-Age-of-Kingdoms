import { FIXED_DT, MAX_CATCHUP_TICKS } from './Configuration';

/**
 * Acumulador de tempo real → passos fixos (ADR-0001).
 * Único lugar autorizado a ler relógio de parede.
 */
export class GameLoop {
  private accumulator = 0;
  private lastTime = 0;
  private running = false;
  private paused = false;
  private speed = 1;

  /** Retorna quantos ticks devem rodar neste frame. */
  advance(nowMs: number): number {
    if (!this.running || this.paused) {
      this.lastTime = nowMs;
      return 0;
    }
    if (this.lastTime === 0) {
      this.lastTime = nowMs;
      return 0;
    }

    const elapsed = Math.min((nowMs - this.lastTime) / 1000, FIXED_DT * MAX_CATCHUP_TICKS);
    this.lastTime = nowMs;
    this.accumulator += elapsed * this.speed;

    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < MAX_CATCHUP_TICKS) {
      this.accumulator -= FIXED_DT;
      steps++;
    }
    // Sobra além do teto vira descarte, não atraso acumulado.
    if (steps === MAX_CATCHUP_TICKS) {
      this.accumulator = Math.min(this.accumulator, FIXED_DT);
    }
    return steps;
  }

  start(): void {
    this.running = true;
    this.lastTime = 0;
    this.accumulator = 0;
  }

  stop(): void {
    this.running = false;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.accumulator = 0;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  setSpeed(speed: number): void {
    this.speed = Math.max(0.25, Math.min(speed, 4));
  }

  get currentSpeed(): number {
    return this.speed;
  }
}
