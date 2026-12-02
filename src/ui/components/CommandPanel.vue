<script setup lang="ts">
import { computed, ref } from 'vue';
import type { BuildingDefinition, Cost, GameRules, UnitDefinition } from '@/core/Definitions';
import { POPULATION_CAP_HARD } from '@/core/Definitions';
import { canAfford } from '@/core/GameState';
import type { BuildingState, PlayerState, Snapshot, UnitState } from '@/core/GameState';
import type { BuildingKind, EntityId, UnitKind } from '@/core/Types';
import type { CommandDraft, InteractionMode } from '@/ui/stores/gameStore';

const props = defineProps<{
  snapshot: Snapshot | null;
  revision: number;
  selection: readonly EntityId[];
  rules: GameRules;
  interaction: InteractionMode | null;
}>();

const emit = defineEmits<{
  command: [command: CommandDraft];
  mode: [mode: InteractionMode | null];
}>();

const showBuild = ref(false);

const live = computed(() => {
  void props.revision;
  return props.snapshot;
});

const player = computed<PlayerState | null>(
  () => live.value?.players.find((candidate) => candidate.isHuman) ?? null,
);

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

const workers = computed(() => units.value.filter((unit) => props.rules.units[unit.kind].canBuild));

const gatherers = computed(() => units.value.filter((unit) => props.rules.units[unit.kind].canGather));

const buildOptions = computed(() =>
  Object.values(props.rules.buildings).map((definition) => ({
    definition,
    reason: costReason(definition.cost),
  })),
);

interface TrainOption {
  readonly kind: UnitKind;
  readonly definition: UnitDefinition;
  readonly buildings: readonly EntityId[];
  readonly reason: string | null;
}

const trainOptions = computed<TrainOption[]>(() => {
  const grouped = new Map<UnitKind, EntityId[]>();
  for (const building of buildings.value) {
    if (!building.complete) continue;
    const trains = props.rules.buildings[building.kind].trains;
    if (!trains) continue;
    for (const kind of trains) {
      const list = grouped.get(kind);
      if (list) list.push(building.id);
      else grouped.set(kind, [building.id]);
    }
  }

  return [...grouped.entries()].map(([kind, ids]) => {
    const definition = props.rules.units[kind];
    const reason = trainReason(definition);
    return { kind, definition, buildings: ids, reason };
  });
});

const unfinished = computed(() => buildings.value.filter((building) => !building.complete));

const hasNoActions = computed(
  () => units.value.length === 0 && buildings.value.length === 0,
);

function costReason(cost: Cost): string | null {
  const owner = player.value;
  if (!owner) return 'Nenhum jogador humano na partida.';
  if (canAfford(owner, cost)) return null;
  const missing: string[] = [];
  if (owner.gold < cost.gold) missing.push(`${cost.gold - owner.gold} de ouro`);
  if (owner.wood < cost.wood) missing.push(`${cost.wood - owner.wood} de madeira`);
  if (owner.stone < cost.stone) missing.push(`${cost.stone - owner.stone} de pedra`);
  if (owner.food < cost.food) missing.push(`${cost.food - owner.food} de alimento`);
  return `Falta ${missing.join(', ')}.`;
}

function queuedPopulation(): number {
  const snapshot = live.value;
  const owner = player.value;
  if (!snapshot || !owner) return 0;
  let queued = 0;
  for (const building of snapshot.buildings.values()) {
    if (building.player !== owner.id) continue;
    for (const item of building.trainQueue) {
      queued += props.rules.units[item.kind].population;
    }
  }
  return queued;
}

function trainReason(definition: UnitDefinition): string | null {
  const owner = player.value;
  if (!owner) return 'Nenhum jogador humano na partida.';
  if (!canAfford(owner, definition.cost)) return costReason(definition.cost);
  const cap = Math.min(owner.populationCap, POPULATION_CAP_HARD);
  if (owner.population + queuedPopulation() + definition.population > cap) {
    return 'Limite populacional atingido.';
  }
  return null;
}

function costLabel(cost: Cost): string {
  const parts: string[] = [];
  if (cost.gold > 0) parts.push(`${cost.gold} ouro`);
  if (cost.wood > 0) parts.push(`${cost.wood} madeira`);
  if (cost.stone > 0) parts.push(`${cost.stone} pedra`);
  if (cost.food > 0) parts.push(`${cost.food} alimento`);
  return parts.join(' · ');
}

function unitLabel(kind: UnitKind): string {
  const owner = player.value;
  const faction = owner ? props.rules.factions[owner.faction] : null;
  return faction?.unitNames[kind] ?? props.rules.units[kind].name;
}

