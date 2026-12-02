import { describe, expect, it } from 'vitest';
import { FIXED_DT } from '@/core/Configuration';
import type {
  BuildingDefinition,
  Cost,
  FactionTheme,
  GameRules,
  UnitDefinition,
} from '@/core/Definitions';
import { STARTING_RESOURCES, STARTING_WORKERS } from '@/core/Definitions';
import type { Command } from '@/core/Command';
import { EventBus, EventQueue } from '@/core/EventBus';
import type { BuildingState, GameState, UnitState } from '@/core/GameState';
import type { ArmorType, AttackType, BuildingKind, FactionId, UnitKind } from '@/core/Types';
import { createGameState } from '@/entities/createState';
import { createUnit, removeBuilding, removeUnit } from '@/entities/EntityStore';
import { generateWorld } from '@/procedural/terrain';
import { createSystems, enqueueCommand, type SystemContext } from '@/systems';

/* ----------------------------------------------------------------------------
 * Fixture de regras: substitui `src/data` enquanto o game-designer não publica
 * o arquivo. Os sistemas consomem apenas o tipo `GameRules`.
 * -------------------------------------------------------------------------- */

const UNIT_KINDS: readonly UnitKind[] = [
  'worker',
  'swordsman',
  'archer',
  'spearman',
  'knight',
  'mage',
  'priest',
  'catapult',
];

const BUILDING_KINDS: readonly BuildingKind[] = [
  'townhall',
  'house',
  'barracks',
  'archery',
  'stable',
  'forge',
  'tower',
  'temple',
  'farm',
  'lumbermill',
  'mine',
];

function cost(gold: number, wood = 0, stone = 0, food = 0): Cost {
  return { gold, wood, stone, food };
}

function makeUnit(kind: UnitKind, overrides: Partial<Omit<UnitDefinition, 'kind'>> = {}): UnitDefinition {
  const base: Omit<UnitDefinition, 'kind'> = {
    name: kind,
    cost: cost(50),
    trainTime: 15,
    hp: 80,
    attack: 10,
    armor: 1,
    attackType: 'melee',
    armorType: 'light',
    speed: 3,
    range: 1.5,
    sight: 9,
    attackCooldown: 1,
    population: 1,
    canGather: false,
    canBuild: false,
    radius: 0.5,
  };
  return { ...base, kind, ...overrides };
}

function makeBuilding(
  kind: BuildingKind,
  overrides: Partial<Omit<BuildingDefinition, 'kind'>> = {},
): BuildingDefinition {
  const base: Omit<BuildingDefinition, 'kind'> = {
    name: kind,
    cost: cost(100, 50),
    buildTime: 20,
    footprint: 2,
    hp: 500,
    armor: 2,
    armorType: 'building',
    sight: 13,
    populationProvided: 0,
    trains: null,
    dropOff: null,
  };
  return { ...base, kind, ...overrides };
}

const UNIT_OVERRIDES: Partial<Record<UnitKind, Partial<Omit<UnitDefinition, 'kind'>>>> = {
  worker: {
    cost: cost(50),
    trainTime: 10,
    hp: 40,
    attack: 4,
    armor: 0,
    speed: 3.2,
    range: 1.1,
    sight: 8,
    canGather: true,
    canBuild: true,
    radius: 0.42,
  },
  swordsman: { cost: cost(60), trainTime: 12, hp: 100, attack: 12, armor: 2, armorType: 'medium' },
  archer: { cost: cost(55, 20), hp: 70, attack: 10, attackType: 'pierce', range: 7, sight: 12 },
  spearman: { hp: 90, attack: 11, range: 1.8 },
  knight: { hp: 140, attack: 18, speed: 3.6, range: 1.4, armorType: 'heavy', population: 2 },
  mage: { hp: 60, attack: 16, attackType: 'magic', range: 8, sight: 11 },
  priest: { hp: 55, attack: 6, attackType: 'magic', range: 7, sight: 11 },
  catapult: { hp: 120, attack: 30, attackType: 'siege', speed: 1.8, range: 13, population: 3, radius: 0.85 },
};

const BUILDING_OVERRIDES: Partial<Record<BuildingKind, Partial<Omit<BuildingDefinition, 'kind'>>>> = {
  townhall: {
    cost: cost(400, 200),
    buildTime: 40,
    footprint: 4,
    hp: 1200,
    armor: 5,
    populationProvided: 10,
    trains: ['worker'],
    dropOff: ['gold', 'wood', 'stone', 'food'],
  },
  house: { populationProvided: 5 },
  barracks: { footprint: 3, trains: ['swordsman', 'spearman'] },
  archery: { footprint: 3, trains: ['archer'] },
  stable: { footprint: 3, trains: ['knight'] },
  forge: { footprint: 3, trains: ['catapult'] },
  tower: { footprint: 2 },
  temple: { footprint: 3, trains: ['mage', 'priest'] },
  farm: { dropOff: ['food'] },
  lumbermill: { dropOff: ['wood'] },
  mine: { dropOff: ['stone', 'gold'] },
};

