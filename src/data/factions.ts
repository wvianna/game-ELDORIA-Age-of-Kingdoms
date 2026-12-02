import type { FactionTheme } from '@/core/Definitions';
import type { FactionId } from '@/core/Types';

/**
 * Identidade nominal e visual (memorial §6). Os atributos são compartilhados
 * pelas duas facções; aqui só muda o que o jogador lê e vê.
 */
export const FACTION_THEMES = {
  dawn: {
    id: 'dawn',
    name: 'Kingdom of Dawn',
    colorPrimary: 0xd9b24a,
    colorSecondary: 0x2e4f8f,
    unitNames: {
      worker: 'Trabalhador',
      swordsman: 'Espadachim',
      archer: 'Arqueiro',
      spearman: 'Lanceiro',
      knight: 'Cavaleiro',
      mage: 'Mago',
      priest: 'Sacerdote',
      catapult: 'Catapulta',
    },
    buildingNames: {
      townhall: 'Centro do Reino',
      house: 'Casa',
      barracks: 'Quartel',
      archery: 'Arqueria',
      stable: 'Estábulo',
      forge: 'Ferreiro',
      tower: 'Torre de Defesa',
      temple: 'Templo',
      farm: 'Fazenda',
      lumbermill: 'Serraria',
      mine: 'Mina',
    },
  },
  horde: {
    id: 'horde',
    name: 'Shadow Horde',
    colorPrimary: 0xb11f2a,
    colorSecondary: 0x1a1418,
    unitNames: {
      worker: 'Trabalhador Orc',
      swordsman: 'Guerreiro Orc',
      archer: 'Arqueiro Sombrio',
      spearman: 'Berserker',
      knight: 'Ogro',
      mage: 'Xamã',
      priest: 'Lobo de Guerra',
      catapult: 'Catapulta de Cerco',
    },
    buildingNames: {
      townhall: 'Grande Salão',
      house: 'Cabana',
      barracks: 'Quartel Tribal',
      archery: 'Covil de Bestas',
      stable: 'Estábulo Sombrio',
      forge: 'Forja',
      tower: 'Torre de Vigia',
      temple: 'Altar Sombrio',
      farm: 'Curral de Caça',
      lumbermill: 'Serraria Tribal',
      mine: 'Mina Sombria',
    },
  },
} as const satisfies Record<FactionId, FactionTheme>;
