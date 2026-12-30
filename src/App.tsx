import { useMemo, useState } from 'react';
import { CHAPTERS } from './data/index.ts';
import type { Chapter, Exercise, ExerciseItem } from './types/exercise.ts';
import {
  computeMasteryPercent,
  getMistakeKeys,
  loadProgress,
  makeItemKey,
  recordAttempt,
  type ProgressMap,
} from './engine/storage.ts';
import {
  buildAnkiEntriesFromMistakes,
  downloadAnkiTsv,
  generateAnkiTsv,
} from './engine/ankiExport.ts';
import type { CheckStatus } from './engine/checker.ts';
import { ExerciseRunner } from './components/ExerciseRunner.tsx';

type ViewState =
  | { level: 'books' }
  | { level: 'chapters'; bookId: string }
  | { level: 'exercises'; chapter: Chapter }
  | {
      level: 'run';
      chapter: Chapter;
      exercise: Exercise;
      items: ExerciseItem[];
      isMistakeReview: boolean;
    };

const TYPE_LABELS: Record<Exercise['type'], string> = {
  fill_blank: 'Texte à trous',
  choice: 'QCM',
  reorder: 'Ordre des mots',
  transform: 'Transformation',
};

export function App() {
  const [progress, setProgress] = useState<ProgressMap>(() => loadProgress());
  const [view, setView] = useState<ViewState>({ level: 'books' });

  const books = useMemo(() => {
    const map = new Map<string, { bookId: string; bookTitle: string; chapters: Chapter[] }>();
    for (const ch of CHAPTERS) {
      const existing = map.get(ch.bookId);
      if (existing) {
        existing.chapters.push(ch);
      } else {
        map.set(ch.bookId, {
          bookId: ch.bookId,
          bookTitle: ch.bookTitle,
          chapters: [ch],
        });
      }
    }
    return Array.from(map.values());
  }, []);

  function getChapterItemKeys(chapter: Chapter): string[] {
    return chapter.exercises.flatMap((ex) =>
      ex.items.map((item) => makeItemKey(chapter.bookId, chapter.chapterId, ex.id, item.id))
    );
  }

  function getExerciseItemKeys(chapter: Chapter, exercise: Exercise): string[] {
    return exercise.items.map((item) =>
      makeItemKey(chapter.bookId, chapter.chapterId, exercise.id, item.id)
    );
  }

  function handleRecordResult(
    chapter: Chapter,
    exercise: Exercise,
    itemId: string,
    status: CheckStatus
  ) {
    const key = makeItemKey(chapter.bookId, chapter.chapterId, exercise.id, itemId);
    setProgress((prev) => recordAttempt(prev, key, status));
  }

  function handleExportChapterMistakes(chapter: Chapter) {
    const mistakes: Array<{ exercise: Exercise; item: ExerciseItem }> = [];
    for (const ex of chapter.exercises) {
      for (const item of ex.items) {
        const key = makeItemKey(chapter.bookId, chapter.chapterId, ex.id, item.id);
        const entry = progress[key];
        if (entry && entry.status !== 'correct') {
          mistakes.push({ exercise: ex, item });
        }
      }
    }
    if (mistakes.length === 0) return;
    const entries = buildAnkiEntriesFromMistakes(chapter, mistakes);
    downloadAnkiTsv(
      `${chapter.bookId}_${chapter.chapterId}_erreurs.tsv`,
      generateAnkiTsv(entries)
    );
  }

  function startExercise(chapter: Chapter, exercise: Exercise, onlyMistakes = false) {
    const items = onlyMistakes
      ? exercise.items.filter((item) => {
          const key = makeItemKey(chapter.bookId, chapter.chapterId, exercise.id, item.id);
          const entry = progress[key];
          return entry !== undefined && entry.status !== 'correct';
        })
      : exercise.items;
    setView({
      level: 'run',
      chapter,
      exercise,
      items: items.length > 0 ? items : exercise.items,
      isMistakeReview: onlyMistakes && items.length > 0,
    });
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-10 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => setView({ level: 'books' })}
            className="flex items-center gap-2.5 text-left"
          >
            <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="h-8 w-8 rounded-lg" />
            <div>
              <div className="text-base font-bold leading-tight text-slate-100">
                Deutsch Trainer
              </div>
              <div className="text-xs text-slate-400">Hors-ligne · A1+</div>
            </div>
          </button>
          <span className="rounded-full border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs text-slate-400">
            Phase 0
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
        {view.level === 'books' && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-slate-100 sm:text-3xl">
                Mes manuels
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                Sélectionne un livre pour continuer dans l&apos;ordre progressif des chapitres.
              </p>
            </div>

            <div className="grid gap-4">
              {books.map((book) => {
                const keys = book.chapters.flatMap(getChapterItemKeys);
                const mastery = computeMasteryPercent(progress, keys);
                return (
                  <button
                    key={book.bookId}
                    type="button"
                    onClick={() => setView({ level: 'chapters', bookId: book.bookId })}
                    className="group rounded-2xl border border-slate-800 bg-slate-900/70 p-5 text-left transition hover:border-sky-500/60 hover:bg-slate-900"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <h2 className="text-xl font-bold text-slate-100 group-hover:text-sky-300">
                          {book.bookTitle}
                        </h2>
                        <p className="mt-1 text-sm text-slate-400">
                          {book.chapters.length} chapitre{book.chapters.length > 1 ? 's' : ''} · {keys.length} items
                        </p>
                      </div>
                      <div className="text-right">
                        <div className="text-2xl font-bold text-sky-400">{mastery}%</div>
                        <div className="text-xs text-slate-500">Maîtrise</div>
                      </div>
                    </div>
                    <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-sky-500 transition-all"
                        style={{ width: `${mastery}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {view.level === 'chapters' && (() => {
          const book = books.find((b) => b.bookId === view.bookId);
          if (!book) return null;
          return (
            <div className="space-y-6">
              <button
                type="button"
                onClick={() => setView({ level: 'books' })}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-800"
              >
                <span aria-hidden="true">←</span> Retour
              </button>

              <div>
                <h1 className="text-2xl font-bold text-slate-100">{book.bookTitle}</h1>
                <p className="mt-1 text-sm text-slate-400">Choisis un chapitre</p>
              </div>

              <div className="grid gap-4">
                {book.chapters.map((ch) => {
                  const keys = getChapterItemKeys(ch);
                  const mastery = computeMasteryPercent(progress, keys);
                  const mistakesCount = getMistakeKeys(progress, keys).length;
                  return (
                    <button
                      key={ch.chapterId}
                      type="button"
                      onClick={() => setView({ level: 'exercises', chapter: ch })}
                      className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 text-left transition hover:border-sky-500/60 hover:bg-slate-900"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-sky-500/20 px-2 py-0.5 text-xs font-bold uppercase text-sky-300">
                              {ch.chapterId}
                            </span>
                            {!ch.verifiedByHuman && (
                              <span className="rounded border border-amber-500/40 bg-amber-950/50 px-2 py-0.5 text-xs font-medium text-amber-300">
                                Non vérifié
                              </span>
                            )}
                          </div>
                          <h2 className="text-xl font-bold text-slate-100">{ch.title}</h2>
                          <p className="text-sm text-slate-400">
                            {ch.exercises.length} exercices · {keys.length} items
                            {mistakesCount > 0 ? ` · ${mistakesCount} erreur(s) à revoir` : ''}
                          </p>
                        </div>
                        <div className="text-right">
                          <div className="text-2xl font-bold text-sky-400">{mastery}%</div>
                          <div className="text-xs text-slate-500">Maîtrise</div>
                        </div>
                      </div>
                      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full bg-sky-500 transition-all"
                          style={{ width: `${mastery}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {view.level === 'exercises' && (() => {
          const ch = view.chapter;
          const chapterKeys = getChapterItemKeys(ch);
          const chapterMistakesCount = getMistakeKeys(progress, chapterKeys).length;
          return (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setView({ level: 'chapters', bookId: ch.bookId })}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-800"
                >
                  <span aria-hidden="true">←</span> Retour
                </button>
                {chapterMistakesCount > 0 && (
                  <button
                    type="button"
                    onClick={() => handleExportChapterMistakes(ch)}
                    className="rounded-lg border border-sky-500/60 bg-sky-950/40 px-3.5 py-2 text-sm font-semibold text-sky-200 transition hover:bg-sky-900/60"
                  >
                    Exporter mes erreurs (.tsv) · {chapterMistakesCount}
                  </button>
                )}
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-sky-400">
                    {ch.bookTitle} · {ch.chapterId}
                  </span>
                  {!ch.verifiedByHuman && (
                    <span className="rounded border border-amber-500/40 bg-amber-950/50 px-2 py-0.5 text-xs font-medium text-amber-300">
                      Corrigés générés (à relire)
                    </span>
                  )}
                </div>
                <h1 className="text-2xl font-bold text-slate-100">{ch.title}</h1>
              </div>

              <div className="grid gap-3">
                {ch.exercises.map((ex) => {
                  const keys = getExerciseItemKeys(ch, ex);
                  const mastery = computeMasteryPercent(progress, keys);
                  const mistakesCount = getMistakeKeys(progress, keys).length;
                  return (
                    <div
                      key={ex.id}
                      className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 transition hover:border-slate-700"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-sky-500/20 px-2 py-0.5 text-xs font-bold text-sky-300">
                              {ex.id}
                            </span>
                            <span className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
                              {TYPE_LABELS[ex.type]}
                            </span>
                            <span className="text-xs text-slate-500">
                              {ex.items.length} items
                            </span>
                          </div>
                          <h2 className="text-base font-bold text-slate-100 sm:text-lg">
                            {ex.title}
                          </h2>
                          <div className="flex items-center gap-3 pt-1">
                            <div className="h-1.5 w-32 overflow-hidden rounded-full bg-slate-800 sm:w-44">
                              <div
                                className="h-full rounded-full bg-emerald-500 transition-all"
                                style={{ width: `${mastery}%` }}
                              />
                            </div>
                            <span className="text-xs font-medium text-slate-400">
                              {mastery}%
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {mistakesCount > 0 && (
                            <button
                              type="button"
                              onClick={() => startExercise(ch, ex, true)}
                              className="rounded-lg border border-amber-500/50 bg-amber-950/40 px-3 py-2 text-xs font-semibold text-amber-300 transition hover:bg-amber-900/50"
                            >
                              Erreurs ({mistakesCount})
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => startExercise(ch, ex, false)}
                            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-500"
                          >
                            Lancer
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {view.level === 'run' && (() => {
          const exIndex = view.chapter.exercises.findIndex((e) => e.id === view.exercise.id);
          const nextExercise =
            exIndex >= 0 && exIndex + 1 < view.chapter.exercises.length
              ? view.chapter.exercises[exIndex + 1]
              : undefined;
          return (
            <ExerciseRunner
              chapter={view.chapter}
              exercise={view.exercise}
              itemsToRun={view.items}
              isMistakeReview={view.isMistakeReview}
              onRecordResult={(itemId, status) =>
                handleRecordResult(view.chapter, view.exercise, itemId, status)
              }
              onBack={() => setView({ level: 'exercises', chapter: view.chapter })}
              hasNextExercise={Boolean(nextExercise)}
              onNextExercise={
                nextExercise ? () => startExercise(view.chapter, nextExercise, false) : undefined
              }
            />
          );
        })()}
      </main>
    </div>
  );
}

export default App;
