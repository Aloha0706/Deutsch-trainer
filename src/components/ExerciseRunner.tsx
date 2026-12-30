import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  Chapter,
  ChoiceItem,
  Exercise,
  ExerciseItem,
  FillBlankItem,
  ReorderItem,
  TransformItem,
} from '../types/exercise.ts';
import {
  checkFillBlank,
  checkReorder,
  checkSingleAnswer,
  type CheckStatus,
  type FillBlankCheckResult,
  type SingleCheckResult,
} from '../engine/checker.ts';
import {
  buildAnkiEntriesFromMistakes,
  downloadAnkiTsv,
  generateAnkiTsv,
} from '../engine/ankiExport.ts';
import { FillBlankView } from './FillBlankView.tsx';
import { ChoiceView } from './ChoiceView.tsx';
import { ReorderView } from './ReorderView.tsx';
import { TransformView } from './TransformView.tsx';

type AnyResult = SingleCheckResult | FillBlankCheckResult;

interface ExerciseRunnerProps {
  chapter: Chapter;
  exercise: Exercise;
  itemsToRun: ExerciseItem[];
  onRecordResult: (itemId: string, status: CheckStatus, elapsedSeconds: number) => void;
  onBack: () => void;
  onNextExercise?: () => void;
  hasNextExercise?: boolean;
  isMistakeReview?: boolean;
}

