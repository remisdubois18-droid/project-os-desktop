/**
 * Mandat D-288, tranche r3-avant (RD-2g, décision D-299 du propriétaire) — notes privées de l'animateur, par les appels publics
 * (BackendApp réel, données fictives). Une note privée reste sur ce poste, dans une zone à part : elle n'apparaît ni dans
 * `meetings.get`, ni dans le brouillon (génération, régénération), ni dans la version publiée et ses exports HTML et DOCX, ni dans
 * l'empreinte du brouillon, ni au Journal, ni dans `sync_ops`, ni dans le fichier du projet, ni dans le dossier du projet (D-303),
 * ni dans l'export des données (complet et anonymisé), ni dans la recherche, ni dans la copie d'un invité. Elle est gardée par la
 * sauvegarde complète (relue après restauration) et relue après réouverture. Refus : projet clôturé, point d'une autre réunion,
 * compte en lecture seule ; en espace d'équipe (hors V1), rien n'est montré ni écrit.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { MeetingService } from '../../src/backend/modules/meetings/service';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { fileContains } from '../fixtures/sondages/fichiers';
import { dispatcherOf } from '../helpers/backend-internals';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';

const GENERAL = 'PRIVE-GENERAL-7781 Marie Martin hésite sur le budget';
const POINT = 'PRIVE-POINT-7782 relancer Paul Durand en aparté';
const MARK_G = 'PRIVE-GENERAL-7781';
const MARK_P = 'PRIVE-POINT-7782';

let root: string;
let app: BackendApp;
let wsDir: string;
let projectId: string;
let meetingId: string;
let budget: { id: string };
let divers: { id: string };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (m: string, p?: unknown) => (app.call as unknown as (m: string, p?: unknown) => Promise<any>)(m, p);
const db = () => app.requireSession().db;
const absent = (x: unknown) => {
  const t = typeof x === 'string' ? x : JSON.stringify(x);
  expect(t).not.toContain(MARK_G);
  expect(t).not.toContain(MARK_P);
};
const fileAbsent = (path: string) => {
  expect(fileContains(path, MARK_G), path).toBe(false);
  expect(fileContains(path, MARK_P), path).toBe(false);
};

const makeApp = () =>
  new BackendApp({
    settingsDir: join(root, 'settings'),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(root, 'ws'),
    defaultUserName: 'Claire',
    secrets: new MemorySecretStore(),
    codeRequirement: 'off',
  });

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'pos-r3-notes-'));
  app = makeApp();
  wsDir = join(root, 'ws', 'espace');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Partenariat', methodKey: 'builtin.simple' })).id;
  meetingId = (await call('meetings.schedule', { projectId, title: 'COPIL du partenaire', date: '2026-12-08' })).meeting.id;
  budget = await call('meetings.addAgendaPoint', { meetingId, title: 'Budget' });
  divers = await call('meetings.addAgendaPoint', { meetingId, title: 'Divers' });
  await call('meetings.updateNotes', { meetingId, generalNotes: 'Note publique : séance ouverte à 9 h.' });
  await call('meetings.updateAgendaPoint', { id: budget.id, notes: 'Budget validé par le comité.' });
});
afterEach(() => {
  app.dispose();
  rmSync(root, { recursive: true, force: true });
});

async function savePrivate() {
  await call('meetings.savePrivateNotes', { meetingId, agendaId: null, text: GENERAL });
  return call('meetings.savePrivateNotes', { meetingId, agendaId: budget.id, text: POINT });
}

describe('notes privées (RD-2g, D-299)', () => {
  it('écrites et relues à part ; jamais dans meetings.get ; aucun événement du Journal ; aucune opération captée', async () => {
    const eventsBefore = db().all('SELECT seq FROM events').length;
    const opsBefore = db().all('SELECT rowid FROM sync_ops').length;
    const r = await savePrivate();
    expect(r).toEqual({ available: true, general: GENERAL, points: [{ agendaId: budget.id, text: POINT }] });
    expect(await call('meetings.privateNotes', { meetingId })).toEqual(r);
    absent(await call('meetings.get', { meetingId }));
    absent(await call('meetings.list', { projectId }));
    absent(await call('meetings.minutesSource', { meetingId }));
    absent(await call('meetings.preparation', { meetingId }));
    expect(db().all('SELECT seq FROM events').length).toBe(eventsBefore);
    absent(db().all('SELECT * FROM events'));
    expect(db().all('SELECT rowid FROM sync_ops').length).toBe(opsBefore);
    absent(db().all('SELECT * FROM sync_ops'));
    // Règle de capture du répartiteur (un espace seul n'a pas de journal d'opérations : la règle elle-même est vérifiée) :
    // la note privée n'est jamais captée ni transportée ; la modalité et le lien, si (table répliquée).
    const dispatcher = dispatcherOf(app);
    expect(dispatcher.uncapturedReason('meetings.savePrivateNotes', { meetingId, agendaId: null, text: GENERAL })).toBe('declared');
    expect(dispatcher.uncapturedReason('meetings.setAccess', { meetingId, modality: 'remote', accessLink: null })).toBeNull();
    const meetings = BACKEND_MODULES.find((m) => m.id === 'meetings')!;
    expect(meetings.replication?.stationTables).toContain('meeting_private_notes');
    expect(meetings.replication?.replicatedTables).not.toContain('meeting_private_notes');
    // Texte vide : la note est retirée.
    const cleared = await call('meetings.savePrivateNotes', { meetingId, agendaId: budget.id, text: '   ' });
    expect(cleared).toEqual({ available: true, general: GENERAL, points: [] });
  });

  it('absente du brouillon, de la régénération, de l’empreinte, de la version publiée et des exports HTML et DOCX', async () => {
    const draft = await call('meetings.generateMinutes', { meetingId });
    expect(JSON.stringify(draft)).toContain('Budget validé par le comité.');
    await savePrivate();
    // Empreinte : la note privée ne périme pas le brouillon.
    expect((await call('meetings.get', { meetingId })).minutesDraft.sourceChanged).toBe(false);
    const regen = await call('meetings.generateMinutes', { meetingId, expectedRev: draft.rev });
    absent(regen);
    const v = await call('meetings.publishMinutes', { meetingId });
    absent(v);
    const html = await call('meetings.exportMinutes', { meetingId, version: v.version, format: 'html' });
    expect(readFileSync(html.attachment.absolutePath, 'utf8')).toContain('Budget validé par le comité.');
    fileAbsent(html.attachment.absolutePath);
    const docx = await call('meetings.exportMinutes', { meetingId, version: v.version, format: 'docx' });
    expect(fileContains(docx.attachment.absolutePath, 'Budget valid')).toBe(true);
    fileAbsent(docx.attachment.absolutePath);
  });

  it('absente de la recherche et de la copie d’un invité', async () => {
    await savePrivate();
    const hits = await call('search.run', { query: 'PRIVE' });
    absent(hits);
    expect(hits.total).toBe(0);
    expect((await call('search.run', { query: 'séance ouverte' })).total).toBeGreaterThan(0);
    const guest = app.requireSession().service('meetings', (s) => new MeetingService(s)).guestDocument(meetingId);
    expect(guest).not.toBeNull();
    absent(guest);
  });

  it('absente du fichier du projet, du dossier du projet et des exports de données (complet et anonymisé)', async () => {
    await savePrivate();
    await call('projectfile.createSigner', {});
    const pf = join(root, 'partenariat.posprojet');
    await call('projectfile.build', { projectId, filePath: pf, plain: true });
    // Contrôle positif : le fichier est lisible et porte la note publique du point.
    expect(fileContains(pf, 'Budget validé par le comité.')).toBe(true);
    fileAbsent(pf);
    const dossier = await call('backup.exportProjectDossier', { projectId, destination: join(root, 'dossier.zip'), plain: true });
    expect(fileContains(dossier.path, 'Budget validé par le comité.')).toBe(true);
    fileAbsent(dossier.path);
    const full = join(root, 'complet.json');
    await call('backup.exportData', { destination: full, plain: true });
    expect(readFileSync(full, 'utf8')).toContain('Budget validé par le comité.');
    fileAbsent(full);
    expect(readFileSync(full, 'utf8')).not.toContain('meeting_private_notes');
    const anon = join(root, 'anonyme.json');
    await call('backup.exportData', { destination: anon, plain: true, privacy: { anonymizeOthers: true } });
    expect(readFileSync(anon, 'utf8')).toContain('Budget validé par le comité.');
    fileAbsent(anon);
  });

  it('gardée par la sauvegarde complète : relue après restauration ; relue après réouverture de l’espace', async () => {
    await savePrivate();
    const archive = join(root, 'sauvegarde.zip');
    await call('backup.create', { destination: archive });
    expect(fileContains(archive, MARK_G)).toBe(true);
    const copy = join(root, 'restaure');
    await call('backup.restore', { path: archive, directory: copy });
    const restored = new SqliteDb(join(copy, 'workspace.sqlite'));
    try {
      expect(restored.all<{ text: string }>('SELECT text FROM meeting_private_notes ORDER BY text').map((r) => r.text)).toEqual([POINT, GENERAL].sort());
    } finally {
      restored.close?.();
    }
    app.dispose();
    app = makeApp();
    await app.call('workspace.open', { directory: wsDir });
    expect(await call('meetings.privateNotes', { meetingId })).toEqual({ available: true, general: GENERAL, points: [{ agendaId: budget.id, text: POINT }] });
  });

  it('refus : point d’une autre réunion, projet clôturé (lecture gardée)', async () => {
    const other = (await call('meetings.schedule', { projectId, title: 'Autre réunion', date: '2026-12-20' })).meeting.id;
    await expect(call('meetings.savePrivateNotes', { meetingId: other, agendaId: budget.id, text: 'x' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await savePrivate();
    const p = await call('projects.get', { id: projectId });
    await call('projects.close', { id: projectId, rev: p.project.rev, kind: 'approved', comment: 'Fin de l’essai' });
    await expect(call('meetings.savePrivateNotes', { meetingId, agendaId: divers.id, text: 'après la clôture' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await call('meetings.privateNotes', { meetingId })).points).toEqual([{ agendaId: budget.id, text: POINT }]);
  });

  it('espace d’équipe simulé : lecture seule refusée à l’écriture ; rien n’est montré ni écrit en espace d’équipe', async () => {
    await savePrivate();
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const reader = await app.call('access.createAccount', { name: 'Paul Durand' });
    const READS: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } };
    const role = await app.call('access.createRole', { name: 'Lecture seule', permissions: [READS] });
    await app.call('access.assign', { accountId: reader.id, roleId: role.id, scope: { kind: 'project', projectId } });
    await app.call('access.selectAccount', { accountId: reader.id });
    await expect(call('meetings.savePrivateNotes', { meetingId, agendaId: null, text: 'x' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await call('meetings.privateNotes', { meetingId })).toEqual({ available: false, general: '', points: [] });
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(await call('meetings.privateNotes', { meetingId })).toEqual({ available: false, general: '', points: [] });
    await expect(call('meetings.savePrivateNotes', { meetingId, agendaId: null, text: 'en équipe' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(db().all<{ text: string }>('SELECT text FROM meeting_private_notes').map((r) => r.text).sort()).toEqual([GENERAL, POINT].sort());
  });
});
