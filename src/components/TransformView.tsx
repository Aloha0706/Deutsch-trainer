import { useCallback, useEffect, useRef } from 'react';
import type { TransformItem } from '../types/exercise.ts';
import type { SingleCheckResult } from '../engine/checker.ts';
import { GermanKeyBar } from './GermanKeyBar.tsx';

interface TransformViewProps {
  item: TransformItem;
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  result: SingleCheckResult | null;
}

export function TransformView({
  item,
  value,
  onChange,
  onSubmit,
  result,
}: TransformViewProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!result) {
      inputRef.current?.focus();
    }
  }, [item.id, result]);

  const handleInsertChar = useCallback(
    (char: string) => {
      if (result) return;
      const el = inputRef.current;
      const start = el?.selectionStart ?? value.length;
      const end = el?.selectionEnd ?? value.length;
      const updated = value.slice(0, start) + char + value.slice(end);
      onChange(updated);
      requestAnimationFrame(() => {
        if (el) {
          el.focus();
          const pos = start + char.length;
          el.setSelectionRange(pos, pos);
        }
      });
    },
    [onChange, result, value]
  );

  let borderClass = 'border-slate-600 focus:border-sky-400';
  if (result?.status === 'correct') {
    borderClass = 'border-emerald-500 bg-emerald-950/40 text-emerald-100';
  } else if (result?.status === 'almost') {
    borderClass = 'border-amber-500 bg-amber-950/40 text-amber-100';
  } else if (result?.status === 'incorrect') {
    borderClass = 'border-rose-500 bg-rose-950/40 text-rose-100';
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
        {item.prompt}
      </div>

      <input
        ref={inputRef}
        type="text"
        inputMode="text"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        disabled={result !== null}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Écris la phrase en allemand..."
        className={`w-full rounded-xl border-2 bg-slate-950 px-4 py-3.5 text-base font-medium text-slate-100 outline-none transition sm:text-lg ${borderClass}`}
      />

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
