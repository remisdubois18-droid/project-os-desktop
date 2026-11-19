/**
 * BAO-27 étapes 2 à 5 (D-259, « Sans motif, sur un poste ») — demande d'absence et validation entre les comptes d'un même poste, en espace
 * d'équipe simulé. Demander (pour soi, dates et partie de journée), retirer, valider ou refuser (un autre compte : Administrateur ou
 * responsable (N+1) direct, droit relu à chaque appel), inscrire (par l'ordinaire `workcal.setPerson`, inchangée). Une demande ne change aucun
 * calcul tant que l'absence n'est pas inscrite. Confidentialité par le service seul : aucun préréglage ne lit les demandes d'autrui.
 * Aucun événement de demande dans `events`. Dates écrites en dur.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { readCalendarOf } from '../../src/backend/modules/workcal/read';
import { LEAVE_FORBIDDEN, LEAVE_OWN_DECISION } from '../../src/backend/modules/workcal/leave';
import { ACCESS_PRESETS } from '../../src/core/access/presets';
import type { WorkcalLeave, WorkcalPart } from '../../src/core/contracts/api/workcal';
import { LEAVE_LIST_MAX, LEAVE_PENDING_MAX, leaveRecordBlocked, recordParamsWithLeave } from '../../src/core/domain/leave';
import { isWorkday } from '../../src/core/domain/workdays';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const span = (from: string, to: string = from, part: WorkcalPart = 'day') => ({ from, to, part });
/** Semaine du lundi 10 au vendredi 14 mars 2031 : la demande de Marie. */
const WEEK = span('2031-03-10', '2031-03-14');
const clock = { at: Date.parse('2026-11-19T09:00:00.000Z') };

interface World {
  a: BackendApp;
  alpha: string;
  marc: { id: string };
  marie: { id: string };
  paul: { id: string };
  remi: { id: string };
  zoe: { id: string };
}

