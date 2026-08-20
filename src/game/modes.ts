import type { GameMode } from './types';

export interface ModeDefinition {
  id: GameMode;
  name: string;
  shortName: string;
  description: string;
  tagline: string;
  color: string;
  icon: string;
  difficulty: number;
  hint: string;
}

export const MODE_DEFINITIONS: ModeDefinition[] = [
  {
    id: 'classic',
    name: 'Clássico',
    shortName: 'CLÁSSICO',
    description: 'Cresça, acelere e sobreviva ao seu próprio rastro.',
    tagline: 'A regra original, refinada.',
    color: '#a8ed58',
    icon: '✦',
    difficulty: 2,
    hint: 'Bordas são perigosas. Cada maçã aumenta o ritmo.',
  },
  {
    id: 'wrap',
    name: 'Portal infinito',
    shortName: 'WRAP',
    description: 'Atravesse as bordas e apareça do outro lado.',
    tagline: 'O mapa não acaba nunca.',
    color: '#6fd5f7',
    icon: '↗',
    difficulty: 2,
    hint: 'Use as bordas como atalhos, mas não confie demais nelas.',
  },
  {
    id: 'maze',
    name: 'Jardim secreto',
    shortName: 'MAZE',
    description: 'Desenhe a rota perfeita entre sebes e atalhos.',
    tagline: 'Pense duas curvas à frente.',
    color: '#ffb85c',
    icon: '⌘',
    difficulty: 3,
    hint: 'As paredes mudam de desenho a cada partida.',
  },
  {
    id: 'portal',
    name: 'Arco-íris',
    shortName: 'PORTAL',
    description: 'Entre em um portal e saia por outro sem perder o embalo.',
    tagline: 'Atalhos com personalidade.',
    color: '#c99aff',
    icon: '◈',
    difficulty: 4,
    hint: 'A saída mantém sua direção. Planeje antes de saltar.',
  },
  {
    id: 'turbo',
    name: 'Turbo 90',
    shortName: 'TURBO',
    description: 'Noventa segundos, duas frutas e zero tempo para hesitar.',
    tagline: 'Faça barulho antes do cronômetro zerar.',
    color: '#ff7867',
    icon: '⚡',
    difficulty: 5,
    hint: 'O bônus dourado aparece a cada dez segundos.',
  },
];

export const getModeDefinition = (mode: GameMode): ModeDefinition =>
  MODE_DEFINITIONS.find((definition) => definition.id === mode) ?? MODE_DEFINITIONS[0];

export const modeLabel = (mode: GameMode): string => getModeDefinition(mode).name;

