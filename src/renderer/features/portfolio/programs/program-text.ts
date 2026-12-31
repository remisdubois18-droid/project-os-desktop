/** Mots d'un programme et d'un objectif, communs aux cartes, à la fiche et aux fenêtres (D-578). */
import type { PortfolioProgram } from '../../../../core/contracts/api/portfolio-demand';
import { formatDateFr } from '../../../../core/domain/dates';
import { parseNumber } from '../../../../core/domain/values';
import { formatMoney } from '../../../../core/finance/format';

export const money = (value: number | null, currency: string): string => (value === null ? '—' : `${formatMoney(value)}\u00a0${currency}`);

/** « Du 01/01/2031 au 31/12/2031 », « Jusqu’au 31/12/2031 » ; vide sans date. */
export function periodText(p: Pick<PortfolioProgram, 'startsOn' | 'endsOn'>): string {
  if (p.startsOn && p.endsOn) return `Du ${formatDateFr(p.startsOn)} au ${formatDateFr(p.endsOn)}`;
  if (p.endsOn) return `Jusqu’au ${formatDateFr(p.endsOn)}`;
  return p.startsOn ? `Depuis le ${formatDateFr(p.startsOn)}` : '';
}

export const typedNumber = (n: number | null | undefined): string => (n === null || n === undefined ? '' : String(n).replace('.', ','));

/** Un nombre obligatoire, négatif permis (une température, un solde). */
export function requiredNumber(text: string): { value: number; error?: string } {
  if (!text.trim()) return { value: 0, error: 'Un nombre est attendu.' };
  const p = parseNumber(text);
  return p.ok ? { value: p.value } : { value: 0, error: p.error };
}

export interface TimelineBar {
  /** Début et longueur, en pour cent de la période dessinée. */
  left: number;
  width: number;
}

/** Barres sur une même échelle : du premier au dernier jour des périodes et d'aujourd'hui. Un jour garde une largeur visible. */
export function timeline(spans: readonly ({ start: string; end: string } | null)[], today: string, day: (iso: string) => number): { bars: (TimelineBar | null)[]; today: number } {
  const days = [day(today), ...spans.flatMap((s) => (s ? [day(s.start), day(s.end)] : []))];
  const from = Math.min(...days);
  const length = Math.max(1, Math.max(...days) - from);
  const at = (d: number) => ((d - from) / length) * 100;
  return {
    bars: spans.map((s) => {
      if (!s) return null;
      const width = Math.max(1, at(day(s.end)) - at(day(s.start)));
      return { left: Math.min(at(day(s.start)), 100 - width), width };
    }),
    today: at(day(today)),
  };
}
