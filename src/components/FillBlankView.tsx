import { useCallback, useEffect, useRef, useState } from 'react';
import type { FillBlankItem } from '../types/exercise.ts';
import type { FillBlankCheckResult } from '../engine/checker.ts';
import { GermanKeyBar } from './GermanKeyBar.tsx';

interface FillBlankViewProps {
  item: FillBlankItem;
  values: string[];
  onChange: (next: string[]) => void;
  onSubmit: () => void;
  result: FillBlankCheckResult | null;
}

export function FillBlankView({
  item,
  values,
  onChange,
  onSubmit,
  result,
}: FillBlankViewProps) {
  const parts = item.prompt.split('___');
  const blankCount = parts.length - 1;
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setActiveIndex(0);
    if (!result) {
      inputRefs.current[0]?.focus();
    }
  }, [item.id, result]);

  const handleInsertChar = useCallback(
    (char: string) => {
      if (result) return;
      const idx = activeIndex;
      const el = inputRefs.current[idx];
      const current = values[idx] ?? '';
      const start = el?.selectionStart ?? current.length;
      const end = el?.selectionEnd ?? current.length;
      const updated = current.slice(0, start) + char + current.slice(end);
      const nextValues = [...values];
      nextValues[idx] = updated;
      onChange(nextValues);
      requestAnimationFrame(() => {
        if (el) {
          el.focus();
          const pos = start + char.length;
          el.setSelectionRange(pos, pos);
        }
      });
    },
    [activeIndex, onChange, result, values]
  );

  function getBorderClass(idx: number): string {
    if (!result) return 'border-slate-600 focus:border-sky-400';
    const b = result.blanks[idx];
    if (!b) return 'border-slate-600';
    if (b.status === 'correct') return 'border-emerald-500 bg-emerald-950/40 text-emerald-200';
    if (b.status === 'almost') return 'border-amber-500 bg-amber-950/40 text-amber-200';
    return 'border-rose-500 bg-rose-950/40 text-rose-200';
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!result) onSubmit();
      }}
      className="space-y-4"
    >
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-lg leading-relaxed text-slate-100 sm:p-5 sm:text-xl whitespace-pre-line">
        {parts.map((part, idx) => (
          <span key={idx}>
            <span>{part}</span>
            {idx < parts.length - 1 && (
              <input
                ref={(el) => {
                  inputRefs.current[idx] = el;
                }}
                type="text"
                inputMode="text"
                enterKeyHint={idx < blankCount - 1 ? 'next' : 'done'}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                disabled={result !== null}
                value={values[idx] ?? ''}
                onFocus={() => setActiveIndex(idx)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !result && idx < blankCount - 1) {
                    e.preventDefault();
                    inputRefs.current[idx + 1]?.focus();
                  }
                }}
                onChange={(e) => {
                  const nextValues = [...values];
                  nextValues[idx] = e.target.value;
                  onChange(nextValues);
                }}
                placeholder="..."
                aria-label={`Trou ${idx + 1}`}
                className={`mx-1.5 my-1 inline-block w-36 rounded-lg border-2 bg-slate-950 px-2.5 py-1 text-center text-base font-medium text-slate-100 outline-none transition sm:w-44 sm:text-lg ${getBorderClass(idx)}`}
              />
            )}
          </span>
        ))}
      </div>

      <GermanKeyBar onInsert={handleInsertChar} disabled={result !== null} />

      {!result && (
        <button
          type="submit"
          className="mt-2 w-full rounded-xl bg-sky-600 px-5 py-3 text-base font-semibold text-white transition hover:bg-sky-500 active:scale-[0.99] sm:w-auto"
        >
          Valider (Entrée)
        </button>
      )}
    </form>
  );
}
