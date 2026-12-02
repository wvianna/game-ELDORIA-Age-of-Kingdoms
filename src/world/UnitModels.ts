/**
 * Geometria procedural de unidades, construções e nós de recurso.
 *
 * Cada modelo é uma única `BufferGeometry` mesclada, base em y=0, com cor por
 * vértice: peças neutras (madeira, pedra, palha) têm cor fixa e as peças de time
 * recebem `FactionTheme.colorPrimary/colorSecondary` já assadas na geometria.
 * Como a geometria é criada por (kind, faction), o material pode ser único e
 * compartilhado — nenhuma textura externa, nenhum asset de terceiro.
 *
 * Silhuetas: RTS clássico, formas robustas e leitura a ~40 unidades de
 * distância (memorial §4 e §7). Facing local é +x; o EntityLayer gira com
 * `rotation.y = -facing` porque a simulação usa `atan2(dz, dx)`.
 */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import type { BuildingKind, UnitKind } from '@/core/Types';
import type { ResourceKind } from '@/core/WorldData';

export interface EntityModel {
  readonly geometry: BufferGeometry;
  /** Altura visual em unidades de mundo, usada pela barra de vida. */
  readonly height: number;
  /** Largura visual em unidades de mundo, usada pela barra de vida. */
  readonly width: number;
}

interface Part {
  readonly geometry: BufferGeometry;
  readonly color: number;
}

const TAU = Math.PI * 2;

/** Paleta neutra: nada de cor solta no meio do construtor. */
const C = {
  wood: 0x6a4a2e,
  woodDark: 0x45301d,
  straw: 0xc9a94e,
  strawDark: 0xa8873a,
  stone: 0x8b8579,
  stoneDark: 0x656057,
  metal: 0xacb3bc,
  leather: 0x573a25,
  skin: 0xd3a97f,
  cloth: 0xe3dcc7,
  magic: 0x6fd0e8,
  ember: 0xd9662c,
  leaf: 0x4f7a35,
  soil: 0x6c5b3d,
  gold: 0xd9b24a,
  dark: 0x171310,
} as const;

function box(
  w: number,
  h: number,
  d: number,
  color: number,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
): Part {
  const geometry = new BoxGeometry(w, h, d);
  if (rx !== 0) geometry.rotateX(rx);
  if (ry !== 0) geometry.rotateY(ry);
  if (rz !== 0) geometry.rotateZ(rz);
  geometry.translate(x, y, z);
  return { geometry, color };
}

function cylinder(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  segments: number,
  color: number,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  rz = 0,
): Part {
  const geometry = new CylinderGeometry(radiusTop, radiusBottom, height, segments, 1);
  if (rx !== 0) geometry.rotateX(rx);
  if (rz !== 0) geometry.rotateZ(rz);
  geometry.translate(x, y, z);
  return { geometry, color };
}

function cone(
  radius: number,
  height: number,
  segments: number,
  color: number,
  x = 0,
  y = 0,
  z = 0,
  ry = 0,
): Part {
  const geometry = new ConeGeometry(radius, height, segments);
  if (ry !== 0) geometry.rotateY(ry);
  geometry.translate(x, y, z);
  return { geometry, color };
}

function sphere(
  radius: number,
  color: number,
  x = 0,
  y = 0,
  z = 0,
  sx = 1,
  sy = 1,
  sz = 1,
): Part {
  const geometry = new SphereGeometry(radius, 8, 6);
  geometry.scale(sx, sy, sz);
  geometry.translate(x, y, z);
  return { geometry, color };
}

function rock(
  radius: number,
  color: number,
  x = 0,
  y = 0,
  z = 0,
  sx = 1,
  sy = 1,
  sz = 1,
): Part {
  const geometry = new IcosahedronGeometry(radius, 0);
  geometry.scale(sx, sy, sz);
  geometry.translate(x, y, z);
  return { geometry, color };
}

function torus(
  radius: number,
  tube: number,
  color: number,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  arc = TAU,
): Part {
  const geometry = new TorusGeometry(radius, tube, 5, 12, arc);
  if (rx !== 0) geometry.rotateX(rx);
  if (ry !== 0) geometry.rotateY(ry);
  if (rz !== 0) geometry.rotateZ(rz);
  geometry.translate(x, y, z);
  return { geometry, color };
}

