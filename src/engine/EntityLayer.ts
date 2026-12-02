/**
 * Camada de render de entidades: unidades, construções, nós de recurso,
 * anéis de seleção e barras de vida/progresso.
 *
 * Orçamento: um `InstancedMesh` por (kind, faction) criado sob demanda; nada é
 * alocado por frame além das entradas de cache de entidades novas. Matrizes só
 * são reenviadas quando posição/rotação/escala realmente mudam. A caminhada é
 * deformação barata no vertex shader usando `UnitState.animTime` como fase —
 * nenhuma animação de CPU por osso (memorial §17 e §20).
 */
import {
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  RingGeometry,
  ShaderMaterial,
} from 'three';
import type { BufferGeometry } from 'three';
import type { GameRules } from '@/core/Definitions';
import type { BuildingState, FogState, Snapshot, UnitState } from '@/core/GameState';
import type { BuildingKind, EntityId, FactionId, UnitKind } from '@/core/Types';
import { heightAt, type ResourceKind, type WorldData } from '@/core/WorldData';
import { createBuildingModel, createResourceModel, createUnitModel } from '@/world/UnitModels';

export interface EntityLayer {
  readonly group: Group;
  /** Sincroniza instâncias, seleção e barras. Não escreve no snapshot. */
  sync(snapshot: Snapshot, selected: readonly EntityId[], fogPlayer: number): void;
  dispose(): void;
}

/** Transformação observada no cache: só reenviamos matriz quando algo muda. */
export interface InstanceTransform {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly facing: number;
  readonly scaleY: number;
  readonly slot: number;
}

export function needsMatrixUpdate(
  previous: InstanceTransform | undefined,
  x: number,
  y: number,
  z: number,
  facing: number,
  scaleY: number,
  slot: number,
  epsilon = 1e-4,
): boolean {
  if (!previous) return true;
  return (
    previous.slot !== slot ||
    Math.abs(previous.x - x) > epsilon ||
    Math.abs(previous.y - y) > epsilon ||
    Math.abs(previous.z - z) > epsilon ||
    Math.abs(previous.facing - facing) > epsilon ||
    Math.abs(previous.scaleY - scaleY) > epsilon
  );
}

/** Fase de animação por instância: idle não reenvia o atributo. */
export interface InstanceAnimation {
  readonly animTime: number;
  readonly moving: boolean;
  readonly slot: number;
}

export function needsAnimationUpdate(
  previous: InstanceAnimation | undefined,
  animTime: number,
  moving: boolean,
  slot: number,
): boolean {
  if (!previous) return true;
  if (previous.slot !== slot) return true;
  if (previous.moving !== moving) return true;
  return moving && Math.abs(previous.animTime - animTime) > 1e-5;
}

const UNIT_CAPACITY = 220;
const BUILDING_CAPACITY = 64;
const RESOURCE_CAPACITY = 384;
const BAR_CAPACITY = 320;
const RING_CAPACITY = 64;
const BAR_HEIGHT = 0.14;
const RING_COLOR = 0xd6e34a;

/** Índices numéricos evitam concatenar string de chave dentro do sync. */
const UNIT_KIND_INDEX: Readonly<Record<UnitKind, number>> = {
  worker: 0,
  swordsman: 1,
  archer: 2,
  spearman: 3,
  knight: 4,
  mage: 5,
  priest: 6,
  catapult: 7,
};

const BUILDING_KIND_INDEX: Readonly<Record<BuildingKind, number>> = {
  townhall: 0,
  house: 1,
  barracks: 2,
  archery: 3,
  stable: 4,
  forge: 5,
  tower: 6,
  temple: 7,
  farm: 8,
  lumbermill: 9,
  mine: 10,
};

const FACTION_INDEX: Readonly<Record<FactionId, number>> = { dawn: 0, horde: 1 };
const RESOURCE_INDEX: Readonly<Record<ResourceKind, number>> = { gold: 0, wood: 1, stone: 2, food: 3 };

