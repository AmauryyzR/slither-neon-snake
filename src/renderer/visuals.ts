export interface ThemeDefinition {
  id: string;
  name: string;
  unlockCost: number;
  description: string;
  colors: {
    top: string;
    bottom: string;
    cellA: string;
    cellB: string;
    ink: string;
    accent: string;
  };
}

export interface SkinDefinition {
  id: string;
  name: string;
  unlockCost: number;
  description: string;
  colors: [string, string, string];
  accent: string;
  effect: SkinEffect;
  effectLabel: string;
}

export type SkinEffect = 'none' | 'bubbles' | 'solar' | 'cosmic' | 'ghost' | 'fire' | 'rainbow' | 'electric' | 'frost' | 'matrix' | 'petals' | 'toxic' | 'aurora' | 'koi';

export const THEMES: ThemeDefinition[] = [
  {
    id: 'meadow',
    name: 'Prado',
    unlockCost: 0,
    description: 'O campo ensolarado da SnakeTopzeira.',
    colors: { top: '#d9f3bf', bottom: '#78bf83', cellA: 'rgba(255,255,255,.15)', cellB: 'rgba(41,111,61,.08)', ink: '#18351a', accent: '#fef3b0' },
  },
  {
    id: 'twilight',
    name: 'Crepúsculo',
    unlockCost: 20,
    description: 'Um fim de tarde violeta, feito para combos.',
    colors: { top: '#4b4b8a', bottom: '#171d4a', cellA: 'rgba(255,255,255,.06)', cellB: 'rgba(12,17,60,.14)', ink: '#f8f4df', accent: '#ffcf73' },
  },
  {
    id: 'ocean',
    name: 'Maré alta',
    unlockCost: 35,
    description: 'Azul profundo com brilho de piscina.',
    colors: { top: '#71dce4', bottom: '#2368a5', cellA: 'rgba(255,255,255,.15)', cellB: 'rgba(10,78,127,.12)', ink: '#092b45', accent: '#d6fff4' },
  },
  {
    id: 'candy',
    name: 'Doce',
    unlockCost: 50,
    description: 'Cor, açúcar e um pouco de caos.',
    colors: { top: '#ffc5d9', bottom: '#a673d6', cellA: 'rgba(255,255,255,.22)', cellB: 'rgba(127,46,139,.1)', ink: '#4b2056', accent: '#fff0a8' },
  },
];

export const SKINS: SkinDefinition[] = [
  { id: 'topzera', name: 'Topzera', unlockCost: 0, description: 'A clássica, com brilho de campeã.', colors: ['#d7ff72', '#8bd742', '#357c3c'], accent: '#fff1a4', effect: 'none', effectLabel: 'CLÁSSICA' },
  { id: 'bubble', name: 'Bolha', unlockCost: 0, description: 'Transparente, leve e impossível de ignorar.', colors: ['#d6fbff', '#6fd5f7', '#347ed0'], accent: '#ffffff', effect: 'bubbles', effectLabel: 'BOLHAS' },
  { id: 'solar', name: 'Solar', unlockCost: 15, description: 'Aquece o placar e deixa rastro dourado.', colors: ['#fff7a3', '#ffb744', '#ec6b3f'], accent: '#fff9df', effect: 'solar', effectLabel: 'BRILHO' },
  { id: 'grape', name: 'Uva', unlockCost: 30, description: 'Roxo elétrico para quem joga sem freio.', colors: ['#e8b8ff', '#a760e9', '#54299b'], accent: '#ffe8ff', effect: 'cosmic', effectLabel: 'POEIRA CÓSMICA' },
  { id: 'tropical', name: 'Tropical', unlockCost: 45, description: 'Verde, coral e férias em cada curva.', colors: ['#e9ff91', '#30c58d', '#e95f6c'], accent: '#fff4b0', effect: 'koi', effectLabel: 'ONDA TROPICAL' },
  { id: 'ghost', name: 'Fantasma', unlockCost: 0, description: 'Desbloqueada pelo feito Modo Mestre.', colors: ['#f1f3ff', '#b8c3ec', '#6b78bc'], accent: '#ffffff', effect: 'ghost', effectLabel: 'ETÉREA' },
  { id: 'inferno', name: 'Brasa', unlockCost: 0, description: 'Fogo pixelado de arcade saindo da cauda.', colors: ['#fff0a0', '#ff8b31', '#8e1f22'], accent: '#fff2b8', effect: 'fire', effectLabel: '🔥 FOGO PIXEL' },
  { id: 'prisma', name: 'Prisma', unlockCost: 0, description: 'Um rastro arco-íris que muda de fase.', colors: ['#ff5d80', '#ffe36e', '#5d9dff'], accent: '#ffffff', effect: 'rainbow', effectLabel: '🌈 ARCO-ÍRIS' },
  { id: 'volt', name: 'Voltz', unlockCost: 15, description: 'Faíscas azuis pulam entre as escamas.', colors: ['#ebfbff', '#63d8ff', '#4666ff'], accent: '#fffca6', effect: 'electric', effectLabel: '⚡ ELÉTRICA' },
  { id: 'geada', name: 'Geada', unlockCost: 22, description: 'Cristais gelados orbitam a cauda.', colors: ['#efffff', '#9ceeff', '#378ed3'], accent: '#eaffff', effect: 'frost', effectLabel: '❄ GELO' },
  { id: 'nebulosa', name: 'Nebulosa', unlockCost: 30, description: 'Uma galáxia portátil cheia de estrelas.', colors: ['#ffd7ff', '#9367ed', '#30205f'], accent: '#ffdbff', effect: 'cosmic', effectLabel: '✦ GALÁXIA' },
  { id: 'bloco', name: 'Bloco', unlockCost: 38, description: 'Pixels verdes descem como código vivo.', colors: ['#cbff86', '#45c64b', '#075c39'], accent: '#edff8d', effect: 'matrix', effectLabel: '▦ PIXEL' },
  { id: 'sakura', name: 'Sakura', unlockCost: 46, description: 'Pétalas acompanham cada curva bonita.', colors: ['#ffe0ee', '#ff8bc7', '#b94a89'], accent: '#fff8fb', effect: 'petals', effectLabel: '✿ PÉTALAS' },
  { id: 'radioativa', name: 'Radioativa', unlockCost: 54, description: 'Bolhas de slime fervem atrás de você.', colors: ['#ebff7a', '#a5ea30', '#3b7622'], accent: '#eaff7e', effect: 'toxic', effectLabel: '☣ SLIME' },
  { id: 'aurora', name: 'Aurora', unlockCost: 64, description: 'Fitas luminosas dançam no rastro.', colors: ['#d1fff4', '#65e5c6', '#5966e7'], accent: '#e5fff7', effect: 'aurora', effectLabel: '≋ AURORA' },
  { id: 'koi', name: 'Koi', unlockCost: 74, description: 'Ondinhas de lago seguem a cauda coral.', colors: ['#fff4d0', '#ff9b5f', '#e64e41'], accent: '#fff6cf', effect: 'koi', effectLabel: '◌ ONDAS' },
];

export const getTheme = (id: string): ThemeDefinition => THEMES.find((theme) => theme.id === id) ?? THEMES[0];
export const getSkin = (id: string): SkinDefinition => SKINS.find((skin) => skin.id === id) ?? SKINS[0];
