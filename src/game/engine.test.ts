import { describe, expect, it } from 'vitest';
import { createInitialState, dailySeed, setDirection, stepGame } from './engine';
import { buildBodyRoute, buildRenderPose } from '../renderer/canvasRenderer';
import { SKINS } from '../renderer/visuals';
import { sanitizeProfile } from '../storage/profileStore';
import type { GameState } from './types';

const playing = (mode: GameState['mode'], seed = 11): GameState => {
  const state = createInitialState(mode, seed);
  state.status = 'playing';
  return state;
};

describe('SnakeTopzeira engine', () => {
  it('registers ten themed skins with distinct visual effects', () => {
    const themed = SKINS.filter((skin) => ['inferno', 'prisma', 'volt', 'geada', 'nebulosa', 'bloco', 'sakura', 'radioativa', 'aurora', 'koi'].includes(skin.id));
    expect(themed).toHaveLength(10);
    expect(new Set(themed.map((skin) => skin.effect)).size).toBe(10);
  });

  it('creates deterministic food and maze layout from a seed', () => {
    expect(createInitialState('maze', 123)).toEqual(createInitialState('maze', 123));
    expect(createInitialState('maze', 123).food).not.toEqual(createInitialState('maze', 124).food);
  });

  it('rejects an immediate reverse direction', () => {
    const state = playing('classic');
    expect(setDirection(state, 'left')).toBe(state);
    expect(setDirection(state, 'up').nextDirection).toBe('up');
  });

  it('wraps at the edge only in wrap mode', () => {
    const state = playing('wrap');
    state.snake = [{ x: 0, y: 4 }, { x: 1, y: 4 }];
    state.direction = 'left';
    state.nextDirection = 'left';
    const result = stepGame(state);
    expect(result.state.status).toBe('playing');
    expect(result.state.snake[0]).toEqual({ x: 23, y: 4 });
  });

  it('ends a classic run on a wall collision', () => {
    const state = playing('classic');
    state.snake = [{ x: 0, y: 4 }, { x: 1, y: 4 }];
    state.direction = 'left';
    state.nextDirection = 'left';
    const result = stepGame(state);
    expect(result.state.status).toBe('gameover');
    expect(result.event.type).toBe('collision');
  });

  it('uses a stable local daily seed', () => {
    const date = new Date(2026, 7, 19);
    expect(dailySeed(date)).toBe(dailySeed(date));
    expect(dailySeed(date)).not.toBe(dailySeed(new Date(2026, 7, 20)));
  });

  it.each(['small', 'medium', 'large'] as const)('keeps %s grid entities inside their configured bounds', (gridSize) => {
    const state = createInitialState('maze', 77, gridSize);
    expect(state.grid).toMatchObject({ size: gridSize });
    [...state.snake, ...state.food, ...state.obstacles].forEach((point) => {
      expect(point.x).toBeGreaterThanOrEqual(0);
      expect(point.x).toBeLessThan(state.grid.width);
      expect(point.y).toBeGreaterThanOrEqual(0);
      expect(point.y).toBeLessThan(state.grid.height);
    });
  });

  it.each(['small', 'medium', 'large'] as const)('wraps %s grid at its actual edge', (gridSize) => {
    const state = playing('wrap');
    const configured = createInitialState('wrap', 88, gridSize);
    configured.status = 'playing';
    configured.snake = [{ x: 0, y: Math.floor(configured.grid.height / 2) }, { x: 1, y: Math.floor(configured.grid.height / 2) }];
    configured.direction = 'left';
    configured.nextDirection = 'left';
    const result = stepGame(configured);
    expect(result.state.snake[0]).toEqual({ x: configured.grid.width - 1, y: configured.snake[0].y });
    expect(state.grid.width).toBe(24);
  });

  it('interpolates the head and body between logical ticks', () => {
    const before = playing('classic', 90);
    before.snake = [{ x: 11, y: 9 }, { x: 10, y: 9 }, { x: 9, y: 9 }];
    before.direction = 'right';
    before.nextDirection = 'right';
    const after = stepGame(before).state;
    const middle = buildRenderPose(before, after, 0.5);
    expect(middle.snake[0]).toEqual({ x: 11.5, y: 9 });
    expect(middle.snake[1]).toEqual({ x: 10.5, y: 9 });
    expect(buildRenderPose(before, after, 0).snake[0]).toEqual(before.snake[0]);
    expect(buildRenderPose(before, after, 1).snake[0]).toEqual(after.snake[0]);
  });

  it('retains the logical corner while the body slides through a turn', () => {
    const before = playing('classic', 91);
    before.snake = [{ x: 11, y: 9 }, { x: 10, y: 9 }, { x: 9, y: 9 }];
    before.direction = 'right';
    before.nextDirection = 'up';
    const after = stepGame(before).state;
    const route = buildBodyRoute(buildRenderPose(before, after, 0.5), 1);
    expect(route).toContainEqual({ x: 11.5, y: 9.5 });
  });

  it('keeps the same turn anchor for the entire movement interval', () => {
    const before = playing('classic', 92);
    before.snake = [{ x: 11, y: 9 }, { x: 10, y: 9 }, { x: 9, y: 9 }];
    before.direction = 'right';
    before.nextDirection = 'up';
    const after = stepGame(before).state;
    [0.01, 0.25, 0.5, 0.75, 0.99].forEach((alpha) => {
      expect(buildBodyRoute(buildRenderPose(before, after, alpha), 1)).toContainEqual({ x: 11.5, y: 9.5 });
    });
  });

  it('migrates older profiles to the medium grid', () => {
    const profile = sanitizeProfile({ version: 1, settings: { sound: true, music: true, reducedMotion: false, touchControls: 'auto' } });
    expect(profile.settings.gridSize).toBe('medium');
  });

  it('keeps portal interpolation local and exposes the exit point', () => {
    const before = playing('portal', 101);
    before.snake = [{ x: 5, y: 5 }, { x: 4, y: 5 }, { x: 3, y: 5 }];
    before.direction = 'right';
    before.nextDirection = 'right';
    before.portals = { a: { x: 6, y: 5 }, b: { x: 18, y: 12 } };
    before.food = before.food.filter((food) => !((food.x === 6 && food.y === 5) || (food.x === 18 && food.y === 12)));
    const stepped = stepGame(before);
    expect(stepped.event.type).toBe('portal');
    expect(stepped.event.portalExit).toEqual({ x: 18, y: 12 });
    const earlyPose = buildRenderPose(before, stepped.state, 0.25, stepped.event);
    const latePose = buildRenderPose(before, stepped.state, 0.75, stepped.event);
    expect(earlyPose.snake[0].x).toBeLessThan(7);
    expect(latePose.snake[0]).toEqual({ x: 18, y: 12 });
  });
});
