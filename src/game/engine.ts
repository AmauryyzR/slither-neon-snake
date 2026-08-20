import {
  DIR_VECTORS,
  OPPOSITE,
  addPoint,
  getGridConfig,
  pointKey,
  samePoint,
  type Direction,
  type FoodKind,
  type FoodState,
  type GameMode,
  type GameState,
  type GridSize,
  type Point,
  type StepEvent,
} from './types';

const MODE_SPEED: Record<GameMode, { start: number; min: number; decay: number }> = {
  classic: { start: 170, min: 85, decay: 3 },
  wrap: { start: 150, min: 80, decay: 2 },
  maze: { start: 155, min: 95, decay: 1 },
  portal: { start: 135, min: 75, decay: 2 },
  turbo: { start: 110, min: 88, decay: 0 },
};

const GOLDEN_THRESHOLD: Record<Exclude<GameMode, 'turbo'>, number> = {
  classic: 5,
  wrap: 6,
  maze: 4,
  portal: 4,
};

const FRUIT_KINDS: FoodKind[] = ['apple', 'banana', 'grape', 'watermelon'];

const clampSeed = (value: number): number => {
  const normalized = Math.floor(Math.abs(value)) >>> 0;
  return normalized === 0 ? 0x6d2b79f5 : normalized;
};

export const hashSeed = (input: string): number => {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return clampSeed(hash);
};

export const dailySeed = (date = new Date()): number => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return hashSeed(`snaketopzeira:daily:${year}-${month}-${day}`);
};

