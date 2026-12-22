/**
 * FDP-04 (audit du 2026-12-21, D-465) — verrouillage de l'espace, partie locale réelle : l'espace est fermé et sa clé oubliée comme à
 * une fermeture normale ; jamais pendant un enregistrement ou un geste en cours, ni pour un espace que ce poste rouvre sans mot de
 * passe ; la saisie mise à l'abri attend dans la base chiffrée et n'en sort pas (Journal, export).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

const WS_PW = 'essai-chiffrement';
const TEXTE = 'Texte mis à l’abri 5R8T';
const NOTICE = { purpose: 'Rédiger le compte rendu', controller: 'Direction de projet', recipients: 'Membres', contact: 'projet@exemple.invalid', other: '' };

const envs: TestEnv[] = [];
afterEach(() => {
  for (const e of envs.splice(0)) e.cleanup();
});

async function open(remember = false): Promise<{ e: TestEnv; app: BackendApp; directory: string; projectId: string }> {
  const e = testEnv();
  envs.push(e);
  const app = e.makeApp();
  const directory = join(e.workspacesDir, 'verrou');
  await app.call('workspace.create', { directory, name: 'Verrou', password: WS_PW, ...(remember ? { rememberOnStation: true } : {}) });
  const projectId = (await app.call('projects.create', { name: 'Salle des fêtes', methodKey: 'builtin.simple' })).id;
  return { e, app, directory, projectId };
}

const keep = (app: BackendApp, projectId: string | null, value: string | null = TEXTE) =>
  app.call('ui.keepUnsaved', { place: 'Salle des fêtes', route: projectId ? { kind: 'project', projectId } : null, projectId, fields: [{ label: 'Titre', value }] });

describe('verrouillage de l’espace', () => {
  it('ferme l’espace, oublie la clé, garde le dernier espace ; le mot de passe rouvre tout, saisie comprise', async () => {
    const { app, directory, projectId } = await open();
    await keep(app, projectId);
    expect(await app.lockReadiness()).toBe('ready');
    expect(await app.lockWorkspace('session')).toBe('locked');

    expect(await app.call('workspace.current')).toBeNull();
    expect(app.settings.get().lastWorkspace).toBe(directory);
    const startup = await app.call('app.startup');
    expect(startup).toMatchObject({ lastWorkspace: directory, reopenError: { code: 'WORKSPACE_KEY_NEEDED', details: { passwordSet: true, locked: { reason: 'session', name: 'Verrou' } } } });
    // Clé oubliée : sans mot de passe, l'espace ne se rouvre pas.
    await expect(app.call('workspace.open', { directory })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED' });
    await app.call('workspace.open', { directory, password: WS_PW });
    const [copy] = await app.call('ui.unsaved');
    expect(copy).toMatchObject({ place: 'Salle des fêtes', route: { kind: 'project', projectId }, fields: [{ label: 'Titre', value: TEXTE }] });
    await app.call('ui.discardUnsaved', { id: copy!.id });
    expect(await app.call('ui.unsaved')).toEqual([]);
    expect(await app.lockWorkspace('idle')).toBe('locked');
    // Déjà fermé : rien à verrouiller.
    expect([await app.lockReadiness(), await app.lockWorkspace('idle')]).toEqual(['none', 'none']);
  });

  it('espace retenu sur ce poste : rien à verrouiller', async () => {
    const { app } = await open(true);
    expect([await app.lockReadiness(), await app.lockWorkspace('session')]).toEqual(['none', 'none']);
    expect(await app.call('workspace.current')).not.toBeNull();
  });

  it('enregistrement en cours ou en pause : plus tard', async () => {
    const { app, projectId } = await open();
    await app.call('recordings.setNotice', { notice: NOTICE });
    const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-10-01' })).meeting.id;
    await app.call('meetings.addParticipant', { meetingId, name: 'Alice', role: 'Cheffe de projet' });
    await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    const capture = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    expect([await app.lockReadiness(), await app.lockWorkspace('session', 0)]).toEqual(['busy', 'busy']);
    await app.call('recordings.pauseCapture', { captureId: capture.id });
    expect(app.microphone.isMicrophoneArmed()).toBe(false);
    expect([await app.lockReadiness(), await app.lockWorkspace('session', 0)]).toEqual(['busy', 'busy']);
    await app.call('recordings.abortCapture', { captureId: capture.id });
    expect(await app.lockReadiness()).toBe('ready');
  });

  it('extension en cours d’exécution : plus tard', async () => {
    const { app } = await open();
    const db = app.currentSession!.db;
    // Exécution écrite telle que `ExtensionService` la laisse pendant son travail ; aucune extension réelle n'est utile ici.
    db.exec('PRAGMA foreign_keys = OFF');
    db.run("INSERT INTO extension_runs (id, extension_id, version, started_at, started_by, outcome) VALUES ('essai', 'essai', '1.0.0', '2026-10-01T08:00:00.000Z', 'Essai', 'running')");
    expect([await app.lockReadiness(), await app.lockWorkspace('session', 0)]).toEqual(['busy', 'busy']);
    db.run("UPDATE extension_runs SET outcome = 'completed' WHERE id = 'essai'");
    expect(await app.lockReadiness()).toBe('ready');
  });

  it('geste groupé en cours : attendu, puis verrouillé', async () => {
    const { app } = await open();
    const lot = (await app.invoke('batch.begin', {})) as { ok: true; data: { id: string } };
    expect([await app.lockReadiness(), await app.lockWorkspace('suspend', 0)]).toEqual(['busy', 'busy']);
    const waiting = app.lockWorkspace('suspend');
    await app.invoke('batch.commit', { id: lot.data.id }, { batch: lot.data.id });
    expect(await waiting).toBe('locked');
  });

  it('réglage du poste : 15 minutes, modifiable, « jamais » possible, bornes tenues', async () => {
    const { app } = await open();
    expect(await app.call('workspace.lockSettings')).toEqual({ afterMinutes: 15 });
    expect(await app.call('workspace.setLockAfter', { minutes: null })).toEqual({ afterMinutes: null });
    expect(await app.call('workspace.setLockAfter', { minutes: 30 })).toEqual({ afterMinutes: 30 });
    for (const minutes of [0, 481, 2.5]) await expect(app.call('workspace.setLockAfter', { minutes })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(app.settings.get().lockAfterMinutes).toBe(30);
  });
});

describe('saisie mise à l’abri', () => {
  it('chiffrée sur le disque, absente du Journal et de l’export de l’espace', async () => {
    const { e, app, directory, projectId } = await open();
    await keep(app, projectId);
    expect(JSON.stringify(await app.call('history.list', { limit: 200 }))).not.toContain(TEXTE);
    const destination = join(e.root, 'export.json');
    await app.call('backup.exportData', { destination, plain: true });
    expect(readFileSync(destination, 'utf8')).toContain('Salle des fêtes');
    await app.lockWorkspace('session');
    for (const root of [directory, e.settingsDir, destination]) {
      const files = statSync(root).isFile() ? [root] : readdirSync(root, { recursive: true, encoding: 'utf8' }).map((n) => join(root, n)).filter((p) => statSync(p).isFile());
      expect(files.length).toBeGreaterThan(0);
      expect(files.filter((p) => readFileSync(p).includes(TEXTE))).toEqual([]);
    }
  });

  it('effacement définitif d’un projet : sa saisie part avec lui, celle d’ailleurs reste', async () => {
    const { app, projectId } = await open();
    await keep(app, projectId);
    await keep(app, null, 'Autre écran');
    const { project } = await app.call('projects.get', { id: projectId });
    await app.call('projects.delete', { id: projectId, rev: project.rev });
    await app.call('trash.purgeProject', { projectId, confirmName: 'Salle des fêtes' });
    expect((await app.call('ui.unsaved')).map((c) => c.fields[0]!.value)).toEqual(['Autre écran']);
  });
});
