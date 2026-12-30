import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import {
  buildGlobalAnkiTsv,
  collectGlobalMistakes,
  type GlobalMistakeItem,
} from './engine/mistakes.ts';
import { loadStats, recordAnswerStat, type StatsMap } from './engine/stats.ts';
import type { CheckStatus } from './engine/checker.ts';
import { ExerciseRunner } from './components/ExerciseRunner.tsx';
import { GlobalMistakesRunner } from './components/GlobalMistakesRunner.tsx';
import { StatsView } from './components/StatsView.tsx';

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
    }
  | { level: 'global_mistakes'; mistakes: GlobalMistakeItem[] }
  | { level: 'stats' };

const TYPE_LABELS: Record<Exercise['type'], string> = {
  fill_blank: 'Texte à trous',
  choice: 'QCM',
  reorder: 'Ordre des mots',
  transform: 'Transformation',
};

const EDGE_MARGIN_PX = 32;
const SWIPE_THRESHOLD_PX = 75;
const EXIT_TIMEOUT_MS = 2500;

export function App() {
  const [progress, setProgress] = useState<ProgressMap>(() => loadProgress());
  const [stats, setStats] = useState<StatsMap>(() => loadStats());
  const [view, setView] = useState<ViewState>({ level: 'books' });
  const [exitToastVisible, setExitToastVisible] = useState(false);
  const [navDirection, setNavDirection] = useState<'forward' | 'back' | 'none'>('none');
  const [transitionKey, setTransitionKey] = useState(0);
  const [dragOffsetX, setDragOffsetX] = useState(0);

  const stackRef = useRef<ViewState[]>([{ level: 'books' }]);
  const exitArmedRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);
  const touchStartRef = useRef<{
    x: number;
    y: number;
    ignored: boolean;
    locked: 'horizontal' | 'vertical' | null;
  } | null>(null);
  const lastVisitedRef = useRef<{
    bookId: string | null;
    chapterId: string | null;
    exerciseId: string | null;
  }>({ bookId: null, chapterId: null, exerciseId: null });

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

  const globalMistakes = useMemo(
    () => collectGlobalMistakes(CHAPTERS, progress),
    [progress]
  );

  const clearExitTimer = useCallback(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, []);

  const disarmExit = useCallback(() => {
    clearExitTimer();
    exitArmedRef.current = false;
    setExitToastVisible(false);
  }, [clearExitTimer]);

  const pushView = useCallback(
    (next: ViewState) => {
      disarmExit();
      if (next.level === 'chapters') {
        lastVisitedRef.current.bookId = next.bookId;
      } else if (next.level === 'exercises') {
        lastVisitedRef.current.bookId = next.chapter.bookId;
        lastVisitedRef.current.chapterId = next.chapter.chapterId;
      } else if (next.level === 'run') {
        lastVisitedRef.current.bookId = next.chapter.bookId;
        lastVisitedRef.current.chapterId = next.chapter.chapterId;
        lastVisitedRef.current.exerciseId = next.exercise.id;
      }
      stackRef.current = [...stackRef.current, next];
      window.history.pushState({ depth: stackRef.current.length }, '');
      setNavDirection('forward');
      setTransitionKey((k) => k + 1);
      setView(next);
    },
    [disarmExit]
  );

  const replaceView = useCallback(
    (next: ViewState) => {
      disarmExit();
      if (next.level === 'chapters') {
        lastVisitedRef.current.bookId = next.bookId;
      } else if (next.level === 'exercises') {
        lastVisitedRef.current.bookId = next.chapter.bookId;
        lastVisitedRef.current.chapterId = next.chapter.chapterId;
      } else if (next.level === 'run') {
        lastVisitedRef.current.bookId = next.chapter.bookId;
        lastVisitedRef.current.chapterId = next.chapter.chapterId;
        lastVisitedRef.current.exerciseId = next.exercise.id;
      }
      stackRef.current = [...stackRef.current.slice(0, -1), next];
      window.history.replaceState({ depth: stackRef.current.length }, '');
      setNavDirection('forward');
      setTransitionKey((k) => k + 1);
      setView(next);
    },
    [disarmExit]
  );

  const navigateBack = useCallback(() => {
    if (stackRef.current.length > 1) {
      window.history.back();
    }
  }, []);

  const navigateToHome = useCallback(() => {
    disarmExit();
    const stepsBack = stackRef.current.length - 1;
    if (stepsBack > 0) {
      stackRef.current = [{ level: 'books' }];
      setNavDirection('back');
      setTransitionKey((k) => k + 1);
      setView({ level: 'books' });
      window.history.go(-stepsBack);
    }
  }, [disarmExit]);

  useEffect(() => {
    // Set up root + guard entry so the first back gesture on Home shows the exit toast.
    window.history.replaceState({ root: true }, '');
    window.history.pushState({ guard: true }, '');

    function handlePopState() {
      if (stackRef.current.length > 1) {
        disarmExit();
        const nextStack = stackRef.current.slice(0, -1);
        stackRef.current = nextStack;
        setNavDirection('back');
        setTransitionKey((k) => k + 1);
        setView(nextStack[nextStack.length - 1]);
        return;
      }

      if (exitArmedRef.current) {
        disarmExit();
        window.history.back();
        return;
      }

      exitArmedRef.current = true;
      setExitToastVisible(true);
      clearExitTimer();
      exitTimerRef.current = window.setTimeout(() => {
        exitArmedRef.current = false;
        setExitToastVisible(false);
        window.history.pushState({ guard: true }, '');
      }, EXIT_TIMEOUT_MS);
    }

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      clearExitTimer();
    };
  }, [clearExitTimer, disarmExit]);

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
    status: CheckStatus,
    elapsedSeconds: number
  ) {
    const key = makeItemKey(chapter.bookId, chapter.chapterId, exercise.id, itemId);
    setProgress((prev) => recordAttempt(prev, key, status));
    setStats((prev) => recordAnswerStat(prev, status, elapsedSeconds));
  }

  function handleRecordGlobalResult(
    entry: GlobalMistakeItem,
    status: CheckStatus,
    elapsedSeconds: number
  ) {
    setProgress((prev) => recordAttempt(prev, entry.key, status));
    setStats((prev) => recordAnswerStat(prev, status, elapsedSeconds));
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

  function handleExportAllMistakes() {
    if (globalMistakes.length === 0) return;
    downloadAnkiTsv(
      'deutsch_trainer_toutes_erreurs.tsv',
      buildGlobalAnkiTsv(globalMistakes)
    );
  }

  const startExercise = useCallback(
    (
      chapter: Chapter,
      exercise: Exercise,
      onlyMistakes = false,
      replaceCurrent = false
    ) => {
      const items = onlyMistakes
        ? exercise.items.filter((item) => {
            const key = makeItemKey(chapter.bookId, chapter.chapterId, exercise.id, item.id);
            const entry = progress[key];
            return entry !== undefined && entry.status !== 'correct';
          })
        : exercise.items;
      const nextState: ViewState = {
        level: 'run',
        chapter,
        exercise,
        items: items.length > 0 ? items : exercise.items,
        isMistakeReview: onlyMistakes && items.length > 0,
      };
      if (replaceCurrent) {
        replaceView(nextState);
      } else {
        pushView(nextState);
      }
    },
    [progress, pushView, replaceView]
  );

  function handleSwipeForward() {
    if (view.level === 'books') {
      const targetBook =
        books.find((b) => b.bookId === lastVisitedRef.current.bookId) ?? books[0];
      if (targetBook) {
        pushView({ level: 'chapters', bookId: targetBook.bookId });
      }
      return;
    }

    if (view.level === 'chapters') {
      const book = books.find((b) => b.bookId === view.bookId);
      if (!book) return;
      const targetChapter =
        book.chapters.find((c) => c.chapterId === lastVisitedRef.current.chapterId) ??
        book.chapters[0];
      if (targetChapter) {
        pushView({ level: 'exercises', chapter: targetChapter });
      }
      return;
    }

    if (view.level === 'exercises') {
      const ch = view.chapter;
      const lastEx = ch.exercises.find((e) => e.id === lastVisitedRef.current.exerciseId);
      const firstUnfinished = ch.exercises.find((ex) => {
        const keys = ex.items.map((item) =>
          makeItemKey(ch.bookId, ch.chapterId, ex.id, item.id)
        );
        return computeMasteryPercent(progress, keys) < 100;
      });
      const targetEx = lastEx ?? firstUnfinished ?? ch.exercises[0];
      if (targetEx) {
        startExercise(ch, targetEx, false);
      }
    }
  }

  function handleTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    if (e.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    const touch = e.touches[0];
    const target = e.target as HTMLElement | null;
    const isInput =
      target !== null &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
    const isEdge =
      touch.clientX < EDGE_MARGIN_PX ||
      touch.clientX > window.innerWidth - EDGE_MARGIN_PX;

    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      ignored: isInput || isEdge,
      locked: null,
    };
  }

  function handleTouchMove(e: React.TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current;
    if (!start || start.ignored || e.touches.length !== 1) return;

    const touch = e.touches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;

    if (start.locked === null) {
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.4) {
        start.locked = 'horizontal';
      } else {
        start.locked = 'vertical';
        return;
      }
    }

    if (start.locked !== 'horizontal') return;

    const atHomeGoingBack = view.level === 'books' && dx > 0;
    const factor = atHomeGoingBack ? 0.15 : 0.45;
    const damped = Math.max(-96, Math.min(96, dx * factor));
    setDragOffsetX(damped);
  }

  function handleTouchCancel() {
    touchStartRef.current = null;
    setDragOffsetX(0);
  }

  function handleTouchEnd(e: React.TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    setDragOffsetX(0);
    if (!start || start.ignored || e.changedTouches.length !== 1) return;

    const end = e.changedTouches[0];
    const dx = end.clientX - start.x;
    const dy = end.clientY - start.y;

    if (Math.abs(dx) < SWIPE_THRESHOLD_PX) return;
    if (Math.abs(dx) <= Math.abs(dy) * 1.6) return;

    if (dx > 0) {
      if (view.level !== 'books') {
        navigateBack();
      }
    } else {
      handleSwipeForward();
    }
  }

  const slideClass =
    navDirection === 'forward'
      ? 'page-slide-forward'
      : navDirection === 'back'
        ? 'page-slide-back'
        : '';

  return (
    <div
      className="min-h-screen overflow-x-hidden bg-slate-950 text-slate-100"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
    >
      <header className="sticky top-0 z-10 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={navigateToHome}
            className="flex items-center gap-2.5 text-left"
          >
            <img
              src={`${import.meta.env.BASE_URL}icon.svg`}
              alt=""
              className="h-8 w-8 rounded-lg"
            />
            <div>
              <div className="text-base font-bold leading-tight text-slate-100">
                Deutsch Trainer
              </div>
              <div className="text-xs text-slate-400">Hors-ligne · A1+</div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => {
              if (view.level === 'stats') {
                navigateBack();
              } else {
                pushView({ level: 'stats' });
              }
            }}
            aria-label="Ouvrir les statistiques"
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
              view.level === 'stats'
                ? 'border-sky-500/70 bg-sky-950/60 text-sky-200'
                : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600 hover:text-slate-100'
            }`}
          >
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-3.5 w-3.5"
              aria-hidden="true"
            >
              <path d="M3 12h3v5H3v-5zm5.5-5h3v10h-3V7zM14 3h3v14h-3V3z" />
            </svg>
            <span>Stats</span>
          </button>
        </div>
      </header>

      <main
        className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8"
        style={{
          transform: dragOffsetX !== 0 ? `translateX(${dragOffsetX}px)` : undefined,
          transition: dragOffsetX === 0 ? 'transform 180ms ease-out' : 'none',
        }}
      >
        <div key={transitionKey} className={slideClass}>
        {view.level === 'books' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-amber-500/30 bg-amber-950/20 p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                    Révision globale des erreurs
                  </div>
                  {globalMistakes.length > 0 ? (
                    <p className="text-sm text-slate-200">
                      <span className="font-bold text-amber-300">{globalMistakes.length}</span>{' '}
                      erreur{globalMistakes.length > 1 ? 's' : ''} regroupée
                      {globalMistakes.length > 1 ? 's' : ''} sur tous tes livres et chapitres.
                    </p>
                  ) : (
                    <p className="text-sm text-emerald-300">
                      Aucune erreur en attente — tout est maîtrisé !
                    </p>
                  )}
                </div>

                {globalMistakes.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        pushView({
                          level: 'global_mistakes',
                          mistakes: globalMistakes,
                        })
                      }
                      className="rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-amber-500"
                    >
                      Tout réviser d&apos;un coup ({globalMistakes.length})
                    </button>
                    <button
                      type="button"
                      onClick={handleExportAllMistakes}
                      className="rounded-xl border border-sky-500/60 bg-sky-950/40 px-4 py-2.5 text-sm font-semibold text-sky-200 transition hover:bg-sky-900/60"
                    >
                      Exporter tout (.tsv)
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div>
              <h1 className="text-2xl font-bold text-slate-100 sm:text-3xl">
                Mes manuels
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                Sélectionne un livre ou glisse vers la gauche pour reprendre ta dernière session.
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
                    onClick={() => pushView({ level: 'chapters', bookId: book.bookId })}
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
                onClick={navigateBack}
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
                      onClick={() => pushView({ level: 'exercises', chapter: ch })}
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
                  onClick={navigateBack}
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
              onRecordResult={(itemId, status, elapsedSeconds) =>
                handleRecordResult(view.chapter, view.exercise, itemId, status, elapsedSeconds)
              }
              onBack={navigateBack}
              hasNextExercise={Boolean(nextExercise)}
              onNextExercise={
                nextExercise
                  ? () => startExercise(view.chapter, nextExercise, false, true)
                  : undefined
              }
            />
          );
        })()}

        {view.level === 'global_mistakes' && (
          <GlobalMistakesRunner
            mistakes={view.mistakes}
            onRecordResult={handleRecordGlobalResult}
            onBack={navigateBack}
          />
        )}

        {view.level === 'stats' && (
          <StatsView
            stats={stats}
            progress={progress}
            chapters={CHAPTERS}
            onBack={navigateBack}
          />
        )}
        </div>
      </main>

      {exitToastVisible && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 z-50 w-[90%] max-w-sm -translate-x-1/2 rounded-xl border border-slate-700 bg-slate-900/95 px-4 py-3 text-center text-sm font-medium text-slate-100 shadow-2xl backdrop-blur"
        >
          Appuie encore une fois sur Retour pour quitter l&apos;application
        </div>
      )}
    </div>
  );
}

export default App;
