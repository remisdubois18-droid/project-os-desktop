/**
 * CAL-j (D-136 Q1, Q4 (a), Q5 (a), Q6 (a), D-181) — l'échéance et le retard d'un prêt, comptés en jours de travail par le **serveur** (`projectfile.relays`).
 * Deux postes (Paul, Marie), Léa quand il le faut, horloges injectées par poste, `TZ=Europe/Paris`, dates écrites en dur. Chez celui qui prête : les jours de
 * l'équipe de son poste ; chez celui qui tient le projet : les jours portés par le prêt ; jamais ceux d'une personne. L'attendu est écrit d'après les jours
 * posés par l'essai. Chaque essai est marqué « rouge attendu » (la liste compte en jours du calendrier) ou « témoin » (vert avant et après).
 *
 * Calendrier de référence (sauf mention) : jours de l'équipe de Paul lundi à vendredi, fermée le lundi 2026-08-10 ; prêt à Marie le lundi 2026-08-03 jusqu'au
 * vendredi 2026-08-07. Samedi 08, dimanche 09 et lundi 10 (fermé) : aucun jour de travail passé depuis l'échéance ; mardi 11 : 1 ; mercredi 12 : 2.
 */
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { parseProjectFileHeader } from '../../src/core/domain/project-file';
import { call, relayKit, spaceFingerprint, type RelayKit, type Station } from './f3-montage';
import { pathIn, setDay, sql, takeAt } from './f3-retour-montage';

const INITIAL_TZ = process.env.TZ;
process.env.TZ = 'Europe/Paris';
beforeAll(() => {
  process.env.TZ = 'Europe/Paris';
});
afterAll(() => {
  if (INITIAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = INITIAL_TZ;
});

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());
const P = () => kit.seed.projectId;
const span = (from: string, to = from, part: 'day' | 'am' | 'pm' = 'day') => ({ from, to, part });
const setTeam = (s: Station, closed: ReturnType<typeof span>[] = [], alsaceMoselle = false) => call(s.app, 'workcal.setTeam', { rhythm: null, closed, worked: [], alsaceMoselle, holidaysOff: [] });
const lend = (until = '2026-08-07') => call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until });
const line = async (s: Station, role: 'gave' | 'holds'): Promise<any> => (await call(s.app, 'projectfile.relays', {})).find((r: any) => r.role === role && r.state === 'open');
const dueOf = async (s: Station, role: 'gave' | 'holds'): Promise<any> => (await line(s, role)).due;
const dbOf = (s: Station) => s.app.requireSession().db;
const COPIES = 'workcal_project_copies';

/** Paul règle ses jours (fermé le lundi 10), prête à Marie jusqu'au vendredi 07, Marie reprend le même jour. */
async function lentToMarie(options: { closed?: ReturnType<typeof span>[]; until?: string; start?: string; lea?: boolean; setup?: () => Promise<void> } = {}): Promise<{ fileName: string }> {
  kit = await relayKit({ start: options.start ?? '2026-08-03T09:00:00.000Z', ...(options.lea ? { lea: true } : {}) });
  await setTeam(kit.paul, options.closed ?? [span('2026-08-10')]);
  await options.setup?.();
  const gift = await lend(options.until);
  await takeAt(pathIn(kit, gift), kit.marie);
  return gift;
}
const at = (day: string) => setDay(kit, day);

