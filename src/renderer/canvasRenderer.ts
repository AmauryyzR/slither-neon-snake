import { DIR_VECTORS, type Direction, type FoodState, type GameState, type GridConfig, type Point, type PortalPair, type StepEvent } from '../game/types';
import { getSkin, getTheme, type SkinDefinition, type ThemeDefinition } from './visuals';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'dot' | 'star';
}

export type VisualFood = FoodState & { opacity: number };

export interface RenderPose {
  grid: GridConfig;
  snake: Point[];
  /** Logical cells let the renderer retain an L-turn while the body glides between ticks. */
  snakeCells: Point[];
  previousSnakeCells: Point[];
  direction: Direction;
  food: VisualFood[];
  obstacles: Point[];
  portals?: PortalPair;
  portalTransition?: { entry: Point; exit: Point; phase: number };
}

const lerp = (from: number, to: number, amount: number): number => from + (to - from) * amount;
const lerpPoint = (from: Point, to: Point, amount: number): Point => ({ x: lerp(from.x, to.x, amount), y: lerp(from.y, to.y, amount) });

export const buildRenderPose = (previous: GameState, current: GameState, rawAlpha: number, event?: StepEvent): RenderPose => {
  const alpha = Math.max(0, Math.min(1, rawAlpha));
  const snake = current.snake.map((point, index) => {
    const from = previous.snake[Math.min(index, previous.snake.length - 1)] ?? point;
    return lerpPoint(from, point, alpha);
  });
  const foodById = new Map(previous.food.map((food) => [food.id, food]));
  const currentIds = new Set(current.food.map((food) => food.id));
  const food: VisualFood[] = [];
  previous.food.forEach((item) => {
    if (!currentIds.has(item.id)) food.push({ ...item, opacity: 1 - alpha });
  });
  current.food.forEach((item) => {
    const wasPresent = foodById.has(item.id);
    food.push({ ...item, opacity: wasPresent ? 1 : alpha });
  });
  const pose: RenderPose = {
    grid: current.grid,
    snake,
    snakeCells: current.snake.map((point) => ({ ...point })),
    previousSnakeCells: previous.snake.map((point) => ({ ...point })),
    direction: current.direction,
    food,
    obstacles: current.obstacles,
    portals: current.portals,
  };
  if (event?.type === 'portal' && event.portalExit && event.point) {
    const phase = alpha < 0.5 ? alpha * 2 : (alpha - 0.5) * 2;
    pose.portalTransition = { entry: event.point, exit: event.portalExit, phase };
    pose.snake[0] = alpha < 0.5 ? lerpPoint(previous.snake[0], event.point, alpha * 2) : { ...event.portalExit };
  }
  if (event?.type === 'collision' && event.point) {
    pose.snake[0] = lerpPoint(previous.snake[0], event.point, alpha);
  }
  return pose;
};

export const createStaticPose = (state: GameState): RenderPose => buildRenderPose(state, state, 1);

const roundRect = (context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number): void => {
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
};

export const createBurst = (point: Point, color: string, count = 14): Particle[] => {
  const particles: Particle[] = [];
  for (let index = 0; index < count; index += 1) {
    const angle = (Math.PI * 2 * index) / count + Math.random() * 0.35;
    const velocity = 0.7 + Math.random() * 1.5;
    particles.push({
      x: point.x + 0.5,
      y: point.y + 0.5,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity - 0.6,
      size: 0.08 + Math.random() * 0.1,
      life: 0.55 + Math.random() * 0.4,
      maxLife: 0.95,
      color,
      shape: index % 3 === 0 ? 'star' : 'dot',
    });
  }
  return particles;
};

export const updateParticles = (particles: Particle[], deltaSeconds: number): void => {
  particles.forEach((particle) => {
    particle.life -= deltaSeconds;
    particle.x += particle.vx * deltaSeconds * 2.2;
    particle.y += particle.vy * deltaSeconds * 2.2;
    particle.vy += deltaSeconds * 1.8;
  });
  if (particles.length > 120) particles.splice(0, particles.length - 120);
  for (let index = particles.length - 1; index >= 0; index -= 1) {
    if (particles[index].life <= 0) particles.splice(index, 1);
  }
};

const cellCenter = (point: Point, cell: number): Point => ({ x: (point.x + 0.5) * cell, y: (point.y + 0.5) * cell });