const random = (state: Pick<GameState, 'rngState'>): number => {
  let value = state.rngState || 0x6d2b79f5;
  value = Math.imul(value ^ (value >>> 15), value | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  state.rngState = (value ^ (value >>> 14)) >>> 0;
  return state.rngState / 4294967296;
};

const randomInt = (state: Pick<GameState, 'rngState'>, max: number): number =>
  Math.floor(random(state) * max);

const insideGrid = (point: Point, state: Pick<GameState, 'grid'>): boolean =>
  point.x >= 0 && point.x < state.grid.width && point.y >= 0 && point.y < state.grid.height;

const scaleX = (value: number, width: number): number => Math.round((value / 24) * width);
const scaleY = (value: number, height: number): number => Math.round((value / 18) * height);

const makeObstacles = (mode: GameMode, state: Pick<GameState, 'rngState' | 'grid'>): Point[] => {
  if (mode !== 'maze') return [];
  const pattern = randomInt(state, 3);
  const { width, height } = state.grid;
  const obstacles: Point[] = [];
  const safeLeft = Math.floor(width * 0.38);
  const safeRight = Math.ceil(width * 0.62);
  const safeTop = Math.floor(height * 0.34);
  const safeBottom = Math.ceil(height * 0.66);
  const add = (x: number, y: number) => {
    const point = { x, y };
    const centralSafe = x >= safeLeft && x <= safeRight && y >= safeTop && y <= safeBottom;
    if (insideGrid(point, state) && !centralSafe && !obstacles.some((item) => samePoint(item, point))) obstacles.push(point);
  };

  if (pattern === 0) {
    const top = scaleY(3, height);
    const bottom = scaleY(14, height);
    const left = scaleX(3, width);
    const right = scaleX(20, width);
    for (let x = left; x <= right; x += 1) {
      if (x < safeLeft || x > safeRight) add(x, top);
      if (x < safeLeft || x > safeRight) add(x, bottom);
    }
    for (let y = top + 2; y < bottom - 1; y += 1) {
      if (y < safeTop || y > safeBottom) add(left, y);
      if (y < safeTop || y > safeBottom) add(right, y);
    }
  } else if (pattern === 1) {
    const top = scaleY(4, height);
    const bottom = scaleY(13, height);
    const left = scaleX(5, width);
    const right = scaleX(18, width);
    for (let x = left; x <= right; x += 1) {
      if (x < safeLeft || x > safeRight) add(x, top);
      if (x < safeLeft || x > safeRight) add(x, bottom);
    }
    for (let y = 2; y < height - 2; y += 1) {
      if (y < safeTop || y > safeBottom) add(left, y);
      if (y < safeTop || y > safeBottom) add(right, y);
    }
  } else {
    const top = scaleY(2, height);
    const bottom = scaleY(15, height);
    const left = scaleX(2, width);
    const right = scaleX(21, width);
    for (let x = left; x <= right; x += 1) {
      if (x !== Math.round(width * 0.5) && x !== Math.round(width * 0.5) + 1) add(x, top);
      if (x !== Math.round(width * 0.42) && x !== Math.round(width * 0.46)) add(x, bottom);
    }
    for (let y = top + 1; y < bottom; y += 1) {
      if (y !== Math.round(height * 0.5) && y !== Math.round(height * 0.5) + 1) add(left, y);
      if (y !== Math.round(height * 0.5) && y !== Math.round(height * 0.5) - 1) add(right, y);
    }
  }
  return obstacles;
};

const occupiedSet = (state: Pick<GameState, 'snake' | 'obstacles' | 'food' | 'portals'>): Set<string> => {
  const occupied = new Set<string>();
  state.snake.forEach((point) => occupied.add(pointKey(point)));
  state.obstacles.forEach((point) => occupied.add(pointKey(point)));
  state.food.forEach((point) => occupied.add(pointKey(point)));
  if (state.portals) {
    occupied.add(pointKey(state.portals.a));
    occupied.add(pointKey(state.portals.b));
  }
  return occupied;
};

const spawnFood = (state: GameState, golden = false): FoodState | null => {
  const occupied = occupiedSet(state);
  const candidates: Point[] = [];
  for (let y = 0; y < state.grid.height; y += 1) {
    for (let x = 0; x < state.grid.width; x += 1) {
      const point = { x, y };
      if (occupied.has(pointKey(point))) continue;
      const distance = Math.abs(point.x - state.snake[0].x) + Math.abs(point.y - state.snake[0].y);
      if (distance >= 3 || candidates.length === 0) candidates.push(point);
    }
  }
  if (candidates.length === 0) return null;
  const point = candidates[randomInt(state, candidates.length)];
  const kind = golden ? 'golden' : FRUIT_KINDS[randomInt(state, FRUIT_KINDS.length)];
  return { ...point, id: state.nextFoodId++, kind, golden, value: golden ? 50 : 10, growth: golden ? 3 : 1 };
};

const spawnPortals = (state: GameState): void => {
  if (state.mode !== 'portal') return;
  const oldPortals = state.portals;
  const occupied = occupiedSet({ ...state, food: [] });
  const candidates: Point[] = [];
  for (let y = 1; y < state.grid.height - 1; y += 1) {
    for (let x = 1; x < state.grid.width - 1; x += 1) {
      const point = { x, y };
      if (!occupied.has(pointKey(point))) candidates.push(point);
    }
  }
  if (candidates.length < 2) return;
  const a = candidates[randomInt(state, candidates.length)];
  const farCandidates = candidates.filter((point) => Math.abs(point.x - a.x) + Math.abs(point.y - a.y) >= Math.max(6, Math.floor(state.grid.width * 0.34)));
  const b = farCandidates[randomInt(state, farCandidates.length)] ?? candidates[0];
  state.portals = { a, b };
  if (oldPortals && state.food.some((food) => samePoint(food, a) || samePoint(food, b))) {
    state.food = state.food.filter((food) => !samePoint(food, a) && !samePoint(food, b));
  }
};

const addInitialFood = (state: GameState): void => {
  const count = state.mode === 'turbo' ? 2 : 1;
  for (let index = 0; index < count; index += 1) {
    const food = spawnFood(state);
    if (food) state.food.push(food);
  }
};

export const createInitialState = (mode: GameMode, seed = Math.floor(Math.random() * 0xffffffff), gridSize: GridSize = 'medium'): GameState => {
  const config = MODE_SPEED[mode];
  const grid = getGridConfig(gridSize);
  const centerX = Math.floor(grid.width / 2);
  const centerY = Math.floor(grid.height / 2);
  const state: GameState = {
    version: 1,
    mode,
    grid,
    seed: clampSeed(seed),
    rngState: clampSeed(seed),
    status: 'ready',
    snake: [0, 1, 2, 3].map((offset) => ({ x: centerX - offset, y: centerY })),
    direction: 'right',
    nextDirection: 'right',
    food: [],
    obstacles: [],
    score: 0,
    foodsEaten: 0,
    goldenEaten: 0,
    combo: 0,
    comboMsRemaining: 0,
    speedMs: config.start,
    elapsedMs: 0,
    timeLimitMs: mode === 'turbo' ? 90_000 : undefined,
    nextGoldenAtMs: mode === 'turbo' ? 10_000 : GOLDEN_THRESHOLD[mode] * config.start,
    goldenExpiresAtMs: 0,
    nextFoodId: 1,
  };
  state.obstacles = makeObstacles(mode, state);
  if (mode === 'portal') spawnPortals(state);
  addInitialFood(state);
  return state;
};

export const cloneGameState = (source: GameState): GameState => ({
  ...source,
  grid: { ...source.grid },
  snake: source.snake.map((point) => ({ ...point })),
  food: source.food.map((food) => ({ ...food })),
  obstacles: source.obstacles.map((point) => ({ ...point })),
  portals: source.portals ? { a: { ...source.portals.a }, b: { ...source.portals.b } } : undefined,
});

export const setDirection = (state: GameState, direction: Direction): GameState => {
  if (state.status !== 'playing' && state.status !== 'ready') return state;
  if (OPPOSITE[state.direction] === direction) return state;
  return { ...state, nextDirection: direction, status: state.status === 'ready' ? 'playing' : state.status };
};

const movePoint = (point: Point, direction: Direction): Point => addPoint(point, DIR_VECTORS[direction]);

const findPortalExit = (state: GameState, point: Point): Point | undefined => {
  if (!state.portals) return undefined;
  if (samePoint(point, state.portals.a)) return { ...state.portals.b };
  if (samePoint(point, state.portals.b)) return { ...state.portals.a };
  return undefined;
};

const comboMultiplier = (combo: number): number => Math.min(4, 1 + Math.floor(Math.max(0, combo - 1) / 3));

const updateGolden = (state: GameState): void => {
  if (state.mode === 'turbo') {
    if (state.goldenExpiresAtMs > 0 && state.elapsedMs >= state.goldenExpiresAtMs) {
      state.food = state.food.filter((food) => !food.golden);
      state.goldenExpiresAtMs = 0;
    }
    if (state.elapsedMs >= state.nextGoldenAtMs && !state.food.some((food) => food.golden)) {
      const golden = spawnFood(state, true);
      if (golden) {
        state.food.push(golden);
        state.goldenExpiresAtMs = state.elapsedMs + 4_000;
      }
      state.nextGoldenAtMs += 10_000;
    }
    return;
  }
  const threshold = GOLDEN_THRESHOLD[state.mode];
  if (state.foodsEaten > 0 && state.foodsEaten % threshold === 0 && !state.food.some((food) => food.golden)) {
    const golden = spawnFood(state, true);
    if (golden) state.food.push(golden);
  }
};

export const stepGame = (source: GameState): { state: GameState; event: StepEvent } => {
  if (source.status !== 'playing') return { state: source, event: { type: 'move' } };
  const state = cloneGameState(source);
  state.comboMsRemaining = Math.max(0, source.comboMsRemaining - source.speedMs);
  state.elapsedMs = source.elapsedMs + source.speedMs;
  if (state.comboMsRemaining === 0) state.combo = 0;
  state.direction = state.nextDirection;

  if (state.timeLimitMs && state.elapsedMs >= state.timeLimitMs) {
    state.status = 'won';
    state.reason = 'timer';
    return { state, event: { type: 'timer' } };
  }

  let next = movePoint(state.snake[0], state.direction);
  if (state.mode === 'wrap') {
    next = { x: (next.x + state.grid.width) % state.grid.width, y: (next.y + state.grid.height) % state.grid.height };
  }
  let portalExit: Point | undefined;
  let portalEntry: Point | undefined;
  if (state.mode === 'portal') {
    const exit = findPortalExit(state, next);
    if (exit) {
      portalEntry = { ...next };
      portalExit = exit;
      next = exit;
    }
  }
  const hitWall = !insideGrid(next, state);
  const hitObstacle = state.obstacles.some((point) => samePoint(point, next));
  const foodAtNext = state.food.find((food) => samePoint(food, next));
  const willGrow = Boolean(foodAtNext);
  const bodyToCheck = willGrow ? state.snake : state.snake.slice(0, -1);
  const hitSelf = bodyToCheck.some((point) => samePoint(point, next));
  if (hitWall || hitObstacle || hitSelf) {
    state.status = 'gameover';
    state.reason = hitSelf ? 'self' : 'wall';
    return { state, event: { type: 'collision', point: next } };
  }

  state.snake = [next, ...state.snake];
  if (!foodAtNext) state.snake.pop();
  if (portalExit && portalEntry) {
    spawnPortals(state);
    return { state, event: { type: 'portal', point: portalEntry, portalExit } };
  }
  if (!foodAtNext) {
    updateGolden(state);
    return { state, event: { type: 'move', point: next } };
  }

  state.food = state.food.filter((food) => food.id !== foodAtNext.id);
  state.foodsEaten += 1;
  if (foodAtNext.golden) state.goldenEaten += 1;
  state.combo = state.combo > 0 ? state.combo + 1 : 1;
  state.comboMsRemaining = 3_500;
  const multiplier = comboMultiplier(state.combo);
  const scoreDelta = foodAtNext.value * multiplier;
  state.score += scoreDelta;
  const config = MODE_SPEED[state.mode];
  if (state.mode !== 'turbo') state.speedMs = Math.max(config.min, config.start - state.foodsEaten * config.decay);
  for (let index = 1; index < foodAtNext.growth; index += 1) {
    const tail = state.snake[state.snake.length - 1];
    state.snake.push({ ...tail });
  }
  if (state.mode === 'turbo') {
    const food = spawnFood(state);
    if (food) state.food.push(food);
  } else if (!foodAtNext.golden) {
    const food = spawnFood(state);
    if (food) state.food.push(food);
  }
  updateGolden(state);
  if (state.mode !== 'turbo' && !state.food.length) {
    state.status = 'won';
    state.reason = 'victory';
    return { state, event: { type: 'victory', point: next, food: foodAtNext, scoreDelta } };
  }
  return { state, event: { type: foodAtNext.golden ? 'golden' : 'eat', point: next, food: foodAtNext, scoreDelta } };
};

export const formatTime = (milliseconds: number): string => {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
};

