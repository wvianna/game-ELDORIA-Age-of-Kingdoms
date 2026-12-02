import { describe, expect, it } from 'vitest';
import type { Cost } from '@/core/Definitions';
import type { ArmorType, AttackType, BuildingKind, FactionId, UnitKind } from '@/core/Types';
import type { ResourceKind } from '@/core/WorldData';
import { GAME_RULES } from './index';

const UNIT_KINDS = [
  'worker',
  'swordsman',
  'archer',
  'spearman',
  'knight',
  'mage',
  'priest',
  'catapult',
] as const satisfies readonly UnitKind[];

const BUILDING_KINDS = [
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
] as const satisfies readonly BuildingKind[];

const ATTACK_TYPES = ['melee', 'pierce', 'siege', 'magic'] as const satisfies readonly AttackType[];
const ARMOR_TYPES = ['light', 'medium', 'heavy', 'building'] as const satisfies readonly ArmorType[];
const FACTION_IDS = ['dawn', 'horde'] as const satisfies readonly FactionId[];
const RESOURCE_KINDS = ['gold', 'wood', 'stone', 'food'] as const satisfies readonly ResourceKind[];

function costTotal(cost: Cost): number {
  return cost.gold + cost.wood + cost.stone + cost.food;
}

/** TTK sem counters: armadura plana e um multiplicador nunca aplicado. */
function secondsToKill(attacker: UnitKind, defender: UnitKind): number {
  const a = GAME_RULES.units[attacker];
  const d = GAME_RULES.units[defender];
  const damagePerHit = Math.max(1, a.attack - d.armor);
  return d.hp / (damagePerHit / a.attackCooldown);
}

describe('cobertura das definições', () => {
  it('contém exatamente as 8 unidades e as 11 construções', () => {
    expect(Object.keys(GAME_RULES.units)).toHaveLength(UNIT_KINDS.length);
    expect(Object.keys(GAME_RULES.buildings)).toHaveLength(BUILDING_KINDS.length);

    for (const kind of UNIT_KINDS) {
      expect(GAME_RULES.units[kind]).toBeDefined();
      expect(GAME_RULES.units[kind].kind).toBe(kind);
    }
    for (const kind of BUILDING_KINDS) {
      expect(GAME_RULES.buildings[kind]).toBeDefined();
      expect(GAME_RULES.buildings[kind].kind).toBe(kind);
    }
  });

  it('contém as duas facções com nome para toda unidade e construção', () => {
    for (const id of FACTION_IDS) {
      const theme = GAME_RULES.factions[id];
      expect(theme).toBeDefined();
      expect(theme.id).toBe(id);
      for (const kind of UNIT_KINDS) {
        expect(theme.unitNames[kind].length).toBeGreaterThan(0);
      }
      for (const kind of BUILDING_KINDS) {
        expect(theme.buildingNames[kind].length).toBeGreaterThan(0);
      }
    }
  });
});

describe('invariantes de unidades', () => {
  it('worker é a unidade mais barata em ouro', () => {
    for (const kind of UNIT_KINDS) {
      if (kind === 'worker') continue;
      expect(GAME_RULES.units[kind].cost.gold).toBeGreaterThan(GAME_RULES.units.worker.cost.gold);
    }
  });

  it('knight tem o maior hp entre unidades não-siege', () => {
    for (const kind of UNIT_KINDS) {
      if (kind === 'knight' || kind === 'catapult') continue;
      expect(GAME_RULES.units[kind].hp).toBeLessThan(GAME_RULES.units.knight.hp);
    }
  });

  it('catapult tem o maior alcance', () => {
    for (const kind of UNIT_KINDS) {
      if (kind === 'catapult') continue;
      expect(GAME_RULES.units[kind].range).toBeLessThan(GAME_RULES.units.catapult.range);
    }
  });

  it('nenhuma unidade custa zero em todos os recursos', () => {
    for (const kind of UNIT_KINDS) {
      expect(costTotal(GAME_RULES.units[kind].cost)).toBeGreaterThan(0);
    }
  });

  it('tempos de treino e de construção são positivos', () => {
    for (const kind of UNIT_KINDS) {
      expect(GAME_RULES.units[kind].trainTime).toBeGreaterThan(0);
    }
    for (const kind of BUILDING_KINDS) {
      expect(GAME_RULES.buildings[kind].buildTime).toBeGreaterThan(0);
    }
  });
});

describe('invariantes de construções', () => {
  it('todo trains referencia uma unidade existente', () => {
    for (const kind of BUILDING_KINDS) {
      const trains = GAME_RULES.buildings[kind].trains;
      if (trains === null) continue;
      for (const unitKind of trains) {
        expect(GAME_RULES.units[unitKind].kind).toBe(unitKind);
      }
    }
  });

  it('todo dropOff referencia um recurso existente', () => {
    const valid = new Set<ResourceKind>(RESOURCE_KINDS);
    for (const kind of BUILDING_KINDS) {
      const dropOff = GAME_RULES.buildings[kind].dropOff;
      if (dropOff === null) continue;
      for (const resource of dropOff) {
        expect(valid.has(resource)).toBe(true);
      }
    }
  });

  it('townhall é a construção mais cara em custo total', () => {
    const townhallTotal = costTotal(GAME_RULES.buildings.townhall.cost);
    for (const kind of BUILDING_KINDS) {
      if (kind === 'townhall') continue;
      expect(costTotal(GAME_RULES.buildings[kind].cost)).toBeLessThan(townhallTotal);
    }
  });
});

describe('matriz de counters', () => {
  it('todo multiplicador é positivo', () => {
    for (const attack of ATTACK_TYPES) {
      for (const armor of ARMOR_TYPES) {
        expect(GAME_RULES.counters[attack][armor]).toBeGreaterThan(0);
      }
    }
  });

  it('respeita as relações do memorial §11', () => {
    const c = GAME_RULES.counters;
    expect(c.melee.light).toBeGreaterThan(c.melee.building);
    expect(c.pierce.light).toBeGreaterThan(c.pierce.heavy);
    expect(c.pierce.medium).toBeGreaterThan(c.pierce.heavy);
    expect(c.pierce.building).toBeLessThan(c.pierce.heavy);
    expect(c.siege.building).toBeGreaterThan(c.siege.light);
    expect(c.magic.heavy).toBeGreaterThan(c.magic.light);
  });
});

describe('ritmo de combate', () => {
  it('espadachim mata arqueiro mais rápido do que arqueiro mata espadachim', () => {
    expect(secondsToKill('swordsman', 'archer')).toBeLessThan(secondsToKill('archer', 'swordsman'));
  });
});