function buildingLabel(definition: BuildingDefinition): string {
  const owner = player.value;
  const faction = owner ? props.rules.factions[owner.faction] : null;
  return faction?.buildingNames[definition.kind] ?? definition.name;
}

function isActive(type: InteractionMode['type'], kind?: BuildingKind): boolean {
  const mode = props.interaction;
  if (!mode || mode.type !== type) return false;
  return kind === undefined || (mode.type === 'build' && mode.kind === kind);
}

function setMode(mode: InteractionMode | null): void {
  emit('mode', mode);
}

function toggleBuild(): void {
  showBuild.value = !showBuild.value;
}

function chooseBuild(kind: BuildingKind): void {
  showBuild.value = false;
  setMode({ type: 'build', kind });
}

function stop(): void {
  const owner = player.value;
  if (!owner || units.value.length === 0) return;
  emit('command', {
    type: 'stop',
    player: owner.id,
    entities: units.value.map((unit) => unit.id),
  });
}

function train(option: TrainOption): void {
  const owner = player.value;
  if (!owner || option.reason !== null) return;
  emit('command', {
    type: 'train',
    player: owner.id,
    entities: [...option.buildings].sort((a, b) => a - b),
    kind: option.kind,
  });
}

function cancelConstruction(buildingId: EntityId): void {
  const owner = player.value;
  if (!owner) return;
  emit('command', { type: 'cancelConstruction', player: owner.id, entities: [buildingId] });
}
</script>

<template>
  <aside class="command-panel eld-panel" aria-label="Comandos" data-testid="command-panel">
    <p v-if="hasNoActions" class="empty">Selecione uma unidade ou construção.</p>

    <div v-else class="command-body">
      <div v-if="units.length > 0" class="slot-grid" role="group" aria-label="Comandos de unidade">
        <button
          type="button"
          class="slot"
          data-testid="cmd-move"
          :class="{ active: isActive('move') }"
          :aria-pressed="isActive('move')"
          title="Mover: clique no destino"
          @click="setMode({ type: 'move' })"
        >
          <span class="slot-icon" aria-hidden="true">➤</span>
          <span class="slot-label">Mover</span>
        </button>

        <button
          type="button"
          class="slot"
          data-testid="cmd-attack"
          :class="{ active: isActive('attack') }"
          :aria-pressed="isActive('attack')"
          title="Atacar: clique em uma unidade ou construção inimiga"
          @click="setMode({ type: 'attack' })"
        >
          <span class="slot-icon" aria-hidden="true">⚔</span>
          <span class="slot-label">Atacar</span>
        </button>

        <button
          type="button"
          class="slot"
          data-testid="cmd-attack-move"
          :class="{ active: isActive('attackMove') }"
          :aria-pressed="isActive('attackMove')"
          title="Mover-Atacando (A): avança e engaja o que encontrar"
          @click="setMode({ type: 'attackMove' })"
        >
          <span class="slot-icon" aria-hidden="true">⤢</span>
          <span class="slot-label">Mover-Atacando <kbd>A</kbd></span>
        </button>

        <button
          type="button"
          class="slot"
          data-testid="cmd-stop"
          title="Parar (S): cancela a ordem atual"
          @click="stop"
        >
          <span class="slot-icon" aria-hidden="true">■</span>
          <span class="slot-label">Parar <kbd>S</kbd></span>
        </button>

        <button
          v-if="gatherers.length > 0"
          type="button"
          class="slot"
          data-testid="cmd-gather"
          :class="{ active: isActive('gather') }"
          :aria-pressed="isActive('gather')"
          title="Coletar: clique em um nó de recurso"
          @click="setMode({ type: 'gather' })"
        >
          <span class="slot-icon" aria-hidden="true">⛏</span>
          <span class="slot-label">Coletar</span>
        </button>

        <button
          v-if="workers.length > 0"
          type="button"
          class="slot"
          data-testid="cmd-build"
          :class="{ active: props.interaction?.type === 'build' }"
          :aria-expanded="showBuild"
          title="Construir: escolha uma obra e clique no terreno"
          @click="toggleBuild"
        >
          <span class="slot-icon" aria-hidden="true">⌂</span>
          <span class="slot-label">Construir</span>
        </button>
      </div>

      <div v-if="buildings.length > 0" class="slot-grid" role="group" aria-label="Comandos de construção">
        <button
          v-for="option in trainOptions"
          :key="option.kind"
          type="button"
          class="slot slot--train"
          :data-testid="`train-${option.kind}`"
          :disabled="option.reason !== null"
          :title="option.reason ?? `Treinar ${option.definition.name} em ${option.definition.trainTime}s`"
          @click="train(option)"
        >
          <span class="slot-icon" aria-hidden="true">♟</span>
          <span class="slot-label">
            {{ unitLabel(option.kind) }}
            <span class="slot-cost">{{ costLabel(option.definition.cost) }} · {{ option.definition.trainTime }}s</span>
          </span>
        </button>

        <button
          v-for="building in unfinished"
          :key="`cancel-${building.id}`"
          type="button"
          class="slot slot--danger"
          data-testid="cmd-cancel-construction"
          title="Cancelar obra (Delete): devolve 75% do custo"
          @click="cancelConstruction(building.id)"
        >
          <span class="slot-icon" aria-hidden="true">✕</span>
          <span class="slot-label">Cancelar obra</span>
        </button>

        <p
          v-if="trainOptions.length === 0 && unfinished.length === 0"
          class="building-note"
        >
          Sem ações disponíveis para esta construção.
        </p>
      </div>
    </div>

    <div v-if="showBuild && workers.length > 0" class="build-menu" role="group" aria-label="Construções">
      <p class="build-menu-title">Escolha a obra</p>
      <div class="build-grid">
        <button
          v-for="option in buildOptions"
          :key="option.definition.kind"
          type="button"
          class="build-option"
          :data-testid="`build-${option.definition.kind}`"
          :disabled="option.reason !== null"
          :title="option.reason ?? `Construir ${buildingLabel(option.definition)}`"
          @click="chooseBuild(option.definition.kind)"
        >
          <span class="build-name">{{ buildingLabel(option.definition) }}</span>
          <span class="build-cost">{{ costLabel(option.definition.cost) }}</span>
          <span class="build-time">{{ option.definition.buildTime }}s</span>
        </button>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.command-panel {
  position: absolute;
  left: 50%;
  bottom: 0.75rem;
  transform: translateX(-50%);
  min-width: 19rem;
  max-width: min(38rem, 60vw);
  padding: 0.5rem 0.6rem;
}

