import { describe, expect, it } from 'vitest';
import {
  checkFillBlank,
  checkReorder,
  checkSingleAnswer,
} from '../engine/checker.ts';
import {
  buildAnkiEntriesFromMistakes,
  generateAnkiTsv,
} from '../engine/ankiExport.ts';
import type { Chapter, TransformExercise } from '../types/exercise.ts';

describe('checkSingleAnswer', () => {
  it('accepte une variante exacte (ex. gern / gerne)', () => {
    expect(checkSingleAnswer('gern', ['gern', 'gerne']).status).toBe('correct');
    expect(checkSingleAnswer('gerne', ['gern', 'gerne']).status).toBe('correct');
  });

  it('ignore les espaces multiples et la ponctuation finale optionnelle', () => {
    const res = checkSingleAnswer('  Ich   habe   das Buch  gelesen. ', [
      'Ich habe das Buch gelesen',
    ]);
    expect(res.status).toBe('correct');
  });

  it('ignore la ponctuation finale ! et ?', () => {
    expect(
      checkSingleAnswer('Kommst du mit?', ['Kommst du mit']).status
    ).toBe('correct');
    expect(checkSingleAnswer('Mach das Licht aus!', ['Mach das Licht aus']).status).toBe(
      'correct'
    );
  });

  it('signale un avertissement orange pour une faute de majuscule', () => {
    const res = checkSingleAnswer('ich habe das buch gelesen', [
      'Ich habe das Buch gelesen',
    ]);
    expect(res.status).toBe('almost');
    expect(res.reason).toBe('case');
    expect(res.warning).toContain('majuscule');
    expect(res.expected).toBe('Ich habe das Buch gelesen');
  });

  it("signale un avertissement orange pour une faute d'Umlaut ou ß", () => {
    const resUmlaut = checkSingleAnswer('Er schlaft', ['Er schläft']);
    expect(resUmlaut.status).toBe('almost');
    expect(resUmlaut.reason).toBe('umlaut');
    expect(resUmlaut.warning).toContain('Umlaut');

    const resEszett = checkSingleAnswer('grosse Straße', ['große Straße']);
    expect(resEszett.status).toBe('almost');
    expect(resEszett.reason).toBe('umlaut');
  });

  it("signale un avertissement orange pour majuscule + Umlaut combinés", () => {
    const res = checkSingleAnswer('fruhstucken', ['Frühstücken']);
    expect(res.status).toBe('almost');
    expect(res.reason).toBe('case_and_umlaut');
    expect(res.warning).toContain('majuscule');
    expect(res.warning).toContain('Umlaut');
  });

  it('renvoie incorrect pour une réponse vide ou fausse', () => {
    expect(checkSingleAnswer('   ', ['hat']).status).toBe('incorrect');
    const wrong = checkSingleAnswer('bin', ['hat']);
    expect(wrong.status).toBe('incorrect');
    expect(wrong.expected).toBe('hat');
  });
});

describe('checkFillBlank', () => {
  it('valide plusieurs trous avec variantes', () => {
    const res = checkFillBlank(['hat', 'gerne'], [['hat'], ['gern', 'gerne']]);
    expect(res.status).toBe('correct');
    expect(res.blanks.every((b) => b.status === 'correct')).toBe(true);
  });

  it('agrège le statut almost si un seul trou a une faute de majuscule/Umlaut', () => {
    const res = checkFillBlank(['muss', 'konnen'], [['muss'], ['können']]);
    expect(res.status).toBe('almost');
    expect(res.blanks[0].status).toBe('correct');
    expect(res.blanks[1].status).toBe('almost');
    expect(res.warning).toContain('Umlaut');
  });

  it('agrège le statut incorrect si un trou est faux', () => {
    const res = checkFillBlank(['bin', 'gefahren'], [['hat'], ['gefahren']]);
    expect(res.status).toBe('incorrect');
    expect(res.blanks[0].status).toBe('incorrect');
    expect(res.blanks[1].status).toBe('correct');
  });
});

describe('checkReorder', () => {
  it('valide une phrase construite à partir de tokens', () => {
    const res = checkReorder(['Er', 'schaltet', 'das Licht', 'aus'], [
      'Er schaltet das Licht aus',
    ]);
    expect(res.status).toBe('correct');
  });

  it('détecte une erreur de syntaxe allemande (Satzklammer)', () => {
    const res = checkReorder(['Er', 'aus', 'schaltet', 'das Licht'], [
      'Er schaltet das Licht aus',
    ]);
    expect(res.status).toBe('incorrect');
  });
});

describe('ankiExport', () => {
  it('formate correctement les erreurs en TSV (Recto\\tVerso\\tTag)', () => {
    const exercise: TransformExercise = {
      id: 'C10',
      title: 'Trennbare Verben',
      instruction: 'Forme les phrases.',
      type: 'transform',
      items: [
        {
          id: '1c',
          prompt: 'Ich / Termin / absagen (Perfekt)',
          acceptedAnswers: ['Ich habe den Termin abgesagt'],
          explanation: 'Termin est masculin à l’accusatif (den Termin).',
        },
      ],
    };
    const chapter: Chapter = {
      bookId: 'begegnungen_a1',
      bookTitle: 'Begegnungen A1+',
      chapterId: 'kap05',
      title: 'Kapitel 5 — Teil C',
      verifiedByHuman: false,
      exercises: [exercise],
    };
    const entries = buildAnkiEntriesFromMistakes(chapter, [
      { exercise, item: exercise.items[0] },
    ]);
    const tsv = generateAnkiTsv(entries);
    const parts = tsv.split('\t');
    expect(parts).toHaveLength(3);
    expect(parts[0]).toBe('[C10] Ich / Termin / absagen (Perfekt)');
    expect(parts[1]).toContain('Ich habe den Termin abgesagt');
    expect(parts[2]).toBe('begegnungen_a1_kap05_C10');
  });
});
