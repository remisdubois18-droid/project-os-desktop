/**
 * CAL-k (D-172, D-136 Q3 et Q8, D-64) — rythme de travail de l'équipe daté, de bout en bout côté serveur : l'administrateur pose un rythme à
 * partir d'une date envoyée par l'écran (jamais calculée par le serveur) ; le passé garde l'ancien (Q3) ; `workcal.setTeam` sans `rhythms` garde
 * son sens (rythme de base, liste inchangée) ; refus pour un autre compte ; Journal avec les dates ; retrait gardé « retiré » et rétabli ;
 * deux postes et rejeu (la date reçue est prise telle quelle) ; poste sans `workcal.0003`. Dates écrites en dur ; aucune horloge lue.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { workcalMigrations } from '../../src/backend/modules/workcal/migrations';
import { workcalModule } from '../../src/backend/modules/workcal';
import { readCalendarOf } from '../../src/backend/modules/workcal/read';
import { countWorkdays, isWorkday } from '../../src/core/domain/workdays';
import { testEnv, type TestEnv } from '../helpers/backend';

const rh = (days: number[]) => ({ weeks: [days.map((day) => ({ day, part: 'day' as const }))], anchor: null });
const MON_FRI = rh([1, 2, 3, 4, 5]);
const MON_THU = rh([1, 2, 3, 4]);
const MON_WED = rh([1, 2, 3]);
const base = { rhythm: MON_FRI, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] };

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

async function solo() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'solo'), name: 'Seul' });
  return a;
}
const events = (a: BackendApp) => a.requireSession().db.all<{ action: string; project_id: string | null; data: string; changes: string }>(`SELECT action, project_id, data, changes FROM events WHERE action LIKE 'workcal.%' ORDER BY seq`);
const rhythmRows = (a: BackendApp) => a.requireSession().db.all<{ id: string; from_day: string; rhythm: string | null; removed_at: string | null }>('SELECT id, from_day, rhythm, removed_at FROM workcal_team_rhythms ORDER BY from_day');
const count = (a: BackendApp, from: string, to: string, name: string | null = null) => countWorkdays(readCalendarOf(a.requireSession().db, name).calendar, from, to);

describe('CAL-k : l’administrateur pose un rythme daté', () => {
  it('lundi-vendredi puis lundi-jeudi le 2031-09-08 : la semaine d’avant garde ses 5 jours, celle d’après en a 4 (Q3)', async () => {
    const a = await solo();
    const state = await a.call('workcal.setTeam', { ...base, rhythms: [{ from: '2031-09-08', rhythm: MON_THU }] });
    expect(state.team.rhythm).toEqual({ ...MON_FRI, anchor: null });
    expect(state.team.rhythms).toEqual([{ from: '2031-09-08', rhythm: MON_THU }]);
    expect(count(a, '2031-09-01', '2031-09-07')).toBe(5);
    expect(count(a, '2031-09-08', '2031-09-14')).toBe(4);
    expect(count(a, '2031-09-01', '2031-09-14')).toBe(9);
    expect((await a.call('workcal.get')).team.rhythms).toEqual([{ from: '2031-09-08', rhythm: MON_THU }]);
  });
  it('une personne sans rythme propre suit l’équipe jour par jour ; une personne à rythme propre non', async () => {
    const a = await solo();
    await a.call('workcal.setTeam', { ...base, rhythms: [{ from: '2031-09-08', rhythm: MON_THU }] });
    await a.call('workcal.setPerson', { account: null, name: 'Paul', rhythms: [], off: [], worked: [] });
    await a.call('workcal.setPerson', { account: null, name: 'Léa', rhythms: [{ from: '2031-01-06', rhythm: MON_WED }], off: [], worked: [] });
    expect(count(a, '2031-09-01', '2031-09-14', 'Paul')).toBe(9);
    expect(count(a, '2031-09-01', '2031-09-14', 'Léa')).toBe(6);
  });
  it('un rythme sans changement de date : `rhythms` vide, `rhythm` seul (état de départ)', async () => {
    const a = await solo();
    expect((await a.call('workcal.get')).team.rhythms ?? []).toEqual([]);
    const state = await a.call('workcal.setTeam', { ...base, rhythms: [] });
    expect(state.team.rhythms).toEqual([]);
  });
});

describe('CAL-k : `workcal.setTeam` sans `rhythms` garde son sens', () => {
  it('absent : la liste ne change pas ; `rhythm` règle le rythme de base comme avant', async () => {
    const a = await solo();
    await a.call('workcal.setTeam', { ...base, rhythms: [{ from: '2031-09-08', rhythm: MON_THU }] });
    const state = await a.call('workcal.setTeam', { ...base, rhythm: MON_WED, closed: [{ from: '2031-12-24', to: '2031-12-24', part: 'day' }] });
    expect(state.team.rhythm).toEqual(MON_WED);
    expect(state.team.rhythms).toEqual([{ from: '2031-09-08', rhythm: MON_THU }]);
    expect(count(a, '2031-09-01', '2031-09-07')).toBe(3); // avant la date : le rythme de base (lundi-mercredi)
    expect(count(a, '2031-09-08', '2031-09-14')).toBe(4); // depuis la date : lundi-jeudi
    expect(rhythmRows(a).filter((r) => r.removed_at !== null)).toEqual([]);
  });
  it('un état sans aucune période, posé sans `rhythms`, ne crée aucune ligne de rythme daté', async () => {
    const a = await solo();
    await a.call('workcal.setTeam', { ...base, rhythm: MON_THU });
    expect(rhythmRows(a)).toEqual([]);
    expect(count(a, '2031-09-01', '2031-09-14')).toBe(8);
  });
});

describe('CAL-k : retrait gardé et rétabli (D-64), changement, refus', () => {
  it('retirer la liste marque la ligne « retirée » (gardée) ; ressaisir la même date la rétablit', async () => {
    const a = await solo();
    const one = [{ from: '2031-09-08', rhythm: MON_THU }];
    await a.call('workcal.setTeam', { ...base, rhythms: one });
    const removed = await a.call('workcal.setTeam', { ...base, rhythms: [] });
    expect(removed.team.rhythms).toEqual([]);
    expect(removed.withdrawn).toEqual([expect.objectContaining({ scope: 'team', person: null, kind: 'rhythm', from: '2031-09-08' })]);
    expect(rhythmRows(a).map((r) => r.removed_at !== null)).toEqual([true]);
    expect(count(a, '2031-09-08', '2031-09-14')).toBe(5);
    const back = await a.call('workcal.setTeam', { ...base, rhythms: one });
    expect(back.team.rhythms).toEqual(one);
    expect(back.withdrawn).toEqual([]);
    expect(rhythmRows(a)).toHaveLength(1);
    expect(count(a, '2031-09-08', '2031-09-14')).toBe(4);
  });
  it('changer le rythme d’une date existante le remplace sur la même ligne', async () => {
    const a = await solo();
    await a.call('workcal.setTeam', { ...base, rhythms: [{ from: '2031-09-08', rhythm: MON_THU }] });
    await a.call('workcal.setTeam', { ...base, rhythms: [{ from: '2031-09-08', rhythm: MON_WED }] });
    expect(rhythmRows(a)).toHaveLength(1);
    expect(count(a, '2031-09-08', '2031-09-14')).toBe(3);
  });
  it('une date passée est permise comme pour une personne (correction) ; une période `rhythm: null` est lundi à vendredi', async () => {
    const a = await solo();
    const state = await a.call('workcal.setTeam', { ...base, rhythm: MON_WED, rhythms: [{ from: '2020-01-06', rhythm: MON_THU }, { from: '2031-09-08', rhythm: null }] });
    expect(state.team.rhythms!.map((r) => r.from)).toEqual(['2020-01-06', '2031-09-08']);
    expect(isWorkday(readCalendarOf(a.requireSession().db, null).calendar, '2031-09-12')).toBe(true);
  });
  it('valeur impossible : refusée en entier, rien d’écrit (date hors 2000 à 2999, date répétée, rythme vide, deux semaines sans ancre)', async () => {
    const a = await solo();
    for (const rhythms of [
      [{ from: '1999-12-31', rhythm: MON_THU }],
      [{ from: '3000-01-01', rhythm: MON_THU }],
      [{ from: '2031-09-08', rhythm: MON_THU }, { from: '2031-09-08', rhythm: MON_WED }],
      [{ from: '2031-09-08', rhythm: { weeks: [[]], anchor: null } }],
      [{ from: '2031-09-08', rhythm: { weeks: [[{ day: 1, part: 'day' as const }], [{ day: 2, part: 'day' as const }]], anchor: null } }],
      [{ from: '2031-02-30', rhythm: MON_THU }],
    ]) {
      await expect(a.call('workcal.setTeam', { ...base, closed: [{ from: '2031-10-01', to: '2031-10-01', part: 'day' }], rhythms })).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    expect(rhythmRows(a)).toEqual([]);
    expect(a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM workcal_team')!.n).toBe(0);
    expect(events(a)).toEqual([]);
  });
  it('le contrat reste strict : un champ inconnu est refusé', async () => {
    const a = await solo();
    await expect(a.call('workcal.setTeam', { ...base, rhythms: [], extra: 1 } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(a.call('workcal.setTeam', { ...base, rhythms: [{ from: '2031-09-08', rhythm: MON_THU, extra: 1 }] } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('CAL-k : droit (Q8) et Journal avec les dates', () => {
  it('Journal : une ligne avec la date du rythme, sans projet ; une ressaisie identique n’écrit ni ne journalise rien', async () => {
    const a = await solo();
    await a.call('workcal.setTeam', { ...base, rhythms: [{ from: '2031-09-08', rhythm: MON_THU }] });
    const [e] = events(a);
    expect(events(a)).toHaveLength(1);
    expect(e).toMatchObject({ action: 'workcal.team_set', project_id: null });
    expect(JSON.parse(e!.data).summary).toContain('à partir du 2031-09-08');
    expect(JSON.parse(e!.data).summary).toContain('lundi, mardi, mercredi, jeudi');
    expect(JSON.parse(e!.changes)).toContainEqual(expect.objectContaining({ field: 'rhythms', before: [], after: [expect.stringContaining('2031-09-08')] }));
    await a.call('workcal.setTeam', { ...base, rhythms: [{ from: '2031-09-08', rhythm: MON_THU }] });
    expect(events(a)).toHaveLength(1);
    await a.call('workcal.setTeam', { ...base, rhythms: [] });
    const retired = events(a)[1]!;
    expect(JSON.parse(retired.data).summary).toContain('2031-09-08');
    expect(JSON.parse(retired.changes)).toEqual([expect.objectContaining({ field: 'rhythms', after: [] })]);
  });
});

describe('CAL-k : stockage et migration', () => {
  it('migration `workcal.0003_team_rhythms` : une table répliquée de portée espace, `id` d’une seule colonne, créée vide', async () => {
    expect(workcalMigrations.map((m) => m.id)).toEqual(['workcal.0001_init', 'workcal.0002_person_accounts_rhythms', 'workcal.0003_team_rhythms', 'workcal.0004_project_copies', 'workcal.0005_leave_requests', 'workcal.0006_drop_leave_requests', 'workcal.0007_project_days']); // 0005 : BAO-27 (D3) ; 0006 : retrait (D-313)
    expect([...(workcalModule.replication?.replicatedTables ?? [])]).toContain('workcal_team_rhythms');
    expect(workcalModule.tableScopes).toMatchObject({ workcal_team_rhythms: { kind: 'workspace' } });
    const db = new SqliteDb(':memory:');
    try {
      for (const m of BACKEND_MODULES) for (const mig of m.migrations) mig.up(db);
      const cols = db.all<{ name: string; pk: number }>('PRAGMA table_info(workcal_team_rhythms)');
      expect(cols.filter((c) => c.pk > 0).map((c) => c.name)).toEqual(['id']);
      expect(cols.map((c) => c.name)).toEqual(expect.arrayContaining(['from_day', 'rhythm', 'removed_at', 'removed_by', 'updated_at', 'updated_by']));
      expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM workcal_team_rhythms')!.n).toBe(0);
    } finally {
      db.close();
    }
  });
});
