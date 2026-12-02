import { describe, expect, it } from 'vitest';
import { FIXED_DT } from '@/core/Configuration';
import type { Command } from '@/core/Command';
import { EventBus, EventQueue } from '@/core/EventBus';
import type { GameState } from '@/core/GameState';
import { GAME_RULES } from '@/data';
import { createGameState } from '@/entities/createState';
import { generateWorld } from '@/procedural/terrain';
import { createSystems, enqueueCommand, type SystemContext } from '@/systems';

/**
 * Fluxo econômico com as regras reais: selecionar os quatro trabalhadores e
 * mandar todos ao mesmo nó é a primeira ação do jogador em qualquer partida.
 * A entrega precisa acontecer mesmo com as unidades disputando o mesmo caminho
 * até o centro do reino.
 */
function makeSim(seed: number) {
  const world = generateWorld(seed, 'small');
  const state = createGameState({
    seed,
    mapSize: 'small',
    rules: GAME_RULES,
    world,
    humanPlayers: 1,
  });
  const bus = new EventBus();
  const events = new EventQueue();
  const systems = createSystems();
  const ctx: SystemContext = { state, events, bus, rules: GAME_RULES };

  const tick = (count: number): void => {
    for (let i = 0; i < count; i++) {
      for (const system of systems) system.update(ctx, FIXED_DT);
      state.tick += 1;
      events.drain(bus);
    }
  };

  return { state, tick, enqueue: (command: Command) => enqueueCommand(state, command) };
}

function playerUnits(state: GameState, player: number) {
  return [...state.units.values()].filter((unit) => unit.player === player);
}

function distance(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

describe('fluxo de coleta com as regras do jogo', () => {
  it('quatro trabalhadores entregam madeira no centro do reino', () => {
    const sim = makeSim(1234);
    const workers = playerUnits(sim.state, 0).filter((unit) => unit.kind === 'worker');
    const hall = [...sim.state.buildings.values()].find(
      (building) => building.player === 0 && building.kind === 'townhall',
    );
    expect(workers).toHaveLength(4);
    expect(hall).toBeDefined();

    const wood = [...sim.state.resourceNodes.values()]
      .filter((node) => node.kind === 'wood')
      .sort((a, b) => distance(a, hall!) - distance(b, hall!))[0];
    expect(wood).toBeDefined();

    const before = sim.state.players[0].wood;
    sim.enqueue({
      type: 'gather',
      player: 0,
      entities: workers.map((worker) => worker.id),
      targetEntity: wood.id,
      issuedAt: 0,
    });

    // 90 s: caminhada até o nó (~18 unidades), extração e volta ao centro.
    sim.tick(90 * 30);

    expect(sim.state.players[0].wood).toBeGreaterThan(before);
  });
});