/** Mescla peças em uma geometria não indexada com cor por vértice. */
function mergeParts(parts: readonly Part[]): BufferGeometry {
  const converted: BufferGeometry[] = [];
  let vertexCount = 0;
  for (const part of parts) {
    const source = part.geometry;
    const geometry = source.index ? source.toNonIndexed() : source;
    converted.push(geometry);
    vertexCount += geometry.getAttribute('position').count;
  }

  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const color = new Color();
  let offset = 0;

  for (let i = 0; i < converted.length; i++) {
    const geometry = converted[i];
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    positions.set(position.array as Float32Array, offset * 3);
    normals.set(normal.array as Float32Array, offset * 3);

    color.setHex(parts[i].color);
    for (let v = 0; v < position.count; v++) {
      const at = (offset + v) * 3;
      colors[at] = color.r;
      colors[at + 1] = color.g;
      colors[at + 2] = color.b;
    }
    offset += position.count;
  }

  for (let i = 0; i < parts.length; i++) {
    parts[i].geometry.dispose();
    if (converted[i] !== parts[i].geometry) converted[i].dispose();
  }

  const merged = new BufferGeometry();
  merged.setAttribute('position', new BufferAttribute(positions, 3));
  merged.setAttribute('normal', new BufferAttribute(normals, 3));
  merged.setAttribute('color', new BufferAttribute(colors, 3));
  return merged;
}

/** Torso, pernas, ombros e cabeça comuns; cada classe acrescenta a arma. */
function humanoid(torso: number, accent: number): Part[] {
  return [
    box(0.15, 0.34, 0.14, C.woodDark, 0, 0.17, -0.09),
    box(0.15, 0.34, 0.14, C.woodDark, 0, 0.17, 0.09),
    box(0.32, 0.4, 0.26, torso, 0, 0.53, 0),
    box(0.38, 0.08, 0.29, accent, 0, 0.71, 0),
    sphere(0.13, C.skin, 0, 0.85, 0),
  ];
}

function buildWorker(primary: number, secondary: number): Part[] {
  return [
    ...humanoid(primary, secondary),
    box(0.06, 0.7, 0.06, C.wood, 0.24, 0.62, 0.16, 0, 0, -0.42),
    box(0.24, 0.09, 0.09, C.metal, 0.38, 0.9, 0.16, 0, 0, -0.42),
    box(0.24, 0.26, 0.2, C.leather, -0.2, 0.5, 0),
    sphere(0.11, C.leather, 0, 0.82, 0, 1.25, 0.9, 1.15),
  ];
}

function buildSwordsman(primary: number, secondary: number): Part[] {
  return [
    ...humanoid(primary, secondary),
    cylinder(0.23, 0.23, 0.06, 10, primary, 0.08, 0.55, -0.3, Math.PI / 2),
    sphere(0.07, secondary, 0.08, 0.55, -0.35),
    box(0.05, 0.6, 0.09, C.metal, 0.3, 0.72, 0.12, 0, 0, -0.24),
    box(0.17, 0.05, 0.12, C.woodDark, 0.25, 0.45, 0.12),
    cone(0.16, 0.2, 6, secondary, 0, 0.98, 0),
  ];
}

function buildSpearman(primary: number, secondary: number): Part[] {
  return [
    ...humanoid(primary, secondary),
    cylinder(0.024, 0.024, 1.55, 5, C.wood, 0.3, 0.86, 0.12),
    cone(0.06, 0.24, 5, C.metal, 0.3, 1.75, 0.12),
    box(0.18, 0.05, 0.1, secondary, 0.24, 0.48, 0.12),
  ];
}

function buildArcher(primary: number, secondary: number): Part[] {
  return [
    ...humanoid(primary, secondary),
    cone(0.17, 0.24, 6, secondary, 0, 0.98, 0),
    torus(0.28, 0.028, C.wood, 0.33, 0.62, -0.16, 0, 0, 0, Math.PI * 1.18),
    box(0.1, 0.32, 0.12, C.leather, -0.17, 0.58, 0.12, 0, 0, 0.25),
  ];
}

