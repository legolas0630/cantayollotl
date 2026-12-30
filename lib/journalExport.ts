import { formatRangeLabel, type VocalRangeHistoryEntry } from './rangeAnalytics.ts';
import type { AggregateSessionStats, StreakStats } from './progressStats.ts';
import type { VocalSafetyAssessment } from './vocalSafety.ts';

export interface JournalReportInput {
  locale: 'en' | 'es';
  streak: StreakStats;
  aggregates: AggregateSessionStats;
  activeRange: Pick<
    VocalRangeHistoryEntry,
    'voice_category' | 'safe_min_midi' | 'safe_max_midi' | 'comfort_root_midi'
  > | null;
  safety: VocalSafetyAssessment;
  generatedAtIso?: string;
}

/**
 * Generates a privacy-safe plain-text vocal coaching summary (numeric & text
 * progress metadata only — never raw audio) suitable for React Native Share.
 */
export function buildVocalJournalReport(input: JournalReportInput): string {
  const { locale, streak, aggregates, activeRange, safety } = input;
  const dateLabel = (input.generatedAtIso ?? new Date().toISOString()).slice(0, 10);

  const rangeLine = activeRange
    ? `${formatRangeLabel(activeRange.safe_min_midi, activeRange.safe_max_midi)} (${activeRange.voice_category.toUpperCase()})`
    : locale === 'es'
      ? 'Sin calibrar'
      : 'Not calibrated';

  const avgLine = aggregates.averageScore != null ? `${aggregates.averageScore}%` : '—';
  const bestLine = aggregates.bestScore != null ? `${aggregates.bestScore}%` : '—';

  if (locale === 'es') {
    return [
      `CantaYollotl — Resumen Vocal (${dateLabel})`,
      `• Rango activo: ${rangeLine}`,
      `• Racha actual / mejor: ${streak.currentStreakDays}d / ${streak.longestStreakDays}d`,
      `• Sesiones completadas: ${aggregates.totalSessions}`,
      `• Precisión promedio / mejor: ${avgLine} / ${bestLine}`,
      `• Estado de garganta: ${safety.headline.es}`,
      `Privacidad: solo métricas de práctica (cero audio grabado).`,
    ].join('\n');
  }

  return [
    `CantaYollotl — Vocal Training Report (${dateLabel})`,
    `• Active range: ${rangeLine}`,
    `• Current / best streak: ${streak.currentStreakDays}d / ${streak.longestStreakDays}d`,
    `• Completed sessions: ${aggregates.totalSessions}`,
    `• Average / best accuracy: ${avgLine} / ${bestLine}`,
    `• Vocal safety status: ${safety.headline.en}`,
    `Privacy: practice metrics only (zero audio recorded).`,
  ].join('\n');
}