export function ExerciseRunner({
  chapter,
  exercise,
  itemsToRun,
  onRecordResult,
  onBack,
  onNextExercise,
  hasNextExercise = false,
  isMistakeReview = false,
}: ExerciseRunnerProps) {
  const [queue, setQueue] = useState<ExerciseItem[]>(itemsToRun);
  const [index, setIndex] = useState(0);
  const [fillValues, setFillValues] = useState<string[]>([]);
  const [textValue, setTextValue] = useState('');
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [reorderIndices, setReorderIndices] = useState<number[]>([]);
  const [result, setResult] = useState<AnyResult | null>(null);
  const [showTip, setShowTip] = useState(false);
  const [sessionResults, setSessionResults] = useState<
    Array<{ item: ExerciseItem; status: CheckStatus }>
  >([]);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    setQueue(itemsToRun);
    setIndex(0);
    setFillValues([]);
    setTextValue('');
    setSelectedChoice(null);
    setReorderIndices([]);
    setResult(null);
    setSessionResults([]);
    setFinished(false);
  }, [exercise.id, itemsToRun]);

  const currentItem = queue[index];
  const itemStartedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    itemStartedAtRef.current = Date.now();
  }, [currentItem?.id, index, queue]);

  const getElapsedSeconds = useCallback(() => {
    return Math.max(1, Math.round((Date.now() - itemStartedAtRef.current) / 1000));
  }, []);

  const resetInputs = useCallback(() => {
    setFillValues([]);
    setTextValue('');
    setSelectedChoice(null);
    setReorderIndices([]);
    setResult(null);
  }, []);

  const handleValidateFillBlank = useCallback(() => {
    if (!currentItem || exercise.type !== 'fill_blank' || result) return;
    const fb = currentItem as FillBlankItem;
    const res = checkFillBlank(fillValues, fb.acceptedAnswers);
    setResult(res);
    setSessionResults((prev) => [...prev, { item: currentItem, status: res.status }]);
    onRecordResult(currentItem.id, res.status, getElapsedSeconds());
  }, [currentItem, exercise.type, fillValues, getElapsedSeconds, onRecordResult, result]);

  const handleValidateTransform = useCallback(() => {
    if (!currentItem || exercise.type !== 'transform' || result) return;
    const tr = currentItem as TransformItem;
    const res = checkSingleAnswer(textValue, tr.acceptedAnswers);
    setResult(res);
    setSessionResults((prev) => [...prev, { item: currentItem, status: res.status }]);
    onRecordResult(currentItem.id, res.status, getElapsedSeconds());
  }, [currentItem, exercise.type, getElapsedSeconds, onRecordResult, result, textValue]);

  const handleSelectChoice = useCallback(
    (choice: string) => {
      if (!currentItem || exercise.type !== 'choice' || result) return;
      const ch = currentItem as ChoiceItem;
      setSelectedChoice(choice);
      const res = checkSingleAnswer(choice, ch.acceptedAnswers);
      setResult(res);
      setSessionResults((prev) => [...prev, { item: currentItem, status: res.status }]);
      onRecordResult(currentItem.id, res.status, getElapsedSeconds());
    },
    [currentItem, exercise.type, getElapsedSeconds, onRecordResult, result]
  );

  const handleValidateReorder = useCallback(() => {
    if (!currentItem || exercise.type !== 'reorder' || result) return;
    const ro = currentItem as ReorderItem;
    const selectedTokens = reorderIndices.map((i) => ro.tokens[i]);
    const res = checkReorder(selectedTokens, ro.acceptedAnswers);
    setResult(res);
    setSessionResults((prev) => [...prev, { item: currentItem, status: res.status }]);
    onRecordResult(currentItem.id, res.status, getElapsedSeconds());
  }, [currentItem, exercise.type, getElapsedSeconds, onRecordResult, reorderIndices, result]);

  const handleNext = useCallback(() => {
    if (index + 1 >= queue.length) {
      setFinished(true);
      setResult(null);
    } else {
      setIndex((prev) => prev + 1);
      resetInputs();
    }
  }, [index, queue.length, resetInputs]);

  useEffect(() => {
    if (!result || finished) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleNext();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finished, handleNext, result]);

  const mistakeItems = useMemo(
    () => sessionResults.filter((r) => r.status !== 'correct').map((r) => r.item),
    [sessionResults]
  );

  const correctCount = sessionResults.filter((r) => r.status === 'correct').length;
  const almostCount = sessionResults.filter((r) => r.status === 'almost').length;
  const scorePercent =
    sessionResults.length > 0
      ? Math.round((correctCount / sessionResults.length) * 100)
      : 0;

  function handleRetryMistakes() {
    if (mistakeItems.length === 0) return;
    setQueue(mistakeItems);
    setIndex(0);
    resetInputs();
    setSessionResults([]);
    setFinished(false);
  }

  function handleExportMistakes() {
    const entries = buildAnkiEntriesFromMistakes(
      chapter,
      mistakeItems.map((item) => ({ exercise, item }))
    );
    const tsv = generateAnkiTsv(entries);
    downloadAnkiTsv(`${chapter.bookId}_${chapter.chapterId}_${exercise.id}_erreurs.tsv`, tsv);
  }

  const progressRatio = queue.length > 0 ? ((index + (result ? 1 : 0)) / queue.length) * 100 : 0;

  if (finished) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-800"
        >
          <span aria-hidden="true">←</span> Retour
        </button>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 sm:p-8">
          <div className="mb-2 text-sm font-medium uppercase tracking-wider text-sky-400">
            {exercise.id} — Série terminée
          </div>
          <h2 className="text-2xl font-bold text-slate-100">{exercise.title}</h2>

          <div className="mt-6 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="text-3xl font-bold text-emerald-400">{scorePercent}%</div>
              <div className="mt-1 text-xs text-slate-400">Maîtrise</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="text-3xl font-bold text-slate-100">
                {correctCount}/{sessionResults.length}
              </div>
              <div className="mt-1 text-xs text-slate-400">Justes</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="text-3xl font-bold text-amber-400">{almostCount}</div>
              <div className="mt-1 text-xs text-slate-400">Presque</div>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            {mistakeItems.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleRetryMistakes}
                  className="rounded-xl bg-amber-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-amber-500"
                >
                  Refaire uniquement mes erreurs ({mistakeItems.length})
                </button>
                <button
                  type="button"
                  onClick={handleExportMistakes}
                  className="rounded-xl border border-sky-500/60 bg-sky-950/40 px-5 py-3 text-sm font-semibold text-sky-200 transition hover:bg-sky-900/60"
                >
                  Exporter mes erreurs (.tsv)
                </button>
              </>
            )}
            {hasNextExercise && onNextExercise && (
              <button
                type="button"
                onClick={onNextExercise}
                className="rounded-xl bg-sky-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-sky-500"
              >
                Exercice suivant →
              </button>
            )}
            <button
              type="button"
              onClick={onBack}
              className="rounded-xl border border-slate-700 bg-slate-800 px-5 py-3 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
            >
              Retour au chapitre
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!currentItem) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-800"
        >
          <span aria-hidden="true">←</span> Retour
        </button>
        <p className="text-slate-400">Aucun item à afficher.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-800"
        >
          <span aria-hidden="true">←</span> Retour
        </button>
        <div className="flex items-center gap-2 text-sm text-slate-400">
          {isMistakeReview && (
            <span className="rounded-full border border-amber-500/40 bg-amber-950/50 px-2.5 py-0.5 text-xs font-medium text-amber-300">
              Révision erreurs
            </span>
          )}
          <span className="font-mono text-slate-200">
            {index + 1} / {queue.length}
          </span>
        </div>
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full rounded-full bg-sky-500 transition-all duration-300"
          style={{ width: `${progressRatio}%` }}
        />
      </div>

      <header className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-sky-500/20 px-2 py-0.5 text-xs font-bold text-sky-300">
            {exercise.id}
          </span>
          <h2 className="text-xl font-bold text-slate-100 sm:text-2xl">
            {exercise.title}
          </h2>
        </div>
        <p className="text-sm text-slate-400">{exercise.instruction}</p>
        {exercise.grammarTip && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowTip((v) => !v)}
              className="text-xs font-medium text-sky-400 hover:text-sky-300"
            >
              {showTip ? '▾ Masquer le rappel grammatical' : '▸ Afficher le rappel grammatical'}
            </button>
            {showTip && (
              <div className="mt-2 rounded-lg border border-sky-900/60 bg-sky-950/30 p-3 text-sm text-sky-100">
                {exercise.grammarTip}
              </div>
            )}
          </div>
        )}
      </header>

      {exercise.wordBank && exercise.wordBank.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Banque de mots
          </div>
          <div className="flex flex-wrap gap-2">
            {exercise.wordBank.map((word) => (
              <span
                key={word}
                className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-sm font-medium text-slate-200"
              >
                {word}
              </span>
            ))}
          </div>
        </div>
      )}

      {currentItem.hint && !result && (
        <div className="text-sm text-amber-300/90">Indice : {currentItem.hint}</div>
      )}

      {exercise.type === 'fill_blank' && (
        <FillBlankView
          item={currentItem as FillBlankItem}
          values={fillValues}
          onChange={setFillValues}
          onSubmit={handleValidateFillBlank}
          result={result as FillBlankCheckResult | null}
        />
      )}

      {exercise.type === 'choice' && (
        <ChoiceView
          item={currentItem as ChoiceItem}
          selected={selectedChoice}
          onSelect={handleSelectChoice}
          result={result as SingleCheckResult | null}
        />
      )}

      {exercise.type === 'reorder' && (
        <ReorderView
          item={currentItem as ReorderItem}
          selectedIndices={reorderIndices}
          onChangeIndices={setReorderIndices}
          onSubmit={handleValidateReorder}
          result={result as SingleCheckResult | null}
        />
      )}

      {exercise.type === 'transform' && (
        <TransformView
          item={currentItem as TransformItem}
          value={textValue}
          onChange={setTextValue}
          onSubmit={handleValidateTransform}
          result={result as SingleCheckResult | null}
        />
      )}

      {result && (
        <div
          className={`rounded-xl border-2 p-4 sm:p-5 ${
            result.status === 'correct'
              ? 'border-emerald-500/70 bg-emerald-950/40'
              : result.status === 'almost'
                ? 'border-amber-500/70 bg-amber-950/40'
                : 'border-rose-500/70 bg-rose-950/40'
          }`}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1.5">
              <div
                className={`text-base font-bold ${
                  result.status === 'correct'
                    ? 'text-emerald-300'
                    : result.status === 'almost'
                      ? 'text-amber-300'
                      : 'text-rose-300'
                }`}
              >
                {result.status === 'correct' && 'Exact !'}
                {result.status === 'almost' && (result.warning ?? 'Presque !')}
                {result.status === 'incorrect' && 'Incorrect'}
              </div>

              {result.status !== 'correct' && (
                <div className="text-sm text-slate-200">
                  Réponse attendue :{' '}
                  <span className="font-semibold text-white">{result.expected}</span>
                </div>
              )}

              <p className="text-sm text-slate-300">{currentItem.explanation}</p>
            </div>

            <button
              type="button"
              onClick={handleNext}
              className="shrink-0 rounded-xl bg-slate-100 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-white active:scale-95"
            >
              {index + 1 >= queue.length ? 'Voir le bilan (Entrée)' : 'Suivant (Entrée)'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
