/**
 * BAO-4 relance D-264, étape R-c (UC-18) — visa au choix par projet : règles pures (`src/core/timesheets/review.ts`).
 * Bornes des périodes (semaine du lundi au dimanche, mois, trimestre et semestre civils) ; états ouverte / à viser / visée / refusée ;
 * verrou d'un jour selon les bornes **posées** du visa, quel que soit le réglage courant (m13) ; chevauchement (m5) ; motif borné ;
 * « dont N heures non visées ».
 */
import { describe, expect, it } from 'vitest';
import { timesheetsParams } from '../../src/core/contracts/api/timesheets';
import { formatAmount } from '../../src/core/finance/format';
import { cleanReason, lockingVisa, notReviewedText, overlaps, periodBounds, REVIEW_PERIODS, reviewState } from '../../src/core/timesheets';

describe('R-c : bornes des périodes', () => {
  it('quatre périodes, dans cet ordre', () => {
    expect([...REVIEW_PERIODS]).toEqual(['week', 'month', 'quarter', 'semester']);
  });

  it('semaine du lundi au dimanche (même semaine que la grille), y compris à cheval sur deux mois et deux années', () => {
    expect(periodBounds('week', '2026-11-18')).toEqual({ start: '2026-11-16', end: '2026-11-22' });
    expect(periodBounds('week', '2026-11-16')).toEqual({ start: '2026-11-16', end: '2026-11-22' });
    expect(periodBounds('week', '2026-11-22')).toEqual({ start: '2026-11-16', end: '2026-11-22' });
    expect(periodBounds('week', '2026-12-01')).toEqual({ start: '2026-11-30', end: '2026-12-06' });
    expect(periodBounds('week', '2027-01-01')).toEqual({ start: '2026-12-28', end: '2027-01-03' });
  });

  it('mois civil, février bissextile compris', () => {
    expect(periodBounds('month', '2026-11-18')).toEqual({ start: '2026-11-01', end: '2026-11-30' });
    expect(periodBounds('month', '2028-02-10')).toEqual({ start: '2028-02-01', end: '2028-02-29' });
    expect(periodBounds('month', '2026-02-28')).toEqual({ start: '2026-02-01', end: '2026-02-28' });
    expect(periodBounds('month', '2026-12-31')).toEqual({ start: '2026-12-01', end: '2026-12-31' });
  });

  it('trimestre et semestre civils', () => {
    expect(periodBounds('quarter', '2026-11-18')).toEqual({ start: '2026-10-01', end: '2026-12-31' });
    expect(periodBounds('quarter', '2026-01-01')).toEqual({ start: '2026-01-01', end: '2026-03-31' });
    expect(periodBounds('quarter', '2026-06-30')).toEqual({ start: '2026-04-01', end: '2026-06-30' });
    expect(periodBounds('semester', '2026-06-30')).toEqual({ start: '2026-01-01', end: '2026-06-30' });
    expect(periodBounds('semester', '2026-07-01')).toEqual({ start: '2026-07-01', end: '2026-12-31' });
  });
});

describe('R-c : états d’une période (personne, période)', () => {
  const nov = { start: '2026-11-01', end: '2026-11-30' };
  it('ouverte tant qu’elle n’est pas finie (en cours ou à venir), même avec des temps', () => {
    expect(reviewState(nov, '2026-11-30', 3, null)).toBe('open');
    expect(reviewState(nov, '2026-11-15', 3, null)).toBe('open');
  });
  it('finie : à viser avec au moins un temps ; sans aucun temps, rien à viser', () => {
    expect(reviewState(nov, '2026-12-01', 1, null)).toBe('to_review');
    expect(reviewState(nov, '2026-12-01', 0, null)).toBe('empty');
  });
  it('visée ou refusée : l’état posé l’emporte ; un refus levé (ligne retirée) la rend « à viser »', () => {
    expect(reviewState(nov, '2026-12-01', 1, { start: nov.start, end: nov.end, state: 'approved' })).toBe('approved');
    expect(reviewState(nov, '2026-12-01', 1, { start: nov.start, end: nov.end, state: 'refused' })).toBe('refused');
    expect(reviewState(nov, '2026-12-01', 1, null)).toBe('to_review');
  });
});

describe('R-c : verrou et chevauchement', () => {
  const week = { start: '2026-11-16', end: '2026-11-22', state: 'approved' as const };
  it('un jour est verrouillé par un visa posé qui le couvre, selon ses bornes — quel que soit le réglage courant (m13)', () => {
    // Visa posé à la semaine, réglage passé ensuite au mois : le 18 reste verrouillé, le 25 ne l'est pas.
    expect(lockingVisa('2026-11-18', [week])).toBe(week);
    expect(lockingVisa('2026-11-16', [week])).toBe(week);
    expect(lockingVisa('2026-11-22', [week])).toBe(week);
    expect(lockingVisa('2026-11-25', [week])).toBeNull();
    expect(lockingVisa('2026-11-15', [week])).toBeNull();
  });
  it('une période refusée n’est pas verrouillée', () => {
    expect(lockingVisa('2026-11-18', [{ ...week, state: 'refused' }])).toBeNull();
  });
  it('chevauchement de deux périodes (m5)', () => {
    expect(overlaps({ start: '2026-11-16', end: '2026-11-22' }, { start: '2026-11-01', end: '2026-11-30' })).toBe(true);
    expect(overlaps({ start: '2026-11-16', end: '2026-11-22' }, { start: '2026-11-22', end: '2026-11-28' })).toBe(true);
    expect(overlaps({ start: '2026-11-16', end: '2026-11-22' }, { start: '2026-11-23', end: '2026-11-29' })).toBe(false);
  });
});

describe('R-c : motif d’un refus', () => {
  const refuse = timesheetsParams['timesheets.refuse'];
  const p = (reason: string) => refuse.safeParse({ projectId: 'p-1', personId: 'x-1', start: '2026-11-01', end: '2026-11-30', reason });
  it('une ligne, 500 caractères au plus : saut de ligne et 501 caractères refusés au contrat ; vide après rognage refusé', () => {
    expect(p('a'.repeat(500)).success).toBe(true);
    expect(p('a'.repeat(501)).success).toBe(false);
    expect(p('Il manque\nle 18').success).toBe(false);
    expect(p('').success).toBe(false);
    expect(cleanReason('   ')).toBeNull();
    expect(cleanReason('  Il manque le 18  ')).toBe('Il manque le 18');
  });
});

describe('R-c : « dont N heures non visées »', () => {
  it('dans l’unité de la méthode, accordé (heures au féminin, jours au masculin ; pluriel à partir de 2)', () => {
    expect(notReviewedText(3, 'h', formatAmount)).toBe('dont 3 h non visées');
    expect(notReviewedText(1, 'h', formatAmount)).toBe('dont 1 h non visée');
    expect(notReviewedText(1.5, 'j', formatAmount)).toBe('dont 1,5 j non visé');
    expect(notReviewedText(4, 'j', formatAmount)).toBe('dont 4 j non visés');
    expect(notReviewedText(0, 'j', formatAmount)).toBe('dont 0 j non visé');
  });
});
