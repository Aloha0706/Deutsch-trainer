import type { CheckStatus } from './checker.ts';

export const STORAGE_KEY = 'deutsch_trainer_progress_v1';

export interface ItemProgress {
  status: CheckStatus;
  attempts: number;
  mistakes: number;
  updatedAt: string;
}

export type ProgressMap = Record<string, ItemProgress>;

export function makeItemKey(
  bookId: string,
  chapterId: string,
  exerciseId: string,
  itemId: string
): string {
  return `${bookId}:${chapterId}:${exerciseId}:${itemId}`;
}

export function loadProgress(): ProgressMap {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return {};
    }
    return parsed as ProgressMap;
  } catch {
    return {};
  }
}

export function saveProgress(progress: ProgressMap): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

export function recordAttempt(
  progress: ProgressMap,
  key: string,
  status: CheckStatus
): ProgressMap {
  const prev = progress[key];
  const next: ItemProgress = {
    status,
    attempts: (prev?.attempts ?? 0) + 1,
    mistakes: (prev?.mistakes ?? 0) + (status === 'correct' ? 0 : 1),
    updatedAt: new Date().toISOString(),
  };
  const updated: ProgressMap = {
    ...progress,
    [key]: next,
  };
  saveProgress(updated);
  return updated;
}

export function computeMasteryPercent(
  progress: ProgressMap,
  keys: string[]
): number {
  if (keys.length === 0) return 0;
  let mastered = 0;
  for (const key of keys) {
    if (progress[key]?.status === 'correct') {
      mastered += 1;
    }
  }
  return Math.round((mastered / keys.length) * 100);
}

export function getMistakeKeys(
  progress: ProgressMap,
  keys: string[]
): string[] {
  return keys.filter((key) => {
    const entry = progress[key];
    return entry !== undefined && entry.status !== 'correct';
  });
}

export function resetChapterProgress(
  progress: ProgressMap,
  bookId: string,
  chapterId: string
): ProgressMap {
  const prefix = `${bookId}:${chapterId}:`;
  const updated: ProgressMap = {};
  for (const [k, v] of Object.entries(progress)) {
    if (!k.startsWith(prefix)) {
      updated[k] = v;
    }
  }
  saveProgress(updated);
  return updated;
}