function buildKnight(primary: number, secondary: number): Part[] {
  return [
    // Montaria: massa horizontal, o que separa o cavaleiro a 40 unidades.
    box(0.95, 0.4, 0.38, C.woodDark, 0, 0.64, 0),
    box(0.28, 0.42, 0.26, C.woodDark, 0.46, 0.82, 0, 0, 0, -0.5),
    box(0.34, 0.18, 0.22, C.woodDark, 0.64, 0.96, 0, 0, 0, -0.12),
    box(0.12, 0.36, 0.12, C.woodDark, -0.3, 0.18, -0.13),
    box(0.12, 0.36, 0.12, C.woodDark, -0.3, 0.18, 0.13),
    box(0.12, 0.36, 0.12, C.woodDark, 0.3, 0.18, -0.13),
    box(0.12, 0.36, 0.12, C.woodDark, 0.3, 0.18, 0.13),
    // Manta do time cobre o lombo.
    box(0.72, 0.06, 0.44, primary, -0.02, 0.86, 0),
    box(0.32, 0.38, 0.26, primary, -0.02, 1.12, 0),
    box(0.36, 0.07, 0.29, secondary, -0.02, 1.29, 0),
    sphere(0.13, C.skin, -0.02, 1.44, 0),
    cone(0.15, 0.2, 6, secondary, -0.02, 1.57, 0),
    cylinder(0.03, 0.03, 1.4, 5, C.metal, 0.5, 1.05, 0.2, 0, -1.05),
    cone(0.06, 0.18, 5, C.metal, 0.95, 1.35, 0.2),
  ];
}

function buildMage(primary: number, secondary: number): Part[] {
  return [
    cone(0.34, 1.0, 8, primary, 0, 0.5, 0),
    sphere(0.13, C.skin, 0, 1.02, 0),
    cone(0.2, 0.44, 6, secondary, 0, 1.26, 0),
    cylinder(0.03, 0.03, 1.3, 5, C.wood, 0.32, 0.78, 0),
    sphere(0.09, C.magic, 0.32, 1.46, 0),
    box(0.34, 0.1, 0.3, secondary, 0, 0.88, 0),
  ];
}

function buildPriest(primary: number, secondary: number): Part[] {
  return [
    cone(0.32, 0.92, 8, C.cloth, 0, 0.46, 0),
    cone(0.2, 0.3, 6, secondary, 0, 0.98, 0),
    sphere(0.12, C.skin, 0, 1.04, 0),
    box(0.3, 0.12, 0.26, primary, 0, 0.82, 0),
    torus(0.1, 0.025, C.gold, 0.17, 0.78, 0, 0, Math.PI / 2, 0),
    cylinder(0.025, 0.025, 1.15, 5, C.wood, -0.24, 0.72, 0),
  ];
}

function buildCatapult(primary: number, secondary: number): Part[] {
  return [
    box(1.15, 0.16, 0.72, C.wood, 0, 0.3, 0),
    box(0.16, 0.24, 0.74, secondary, -0.4, 0.34, 0),
    box(0.16, 0.24, 0.74, secondary, 0.4, 0.34, 0),
    cylinder(0.2, 0.2, 0.1, 8, C.woodDark, -0.42, 0.19, 0.38, Math.PI / 2),
    cylinder(0.2, 0.2, 0.1, 8, C.woodDark, 0.42, 0.19, 0.38, Math.PI / 2),
    cylinder(0.2, 0.2, 0.1, 8, C.woodDark, -0.42, 0.19, -0.38, Math.PI / 2),
    cylinder(0.2, 0.2, 0.1, 8, C.woodDark, 0.42, 0.19, -0.38, Math.PI / 2),
    box(0.12, 0.9, 0.12, C.woodDark, 0.02, 0.62, 0, 0, 0, -0.75),
    box(0.5, 0.12, 0.34, C.wood, 0.92, 0.95, 0),
    box(0.16, 0.16, 0.2, C.metal, 0.02, 0.32, 0),
    box(0.06, 0.5, 0.34, primary, -0.2, 0.55, 0.34),
  ];
}

const UNIT_BUILDERS: Readonly<Record<UnitKind, (primary: number, secondary: number) => Part[]>> = {
  worker: buildWorker,
  swordsman: buildSwordsman,
  spearman: buildSpearman,
  archer: buildArcher,
  knight: buildKnight,
  mage: buildMage,
  priest: buildPriest,
  catapult: buildCatapult,
};