const units = Object.fromEntries(
  UNIT_KINDS.map((kind) => [kind, makeUnit(kind, UNIT_OVERRIDES[kind])]),
) as Record<UnitKind, UnitDefinition>;

const buildings = Object.fromEntries(
  BUILDING_KINDS.map((kind) => [kind, makeBuilding(kind, BUILDING_OVERRIDES[kind])]),
) as Record<BuildingKind, BuildingDefinition>;

const counters: Record<AttackType, Record<ArmorType, number>> = {
  melee: { light: 1.5, medium: 1, heavy: 0.75, building: 0.8 },
  pierce: { light: 1.25, medium: 1.1, heavy: 0.6, building: 0.5 },
  siege: { light: 0.75, medium: 0.9, heavy: 1, building: 1.6 },
  magic: { light: 1.1, medium: 1.2, heavy: 0.9, building: 0.7 },
};

function makeFaction(id: FactionId): FactionTheme {
  return {
    id,
    name: id,
    colorPrimary: 0xffffff,
    colorSecondary: 0x111111,
    unitNames: Object.fromEntries(UNIT_KINDS.map((kind) => [kind, kind])) as Record<UnitKind, string>,
    buildingNames: Object.fromEntries(BUILDING_KINDS.map((kind) => [kind, kind])) as Record<
      BuildingKind,
      string
    >,
  };
}

const RULES: GameRules = {
  units,
  buildings,
  counters,
  factions: { dawn: makeFaction('dawn'), horde: makeFaction('horde') },
};

/* ----------------------------------------------------------------------------
 * Runner headless
 * -------------------------------------------------------------------------- */

interface Sim {
  readonly state: GameState;
  readonly bus: EventBus;
  readonly events: EventQueue;
  readonly ctx: SystemContext;
  tick(count?: number): void;
  enqueue(command: Command): void;
}

function makeSim(seed: number): Sim {
  const world = generateWorld(seed, 'small');
  const state = createGameState({ seed, mapSize: 'small', rules: RULES, world, humanPlayers: 1 });
  const bus = new EventBus();
  const events = new EventQueue();
  const systems = createSystems();
  const ctx: SystemContext = { state, events, bus, rules: RULES };

  const tick = (count = 1): void => {
    for (let i = 0; i < count; i++) {
      for (const system of systems) system.update(ctx, FIXED_DT);
      state.tick += 1;
      events.drain(bus);
    }
  };

  return {
    state,
    bus,
    events,
    ctx,
    tick,
    enqueue: (command: Command) => enqueueCommand(state, command),
  };
}

function playerUnits(state: GameState, player: number): UnitState[] {
  return [...state.units.values()].filter((unit) => unit.player === player);
}

function playerBuildings(state: GameState, player: number): BuildingState[] {
  return [...state.buildings.values()].filter((building) => building.player === player);
}

function findFreeRect(state: GameState, footprint: number): { cx: number; cz: number } {
  const nav = state.navigation;
  for (let cz = 0; cz <= nav.height - footprint; cz++) {
    for (let cx = 0; cx <= nav.width - footprint; cx++) {
      let free = true;
      for (let z = cz; z < cz + footprint && free; z++) {
        for (let x = cx; x < cx + footprint; x++) {
          if (!nav.isWalkable(x, z)) {
            free = false;
            break;
          }
        }
      }
      if (free) return { cx, cz };
    }
  }
  throw new Error('nenhum footprint livre no mapa');
}

function hashState(state: GameState): number {
  let hash = 0x811c9dc5;
  const mix = (value: number): void => {
    hash ^= value | 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  };
  const q = (value: number): number => Math.round(value * 1024);

  mix(state.tick);
  const sortedUnits = [...state.units.values()].sort((a, b) => a.id - b.id);
  for (const unit of sortedUnits) {
    mix(unit.id);
    mix(q(unit.x));
    mix(q(unit.z));
    mix(q(unit.hp));
    mix(q(unit.facing));
    mix(unit.pathIndex);
    mix(unit.order.type.length);
    mix(unit.carry ? q(unit.carry.amount) : -1);
  }
  const sortedBuildings = [...state.buildings.values()].sort((a, b) => a.id - b.id);
  for (const building of sortedBuildings) {
    mix(building.id);
    mix(q(building.progress));
    mix(q(building.hp));
    for (const item of building.trainQueue) {
      mix(q(item.remaining));
    }
  }
  for (const player of state.players) {
    mix(player.gold);
    mix(player.wood);
    mix(player.stone);
    mix(player.food);
    mix(player.population);
    mix(player.populationCap);
  }
  const nodeIds = [...state.resourceNodes.keys()].sort((a, b) => a - b);
  for (const id of nodeIds) {
    const node = state.resourceNodes.get(id);
    if (node) mix(q(node.remaining));
  }
  return hash >>> 0;
}