function shaderColor(hex: number): Color {
  // O shader de UI escreve direto no framebuffer, sem o chunk de color space.
  const color = new Color(hex);
  color.convertLinearToSRGB();
  return color;
}

const BAR_GREEN = shaderColor(0x62d24a);
const BAR_YELLOW = shaderColor(0xe3c341);
const BAR_RED = shaderColor(0xd84a3a);
const BAR_AMBER = shaderColor(0xe39a3a);

function healthColor(ratio: number): Color {
  if (ratio > 0.55) return BAR_GREEN;
  if (ratio > 0.28) return BAR_YELLOW;
  return BAR_RED;
}

/**
 * Deformação de caminhada barata: a parte alta do modelo balança e o conjunto
 * dá um pulo curto; `aAnim.y` é 0 quando a unidade está parada, então o custo
 * visual de idle é nulo. Funciona com `instanceMatrix`, sem osso.
 */
function applyWalkAnimation(material: MeshStandardMaterial): void {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 aAnim;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float walkPhase = aAnim.x * 8.0 + instanceMatrix[3].x * 0.71 + instanceMatrix[3].z * 0.43;
          float walkAmp = aAnim.y;
          float bodyMask = smoothstep(0.08, 0.85, transformed.y);
          transformed.x += sin(walkPhase) * 0.075 * bodyMask * walkAmp;
          transformed.z += cos(walkPhase * 0.7) * 0.05 * bodyMask * walkAmp;
          transformed.y += abs(sin(walkPhase * 2.0)) * 0.022 * walkAmp;
        #endif`,
      );
  };
  material.customProgramCacheKey = () => 'eldoria-entity-walk';
}

const BAR_VERTEX = /* glsl */ `
attribute vec2 aBar;
attribute float aFill;
attribute vec3 aBarColor;
varying vec2 vUv;
varying float vFill;
varying vec3 vColor;

void main() {
  vUv = uv;
  vFill = aFill;
  vColor = aBarColor;

  #ifdef USE_INSTANCING
    vec4 center = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  #else
    vec4 center = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  #endif
  center.xy += position.xy * aBar;
  gl_Position = projectionMatrix * center;
}
`;

const BAR_FRAGMENT = /* glsl */ `
varying vec2 vUv;
varying float vFill;
varying vec3 vColor;

void main() {
  float inside = step(0.02, vUv.x) * step(vUv.x, 0.98) * step(0.1, vUv.y) * step(vUv.y, 0.9);
  vec3 background = vec3(0.07, 0.055, 0.045);
  vec3 fill = vColor * (0.9 + 0.1 * step(0.5, vUv.y));
  vec3 color = mix(background, fill, step(vUv.x, vFill));
  color = mix(vec3(0.015), color, inside);
  gl_FragColor = vec4(color, 1.0);
}
`;

interface EntityCombo {
  readonly mesh: InstancedMesh;
  readonly geometry: BufferGeometry;
  readonly anim: InstancedBufferAttribute | null;
  readonly height: number;
  readonly width: number;
  used: number;
  wroteMatrix: boolean;
  wroteAnim: boolean;
}

interface ResourceCombo {
  readonly mesh: InstancedMesh;
  used: number;
  wrote: boolean;
}

interface EntityCache {
  x: number;
  y: number;
  z: number;
  facing: number;
  scaleY: number;
  slot: number;
  animTime: number;
  moving: boolean;
  generation: number;
}

function fogStateAt(
  fog: FogState | undefined,
  x: number,
  z: number,
  cells: number,
  cellSize: number,
): number {
  if (!fog) return 2;
  const cx = Math.min(cells - 1, Math.max(0, Math.floor(x / cellSize)));
  const cz = Math.min(cells - 1, Math.max(0, Math.floor(z / cellSize)));
  const index = cz * cells + cx;
  if (fog.visible[index] === 2) return 2;
  return fog.explored[index] >= 1 ? 1 : 0;
}