const UNIT_HEIGHTS: Readonly<Record<UnitKind, number>> = {
  worker: 1.15,
  swordsman: 1.15,
  spearman: 1.9,
  archer: 1.15,
  knight: 1.7,
  mage: 1.6,
  priest: 1.5,
  catapult: 1.1,
};

const UNIT_WIDTHS: Readonly<Record<UnitKind, number>> = {
  worker: 0.8,
  swordsman: 0.85,
  spearman: 0.9,
  archer: 0.9,
  knight: 1.25,
  mage: 0.85,
  priest: 0.85,
  catapult: 1.4,
};

export function createUnitModel(kind: UnitKind, primary: number, secondary: number): EntityModel {
  const parts = UNIT_BUILDERS[kind](primary, secondary);
  return {
    geometry: mergeParts(parts),
    height: UNIT_HEIGHTS[kind],
    width: UNIT_WIDTHS[kind],
  };
}

/** Telhado em duas águas: duas lajes inclinadas com cumeeira no eixo z. */
function addGable(
  parts: Part[],
  width: number,
  depth: number,
  height: number,
  color: number,
  y: number,
): void {
  const angle = Math.atan2(height, width / 2);
  const slab = Math.hypot(width / 2, height) + 0.1;
  parts.push(box(slab, 0.12, depth, color, -width * 0.25, y + height * 0.5, 0, 0, 0, angle));
  parts.push(box(slab, 0.12, depth, color, width * 0.25, y + height * 0.5, 0, 0, 0, -angle));
}

function addBanner(
  parts: Part[],
  x: number,
  z: number,
  primary: number,
  secondary: number,
  poleY: number,
): void {
  parts.push(cylinder(0.04, 0.04, 1.5, 5, C.wood, x, poleY + 0.75, z));
  parts.push(box(0.05, 0.34, 0.4, primary, x, poleY + 1.25, z + 0.22));
  parts.push(box(0.06, 0.08, 0.44, secondary, x, poleY + 1.44, z + 0.22));
}

function addFence(parts: Part[], width: number, depth: number, y: number): void {
  for (const z of [-depth / 2, depth / 2]) {
    for (const x of [-width / 2, 0, width / 2]) {
      parts.push(box(0.07, 0.44, 0.07, C.wood, x, y + 0.22, z));
    }
    parts.push(box(width, 0.05, 0.05, C.woodDark, 0, y + 0.32, z));
  }
}

function buildTownhall(primary: number, secondary: number, f: number): { parts: Part[]; height: number } {
  const parts: Part[] = [];
  const w = f - 0.28;
  const d = w;
  parts.push(box(w + 0.16, 0.36, d + 0.16, C.stoneDark, 0, 0.18, 0));
  parts.push(box(w * 0.88, 1.7, d * 0.88, C.wood, 0, 1.21, 0));
  parts.push(box(w * 0.92, 0.14, d * 0.92, C.woodDark, 0, 2.08, 0));
  addGable(parts, w * 0.96, d * 0.96, 1.0, C.straw, 2.15);
  const tx = -w * 0.33;
  const tz = -d * 0.33;
  parts.push(box(1.05, 2.2, 1.05, C.stone, tx, 1.45, tz));
  parts.push(cone(0.8, 0.95, 4, primary, tx, 3.0, tz, Math.PI / 4));
  parts.push(box(0.06, 0.95, 0.55, secondary, w * 0.445, 0.83, 0));
  parts.push(box(0.05, 0.5, 0.18, C.dark, w * 0.445, 1.5, 0));
  addBanner(parts, w * 0.34, d * 0.34, primary, secondary, 0.36);
  return { parts, height: 3.5 };
}

function buildHouse(primary: number, secondary: number, f: number): { parts: Part[]; height: number } {
  const parts: Part[] = [];
  const w = f - 0.34;
  parts.push(box(w + 0.1, 0.26, w + 0.1, C.stoneDark, 0, 0.13, 0));
  parts.push(box(w * 0.86, 1.0, w * 0.86, C.wood, 0, 0.76, 0));
  addGable(parts, w * 0.98, w * 0.98, 0.66, C.straw, 1.26);
  parts.push(box(0.05, 0.74, 0.42, secondary, w * 0.43, 0.63, 0));
  parts.push(box(0.22, 0.62, 0.22, C.stone, -w * 0.24, 1.55, -w * 0.2));
  parts.push(box(0.06, 0.28, 0.3, primary, w * 0.44, 1.0, 0));
  return { parts, height: 2.0 };
}

