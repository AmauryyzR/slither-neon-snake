export type Point = { x: number; y: number };
export type Direction = 'up' | 'down' | 'left' | 'right';
export type GameMode = 'classic' | 'wrap' | 'maze' | 'portal' | 'turbo';
export type GridSize = 'small' | 'medium' | 'large';
export type FoodKind = 'apple' | 'banana' | 'grape' | 'watermelon' | 'golden';
export type GameStatus = 'ready' | 'playing' | 'paused' | 'gameover' | 'won';

export interface GridConfig {
  size: GridSize;
  width: number;
  height: number;
}

export const GRID_CONFIGS: Record<GridSize, GridConfig> = {
  small: { size: 'small', width: 20, height: 15 },
  medium: { size: 'medium', width: 24, height: 18 },
  large: { size: 'large', width: 32, height: 24 },
};

export const getGridConfig = (size: GridSize = 'medium'): GridConfig => ({ ...GRID_CONFIGS[size] });

export interface FoodState extends Point {
  id: number;
  kind: FoodKind;
  value: number;
  growth: number;
  golden: boolean;
}

export interface PortalPair {
  a: Point;
  b: Point;
}

export interface GameState {
  version: 1;
  mode: GameMode;
  grid: GridConfig;
  seed: number;
  rngState: number;
  status: GameStatus;
  snake: Point[];
  direction: Direction;
  nextDirection: Direction;
  food: FoodState[];
  obstacles: Point[];
  portals?: PortalPair;
  score: number;
  foodsEaten: number;
  goldenEaten: number;
  combo: number;
  comboMsRemaining: number;
  speedMs: number;
  elapsedMs: number;
  timeLimitMs?: number;
  nextGoldenAtMs: number;
  goldenExpiresAtMs: number;
  nextFoodId: number;
  reason?: 'wall' | 'self' | 'timer' | 'victory';
}

export interface StepEvent {
  type: 'move' | 'eat' | 'golden' | 'portal' | 'collision' | 'victory' | 'timer';
  point?: Point;
  portalExit?: Point;
  food?: FoodState;
  scoreDelta?: number;
}

export const DIR_VECTORS: Record<Direction, Point> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export const OPPOSITE: Record<Direction, Direction> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};

export const addPoint = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
export const samePoint = (a: Point, b: Point): boolean => a.x === b.x && a.y === b.y;
export const pointKey = (point: Point): string => `${point.x}:${point.y}`;