/** Marc et Paul : Administrateurs. Rémi : responsable (N+1) de Marie, sans administration. Marie, Zoé, Rémi : lecture d'un projet. */
async function team(): Promise<World> {
  env = testEnv();
  clock.at = Date.parse('2026-11-19T09:00:00.000Z');
  const a = env.makeApp({ clock: () => new Date(clock.at) });
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  const marc = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const marie = await a.call('access.createAccount', { name: 'Marie' });
  const paul = await a.call('access.createAccount', { name: 'Paul' });
  const remi = await a.call('access.createAccount', { name: 'Rémi' });
  const zoe = await a.call('access.createAccount', { name: 'Zoé' });
  const admin = await a.call('access.createRole', { name: 'Administration', permissions: [{ grant: { kind: 'all' }, scope: { kind: 'workspace' } }] });
  const ro = await a.call('access.createRole', { name: 'Un projet', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: alpha } }] });
  await a.call('access.assign', { accountId: paul.id, roleId: admin.id, scope: { kind: 'workspace' } });
  for (const acc of [marie, remi, zoe]) await a.call('access.assign', { accountId: acc.id, roleId: ro.id, scope: { kind: 'project', projectId: alpha } });
  await a.call('access.updateAccount', { id: marie.id, rev: marie.rev, managerId: remi.id });
  return { a, alpha, marc, marie, paul, remi, zoe };
}
const as = (a: BackendApp, id: string) => a.call('access.selectAccount', { accountId: id });
const leaves = async (a: BackendApp): Promise<WorkcalLeave[]> => (await a.call('workcal.leaves')).requests;
const table = (a: BackendApp) => a.requireSession().db.all<Record<string, unknown>>('SELECT * FROM workcal_leave_requests ORDER BY created_at, id');
/** Événements hors « compte choisi sur ce poste » (le changement de compte de l'essai lui-même). */
const NOT_SELECTION = `action <> 'access.account_selected'`;
const eventCount = (a: BackendApp) => a.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE ${NOT_SELECTION}`)!.n;
const ask = async (w: World, s = WEEK): Promise<WorkcalLeave> => {
  await as(w.a, w.marie.id);
  const all = (await w.a.call('workcal.leaveRequest', s)).requests;
  return all.find((r) => r.from === s.from && r.to === s.to && r.part === s.part && r.status === 'pending')!;
};
/** Inscrit l'absence comme l'écran : relit l'état, ajoute l'absence, appelle l'ordinaire `workcal.setPerson`. */
const record = async (w: World, accountId: string, s = WEEK) => {
  const state = await w.a.call('workcal.get');
  return w.a.call('workcal.setPerson', recordParamsWithLeave(accountId, state.people.find((p) => p.account === accountId) ?? null, s));
};

/** Ce que les calculs lisent : `workcal.get` (personnes), le calendrier résolu de Marie, et la capacité de la semaine dans la charge. */
async function calculs(w: World) {
  await as(w.a, w.marc.id);
  const state = await w.a.call('workcal.get');
  const load = (await w.a.call('finance.workload', { projectId: w.alpha })).resources.find((r) => r.resource === 'Marie')!;
  return {
    people: state.people,
    withdrawn: state.withdrawn,
    mondayWorked: isWorkday(readCalendarOf(w.a.requireSession().db, 'Marie').calendar, '2031-03-10'),
    cells: load.cells.map((c) => [c.period, c.load, c.capacity ?? null]),
    days: load.days,
  };
}

describe('BAO-27 étape 2 : demander', () => {
  it('une personne demande pour elle-même : dates et partie de journée ; elle la lit, avec qui et quand ; la table ne garde que des identifiants et des dates', async () => {
    const w = await team();
    const r = await ask(w, span('2031-03-10', '2031-03-12', 'am'));
    expect(r).toMatchObject({ account: w.marie.id, accountName: 'Marie', from: '2031-03-10', to: '2031-03-12', part: 'am', status: 'pending', recorded: false, decidedBy: null, decidedByName: null, decidedAt: null, rev: 1, mine: true, canDecide: false });
    expect(r.createdAt).toBe('2026-11-19T09:00:00.000Z');
    expect(await w.a.call('workcal.leaves')).toMatchObject({ team: true, accountId: w.marie.id, admin: false, hasManager: true });
    expect(table(w.a)).toEqual([expect.objectContaining({ account: w.marie.id, created_by: w.marie.id, updated_by: w.marie.id, status: 'pending', decided_by: null })]);
    expect(JSON.stringify(table(w.a))).not.toContain('Marie');
  }, 60_000);

  it('personne ne demande pour un autre : le contrat refuse un compte ou un nom, et tout champ de motif', async () => {
    const w = await team();
    await as(w.a, w.paul.id);
    for (const extra of [{ account: w.marie.id }, { name: 'Marie' }, { reason: 'x' }, { comment: 'x' }, { note: 'x' }]) {
      await expect(w.a.call('workcal.leaveRequest', { ...WEEK, ...extra } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    expect(table(w.a)).toEqual([]);
  }, 60_000);

  it('demande impossible ou répétée : refusée en entier, rien d’écrit', async () => {
    const w = await team();
    await as(w.a, w.marie.id);
    for (const bad of [span('2031-03-14', '2031-03-10'), span('1999-12-31'), span('2031-02-30'), span('3000-01-01')]) await expect(w.a.call('workcal.leaveRequest', bad)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(table(w.a)).toEqual([]);
    await w.a.call('workcal.leaveRequest', WEEK);
    await expect(w.a.call('workcal.leaveRequest', WEEK)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('déjà une demande en attente') });
    // La même semaine, le matin seulement, est une autre demande.
    await w.a.call('workcal.leaveRequest', { ...WEEK, part: 'am' });
    expect(table(w.a)).toHaveLength(2);
  }, 60_000);

  it('borne technique : pas plus de demandes en attente que la limite', async () => {
    const w = await team();
    await as(w.a, w.marie.id);
    const db = w.a.requireSession().db;
    for (let i = 0; i < LEAVE_PENDING_MAX; i++) {
      const d = `2031-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`;
      db.run(`INSERT INTO workcal_leave_requests (id, account, from_day, to_day, part, status, rev, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, 'day', 'pending', 1, ?, ?, ?, ?)`, `d-${i}`, w.marie.id, d, d, '2026-11-19T09:00:00.000Z', w.marie.id, '2026-11-19T09:00:00.000Z', w.marie.id);
    }
    await expect(w.a.call('workcal.leaveRequest', span('2032-01-05'))).rejects.toMatchObject({ code: 'VALIDATION' });
  }, 60_000);

  it('espace individuel : ni demande ni validation, rien ne change', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'solo'), name: 'Seul' });
    expect(await a.call('workcal.leaves')).toEqual({ team: false, accountId: null, admin: false, hasManager: false, requests: [] });
    await expect(a.call('workcal.leaveRequest', WEEK)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('espace d’équipe') });
    await expect(a.call('workcal.leaveDecide', { id: 'x', rev: 1, decision: 'approve' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(a.call('workcal.leaveWithdraw', { id: 'x', rev: 1 })).rejects.toMatchObject({ code: 'VALIDATION' });
    // La seule personne écrit toujours ses jours directement.
    await a.call('workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [WEEK], worked: [] });
  }, 60_000);

  it('équipe sans compte choisi : aucune lecture ni demande', async () => {
    const w = await team();
    await ask(w);
    const b = env!.makeApp({ settingsDir: join(env!.root, 'autre-poste') });
    w.a.dispose();
    await b.call('workspace.open', { directory: join(env!.workspacesDir, 'ws') });
    for (const call of [() => b.call('workcal.leaves'), () => b.call('workcal.leaveRequest', WEEK)]) await expect(call()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 60_000);
});

describe('BAO-27 étapes 2 à 4 : une demande ne change aucun calcul tant que l’absence n’est pas inscrite', () => {
  it('en attente, retirée, refusée, validée mais pas inscrite : `workcal.get`, le calendrier de Marie et la charge sont exactement ceux d’avant ; inscrite : ils changent', async () => {
    const w = await team();
    await w.a.call('items.create', { projectId: w.alpha, typeKey: 'action', title: 'Recette', fields: { responsable: 'Marie', charge: 2, echeance: '2031-03-12' } });
    await w.a.call('finance.setCapacity', { projectId: w.alpha, resource: 'Marie', capacity: 5 });
    const before = await calculs(w);
    expect(before.mondayWorked).toBe(true);
    expect(before.people).toEqual([]);

    // En attente.
    const pending = await ask(w);
    expect(await calculs(w)).toEqual(before);
    // Retirée.
    await as(w.a, w.marie.id);
    await w.a.call('workcal.leaveWithdraw', { id: pending.id, rev: pending.rev });
    expect(await calculs(w)).toEqual(before);
    // Refusée.
    const second = await ask(w);
    await as(w.a, w.paul.id);
    await w.a.call('workcal.leaveDecide', { id: second.id, rev: second.rev, decision: 'refuse' });
    expect(await calculs(w)).toEqual(before);
    // Validée par le responsable (non administrateur), pas encore inscrite.
    const third = await ask(w);
    await as(w.a, w.remi.id);
    const decided = (await w.a.call('workcal.leaveDecide', { id: third.id, rev: third.rev, decision: 'approve' })).requests.find((r) => r.id === third.id)!;
    expect(decided).toMatchObject({ status: 'approved', recorded: false });
    expect(await calculs(w)).toEqual(before);
    // La table des jours n'a toujours aucune ligne : la décision n'écrit aucun jour.
    expect(w.a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM workcal_person_days')!.n).toBe(0);

    // Inscrite par Marie : les calculs changent, comme pour une absence saisie directement.
    await as(w.a, w.marie.id);
    await record(w, w.marie.id);
    const after = await calculs(w);
    expect(after.mondayWorked).toBe(false);
    expect(after.people).toEqual([expect.objectContaining({ account: w.marie.id, off: [WEEK] })]);
    expect(after.days).toEqual({ origin: 'person', person: 'Marie' });
    expect(after.cells).not.toEqual(before.cells);
  }, 120_000);
});

describe('BAO-27 étapes 3 et 4 : valider ou refuser, puis inscrire', () => {
  it('l’Administrateur valide puis inscrit dans la foulée : la demande devient « inscrite », calculé en relisant les jours ; retirer l’absence la remet « à inscrire »', async () => {
    const w = await team();
    const r = await ask(w);
    await as(w.a, w.paul.id);
    const seen = await leaves(w.a);
    expect(seen).toEqual([expect.objectContaining({ id: r.id, accountName: 'Marie', mine: false, canDecide: true, status: 'pending' })]);
    expect(await w.a.call('workcal.leaves')).toMatchObject({ admin: true });
    clock.at = Date.parse('2026-11-20T08:30:00.000Z');
    const decided = (await w.a.call('workcal.leaveDecide', { id: r.id, rev: r.rev, decision: 'approve' })).requests[0]!;
    expect(decided).toMatchObject({ status: 'approved', recorded: false, decidedBy: w.paul.id, decidedByName: 'Paul', decidedAt: '2026-11-20T08:30:00.000Z', rev: 2, canDecide: false });
    await record(w, w.marie.id);
    expect((await leaves(w.a))[0]).toMatchObject({ status: 'approved', recorded: true });
    // Aucune marque à part : la table des demandes n'a pas changé à l'inscription.
    expect(table(w.a)[0]).toMatchObject({ status: 'approved', rev: 2 });
    // Marie lit « validée par Paul » et « inscrite ».
    await as(w.a, w.marie.id);
    expect((await leaves(w.a))[0]).toMatchObject({ mine: true, status: 'approved', recorded: true, decidedByName: 'Paul' });
    // Elle retire l'absence de ses jours : la demande redevient « validée, à inscrire » (rien n'est gardé ailleurs).
    await w.a.call('workcal.setPerson', { account: w.marie.id, name: null, rhythms: [], off: [], worked: [] });
    expect((await leaves(w.a))[0]).toMatchObject({ status: 'approved', recorded: false });
  }, 60_000);

  it('le responsable (N+1) non administrateur valide, mais n’écrit pas les jours d’autrui : la personne inscrit elle-même', async () => {
    const w = await team();
    const r = await ask(w);
    await as(w.a, w.remi.id);
    expect(await w.a.call('workcal.leaves')).toMatchObject({ admin: false, requests: [expect.objectContaining({ id: r.id, canDecide: true })] });
    await w.a.call('workcal.leaveDecide', { id: r.id, rev: r.rev, decision: 'approve' });
    // L'écrivain d'aujourd'hui refuse toujours Rémi : aucun droit nouveau sur `setPerson`.
    await expect(record(w, w.marie.id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await leaves(w.a))[0]).toMatchObject({ status: 'approved', recorded: false });
    await as(w.a, w.marie.id);
    expect((await leaves(w.a))[0]).toMatchObject({ status: 'approved', recorded: false, decidedByName: 'Rémi' });
    await record(w, w.marie.id);
    expect((await leaves(w.a))[0]).toMatchObject({ recorded: true });
  }, 60_000);

  it('inscrire ne retire rien de ce qui a été saisi entre-temps (valeurs absolues relues juste avant)', async () => {
    const w = await team();
    const r = await ask(w);
    await as(w.a, w.marie.id);
    await w.a.call('workcal.setPerson', { account: w.marie.id, name: null, rhythms: [], off: [span('2031-01-06')], worked: [span('2031-01-11', '2031-01-11', 'am')] });
    await as(w.a, w.paul.id);
    await w.a.call('workcal.leaveDecide', { id: r.id, rev: r.rev, decision: 'approve' });
    const state = await record(w, w.marie.id);
    expect(state.people.find((p) => p.account === w.marie.id)).toMatchObject({ off: [span('2031-01-06'), WEEK], worked: [span('2031-01-11', '2031-01-11', 'am')] });
    expect(state.withdrawn).toEqual([]);
    // Inscrire deux fois ne crée ni doublon ni changement.
    const again = await record(w, w.marie.id);
    expect(again.people.find((p) => p.account === w.marie.id)!.off).toEqual([span('2031-01-06'), WEEK]);
  }, 60_000);

  it('refuser : sans texte ; la personne lit « refusée par Paul » et quand ; rien n’est supprimé', async () => {
    const w = await team();
    const r = await ask(w);
    await as(w.a, w.paul.id);
    await expect(w.a.call('workcal.leaveDecide', { id: r.id, rev: r.rev, decision: 'refuse', comment: 'pas cette semaine' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    clock.at = Date.parse('2026-11-20T08:30:00.000Z');
    await w.a.call('workcal.leaveDecide', { id: r.id, rev: r.rev, decision: 'refuse' });
    await as(w.a, w.marie.id);
    expect(await leaves(w.a)).toEqual([expect.objectContaining({ id: r.id, status: 'refused', recorded: false, decidedByName: 'Paul', decidedAt: '2026-11-20T08:30:00.000Z' })]);
    expect(table(w.a)).toHaveLength(1);
    // Une demande refusée n'empêche pas d'en refaire une, ni d'écrire ses jours directement (la demande est facultative).
    await w.a.call('workcal.leaveRequest', WEEK);
    await w.a.call('workcal.setPerson', { account: w.marie.id, name: null, rhythms: [], off: [WEEK], worked: [] });
    expect(table(w.a).map((x) => x.status)).toEqual(['refused', 'pending']);
  }, 60_000);

  it('personne ne valide sa propre demande, Administrateur compris ; un Administrateur seul ne lit sa demande que comme la sienne', async () => {
    const w = await team();
    await as(w.a, w.paul.id);
    const own = (await w.a.call('workcal.leaveRequest', WEEK)).requests[0]!;
    expect(own).toMatchObject({ mine: true, canDecide: false });
    for (const decision of ['approve', 'refuse'] as const) await expect(w.a.call('workcal.leaveDecide', { id: own.id, rev: own.rev, decision })).rejects.toMatchObject({ code: 'FORBIDDEN', message: LEAVE_OWN_DECISION });
    expect(table(w.a)[0]).toMatchObject({ status: 'pending', rev: 1 });
    // Un autre Administrateur la valide.
    await as(w.a, w.marc.id);
    await w.a.call('workcal.leaveDecide', { id: own.id, rev: own.rev, decision: 'approve' });
    // Un responsable ne valide pas sa propre demande non plus, et n'est pas son propre responsable.
    await as(w.a, w.remi.id);
    const remis = (await w.a.call('workcal.leaveRequest', WEEK)).requests.find((r) => r.mine)!;
    await expect(w.a.call('workcal.leaveDecide', { id: remis.id, rev: remis.rev, decision: 'approve' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 60_000);

  it('une demande déjà décidée ne se décide pas deux fois (`rev`) ; une demande retirée ne se valide pas ; seule la personne retire', async () => {
    const w = await team();
    const r = await ask(w);
    // Rémi (responsable) ne peut pas retirer à la place de Marie.
    await as(w.a, w.remi.id);
    await expect(w.a.call('workcal.leaveWithdraw', { id: r.id, rev: r.rev })).rejects.toMatchObject({ code: 'FORBIDDEN', message: LEAVE_FORBIDDEN });
    await expect(w.a.call('workcal.leaveDecide', { id: r.id, rev: r.rev + 1, decision: 'approve' })).rejects.toMatchObject({ code: 'CONFLICT' });
    await w.a.call('workcal.leaveDecide', { id: r.id, rev: r.rev, decision: 'refuse' });
    // Paul avait lu la demande en attente : sa décision arrive trop tard, avec l'ancienne révision comme avec la nouvelle.
    await as(w.a, w.paul.id);
    await expect(w.a.call('workcal.leaveDecide', { id: r.id, rev: r.rev, decision: 'approve' })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(w.a.call('workcal.leaveDecide', { id: r.id, rev: r.rev + 1, decision: 'approve' })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(table(w.a)[0]).toMatchObject({ status: 'refused', decided_by: w.remi.id, rev: 2 });
    // Marie ne retire pas une demande décidée.
    await as(w.a, w.marie.id);
    await expect(w.a.call('workcal.leaveWithdraw', { id: r.id, rev: r.rev + 1 })).rejects.toMatchObject({ code: 'CONFLICT' });
    // Retirée : ne se valide plus.
    const next = await ask(w, span('2031-05-05'));
    const withdrawn = (await w.a.call('workcal.leaveWithdraw', { id: next.id, rev: next.rev })).requests.find((x) => x.id === next.id)!;
    expect(withdrawn).toMatchObject({ status: 'withdrawn', decidedBy: null, decidedAt: null, rev: 2 });
    await as(w.a, w.paul.id);
    await expect(w.a.call('workcal.leaveDecide', { id: next.id, rev: withdrawn.rev, decision: 'approve' })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('retirée') });
    expect(table(w.a).map((x) => x.status)).toEqual(['refused', 'withdrawn']);
  }, 60_000);

  it('aucun délai, aucun minuteur ne valide une demande : dix ans plus tard, relue et relancée, elle est toujours en attente', async () => {
    const w = await team();
    const r = await ask(w);
    clock.at = Date.parse('2036-11-19T09:00:00.000Z');
    await new Promise((res) => setTimeout(res, 50));
    for (const who of [w.marie, w.paul, w.remi]) {
      await as(w.a, who.id);
      expect((await leaves(w.a))[0]).toMatchObject({ id: r.id, status: 'pending', decidedBy: null, rev: 1 });
    }
    // Relance du poste : rien ne se décide à l'ouverture.
    w.a.dispose();
    const b = env!.makeApp({ clock: () => new Date(clock.at) });
    await b.call('workspace.open', { directory: join(env!.workspacesDir, 'ws') });
    await as(b, w.marie.id);
    expect((await leaves(b))[0]).toMatchObject({ id: r.id, status: 'pending', decidedBy: null, rev: 1 });
    expect(b.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM workcal_person_days')!.n).toBe(0);
  }, 60_000);
});

describe('BAO-27 : qui lit, qui décide (UC-36) — la confidentialité ne repose que sur le service', () => {
  it('un compte qui n’est ni la personne ni qui valide ne lit rien et ne décide rien : même refus pour « n’existe pas » et « pas le droit »', async () => {
    const w = await team();
    const r = await ask(w);
    await as(w.a, w.zoe.id);
    expect(await leaves(w.a)).toEqual([]);
    const refusals: unknown[] = [];
    for (const call of [
      () => w.a.call('workcal.leaveDecide', { id: r.id, rev: r.rev, decision: 'approve' }),
      () => w.a.call('workcal.leaveDecide', { id: r.id, rev: 99, decision: 'refuse' }),
      () => w.a.call('workcal.leaveDecide', { id: 'aucune-demande', rev: 1, decision: 'approve' }),
      () => w.a.call('workcal.leaveWithdraw', { id: r.id, rev: r.rev }),
      () => w.a.call('workcal.leaveWithdraw', { id: 'aucune-demande', rev: 1 }),
    ]) {
      const e = await call().then(
        () => null,
        (x: { code: string; message: string; details?: unknown }) => ({ code: x.code, message: x.message, details: x.details ?? null }),
      );
      refusals.push(e);
    }
    // Un seul et même refus, qui ne dit ni nom, ni date, ni état, ni révision.
    expect(new Set(refusals.map((x) => JSON.stringify(x))).size).toBe(1);
    expect(refusals[0]).toEqual({ code: 'FORBIDDEN', message: LEAVE_FORBIDDEN, details: null });
    expect(LEAVE_FORBIDDEN).not.toMatch(/Marie|2031|attente|valid[ée]e|refus[ée]e/);
    expect(table(w.a)[0]).toMatchObject({ status: 'pending', rev: 1 });
    // Paul (Administrateur) reçoit le même refus pour une demande qui n'existe pas.
    await as(w.a, w.paul.id);
    await expect(w.a.call('workcal.leaveDecide', { id: 'aucune-demande', rev: 1, decision: 'approve' })).rejects.toMatchObject({ code: 'FORBIDDEN', message: LEAVE_FORBIDDEN });
  }, 60_000);

  it('le droit de valider est revérifié à chaque appel : Administrateur rétrogradé, responsable changé : plus de lecture ni de décision, même de ce qu’ils ont décidé', async () => {
    const w = await team();
    const first = await ask(w, span('2031-03-10'));
    const second = await ask(w, span('2031-04-07'));
    // Paul et Rémi lisent et décident chacun une demande.
    await as(w.a, w.paul.id);
    expect(await leaves(w.a)).toHaveLength(2);
    await w.a.call('workcal.leaveDecide', { id: first.id, rev: first.rev, decision: 'refuse' });
    await as(w.a, w.remi.id);
    expect(await leaves(w.a)).toHaveLength(2);
    // Marc rétrograde Paul et change le responsable de Marie.
    await as(w.a, w.marc.id);
    const assignment = (await w.a.call('access.assignments')).find((x) => x.accountId === w.paul.id)!;
    await w.a.call('access.unassign', { id: assignment.id });
    const marie = (await w.a.call('access.accounts')).find((x) => x.id === w.marie.id)!;
    await w.a.call('access.updateAccount', { id: marie.id, rev: marie.rev, managerId: w.zoe.id });
    for (const former of [w.paul, w.remi]) {
      await as(w.a, former.id);
      expect(await leaves(w.a)).toEqual([]);
      await expect(w.a.call('workcal.leaveDecide', { id: second.id, rev: second.rev, decision: 'approve' })).rejects.toMatchObject({ code: 'FORBIDDEN', message: LEAVE_FORBIDDEN });
    }
    expect(table(w.a).map((x) => x.status)).toEqual(['refused', 'pending']);
    // La nouvelle responsable lit et décide aussitôt ; rien n'était recopié dans la demande.
    await as(w.a, w.zoe.id);
    expect((await leaves(w.a)).map((x) => [x.from, x.canDecide]).sort()).toEqual([['2031-03-10', false], ['2031-04-07', true]]);
    await w.a.call('workcal.leaveDecide', { id: second.id, rev: second.rev, decision: 'approve' });
    // Seul le responsable direct : le responsable du responsable ne lit rien.
    await as(w.a, w.marc.id);
    const zoe = (await w.a.call('access.accounts')).find((x) => x.id === w.zoe.id)!;
    await w.a.call('access.updateAccount', { id: zoe.id, rev: zoe.rev, managerId: w.remi.id });
    await as(w.a, w.remi.id);
    expect(await leaves(w.a)).toEqual([]);
  }, 60_000);

  it('aucun préréglage (Responsable de projet, Contributeur, Valideur, Observateur), ni la lecture de tout l’espace, ne lit ou ne décide la demande d’autrui', async () => {
    const w = await team();
    const r = await ask(w);
    const presets = ACCESS_PRESETS.filter((p) => p.key !== 'administrateur');
    expect(presets.map((p) => p.key)).toEqual(['responsable-projet', 'contributeur', 'valideur', 'observateur']);
    const roles = [
      ...presets.map((p) => ({ name: p.name, permissions: [...p.permissions] })),
      // « Lit tout l'espace » (PMO, DSI) : toutes les lectures de l'espace, et toutes les écritures sans l'administration.
      { name: 'Lit tout l’espace', permissions: [{ grant: { kind: 'nature' as const, nature: 'read' as const }, scope: { kind: 'workspace' as const } }] },
      { name: 'Lit et écrit tout', permissions: [{ grant: { kind: 'nature' as const, nature: 'read' as const }, scope: { kind: 'workspace' as const } }, { grant: { kind: 'nature' as const, nature: 'write' as const }, scope: { kind: 'workspace' as const } }] },
    ];
    for (const role of roles) {
      await as(w.a, w.marc.id);
      const created = await w.a.call('access.createRole', role);
      const account = await w.a.call('access.createAccount', { name: `Compte ${role.name}` });
      await w.a.call('access.assign', { accountId: account.id, roleId: created.id, scope: { kind: 'workspace' } });
      await as(w.a, account.id);
      // Ce compte lit bien tout le reste (les jours de toutes les personnes compris)…
      await w.a.call('workcal.people');
      // … mais aucune demande d'autrui, par aucune méthode.
      expect(await leaves(w.a), role.name).toEqual([]);
      await expect(w.a.call('workcal.leaveDecide', { id: r.id, rev: r.rev, decision: 'approve' }), role.name).rejects.toMatchObject({ code: 'FORBIDDEN', message: LEAVE_FORBIDDEN });
      await expect(w.a.call('workcal.leaveWithdraw', { id: r.id, rev: r.rev }), role.name).rejects.toMatchObject({ code: 'FORBIDDEN', message: LEAVE_FORBIDDEN });
      // Il fait la sienne, et ne lit que la sienne.
      const mine = (await w.a.call('workcal.leaveRequest', span('2031-06-02'))).requests;
      expect(mine.map((x) => x.mine), role.name).toEqual([true]);
    }
    expect(table(w.a).find((x) => x.id === r.id)).toMatchObject({ status: 'pending', rev: 1 });
  }, 120_000);

  it('un compte choisi puis désactivé ne lit ni ne décide plus rien (le garde « aucun compte choisi » porte les quatre méthodes)', async () => {
    const w = await team();
    const r = await ask(w);
    // Sur le poste du créateur de l'équipe : Paul (Administrateur) est choisi, puis son compte est désactivé sous lui.
    await as(w.a, w.paul.id);
    expect(await leaves(w.a)).toHaveLength(1);
    const account = (await w.a.call('access.accounts')).find((x) => x.id === w.paul.id)!;
    await w.a.call('access.updateAccount', { id: w.paul.id, rev: account.rev, active: false });
    expect((await w.a.call('access.status')).currentAccount).toBeNull();
    for (const call of [
      () => w.a.call('workcal.leaves'),
      () => w.a.call('workcal.leaveRequest', span('2031-06-02')),
      () => w.a.call('workcal.leaveDecide', { id: r.id, rev: r.rev, decision: 'approve' }),
      () => w.a.call('workcal.leaveWithdraw', { id: r.id, rev: r.rev }),
    ]) await expect(call()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(table(w.a)).toEqual([expect.objectContaining({ id: r.id, status: 'pending', rev: 1 })]);
  }, 60_000);

  it('la lecture est bornée aux demandes les plus récentes, filtrées dans la requête', async () => {
    const w = await team();
    const db = w.a.requireSession().db;
    const at = (i: number) => new Date(Date.parse('2026-01-01T00:00:00.000Z') + i * 60_000).toISOString();
    for (let i = 0; i < LEAVE_LIST_MAX + 20; i++) {
      // Demandes retirées de Zoé (que Rémi ne lit pas) et de Marie (qu'il lit, comme responsable), en alternance.
      const who = i % 2 === 0 ? w.zoe.id : w.marie.id;
      db.run(`INSERT INTO workcal_leave_requests (id, account, from_day, to_day, part, status, rev, created_at, created_by, updated_at, updated_by) VALUES (?, ?, '2031-03-10', '2031-03-10', 'day', 'withdrawn', 2, ?, ?, ?, ?)`, `d-${i}`, who, at(i), who, at(i), who);
    }
    await as(w.a, w.remi.id);
    const seen = await leaves(w.a);
    expect(seen).toHaveLength((LEAVE_LIST_MAX + 20) / 2);
    expect(new Set(seen.map((x) => x.account))).toEqual(new Set([w.marie.id]));
    await as(w.a, w.paul.id);
    const all = await leaves(w.a);
    expect(all).toHaveLength(LEAVE_LIST_MAX);
    expect(all[0]!.id).toBe(`d-${LEAVE_LIST_MAX + 19}`);
  }, 60_000);

  it('`workcal.get` et `workcal.people` ne portent jamais de demande', async () => {
    const w = await team();
    await ask(w, span('2031-07-07', '2031-07-09', 'pm'));
    const refused = await ask(w, span('2031-08-18'));
    await as(w.a, w.paul.id);
    await w.a.call('workcal.leaveDecide', { id: refused.id, rev: refused.rev, decision: 'refuse' });
    for (const who of [w.marie, w.paul, w.remi, w.zoe]) {
      await as(w.a, who.id);
      const text = JSON.stringify(await w.a.call('workcal.get'));
      expect(text).not.toMatch(/2031-07-0[79]|2031-08-18|pending|refused|leave|requests/);
    }
    await as(w.a, w.paul.id);
    expect(JSON.stringify(await w.a.call('workcal.people'))).not.toMatch(/2031-07-0[79]|2031-08-18|pending|refused|leave|requests/);
  }, 60_000);
});

describe('BAO-27 relance 1 : jours saisis par le nom, vus d’un compte non administrateur ; demandes en attente jamais cachées', () => {
  it('Léa (non administratrice) ne lit pas la ligne « Léa » saisie par l’Administrateur avant son compte : le service dit qu’elle existe, sans la rendre, et l’inscription est refusée', async () => {
    const w = await team();
    // L'Administrateur a saisi les jours de Léa par son nom ; son compte est créé ensuite (sans administration, responsable : Rémi).
    await as(w.a, w.marc.id);
    await w.a.call('workcal.setPerson', { account: null, name: 'Léa', rhythms: [], off: [span('2031-04-01', '2031-04-04')], worked: [] });
    const created = await w.a.call('access.createAccount', { name: 'Léa' });
    const lea = await w.a.call('access.updateAccount', { id: created.id, rev: created.rev, managerId: w.remi.id });
    await as(w.a, lea.id);
    const r = (await w.a.call('workcal.leaveRequest', WEEK)).requests[0]!;
    // En attente : rien n'est dit (il n'y a rien à inscrire).
    expect(r).toMatchObject({ status: 'pending', nameLine: false });
    await as(w.a, w.remi.id);
    const forManager = (await w.a.call('workcal.leaveDecide', { id: r.id, rev: r.rev, decision: 'approve' })).requests[0]!;
    // Le responsable non administrateur n'inscrit pas : il n'apprend rien des jours saisis par le nom.
    expect(forManager).toMatchObject({ status: 'approved', recorded: false, nameLine: false });
    await as(w.a, lea.id);
    const state = await w.a.call('workcal.get');
    // Ce que Léa lit de ses jours : aucune ligne par le nom (l'ancien contrôle de l'écran, sur cette seule lecture, ne voyait donc rien).
    expect(state.people.filter((p) => p.account === null)).toEqual([]);
    expect(JSON.stringify(state)).not.toContain('2031-04-01');
    const mine = (await leaves(w.a))[0]!;
    expect(mine).toMatchObject({ status: 'approved', recorded: false, mine: true, nameLine: true });
    // La réponse ne porte que le oui ou non : ni la ligne, ni ses dates.
    expect(JSON.stringify(await w.a.call('workcal.leaves'))).not.toContain('2031-04-01');
    expect(leaveRecordBlocked(mine, state.people)).toBe(true);
    // L'Administrateur, lui, lit la ligne : même refus.
    await as(w.a, w.paul.id);
    const forAdmin = (await leaves(w.a))[0]!;
    expect(forAdmin.nameLine).toBe(true);
    expect(leaveRecordBlocked(forAdmin, (await w.a.call('workcal.get')).people)).toBe(true);
    // Rien n'a été inscrit ni masqué : la ligne par le nom est entière, aucune ligne de compte n'existe.
    expect((await w.a.call('workcal.get')).people).toEqual([expect.objectContaining({ name: 'Léa', account: null, off: [expect.objectContaining({ from: '2031-04-01', to: '2031-04-04' })] })]);
  }, 60_000);

  it('sans ligne par le nom, ou dès que le compte a sa ligne : rien n’est refusé', async () => {
    const w = await team();
    await as(w.a, w.marc.id);
    // Une ligne au nom d'une autre personne ne compte pas.
    await w.a.call('workcal.setPerson', { account: null, name: 'Louise', rhythms: [], off: [span('2031-04-01')], worked: [] });
    const r = await ask(w);
    await as(w.a, w.remi.id);
    await w.a.call('workcal.leaveDecide', { id: r.id, rev: r.rev, decision: 'approve' });
    await as(w.a, w.marie.id);
    const mine = (await leaves(w.a))[0]!;
    expect(mine.nameLine).toBe(false);
    expect(leaveRecordBlocked(mine, (await w.a.call('workcal.get')).people)).toBe(false);
    await record(w, w.marie.id);
    expect((await leaves(w.a))[0]).toMatchObject({ recorded: true, nameLine: false });
  }, 60_000);

  it('plus de 500 demandes décidées, toutes plus récentes : la demande en attente est toujours lue, d’abord, par la personne et par qui valide', async () => {
    const w = await team();
    const r = await ask(w);
    const db = w.a.requireSession().db;
    const at = (i: number) => new Date(Date.parse('2027-01-01T00:00:00.000Z') + i * 60_000).toISOString();
    for (let i = 0; i < LEAVE_LIST_MAX + 5; i++) {
      db.run(`INSERT INTO workcal_leave_requests (id, account, from_day, to_day, part, status, decided_by, decided_at, rev, created_at, created_by, updated_at, updated_by) VALUES (?, ?, '2031-05-05', '2031-05-05', 'day', 'refused', ?, ?, 2, ?, ?, ?, ?)`, `x-${i}`, w.marie.id, w.paul.id, at(i), at(i), w.marie.id, at(i), w.paul.id);
    }
    for (const reader of [w.marie.id, w.remi.id, w.paul.id]) {
      await as(w.a, reader);
      const seen = await leaves(w.a);
      expect(seen[0], reader).toMatchObject({ id: r.id, status: 'pending' });
      expect(seen.filter((x) => x.status === 'pending')).toHaveLength(1);
      // Les décidées restent bornées, les plus récentes d'abord.
      expect(seen).toHaveLength(LEAVE_LIST_MAX + 1);
      expect(seen[1]!.id).toBe(`x-${LEAVE_LIST_MAX + 4}`);
    }
    // Qui valide peut toujours la décider.
    await as(w.a, w.remi.id);
    expect((await w.a.call('workcal.leaveDecide', { id: r.id, rev: r.rev, decision: 'refuse' })).requests.filter((x) => x.status === 'pending')).toEqual([]);
  }, 60_000);
});

describe('BAO-27 relance 1 : limites dites au guide (constats, pas des règles nouvelles)', () => {
  it('deux demandes en attente qui se chevauchent sont acceptées et se décident séparément', async () => {
    const w = await team();
    const wide = await ask(w);
    const narrow = await ask(w, span('2031-03-12', '2031-03-13'));
    expect((await leaves(w.a)).filter((x) => x.status === 'pending').map((x) => x.id).sort()).toEqual([wide.id, narrow.id].sort());
    await as(w.a, w.remi.id);
    await w.a.call('workcal.leaveDecide', { id: narrow.id, rev: narrow.rev, decision: 'refuse' });
    const after = await leaves(w.a);
    expect(after.find((x) => x.id === wide.id)!.status).toBe('pending');
    expect(after.find((x) => x.id === narrow.id)!.status).toBe('refused');
  }, 60_000);

  it('une absence validée déjà couverte par une saisie plus large reste « à inscrire » ; l’inscrire ne change aucun calcul', async () => {
    const w = await team();
    // Marie a saisi elle-même trois semaines d'absence, puis demande la semaine du milieu.
    await as(w.a, w.marie.id);
    await w.a.call('workcal.setPerson', { account: w.marie.id, name: null, rhythms: [], off: [span('2031-03-03', '2031-03-21')], worked: [] });
    const r = await ask(w);
    await as(w.a, w.remi.id);
    await w.a.call('workcal.leaveDecide', { id: r.id, rev: r.rev, decision: 'approve' });
    await as(w.a, w.marie.id);
    expect((await leaves(w.a))[0]).toMatchObject({ status: 'approved', recorded: false });
    // Le calendrier résolu de Marie, jour par jour sur mars 2031 : ce que lisent les échéances et la charge.
    const march = () => Array.from({ length: 31 }, (_, i) => isWorkday(readCalendarOf(w.a.requireSession().db, 'Marie').calendar, `2031-03-${String(i + 1).padStart(2, '0')}`));
    const before = march();
    expect(before[9]).toBe(false);
    await record(w, w.marie.id);
    await as(w.a, w.marie.id);
    expect((await leaves(w.a))[0]).toMatchObject({ status: 'approved', recorded: true });
    expect(march()).toEqual(before);
    // La saisie plus large est toujours là, avec l'absence inscrite à l'intérieur.
    expect((await w.a.call('workcal.get')).people[0]!.off.map((o) => [o.from, o.to])).toEqual(expect.arrayContaining([['2031-03-03', '2031-03-21'], ['2031-03-10', '2031-03-14']]));
  }, 60_000);
});

describe('BAO-27 : trace (UC-37) — gardée dans la demande, jamais dans `events`', () => {
  it('demande, retrait, refus, validation : aucun événement, aucun refus inscrit ; l’inscription garde l’événement existant, sans date', async () => {
    const w = await team();
    // Un troisième compte qui lit tout l'espace, Journal compris.
    const readAll = await w.a.call('access.createRole', { name: 'Lit tout', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    const reader = await w.a.call('access.createAccount', { name: 'Lecteur' });
    await w.a.call('access.assign', { accountId: reader.id, roleId: readAll.id, scope: { kind: 'workspace' } });
    const n0 = eventCount(w.a);
    const one = await ask(w, span('2031-07-07'));
    await w.a.call('workcal.leaveWithdraw', { id: one.id, rev: one.rev });
    const two = await ask(w, span('2031-08-18'));
    const three = await ask(w, span('2031-09-22'));
    // Refus d'accès (Zoé) : pas inscrit non plus.
    await as(w.a, w.zoe.id);
    await expect(w.a.call('workcal.leaveDecide', { id: two.id, rev: two.rev, decision: 'approve' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await as(w.a, w.paul.id);
    await w.a.call('workcal.leaveDecide', { id: two.id, rev: two.rev, decision: 'refuse' });
    await w.a.call('workcal.leaveDecide', { id: three.id, rev: three.rev, decision: 'approve' });
    expect(eventCount(w.a)).toBe(n0);
    await record(w, w.marie.id, span('2031-09-22'));
    const db = w.a.requireSession().db;
    const added = db.all<{ action: string; entity_kind: string; changes: string; data: string; project_id: string | null }>(`SELECT action, entity_kind, changes, data, project_id FROM events WHERE ${NOT_SELECTION} ORDER BY seq`).slice(n0);
    expect(added).toEqual([expect.objectContaining({ action: 'workcal.person_set', entity_kind: 'workcal_person', changes: '[]', project_id: null })]);
    expect(added[0]!.data).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    // Un troisième compte fouille tout le Journal qu'il lit : rien d'une demande.
    await as(w.a, reader.id);
    const history = JSON.stringify(await w.a.call('history.list', { limit: 1000 }));
    expect(history).not.toMatch(/2031-07-07|2031-08-18|leave|demande|refus[ée]|valid[ée]e/i);
    expect(JSON.stringify(db.all('SELECT * FROM events'))).not.toMatch(/2031-07-07|2031-08-18|leave/);
    // La trace vit dans la demande : qui a demandé, qui a décidé, quand.
    expect(table(w.a).map((x) => [x.status, x.created_by, x.decided_by])).toEqual([
      ['withdrawn', w.marie.id, null],
      ['refused', w.marie.id, w.paul.id],
      ['approved', w.marie.id, w.paul.id],
    ]);
  }, 60_000);
});
