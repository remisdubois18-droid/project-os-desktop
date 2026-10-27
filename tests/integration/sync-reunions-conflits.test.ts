/**
 * Tranche S2 de `docs/conception/COLLAB_CONFLITS_2026-10-27.md` (chantier COLLAB-S2-REUNIONS ; UC-42, UC-09) : notes de
 * réunion écrites sur plusieurs postes (A3 : notes générales, clé `generalNotes` ; A2 : point d'ordre du jour, une clé
 * par champ `agenda.<id>.title|notes|uncertain`). Chaîne réelle « poste → point → poste » (forme de
 * `sync-roles-conflits.test.ts`). Dernier bloc : confidentialité du texte des notes, qui entre dans `events.changes` (F3).
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { differingTables, replicatedFingerprints } from '../../src/backend/modules/sync/concordance';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { PULL_TARGET_BYTES } from '../../src/core/sync/protocol';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const RW = [
  { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
  { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
] as const;

let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
});

const clock = { at: Date.now() };

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, clock: () => new Date(clock.at) });
}

/** Poste A (Camille), projet Gamma avec une réunion de deux points, comptes Lou (poste B) et Mia (poste C), point sur l'archive de A. */
async function chain(opts: { third?: boolean } = {}) {
  env = testEnv();
  clock.at = Date.now() - 3_600_000;
  const root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const gamma = (await a.call('projects.create', { name: 'Gamma', methodKey: 'builtin.simple' })).id;
  const meeting = (await a.call('meetings.schedule', { projectId: gamma, title: 'Comité', date: '2026-10-09' })).meeting.id;
  const pointA = (await a.call('meetings.addAgendaPoint', { meetingId: meeting, title: 'Charge de Claire' })).id;
  const pointB = (await a.call('meetings.addAgendaPoint', { meetingId: meeting, title: 'Budget' })).id;
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const mia = await a.call('access.createAccount', { name: 'Mia' });
  const rw = await a.call('access.createRole', { name: 'Lecture et écriture', permissions: [...RW] });
  await a.call('access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
  await a.call('access.assign', { accountId: mia.id, roleId: rw.id, scope: { kind: 'workspace' } });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server.keepAliveTimeout = 120_000;
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const joinAs = async (name: string, accountId: string) => {
    const token = (await a.call('sync.issueAccountToken', { accountId, bootstrapToken: BOOT })).token;
    const x = app(name);
    await x.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', name) });
    await x.call('access.selectAccount', { accountId });
    return x;
  };
  const b = await joinAs('B', lou.id);
  const c = opts.third ? await joinAs('C', mia.id) : null;
  return { a, b, c, p, gamma, meeting, pointA, pointB, camille, lou, mia };
}

const fingerprints = (x: BackendApp) => replicatedFingerprints(x.requireSession().db, x.modules);
function identical(p: BackendApp, ...xs: BackendApp[]): void {
  const ref = fingerprints(p);
  for (const x of xs) expect(differingTables(fingerprints(x), ref)).toEqual([]);
}
const shape = (cs: { kind: string; fields: { key: string; mine: unknown; theirs: unknown }[]; choices: string[] }[]) => cs.map((c) => ({ kind: c.kind, fields: c.fields.map((f) => ({ key: f.key, mine: f.mine, theirs: f.theirs })), choices: c.choices }));

const pointOf = (x: BackendApp, id: string) => x.requireSession().db.get<{ title: string; notes: string; uncertain: number }>('SELECT title, notes, uncertain FROM meeting_agenda WHERE id = ?', id)!;
const generalNotesOf = (x: BackendApp, meetingId: string) => x.requireSession().db.get<{ n: string }>('SELECT general_notes AS n FROM meeting_details WHERE meeting_id = ?', meetingId)?.n ?? null;
const noteEvents = (x: BackendApp, action: string) => x.requireSession().db.all<{ changes: string | null }>('SELECT changes FROM events WHERE action = ? ORDER BY rowid', action);
const keysOf = (rows: { changes: string | null }[]) => rows.map((e) => (JSON.parse(e.changes ?? '[]') as { field: string }[]).map((c) => c.field));

describe('S2 — notes de réunion : notes générales (A3) et point d’ordre du jour (A2)', () => {
  it('A3 : notes générales écrites des deux côtés — un conflit « generalNotes » (Saisir offert), B aligné sur le point, trois espaces identiques', async () => {
    const s = await chain();
    await s.a.call('meetings.updateNotes', { meetingId: s.meeting, generalNotes: 'Séance de Camille' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    await s.b.call('meetings.updateNotes', { meetingId: s.meeting, generalNotes: 'Séance de Lou' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 1, receivedFailed: 0 });
    await s.a.call('sync.syncNow');
    identical(s.p, s.a, s.b);
    for (const x of [s.p, s.a, s.b]) expect(generalNotesOf(x, s.meeting)).toBe('Séance de Camille');
    expect(shape(await s.b.call('sync.conflicts'))).toEqual([{ kind: 'same-field', fields: [{ key: 'generalNotes', mine: 'Séance de Lou', theirs: 'Séance de Camille' }], choices: ['manual', 'acknowledge'] }]);
    expect(await s.a.call('sync.conflicts')).toEqual([]);
  });

  it('A3 « Saisir » : la saisie arbitrée est une nouvelle opération captée, envoyée, appliquée — trois espaces identiques, conflit clos', async () => {
    const s = await chain();
    await s.a.call('meetings.updateNotes', { meetingId: s.meeting, generalNotes: 'Séance de Camille' });
    await s.a.call('sync.syncNow');
    await s.b.call('meetings.updateNotes', { meetingId: s.meeting, generalNotes: 'Séance de Lou' });
    await s.b.call('sync.syncNow');
    const [c] = await s.b.call('sync.conflicts');
    expect(await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'manual', values: { generalNotes: 'Séance de Camille et de Lou' } })).toMatchObject({ state: 'resolved', resolution: 'manual' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    for (const x of [s.p, s.a, s.b]) expect(generalNotesOf(x, s.meeting)).toBe('Séance de Camille et de Lou');
    expect(await s.b.call('sync.conflicts')).toEqual([]);
  });

  it('A3 « Prendre acte » : le conflit est clos, la saisie de B reste lisible dans la carte, les trois espaces gardent la valeur du point', async () => {
    const s = await chain();
    await s.a.call('meetings.updateNotes', { meetingId: s.meeting, generalNotes: 'Séance de Camille' });
    await s.a.call('sync.syncNow');
    await s.b.call('meetings.updateNotes', { meetingId: s.meeting, generalNotes: 'Séance de Lou' });
    await s.b.call('sync.syncNow');
    const [c] = await s.b.call('sync.conflicts');
    expect(c!.fields[0]).toMatchObject({ mine: 'Séance de Lou', theirs: 'Séance de Camille' });
    expect(await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'acknowledge' })).toMatchObject({ state: 'resolved', resolution: 'acknowledge' });
    await s.a.call('sync.syncNow');
    identical(s.p, s.a, s.b);
    for (const x of [s.p, s.a, s.b]) expect(generalNotesOf(x, s.meeting)).toBe('Séance de Camille');
    expect(await s.b.call('sync.conflicts')).toEqual([]);
  });

  it('A3, trois postes : B et C refusés (un conflit chacun), le point et les trois postes gardent la valeur de A', async () => {
    const s = await chain({ third: true });
    await s.a.call('meetings.updateNotes', { meetingId: s.meeting, generalNotes: 'Séance de Camille' });
    await s.b.call('meetings.updateNotes', { meetingId: s.meeting, generalNotes: 'Séance de Lou' });
    await s.c!.call('meetings.updateNotes', { meetingId: s.meeting, generalNotes: 'Séance de Mia' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1 });
    expect(await s.c!.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1 });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    identical(s.p, s.a, s.b, s.c!);
    for (const x of [s.p, s.a, s.b, s.c!]) expect(generalNotesOf(x, s.meeting)).toBe('Séance de Camille');
    for (const [x, mine] of [[s.b, 'Séance de Lou'], [s.c!, 'Séance de Mia']] as const) expect((await x.call('sync.conflicts')).map((c) => c.fields.map((f) => [f.key, f.mine]))).toEqual([[['generalNotes', mine]]]);
  });

  it('A3, notes de 100 000 caractères : conflit présenté, trois espaces identiques, opération sous la taille d’un tirage', async () => {
    const s = await chain();
    const big = (c: string) => c.repeat(100_000);
    await s.a.call('meetings.updateNotes', { meetingId: s.meeting, generalNotes: big('a') });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    await s.b.call('meetings.updateNotes', { meetingId: s.meeting, generalNotes: big('b') });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1, receivedFailed: 0 });
    await s.a.call('sync.syncNow');
    identical(s.p, s.a, s.b);
    for (const x of [s.p, s.a, s.b]) expect(generalNotesOf(x, s.meeting)).toBe(big('a'));
    const [c] = await s.b.call('sync.conflicts');
    expect(c!.fields[0]).toMatchObject({ key: 'generalNotes', mine: big('b'), theirs: big('a') });
    const bytes = Buffer.byteLength(JSON.stringify(noteEvents(s.b, 'meetings.notes_updated').map((e) => e.changes)), 'utf8');
    expect(bytes).toBeLessThan(PULL_TARGET_BYTES);
  });

  it('A3 : écriture égale à la valeur en place — aucun événement, aucune opération', async () => {
    const s = await chain();
    await s.a.call('meetings.updateNotes', { meetingId: s.meeting, generalNotes: 'Séance' });
    const count = noteEvents(s.a, 'meetings.notes_updated').length;
    await s.a.call('meetings.updateNotes', { meetingId: s.meeting, generalNotes: 'Séance' });
    expect(noteEvents(s.a, 'meetings.notes_updated')).toHaveLength(count);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    expect(keysOf(noteEvents(s.a, 'meetings.notes_updated'))).toEqual([['generalNotes']]);
    expect(JSON.parse(noteEvents(s.a, 'meetings.notes_updated')[0]!.changes!)).toEqual([{ field: 'generalNotes', before: '', after: 'Séance' }]);
  });

  it('A2 : notes du même point écrites des deux côtés — un conflit « agenda.<id>.notes », B aligné, trois espaces identiques', async () => {
    const s = await chain();
    await s.a.call('meetings.updateAgendaPoint', { id: s.pointA, notes: 'Notes de Camille' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    await s.b.call('meetings.updateAgendaPoint', { id: s.pointA, notes: 'Notes de Lou' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 1, receivedFailed: 0 });
    await s.a.call('sync.syncNow');
    identical(s.p, s.a, s.b);
    for (const x of [s.p, s.a, s.b]) expect(pointOf(x, s.pointA).notes).toBe('Notes de Camille');
    expect(shape(await s.b.call('sync.conflicts'))).toEqual([{ kind: 'same-field', fields: [{ key: `agenda.${s.pointA}.notes`, mine: 'Notes de Lou', theirs: 'Notes de Camille' }], choices: ['acknowledge'] }]);
  });

  it('A2 : titre et notes du même point (champs différents) — aucun conflit, les deux valeurs partout', async () => {
    const s = await chain();
    await s.a.call('meetings.updateAgendaPoint', { id: s.pointA, title: 'Charge de Claire (révisée)' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    await s.b.call('meetings.updateAgendaPoint', { id: s.pointA, notes: 'Notes de Lou' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0, received: 1, receivedFailed: 0 });
    await s.a.call('sync.syncNow');
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    for (const x of [s.p, s.a, s.b]) expect(pointOf(x, s.pointA)).toMatchObject({ title: 'Charge de Claire (révisée)', notes: 'Notes de Lou', uncertain: 0 });
  });

  it('A2 : deux points différents de la même réunion — aucun conflit, les deux valeurs partout', async () => {
    const s = await chain();
    await s.a.call('meetings.updateAgendaPoint', { id: s.pointA, notes: 'Notes de Camille' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    await s.b.call('meetings.updateAgendaPoint', { id: s.pointB, notes: 'Notes de Lou' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0, received: 1, receivedFailed: 0 });
    await s.a.call('sync.syncNow');
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    for (const x of [s.p, s.a, s.b]) {
      expect(pointOf(x, s.pointA).notes).toBe('Notes de Camille');
      expect(pointOf(x, s.pointB).notes).toBe('Notes de Lou');
    }
  });

  it('A2 : le titre du point ne heurte pas le titre de la réunion (clé préfixée) — renommer la réunion sur B et le point sur A : aucun conflit', async () => {
    const s = await chain();
    await s.a.call('meetings.updateAgendaPoint', { id: s.pointA, title: 'Charge révisée' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    const meeting = await s.b.call('items.get', { id: s.meeting });
    await s.b.call('items.update', { id: s.meeting, rev: meeting.rev, title: 'Comité renommé' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(await s.b.call('sync.conflicts')).toEqual([]);
  });

  it('A2, trois postes (même point, mêmes notes) : B et C refusés, un conflit chacun, valeur de A partout', async () => {
    const s = await chain({ third: true });
    await s.a.call('meetings.updateAgendaPoint', { id: s.pointA, notes: 'Notes de Camille' });
    await s.b.call('meetings.updateAgendaPoint', { id: s.pointA, notes: 'Notes de Lou' });
    await s.c!.call('meetings.updateAgendaPoint', { id: s.pointA, notes: 'Notes de Mia' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1 });
    expect(await s.c!.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1 });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    identical(s.p, s.a, s.b, s.c!);
    for (const x of [s.p, s.a, s.b, s.c!]) expect(pointOf(x, s.pointA).notes).toBe('Notes de Camille');
    for (const x of [s.b, s.c!]) expect((await x.call('sync.conflicts')).map((c) => c.fields.map((f) => f.key))).toEqual([[`agenda.${s.pointA}.notes`]]);
  });

  it('A2 : une clé par champ réellement changé, rien si tout est égal ; les trois champs dans une même écriture', async () => {
    const s = await chain();
    await s.a.call('meetings.updateAgendaPoint', { id: s.pointA, title: 'Charge de Claire', notes: '', uncertain: false });
    expect(noteEvents(s.a, 'meetings.agenda_updated')).toHaveLength(0);
    await s.a.call('meetings.updateAgendaPoint', { id: s.pointA, title: ' Nouveau titre ', notes: 'N', uncertain: true });
    const [event] = noteEvents(s.a, 'meetings.agenda_updated');
    expect(JSON.parse(event!.changes!)).toEqual([
      { field: `agenda.${s.pointA}.title`, before: 'Charge de Claire', after: 'Nouveau titre' },
      { field: `agenda.${s.pointA}.notes`, before: '', after: 'N' },
      { field: `agenda.${s.pointA}.uncertain`, before: false, after: true },
    ]);
  });

  it('A2, « point incertain » posé des deux côtés (même valeur) : aucun conflit, les notes de B gardées partout', async () => {
    const s = await chain();
    await s.a.call('meetings.updateAgendaPoint', { id: s.pointA, uncertain: true });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    await s.b.call('meetings.updateAgendaPoint', { id: s.pointA, uncertain: true, notes: 'À revoir' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0, receivedFailed: 0 });
    await s.a.call('sync.syncNow');
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    for (const x of [s.p, s.a, s.b]) expect(pointOf(x, s.pointA)).toMatchObject({ uncertain: 1, notes: 'À revoir' });
  });

  it('A2 : conflit puis « Prendre acte » — conflit clos, trois espaces identiques', async () => {
    const s = await chain();
    await s.a.call('meetings.updateAgendaPoint', { id: s.pointA, notes: 'Notes de Camille' });
    await s.a.call('sync.syncNow');
    await s.b.call('meetings.updateAgendaPoint', { id: s.pointA, notes: 'Notes de Lou' });
    await s.b.call('sync.syncNow');
    const [c] = await s.b.call('sync.conflicts');
    expect(await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'acknowledge' })).toMatchObject({ state: 'resolved', resolution: 'acknowledge' });
    await s.a.call('sync.syncNow');
    identical(s.p, s.a, s.b);
    expect(await s.b.call('sync.conflicts')).toEqual([]);
  });
});

describe('S2 — confidentialité des notes dans l’historique (F3)', () => {
  const SECRET = 'Texte confidentiel de la séance';

  /** Espace en équipe : réunion d'un projet avec des notes ; comptes Lou (sans lecture du projet), Mia (lecture partielle, invitée). */
  async function team() {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const project = await a.call('projects.create', { name: 'Secret', methodKey: 'builtin.simple' });
    const { meeting } = await a.call('meetings.schedule', { projectId: project.id, title: 'Copil', date: '2026-10-10' });
    const point = await a.call('meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Point sensible' });
    const owner = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
    await a.call('meetings.updateNotes', { meetingId: meeting.id, generalNotes: SECRET });
    await a.call('meetings.updateAgendaPoint', { id: point.id, notes: SECRET });
    const cap = (method: string, scope: object) => ({ grant: { kind: 'capability' as const, method }, scope });
    const ws = { kind: 'workspace' as const };
    const proj = { kind: 'project' as const, projectId: project.id };
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const blind = await a.call('access.createRole', { name: 'Historique sans la réunion', permissions: [cap('history.list', ws), cap('projects.get', proj)] });
    await a.call('access.assign', { accountId: lou.id, roleId: blind.id, scope: ws });
    const mia = await a.call('access.createAccount', { name: 'Mia' });
    const partial = await a.call('access.createRole', {
      name: 'Écriture partielle',
      permissions: [cap('history.list', ws), cap('meetings.updateNotes', proj), cap('meetings.updateAgendaPoint', proj), cap('items.get', { kind: 'type', typeKey: 'action', projectId: project.id })],
    });
    await a.call('access.assign', { accountId: mia.id, roleId: partial.id, scope: ws });
    const guest = await a.call('access.createAccount', { name: 'Invité' });
    return { a, project, meeting: meeting.id, owner, lou, mia, guest };
  }
  const leaks = (events: unknown) => JSON.stringify(events).includes(SECRET);

  it('le propriétaire (qui lit la réunion) voit le texte : l’essai est discriminant', async () => {
    const s = await team();
    expect(leaks(await s.a.call('history.list', { projectId: s.project.id }))).toBe(true);
  });

  it('un compte qui ne lit pas la réunion ne voit aucun texte de note dans l’historique (projet et espace)', async () => {
    const s = await team();
    await s.a.call('access.selectAccount', { accountId: s.lou.id });
    expect(leaks(await s.a.call('history.list', { projectId: s.project.id, limit: 1000 }))).toBe(false);
    expect(leaks(await s.a.call('history.list', { limit: 1000 }))).toBe(false);
    expect(leaks(await s.a.call('history.list', { entityId: s.meeting }))).toBe(false);
  });

  it('un invité (aucun rôle, simple participant) n’a pas la lecture de l’historique', async () => {
    const s = await team();
    await s.a.call('meetings.addParticipant', { meetingId: s.meeting, accountId: s.guest.id });
    await s.a.call('access.selectAccount', { accountId: s.guest.id });
    await expect(s.a.call('history.list', { projectId: s.project.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(s.a.call('history.list')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('un compte à écriture partielle (classe réunion), non invité et sans lecture du projet, ne lit pas l’historique de la réunion', async () => {
    const s = await team();
    await s.a.call('access.selectAccount', { accountId: s.mia.id });
    expect(leaks(await s.a.call('history.list', { limit: 1000 }))).toBe(false);
    expect(leaks(await s.a.call('history.list', { projectId: s.project.id, limit: 1000 }))).toBe(false);
  });
});
