import type { Chapter, Exercise, ExerciseItem } from '../types/exercise.ts';
import { makeItemKey, type ProgressMap } from './storage.ts';
import { buildAnkiEntriesFromMistakes, generateAnkiTsv } from './ankiExport.ts';

export interface GlobalMistakeItem {
  key: string;
  chapter: Chapter;
  exercise: Exercise;
  item: ExerciseItem;
  mistakes: number;
  updatedAt: string;
}

export function collectGlobalMistakes(
  chapters: Chapter[],
  progress: ProgressMap
): GlobalMistakeItem[] {
  const result: GlobalMistakeItem[] = [];

  for (const chapter of chapters) {
    for (const exercise of chapter.exercises) {
      for (const item of exercise.items) {
        const key = makeItemKey(chapter.bookId, chapter.chapterId, exercise.id, item.id);
        const entry = progress[key];
        if (entry && entry.status !== 'correct') {
          result.push({
            key,
            chapter,
            exercise,
            item,
            mistakes: entry.mistakes,
            updatedAt: entry.updatedAt,
          });
        }
      }
    }
  }

  result.sort((a, b) => {
    if (b.mistakes !== a.mistakes) return b.mistakes - a.mistakes;
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  return result;
}

export function buildGlobalAnkiTsv(mistakes: GlobalMistakeItem[]): string {
  const entries = mistakes.flatMap((m) =>
    buildAnkiEntriesFromMistakes(m.chapter, [{ exercise: m.exercise, item: m.item }])
  );
  return generateAnkiTsv(entries);
}