describe('CAL-j — chez celui qui prête : les jours de l’équipe de son poste', () => {
  it('fin vendredi 07, équipe fermée le lundi 10 : samedi, dimanche, lundi « En retard » ; mardi 1 ; mercredi 2 [rouge attendu : jours du calendrier]', async () => {
    await lentToMarie();
    for (const [day, text, days] of [
      ['2026-08-08', 'En retard', 0],
      ['2026-08-09', 'En retard', 0],
      ['2026-08-10', 'En retard', 0],
      ['2026-08-11', 'En retard de 1 jour de travail (jours de l’équipe)', 1],
      ['2026-08-12', 'En retard de 2 jours de travail (jours de l’équipe)', 2],
    ] as const) {
      at(day);
      expect(await dueOf(kit.paul, 'gave'), day).toMatchObject({ state: 'overdue', days, counted: 'workdays', text });
    }
  });

  it('Paul sans réglage : lundi 10 → « En retard de 1 jour de travail (lundi à vendredi hors fériés, jours de départ) » [rouge attendu]', async () => {
    kit = await relayKit({ start: '2026-08-03T09:00:00.000Z' });
    await lend();
    at('2026-08-10');
    expect((await dueOf(kit.paul, 'gave')).text).toBe('En retard de 1 jour de travail (lundi à vendredi hors fériés, jours de départ)');
  });

  it('Alsace-Moselle : fin mardi 2030-12-24, vu le vendredi 27 → 1 chez Paul, 1 chez Marie avec la copie ; 2 avec les seuls jours de Marie [rouge attendu]', async () => {
    kit = await relayKit({ start: '2030-12-20T09:00:00.000Z' });
    await setTeam(kit.paul, [], true);
    await setTeam(kit.marie, [], false);
    const gift = await lend('2030-12-24');
    await takeAt(pathIn(kit, gift), kit.marie);
    at('2030-12-27');
    expect(await dueOf(kit.paul, 'gave')).toMatchObject({ state: 'overdue', days: 1, counted: 'workdays' });
    expect(await dueOf(kit.marie, 'holds')).toMatchObject({ state: 'overdue', days: 1, counted: 'workdays', text: 'En retard de 1 jour de travail (jours du projet)' });
  });
});

describe('CAL-j — chez celui qui tient le projet : les jours portés par le prêt (Q5 (a))', () => {
  it('copie lisible : mêmes nombres que Paul, « (jours du projet) » ; les jours de Marie (sans fermeture) donneraient 2 le mardi 11 [rouge attendu]', async () => {
    await lentToMarie();
    for (const [day, text, days] of [
      ['2026-08-10', 'En retard', 0],
      ['2026-08-11', 'En retard de 1 jour de travail (jours du projet)', 1],
      ['2026-08-12', 'En retard de 2 jours de travail (jours du projet)', 2],
    ] as const) {
      at(day);
      expect(await dueOf(kit.marie, 'holds'), day).toMatchObject({ state: 'overdue', days, counted: 'workdays', text });
    }
  });

  it('noms : un prêt ne compte jamais avec les jours d’une personne (Paul et Marie nommés et absents le mardi 11, la copie les porte) [rouge attendu]', async () => {
    await lentToMarie({
      setup: async () => {
        for (const name of ['Paul', 'Marie']) {
          await call(kit.paul.app, 'items.create', { projectId: P(), typeKey: 'action', title: `Tâche de ${name}`, fields: { responsable: name, debut: '2026-08-03', echeance: '2026-08-14', charge: 5 } });
          await call(kit.paul.app, 'workcal.setPerson', { account: null, name, rhythms: [], off: [span('2026-08-11')], worked: [] });
        }
      },
    });
    expect(sql(kit.paul, `SELECT name FROM ${COPIES} WHERE kind = 'person' ORDER BY name`).map((r: any) => r.name)).toEqual(['Marie', 'Paul']);
    at('2026-08-11');
    expect((await dueOf(kit.paul, 'gave')).text).toBe('En retard de 1 jour de travail (jours de l’équipe)');
    expect((await dueOf(kit.marie, 'holds')).text).toBe('En retard de 1 jour de travail (jours du projet)');
  });

  it('Marie a noté ses propres jours (absente le mardi 11) : rien ne change pour ce prêt, « y compris pour l’échéance du prêt » [rouge attendu]', async () => {
    await lentToMarie();
    await call(kit.marie.app, 'workcal.setPerson', { account: null, name: 'Marie', rhythms: [], off: [span('2026-08-11')], worked: [] });
    at('2026-08-11');
    expect((await dueOf(kit.marie, 'holds')).text).toBe('En retard de 1 jour de travail (jours du projet)');
  });

  it('instantané : Paul ferme aussi le mardi 11 après le prêt ; mercredi 12 → 1 chez Paul, 2 chez Marie (la copie date du prêt) [rouge attendu]', async () => {
    await lentToMarie();
    await setTeam(kit.paul, [span('2026-08-10'), span('2026-08-11')]);
    at('2026-08-12');
    expect((await dueOf(kit.paul, 'gave')).days).toBe(1);
    expect((await dueOf(kit.marie, 'holds')).days).toBe(2);
  });

  it('copie illisible (forgée) : jours du calendrier, la phrase le dit, aucune exception ; `workdays: unreadable` inchangé [rouge attendu]', async () => {
    await lentToMarie();
    dbOf(kit.marie).exec(`UPDATE ${COPIES} SET data = '{"motif":"congé"}' WHERE kind = 'team'`);
    at('2026-08-11');
    const row = await line(kit.marie, 'holds');
    expect(row.due).toMatchObject({ state: 'overdue', days: 4, counted: 'calendar', text: 'En retard de 4 jours (jours du calendrier)' });
    expect(row.workdays).toBe('unreadable');
  });

  it('prêt d’avant la mise à jour (copie retirée en base) : jours de l’équipe du poste de Marie, jamais ceux d’une personne : lundi 10 → 1, mardi 11 → 2 [rouge attendu]', async () => {
    await lentToMarie({
      setup: async () => {
        await setTeam(kit.marie);
        for (const name of ['Marie', 'Paul']) await call(kit.marie.app, 'workcal.setPerson', { account: null, name, rhythms: [], off: [span('2026-08-11')], worked: [] });
      },
    });
    dbOf(kit.marie).exec(`DELETE FROM ${COPIES}`);
    at('2026-08-10');
    expect((await dueOf(kit.marie, 'holds')).text).toBe('En retard de 1 jour de travail (jours de l’équipe)');
    at('2026-08-11');
    expect((await dueOf(kit.marie, 'holds')).text).toBe('En retard de 2 jours de travail (jours de l’équipe)');
  });
});

