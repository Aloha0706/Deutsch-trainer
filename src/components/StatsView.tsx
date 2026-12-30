import { useMemo } from 'react';
import type { Chapter } from '../types/exercise.ts';
import { computeMasteryPercent, makeItemKey, type ProgressMap } from '../engine/storage.ts';
import { computeStatsSummary, formatDuration, type StatsMap } from '../engine/stats.ts';

interface StatsViewProps {
  stats: StatsMap;
  progress: ProgressMap;
  chapters: Chapter[];
  onBack: () => void;
}

const HEATMAP_COLORS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-slate-800/80 border-slate-700/40',
  1: 'bg-emerald-900 border-emerald-800',
  2: 'bg-emerald-700 border-emerald-600',
  3: 'bg-emerald-500 border-emerald-400',
  4: 'bg-emerald-400 border-emerald-300',
};

export function StatsView({ stats, progress, chapters, onBack }: StatsViewProps) {
  const summary = useMemo(() => computeStatsSummary(stats), [stats]);

  const maxWeekItems = useMemo(
    () => Math.max(1, ...summary.last7Days.map((d) => d.items)),
    [summary.last7Days]
  );

  const books = useMemo(() => {
    const map = new Map<string, { bookId: string; bookTitle: string; keys: string[] }>();
    for (const ch of chapters) {
      const chKeys = ch.exercises.flatMap((ex) =>
        ex.items.map((item) => makeItemKey(ch.bookId, ch.chapterId, ex.id, item.id))
      );
      const existing = map.get(ch.bookId);
      if (existing) {
        existing.keys.push(...chKeys);
      } else {
        map.set(ch.bookId, {
          bookId: ch.bookId,
          bookTitle: ch.bookTitle,
          keys: chKeys,
        });
      }
    }
    return Array.from(map.values()).map((b) => {
      const mastered = b.keys.filter((k) => progress[k]?.status === 'correct').length;
      return {
        ...b,
        total: b.keys.length,
        mastered,
        percent: computeMasteryPercent(progress, b.keys),
      };
    });
  }, [chapters, progress]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-800"
        >
          <span aria-hidden="true">←</span> Retour
        </button>
        <span className="text-xs text-slate-500">Données locales uniquement</span>
      </div>

      <div>
        <h1 className="text-2xl font-bold text-slate-100">Statistiques</h1>
        <p className="mt-1 text-sm text-slate-400">
          Suivi discret de ton rythme quotidien et de ta progression.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs font-medium text-slate-400">Série en cours</div>
          <div className="mt-1 text-2xl font-bold text-amber-400">
            {summary.streak.current} j
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            Record : {summary.streak.best} j
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs font-medium text-slate-400">Aujourd&apos;hui</div>
          <div className="mt-1 text-2xl font-bold text-sky-400">
            {summary.today.items}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            items · {formatDuration(summary.today.durationSeconds)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs font-medium text-slate-400">Taux de réussite</div>
          <div className="mt-1 text-2xl font-bold text-emerald-400">
            {summary.totals.overallAccuracyPercent}%
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            sur {summary.totals.totalItems} rép.
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs font-medium text-slate-400">Temps cumulé</div>
          <div className="mt-1 text-2xl font-bold text-slate-100">
            {formatDuration(summary.totals.totalDurationSeconds)}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            {summary.totals.activeDays} jour{summary.totals.activeDays > 1 ? 's' : ''} actif
            {summary.totals.activeDays > 1 ? 's' : ''}
          </div>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-100">
            Activité (28 derniers jours)
          </h2>
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <span>Moins</span>
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <span
                key={lvl}
                className={`h-3 w-3 rounded-sm border ${HEATMAP_COLORS[lvl]}`}
              />
            ))}
            <span>Plus</span>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-2">
          {summary.last28Days.map((day) => (
            <div
              key={day.date}
              title={`${day.date} : ${day.items} item${day.items > 1 ? 's' : ''}`}
              className={`aspect-square rounded-md border transition ${HEATMAP_COLORS[day.level]}`}
            />
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <h2 className="mb-4 text-base font-bold text-slate-100">
          7 derniers jours
        </h2>
        <div className="grid h-36 grid-cols-7 items-end gap-2">
          {summary.last7Days.map((day) => {
            const heightPct = day.items > 0 ? Math.max(8, Math.round((day.items / maxWeekItems) * 100)) : 2;
            return (
              <div key={day.date} className="flex h-full flex-col items-center justify-end gap-1.5">
                <span className="text-[11px] font-medium text-slate-400">
                  {day.items > 0 ? day.items : ''}
                </span>
                <div className="flex w-full flex-1 items-end justify-center">
                  <div
                    className={`w-full max-w-10 rounded-t-md transition-all ${
                      day.items > 0 ? 'bg-sky-500' : 'bg-slate-800'
                    }`}
                    style={{ height: `${heightPct}%` }}
                    title={`${day.date} : ${day.items} items (${formatDuration(day.durationSeconds)})`}
                  />
                </div>
                <span className="text-xs text-slate-500">{day.dayLabel}</span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <h2 className="mb-4 text-base font-bold text-slate-100">
          Maîtrise par manuel
        </h2>
        <div className="space-y-4">
          {books.map((book) => (
            <div key={book.bookId} className="space-y-1.5">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-slate-200">{book.bookTitle}</span>
                <span className="text-slate-400">
                  {book.mastered} / {book.total} ·{' '}
                  <span className="font-semibold text-emerald-400">{book.percent}%</span>
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${book.percent}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
