import type { GameMode, GridSize } from '../game/types';

export const PROFILE_KEY = 'snaketopzeira:v1';

export type TouchControls = 'auto' | 'always' | 'never';

export interface ModeRecord {
  bestScore: number;
  bestLength: number;
  bestTimeMs: number;
  plays: number;
  wins: number;
}

export interface DailyRecord {
  score: number;
  medal: 'none' | 'bronze' | 'silver' | 'gold';
  completedAt: string;
}

export interface UserProfile {
  version: 1;
  stars: number;
  selectedSkin: string;
  selectedTheme: string;
  settings: {
    sound: boolean;
    music: boolean;
    reducedMotion: boolean;
    touchControls: TouchControls;
    gridSize: GridSize;
  };
  records: Record<GameMode, ModeRecord>;
  daily: Record<string, DailyRecord>;
  achievements: string[];
  totals: {
    games: number;
    fruits: number;
    goldenFruits: number;
    score: number;
  };
}

const modes: GameMode[] = ['classic', 'wrap', 'maze', 'portal', 'turbo'];

const emptyRecord = (): ModeRecord => ({ bestScore: 0, bestLength: 0, bestTimeMs: 0, plays: 0, wins: 0 });

export const defaultProfile = (): UserProfile => ({
  version: 1,
  stars: 0,
  selectedSkin: 'topzera',
  selectedTheme: 'meadow',
  settings: { sound: true, music: true, reducedMotion: false, touchControls: 'auto', gridSize: 'medium' },
  records: {
    classic: emptyRecord(),
    wrap: emptyRecord(),
    maze: emptyRecord(),
    portal: emptyRecord(),
    turbo: emptyRecord(),
  },
  daily: {},
  achievements: [],
  totals: { games: 0, fruits: 0, goldenFruits: 0, score: 0 },
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const numberOr = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;

export const sanitizeProfile = (input: unknown): UserProfile => {
  const fresh = defaultProfile();
  if (!isRecord(input) || input.version !== 1) return fresh;
  fresh.stars = numberOr(input.stars, 0);
  fresh.selectedSkin = typeof input.selectedSkin === 'string' ? input.selectedSkin : fresh.selectedSkin;
  fresh.selectedTheme = typeof input.selectedTheme === 'string' ? input.selectedTheme : fresh.selectedTheme;
  if (isRecord(input.settings)) {
    fresh.settings.sound = input.settings.sound !== false;
    fresh.settings.music = input.settings.music !== false;
    fresh.settings.reducedMotion = input.settings.reducedMotion === true;
    if (input.settings.touchControls === 'auto' || input.settings.touchControls === 'always' || input.settings.touchControls === 'never') {
      fresh.settings.touchControls = input.settings.touchControls;
    }
    if (input.settings.gridSize === 'small' || input.settings.gridSize === 'medium' || input.settings.gridSize === 'large') {
      fresh.settings.gridSize = input.settings.gridSize;
    }
  }
  if (isRecord(input.records)) {
    const inputRecords = input.records;
    modes.forEach((mode) => {
      const record = isRecord(inputRecords[mode]) ? inputRecords[mode] as Record<string, unknown> : {};
      fresh.records[mode] = {
        bestScore: numberOr(record.bestScore, 0),
        bestLength: numberOr(record.bestLength, 0),
        bestTimeMs: numberOr(record.bestTimeMs, 0),
        plays: numberOr(record.plays, 0),
        wins: numberOr(record.wins, 0),
      };
    });
  }
  if (isRecord(input.daily)) {
    Object.entries(input.daily).forEach(([key, value]) => {
      if (!isRecord(value)) return;
      const medal = value.medal === 'bronze' || value.medal === 'silver' || value.medal === 'gold' ? value.medal : 'none';
      fresh.daily[key] = { score: numberOr(value.score, 0), medal, completedAt: typeof value.completedAt === 'string' ? value.completedAt : '' };
    });
  }
  if (Array.isArray(input.achievements)) fresh.achievements = input.achievements.filter((item): item is string => typeof item === 'string').slice(0, 100);
  if (isRecord(input.totals)) {
    fresh.totals = {
      games: numberOr(input.totals.games, 0),
      fruits: numberOr(input.totals.fruits, 0),
      goldenFruits: numberOr(input.totals.goldenFruits, 0),
      score: numberOr(input.totals.score, 0),
    };
  }
  return fresh;
};

export const loadProfile = (): UserProfile => {
  if (typeof window === 'undefined') return defaultProfile();
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (!raw) return defaultProfile();
    const parsed: unknown = JSON.parse(raw);
    const profile = sanitizeProfile(parsed);
    if (!isRecord(parsed) || parsed.version !== 1) {
      window.localStorage.setItem(`${PROFILE_KEY}:backup`, raw);
      window.localStorage.removeItem(PROFILE_KEY);
    }
    return profile;
  } catch {
    return defaultProfile();
  }
};

export const saveProfile = (profile: UserProfile): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Private browsing or a full storage quota should never stop a game.
  }
};

export const updateRecord = (
  profile: UserProfile,
  mode: GameMode,
  result: { score: number; length: number; elapsedMs: number; won: boolean; fruits: number; goldenFruits: number },
): { profile: UserProfile; newRecord: boolean; unlocked: string[] } => {
  const next = sanitizeProfile(profile);
  const record = next.records[mode];
  const newRecord = result.score > record.bestScore;
  record.bestScore = Math.max(record.bestScore, result.score);
  record.bestLength = Math.max(record.bestLength, result.length);
  record.bestTimeMs = Math.max(record.bestTimeMs, result.elapsedMs);
  record.plays += 1;
  if (result.won) record.wins += 1;
  next.stars += result.won ? 3 : Math.max(0, Math.floor(result.score / 100));
  next.totals.games += 1;
  next.totals.fruits += result.fruits;
  next.totals.goldenFruits += result.goldenFruits;
  next.totals.score += result.score;
  const unlocked: string[] = [];
  const unlock = (id: string) => {
    if (!next.achievements.includes(id)) {
      next.achievements.push(id);
      unlocked.push(id);
    }
  };
  if (next.totals.games === 1) unlock('first-game');
  if (next.totals.fruits >= 10) unlock('fruit-fan');
  if (next.totals.goldenFruits >= 3) unlock('golden-touch');
  if (result.length >= 15) unlock('long-tail');
  if (Object.values(next.records).every((item) => item.plays > 0)) unlock('mode-master');
  if (newRecord) unlock('new-record');
  saveProfile(next);
  return { profile: next, newRecord, unlocked };
};

export const todayKey = (date = new Date()): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};