describe('CAL-j — la date n’est jamais déplacée', () => {
  it('date de fin un samedi : acceptée telle quelle, `until_date` et `until` de l’offre valent 2026-08-08 [témoin : vert avant et après]', async () => {
    const gift = await lentToMarie({ closed: [], until: '2026-08-08' });
    expect(sql(kit.paul, 'SELECT until_date FROM project_relays')[0]).toMatchObject({ until_date: '2026-08-08' });
    const header = parseProjectFileHeader(readFileSync(pathIn(kit, gift)));
    if (!header.ok) throw new Error('en-tête illisible');
    expect((header.header.relay as { until: string }).until).toBe('2026-08-08');
  });

  it('… et la liste dit « tombe un jour non travaillé » chez Paul et chez Marie [rouge attendu]', async () => {
    await lentToMarie({ closed: [], until: '2026-08-08' });
    at('2026-08-07');
    expect((await dueOf(kit.paul, 'gave')).text).toBe('À rendre le 08/08/2026 : tombe un jour non travaillé (jours de l’équipe)');
    expect((await dueOf(kit.marie, 'holds')).text).toBe('À rendre le 08/08/2026 : tombe un jour non travaillé (jours du projet)');
    at('2026-08-08');
    expect((await dueOf(kit.paul, 'gave')).text).toBe('À rendre aujourd’hui : tombe un jour non travaillé (jours de l’équipe)');
  });

  it('Prolonger : Marie prolonge au jeudi 2026-08-13 le mardi 11 → upcoming, 2, jours de travail, « À rendre le 13/08/2026 » ; la ligne de Paul garde sa date et dit le retard [rouge attendu]', async () => {
    await lentToMarie();
    at('2026-08-11');
    await call(kit.marie.app, 'projectfile.extend', { projectId: P(), until: '2026-08-13' });
    expect(await dueOf(kit.marie, 'holds')).toMatchObject({ state: 'upcoming', days: 2, counted: 'workdays', text: 'À rendre le 13/08/2026' });
    const paul = await line(kit.paul, 'gave');
    expect(paul.until).toBe('2026-08-07');
    expect(paul.due.text).toBe('En retard de 1 jour de travail (jours de l’équipe)');
  });
});

