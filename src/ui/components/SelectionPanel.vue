<script setup lang="ts">
import { computed } from 'vue';
import type { GameRules } from '@/core/Definitions';
import type { BuildingState, Snapshot, UnitState } from '@/core/GameState';
import type { BuildingKind, EntityId, FactionId, UnitKind } from '@/core/Types';

const props = defineProps<{
  snapshot: Snapshot | null;
  revision: number;
  selection: readonly EntityId[];
  rules: GameRules;
}>();

const GLYPHS: Readonly<Record<UnitKind, string>> = {
  worker: '⛏',
  swordsman: '⚔',
  archer: '➶',
  spearman: '↟',
  knight: '♞',
  mage: '✦',
  priest: '✚',
  catapult: '⌂',
};

const live = computed(() => {
  void props.revision;
  return props.snapshot;
});

const units = computed<UnitState[]>(() => {
  const snapshot = live.value;
  if (!snapshot) return [];
  const out: UnitState[] = [];
  for (const id of props.selection) {
    const unit = snapshot.units.get(id);
    if (unit) out.push(unit);
  }
  return out;
});

const buildings = computed<BuildingState[]>(() => {
  const snapshot = live.value;
  if (!snapshot) return [];
  const out: BuildingState[] = [];
  for (const id of props.selection) {
    const building = snapshot.buildings.get(id);
    if (building) out.push(building);
  }
  return out;
});

const singleUnit = computed<UnitState | null>(() => (units.value.length === 1 ? units.value[0] : null));

const totalHp = computed(() => units.value.reduce((sum, unit) => sum + unit.hp, 0));
const totalMaxHp = computed(() => units.value.reduce((sum, unit) => sum + unit.maxHp, 0));

const unitBreakdown = computed(() => {
  const counts = new Map<UnitKind, number>();
  const samples = new Map<UnitKind, UnitState>();
  for (const unit of units.value) {
    counts.set(unit.kind, (counts.get(unit.kind) ?? 0) + 1);
    samples.set(unit.kind, unit);
  }
  return [...counts.entries()].map(([kind, count]) => ({
    kind,
    count,
    name: unitName(kind, samples.get(kind)),
  }));
});

function factionOf(playerId: number): FactionId {
  return live.value?.players.find((player) => player.id === playerId)?.faction ?? 'dawn';
}

function unitName(kind: UnitKind, sample?: UnitState): string {
  const faction = props.rules.factions[factionOf(sample?.player ?? 0)];
  return faction?.unitNames[kind] ?? props.rules.units[kind].name;
}

function buildingName(building: BuildingState): string {
  const faction = props.rules.factions[factionOf(building.player)];
  return faction?.buildingNames[building.kind] ?? props.rules.buildings[building.kind].name;
}

function queuedName(kind: UnitKind, building: BuildingState): string {
  const faction = props.rules.factions[factionOf(building.player)];
  return faction?.unitNames[kind] ?? props.rules.units[kind].name;
}

function percent(current: number, max: number): number {
  if (max <= 0) return 0;
  return Math.max(0, Math.min(100, (current / max) * 100));
}

function unitDefinition(unit: UnitState) {
  return props.rules.units[unit.kind];
}

function glyphFor(kind: UnitKind): string {
  return GLYPHS[kind] ?? '•';
}

function buildingGlyph(kind: BuildingKind): string {
  return kind === 'tower' ? '♜' : '⌂';
}
</script>

