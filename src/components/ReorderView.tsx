import type { ReorderItem } from '../types/exercise.ts';
import type { SingleCheckResult } from '../engine/checker.ts';

interface ReorderViewProps {
  item: ReorderItem;
  selectedIndices: number[];
  onChangeIndices: (next: number[]) => void;
  onSubmit: () => void;
  result: SingleCheckResult | null;
}

export function ReorderView({
  item,
  selectedIndices,
  onChangeIndices,
  onSubmit,
  result,
}: ReorderViewProps) {
  const poolIndices = item.tokens
    .map((_, idx) => idx)
    .filter((idx) => !selectedIndices.includes(idx));

  function addToken(idx: number) {
    if (result) return;
    onChangeIndices([...selectedIndices, idx]);
  }

  function removeToken(pos: number) {
    if (result) return;
    onChangeIndices(selectedIndices.filter((_, i) => i !== pos));
  }

  function reset() {
    if (result) return;
    onChangeIndices([]);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!result) onSubmit();
      }}
      className="space-y-4"
    >
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-base text-slate-200 sm:p-5 sm:text-lg">
        {item.prompt}
      </div>

      <div className="min-h-18 rounded-xl border-2 border-dashed border-slate-700 bg-slate-950/60 p-3">
        {selectedIndices.length === 0 ? (
          <p className="py-2 text-center text-sm text-slate-500">
            Clique sur les mots ci-dessous pour construire la phrase
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {selectedIndices.map((tokenIdx, pos) => (
              <button
                key={`${tokenIdx}-${pos}`}
                type="button"
                disabled={result !== null}
                onClick={() => removeToken(pos)}
                className="rounded-lg border border-sky-500/70 bg-sky-950/60 px-3 py-2 text-base font-medium text-sky-100 transition hover:bg-sky-900/70 active:scale-95 disabled:cursor-default"
              >
                {item.tokens[tokenIdx]}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {poolIndices.map((tokenIdx) => (
          <button
            key={tokenIdx}
            type="button"
            disabled={result !== null}
            onClick={() => addToken(tokenIdx)}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-base font-medium text-slate-100 transition hover:border-sky-500 hover:bg-slate-700 active:scale-95 disabled:cursor-default disabled:opacity-50"
          >
            {item.tokens[tokenIdx]}
          </button>
        ))}
      </div>

      {!result && (
        <div className="flex flex-wrap gap-3 pt-1">
          <button
            type="submit"
            disabled={selectedIndices.length === 0}
            className="rounded-xl bg-sky-600 px-5 py-3 text-base font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Valider (Entrée)
          </button>
          <button
            type="button"
            onClick={reset}
            disabled={selectedIndices.length === 0}
            className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm font-medium text-slate-300 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Réinitialiser
          </button>
        </div>
      )}
    </form>
  );
}
