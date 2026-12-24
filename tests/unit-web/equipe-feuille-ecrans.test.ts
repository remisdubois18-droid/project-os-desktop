/** D-547 : textes et petites règles de la feuille de secours. Les écrans sont joués par `tests/e2e/equipe-feuille.spec.ts`. */
import { describe, expect, it } from 'vitest';
import type { TeamActiveView, TeamMemberView, TeamRescueView, TeamSheetView } from '../../src/core/contracts/api/team';
import { aloneRisk, awaited, cancelSheetText, conflictText, gapLine, giveUpQuestion, lostNote, returnNotes, sheetLine, sheetSaid, sheetUnderstand, spentText } from '../../src/renderer/features/team/sheet-texts';
import { placeRefusal, relinkText } from '../../src/renderer/features/team/team-texts';

const sheet = (ready = true): TeamSheetView => ({ id: 'feuille', mark: 'K7MQ-2R', printedAt: '2026-12-22T10:00:00.000Z', ready });
const membre = (plus: object = {}) => ({ name: 'Ana Morel', me: true, sheet: null, devices: [{ id: 'neuf', label: 'Ordinateur neuf', here: true }], ...plus }) as unknown as TeamMemberView;
const retour = (memberName: string, deviceLabel: string, here = false) => ({ deviceId: deviceLabel, memberName, deviceLabel, at: '2026-12-24T09:05:00.000Z', here, waiting: false }) as TeamActiveView['returns'][number];
const projets = (here: boolean) => [{ here }] as unknown as TeamActiveView['projects'];

describe('la feuille, avant de s’en servir', () => {
  it('une feuille d’avant n’est annoncée perdue que s’il y en a une', () => {
    expect(sheetUnderstand(true)).toHaveLength(sheetUnderstand(false).length + 1);
    expect(sheetUnderstand(true).at(-1)).toMatch(/feuille d’avant ne servira plus/);
    expect(sheetSaid('K7MQ-2R', false)).not.toMatch(/ancienne/);
    expect(sheetSaid('K7MQ-2R', true)).toMatch(/L’ancienne ne sert plus/);
  });

  it('une feuille pas encore partie se dit', () => {
    expect(sheetLine(sheet())).toBe('Feuille de secours K7MQ-2R, imprimée le 22/12/2026.');
    expect(sheetLine(sheet(false))).toMatch(/après le prochain échange\.$/);
  });

  it('seul administrateur : le risque n’est écarté que par une feuille prête, et par la mienne seulement', () => {
    const risque = (alone: boolean, mienne: TeamSheetView | null, collegue: TeamSheetView | null = null) => aloneRisk({ alone, members: [membre({ sheet: mienne }), membre({ me: false, sheet: collegue })] });
    expect([risque(false, null), risque(true, sheet()), risque(true, sheet(false)), risque(true, null), risque(true, null, sheet())]).toEqual(['none', 'none', 'soon', 'now', 'now']);
  });

  it('annuler : la sienne, ou celle d’un collègue qu’il faut prévenir', () => {
    expect(cancelSheetText(sheet(), null).title).toBe('Annuler votre feuille de secours ?');
    expect(cancelSheetText(sheet(), 'Inès Petit')).toMatchObject({ title: 'Annuler la feuille de secours d’Inès Petit ?', lines: [expect.stringContaining('Prévenez cette personne')] });
  });
});