<template>
  <aside class="selection-panel eld-panel" aria-label="Seleção" data-testid="selection-panel">
    <p v-if="units.length === 0 && buildings.length === 0" class="empty">
      Nenhuma unidade selecionada.
    </p>

    <template v-if="singleUnit">
      <div class="unit-head">
        <span class="portrait" aria-hidden="true">{{ glyphFor(singleUnit.kind) }}</span>
        <div class="identity">
          <span class="eld-title" data-testid="selection-name">{{ unitName(singleUnit.kind, singleUnit) }}</span>
          <span class="hp-label eld-numeric" data-testid="selection-hp">
            {{ Math.ceil(singleUnit.hp) }} / {{ singleUnit.maxHp }}
          </span>
        </div>
      </div>
      <div class="hp-track" aria-hidden="true">
        <div class="hp-fill" :style="{ width: `${percent(singleUnit.hp, singleUnit.maxHp)}%` }" />
      </div>
      <dl class="attributes">
        <div><dt>Ataque</dt><dd class="eld-numeric">{{ unitDefinition(singleUnit).attack }}</dd></div>
        <div><dt>Armadura</dt><dd class="eld-numeric">{{ unitDefinition(singleUnit).armor }}</dd></div>
        <div><dt>Alcance</dt><dd class="eld-numeric">{{ unitDefinition(singleUnit).range }}</dd></div>
        <div><dt>Velocidade</dt><dd class="eld-numeric">{{ unitDefinition(singleUnit).speed }}</dd></div>
      </dl>
      <p v-if="singleUnit.carry" class="carry" data-testid="selection-carry">
        Carregando {{ singleUnit.carry.amount }} de {{ singleUnit.carry.kind }}.
      </p>
    </template>

    <template v-else-if="units.length > 1">
      <div class="group-head">
        <span class="eld-title" data-testid="selection-count">{{ units.length }} unidades</span>
        <span class="hp-label eld-numeric" data-testid="selection-hp">
          {{ Math.ceil(totalHp) }} / {{ totalMaxHp }}
        </span>
      </div>
      <div class="hp-track" aria-hidden="true">
        <div class="hp-fill" :style="{ width: `${percent(totalHp, totalMaxHp)}%` }" />
      </div>
      <ul class="breakdown">
        <li v-for="entry in unitBreakdown" :key="entry.kind">
          <span aria-hidden="true">{{ glyphFor(entry.kind) }}</span>
          {{ entry.name }}
          <span class="eld-numeric count">×{{ entry.count }}</span>
        </li>
      </ul>
    </template>

    <div v-if="buildings.length > 0" class="buildings">
      <div v-for="building in buildings" :key="building.id" class="building" data-testid="selection-building">
        <div class="unit-head">
          <span class="portrait" aria-hidden="true">{{ buildingGlyph(building.kind) }}</span>
          <div class="identity">
            <span class="eld-title">{{ buildingName(building) }}</span>
            <span class="hp-label eld-numeric">{{ Math.ceil(building.hp) }} / {{ building.maxHp }}</span>
          </div>
        </div>
        <div class="hp-track" aria-hidden="true">
          <div class="hp-fill" :style="{ width: `${percent(building.hp, building.maxHp)}%` }" />
        </div>

        <div v-if="!building.complete" class="progress">
          <span class="progress-label">Obra</span>
          <div class="progress-track" aria-hidden="true">
            <div class="progress-fill" :style="{ width: `${percent(building.progress, 1)}%` }" />
          </div>
          <span class="eld-numeric">{{ Math.round(building.progress * 100) }}%</span>
        </div>

        <div v-if="building.complete && rules.buildings[building.kind].trains" class="queue">
          <span class="queue-label">Fila de treino</span>
          <ol v-if="building.trainQueue.length > 0">
            <li v-for="(item, index) in building.trainQueue" :key="`${building.id}-${index}`">
              {{ queuedName(item.kind, building) }}
              <span class="eld-numeric">{{ Math.ceil(item.remaining) }}s</span>
            </li>
          </ol>
          <p v-else class="queue-empty">Vazia</p>
        </div>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.selection-panel {
  position: absolute;
  left: 0.75rem;
  bottom: 0.75rem;
  width: 17.5rem;
  max-width: min(17.5rem, calc(50vw - 1rem));
  max-height: 15rem;
  overflow-y: auto;
  padding: 0.6rem 0.75rem;
}

.empty {
  margin: 0;
  color: var(--eld-text-dim, #bdb091);
  font-size: 0.82rem;
}

.unit-head {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}

.portrait {
  display: grid;
  place-items: center;
  width: 2.2rem;
  height: 2.2rem;
  border: 1px solid var(--eld-gold-500, #b8943f);
  border-radius: 3px;
  background: radial-gradient(circle at 35% 30%, #3d2c15, #171009);
  color: var(--eld-gold-300, #ecd28b);
  font-size: 1.15rem;
  flex: none;
}

.identity {
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
  min-width: 0;
}

.identity .eld-title {
  font-size: 0.85rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hp-label {
  color: var(--eld-text-dim, #bdb091);
  font-size: 0.78rem;
}

.hp-track,
.progress-track {
  height: 6px;
  margin-top: 0.35rem;
  border: 1px solid rgb(0 0 0 / 55%);
  border-radius: 2px;
  background: #150e07;
  overflow: hidden;
}

.hp-fill {
  height: 100%;
  background: linear-gradient(90deg, #7fae55, #a9cf72);
}

.attributes {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.15rem 0.75rem;
  margin: 0.5rem 0 0;
}

.attributes div {
  display: flex;
  justify-content: space-between;
  gap: 0.4rem;
}

.attributes dt {
  color: var(--eld-text-dim, #bdb091);
  font-size: 0.75rem;
}

.attributes dd {
  margin: 0;
  color: var(--eld-parchment, #f0e2be);
  font-size: 0.78rem;
}

.carry {
  margin: 0.45rem 0 0;
  color: var(--eld-gold-300, #ecd28b);
  font-size: 0.76rem;
}

.group-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
}

.group-head .eld-title {
  font-size: 0.85rem;
}

.breakdown {
  list-style: none;
  margin: 0.5rem 0 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem 0.8rem;
  color: var(--eld-text-dim, #bdb091);
  font-size: 0.76rem;
}

.breakdown li {
  display: flex;
  align-items: center;
  gap: 0.3rem;
}

.breakdown .count {
  color: var(--eld-parchment, #f0e2be);
}

.buildings {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  margin-top: 0.65rem;
}

.building + .building {
  border-top: 1px solid var(--eld-stone-700, #3c352a);
  padding-top: 0.55rem;
}

.progress {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  margin-top: 0.4rem;
  font-size: 0.74rem;
  color: var(--eld-text-dim, #bdb091);
}

.progress-track {
  flex: 1;
  margin: 0;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #9a7c33, #d9b24a);
}

.queue {
  margin-top: 0.4rem;
  font-size: 0.74rem;
  color: var(--eld-text-dim, #bdb091);
}

.queue-label {
  display: block;
  margin-bottom: 0.15rem;
  font-size: 0.7rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.queue ol {
  margin: 0;
  padding-left: 1.1rem;
  color: var(--eld-parchment, #f0e2be);
}

.queue li {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
}

.queue-empty {
  margin: 0;
}
</style>
