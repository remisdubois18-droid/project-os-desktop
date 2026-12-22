/** FDP-09 (D-469) : échéance, annonce, rappel et moment de l'effacement ; calcul pur. */
import { describe, expect, it } from 'vitest';
import { announcedSentence, copiesOutliveRule, dueOn, effectiveEraseOn, isDue, mayErase, nextNotice, reminderDue, RETENTION_RULES, withReminder, type RetentionNotice } from '../../src/core/retention';

const closed = { closedOn: '2024-03-10', lent: false, held: false };

it('les valeurs de la proposition, en un seul endroit', () => {
  expect(RETENTION_RULES).toEqual({ minYears: 1, maxYears: 50, noticeDays: 30, reminderDays: 7, safetyCopyDays: 30 });
});

describe('échéance', () => {
  it('compte en années de calendrier, jamais plus tôt pour un 29 février', () => {
    expect(dueOn('2024-03-10', 2)).toBe('2026-03-10');
    expect(dueOn('2024-02-29', 1)).toBe('2025-03-01');
    expect(dueOn('2024-02-29', 4)).toBe('2028-02-29');
  });
  it('le jour même compte ; prêté, gelé ou sans date de clôture : jamais', () => {
    expect(isDue(closed, 2, '2026-03-09')).toBe(false);
    expect(isDue(closed, 2, '2026-03-10')).toBe(true);
    for (const c of [{ ...closed, lent: true }, { ...closed, held: true }, { ...closed, closedOn: null }]) expect(isDue(c, 2, '2030-01-01')).toBe(false);
  });
});

describe('annonce', () => {
  const first = nextNotice(closed, 2, null, '2026-04-01')!;
  it('30 jours à partir de l’annonce, quel que soit le retard', () => {
    expect(first).toEqual({ closedOn: '2024-03-10', announcedOn: '2026-04-01', eraseOn: '2026-05-01', remindedOn: null });
    expect(nextNotice(closed, 2, first, '2026-04-20')).toBe(first);
  });
  it('tombe si le projet n’est plus concerné ; repart de zéro si la clôture change ou si l’horloge a reculé', () => {
    expect(nextNotice({ ...closed, held: true }, 2, first, '2026-04-20')).toBeNull();
    expect(nextNotice(closed, 5, first, '2026-04-20')).toBeNull();
    expect(nextNotice({ ...closed, closedOn: '2024-04-01' }, 2, first, '2026-04-20')!.eraseOn).toBe('2026-05-20');
    expect(nextNotice(closed, 2, first, '2026-03-15')!.eraseOn).toBe('2026-04-14');
  });
  it('un rappel noté pendant une horloge avancée ne compte plus une fois l’heure remise : tout le délai recommence', () => {
    const jumped = withReminder(first, '2027-02-01');
    expect(nextNotice(closed, 2, jumped, '2026-04-20')).toEqual({ closedOn: '2024-03-10', announcedOn: '2026-04-20', eraseOn: '2026-05-20', remindedOn: null });
  });
  it('sans rappel montré, rien ne part, même longtemps après', () => {
    expect(mayErase(null, '2030-01-01')).toBe(false);
    expect(mayErase(first, '2030-01-01')).toBe(false);
  });
  it('le rappel n’est dû que les 7 derniers jours ; vu en retard, il laisse encore 7 jours', () => {
    expect(reminderDue(first, '2026-04-23')).toBe(false);
    expect(reminderDue(first, '2026-04-24')).toBe(true);
    expect(withReminder(first, '2026-04-24')).toEqual({ ...first, remindedOn: '2026-04-24' });
    expect(effectiveEraseOn(first, '2026-06-01')).toBe('2026-06-08');
    expect(withReminder(first, '2026-06-01')).toEqual({ ...first, remindedOn: '2026-06-01', eraseOn: '2026-06-08' });
  });
  it('part à la date annoncée, 7 jours au moins après le rappel', () => {
    const reminded: RetentionNotice = { ...first, remindedOn: '2026-04-24' };
    expect(mayErase(reminded, '2026-04-30')).toBe(false);
    expect(mayErase(reminded, '2026-05-01')).toBe(true);
    expect(mayErase({ ...first, remindedOn: '2026-04-29' }, '2026-05-01')).toBe(false);
  });
});

it('phrases : une date commune, ou la première', () => {
  expect(announcedSentence(['2027-01-20'])).toBe('1 projet clos sera effacé le 20/01/2027');
  expect(announcedSentence(['2027-01-25', '2027-01-20'])).toBe('2 projets clos seront effacés à partir du 20/01/2027');
});

it('une sauvegarde gardée plus longtemps que la durée est signalée', () => {
  expect(copiesOutliveRule({ keep: null, rhythm: 'daily' }, 50)).toBe(true);
  expect(copiesOutliveRule({ keep: 60, rhythm: 'weekly' }, 1)).toBe(true);
  expect(copiesOutliveRule({ keep: 30, rhythm: 'daily' }, 1)).toBe(false);
});
