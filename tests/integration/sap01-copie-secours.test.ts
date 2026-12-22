/**
 * Constat SAP-01 (audit du 21/12/2026) — copie de secours d'une saisie de réunion pas encore enregistrée, par les appels publics
 * (BackendApp réel, données fictives). La copie est gardée dans la base chiffrée de l'espace, propre au poste : écrite, relue,
 * retirée ; jamais dans `meetings.get`, le Journal, la recherche, le fichier du projet ni les exports de données ; relue après
 * réouverture de l'espace ; effacée avec sa réunion (suppression définitive). Refus : projet clôturé (le retrait reste permis),
 * point inconnu. Avant SAP-01, cette copie était écrite en clair dans le stockage du navigateur (profil du poste).
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { STATION_ONLY_TABLES } from '../../src/backend/modules/backup/export';
import { fileContains } from '../fixtures/sondages/fichiers';

const MARK = 'SECOURS-SAP01-5521';
const GENERAL = `${MARK} sanction disciplinaire envisagée pour un agent`;
const POINT = `${MARK}-POINT relancer le prestataire`;

let root: string;
let app: BackendApp;
let wsDir: string;
let projectId: string;
let meetingId: string;
let pointId: string;

const call = (m: string, p?: unknown) => (app.call as unknown as (m: string, p?: unknown) => Promise<any>)(m, p);
const db = () => app.requireSession().db;
const absent = (x: unknown) => expect(typeof x === 'string' ? x : JSON.stringify(x)).not.toContain(MARK);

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
  root = mkdtempSync(join(tmpdir(), 'pos-sap01-'));
  app = makeApp();
  wsDir = join(root, 'ws', 'espace');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Partenariat', methodKey: 'builtin.simple' })).id;
  meetingId = (await call('meetings.schedule', { projectId, title: 'COPIL', date: '2026-12-08' })).meeting.id;
  pointId = (await call('meetings.addAgendaPoint', { meetingId, title: 'Budget' })).id;
  await call('meetings.updateNotes', { meetingId, generalNotes: 'Note publique enregistrée.' });
});
afterEach(() => {
  app.dispose();
  rmSync(root, { recursive: true, force: true });
});

async function saveCopies() {
  const g = await call('meetings.saveRecovery', { key: `general:${meetingId}`, value: GENERAL });
  const p = await call('meetings.saveRecovery', { key: `notes:${pointId}`, value: POINT });
  const m = await call('meetings.saveRecovery', { key: `minutes:${meetingId}`, value: JSON.stringify({ faits: `${MARK}-CR` }) });
  return { g, p, m };
}

describe('copie de secours d’une saisie de réunion (SAP-01)', () => {
  it('écrite, relue, retirée ; propre au poste ; aucun événement du Journal', async () => {
    const eventsBefore = db().all('SELECT seq FROM events').length;
    const { g, p } = await saveCopies();
    expect(g).toMatchObject({ value: GENERAL });
    expect(typeof g.at).toBe('string');
    expect(await call('meetings.recovery', { key: `general:${meetingId}` })).toEqual(g);
    expect(await call('meetings.recovery', { key: `notes:${pointId}` })).toEqual(p);
    // Une copie vide est une vraie saisie (texte effacé sans enregistrer) : gardée telle quelle.
    expect(await call('meetings.saveRecovery', { key: `notes:${pointId}`, value: '' })).toMatchObject({ value: '' });
    expect(await call('meetings.recovery', { key: `notes:${pointId}` })).toMatchObject({ value: '' });
    // Reprise d'une copie d'une version précédente : gardée à la date de sa saisie ; une date à venir devient « maintenant ».
    const reprise = { key: `notes:${pointId}`, value: '' };
    expect(await call('meetings.saveRecovery', { ...reprise, at: '2026-12-01T08:00:00.000Z' })).toMatchObject({ at: '2026-12-01T08:00:00.000Z' });
    expect((await call('meetings.saveRecovery', { ...reprise, at: '2999-01-01T00:00:00.000Z' })).at < '2999').toBe(true);
    // Rattachée à la réunion, même pour la clé d'un point.
    expect(db().all<{ copy_key: string; meeting_id: string }>('SELECT copy_key, meeting_id FROM meeting_unsaved_copies ORDER BY copy_key')).toEqual([
      { copy_key: `general:${meetingId}`, meeting_id: meetingId },
      { copy_key: `minutes:${meetingId}`, meeting_id: meetingId },
      { copy_key: `notes:${pointId}`, meeting_id: meetingId },
    ]);
    expect(await call('meetings.saveRecovery', { key: `general:${meetingId}`, value: null })).toBeNull();
    expect(await call('meetings.recovery', { key: `general:${meetingId}` })).toBeNull();
    expect(db().all('SELECT seq FROM events').length).toBe(eventsBefore);
    absent(db().all('SELECT * FROM events'));
    const meetings = BACKEND_MODULES.find((m) => m.id === 'meetings')!;
    expect(meetings.replication?.stationTables).toContain('meeting_unsaved_copies');
    expect(meetings.replication?.uncapturedMethods).toContain('meetings.saveRecovery');
    expect(STATION_ONLY_TABLES.has('meeting_unsaved_copies')).toBe(true);
  });

  it('jamais dans meetings.get, la liste, le brouillon ni la recherche', async () => {
    await saveCopies();
    absent(await call('meetings.get', { meetingId }));
    absent(await call('meetings.list', { projectId }));
    absent(await call('meetings.generateMinutes', { meetingId }));
    const hits = await call('search.run', { query: MARK });
    expect(hits.total).toBe(0);
  });

  it('absente du fichier du projet et des exports de données (complet et anonymisé)', async () => {
    await saveCopies();
    await call('projectfile.createSigner', {});
    const pf = join(root, 'partenariat.posprojet');
    await call('projectfile.build', { projectId, filePath: pf, plain: true });
    expect(fileContains(pf, 'Note publique enregistrée.')).toBe(true);
    expect(fileContains(pf, MARK)).toBe(false);
    const full = join(root, 'complet.json');
    await call('backup.exportData', { destination: full, plain: true });
    expect(readFileSync(full, 'utf8')).toContain('Note publique enregistrée.');
    expect(readFileSync(full, 'utf8')).not.toContain(MARK);
    expect(readFileSync(full, 'utf8')).not.toContain('meeting_unsaved_copies');
    const anon = join(root, 'anonyme.json');
    await call('backup.exportData', { destination: anon, plain: true, privacy: { anonymizeOthers: true } });
    expect(readFileSync(anon, 'utf8')).not.toContain(MARK);
  });

  it('dans la base chiffrée : jamais en clair dans le dossier de l’espace ; relue après réouverture', async () => {
    await saveCopies();
    app.dispose();
    const { readdirSync, statSync } = await import('node:fs');
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));
    for (const f of walk(wsDir)) expect(fileContains(f, MARK), f).toBe(false);
    app = makeApp();
    await app.call('workspace.open', { directory: wsDir });
    expect(await call('meetings.recovery', { key: `general:${meetingId}` })).toMatchObject({ value: GENERAL });
  });

  it('refus : projet clôturé (retrait permis, lecture gardée), point inconnu, clé mal formée', async () => {
    await expect(call('meetings.saveRecovery', { key: 'notes:point-inconnu', value: 'x' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await call('meetings.recovery', { key: 'notes:point-inconnu' })).toBeNull();
    await expect(call('meetings.saveRecovery', { key: `autre:${meetingId}`, value: 'x' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(call('meetings.recovery', { key: 'general:' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await saveCopies();
    const p = await call('projects.get', { id: projectId });
    await call('projects.close', { id: projectId, rev: p.project.rev, kind: 'approved', comment: 'Fin de l’essai' });
    await expect(call('meetings.saveRecovery', { key: `general:${meetingId}`, value: 'après la clôture' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await call('meetings.recovery', { key: `general:${meetingId}` })).toMatchObject({ value: GENERAL });
    expect(await call('meetings.saveRecovery', { key: `general:${meetingId}`, value: null })).toBeNull();
    expect(await call('meetings.recovery', { key: `general:${meetingId}` })).toBeNull();
  });

  it('refus : projet rendu depuis ce poste ; l’écran ne pourrait plus proposer la copie', async () => {
    db().run(
      `INSERT INTO project_relays (id, project_id, role, kind, state, closed_reason, offer_id, opened_at, closed_at)
       VALUES ('r1', ?, 'holds', 'lend', 'closed', 'handed_back', 'o1', '2026-12-01T08:00:00.000Z', '2026-12-02T08:00:00.000Z')`,
      projectId,
    );
    expect((await call('meetings.get', { meetingId })).editable.content).toBe(false);
    await expect(call('meetings.saveRecovery', { key: `general:${meetingId}`, value: GENERAL })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await call('meetings.saveRecovery', { key: `general:${meetingId}`, value: null })).toBeNull();
  });

  it('point retiré de l’ordre du jour : sa copie, sans objet, est effacée à la lecture', async () => {
    await saveCopies();
    await call('meetings.removeAgendaPoint', { id: pointId });
    expect(await call('meetings.recovery', { key: `notes:${pointId}` })).toBeNull();
    expect(db().all<{ copy_key: string }>('SELECT copy_key FROM meeting_unsaved_copies ORDER BY copy_key').map((r) => r.copy_key)).toEqual([`general:${meetingId}`, `minutes:${meetingId}`]);
  });

  it('effacée avec sa réunion (suppression définitive, D-326)', async () => {
    await saveCopies();
    await call('items.delete', { id: meetingId, rev: (await call('items.get', { id: meetingId })).rev });
    await call('trash.purge', { projectId, targets: [{ kind: 'item', id: meetingId }] });
    expect(db().all('SELECT * FROM meeting_unsaved_copies')).toEqual([]);
  });
});