const drawApple = (context: CanvasRenderingContext2D, point: Point, cell: number, golden = false): void => {
  const { x, y } = cellCenter(point, cell);
  const radius = cell * 0.38;
  context.save();
  const bob = 1 + Math.sin(performance.now() * 0.006 + point.x * 0.9 + point.y) * 0.035;
  context.translate(x, y);
  context.scale(bob, bob);
  context.shadowColor = golden ? 'rgba(255,209,83,.72)' : 'rgba(218,54,63,.52)';
  context.shadowBlur = cell * 0.32;
  const gradient = context.createRadialGradient(-radius * 0.34, -radius * 0.38, radius * 0.08, 0, radius * 0.12, radius * 1.35);
  gradient.addColorStop(0, golden ? '#fff8c9' : '#ffd3bb');
  gradient.addColorStop(0.34, golden ? '#ffd85f' : '#ff7664');
  gradient.addColorStop(0.74, golden ? '#efa12d' : '#e8424b');
  gradient.addColorStop(1, golden ? '#c76a1f' : '#ad2337');
  context.fillStyle = gradient;
  context.beginPath();
  context.moveTo(0, -radius * 0.12);
  context.bezierCurveTo(-radius * 0.24, -radius * 0.74, -radius * 1.06, -radius * 0.61, -radius * 0.98, radius * 0.1);
  context.bezierCurveTo(-radius * 0.92, radius * 0.75, -radius * 0.34, radius * 1.08, 0, radius * 1.18);
  context.bezierCurveTo(radius * 0.35, radius * 1.08, radius * 0.95, radius * 0.75, radius * 1.01, radius * 0.1);
  context.bezierCurveTo(radius * 1.06, -radius * 0.59, radius * 0.23, -radius * 0.75, 0, -radius * 0.12);
  context.fill();
  context.shadowBlur = 0;
  context.strokeStyle = golden ? '#bc6e1e' : '#a52638';
  context.lineWidth = cell * 0.042;
  context.stroke();
  context.fillStyle = 'rgba(255,255,255,.42)';
  context.beginPath();
  context.ellipse(-radius * 0.42, -radius * 0.18, radius * 0.16, radius * 0.3, -0.48, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = '#694728';
  context.lineWidth = cell * 0.055;
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(0, -radius * 0.25);
  context.quadraticCurveTo(-radius * 0.02, -radius * 0.94, radius * 0.3, -radius * 1.08);
  context.stroke();
  context.fillStyle = '#5faa47';
  context.beginPath();
  context.ellipse(radius * 0.48, -radius * 0.94, radius * 0.48, radius * 0.2, -0.38, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = 'rgba(233,255,163,.46)';
  context.beginPath();
  context.ellipse(radius * 0.42, -radius * 0.99, radius * 0.23, radius * 0.07, -0.38, 0, Math.PI * 2);
  context.fill();
  context.restore();
};

const drawBanana = (context: CanvasRenderingContext2D, point: Point, cell: number): void => {
  const { x, y } = cellCenter(point, cell);
  context.save();
  context.shadowColor = '#f5c854';
  context.shadowBlur = cell * 0.3;
  context.strokeStyle = '#ffd859';
  context.lineWidth = cell * 0.22;
  context.lineCap = 'round';
  context.beginPath();
  context.arc(x, y - cell * 0.02, cell * 0.3, 0.18, Math.PI * 0.95);
  context.stroke();
  context.strokeStyle = '#f39b36';
  context.lineWidth = cell * 0.055;
  context.beginPath();
  context.arc(x, y - cell * 0.02, cell * 0.3, 0.18, Math.PI * 0.95);
  context.stroke();
  context.restore();
};

const drawGrape = (context: CanvasRenderingContext2D, point: Point, cell: number): void => {
  const { x, y } = cellCenter(point, cell);
  context.save();
  context.shadowColor = '#9b69df';
  context.shadowBlur = cell * 0.3;
  const berries = [[0, -0.26], [-0.2, -0.05], [0.2, -0.05], [-0.34, 0.17], [0, 0.17], [0.34, 0.17], [-0.16, 0.37], [0.16, 0.37]];
  berries.forEach(([dx, dy], index) => {
    const gradient = context.createRadialGradient(x + dx * cell - cell * 0.04, y + dy * cell - cell * 0.04, cell * 0.02, x + dx * cell, y + dy * cell, cell * 0.18);
    gradient.addColorStop(0, '#f0c5ff');
    gradient.addColorStop(1, index % 2 === 0 ? '#8e51d5' : '#6840af');
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(x + dx * cell, y + dy * cell, cell * 0.17, 0, Math.PI * 2);
    context.fill();
  });
  context.fillStyle = '#65ba54';
  context.beginPath();
  context.ellipse(x + cell * 0.17, y - cell * 0.38, cell * 0.22, cell * 0.09, -0.3, 0, Math.PI * 2);
  context.fill();
  context.restore();
};

const drawWatermelon = (context: CanvasRenderingContext2D, point: Point, cell: number): void => {
  const { x, y } = cellCenter(point, cell);
  context.save();
  context.shadowColor = '#ef6e73';
  context.shadowBlur = cell * 0.32;
  context.fillStyle = '#f87875';
  context.beginPath();
  context.arc(x, y, cell * 0.31, Math.PI, Math.PI * 2);
  context.lineTo(x, y);
  context.closePath();
  context.fill();
  context.strokeStyle = '#39a765';
  context.lineWidth = cell * 0.1;
  context.beginPath();
  context.arc(x, y, cell * 0.32, 0, Math.PI);
  context.stroke();
  context.strokeStyle = '#a8df63';
  context.lineWidth = cell * 0.045;
  context.beginPath();
  context.arc(x, y, cell * 0.24, 0, Math.PI);
  context.stroke();
  context.fillStyle = '#4d4052';
  [[-0.15, -0.1], [0.08, -0.12], [0.22, -0.03]].forEach(([dx, dy]) => {
    context.beginPath();
    context.ellipse(x + dx * cell, y + dy * cell, cell * 0.025, cell * 0.05, 0.2, 0, Math.PI * 2);
    context.fill();
  });
  context.restore();
};

const drawFood = (context: CanvasRenderingContext2D, food: FoodState, cell: number, pulse: number): void => {
  context.save();
  const opacity = 'opacity' in food ? (food as VisualFood).opacity : 1;
  context.globalAlpha = Math.max(0, Math.min(1, opacity));
  const { x, y } = cellCenter(food, cell);
  const glow = context.createRadialGradient(x, y, 0, x, y, cell * (0.85 + pulse * 0.08));
  glow.addColorStop(0, food.golden ? 'rgba(255,226,102,.36)' : 'rgba(255,255,255,.18)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = glow;
  context.fillRect(x - cell, y - cell, cell * 2, cell * 2);
  if (food.kind === 'banana') drawBanana(context, food, cell);
  else if (food.kind === 'grape') drawGrape(context, food, cell);
  else if (food.kind === 'watermelon') drawWatermelon(context, food, cell);
  else drawApple(context, food, cell, food.golden);
  context.restore();
};

type CanvasPoint = { x: number; y: number };

const distance = (from: CanvasPoint, to: CanvasPoint): number => Math.hypot(to.x - from.x, to.y - from.y);

const traceRoundedPath = (context: CanvasRenderingContext2D, rawPoints: CanvasPoint[], radius: number): void => {
  const points = rawPoints.filter((point, index) => index === 0 || distance(point, rawPoints[index - 1]) > 0.0001);
  if (points.length === 0) return;
  context.beginPath();
  context.moveTo(points[0].x, points[0].y);
  for (let index = 1; index < points.length - 1; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    const next = points[index + 1];
    const beforeDistance = distance(previous, current);
    const afterDistance = distance(current, next);
    const incoming = { x: (previous.x - current.x) / Math.max(0.001, beforeDistance), y: (previous.y - current.y) / Math.max(0.001, beforeDistance) };
    const outgoing = { x: (next.x - current.x) / Math.max(0.001, afterDistance), y: (next.y - current.y) / Math.max(0.001, afterDistance) };
    const turn = Math.abs(incoming.x * outgoing.y - incoming.y * outgoing.x);
    if (turn < 0.04) {
      context.lineTo(current.x, current.y);
      continue;
    }
    const corner = Math.min(radius, beforeDistance * 0.38, afterDistance * 0.38);
    const before = { x: current.x + incoming.x * corner, y: current.y + incoming.y * corner };
    const after = { x: current.x + outgoing.x * corner, y: current.y + outgoing.y * corner };
    context.lineTo(before.x, before.y);
    context.quadraticCurveTo(current.x, current.y, after.x, after.y);
  }
  const last = points[points.length - 1];
  context.lineTo(last.x, last.y);
};

export const buildBodyRoute = (pose: RenderPose, cell: number): CanvasPoint[] => {
  const visual = pose.snake.map((point) => cellCenter(point, cell));
  if (visual.length < 2) return visual;
  const fromHead: CanvasPoint[] = [visual[0]];
  for (let index = 1; index < visual.length; index += 1) {
    const previous = visual[index - 1];
    const current = visual[index];
    const leadingCell = pose.snakeCells[index - 1] ?? pose.snake[index - 1];
    const trailingCell = pose.snakeCells[index] ?? pose.snake[index];
    const previousLeading = pose.previousSnakeCells[index - 1] ?? leadingCell;
    const previousTrailing = pose.previousSnakeCells[index] ?? trailingCell;
    const leadingMovement = { x: leadingCell.x - previousLeading.x, y: leadingCell.y - previousLeading.y };
    const trailingMovement = { x: trailingCell.x - previousTrailing.x, y: trailingCell.y - previousTrailing.y };
    const changedDirection = Math.abs(leadingMovement.x * trailingMovement.y - leadingMovement.y * trailingMovement.x) > 0.0001;
    const diagonallyInterpolated = Math.abs(previous.x - current.x) > 0.0001 && Math.abs(previous.y - current.y) > 0.0001;
    if (changedDirection || diagonallyInterpolated) {
      const corner = pose.snakeCells[index] ?? pose.snake[index];
      fromHead.push(cellCenter(corner, cell));
    }
    fromHead.push(current);
  }
  return fromHead.reverse();
};

const clipTailRoute = (route: CanvasPoint[], maxLength: number): CanvasPoint[] => {
  if (route.length < 2) return route;
  const clipped = [route[0]];
  let covered = 0;
  for (let index = 1; index < route.length; index += 1) {
    const previous = route[index - 1];
    const point = route[index];
    const segment = distance(previous, point);
    if (covered + segment <= maxLength) {
      clipped.push(point);
      covered += segment;
      continue;
    }
    const fraction = Math.max(0, Math.min(1, (maxLength - covered) / Math.max(segment, 0.001)));
    clipped.push({ x: previous.x + (point.x - previous.x) * fraction, y: previous.y + (point.y - previous.y) * fraction });
    break;
  }
  return clipped;
};

const drawTailEffects = (context: CanvasRenderingContext2D, route: CanvasPoint[], skin: SkinDefinition, cell: number, time: number, reducedMotion: boolean): void => {
  if (skin.effect === 'none' || route.length === 0) return;
  const tail = route[0];
  const next = route[1] ?? { x: tail.x + cell, y: tail.y };
  const length = Math.max(0.001, distance(tail, next));
  const towardHead = { x: (next.x - tail.x) / length, y: (next.y - tail.y) / length };
  const behind = { x: -towardHead.x, y: -towardHead.y };
  const side = { x: -towardHead.y, y: towardHead.x };
  const phase = reducedMotion ? 0 : time * 0.002;
  const tailPoint = (depth: number, lateral = 0): CanvasPoint => ({ x: tail.x + behind.x * depth + side.x * lateral, y: tail.y + behind.y * depth + side.y * lateral });
  const tailRoute = clipTailRoute(route, cell * 2.25);
  const strokeTrail = (points: CanvasPoint[], width: number, color: string, alpha: number, blur = 0): void => {
    if (points.length < 2) return;
    context.save();
    context.globalAlpha = alpha;
    context.strokeStyle = color;
    context.lineWidth = width;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.shadowColor = color;
    context.shadowBlur = blur;
    traceRoundedPath(context, points, Math.min(cell * 0.25, width * 0.42));
    context.stroke();
    context.restore();
  };
  const sparkle = (point: CanvasPoint, size: number, color: string): void => {
    context.strokeStyle = color;
    context.lineWidth = Math.max(1, size * 0.13);
    context.beginPath();
    context.moveTo(point.x - size, point.y); context.lineTo(point.x + size, point.y);
    context.moveTo(point.x, point.y - size); context.lineTo(point.x, point.y + size);
    context.stroke();
  };

  context.save();
  if (skin.effect === 'fire') {
    strokeTrail(tailRoute, cell * 0.78, '#f2361f', 0.18, cell * 0.56);
    strokeTrail(tailRoute, cell * 0.43, '#ff9f26', 0.25, cell * 0.26);
    context.imageSmoothingEnabled = false;
    context.shadowColor = '#ff4e23';
    context.shadowBlur = cell * 0.34;
    for (let index = 0; index < 17; index += 1) {
      const progress = index / 16;
      const flameWave = Math.sin(phase * 7 + index * 1.91) * (0.1 + progress * 0.34);
      const point = tailPoint(cell * (0.13 + progress * 1.5), cell * flameWave);
      const size = cell * (0.055 + (1 - progress) * 0.14);
      context.globalAlpha = 0.88 - progress * 0.62;
      context.fillStyle = index % 7 === 0 ? '#fff3a0' : index % 2 === 0 ? '#ffbe36' : '#ff5628';
      context.fillRect(Math.round(point.x / size) * size, Math.round(point.y / size) * size, size, size);
    }
  } else if (skin.effect === 'rainbow') {
    const colors = ['#ff5a76', '#ffad45', '#ffe66b', '#65db8a', '#66b7ff', '#9d7dff', '#ef82f4'];
    strokeTrail(tailRoute, cell * 0.88, '#ffffff', 0.12, cell * 0.48);
    colors.forEach((color, index) => {
      const stripe = tailRoute.map((point, routeIndex) => ({
        x: point.x + side.x * cell * ((index - 3) * 0.095 + Math.sin(phase * 2.3 + routeIndex * 0.75 + index) * 0.018),
        y: point.y + side.y * cell * ((index - 3) * 0.095 + Math.sin(phase * 2.3 + routeIndex * 0.75 + index) * 0.018),
      }));
      strokeTrail(stripe, cell * 0.105, color, 0.7, cell * 0.12);
    });
    for (let index = 0; index < 12; index += 1) {
      const progress = index / 11;
      const point = tailPoint(cell * (0.22 + progress * 1.55), Math.sin(phase * 3 + index * 1.2) * cell * 0.3);
      context.fillStyle = colors[index % colors.length];
      context.globalAlpha = 0.55 - progress * 0.4;
      context.beginPath();
      context.arc(point.x, point.y, cell * (0.075 - progress * 0.035), 0, Math.PI * 2);
      context.fill();
    }
  } else if (skin.effect === 'electric') {
    strokeTrail(tailRoute, cell * 0.68, '#159de0', 0.16, cell * 0.5);
    strokeTrail(tailRoute, cell * 0.31, '#70eaff', 0.2, cell * 0.2);
    context.shadowColor = '#5edbff';
    context.shadowBlur = cell * 0.3;
    context.strokeStyle = '#e5ffff';
    context.lineWidth = cell * 0.045;
    for (const rail of [-1, 1]) {
      context.beginPath();
      const start = tailPoint(cell * 0.12, rail * cell * 0.24);
      context.moveTo(start.x, start.y);
      for (let step = 1; step <= 8; step += 1) {
        const progress = step / 8;
        const jitter = Math.sin(phase * 8 + step * 2.48 + rail) * cell * 0.17;
        const point = tailPoint(cell * (0.14 + progress * 1.55), rail * cell * 0.2 + jitter);
        context.lineTo(point.x, point.y);
      }
      context.stroke();
    }
  } else if (skin.effect === 'frost') {
    strokeTrail(tailRoute, cell * 0.8, '#baf4ff', 0.16, cell * 0.52);
    strokeTrail(tailRoute, cell * 0.37, '#e6ffff', 0.22, cell * 0.18);
    context.shadowColor = '#bff8ff';
    context.shadowBlur = cell * 0.25;
    for (let index = 0; index < 12; index += 1) {
      const progress = index / 11;
      const point = tailPoint(cell * (0.18 + progress * 1.62), Math.sin(index * 2.1 + phase * 2) * cell * 0.36);
      context.globalAlpha = 0.85 - progress * 0.55;
      sparkle(point, cell * (0.07 + (index % 3) * 0.025), '#e9ffff');
    }
  } else if (skin.effect === 'cosmic') {
    const colors = ['#ffb8ff', '#9e7dff', '#6ca8ff', '#ffffff'];
    strokeTrail(tailRoute, cell * 0.9, '#8e5cff', 0.13, cell * 0.64);
    strokeTrail(tailRoute, cell * 0.42, '#c67cff', 0.16, cell * 0.25);
    context.shadowColor = '#a56cf5';
    context.shadowBlur = cell * 0.32;
    for (let index = 0; index < 18; index += 1) {
      const progress = index / 17;
      const point = tailPoint(cell * (0.14 + progress * 1.75), Math.sin(phase * 1.7 + index * 2.12) * cell * (0.18 + progress * 0.38));
      context.globalAlpha = 0.8 - progress * 0.58;
      context.fillStyle = colors[index % colors.length];
      context.beginPath();
      context.arc(point.x, point.y, cell * (0.025 + (index % 3) * 0.018), 0, Math.PI * 2);
      context.fill();
    }
  } else if (skin.effect === 'matrix') {
    strokeTrail(tailRoute, cell * 0.7, '#45ff68', 0.12, cell * 0.46);
    context.imageSmoothingEnabled = false;
    for (let index = 0; index < 24; index += 1) {
      const progress = index / 23;
      const point = tailPoint(cell * (0.14 + progress * 1.7), Math.sin(phase * 3.1 + index * 1.71) * cell * 0.54);
      const size = cell * (0.045 + (index % 3) * 0.025);
      context.globalAlpha = 0.86 - progress * 0.67;
      context.fillStyle = index % 4 === 0 ? '#ecffb0' : '#58f46c';
      context.fillRect(Math.round(point.x / size) * size, Math.round(point.y / size) * size, size, size);
    }
  } else if (skin.effect === 'petals') {
    strokeTrail(tailRoute, cell * 0.72, '#ff9bc9', 0.12, cell * 0.44);
    for (let index = 0; index < 14; index += 1) {
      const progress = index / 13;
      const point = tailPoint(cell * (0.18 + progress * 1.68), Math.sin(phase * 2.4 + index * 1.9) * cell * 0.48);
      context.globalAlpha = 0.82 - progress * 0.6;
      context.fillStyle = index % 3 === 0 ? '#fff1f8' : '#ff9bcb';
      context.save();
      context.translate(point.x, point.y);
      context.rotate(phase + index * 0.9);
      context.beginPath();
      context.ellipse(0, 0, cell * 0.1, cell * 0.055, 0, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
  } else if (skin.effect === 'toxic') {
    strokeTrail(tailRoute, cell * 0.82, '#83e82c', 0.16, cell * 0.55);
    context.shadowColor = '#b7f83f';
    context.shadowBlur = cell * 0.27;
    for (let index = 0; index < 13; index += 1) {
      const progress = index / 12;
      const point = tailPoint(cell * (0.1 + progress * 1.55), Math.sin(index * 2.4 + phase * 2) * cell * 0.3);
      context.globalAlpha = 0.78 - progress * 0.52;
      context.fillStyle = index % 2 === 0 ? '#dcff60' : '#79d636';
      context.beginPath();
      context.arc(point.x, point.y, cell * (0.07 + (index % 3) * 0.025), 0, Math.PI * 2);
      context.fill();
    }
  } else if (skin.effect === 'aurora') {
    const colors = ['#a8ffe3', '#8bc5ff', '#d9a3ff'];
    strokeTrail(tailRoute, cell * 0.96, '#7cd7ff', 0.1, cell * 0.65);
    for (let band = 0; band < 3; band += 1) {
      const start = tailPoint(cell * 0.06, (band - 1) * cell * 0.14);
      const middle = tailPoint(cell * 0.84, Math.sin(phase * 2 + band * 1.8) * cell * 0.48);
      const end = tailPoint(cell * 1.8, Math.sin(phase * 2 + band * 1.8 + 1.4) * cell * 0.36);
      context.globalAlpha = 0.39;
      context.strokeStyle = colors[band];
      context.shadowColor = colors[band];
      context.shadowBlur = cell * 0.23;
      context.lineWidth = cell * 0.12;
      context.beginPath(); context.moveTo(start.x, start.y); context.quadraticCurveTo(middle.x, middle.y, end.x, end.y); context.stroke();
    }
  } else if (skin.effect === 'koi' || skin.effect === 'bubbles') {
    const color = skin.effect === 'koi' ? '#fff2bf' : '#d8fbff';
    strokeTrail(tailRoute, cell * 0.74, skin.effect === 'koi' ? '#ff8d4f' : '#69d9ff', 0.11, cell * 0.44);
    for (let index = 0; index < 11; index += 1) {
      const progress = index / 10;
      const point = tailPoint(cell * (0.14 + progress * 1.45), Math.sin(index * 2 + phase * 1.5) * cell * 0.25);
      context.globalAlpha = 0.65 - progress * 0.47;
      context.strokeStyle = color;
      context.lineWidth = cell * 0.026;
      context.beginPath(); context.arc(point.x, point.y, cell * (0.065 + progress * 0.045), 0, Math.PI * 2); context.stroke();
    }
  } else if (skin.effect === 'solar') {
    strokeTrail(tailRoute, cell * 0.88, '#ffcb49', 0.16, cell * 0.62);
    context.shadowColor = '#ffe36d';
    context.shadowBlur = cell * 0.55;
    context.globalAlpha = 0.34;
    context.fillStyle = '#ffe36d';
    context.beginPath(); context.arc(tail.x, tail.y, cell * 0.48, 0, Math.PI * 2); context.fill();
    context.globalAlpha = 0.35;
    context.strokeStyle = '#fff2a5';
    context.lineWidth = cell * 0.035;
    for (let index = 0; index < 8; index += 1) {
      const angle = index * (Math.PI / 4) + phase * 0.35;
      context.beginPath();
      context.moveTo(tail.x + Math.cos(angle) * cell * 0.42, tail.y + Math.sin(angle) * cell * 0.42);
      context.lineTo(tail.x + Math.cos(angle) * cell * 0.78, tail.y + Math.sin(angle) * cell * 0.78);
      context.stroke();
    }
  } else if (skin.effect === 'ghost') {
    strokeTrail(tailRoute, cell * 0.8, '#d9e6ff', 0.1, cell * 0.5);
    for (let index = 0; index < 4; index += 1) {
      const progress = index / 3;
      const point = tailPoint(cell * (0.15 + progress * 0.8), 0);
      context.globalAlpha = 0.24 - progress * 0.15;
      context.fillStyle = '#edf2ff';
      context.beginPath(); context.arc(point.x, point.y, cell * (0.24 - progress * 0.06), 0, Math.PI * 2); context.fill();
    }
  }
  context.restore();
};

const drawSnake = (context: CanvasRenderingContext2D, pose: RenderPose, cell: number, skin: SkinDefinition, time: number, reducedMotion: boolean): void => {
  const points = pose.snake.map((point) => cellCenter(point, cell));
  if (points.length < 1) return;
  const bodyRoute = buildBodyRoute(pose, cell);
  context.save();
  context.lineJoin = 'round';
  context.lineCap = 'round';
  drawTailEffects(context, bodyRoute, skin, cell, time, reducedMotion);
  context.shadowColor = skin.colors[1];
  context.shadowBlur = cell * 0.24;
  context.strokeStyle = skin.colors[2];
  context.lineWidth = cell * 0.84;
  traceRoundedPath(context, bodyRoute, cell * 0.28);
  context.stroke();
  const bodyGradient = context.createLinearGradient(0, 0, cell * pose.grid.width, cell * pose.grid.height);
  if (skin.effect === 'rainbow') {
    ['#ff596f', '#ffac45', '#ffe96c', '#68dc8d', '#62baff', '#a37cf5', '#f182e7'].forEach((color, index, colors) => {
      bodyGradient.addColorStop(index / (colors.length - 1), color);
    });
  } else if (skin.effect === 'fire') {
    bodyGradient.addColorStop(0, '#ff4b25');
    bodyGradient.addColorStop(0.42, '#ff9a24');
    bodyGradient.addColorStop(0.72, '#ffd651');
    bodyGradient.addColorStop(1, '#fff0a3');
  } else {
    bodyGradient.addColorStop(0, skin.colors[0]);
    bodyGradient.addColorStop(0.55, skin.colors[1]);
    bodyGradient.addColorStop(1, skin.colors[2]);
  }
  context.strokeStyle = bodyGradient;
  context.lineWidth = cell * 0.72;
  traceRoundedPath(context, bodyRoute, cell * 0.28);
  context.stroke();
  context.shadowBlur = 0;
  context.strokeStyle = 'rgba(255,255,255,.18)';
  context.lineWidth = cell * 0.085;
  traceRoundedPath(context, bodyRoute, cell * 0.18);
  context.stroke();

  const head = points[0];
  const vector = DIR_VECTORS[pose.direction];
  const heading = Math.atan2(vector.y, vector.x);
  const wobble = Math.sin(time * 0.006) * cell * 0.012;
  context.save();
  context.translate(head.x + vector.x * wobble, head.y + vector.y * wobble);
  context.rotate(heading);
  context.shadowColor = skin.colors[2];
  context.shadowBlur = cell * 0.14;
  context.fillStyle = skin.colors[2];
  context.beginPath();
  context.ellipse(0, 0, cell * 0.56, cell * 0.49, 0, 0, Math.PI * 2);
  context.fill();
  context.shadowBlur = 0;
  const headGradient = context.createRadialGradient(-cell * 0.17, -cell * 0.18, cell * 0.05, 0, 0, cell * 0.62);
  headGradient.addColorStop(0, skin.colors[0]);
  headGradient.addColorStop(1, skin.colors[1]);
  context.fillStyle = headGradient;
  context.beginPath();
  context.ellipse(cell * 0.015, 0, cell * 0.51, cell * 0.44, 0, 0, Math.PI * 2);
  context.fill();
  [1, -1].forEach((sign) => {
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.ellipse(cell * 0.19, sign * cell * 0.18, cell * 0.115, cell * 0.105, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#1b2a29';
    context.beginPath();
    context.arc(cell * 0.23, sign * cell * 0.18, cell * 0.05, 0, Math.PI * 2);
    context.fill();
  });
  context.strokeStyle = skin.colors[2];
  context.lineWidth = cell * 0.032;
  context.beginPath();
  context.arc(cell * 0.36, 0, cell * 0.11, -0.58, 0.58);
  context.stroke();
  context.restore();
  context.restore();
};

export const resizeCanvas = (canvas: HTMLCanvasElement, container: HTMLElement | null = canvas.parentElement): void => {
  const rect = (container ?? canvas).getBoundingClientRect();
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const qualityScale = Math.max(dpr, 1440 / Math.max(1, rect.width), 1080 / Math.max(1, rect.height));
  const maxPixels = 5_500_000;
  const safeScale = Math.min(qualityScale, Math.sqrt(maxPixels / Math.max(1, rect.width * rect.height)));
  const width = Math.max(1, Math.floor(rect.width * safeScale));
  const height = Math.max(1, Math.floor(rect.height * safeScale));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
};

export const drawGame = (
  canvas: HTMLCanvasElement,
  pose: RenderPose,
  themeId: string,
  skinId: string,
  particles: Particle[],
  now: number,
  reducedMotion = false,
): void => {
  const context = canvas.getContext('2d');
  if (!context || canvas.width === 0 || canvas.height === 0) return;
  const theme: ThemeDefinition = getTheme(themeId);
  const skin: SkinDefinition = getSkin(skinId);
  const width = canvas.width;
  const height = canvas.height;
  const cell = Math.min(width / pose.grid.width, height / pose.grid.height);
  const boardWidth = cell * pose.grid.width;
  const boardHeight = cell * pose.grid.height;
  const offsetX = (width - boardWidth) / 2;
  const offsetY = (height - boardHeight) / 2;
  context.clearRect(0, 0, width, height);
  context.imageSmoothingEnabled = true;
  context.save();
  context.translate(offsetX, offsetY);
  const background = context.createLinearGradient(0, 0, 0, boardHeight);
  background.addColorStop(0, theme.colors.top);
  background.addColorStop(1, theme.colors.bottom);
  context.fillStyle = background;
  context.fillRect(0, 0, boardWidth, boardHeight);
  const pulse = reducedMotion ? 0 : (Math.sin(now * 0.004) + 1) / 2;
  for (let y = 0; y < pose.grid.height; y += 1) {
    for (let x = 0; x < pose.grid.width; x += 1) {
      context.fillStyle = (x + y) % 2 === 0 ? theme.colors.cellA : theme.colors.cellB;
      context.fillRect(x * cell, y * cell, cell, cell);
    }
  }
  context.fillStyle = 'rgba(255,255,255,.1)';
  context.fillRect(0, 0, boardWidth, cell * 0.22);
  context.fillStyle = 'rgba(14,44,27,.13)';
  context.fillRect(0, boardHeight - cell * 0.22, boardWidth, cell * 0.22);

  pose.obstacles.forEach((obstacle) => {
    const x = obstacle.x * cell;
    const y = obstacle.y * cell;
    context.fillStyle = 'rgba(32,90,52,.55)';
    roundRect(context, x + cell * 0.1, y + cell * 0.13, cell * 0.8, cell * 0.74, cell * 0.22);
    context.fill();
    context.fillStyle = 'rgba(206,241,134,.18)';
    roundRect(context, x + cell * 0.18, y + cell * 0.18, cell * 0.62, cell * 0.2, cell * 0.1);
    context.fill();
  });

  if (pose.portals) {
    [pose.portals.a, pose.portals.b].forEach((portal, index) => {
      const center = cellCenter(portal, cell);
      context.save();
      context.translate(center.x, center.y);
      context.rotate(now * 0.0012 * (index === 0 ? 1 : -1));
      context.shadowColor = index === 0 ? '#a77bff' : '#68e4ef';
      context.shadowBlur = cell * 0.42;
      context.strokeStyle = index === 0 ? '#b786ff' : '#71eff1';
      context.lineWidth = cell * 0.12;
      context.beginPath();
      context.arc(0, 0, cell * 0.31, 0.25, Math.PI * 1.8);
      context.stroke();
      context.strokeStyle = 'rgba(255,255,255,.72)';
      context.lineWidth = cell * 0.035;
      context.beginPath();
      context.arc(0, 0, cell * 0.18, -0.6, Math.PI * 1.3);
      context.stroke();
      context.restore();
    });
  }

  if (pose.portalTransition) {
    const transition = pose.portalTransition;
    const entry = cellCenter(transition.entry, cell);
    const exit = cellCenter(transition.exit, cell);
    const flash = Math.sin(transition.phase * Math.PI);
    context.save();
    context.globalAlpha = 0.22 + flash * 0.35;
    context.fillStyle = '#d5b5ff';
    context.beginPath();
    context.arc(transition.phase < 0.5 ? entry.x : exit.x, transition.phase < 0.5 ? entry.y : exit.y, cell * (0.32 + flash * 0.28), 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  particles.forEach((particle) => {
    const alpha = Math.max(0, particle.life / particle.maxLife);
    context.save();
    context.globalAlpha = alpha;
    context.fillStyle = particle.color;
    const x = particle.x * cell;
    const y = particle.y * cell;
    if (particle.shape === 'star') {
      context.translate(x, y);
      context.rotate(now * 0.003);
      context.beginPath();
      for (let index = 0; index < 8; index += 1) {
        const radius = index % 2 === 0 ? particle.size * cell * 1.6 : particle.size * cell * 0.6;
        const angle = (Math.PI * index) / 4;
        context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      }
      context.closePath();
      context.fill();
    } else {
      context.beginPath();
      context.arc(x, y, particle.size * cell, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  });

  pose.food.forEach((food) => drawFood(context, food, cell, pulse));
  drawSnake(context, pose, cell, skin, now, reducedMotion);
  context.restore();
};
