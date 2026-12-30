import type { CheckStatus } from './checker.ts';

export const STATS_STORAGE_KEY = 'deutsch_trainer_stats_v1';
export const MAX_ITEM_DURATION_SECONDS = 120;

export interface DailyStat {
  date: string;
  itemsAnswered: number;
  correctCount: number;
  almostCount: number;
  incorrectCount: number;
  durationSeconds: number;
}

export type StatsMap = Record<string, DailyStat>;

export interface StatsSummary {
  today: {
    items: number;
    durationSeconds: number;
    accuracyPercent: number;
  };
  totals: {
    totalItems: number;
    totalDurationSeconds: number;
    overallAccuracyPercent: number;
    activeDays: number;
  };
  streak: {
    current: number;
    best: number;
  };
  last7Days: Array<{
    date: string;
    dayLabel: string;
    items: number;
    durationSeconds: number;
  }>;
  last28Days: Array<{
    date: string;
    items: number;
    level: 0 | 1 | 2 | 3 | 4;
  }>;
}

const FRENCH_SHORT_DAYS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'] as const;

export function getLocalDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDays(date: Date, delta: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + delta);
  return copy;
}

function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map((n) => Number.parseInt(n, 10));
  return new Date(y, (m || 1) - 1, d || 1);
}

export function loadStats(): StatsMap {
  try {
    const raw = window.localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return {};
    }
    return parsed as StatsMap;
  } catch {
    return {};
  }
}

export function saveStats(stats: StatsMap): void {
  try {
    window.localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

export function recordAnswerStat(
  stats: StatsMap,
  status: CheckStatus,
  elapsedSeconds: number,
  now = new Date()
): StatsMap {
  const key = getLocalDateKey(now);
  const clampedSeconds = Math.max(
    0,
    Math.min(MAX_ITEM_DURATION_SECONDS, Math.round(elapsedSeconds))
  );
  const prev = stats[key] ?? {
    date: key,
    itemsAnswered: 0,
    correctCount: 0,
    almostCount: 0,
    incorrectCount: 0,
    durationSeconds: 0,
  };

  const next: DailyStat = {
    date: key,
    itemsAnswered: prev.itemsAnswered + 1,
    correctCount: prev.correctCount + (status === 'correct' ? 1 : 0),
    almostCount: prev.almostCount + (status === 'almost' ? 1 : 0),
    incorrectCount: prev.incorrectCount + (status === 'incorrect' ? 1 : 0),
    durationSeconds: prev.durationSeconds + clampedSeconds,
  };

  const updated: StatsMap = {
    ...stats,
    [key]: next,
  };
  saveStats(updated);
  return updated;
}

export function computeStreak(
  stats: StatsMap,
  now = new Date()
): { current: number; best: number } {
  const activeDates = Object.values(stats)
    .filter((d) => d.itemsAnswered > 0)
    .map((d) => d.date)
    .sort();

  if (activeDates.length === 0) {
    return { current: 0, best: 0 };
  }

  let best = 0;
  let running = 0;
  let prevDate: Date | null = null;

  for (const key of activeDates) {
    const curr = parseDateKey(key);
    if (prevDate) {
      const diffDays = Math.round(
        (curr.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24)
      );
      running = diffDays === 1 ? running + 1 : 1;
    } else {
      running = 1;
    }
    if (running > best) best = running;
    prevDate = curr;
  }

  const todayKey = getLocalDateKey(now);
  const yesterdayKey = getLocalDateKey(addDays(now, -1));
  const activeSet = new Set(activeDates);

  let current = 0;
  let cursor = activeSet.has(todayKey)
    ? new Date(now.getFullYear(), now.getMonth(), now.getDate())
    : activeSet.has(yesterdayKey)
      ? addDays(now, -1)
      : null;

  while (cursor && activeSet.has(getLocalDateKey(cursor))) {
    current += 1;
    cursor = addDays(cursor, -1);
  }

  return { current, best };
}

function getHeatmapLevel(items: number): 0 | 1 | 2 | 3 | 4 {
  if (items <= 0) return 0;
  if (items <= 4) return 1;
  if (items <= 14) return 2;
  if (items <= 29) return 3;
  return 4;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  if (safe === 0) return '0 min';
  if (safe < 60) return `${safe} s`;
  const totalMinutes = Math.round(safe / 60);
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours} h ${mins} min` : `${hours} h`;
}

export function computeStatsSummary(
  stats: StatsMap,
  now = new Date()
): StatsSummary {
  const todayKey = getLocalDateKey(now);
  const todayStat = stats[todayKey];
  const todayItems = todayStat?.itemsAnswered ?? 0;
  const todayAccuracy =
    todayItems > 0
      ? Math.round(((todayStat?.correctCount ?? 0) / todayItems) * 100)
      : 0;

  let totalItems = 0;
  let totalCorrect = 0;
  let totalDurationSeconds = 0;
  let activeDays = 0;

  for (const day of Object.values(stats)) {
    if (day.itemsAnswered > 0) {
      activeDays += 1;
      totalItems += day.itemsAnswered;
      totalCorrect += day.correctCount;
      totalDurationSeconds += day.durationSeconds;
    }
  }

  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const dateObj = addDays(now, i - 6);
    const key = getLocalDateKey(dateObj);
    const entry = stats[key];
    return {
      date: key,
      dayLabel: FRENCH_SHORT_DAYS[dateObj.getDay()],
      items: entry?.itemsAnswered ?? 0,
      durationSeconds: entry?.durationSeconds ?? 0,
    };
  });

  const last28Days = Array.from({ length: 28 }, (_, i) => {
    const dateObj = addDays(now, i - 27);
    const key = getLocalDateKey(dateObj);
    const items = stats[key]?.itemsAnswered ?? 0;
    return {
      date: key,
      items,
      level: getHeatmapLevel(items),
    };
  });

  return {
    today: {
      items: todayItems,
      durationSeconds: todayStat?.durationSeconds ?? 0,
      accuracyPercent: todayAccuracy,
    },
    totals: {
      totalItems,
      totalDurationSeconds,
      overallAccuracyPercent:
        totalItems > 0 ? Math.round((totalCorrect / totalItems) * 100) : 0,
      activeDays,
    },
    streak: computeStreak(stats, now),
    last7Days,
    last28Days,
  };
}
