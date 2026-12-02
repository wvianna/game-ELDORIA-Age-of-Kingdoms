import { Game } from './src/core/Game';
import { createAIController } from './src/ai/AIController';
import { generateWorld } from './src/procedural/terrain';

const world = generateWorld(1234, 'small');
const game = new Game({ world, seed: 1234, mapSize: 'small', humanPlayers: 1 });
const ai = createAIController(1, 'normal');

let firstDamage: number | null = null;
let firstAttackOrder: number | null = null;
let aiMilitary = 0;
const marks: string[] = [];

for (let tick = 0; tick < 15000; tick++) {
  ai.update(game);
  game.step();

  for (const u of game.state.units.values()) {
    if (u.player === 1 && u.kind !== 'worker' && u.order.type === 'attackMove' && firstAttackOrder === null) {
      firstAttackOrder = game.state.tick;
      marks.push(`attackMove tick ${game.state.tick}`);
    }
    if (u.player === 1 && u.kind !== 'worker') aiMilitary = Math.max(aiMilitary, aiMilitary + 0);
  }
  if (firstDamage === null) {
    for (const u of game.state.units.values()) {
      if (u.player === 0 && u.hp < u.maxHp) firstDamage = game.state.tick;
    }
    for (const b of game.state.buildings.values()) {
      if (b.player === 0 && b.hp < b.maxHp) firstDamage = game.state.tick;
    }
  }
  if (game.state.tick % 1500 === 0) {
    const mil = [...game.state.units.values()].filter((u) => u.player === 1 && u.kind !== 'worker').length;
    marks.push(`tick ${game.state.tick}: ai mil ${mil}, human hp ${[...game.state.units.values()].filter((u) => u.player === 0).length} units`);
  }
  if (firstDamage !== null) break;
}

const aiUnits = [...game.state.units.values()].filter((u) => u.player === 1);
console.log(JSON.stringify({ firstDamage, firstAttackOrder, marks, aiUnits: aiUnits.map((u) => ({ id: u.id, kind: u.kind, x: Math.round(u.x), z: Math.round(u.z) })) }, null, 2));
