import type { Chapter, Exercise, ExerciseItem } from '../types/exercise.ts';

export interface AnkiMistakeEntry {
  recto: string;
  verso: string;
  tag: string;
}

function sanitizeTsvField(value: string): string {
  return value.replace(/\r?\n/g, ' ').replace(/\t/g, ' ').trim();
}

export function formatItemAnswer(
  exercise: Exercise,
  item: ExerciseItem
): string {
  if (exercise.type === 'fill_blank') {
    const fb = item as { acceptedAnswers: string[][] };
    return fb.acceptedAnswers.map((variants) => variants[0] ?? '').join(' / ');
  }
  const single = item as { acceptedAnswers: string[] };
  return single.acceptedAnswers[0] ?? '';
}

export function buildAnkiEntriesFromMistakes(
  chapter: Chapter,
  mistakes: Array<{ exercise: Exercise; item: ExerciseItem }>
): AnkiMistakeEntry[] {
  const baseTag = `${chapter.bookId}_${chapter.chapterId}`.replace(/\s+/g, '_');
  return mistakes.map(({ exercise, item }) => {
    const answer = formatItemAnswer(exercise, item);
    const recto = `[${exercise.id}] ${item.prompt}`;
    const verso = item.explanation ? `${answer} — ${item.explanation}` : answer;
    const tag = `${baseTag}_${exercise.id}`.replace(/\s+/g, '_');
    return { recto, verso, tag };
  });
}

export function generateAnkiTsv(entries: AnkiMistakeEntry[]): string {
  return entries
    .map(
      (e) =>
        `${sanitizeTsvField(e.recto)}\t${sanitizeTsvField(e.verso)}\t${sanitizeTsvField(e.tag)}`
    )
    .join('\n');
}

export function downloadAnkiTsv(filename: string, tsvContent: string): void {
  const blob = new Blob([tsvContent], { type: 'text/tab-separated-values;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
