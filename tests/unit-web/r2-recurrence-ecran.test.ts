/** Chantier R2 (D-480) — textes et contrôles de l'écran : série sans fin, reprise, invitation récurrente, changement de rythme. */
import { describe, expect, it } from 'vitest';
import { choiceOfInvitation, NO_REPEAT, repeatOf, repeatPreview, rhythmPlanLines, rhythmStartOf, seriesLineText } from '../../src/renderer/features/meetings/Recurrence';

const TODAY = '2027-01-04';

describe('« Se répète » : sans fin et reprise', () => {
  it('sans fin : séances jusqu’à trois mois devant, envoyées sans date de fin ; la case de reprise part avec la série', () => {
    const r = repeatOf({ ...NO_REPEAT, rhythm: 'weekly', end: 'endless', carryOver: true }, TODAY, { today: TODAY });
    expect(r.repeat).toEqual({ rhythm: 'weekly', endless: true, carryOver: true });
    expect(r.dates).toHaveLength(14);
    expect(repeatPreview(r, true)).toMatch(/^Premières séances : 14, du lundi 4 janvier 2027 au lundi 5 avril 2027\./);
    expect(repeatOf({ ...NO_REPEAT, rhythm: 'weekly', end: 'endless' }, '2020-01-06', { today: TODAY }).problem).toContain('plus récente');
  });

  it('invitation récurrente : « Se répète » rempli ; exceptions envoyées tant que le rythme et la première date sont ceux de l’invitation', () => {
    const repeat = { rhythm: 'weekly' as const, end: { kind: 'count' as const, count: 4 }, skip: ['2027-01-18'], moves: [{ date: '2027-01-11', to: '2027-01-12' }, { date: '2027-03-01', to: '2027-03-02' }] };
    const choice = choiceOfInvitation(repeat);
    expect(choice).toMatchObject({ rhythm: 'weekly', end: 'count', count: '4' });
    const r = repeatOf(choice, TODAY, { today: TODAY, invitation: { repeat, date: TODAY } });
    // Le déplacement du 1er mars n'est pas dans les quatre séances : il ne part pas.
    expect(r.repeat).toEqual({ rhythm: 'weekly', until: '2027-01-25', skip: ['2027-01-18'], moves: [{ date: '2027-01-11', to: '2027-01-12' }] });
    expect(repeatPreview(r, false)).toContain('Selon l’invitation : 1 séance retirée, 1 séance déplacée.');
    // Rythme changé à la main : les exceptions de l'invitation ne partent plus.
    expect(repeatOf({ ...choice, rhythm: 'biweekly' }, TODAY, { today: TODAY, invitation: { repeat, date: TODAY } }).repeat).toEqual({ rhythm: 'biweekly', until: '2027-02-15' });
    expect(choiceOfInvitation({ ...repeat, end: { kind: 'endless' } })).toMatchObject({ end: 'endless' });
    expect(choiceOfInvitation({ ...repeat, end: { kind: 'until', until: '2027-03-01' } })).toMatchObject({ end: 'until', until: '2027-03-01' });
  });
});

describe('ligne de la série et changement de rythme', () => {
  it('série sans fin : place de la séance, sans « sur N »', () => {
    // R3 (D-481) : « sans fin » se dit « jusqu’à la fermeture du projet ».
    expect(seriesLineText({ id: 's', rhythm: 'weekly', rhythmLabel: 'chaque lundi', firstDate: TODAY, untilDate: '2027-04-05', position: 3, count: 14, stopped: false, endless: true })).toBe('Séance 3 · chaque lundi, jusqu’à la fermeture du projet');
    // Après un changement de rythme, le libellé vient du service (jour du nouveau rythme).
    expect(seriesLineText({ id: 's', rhythm: 'biweekly', rhythmLabel: 'un mercredi sur deux', firstDate: TODAY, untilDate: '2027-03-01', position: 2, count: 6, stopped: false })).toBe('Séance 2 sur 6 · un mercredi sur deux');
  });

  it('première date proposée : la prochaine séance ouverte ; aperçu dit en phrases simples', () => {
    const session = (ref: string, date: string, category: 'active' | 'done' | null = 'active') => ({ meetingId: ref, ref, title: 'Point', date, category, hours: null });
    expect(rhythmStartOf({ sessions: [session('R-1', '2027-01-04', 'done'), session('R-2', '2027-01-11'), session('R-3', '2027-01-18')] }, '2027-01-05')).toBe('2027-01-11');
    expect(rhythmStartOf({ sessions: [] }, '2027-01-05')).toBe('2027-01-05');
    // R3 (D-481) : les séances sont déplacées (« déplacée du … au … ») ; voir aussi tests/unit-web/r3-recurrence-ecran.test.ts.
    const lines = rhythmPlanLines({
      rhythm: 'biweekly',
      rhythmLabel: 'un lundi sur deux',
      start: '2027-01-11',
      untilDate: '2027-02-22',
      kept: [session('R-2', '2027-01-11')],
      moved: [{ session: session('R-3', '2027-01-19'), from: '2027-01-19', to: '2027-02-22' }],
      staying: [],
      noDate: [],
      removed: [session('R-4', '2027-01-18'), session('R-6', '2027-02-01')],
      added: ['2027-02-08'],
      skipped: ['2027-01-25'],
      sameDay: [],
    });
    expect(lines).toEqual([
      'Nouveau rythme : un lundi sur deux, à partir du lundi 11 janvier 2027.',
      'R-3 : déplacée du mardi 19 janvier 2027 au lundi 22 février 2027.',
      '1 séance reste à sa date : R-2 (lundi 11 janvier 2027).',
      'Les séances déplacées gardent tout ce qui y a été saisi : participants, ordre du jour, notes, pièces jointes et état.',
      '2 séances pas encore préparées n’ont plus de date : elles vont à la corbeille (vous pourrez les reprendre) : R-4 (lundi 18 janvier 2027), R-6 (lundi 1er février 2027).',
      '1 séance est créée : lundi 8 février 2027.',
      '1 date n’est pas recréée, car la séance de ce jour a été retirée seule : lundi 25 janvier 2027.',
      'Les séances passées ne changent pas.',
    ]);
  });
});