describe('le retour sur un ordinateur neuf', () => {
  it('seul le retour croisé attend une réponse : y renoncer ferme la porte, sinon la feuille reste bonne', () => {
    const causes = ['used', 'cancelled', 'removed', 'twice', 'crossed', 'unknown'] as const;
    expect(causes.filter((c) => spentText(c).waits)).toEqual(['crossed']);
    expect(new Set(causes.map((c) => spentText(c).title)).size).toBe(causes.length);
    expect(giveUpQuestion(true).message).toMatch(/n’entrera plus/);
    expect(giveUpQuestion(false).message).toMatch(/pourra encore servir/);
  });

  it('un ordinateur dit perdu n’est plus attendu ; les autres sont nommés', () => {
    const gaps = [{ id: 'vieux', memberName: 'Ana Morel', deviceLabel: 'Bureau' }, { id: 'bruno', memberName: 'Bruno Vidal', deviceLabel: 'Poste' }, { id: 'x', memberName: '', deviceLabel: '' }];
    const vue = { step: 'choose', gaps } as unknown as Extract<TeamRescueView, { step: 'choose' }>;
    expect(awaited(vue, ['vieux']).map((g) => g.id)).toEqual(['bruno', 'x']);
    expect(gaps.map((g) => gapLine(g, [{ id: 'vieux' }]))).toEqual([
      'Votre ordinateur « Bureau » a des envois qui manquent encore ici.',
      'L’ordinateur « Poste » de Bruno Vidal a des envois qui manquent encore ici.',
      'Un ordinateur de l’équipe a des envois qui manquent encore ici.',
    ]);
  });

  it('la conséquence des cases suit leur nombre', () => {
    expect([lostNote(1, 0), lostNote(2, 0), lostNote(2, 1), lostNote(2, 2)]).toEqual([
      'Il n’est pas coché : il reste dans l’équipe.',
      'Aucun n’est coché : ils restent tous dans l’équipe.',
      'L’ordinateur coché sort de l’équipe. Ce qu’il n’avait pas encore envoyé est perdu.',
      'Les ordinateurs cochés sortent de l’équipe. Ce qu’ils n’avaient pas encore envoyé est perdu.',
    ]);
  });

  it('mon retour se dit à part, jusqu’à la feuille neuve ; ceux des autres restent', () => {
    const returns = [retour('Ana Morel', 'Ordinateur neuf', true), retour('Bruno Vidal', 'Poste')];
    const dit = returnNotes({ returns, members: [membre()], projects: projets(false) });
    expect(dit.own).toMatch(/Vos projets partagés arrivent.*imprimez-en une autre\.$/);
    expect(dit.others).toEqual([{ deviceId: expect.any(String), text: expect.stringContaining('Un ordinateur de Bruno Vidal est entré avec sa feuille de secours') }]);
    expect(returnNotes({ returns: returns.map((r) => ({ ...r, waiting: true })), members: [membre()], projects: [] }).others[0]!.text).toMatch(/Appelez la personne avant de répondre\.$/);
    expect(returnNotes({ returns, members: [membre()], projects: projets(true) }).own).not.toMatch(/projets/);
    expect(returnNotes({ returns, members: [membre({ sheet: sheet() })], projects: [] })).toMatchObject({ own: null, others: { length: 1 } });
    // Un autre de mes ordinateurs, entré avec ma feuille : ce n'est pas celui-ci, il se signale comme les autres.
    expect(returnNotes({ returns: [retour('Ana Morel', 'Portable')], members: [membre()], projects: [] })).toMatchObject({ own: null, others: { length: 1 } });
  });

  it('à départager, la feuille est expliquée ; sans feuille, rien n’est ajouté', () => {
    const devices = (...labels: string[]) => ({ devices: labels.map((label, i) => ({ id: String(i), label, isSheet: label.startsWith('Feuille') })) }) as unknown as Parameters<typeof conflictText>[0];
    expect(conflictText(devices('Bureau', 'Feuille de secours DD8R-7J'))).toBe('Quelqu’un s’est servi de « Feuille de secours DD8R-7J », déjà annulée. L’ordinateur neuf attend votre réponse. Si la personne n’y est pour rien, dites la feuille perdue.');
    expect(conflictText(devices('Bureau', 'Portable'))).toMatch(/^Ces ordinateurs se sont retirés/);
  });
});

it('un endroit sans équipe est refusé avec la feuille aussi ; sans personne pour donner un code, elle est proposée', () => {
  expect(placeRefusal({ state: 'empty', message: null }, 'back')).toBe('Aucune équipe dans ce dossier. Vérifiez son emplacement avec un collègue.');
  expect(placeRefusal({ state: 'team', message: null }, 'back')).toBeNull();
  expect(relinkText({ relink: 'missing', members: [membre()] }).lines.at(-1)).toMatch(/servez-vous de votre feuille de secours/);
});
