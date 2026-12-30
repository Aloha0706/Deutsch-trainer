import { describe, expect, it } from 'vitest';
import { buildGlobalAnkiTsv, collectGlobalMistakes } from '../engine/mistakes.ts';
import { makeItemKey, type ProgressMap } from '../engine/storage.ts';
import type { Chapter } from '../types/exercise.ts';

const MOCK_CHAPTERS: Chapter[] = [
  {
    bookId: 'book_a',
    bookTitle: 'Livre A',
    chapterId: 'kap1',
    title: 'Chapitre 1',
    verifiedByHuman: false,
    exercises: [
      {
        id: 'E1',
        title: 'Exercice 1',
        instruction: 'Complète.',
        type: 'fill_blank',
        items: [
          {
            id: '1',
            prompt: 'Ich ___ Peter.',
            acceptedAnswers: [['bin']],
            explanation: 'ich bin.',
          },
          {
            id: '2',
            prompt: 'Du ___ Maria.',
            acceptedAnswers: [['bist']],
            explanation: 'du bist.',
          },
        ],
      },
    ],
  },
  {
    bookId: 'book_b',
    bookTitle: 'Livre B',
    chapterId: 'kap2',
    title: 'Chapitre 2',
    verifiedByHuman: false,
    exercises: [
      {
        id: 'E2',
        title: 'Exercice 2',
        instruction: 'Choisis.',
        type: 'choice',
        items: [
          {
            id: '1',
            prompt: '___ Tisch',
            choices: ['der', 'die', 'das'],
            acceptedAnswers: ['der'],
            explanation: 'der Tisch est masculin.',
          },
        ],
      },
    ],
  },
];

describe('collectGlobalMistakes', () => {
  it('agrège uniquement les erreurs et presque sur tous les livres, triées par difficulté', () => {
    const k1 = makeItemKey('book_a', 'kap1', 'E1', '1');
    const k2 = makeItemKey('book_a', 'kap1', 'E1', '2');
    const k3 = makeItemKey('book_b', 'kap2', 'E2', '1');

    const progress: ProgressMap = {
      [k1]: { status: 'correct', attempts: 1, mistakes: 0, updatedAt: '2026-12-30T10:00:00Z' },
      [k2]: { status: 'almost', attempts: 2, mistakes: 1, updatedAt: '2026-12-30T10:05:00Z' },
      [k3]: { status: 'incorrect', attempts: 3, mistakes: 3, updatedAt: '2026-12-30T10:02:00Z' },
    };

    const mistakes = collectGlobalMistakes(MOCK_CHAPTERS, progress);
    expect(mistakes).toHaveLength(2);
    expect(mistakes[0].key).toBe(k3);
    expect(mistakes[1].key).toBe(k2);
  });

  it('exporte toutes les erreurs multi-chapitres en TSV Anki valide', () => {
    const k2 = makeItemKey('book_a', 'kap1', 'E1', '2');
    const k3 = makeItemKey('book_b', 'kap2', 'E2', '1');

    const progress: ProgressMap = {
      [k2]: { status: 'incorrect', attempts: 1, mistakes: 1, updatedAt: '2026-12-30T10:05:00Z' },
      [k3]: { status: 'incorrect', attempts: 1, mistakes: 1, updatedAt: '2026-12-30T10:06:00Z' },
    };

    const mistakes = collectGlobalMistakes(MOCK_CHAPTERS, progress);
    const tsv = buildGlobalAnkiTsv(mistakes);
    const lines = tsv.split('\n');
    expect(lines).toHaveLength(2);
    for (const line of lines) {
      expect(line.split('\t')).toHaveLength(3);
    }
    expect(tsv).toContain('book_a_kap1_E1');
    expect(tsv).toContain('book_b_kap2_E2');
  });
});
