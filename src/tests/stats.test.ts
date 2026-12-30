import { describe, expect, it } from 'vitest';
import {
  computeStatsSummary,
  computeStreak,
  formatDuration,
  getLocalDateKey,
  MAX_ITEM_DURATION_SECONDS,
  recordAnswerStat,
  type StatsMap,
} from '../engine/stats.ts';

describe('stats engine', () => {
  it('enregistre les réponses et plafonne la durée par item à 120 secondes', () => {
    const now = new Date(2026, 11, 30, 14, 0, 0);
    let stats: StatsMap = {};
    stats = recordAnswerStat(stats, 'correct', 15, now);
    stats = recordAnswerStat(stats, 'almost', 500, now);
    stats = recordAnswerStat(stats, 'incorrect', -5, now);

    const key = getLocalDateKey(now);
    expect(stats[key]).toEqual({
      date: key,
      itemsAnswered: 3,
      correctCount: 1,
      almostCount: 1,
      incorrectCount: 1,
      durationSeconds: 15 + MAX_ITEM_DURATION_SECONDS,
    });
  });

  it('calcule correctement la série en cours (avec grâce si actif hier) et le record', () => {
    const now = new Date(2026, 11, 30);
    const stats: StatsMap = {
      '2026-12-20': { date: '2026-12-20', itemsAnswered: 5, correctCount: 4, almostCount: 1, incorrectCount: 0, durationSeconds: 60 },
      '2026-12-21': { date: '2026-12-21', itemsAnswered: 5, correctCount: 5, almostCount: 0, incorrectCount: 0, durationSeconds: 60 },
      '2026-12-22': { date: '2026-12-22', itemsAnswered: 5, correctCount: 5, almostCount: 0, incorrectCount: 0, durationSeconds: 60 },
      '2026-12-23': { date: '2026-12-23', itemsAnswered: 5, correctCount: 5, almostCount: 0, incorrectCount: 0, durationSeconds: 60 },
      '2026-12-28': { date: '2026-12-28', itemsAnswered: 2, correctCount: 1, almostCount: 0, incorrectCount: 1, durationSeconds: 20 },
      '2026-12-29': { date: '2026-12-29', itemsAnswered: 10, correctCount: 8, almostCount: 1, incorrectCount: 1, durationSeconds: 120 },
    };

    expect(computeStreak(stats, now)).toEqual({ current: 2, best: 4 });
  });

  it('renvoie un résumé complet sur 7 jours et une heatmap sur 28 jours', () => {
    const now = new Date(2026, 11, 30);
    const stats: StatsMap = {
      '2026-12-29': { date: '2026-12-29', itemsAnswered: 15, correctCount: 12, almostCount: 1, incorrectCount: 2, durationSeconds: 180 },
      '2026-12-30': { date: '2026-12-30', itemsAnswered: 35, correctCount: 28, almostCount: 2, incorrectCount: 5, durationSeconds: 420 },
    };

    const summary = computeStatsSummary(stats, now);
    expect(summary.today.items).toBe(35);
    expect(summary.today.accuracyPercent).toBe(80);
    expect(summary.totals.totalItems).toBe(50);
    expect(summary.totals.overallAccuracyPercent).toBe(80);
    expect(summary.totals.activeDays).toBe(2);
    expect(summary.last7Days).toHaveLength(7);
    expect(summary.last28Days).toHaveLength(28);
    expect(summary.last28Days[27].level).toBe(4);
    expect(summary.last28Days[26].level).toBe(3);
  });

  it('formate proprement les durées', () => {
    expect(formatDuration(0)).toBe('0 min');
    expect(formatDuration(45)).toBe('45 s');
    expect(formatDuration(720)).toBe('12 min');
    expect(formatDuration(5100)).toBe('1 h 25 min');
    expect(formatDuration(3600)).toBe('1 h');
  });
});