describe('CAL-j — ce qui n’a pas d’échéance, bornes, forme de la réponse', () => {
  it('reprise sans accord par Léa (prêt adressé à Marie, motif) : aucune échéance chez Léa [témoin : vert avant et après]', async () => {
    kit = await relayKit({ start: '2026-08-03T09:00:00.000Z', lea: true });
    const gift = await lend();
    await takeAt(pathIn(kit, gift), kit.lea!, 'Marie est absente');
    at('2026-08-11');
    const leas = (await call(kit.lea!.app, 'projectfile.relays', {})) as any[];
    expect(leas[0].due.state).toBe('none');
  });

  it('« Rendre » ferme la ligne de Marie : aucune échéance [témoin : vert avant et après]', async () => {
    await lentToMarie();
    at('2026-08-11');
    await call(kit.marie.app, 'projectfile.handBack', { projectId: P(), plain: true });
    const marie = ((await call(kit.marie.app, 'projectfile.relays', {})) as any[]).find((r) => r.role === 'holds');
    expect(marie).toMatchObject({ state: 'closed' });
    expect(marie.due.state).toBe('none');
  });

  it('bornes : `until_date` de Paul forcé en base à 3026-08-10 puis à 1999-12-30 : aucune exception, jours du calendrier, les autres lignes jugées [rouge attendu : counted]', async () => {
    kit = await relayKit({ start: '2026-08-03T09:00:00.000Z' });
    await lend();
    await call(kit.paul.app, 'projectfile.reclaim', { projectId: P(), motive: 'Je reprends la main' });
    await lend();
    const force = (d: string) => dbOf(kit.paul).exec(`UPDATE project_relays SET until_date = '${d}' WHERE state = 'open'`);
    force('3026-08-10');
    let list = (await call(kit.paul.app, 'projectfile.relays', {})) as any[];
    expect(list.find((r) => r.state === 'open').due).toMatchObject({ state: 'later', counted: 'calendar', text: 'À rendre le 10/08/3026' });
    expect(list.find((r) => r.state === 'closed').due.state).toBe('none');
    force('1999-12-30');
    at('2026-08-11');
    list = (await call(kit.paul.app, 'projectfile.relays', {})) as any[];
    expect(list.find((r) => r.state === 'open').due).toMatchObject({ state: 'overdue', counted: 'calendar' });
  });

  it('forme de la réponse : les clés de `due` sont incluses dans { state, days, text, counted } (jamais off ni origin) et aucune date de la copie ne sort [la première partie est rouge sans `counted`]', async () => {
    await lentToMarie({ closed: [span('2026-08-18')], until: '2026-08-14' });
    at('2026-08-20');
    for (const s of [kit.paul, kit.marie]) {
      const list = (await call(s.app, 'projectfile.relays', {})) as any[];
      for (const r of list) {
        for (const k of Object.keys(r.due)) expect(['state', 'days', 'text', 'counted'], k).toContain(k);
      }
      const open = list.find((r) => r.state === 'open');
      expect(open.due.counted).toBe('workdays');
      expect(JSON.stringify(list)).not.toContain('2026-08-18');
    }
  });

  it('lire n’écrit rien : aucun événement de plus, empreinte de la base identique après trois appels [témoin : vert avant et après]', async () => {
    await lentToMarie();
    at('2026-08-11');
    const before = [spaceFingerprint(dbOf(kit.paul)), sql(kit.paul, 'SELECT count(*) AS n FROM events')[0].n];
    for (let i = 0; i < 3; i++) await call(kit.paul.app, 'projectfile.relays', {});
    expect([spaceFingerprint(dbOf(kit.paul)), sql(kit.paul, 'SELECT count(*) AS n FROM events')[0].n]).toEqual(before);
  });

  it('garde de F3B : une écriture de Paul le lundi 10 donne overdueDays 3 (jours du calendrier, inchangé) [témoin : vert avant et après]', async () => {
    kit = await relayKit({ start: '2026-08-03T09:00:00.000Z' });
    await setTeam(kit.paul, [span('2026-08-10')]);
    await lend();
    at('2026-08-10');
    const item = await call(kit.paul.app, 'items.get', { id: kit.seed.items.a1 });
    const err: any = await call(kit.paul.app, 'items.update', { id: kit.seed.items.a1, rev: item.rev, title: 'Lundi' }).then(
      () => null,
      (e) => e,
    );
    expect(err?.details).toMatchObject({ reason: 'lent_confirmation_required', overdueDays: 3 });
  });
});