.empty {
  margin: 0;
  color: var(--eld-text-dim, #bdb091);
  font-size: 0.8rem;
  text-align: center;
}

.command-body {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.slot-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.slot {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  min-width: 4.6rem;
  padding: 0.35rem 0.5rem;
  border: 1px solid var(--eld-stone-500, #5c5343);
  border-radius: 3px;
  background: linear-gradient(180deg, #332514, #1b120a);
  color: var(--eld-text, #ece0c4);
  font-size: 0.76rem;
  cursor: pointer;
}

.slot:hover:not(:disabled) {
  border-color: var(--eld-gold-400, #d9b24a);
  background: linear-gradient(180deg, #3f2e19, #23180d);
}

.slot.active {
  border-color: var(--eld-gold-300, #ecd28b);
  box-shadow: inset 0 0 0 1px var(--eld-gold-500, #b8943f);
}

.slot:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.slot--danger {
  border-color: #7a4034;
}

.slot-icon {
  color: var(--eld-gold-400, #d9b24a);
  font-size: 0.95rem;
}

.slot-label {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  line-height: 1.2;
}

.slot-cost {
  color: var(--eld-text-dim, #bdb091);
  font-size: 0.66rem;
}

kbd {
  display: inline-block;
  padding: 0 0.25rem;
  border: 1px solid var(--eld-stone-500, #5c5343);
  border-radius: 2px;
  color: var(--eld-gold-300, #ecd28b);
  font-family: var(--eld-font-numeric, monospace);
  font-size: 0.62rem;
}

.building-note {
  margin: 0;
  color: var(--eld-text-dim, #bdb091);
  font-size: 0.76rem;
}

.build-menu {
  margin-top: 0.5rem;
  padding-top: 0.5rem;
  border-top: 1px solid var(--eld-stone-700, #3c352a);
}

.build-menu-title {
  margin: 0 0 0.35rem;
  color: var(--eld-gold-300, #ecd28b);
  font-family: var(--eld-font-display, Georgia, serif);
  font-size: 0.75rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.build-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr));
  gap: 0.3rem;
}

.build-option {
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
  padding: 0.35rem 0.45rem;
  border: 1px solid var(--eld-stone-500, #5c5343);
  border-radius: 3px;
  background: #1b120a;
  text-align: left;
  cursor: pointer;
}

.build-option:hover:not(:disabled) {
  border-color: var(--eld-gold-400, #d9b24a);
}

.build-option:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.build-name {
  color: var(--eld-parchment, #f0e2be);
  font-size: 0.76rem;
}

.build-cost,
.build-time {
  color: var(--eld-text-dim, #bdb091);
  font-size: 0.66rem;
}
</style>