export function createEntityLayer(world: WorldData, rules: GameRules): EntityLayer {
  const group = new Group();

  const unitMaterial = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.06,
    flatShading: true,
  });
  applyWalkAnimation(unitMaterial);

  const staticMaterial = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.04,
    flatShading: true,
  });

  const unitCombos = new Map<number, EntityCombo>();
  const buildingCombos = new Map<number, EntityCombo>();
  const resourceCombos = new Map<number, ResourceCombo>();

  const barWidths = new Float32Array(BAR_CAPACITY * 2);
  const barFills = new Float32Array(BAR_CAPACITY);
  const barTints = new Float32Array(BAR_CAPACITY * 3);
  const barAttributes = new InstancedBufferAttribute(barWidths, 2);
  const barFillAttribute = new InstancedBufferAttribute(barFills, 1);
  const barColorAttribute = new InstancedBufferAttribute(barTints, 3);

  const barGeometry = new PlaneGeometry(1, 1);
  barGeometry.setAttribute('aBar', barAttributes);
  barGeometry.setAttribute('aFill', barFillAttribute);
  barGeometry.setAttribute('aBarColor', barColorAttribute);

  const barMaterial = new ShaderMaterial({
    vertexShader: BAR_VERTEX,
    fragmentShader: BAR_FRAGMENT,
    depthTest: false,
    depthWrite: false,
  });

  const barMesh = new InstancedMesh(barGeometry, barMaterial, BAR_CAPACITY);
  barMesh.instanceMatrix.setUsage(DynamicDrawUsage);
  barMesh.frustumCulled = false;
  barMesh.renderOrder = 10;
  barMesh.count = 0;
  barMesh.visible = false;
  group.add(barMesh);

  const ringGeometry = new RingGeometry(0.82, 1.0, 20);
  ringGeometry.rotateX(-Math.PI / 2);
  const ringMaterial = new MeshBasicMaterial({
    color: RING_COLOR,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    side: DoubleSide,
  });
  const ringMesh = new InstancedMesh(ringGeometry, ringMaterial, RING_CAPACITY);
  ringMesh.instanceMatrix.setUsage(DynamicDrawUsage);
  ringMesh.frustumCulled = false;
  ringMesh.renderOrder = 9;
  ringMesh.count = 0;
  ringMesh.visible = false;
  group.add(ringMesh);

  const entityCache = new Map<EntityId, EntityCache>();
  const selectedSet = new Set<EntityId>();
  const dummy = new Object3D();
  let generation = 0;
  let barCount = 0;
  let ringCount = 0;

  function ensureUnitCombo(kind: UnitKind, faction: FactionId): EntityCombo {
    const key = UNIT_KIND_INDEX[kind] * 2 + FACTION_INDEX[faction];
    const existing = unitCombos.get(key);
    if (existing) return existing;

    const theme = rules.factions[faction];
    const model = createUnitModel(kind, theme.colorPrimary, theme.colorSecondary);
    const anim = new InstancedBufferAttribute(new Float32Array(UNIT_CAPACITY * 2), 2);
    anim.setUsage(DynamicDrawUsage);
    model.geometry.setAttribute('aAnim', anim);

    const mesh = new InstancedMesh(model.geometry, unitMaterial, UNIT_CAPACITY);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    group.add(mesh);

    const combo: EntityCombo = {
      mesh,
      geometry: model.geometry,
      anim,
      height: model.height,
      width: model.width,
      used: 0,
      wroteMatrix: false,
      wroteAnim: false,
    };
    unitCombos.set(key, combo);
    return combo;
  }

  function ensureBuildingCombo(kind: BuildingKind, faction: FactionId, footprint: number): EntityCombo {
    const key = BUILDING_KIND_INDEX[kind] * 2 + FACTION_INDEX[faction];
    const existing = buildingCombos.get(key);
    if (existing) return existing;

    const theme = rules.factions[faction];
    const model = createBuildingModel(kind, footprint, theme.colorPrimary, theme.colorSecondary);
    const mesh = new InstancedMesh(model.geometry, staticMaterial, BUILDING_CAPACITY);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    group.add(mesh);

    const combo: EntityCombo = {
      mesh,
      geometry: model.geometry,
      anim: null,
      height: model.height,
      width: model.width,
      used: 0,
      wroteMatrix: false,
      wroteAnim: false,
    };
    buildingCombos.set(key, combo);
    return combo;
  }

  function ensureResourceCombo(kind: ResourceKind): ResourceCombo {
    const key = RESOURCE_INDEX[kind];
    const existing = resourceCombos.get(key);
    if (existing) return existing;

    const model = createResourceModel(kind);
    const mesh = new InstancedMesh(model.geometry, staticMaterial, RESOURCE_CAPACITY);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    group.add(mesh);

    const combo: ResourceCombo = { mesh, used: 0, wrote: false };
    resourceCombos.set(key, combo);
    return combo;
  }

  function writeTransform(
    combo: EntityCombo,
    slot: number,
    x: number,
    y: number,
    z: number,
    facing: number,
    scaleY: number,
  ): void {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, -facing, 0);
    dummy.scale.set(1, scaleY, 1);
    dummy.updateMatrix();
    combo.mesh.setMatrixAt(slot, dummy.matrix);
    combo.wroteMatrix = true;
  }

  function pushBar(x: number, y: number, z: number, width: number, fill: number, tint: Color): void {
    if (barCount >= BAR_CAPACITY) return;
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    barMesh.setMatrixAt(barCount, dummy.matrix);
    barWidths[barCount * 2] = width;
    barWidths[barCount * 2 + 1] = BAR_HEIGHT;
    barFills[barCount] = fill;
    barTints[barCount * 3] = tint.r;
    barTints[barCount * 3 + 1] = tint.g;
    barTints[barCount * 3 + 2] = tint.b;
    barCount += 1;
  }

  function pushRing(x: number, y: number, z: number, radius: number): void {
    if (ringCount >= RING_CAPACITY) return;
    dummy.position.set(x, y + 0.055, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(radius, 1, radius);
    dummy.updateMatrix();
    ringMesh.setMatrixAt(ringCount, dummy.matrix);
    ringCount += 1;
  }

  function cachedEntry(id: EntityId): EntityCache {
    let entry = entityCache.get(id);
    if (!entry) {
      entry = {
        x: Number.NaN,
        y: 0,
        z: 0,
        facing: 0,
        scaleY: 1,
        slot: -1,
        animTime: 0,
        moving: false,
        generation,
      };
      entityCache.set(id, entry);
    }
    return entry;
  }

  function syncUnit(
    unit: UnitState,
    players: Snapshot['players'],
    fog: FogState | undefined,
    fogPlayer: number,
  ): void {
    if (
      fog &&
      unit.player !== fogPlayer &&
      fogStateAt(fog, unit.x, unit.z, world.cells, world.cellSize) !== 2
    ) {
      return;
    }
    const player = players[unit.player];
    if (!player) return;

    const combo = ensureUnitCombo(unit.kind, player.faction);
    if (combo.used >= UNIT_CAPACITY) return;
    const slot = combo.used;
    combo.used += 1;

    const y = heightAt(world, unit.x, unit.z) - 0.02;
    const moving = unit.path !== null;
    const entry = cachedEntry(unit.id);

    if (needsMatrixUpdate(entry, unit.x, y, unit.z, unit.facing, 1, slot)) {
      writeTransform(combo, slot, unit.x, y, unit.z, unit.facing, 1);
    }

    if (combo.anim) {
      if (needsAnimationUpdate(entry, unit.animTime, moving, slot)) {
        const values = combo.anim.array as Float32Array;
        values[slot * 2] = unit.animTime;
        values[slot * 2 + 1] = moving ? 1 : 0;
        combo.wroteAnim = true;
      }
    }

    entry.x = unit.x;
    entry.y = y;
    entry.z = unit.z;
    entry.facing = unit.facing;
    entry.scaleY = 1;
    entry.slot = slot;
    entry.animTime = unit.animTime;
    entry.moving = moving;
    entry.generation = generation;

    if (selectedSet.has(unit.id)) {
      pushRing(unit.x, y, unit.z, unit.radius * 1.6 + 0.18);
    }
    if (selectedSet.has(unit.id) || unit.hp < unit.maxHp) {
      const ratio = unit.maxHp > 0 ? Math.max(0, Math.min(1, unit.hp / unit.maxHp)) : 0;
      pushBar(unit.x, y + combo.height + 0.3, unit.z, combo.width, ratio, healthColor(ratio));
    }
  }

  function syncBuilding(
    building: BuildingState,
    players: Snapshot['players'],
    fog: FogState | undefined,
    fogPlayer: number,
  ): void {
    if (
      fog &&
      building.player !== fogPlayer &&
      fogStateAt(fog, building.x, building.z, world.cells, world.cellSize) === 0
    ) {
      return;
    }
    const player = players[building.player];
    if (!player) return;

    const combo = ensureBuildingCombo(building.kind, player.faction, building.footprint);
    if (combo.used >= BUILDING_CAPACITY) return;
    const slot = combo.used;
    combo.used += 1;

    const progress = Math.max(0, Math.min(1, building.progress));
    const scaleY = building.complete ? 1 : 0.15 + 0.85 * progress;
    const y = heightAt(world, building.x, building.z) - 0.02;
    const entry = cachedEntry(building.id);

    if (needsMatrixUpdate(entry, building.x, y, building.z, 0, scaleY, slot)) {
      writeTransform(combo, slot, building.x, y, building.z, 0, scaleY);
    }

    entry.x = building.x;
    entry.y = y;
    entry.z = building.z;
    entry.facing = 0;
    entry.scaleY = scaleY;
    entry.slot = slot;
    entry.animTime = 0;
    entry.moving = false;
    entry.generation = generation;

    const radius = building.footprint * 0.52;
    if (selectedSet.has(building.id)) {
      pushRing(building.x, y, building.z, radius);
    }

    const damaged = building.hp < building.maxHp;
    if (!building.complete) {
      pushBar(building.x, y + combo.height * scaleY + 0.3, building.z, building.footprint * 0.78, progress, BAR_AMBER);
    } else if (damaged) {
      const ratio = building.maxHp > 0 ? Math.max(0, Math.min(1, building.hp / building.maxHp)) : 0;
      pushBar(
        building.x,
        y + combo.height + 0.3,
        building.z,
        building.footprint * 0.78,
        ratio,
        healthColor(ratio),
      );
    }
  }

  return {
    group,
    sync(snapshot: Snapshot, selected: readonly EntityId[], fogPlayer: number): void {
      generation += 1;
      selectedSet.clear();
      for (const id of selected) selectedSet.add(id);

      for (const combo of unitCombos.values()) {
        combo.used = 0;
        combo.wroteMatrix = false;
        combo.wroteAnim = false;
      }
      for (const combo of buildingCombos.values()) {
        combo.used = 0;
        combo.wroteMatrix = false;
        combo.wroteAnim = false;
      }
      for (const combo of resourceCombos.values()) {
        combo.used = 0;
        combo.wrote = false;
      }
      barCount = 0;
      ringCount = 0;

      const fog = snapshot.fog[fogPlayer];
      const { cells, cellSize } = world;
      const players = snapshot.players;

      for (const unit of snapshot.units.values()) {
        syncUnit(unit, players, fog, fogPlayer);
      }
      for (const building of snapshot.buildings.values()) {
        syncBuilding(building, players, fog, fogPlayer);
      }

      for (const node of snapshot.resourceNodes.values()) {
        if (fog && fogStateAt(fog, node.x, node.z, cells, cellSize) === 0) continue;
        const combo = ensureResourceCombo(node.kind);
        if (combo.used >= RESOURCE_CAPACITY) continue;
        const slot = combo.used;
        combo.used += 1;

        const ratio = node.initial > 0 ? Math.max(0, Math.min(1, node.remaining / node.initial)) : 0;
        // Proporcional ao recurso restante; um piso evita que o nó suma de vista antes de zerar.
        const scale = Math.max(0.2, ratio);
        const rotation = (node.id % 7) * 0.9;
        const y = heightAt(world, node.x, node.z) - 0.04;
        const entry = cachedEntry(node.id);

        if (needsMatrixUpdate(entry, node.x, y, node.z, rotation, scale, slot)) {
          dummy.position.set(node.x, y, node.z);
          dummy.rotation.set(0, rotation, 0);
          dummy.scale.set(scale, scale, scale);
          dummy.updateMatrix();
          combo.mesh.setMatrixAt(slot, dummy.matrix);
          combo.wrote = true;
        }

        entry.x = node.x;
        entry.y = y;
        entry.z = node.z;
        entry.facing = rotation;
        entry.scaleY = scale;
        entry.slot = slot;
        entry.animTime = 0;
        entry.moving = false;
        entry.generation = generation;
      }

      for (const combo of unitCombos.values()) {
        combo.mesh.count = combo.used;
        combo.mesh.visible = combo.used > 0;
        if (combo.wroteMatrix) combo.mesh.instanceMatrix.needsUpdate = true;
        if (combo.wroteAnim && combo.anim) combo.anim.needsUpdate = true;
      }
      for (const combo of buildingCombos.values()) {
        combo.mesh.count = combo.used;
        combo.mesh.visible = combo.used > 0;
        if (combo.wroteMatrix) combo.mesh.instanceMatrix.needsUpdate = true;
      }
      for (const combo of resourceCombos.values()) {
        combo.mesh.count = combo.used;
        combo.mesh.visible = combo.used > 0;
        if (combo.wrote) combo.mesh.instanceMatrix.needsUpdate = true;
      }

      barMesh.count = barCount;
      barMesh.visible = barCount > 0;
      if (barCount > 0) {
        barMesh.instanceMatrix.needsUpdate = true;
        barAttributes.needsUpdate = true;
        barFillAttribute.needsUpdate = true;
        barColorAttribute.needsUpdate = true;
      }

      ringMesh.count = ringCount;
      ringMesh.visible = ringCount > 0;
      if (ringCount > 0) {
        ringMesh.instanceMatrix.needsUpdate = true;
      }

      // forEach evita a tupla [id, entry] que o iterador de Map alocaria por entidade.
      entityCache.forEach((entry, id) => {
        if (entry.generation !== generation) entityCache.delete(id);
      });
    },
    dispose(): void {
      for (const combo of unitCombos.values()) {
        combo.geometry.dispose();
        combo.mesh.dispose();
      }
      for (const combo of buildingCombos.values()) {
        combo.geometry.dispose();
        combo.mesh.dispose();
      }
      for (const combo of resourceCombos.values()) {
        combo.mesh.geometry.dispose();
        combo.mesh.dispose();
      }
      unitCombos.clear();
      buildingCombos.clear();
      resourceCombos.clear();
      unitMaterial.dispose();
      staticMaterial.dispose();
      barMesh.dispose();
      barGeometry.dispose();
      barMaterial.dispose();
      ringMesh.dispose();
      ringGeometry.dispose();
      ringMaterial.dispose();
      entityCache.clear();
      group.clear();
    },
  };
}
