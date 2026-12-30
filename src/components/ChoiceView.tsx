import { useEffect } from 'react';
import type { ChoiceItem } from '../types/exercise.ts';
import type { SingleCheckResult } from '../engine/checker.ts';

interface ChoiceViewProps {
  item: ChoiceItem;
  selected: string | null;
  onSelect: (choice: string) => void;
  result: SingleCheckResult | null;
}

export function ChoiceView({ item, selected, onSelect, result }: ChoiceViewProps) {
  useEffect(() => {
    if (result) return;
    function handleKeyDown(e: KeyboardEvent) {
      const idx = Number.parseInt(e.key, 10) - 1;
      if (idx >= 0 && idx < item.choices.length) {
        e.preventDefault();
        onSelect(item.choices[idx]);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [item.choices, onSelect, result]);

  function getButtonClass(choice: string): string {
    if (!result) {
      return selected === choice
        ? 'border-sky-500 bg-sky-950/60 text-sky-100'
        : 'border-slate-700 bg-slate-900 text-slate-100 hover:border-sky-500/70 hover:bg-slate-800';
    }
    if (item.acceptedAnswers.includes(choice)) {
      return 'border-emerald-500 bg-emerald-950/50 text-emerald-100';
    }
    if (selected === choice && result.status !== 'correct') {
      return 'border-rose-500 bg-rose-950/50 text-rose-100';
    }
    return 'border-slate-800 bg-slate-900/40 text-slate-500';
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-lg leading-relaxed text-slate-100 sm:p-5 sm:text-xl">
        {item.prompt}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {item.choices.map((choice, idx) => (
          <button
            key={choice}
            type="button"
            disabled={result !== null}
            onClick={() => onSelect(choice)}
            className={`flex min-h-14 items-center gap-3 rounded-xl border-2 px-4 py-3 text-left text-base font-medium transition active:scale-[0.99] disabled:cursor-default ${getButtonClass(choice)}`}
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-600/70 text-xs font-bold text-slate-400">
              {idx + 1}
            </span>
            <span>{choice}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
