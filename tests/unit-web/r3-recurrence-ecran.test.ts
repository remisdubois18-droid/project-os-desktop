/** Chantier R3 (D-481) — textes et contrôles de l'écran : série jusqu'à la fermeture du projet, rythme changé, heures d'invitation. */
import { describe, expect, it } from 'vitest';
import { hoursToSend } from '../../src/renderer/features/meetings/BeforeSession';
import { invitationSummary } from '../../src/renderer/features/meetings/MeetingsTab';
import { ENDLESS_LABEL, endlessHint, NO_REPEAT, outcomeSentence, repeatOf, repeatPreview, rhythmPlanLines, seriesLineText } from '../../src/renderer/features/meetings/Recurrence';
import type { InvitationRepeat } from '../../src/core/meetings/invitation-series';

const TODAY = '2027-01-04';
const session = (ref: string, date: string | null, category: 'todo' | 'done' | 'cancelled' = 'todo') => ({ meetingId: ref, ref, title: 'Point', date, category, hours: null });

describe('« Jusqu’à la fermeture du projet »', () => {
  it('libellé et phrase en français simple ; avec ou sans date de fin prévue', () => {
    expect(ENDLESS_LABEL).toBe('Jusqu’à la fermeture du projet');
    expect(endlessHint('2027-09-30')).toBe(
      'Se répète jusqu’à la fermeture du projet. Les séances sont créées jusqu’à la date de fin prévue du projet (jeudi 30 septembre 2027), et toujours au moins trois mois à l’avance. Les suivantes se créent toutes seules à l’ouverture de l’application ou du projet, tant que le projet n’est pas clôturé ou archivé. « Gérer la série… » l’arrête d’un geste.',
    );
    expect(endlessHint(null)).toContain('Le projet n’a pas de date de fin prévue : les séances sont créées trois mois à l’avance.');
    expect(seriesLineText({ id: 's', rhythm: 'weekly', rhythmLabel: 'chaque lundi', firstDate: TODAY, untilDate: '2027-04-05', position: 1, count: 14, stopped: false, endless: true })).toBe(
      'Séance 1 · chaque lundi, jusqu’à la fermeture du projet',
    );
  });

  it('aperçu : jusqu’à la date de fin prévue, en une tranche d’au plus 60 séances (même calcul que la partie locale)', () => {
    const choice = { ...NO_REPEAT, rhythm: 'weekly' as const, end: 'endless' as const };
    expect(repeatOf(choice, TODAY, { today: TODAY, plannedEnd: null }).dates).toHaveLength(14);
    expect(repeatOf(choice, TODAY, { today: TODAY, plannedEnd: '2027-09-30' }).dates).toHaveLength(39);
    const far = repeatOf(choice, TODAY, { today: TODAY, plannedEnd: '2031-12-31' });
    expect(far.dates).toHaveLength(60);
    expect(far.repeat).toEqual({ rhythm: 'weekly', endless: true });
    expect(repeatPreview(far, true)).toMatch(/^Premières séances : 60, du lundi 4 janvier 2027 au /);
  });
});

describe('changer le rythme : aperçu', () => {
  it('« déplacée du … au … », séance préparée sans date, deux séances le même jour, séances qui ne bougent pas', () => {
    const lines = rhythmPlanLines({
      rhythm: 'monthly_day',
      rhythmLabel: 'chaque mois, le 8',
      start: '2027-01-08',
      untilDate: '2027-02-08',
      kept: [],
      moved: [
        { session: session('R-2', '2027-01-11'), from: '2027-01-11', to: '2027-01-08' },
        { session: session('R-3', '2027-01-18'), from: '2027-01-18', to: '2027-02-08' },
      ],
      staying: [session('R-4', '2027-01-25', 'cancelled')],
      noDate: [session('R-6', '2027-02-08')],
      removed: [session('R-5', '2027-02-01')],
      added: [],
      skipped: [],
      sameDay: [{ date: '2027-02-08', refs: ['R-3', 'R-6'] }],
    });
    expect(lines).toEqual([
      'Nouveau rythme : chaque mois, le 8, à partir du vendredi 8 janvier 2027.',
      'R-2 : déplacée du lundi 11 janvier 2027 au vendredi 8 janvier 2027.',
      'R-3 : déplacée du lundi 18 janvier 2027 au lundi 8 février 2027.',
      'Les séances déplacées gardent tout ce qui y a été saisi : participants, ordre du jour, notes, pièces jointes et état.',
      '1 séance tenue, annulée ou sans date ne bouge pas : R-4 (lundi 25 janvier 2027).',
      '1 séance déjà préparée n’a plus de date au nouveau rythme ; elle garde la sienne : R-6 (lundi 8 février 2027). Déplacez-la, retirez-la ou repoussez la fin de la série.',
      '1 séance pas encore préparée n’a plus de date : elle va à la corbeille (vous pourrez la reprendre) : R-5 (lundi 1er février 2027).',
      'Attention : le lundi 8 février 2027, 2 séances tomberaient le même jour (R-3, R-6). Rien n’est perdu ; déplacez-en une après coup si besoin.',
      'Les séances passées ne changent pas.',
    ]);
    expect(outcomeSentence({ updated: 0, added: 0, removed: 1, moved: 2 })).toBe('Série enregistrée : 2 séances déplacées, 1 séance mise à la corbeille.');
  });
});

describe('invitation récurrente : heures', () => {
  const repeat: InvitationRepeat = {
    rhythm: 'weekly',
    end: { kind: 'count', count: 4 },
    skip: ['2027-01-18'],
    moves: [],
    hours: { start: '09:00', end: '10:00', timeZone: 'America/New_York', sessions: [{ date: '2027-01-11', hours: { start: '11:00', end: '12:00', timeZone: 'America/New_York' } }, { date: '2027-01-18', hours: null }] },
  };

  it('heures propres d’une séance envoyées avec la série (hors séances retirées) ; dites dans l’aperçu', () => {
    const r = repeatOf({ ...NO_REPEAT, rhythm: 'weekly', end: 'count', count: '4' }, TODAY, { today: TODAY, invitation: { repeat, date: TODAY } });
    expect(r.repeat).toEqual({ rhythm: 'weekly', until: '2027-01-25', skip: ['2027-01-18'], hours: [{ date: '2027-01-11', hours: { start: '11:00', end: '12:00', timeZone: 'America/New_York' } }] });
    expect(repeatPreview(r, false)).toContain('Selon l’invitation : 1 séance retirée, 1 séance à d’autres heures.');
  });

  it('résumé : heures reprises dans les champs, fuseau dit s’il n’est pas celui du poste ; fuseau envoyé avec les heures', () => {
    const inv = { title: 'Comité', date: TODAY, time: '09:00', timeZone: 'America/New_York', fromUtc: false, accessLink: null, platform: null, repeat, problems: [] };
    expect(invitationSummary(inv)).toContain('heures reprises dans « Heure de début » et « Heure de fin » (fuseau America/New_York)');
    expect(hoursToSend('09:00', '10:00', 'America/New_York')).toEqual({ start: '09:00', end: '10:00', timeZone: 'America/New_York' });
    expect(hoursToSend('09:00', '10:00')).toMatchObject({ start: '09:00', end: '10:00' });
  });
});