/* ----------------------------------------------------------------------------
 * Testes
 * -------------------------------------------------------------------------- */

describe('estado inicial', () => {
  it('cria dois jogadores, bases completas e trabalhadores', () => {
    const sim = makeSim(11);
    const { state } = sim;

    expect(state.players).toHaveLength(2);
    expect(state.players[0].gold).toBe(STARTING_RESOURCES.gold);
    expect(state.players[0].isHuman).toBe(true);
    expect(state.players[1].isHuman).toBe(false);

    for (const player of [0, 1]) {
      const townhalls = playerBuildings(state, player).filter((b) => b.kind === 'townhall');
      expect(townhalls).toHaveLength(1);
      expect(townhalls[0].complete).toBe(true);
      expect(playerUnits(state, player).filter((u) => u.kind === 'worker')).toHaveLength(
        STARTING_WORKERS,
      );
    }
    expect(state.players[0].populationCap).toBeGreaterThan(0);
  });
});

describe('coleta', () => {
  it('trabalhador coletando madeira credita recursos ao jogador', () => {
    const sim = makeSim(7);
    const { state } = sim;
    const worker = playerUnits(state, 0).find((u) => u.kind === 'worker');
    expect(worker).toBeDefined();

    const nodeId = state.nextEntityId++;
    state.resourceNodes.set(nodeId, {
      id: nodeId,
      kind: 'wood',
      x: worker!.x + 1.5,
      z: worker!.z,
      remaining: 60,
      initial: 60,
    });

    const before = state.players[0].wood;
    sim.enqueue({
      type: 'gather',
      player: 0,
      entities: [worker!.id],
      targetEntity: nodeId,
      issuedAt: 0,
    });
    sim.tick(600);

    expect(state.players[0].wood).toBeGreaterThan(before);
  });
});

describe('construção', () => {
  it('comando build válido cria obra, debita custo e avança progresso', () => {
    const sim = makeSim(7);
    const { state } = sim;
    const worker = playerUnits(state, 0).find((u) => u.kind === 'worker')!;
    const spot = findFreeRect(state, buildings.house.footprint);
    const point = state.navigation.cellToWorld(spot.cx, spot.cz);
    const goldBefore = state.players[0].gold;

    sim.enqueue({
      type: 'build',
      player: 0,
      entities: [worker.id],
      kind: 'house',
      targetX: point.x,
      targetZ: point.z,
      issuedAt: 0,
    });
    sim.tick(1);

    const house = [...state.buildings.values()].find((b) => b.kind === 'house');
    expect(house).toBeDefined();
    expect(house!.complete).toBe(false);
    expect(state.players[0].gold).toBeLessThan(goldBefore);

    const progressAfterFirstTick = house!.progress;
    sim.tick(60);
    expect(house!.progress).toBeGreaterThan(progressAfterFirstTick);
  });

  it('build em célula bloqueada é rejeitado e não consome recursos', () => {
    const sim = makeSim(7);
    const { state } = sim;
    const worker = playerUnits(state, 0).find((u) => u.kind === 'worker')!;
    const townhall = playerBuildings(state, 0).find((b) => b.kind === 'townhall')!;
    const blockedPoint = state.navigation.cellToWorld(townhall.cellX, townhall.cellZ);

    let rejects = 0;
    sim.bus.on('commandRejected', () => {
      rejects += 1;
    });
    const goldBefore = state.players[0].gold;

    sim.enqueue({
      type: 'build',
      player: 0,
      entities: [worker.id],
      kind: 'house',
      targetX: blockedPoint.x,
      targetZ: blockedPoint.z,
      issuedAt: 0,
    });
    sim.tick(1);

    expect(rejects).toBe(1);
    expect(state.players[0].gold).toBe(goldBefore);
    expect([...state.buildings.values()].some((b) => b.kind === 'house')).toBe(false);
  });
});

describe('treinamento', () => {
  it('prefeitura concluída produz unidade nova e consome recursos', () => {
    const sim = makeSim(7);
    const { state } = sim;
    const townhall = playerBuildings(state, 0).find((b) => b.kind === 'townhall')!;
    const workersBefore = playerUnits(state, 0).filter((u) => u.kind === 'worker').length;
    const goldBefore = state.players[0].gold;

    sim.tick(1);
    sim.enqueue({
      type: 'train',
      player: 0,
      entities: [townhall.id],
      kind: 'worker',
      issuedAt: 0,
    });
    sim.tick(1);
    expect(state.players[0].gold).toBe(goldBefore - units.worker.cost.gold);

    sim.tick(500);
    expect(playerUnits(state, 0).filter((u) => u.kind === 'worker')).toHaveLength(workersBefore + 1);
  });
});

