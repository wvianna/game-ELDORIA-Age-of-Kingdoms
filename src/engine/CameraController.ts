/**
 * Câmera RTS: pan por WASD/setas, zoom por wheel, rotação arrastando com botão
 * do meio, limites de mapa e suavização exponencial. Sem Vue e sem alocação por
 * frame — vetores temporários são campos da classe (memorial §16).
 */
import { PerspectiveCamera, Vector3 } from 'three';
import { heightAt, type WorldData } from '@/core/WorldData';

export interface CameraControllerOptions {
  camera: PerspectiveCamera;
  domElement: HTMLElement;
  world: WorldData;
}

const MIN_DISTANCE = 18;
const MAX_DISTANCE = 170;
const MIN_PITCH = 0.34;
const MAX_PITCH = 1.28;
const EDGE_MARGIN = 6;

const CONTROL_KEYS = new Set([
  'w',
  'a',
  's',
  'd',
  'arrowup',
  'arrowdown',
  'arrowleft',
  'arrowright',
]);

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export class CameraController {
  readonly target = new Vector3();

  private readonly desiredTarget = new Vector3();
  private readonly offset = new Vector3();
  private readonly keys = new Set<string>();
  private readonly camera: PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private readonly world: WorldData;
  private readonly worldSize: number;
  private readonly minX: number;
  private readonly maxX: number;

  private yaw = Math.PI * 0.25;
  private pitch = 0.92;
  private distance = 78;
  private desiredDistance = 78;
  private dragging = false;
  private pointerX = 0;
  private pointerY = 0;

  constructor(options: CameraControllerOptions) {
    this.camera = options.camera;
    this.domElement = options.domElement;
    this.world = options.world;
    this.worldSize = options.world.cells * options.world.cellSize;
    this.minX = Math.min(EDGE_MARGIN, this.worldSize * 0.5);
    this.maxX = Math.max(this.worldSize - EDGE_MARGIN, this.worldSize * 0.5);

    const center = this.worldSize * 0.5;
    this.target.set(center, heightAt(this.world, center, center), center);
    this.desiredTarget.copy(this.target);

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this.domElement.addEventListener('wheel', this.onWheel, { passive: false });
    this.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.domElement.addEventListener('pointermove', this.onPointerMove);
    this.domElement.addEventListener('pointerup', this.onPointerUp);
    this.domElement.addEventListener('pointercancel', this.onPointerUp);

    this.applyToCamera();
  }

  /** Raio aproximado da área visível no chão: dimensiona a câmera de sombra. */
  get viewRadius(): number {
    return this.distance * 0.85;
  }

  /** Centraliza o alvo em uma posição de mundo (minimapa, grupo, espaço). */
  focus(x: number, z: number, snap = false): void {
    this.desiredTarget.x = clamp(x, this.minX, this.maxX);
    this.desiredTarget.z = clamp(z, this.minX, this.maxX);
    if (!snap) return;
    this.target.copy(this.desiredTarget);
    this.target.y = heightAt(this.world, this.target.x, this.target.z);
    this.applyToCamera();
  }

  update(deltaSeconds: number): void {
    const dt = Math.max(0, Math.min(deltaSeconds, 0.1));

    let forward = 0;
    let strafe = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) forward += 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) forward -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) strafe += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) strafe -= 1;

    if (forward !== 0 || strafe !== 0) {
      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      const step = this.distance * 1.15 * dt;
      this.desiredTarget.x = clamp(this.desiredTarget.x + (-sin * forward + cos * strafe) * step, this.minX, this.maxX);
      this.desiredTarget.z = clamp(this.desiredTarget.z + (-cos * forward - sin * strafe) * step, this.minX, this.maxX);
    }

    const damp = 1 - Math.exp(-9 * dt);
    this.target.x += (this.desiredTarget.x - this.target.x) * damp;
    this.target.z += (this.desiredTarget.z - this.target.z) * damp;
    const ground = heightAt(this.world, this.target.x, this.target.z);
    this.target.y += (ground - this.target.y) * damp;

    this.distance += (this.desiredDistance - this.distance) * (1 - Math.exp(-7 * dt));

    this.applyToCamera();
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.domElement.removeEventListener('wheel', this.onWheel);
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.domElement.removeEventListener('pointercancel', this.onPointerUp);
    this.keys.clear();
  }

  private applyToCamera(): void {
    const cosPitch = Math.cos(this.pitch);
    this.offset.set(
      Math.sin(this.yaw) * cosPitch,
      Math.sin(this.pitch),
      Math.cos(this.yaw) * cosPitch,
    );
    this.camera.position.copy(this.target).addScaledVector(this.offset, this.distance);

    // Não deixa a câmera atravessar a colina atrás do alvo.
    const floor = heightAt(this.world, this.camera.position.x, this.camera.position.z) + 2.5;
    if (this.camera.position.y < floor) {
      this.camera.position.y = floor;
    }
    this.camera.lookAt(this.target);
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    const key = event.key.toLowerCase();
    if (!CONTROL_KEYS.has(key)) return;
    event.preventDefault();
    this.keys.add(key);
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.key.toLowerCase());
  };

  private readonly onBlur = (): void => {
    this.keys.clear();
    this.dragging = false;
  };

  private readonly onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    this.desiredDistance = clamp(
      this.desiredDistance * Math.exp(event.deltaY * 0.0012),
      MIN_DISTANCE,
      MAX_DISTANCE,
    );
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 1) return;
    event.preventDefault();
    this.dragging = true;
    this.pointerX = event.clientX;
    this.pointerY = event.clientY;
    this.domElement.setPointerCapture(event.pointerId);
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (!this.dragging) return;
    const dx = event.clientX - this.pointerX;
    const dy = event.clientY - this.pointerY;
    this.pointerX = event.clientX;
    this.pointerY = event.clientY;
    this.yaw -= dx * 0.005;
    this.pitch = clamp(this.pitch + dy * 0.004, MIN_PITCH, MAX_PITCH);
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (event.button !== 1) return;
    this.dragging = false;
    if (this.domElement.hasPointerCapture(event.pointerId)) {
      this.domElement.releasePointerCapture(event.pointerId);
    }
  };
}
