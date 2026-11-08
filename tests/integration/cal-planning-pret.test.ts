/**
 * Reprise H1 (titulaire unique : ORCH ; D-175, D-177) — projet emprunté : le serveur du planning (`planning.workdays`) compte avec les jours portés par le prêt
 * (`readCalendars(db, { projectId })`). Vrai module, deux postes individuels (`relayKit`), dates écrites en dur.
 *
 * Espace individuel de Marie, projet « Déménagement » prêté par Paul. Les deux équipes travaillent sept jours sur sept (aucun férié du 1er mars au 10 avril 2031) :
 * l'équipe de Paul ferme le mardi 2031-03-11, celle de Marie le mercredi 2031-03-12. Claire, nommée chez Paul, inconnue chez Marie, ne travaille pas le jeudi
 * 2031-03-13. Deux éléments du lundi 10 au vendredi 14 mars 2031 : l'un de Claire, l'autre sans responsable.
 * Attendus : l'équipe (en-tête et bandes) ne compte que le 11 ; Claire, le 11 et le 13, avec l'origine « jours du projet » ; jamais le 12.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { CARRIED_UNREADABLE } from '../../src/backend/modules/workcal/read';
import { fromDayNumber, dayNumber } from '../../src/core/domain/dates';
import { calendarsForProject, LentCopyError } from '../../src/core/domain/workcal-lent';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { workdayGap } from '../../src/core/domain/workday-spans';
import { isWorkday } from '../../src/core/domain/workdays';
import { dueDaysFrom } from '../../src/renderer/features/projects/views/automation-run';
import { dueOffNote } from '../../src/renderer/features/projects/views/automation-due-messages';
import { call, relayKit, type RelayKit } from './f3-montage';
import { pathIn, setDay, takeAt } from './f3-retour-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());
const P = () => kit.seed.projectId;
const span = (from: string, to = from) => ({ from, to, part: 'day' as const });
const SEVEN = { weeks: [[1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, part: 'day' as const }))], anchor: null };
const WIN = { from: '2031-03-01', to: '2031-03-31' };
const dbOf = () => kit.marie.app.requireSession().db;
const daysAt = (s: 'paul' | 'marie', projectId = P()) => call(kit[s].app, 'planning.workdays', { projectId, viewKey: 'planning', ...WIN });

/** Le monde de la fiche : Paul pose ses jours et ceux de Claire, crée les deux éléments, prête le projet ; Marie le reprend et ferme le 12 chez elle. */
async function lentWorld(): Promise<{ claire: string; nobody: string }> {
  kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
  await call(kit.paul.app, 'workcal.setTeam', { rhythm: SEVEN, closed: [span('2031-03-11')], worked: [], alsaceMoselle: false, holidaysOff: [] });
  await call(kit.paul.app, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2031-03-13')], worked: [] });
  const claire = await call(kit.paul.app, 'items.create', { projectId: P(), typeKey: 'action', title: 'Recette', fields: { responsable: 'Claire', debut: '2031-03-10', echeance: '2031-03-14' } });
  const nobody = await call(kit.paul.app, 'items.create', { projectId: P(), typeKey: 'action', title: 'Sans responsable', fields: { debut: '2031-03-10', echeance: '2031-03-14' } });
  const gift = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-20' });
  setDay(kit, '2026-08-02');
  await takeAt(pathIn(kit, gift), kit.marie);
  await call(kit.marie.app, 'workcal.setTeam', { rhythm: SEVEN, closed: [span('2031-03-12')], worked: [], alsaceMoselle: false, holidaysOff: [] });
  return { claire: claire.id, nobody: nobody.id };
}

/** Les jours d'une plage, un par un (jours non travaillés d'un calendrier rendu par le serveur). */
const each = (spans: readonly { from: string; to: string }[]): string[] => spans.flatMap((s) => Array.from({ length: dayNumber(s.to) - dayNumber(s.from) + 1 }, (_, i) => fromDayNumber(dayNumber(s.from) + i)));
const WEEK = ['2031-03-10', '2031-03-11', '2031-03-12', '2031-03-13', '2031-03-14'];

describe('Reprise H1 : chez Marie, `planning.workdays` compte un projet emprunté avec les jours portés', () => {
  it('équipe : le 11 seulement, origine « projet » ; Claire : le 11 et le 13, origine « projet » ; l’élément sans responsable suit l’équipe portée ; jamais le 12', async () => {
    const ids = await lentWorld();
    const r = await daysAt('marie');
    expect(r.calendars).toEqual([
      { key: { kind: 'team' }, origin: 'project', off: [span('2031-03-11')] },
      { key: { kind: 'person', name: 'Claire' }, origin: 'project', off: [span('2031-03-11'), span('2031-03-13')] },
    ]);
    const rowOf = (id: string) => r.rows.find((x: { itemId: string }) => x.itemId === id);
    expect(rowOf(ids.claire)).toEqual({ itemId: ids.claire, calendar: { kind: 'person', name: 'Claire' }, assignee: 'Claire', from: '2031-03-10', to: '2031-03-14' });
    expect(rowOf(ids.nobody)).toEqual({ itemId: ids.nobody, calendar: { kind: 'team' }, assignee: null, from: '2031-03-10', to: '2031-03-14' });
    expect(JSON.stringify(r)).not.toContain('2031-03-12');
  });

  it('Marie compte comme Paul : même réponse chez l’un et chez l’autre, seule l’origine diffère (« projet » chez Marie, l’équipe et la personne chez Paul)', async () => {
    await lentWorld();
    const paul = await daysAt('paul');
    const marie = await daysAt('marie');
    const withoutOrigin = (v: unknown): string => JSON.stringify(v, (k, x) => (k === 'origin' ? undefined : x));
    expect(withoutOrigin(marie)).toBe(withoutOrigin(paul));
    expect(paul.calendars.map((c: { origin: string }) => c.origin)).toEqual(['team', 'person']);
    expect(marie.calendars.map((c: { origin: string }) => c.origin)).toEqual(['project', 'project']);
  });

  it('les écrans comptent avec les mêmes jours portés : en-tête, écart de référence et « tombe un jour non travaillé » (F3) lus par `calendarsForProject`, la règle du crochet unique', async () => {
    const ids = await lentWorld();
    const r = await daysAt('marie');
    const offOf = (key: 'team' | 'Claire') => each(r.calendars.find((c: { key: { kind: string; name?: string } }) => (key === 'team' ? c.key.kind === 'team' : c.key.name === key))!.off);
    // Ce que lit `loadCalendarsFor(compte, projet)` : un `workcal.get`, puis les calendriers du projet.
    const calendars = calendarsForProject(await call(kit.marie.app, 'workcal.get', {}), P());
    // En-tête et bandes de l'équipe : mêmes jours que la clé « équipe » du serveur.
    const header = calendarFor(null, calendars, { asOf: WIN.from });
    expect(header.origin).toBe('project');
    expect(WEEK.filter((d) => !isWorkday(header.calendar, d))).toEqual(offOf('team'));
    // Écart de référence (jours de l'équipe portée) : du 10 au 11 (fermé chez Paul) 0 ; du 11 au 12 (travaillé chez Paul, fermé chez Marie) +1 ; la semaine, +3.
    expect(workdayGap(header.calendar, '2031-03-10', '2031-03-11')).toBe(0);
    expect(workdayGap(header.calendar, '2031-03-11', '2031-03-12')).toBe(1);
    expect(workdayGap(header.calendar, '2031-03-10', '2031-03-14')).toBe(3);
    // F3 : les jours de Claire sont ceux du projet, les mêmes que sur sa barre.
    const due = dueDaysFrom({ calendars, readsPeople: true, me: 'Marie' }, '2031-03-10');
    const claire = due('Claire');
    expect(claire).toMatchObject({ ok: true, origin: 'jours du projet' });
    if (claire.ok) expect(WEEK.filter((d) => !isWorkday(claire.calendar, d))).toEqual(offOf('Claire'));
    const ctx = { def: (await call(kit.marie.app, 'projects.get', { id: P() })).method.definition, dueDays: due } as never;
    const card = (who: string | null) => ({ id: 'n1', typeKey: 'action', fields: who ? { responsable: who } : {} }) as never;
    expect(dueOffNote(ctx, card('Claire'), '2031-03-13')).toBe('Cette date tombe un jour non travaillé (jours du projet) : elle n’est pas déplacée.');
    expect(dueOffNote(ctx, card(null), '2031-03-11')).toBe('Cette date tombe un jour non travaillé (jours du projet) : elle n’est pas déplacée.');
    expect(dueOffNote(ctx, card(null), '2031-03-12')).toBe('');
    expect(r.rows.map((x: { itemId: string }) => x.itemId).sort()).toEqual([ids.claire, ids.nobody].sort());
  });

  it('un autre projet de Marie, qui n’est pas prêté, garde les jours de Marie (le 12), sans rien du prêt', async () => {
    await lentWorld();
    const mine = await call(kit.marie.app, 'projects.create', { name: 'Mien', methodKey: (await call(kit.marie.app, 'projects.get', { id: P() })).project.methodKey });
    await call(kit.marie.app, 'items.create', { projectId: mine.id, typeKey: 'action', title: 'À moi', fields: { responsable: 'Claire', debut: '2031-03-10', echeance: '2031-03-14' } });
    const r = await daysAt('marie', mine.id);
    expect(r.calendars).toEqual([{ key: { kind: 'team' }, origin: 'team', off: [span('2031-03-12')] }]);
    expect(JSON.stringify(r)).not.toContain('2031-03-11');
    expect(JSON.stringify(r)).not.toContain('2031-03-13');
  });

  it('copie illisible : le serveur refuse avec la phrase des jours non lus (jamais une erreur interne), jamais les jours de Marie ; le crochet de l’écran lève `LentCopyError`', async () => {
    await lentWorld();
    dbOf().exec(`UPDATE workcal_project_copies SET data = '{"motif":"congé"}' WHERE kind = 'person'`);
    const e = await daysAt('marie').then(
      () => null,
      (err: unknown) => err as { code?: string; message?: string; details?: { reason?: string } },
    );
    expect(e).toMatchObject({ code: 'VALIDATION', message: CARRIED_UNREADABLE, details: { reason: 'carried_unreadable' } });
    expect(JSON.stringify(e)).not.toContain('2031-03-12');
    const state = await call(kit.marie.app, 'workcal.get', {});
    expect(state.carried).toEqual([{ projectId: P(), calendar: null }]);
    expect(() => calendarsForProject(state, P())).toThrow(LentCopyError);
  });
});