function buildBarracks(primary: number, secondary: number, f: number): { parts: Part[]; height: number } {
  const parts: Part[] = [];
  const w = f - 0.28;
  const d = w;
  parts.push(box(w + 0.06, 0.3, d * 0.9, C.stoneDark, 0, 0.15, 0));
  parts.push(box(w, 1.15, d * 0.78, C.wood, 0, 0.88, 0));
  addGable(parts, w, d * 0.84, 0.72, C.strawDark, 1.46);
  parts.push(box(0.05, 0.9, 0.6, secondary, w * 0.5, 0.75, 0));
  addBanner(parts, w * 0.52, -d * 0.28, primary, secondary, 0.2);
  addBanner(parts, w * 0.52, d * 0.28, primary, secondary, 0.2);
  for (let i = 0; i < 3; i++) {
    parts.push(box(0.04, 0.55, 0.05, C.metal, -w * 0.42, 0.65, -0.2 + i * 0.2, 0, 0, 0.12));
  }
  return { parts, height: 2.3 };
}

function buildArchery(primary: number, secondary: number, f: number): { parts: Part[]; height: number } {
  const parts: Part[] = [];
  const w = f - 0.28;
  const d = w;
  parts.push(box(w + 0.04, 0.28, d, C.stoneDark, 0, 0.14, 0));
  parts.push(box(w, 1.05, d * 0.82, C.wood, 0, 0.8, 0));
  addGable(parts, w, d * 0.88, 0.7, C.straw, 1.32);
  parts.push(box(0.05, 0.8, 0.52, secondary, w * 0.5, 0.68, 0));
  for (const z of [-0.42, 0.42]) {
    parts.push(cylinder(0.04, 0.04, 1.0, 5, C.wood, w * 0.55, 0.5, z));
    parts.push(torus(0.28, 0.04, C.straw, w * 0.55, 1.05, z, 0, Math.PI / 2, 0));
  }
  addBanner(parts, -w * 0.44, d * 0.3, primary, secondary, 0.28);
  return { parts, height: 2.2 };
}

function buildStable(primary: number, secondary: number, f: number): { parts: Part[]; height: number } {
  const parts: Part[] = [];
  const w = f - 0.2;
  const d = w;
  parts.push(box(w, 0.2, d * 0.75, C.stoneDark, 0, 0.1, 0));
  parts.push(box(w * 0.95, 0.85, d * 0.6, C.wood, 0, 0.6, 0));
  addGable(parts, w, d * 0.66, 0.56, C.straw, 1.02);
  addFence(parts, w * 1.02, d * 0.9, 0);
  parts.push(box(0.55, 0.32, 0.4, C.straw, -w * 0.28, 0.3, d * 0.34));
  parts.push(box(0.5, 0.36, 0.36, C.straw, w * 0.25, 0.32, d * 0.34));
  parts.push(box(0.05, 0.5, 0.4, secondary, w * 0.5, 0.62, 0));
  return { parts, height: 1.7 };
}

function buildForge(primary: number, secondary: number, f: number): { parts: Part[]; height: number } {
  const parts: Part[] = [];
  const w = f - 0.34;
  const d = w;
  parts.push(box(w, 1.2, d * 0.9, C.stone, 0, 0.6, 0));
  addGable(parts, w * 1.02, d * 0.96, 0.52, C.woodDark, 1.2);
  parts.push(box(0.38, 1.75, 0.38, C.stoneDark, -w * 0.28, 1.65, -d * 0.22));
  parts.push(box(0.52, 0.34, 0.52, C.ember, w * 0.3, 0.55, d * 0.3));
  parts.push(box(0.34, 0.14, 0.2, C.metal, w * 0.3, 0.42, d * 0.3));
  parts.push(box(0.05, 0.55, 0.34, secondary, w * 0.5, 0.62, 0));
  addBanner(parts, -w * 0.42, d * 0.38, primary, secondary, 0.2);
  return { parts, height: 2.6 };
}

