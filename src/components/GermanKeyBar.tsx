import { useEffect } from 'react';

const GERMAN_CHARS = [
  { char: 'ä', shortcut: 'Alt+A', key: 'a' },
  { char: 'ö', shortcut: 'Alt+O', key: 'o' },
  { char: 'ü', shortcut: 'Alt+U', key: 'u' },
  { char: 'ß', shortcut: 'Alt+S', key: 's' },
] as const;

interface GermanKeyBarProps {
  onInsert: (char: string) => void;
  disabled?: boolean;
}

export function GermanKeyBar({ onInsert, disabled = false }: GermanKeyBarProps) {
  useEffect(() => {
    if (disabled) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const match = GERMAN_CHARS.find((c) => c.key === e.key.toLowerCase());
      if (match) {
        e.preventDefault();
        onInsert(e.shiftKey && match.char !== 'ß' ? match.char.toUpperCase() : match.char);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onInsert, disabled]);

  return (
    <div className="flex items-center gap-2 pt-3" aria-label="Caractères allemands rapides">
      <span className="hidden text-xs text-slate-500 sm:inline">AZERTY :</span>
      {GERMAN_CHARS.map(({ char, shortcut }) => (
        <button
          key={char}
          type="button"
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onInsert(char)}
          title={`Insérer « ${char} » (${shortcut})`}
          className="flex h-11 min-w-12 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 px-3 text-lg font-semibold text-slate-100 transition hover:border-sky-500 hover:bg-slate-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {char}
        </button>
      ))}
      <span className="ml-auto hidden text-xs text-slate-500 md:inline">
        Raccourcis : Alt + A / O / U / S
      </span>
    </div>
  );
}
