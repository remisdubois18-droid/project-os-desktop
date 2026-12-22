/**
 * FDP-04 (audit du 2026-12-21, D-465) — verrouillage de l'espace, partie locale réelle : l'espace est fermé et sa clé oubliée comme à
 * une fermeture normale ; jamais pendant un enregistrement ou un geste en cours, ni pour un espace que ce poste rouvre sans mot de
 * passe ; la saisie mise à l'abri attend dans la base chiffrée et n'en sort pas (Journal, export).
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { uiMigrations } from '../../src/backend/modules/ui';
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

describe('V-08 : une saisie mise à l’abri n’est proposée qu’à son auteur, sur son poste', () => {
  /** Autre poste de la même équipe ; `profile` : la même personne y travaille aussi (dossier des réglages repris). */
  const station = (e: TestEnv, name: string, userName: string, profile?: { id: string; name: string }): BackendApp => {
    const app = e.makeApp({ settingsDir: join(e.root, name), defaultUserName: userName });
    if (profile) app.settings.update((s) => void (s.profile = { ...profile }));
    return app;
  };
  const reopen = async (from: BackendApp, to: BackendApp, directory: string) => {
    expect(await from.lockWorkspace('session')).toBe('locked');
    await to.call('workspace.open', { directory, password: WS_PW });
  };

  it('autre personne : elle sait qu’un texte attend, jamais ce qu’il contient ; sans confirmation, elle ne peut ni le lire ni l’effacer', async () => {
    const { e, app: alice, directory, projectId } = await open();
    const { id } = await keep(alice, projectId);
    const bob = station(e, 'poste-bob', 'Bob');
    await reopen(alice, bob, directory);

    expect(await bob.call('ui.unsaved')).toEqual([]);
    const waiting = await bob.call('ui.unsavedWaiting');
    expect(waiting).toEqual([{ id, person: 'Testeur', by: alice.profile().id, mine: false, at: expect.any(String) }]);
    expect(JSON.stringify(waiting)).not.toContain('Salle des fêtes');
    for (const method of ['ui.claimUnsaved', 'ui.discardUnsaved'] as const) await expect(bob.call(method, { id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(bob.call('ui.readOtherUnsaved', { id } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    // Ce que Bob écrit est à lui, sans toucher au texte d'Alice.
    await keep(bob, projectId, 'Texte de Bob');
    expect((await bob.call('ui.unsaved')).map((c) => c.fields[0]!.value)).toEqual(['Texte de Bob']);

    await reopen(bob, alice, directory);
    expect(await alice.call('ui.unsaved')).toMatchObject([{ id, authorKnown: true, fields: [{ label: 'Titre', value: TEXTE }] }]);
    expect(await alice.call('ui.unsavedWaiting')).toMatchObject([{ person: 'Bob', mine: false }]);
  });

  it('autre personne, après confirmation : elle lit sans rien changer ; elle efface, et le Journal le dit sans le texte', async () => {
    const { e, app: alice, directory, projectId } = await open();
    const { id } = await keep(alice, projectId);
    const bob = station(e, 'poste-bob', 'Bob');
    await reopen(alice, bob, directory);
    const row = () => bob.currentSession!.db.get('SELECT * FROM ui_unsaved_copies WHERE id = ?', id);
    const before = row();
    expect(await bob.call('ui.readOtherUnsaved', { id, confirmed: true })).toMatchObject({ id, place: 'Salle des fêtes', fields: [{ label: 'Titre', value: TEXTE }] });
    // Lire ne la prend pas : elle attend toujours son auteur.
    expect(row()).toEqual(before);
    expect(await bob.call('ui.unsaved')).toEqual([]);

    await bob.call('ui.discardUnsaved', { id, confirmedOther: true });
    expect(await bob.call('ui.unsavedWaiting')).toEqual([]);
    await expect(bob.call('ui.readOtherUnsaved', { id, confirmed: true })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const journal = await bob.call('history.list', { limit: 200 });
    expect(journal.find((x) => x.action === 'ui.unsaved_discarded')?.data).toEqual({ person: 'Testeur', keptAt: expect.any(String), summary: 'Texte non enregistré de « Testeur » supprimé sans être repris' });
    expect(JSON.stringify(journal)).not.toContain(TEXTE);
  });

  it('le verrou de l’espace n’est jamais contourné : espace ouvert ailleurs, rien à lire ni à effacer ; espace repris, l’effacement est refusé', async () => {
    const { e, app: alice, directory, projectId } = await open();
    const { id } = await keep(alice, projectId);
    const bob = station(e, 'poste-bob', 'Bob');
    const count = (app: BackendApp) => app.currentSession!.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM ui_unsaved_copies')!.n;
    // Alice a l'espace ouvert : Bob ne l'ouvre pas, et aucun de ces gestes n'atteint la base.
    await expect(bob.call('workspace.open', { directory, password: WS_PW })).rejects.toMatchObject({ code: 'WORKSPACE_LOCKED' });
    await expect(bob.call('ui.readOtherUnsaved', { id, confirmed: true })).rejects.toMatchObject({ code: 'WORKSPACE_NOT_OPEN' });
    await expect(bob.call('ui.discardUnsaved', { id, confirmedOther: true })).rejects.toMatchObject({ code: 'WORKSPACE_NOT_OPEN' });
    expect(count(alice)).toBe(1);

    // Bob l'a ouvert, puis Alice le reprend depuis son poste : la session de Bob n'écrit plus.
    await reopen(alice, bob, directory);
    const owner = join(directory, '.project-os.lock');
    const file = readdirSync(owner).map((n) => join(owner, n)).find((p) => p.endsWith('.json'))!;
    const info = JSON.parse(readFileSync(file, 'utf8')) as { since: string };
    writeFileSync(file, JSON.stringify({ ...info, host: 'poste-de-bob' }));
    await alice.call('workspace.open', { directory, password: WS_PW, takeOverLock: { host: 'poste-de-bob', since: info.since } });
    for (const act of [() => bob.call('ui.readOtherUnsaved', { id, confirmed: true }), () => bob.call('ui.discardUnsaved', { id, confirmedOther: true })]) {
      await expect(act()).rejects.toMatchObject({ code: 'WORKSPACE_LOCKED', details: { lockLost: true } });
    }
    expect((await alice.call('ui.unsaved')).map((c) => c.id)).toEqual([id]);
  });

  it('même personne sur un autre poste : rien d’office, elle la reprend d’un geste', async () => {
    const { e, app: first, directory, projectId } = await open();
    const { id } = await keep(first, projectId);
    const second = station(e, 'second-poste', 'Testeur', first.profile());
    await reopen(first, second, directory);
    expect(await second.call('ui.unsaved')).toEqual([]);
    expect(await second.call('ui.unsavedWaiting')).toMatchObject([{ id, mine: true }]);
    await second.call('ui.claimUnsaved', { id });
    expect(await second.call('ui.unsaved')).toMatchObject([{ id, fields: [{ label: 'Titre', value: TEXTE }] }]);
    expect(await second.call('ui.unsavedWaiting')).toEqual([]);
    await second.call('ui.discardUnsaved', { id });
    await expect(second.call('ui.claimUnsaved', { id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('saisie gardée par une version précédente, sans auteur : toujours proposée, jamais perdue', async () => {
    const { e, app, directory } = await open();
    app.currentSession!.db.run(
      "INSERT INTO ui_unsaved_copies (id, project_id, place, route, fields, created_at) VALUES ('ancienne', NULL, 'Projets', NULL, ?, '2026-12-20T10:00:00.000Z')",
      JSON.stringify([{ label: 'Titre', value: TEXTE }]),
    );
    expect(await app.call('ui.unsaved')).toMatchObject([{ id: 'ancienne', authorKnown: false, fields: [{ label: 'Titre', value: TEXTE }] }]);
    const bob = station(e, 'poste-bob', 'Bob');
    await reopen(app, bob, directory);
    expect(await bob.call('ui.unsaved')).toMatchObject([{ id: 'ancienne' }]);
    await bob.call('ui.discardUnsaved', { id: 'ancienne' });
    expect(await bob.call('ui.unsaved')).toEqual([]);
  });

  it('espace d’une version précédente : la mise à jour garde les saisies déjà à l’abri', () => {
    const db = new SqliteDb(':memory:');
    try {
      for (const m of uiMigrations.filter((x) => x.id < 'ui.0003')) m.up(db);
      db.run("INSERT INTO ui_unsaved_copies (id, project_id, place, route, fields, created_at) VALUES ('ancienne', NULL, 'Projets', NULL, '[]', '2026-12-20T10:00:00.000Z')");
      for (const m of uiMigrations.filter((x) => x.id >= 'ui.0003')) m.up(db);
      expect(db.get('SELECT id, place, kept_by, station_id, about_kind, about_id FROM ui_unsaved_copies')).toEqual({ id: 'ancienne', place: 'Projets', kept_by: null, station_id: null, about_kind: null, about_id: null });
    } finally {
      db.close();
    }
  });

  it('« Tout ce qui la concerne » : le texte d’une autre personne est signalé, sans son contenu ; rien au Journal', async () => {
    const { e, app: alice, directory, projectId } = await open();
    await alice.call('people.add', { name: 'Claire Morel' });
    await keep(alice, projectId, `Appeler Claire Morel : ${TEXTE}`);
    const id = (await alice.call('people.list')).people.find((p) => p.name === 'Claire Morel')!.id;
    const seen = async (app: BackendApp) => JSON.stringify(await app.call('people.everything', { id }));
    expect(await seen(alice)).toContain(TEXTE);
    const bob = station(e, 'poste-bob', 'Bob');
    await reopen(alice, bob, directory);
    const read = await seen(bob);
    expect(read).toContain('Un texte non enregistré de « Testeur » cite cette personne.');
    expect(read).not.toContain(TEXTE);
    // L'auteur cherché par son nom : son texte est compté, sans dire de quel projet il vient.
    await bob.call('people.add', { name: 'Testeur' });
    const author = (await bob.call('people.list')).people.find((p) => p.name === 'Testeur')!.id;
    const counted = JSON.stringify((await bob.call('people.everything', { id: author })).groups.flatMap((g) => g.entries).filter((x) => x.label.startsWith('Saisie')));
    expect(counted).toContain('1 ligne porte son nom d’auteur');
    expect(counted).not.toContain('Salle des fêtes');
    expect(JSON.stringify(await bob.call('history.list', { limit: 200 }))).not.toContain(TEXTE);
  });
});

describe('V-13 : une saisie mise à l’abri dit à quelle fiche elle appartient', () => {
  const about = async (app: BackendApp, ref: { kind: 'item' | 'meeting' | 'document' | 'method'; id: string } | null) => {
    const { id } = await app.call('ui.keepUnsaved', { place: 'Salle des fêtes', route: null, projectId: null, about: ref, fields: [{ label: 'Commentaire', value: TEXTE }] });
    return async () => (await app.call('ui.unsaved')).find((c) => c.id === id)!;
  };

  it('élément : référence et titre du moment ; supprimé, il est dit supprimé et le texte reste', async () => {
    const { app, projectId } = await open();
    const item = await app.call('items.create', { projectId, typeKey: 'action', title: 'Commander les chaises' });
    const copy = await about(app, { kind: 'item', id: item.id });
    expect((await copy()).about).toEqual({ kind: 'item', id: item.id, state: 'present', ref: item.ref, title: 'Commander les chaises', projectId });
    const renamed = await app.call('items.update', { id: item.id, rev: item.rev, title: 'Louer les chaises' });
    expect((await copy()).about?.title).toBe('Louer les chaises');
    await app.call('items.delete', { id: item.id, rev: renamed.rev });
    expect(await copy()).toMatchObject({ about: { state: 'trashed', ref: item.ref, title: 'Louer les chaises' }, fields: [{ value: TEXTE }] });
    const lost = await about(app, { kind: 'item', id: 'inconnu' });
    expect(await lost()).toMatchObject({ about: { state: 'gone', ref: null, title: null }, fields: [{ value: TEXTE }] });
  });

  it('réunion et brouillon de méthode : leur nom ; page sans fiche ou saisie déjà gardée : rien d’inventé', async () => {
    const { app, projectId } = await open();
    const meeting = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-10-01' })).meeting;
    expect((await (await about(app, { kind: 'meeting', id: meeting.id }))()).about).toMatchObject({ kind: 'meeting', state: 'present', title: 'Comité', projectId });
    const m = app.currentSession!.db.get<{ method_key: string; version: string; name: string }>('SELECT method_key, version, name FROM method_versions LIMIT 1')!;
    expect((await (await about(app, { kind: 'method', id: `${m.method_key}@${m.version}` }))()).about).toMatchObject({ state: 'present', ref: m.version, title: m.name });
    expect((await (await about(app, { kind: 'method', id: `${m.method_key}@99.0.0` }))()).about).toMatchObject({ state: 'gone' });
    expect((await (await about(app, null))()).about).toBeNull();
    await keep(app, projectId);
    expect((await app.call('ui.unsaved')).filter((c) => c.about === null)).toHaveLength(2);
  });
});