function buildTower(primary: number, secondary: number, f: number): { parts: Part[]; height: number } {
  const parts: Part[] = [];
  const w = f * 0.72;
  parts.push(box(w + 0.18, 0.4, w + 0.18, C.stoneDark, 0, 0.2, 0));
  parts.push(box(w, 2.9, w, C.stone, 0, 1.85, 0));
  for (const x of [-w * 0.42, w * 0.42]) {
    for (const z of [-w * 0.42, w * 0.42]) {
      parts.push(box(0.26, 0.3, 0.26, C.stoneDark, x, 3.35, z));
    }
  }
  parts.push(cone(w * 0.62, 1.0, 4, primary, 0, 4.0, 0, Math.PI / 4));
  parts.push(box(0.05, 0.55, 0.2, C.dark, w * 0.5, 2.5, 0));
  parts.push(box(0.05, 0.55, 0.2, C.dark, 0, 2.5, w * 0.5));
  parts.push(box(0.06, 0.4, 0.4, secondary, w * 0.5, 1.3, 0));
  return { parts, height: 4.4 };
}

function buildTemple(primary: number, secondary: number, f: number): { parts: Part[]; height: number } {
  const parts: Part[] = [];
  const w = f - 0.3;
  const d = w;
  parts.push(box(w + 0.1, 0.3, d + 0.1, C.stoneDark, 0, 0.15, 0));
  parts.push(box(w * 0.9, 0.16, d * 0.9, C.stone, 0, 0.38, 0));
  for (const x of [-w * 0.32, w * 0.32]) {
    for (const z of [-d * 0.32, d * 0.32]) {
      parts.push(cylinder(0.12, 0.14, 1.5, 6, C.stone, x, 1.2, z));
    }
  }
  addGable(parts, w * 0.98, d * 0.98, 0.9, C.strawDark, 1.95);
  parts.push(torus(0.17, 0.04, primary, w * 0.42, 1.35, 0, 0, Math.PI / 2, 0));
  parts.push(box(0.05, 1.0, 0.5, secondary, 0, 0.9, 0));
  return { parts, height: 2.9 };
}

function buildFarm(primary: number, secondary: number, f: number): { parts: Part[]; height: number } {
  const parts: Part[] = [];
  const w = f - 0.2;
  parts.push(box(w, 0.1, w, C.soil, 0, 0.05, 0));
  for (let i = 0; i < 3; i++) {
    parts.push(box(w * 0.82, 0.12, 0.14, C.leaf, 0, 0.16, -w * 0.27 + i * w * 0.27));
  }
  addFence(parts, w * 1.02, w * 1.02, 0);
  parts.push(box(0.6, 0.55, 0.5, C.wood, -w * 0.32, 0.28, w * 0.3));
  addGable(parts, 0.7, 0.6, 0.3, C.straw, 0.55);
  if (f > 2) {
    parts.push(box(0.06, 0.5, 0.34, secondary, w * 0.45, 0.6, 0));
    parts.push(box(0.05, 0.3, 0.3, primary, w * 0.45, 0.95, 0.05));
  }
  return { parts, height: 1.0 };
}

function buildLumbermill(primary: number, secondary: number, f: number): { parts: Part[]; height: number } {
  const parts: Part[] = [];
  const w = f - 0.26;
  const d = w;
  parts.push(box(w * 0.8, 0.95, d * 0.72, C.wood, -w * 0.06, 0.55, 0));
  addGable(parts, w * 0.9, d * 0.8, 0.55, C.strawDark, 1.0);
  for (let i = 0; i < 3; i++) {
    parts.push(cylinder(0.12, 0.12, w * 0.72, 7, C.woodDark, w * 0.28, 0.14 + i * 0.2, d * 0.36, 0, Math.PI / 2));
  }
  parts.push(cylinder(0.3, 0.3, 0.06, 12, C.metal, w * 0.28, 0.85, -d * 0.2, Math.PI / 2));
  parts.push(box(0.05, 0.5, 0.34, secondary, w * 0.4, 0.6, d * 0.1));
  addBanner(parts, -w * 0.36, -d * 0.32, primary, secondary, 0.2);
  return { parts, height: 2.0 };
}

