/**
 * CAL-b (D-132, D-136 Q3, Q6, Q7, Q8 ; D-64 ; D-142) — `workcal.get` et `workcal.setTeam` contre le vrai module : état de départ, écriture
 * en valeurs absolues, bornes refusées en entier (rien d'écrit, rien au Journal), retrait marqué et restaurable (jamais supprimé), Journal
 * avec les dates, table des personnes vide, lecteur serveur unique (`workcal/read.ts`). Dates écrites en dur, aucune horloge.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readCalendarOf, readWorkcal } from '../../src/backend/modules/workcal/read';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { isWorkday, workdaysLeft } from '../../src/core/domain/workdays';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const MON_FRI = { weeks: [[1, 2, 3, 4, 5].map((day) => ({ day, part: 'day' as const }))], anchor: null };
const day = (d: string) => ({ from: d, to: d, part: 'day' as const });
const empty = { rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] };

async function world(): Promise<BackendApp> {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  return a;
}
const events = (a: BackendApp) => a.requireSession().db.all<{ action: string; project_id: string | null; entity_kind: string; data: string; changes: string }>(`SELECT action, project_id, entity_kind, data, changes FROM events WHERE action LIKE 'workcal.%' ORDER BY seq`);

describe('CAL-b : workcal.get', () => {
  it('état de départ : lundi-vendredi et fériés de métropole, rien de réglé, personnes vides, aucun projet porté', async () => {
    const a = await world();
    const s = await a.call('workcal.get');
    expect(s).toEqual({
      team: { source: 'default', rhythm: null, rhythms: [], closed: [], worked: [], alsaceMoselle: false, holidaysOff: [], updatedAt: null, updatedBy: null },
      people: [],
      self: { name: expect.any(String) },
      project: null,
      withdrawn: [],
      holidaysConfirmed: true,
    });
    expect(events(a)).toEqual([]);
  });
  it('les tables existent ; celle des personnes reste vide (jusqu’à CAL-c)', async () => {
    const a = await world();
    const db = a.requireSession().db;
    for (const t of ['workcal_team', 'workcal_team_days', 'workcal_team_rhythms', 'workcal_people', 'workcal_person_days', 'workcal_person_rhythms']) expect(db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`)!.n, t).toBe(0);
    expect(db.get<{ id: string }>(`SELECT id FROM _migrations WHERE id = 'workcal.0001_init'`)).toBeDefined();
  });
});

describe('CAL-b : workcal.setTeam', () => {
  it('écrit les jours de l’équipe, les rend tels quels, et les compte : fermeture du jeudi 6, rythme, travaillé quand même, Alsace-Moselle, férié retiré', async () => {
    const a = await world();
    const set = {
      rhythm: MON_FRI,
      closed: [{ from: '2026-08-06', to: '2026-08-09', part: 'day' as const }, { from: '2026-12-24', to: '2026-12-24', part: 'pm' as const }],
      worked: [day('2026-08-15')],
      alsaceMoselle: true,
      holidaysOff: [{ year: 2026, key: 'lundi-de-pentecote' }],
    };
    const r = await a.call('workcal.setTeam', set);
    expect(r.team).toMatchObject({ ...set, source: 'team', updatedBy: 'Testeur' });
    expect(r.team.updatedAt).toEqual(expect.any(String));
    expect(await a.call('workcal.get')).toEqual(r);
    // Lecteur serveur unique : le calendrier de personne se résout depuis la base (jeudi 6 au dimanche 9 fermés → mardi 4 compte 3 ; lundi 10).
    const cal = readCalendarOf(a.requireSession().db, null).calendar;
    expect(workdaysLeft(cal, '2026-08-04', '2026-08-10')).toBe(3);
    expect(isWorkday(cal, '2026-08-15')).toBe(true);
    expect(isWorkday(cal, '2026-05-25')).toBe(true);
    expect(isWorkday(cal, '2026-12-26')).toBe(false);
    expect({ ...readWorkcal(a.requireSession().db), self: r.self }).toEqual(r);
  });
  it('Journal : une ligne avec les dates, sans projet ; une ressaisie identique n’écrit ni ne journalise rien', async () => {
    const a = await world();
    const set = { ...empty, rhythm: MON_FRI, closed: [{ from: '2026-12-24', to: '2026-12-31', part: 'day' as const }] };
    await a.call('workcal.setTeam', set);
    const [e] = events(a);
    expect(events(a)).toHaveLength(1);
    expect(e).toMatchObject({ action: 'workcal.team_set', project_id: null, entity_kind: 'workcal_team' });
    expect(JSON.parse(e!.data).summary).toMatch(/2026-12-24.*2026-12-31/);
    expect(e!.changes).toMatch(/2026-12-24/);
    await a.call('workcal.setTeam', set);
    expect(events(a)).toHaveLength(1);
  });
  it('bornes : refusé en entier, rien d’écrit, rien au Journal', async () => {
    const a = await world();
    const bad: [string, Record<string, unknown>][] = [
      ['rythme sans aucun jour', { ...empty, rhythm: { weeks: [[]], anchor: null } }],
      ['deux semaines sans ancre', { ...empty, rhythm: { weeks: [[{ day: 1, part: 'day' }], [{ day: 2, part: 'day' }]], anchor: null } }],
      ['ancre qui n’est pas un lundi', { ...empty, rhythm: { weeks: [[{ day: 1, part: 'day' }], [{ day: 2, part: 'day' }]], anchor: '2026-12-29' } }],
      ['une semaine avec une ancre', { ...empty, rhythm: { weeks: [[{ day: 1, part: 'day' }]], anchor: '2026-12-28' } }],
      ['date avant 2000', { ...empty, closed: [{ from: '1999-12-31', to: '2000-01-02', part: 'day' }] }],
      ['date après 2999', { ...empty, worked: [day('3000-01-01')] }],
      ['date impossible', { ...empty, closed: [day('2026-02-30')] }],
      ['intervalle à l’envers', { ...empty, closed: [{ from: '2026-08-10', to: '2026-08-06', part: 'day' }] }],
      ['férié inconnu', { ...empty, holidaysOff: [{ year: 2026, key: 'carnaval' }] }],
      ['férié d’Alsace-Moselle retiré sans la case', { ...empty, holidaysOff: [{ year: 2026, key: 'vendredi-saint' }] }],
      ['paramètre inconnu', { ...empty, motif: 'congé' }],
      ['motif', { ...empty, closed: [{ from: '2026-08-06', to: '2026-08-06', part: 'day', reason: 'congé' }] }],
    ];
    for (const [label, params] of bad) {
      await expect(a.call('workcal.setTeam', params as never), label).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    expect(await a.call('workcal.get')).toMatchObject({ team: { source: 'default' } });
    expect(events(a)).toEqual([]);
    expect(a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM workcal_team_days')!.n).toBe(0);
  });
  it('D-64 : une date retirée est marquée, jamais supprimée, listée comme retirée ; la ressaisir la rétablit (même ligne)', async () => {
    const a = await world();
    const db = a.requireSession().db;
    await a.call('workcal.setTeam', { ...empty, closed: [day('2026-08-06'), day('2026-08-07')], worked: [day('2026-08-08')] });
    const ids = db.all<{ id: string; from_day: string }>('SELECT id, from_day FROM workcal_team_days ORDER BY from_day').map((r) => [r.id, r.from_day]);
    expect(ids).toHaveLength(3);
    const r = await a.call('workcal.setTeam', { ...empty, closed: [day('2026-08-07')], worked: [] });
    expect(r.team.closed).toEqual([day('2026-08-07')]);
    expect(r.team.worked).toEqual([]);
    expect(r.withdrawn.map((w) => [w.scope, w.kind, w.from, w.part, w.removedBy])).toEqual([
      ['team', 'closed', '2026-08-06', 'day', 'Testeur'],
      ['team', 'worked', '2026-08-08', 'day', 'Testeur'],
    ]);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM workcal_team_days')!.n).toBe(3);
    const back = await a.call('workcal.setTeam', { ...empty, closed: [day('2026-08-06'), day('2026-08-07')], worked: [day('2026-08-08')] });
    expect(back.withdrawn).toEqual([]);
    expect(back.team.closed).toEqual([day('2026-08-06'), day('2026-08-07')]);
    expect(db.all<{ id: string; from_day: string }>('SELECT id, from_day FROM workcal_team_days ORDER BY from_day').map((x) => [x.id, x.from_day])).toEqual(ids);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM workcal_team_days WHERE removed_at IS NOT NULL')!.n).toBe(0);
  });
  it('un retour au départ (rythme `null`, rien de fermé) garde la ligne de l’équipe : la source reste « team » ; les anciennes dates restent restaurables', async () => {
    const a = await world();
    await a.call('workcal.setTeam', { ...empty, rhythm: MON_FRI, closed: [day('2026-08-06')] });
    const r = await a.call('workcal.setTeam', empty);
    expect(r.team).toMatchObject({ source: 'team', rhythm: null, closed: [] });
    expect(r.withdrawn).toHaveLength(1);
  });
});

describe('CAL-b : lecteur serveur unique', () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : /\.ts$/.test(f) ? [join(dir, f)] : []));
  it('aucune autre source du serveur ne lit une table workcal_* : tout passe par workcal/read.ts', () => {
    // Exceptions nominatives (CAL-c) : `backup/audit.ts` (libellés des genres d'événement) et `backup/anonymize.ts` avec `backup/anonymize-columns.ts` (liste des colonnes de noms,
    // sortie d'`anonymize.ts` par US-053) nomment
    // une table ou un genre sans jamais la lire.
    // CAL-i : `projectfile/select.ts` nomme la table de copie dans sa règle des fichiers (`LENT_COPY_TABLES`) sans jamais la lire.
    // FDP-08 (D-469) : `people/everything-labels.ts` donne les mots de chaque table à « Tout ce qui la concerne », qui y cherche un nom sans
    // jamais en tirer un calendrier (même cas que l'anonymisation).
    // D-532 : `team/changes/catalog.ts` range chaque table échangée entre ordinateurs ; ses lignes passent telles quelles, aucun calendrier n'en est tiré.
    // D-537 : `team/review/words.ts` donne seulement le mot montré pour chacune.
    // D-619 : `team/changes/arrival.ts` nomme le genre de l'événement ; il lit et efface par `workcal/service.ts`.
    // D-1480 : `team/changes/arrange.ts` nomme le genre de l'événement annoncé aux écrans quand des jours arrivent d'un collègue ; il n'en lit aucun.
    const naming = [join('team', 'changes', 'catalog.ts'), join('team', 'changes', 'arrange.ts'), join('team', 'changes', 'arrival.ts'), join('team', 'review', 'words.ts'), join('people', 'everything-labels.ts'), join('backup', 'audit.ts'), join('backup', 'anonymize.ts'), join('backup', 'anonymize-columns.ts'), join('projectfile', 'select.ts')];
    const offenders = files('src/backend').filter((f) => !f.includes(join('modules', 'workcal')) && !naming.some((n) => f.endsWith(n)) && /\bworkcal_(team|team_days|people|person_days|person_rhythms|project_copies)\b/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
  it('le service ne lit que par read.ts', () => {
    expect(readFileSync('src/backend/modules/workcal/service.ts', 'utf8')).toMatch(/from '\.\/read'/);
  });
});