describe('combate', () => {
  it('unidade atacando reduz HP e alvo morto é removido', () => {
    const sim = makeSim(7);
    const { state } = sim;
    const base = playerBuildings(state, 0).find((b) => b.kind === 'townhall')!;
    const attacker = createUnit(state, RULES, 0, 'swordsman', base.x + 2, base.z);
    const victim = createUnit(state, RULES, 1, 'worker', base.x + 3, base.z);

    const hpBefore = victim.hp;
    sim.enqueue({
      type: 'attack',
      player: 0,
      entities: [attacker.id],
      targetEntity: victim.id,
      issuedAt: 0,
    });

    sim.tick(60);
    expect(victim.hp).toBeLessThan(hpBefore);

    sim.tick(200);
    expect(state.units.has(victim.id)).toBe(false);
  });
});

describe('fog of war', () => {
  it('célula da base é visível (2) e canto oposto é desconhecido (0)', () => {
    const sim = makeSim(7);
    const { state } = sim;
    sim.tick(1);

    const townhall = playerBuildings(state, 0).find((b) => b.kind === 'townhall')!;
    const cell = state.navigation.worldToCell(townhall.x, townhall.z);
    const cells = state.world.cells;
    const nearIndex = cell.cz * cells + cell.cx;
    expect(state.fog[0].visible[nearIndex]).toBe(2);
    expect(state.fog[0].explored[nearIndex]).toBe(1);

    const farIndex = (cells - 1) * cells + (cells - 1);
    expect(state.fog[0].visible[farIndex]).toBe(0);
    expect(state.fog[0].explored[farIndex]).toBe(0);
  });
});

describe('vitória', () => {
  it('jogador sem unidades nem construções é derrotado e define vencedor', () => {
    const sim = makeSim(7);
    const { state } = sim;

    for (const unit of playerUnits(state, 1)) removeUnit(state, unit.id);
    for (const building of playerBuildings(state, 1)) removeBuilding(state, building.id);

    sim.tick(1);

    expect(state.players[1].defeated).toBe(true);
    expect(state.gameOver).not.toBeNull();
    expect(state.gameOver!.winner).toBe(0);
  });
});

describe('comandos', () => {
  it('comando em entidade alheia é rejeitado e não move a unidade', () => {
    const sim = makeSim(7);
    const { state } = sim;
    const enemy = playerUnits(state, 1)[0];
    expect(enemy).toBeDefined();
    const startX = enemy.x;
    const startZ = enemy.z;

    let rejects = 0;
    sim.bus.on('commandRejected', () => {
      rejects += 1;
    });

    sim.enqueue({
      type: 'move',
      player: 0,
      entities: [enemy.id],
      targetX: startX + 5,
      targetZ: startZ,
      issuedAt: 0,
    });
    sim.tick(1);

    expect(rejects).toBe(1);
    expect(Math.abs(enemy.x - startX)).toBeLessThan(0.5);
    expect(Math.abs(enemy.z - startZ)).toBeLessThan(0.5);
  });
});

describe('determinismo', () => {
  function runScenario(seed: number): GameState {
    const sim = makeSim(seed);
    const { state } = sim;
    const worker = playerUnits(state, 0).find((u) => u.kind === 'worker')!;
    const nodeId = state.nextEntityId++;
    state.resourceNodes.set(nodeId, {
      id: nodeId,
      kind: 'wood',
      x: worker.x + 2,
      z: worker.z,
      remaining: 40,
      initial: 40,
    });
    sim.enqueue({
      type: 'gather',
      player: 0,
      entities: [worker.id],
      targetEntity: nodeId,
      issuedAt: 0,
    });
    sim.tick(120);

    const townhall = playerBuildings(state, 0).find((b) => b.kind === 'townhall');
    if (townhall) {
      sim.enqueue({
        type: 'train',
        player: 0,
        entities: [townhall.id],
        kind: 'worker',
        issuedAt: 120,
      });
    }
    sim.tick(200);
    return state;
  }

  it('mesma seed e mesmos comandos produzem o mesmo hash de estado', () => {
    const a = hashState(runScenario(21));
    const b = hashState(runScenario(21));
    expect(a).toBe(b);
  });

  it('seeds diferentes divergem', () => {
    const a = hashState(runScenario(21));
    const b = hashState(runScenario(22));
    expect(a).not.toBe(b);
  });
});