function buildMine(primary: number, secondary: number, f: number): { parts: Part[]; height: number } {
  const parts: Part[] = [];
  const w = f - 0.2;
  parts.push(rock(0.55, C.stone, -w * 0.28, 0.45, 0.1, 1.35, 1.0, 1.2));
  parts.push(rock(0.42, C.stoneDark, w * 0.3, 0.38, -0.2, 1.2, 0.9, 1.1));
  parts.push(box(0.7, 0.7, 0.6, C.dark, w * 0.22, 0.35, 0.18));
  parts.push(box(0.12, 0.95, 0.12, C.wood, w * 0.22, 0.48, -0.16));
  parts.push(box(0.12, 0.95, 0.12, C.wood, w * 0.22, 0.48, 0.52));
  parts.push(box(0.14, 0.14, 0.82, C.woodDark, w * 0.22, 0.95, 0.18));
  parts.push(box(0.5, 0.26, 0.34, C.wood, -w * 0.3, 0.22, w * 0.28));
  parts.push(box(0.18, 0.14, 0.18, C.gold, -w * 0.3, 0.4, w * 0.28));
  parts.push(box(0.05, 0.45, 0.34, secondary, -w * 0.42, 0.62, -w * 0.2));
  addBanner(parts, w * 0.4, -w * 0.34, primary, secondary, 0.2);
  return { parts, height: 1.6 };
}

const BUILDING_BUILDERS: Readonly<
  Record<BuildingKind, (primary: number, secondary: number, footprint: number) => { parts: Part[]; height: number }>
> = {
  townhall: buildTownhall,
  house: buildHouse,
  barracks: buildBarracks,
  archery: buildArchery,
  stable: buildStable,
  forge: buildForge,
  tower: buildTower,
  temple: buildTemple,
  farm: buildFarm,
  lumbermill: buildLumbermill,
  mine: buildMine,
};

export function createBuildingModel(
  kind: BuildingKind,
  footprint: number,
  primary: number,
  secondary: number,
): EntityModel {
  const built = BUILDING_BUILDERS[kind](primary, secondary, footprint);
  return {
    geometry: mergeParts(built.parts),
    height: built.height,
    width: footprint,
  };
}

function buildWoodNode(): Part[] {
  return [
    cylinder(0.22, 0.28, 0.34, 7, C.woodDark, 0, 0.17, 0),
    cylinder(0.16, 0.18, 0.18, 7, C.strawDark, 0, 0.4, 0),
    cylinder(0.1, 0.1, 0.8, 6, C.wood, 0.28, 0.16, 0.16, 0, Math.PI / 2),
    cylinder(0.09, 0.09, 0.66, 6, C.woodDark, -0.24, 0.12, -0.2, 0, Math.PI / 2),
  ];
}

function buildGoldNode(): Part[] {
  return [
    rock(0.44, C.stone, 0, 0.26, 0, 1.25, 0.8, 1.05),
    sphere(0.1, C.gold, 0.16, 0.4, 0.12),
    sphere(0.08, C.gold, -0.18, 0.34, -0.1),
    sphere(0.07, C.gold, 0.02, 0.3, 0.26),
  ];
}

function buildStoneNode(): Part[] {
  return [
    rock(0.42, C.stone, -0.12, 0.3, 0, 1.15, 0.9, 1),
    rock(0.28, C.stoneDark, 0.26, 0.2, 0.16, 1, 0.85, 1.05),
    rock(0.22, C.stone, 0.1, 0.16, -0.28, 1.1, 0.8, 1),
  ];
}

function buildFoodNode(): Part[] {
  return [
    rock(0.34, C.leaf, 0, 0.28, 0, 1.1, 0.85, 1.1),
    sphere(0.05, C.ember, 0.2, 0.38, 0.12),
    sphere(0.05, C.ember, -0.16, 0.32, 0.2),
    sphere(0.045, C.ember, 0.02, 0.46, -0.18),
  ];
}

const RESOURCE_BUILDERS: Readonly<Record<ResourceKind, () => Part[]>> = {
  wood: buildWoodNode,
  gold: buildGoldNode,
  stone: buildStoneNode,
  food: buildFoodNode,
};

export function createResourceModel(kind: ResourceKind): EntityModel {
  return {
    geometry: mergeParts(RESOURCE_BUILDERS[kind]()),
    height: 0.7,
    width: 0.9,
  };
}
