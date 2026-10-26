/**
 * P4C (UC-02, UC-27, UC-42 ; décision D-33) — « Dossier des documents » sur un poste neuf : la restauration d'une
 * sauvegarde et la jonction d'équipe prennent le dossier partagé de ce poste (`documentsFolderPath`) au lieu de
 * s'arrêter dans l'impasse de P4B. Backend réel ; le « poste neuf » est une autre application (autres réglages). La
 * jonction s'adresse à un faux point qui sert l'archive d'un espace dont les documents sont dans le dossier partagé.
 */
import { existsSync, mkdirSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SYNC_PROTOCOL_V2 } from '../../src/core/sync';
import type { Binding } from '../../src/core/contracts/api/documents';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';
import { readFileSync } from 'node:fs';

const TOKEN = 'jeton-de-compte-0123456789-abcdefghij';
let env: TestEnv;
let app: BackendApp;
let dir: string;
let shared: string;
let projectId: string;
let templateId: string;
let archive: string;
let documentId: string;
let workspaceId: string;
let point: Server | null = null;

const failure = async (p: Promise<unknown>) => {
  try {
    await p;
    return null;
  } catch (e) {
    return e as { code?: string; message: string; details?: Record<string, unknown> };
  }
};

/** Poste neuf : autre application, autres réglages, qui ne connaît pas le dossier partagé. */
const newStation = () => env.makeApp({ settingsDir: join(env.root, 'reglages-poste-neuf') });

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  dir = join(env.workspacesDir, 'ws');
  shared = join(env.root, 'partage');
  mkdirSync(shared, { recursive: true });
  workspaceId = (await app.call('workspace.create', { directory: dir, name: 'WS' })).id;
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'P', code: 'P', methodKey: NOTE_METHOD_KEY })).id;
  const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte', 'note.odt'), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  templateId = t.id;
  await app.call('documents.setFolder', { folderPath: shared });
  documentId = (await app.call('documents.generate', { projectId, templateId, title: 'Doc' })).document.item.id;
  archive = join(env.root, 'complete.zip');
  await app.call('backup.create', { destination: archive });
  await app.call('workspace.close', {});
});
afterEach(async () => {
  if (point) {
    point.closeAllConnections?.();
    await new Promise<void>((r) => point!.close(() => r()));
    point = null;
  }
  env.cleanup();
});

describe('restauration sur un poste neuf', () => {
  it('prend le dossier partagé choisi, le règle sous l’identifiant de l’espace et relit les documents dans ce dossier', async () => {
    const station = newStation();
    const target = join(env.root, 'restauree');
    // Sans dossier : l'impasse de P4B (rouge avant P4C pour le cas suivant).
    expect((await failure(station.call('backup.restore', { path: archive, directory: target })))?.message).toMatch(/« Dossier des documents »/);
    expect(station.settings.get().documentsFolders).toEqual({});

    const r = await station.call('backup.restore', { path: archive, directory: target, documentsFolderPath: shared });
    expect(r.workspace.id).toBe(workspaceId);
    expect(station.settings.get().documentsFolders).toEqual({ [workspaceId]: shared });
    expect(existsSync(join(target, 'files', 'documents', documentId))).toBe(false);

    await station.call('workspace.open', { directory: target });
    const v = (await station.call('documents.get', { documentId })).versions[0]!;
    expect(v.absolutePath.startsWith(shared)).toBe(true);
    expect(v.intact).toBe(true);
  });

  it('refuse un dossier inaccessible, relatif ou situé dans l’espace restauré : rien créé, aucun réglage écrit', async () => {
    const station = newStation();
    const target = join(env.root, 'restauree');
    const absent = await failure(station.call('backup.restore', { path: archive, directory: target, documentsFolderPath: join(env.root, 'absent') }));
    expect(absent?.code).toBe('VALIDATION');
    expect(absent?.message).toMatch(/injoignable.*introuvable/);
    expect((await failure(station.call('backup.restore', { path: archive, directory: target, documentsFolderPath: 'relatif/partage' })))?.message).toMatch(/chemin complet/);
    expect((await failure(station.call('backup.restore', { path: archive, directory: target, documentsFolderPath: join(target, 'docs') })))?.message).toMatch(/en dehors du dossier de l’espace/);
    expect(existsSync(target)).toBe(false);
    expect(station.settings.get().documentsFolders).toEqual({});
  });

  it('ignore le dossier proposé quand la sauvegarde contient ses documents (aucun réglage inutile)', async () => {
    // Sauvegarde sans dossier partagé : tout est dans l'archive.
    const full = join(env.root, 'sans-dossier.zip');
    const solo = env.makeApp({ settingsDir: join(env.root, 'reglages-solo') });
    const soloDir = join(env.workspacesDir, 'solo');
    await solo.call('workspace.create', { directory: soloDir, name: 'Solo' });
    await solo.call('backup.create', { destination: full });
    await solo.call('workspace.close', {});
    const station = newStation();
    await station.call('backup.restore', { path: full, directory: join(env.root, 'restauree-solo'), documentsFolderPath: shared });
    expect(station.settings.get().documentsFolders).toEqual({});
  });
});

describe('jonction d’équipe sur un poste neuf', () => {
  async function startPoint() {
    point = createServer((req, res) => {
      if (req.headers.authorization !== `Bearer ${TOKEN}`) {
        res.writeHead(401).end();
      } else if (req.url?.startsWith('/v1/health')) {
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ protocol: SYNC_PROTOCOL_V2 }));
      } else if (req.url?.startsWith('/v1/snapshot')) {
        res.writeHead(200, { 'content-type': 'application/zip', 'x-pos-sync-seq': '0' }).end(readFileSync(archive));
      } else {
        res.writeHead(404).end();
      }
    });
    await new Promise<void>((r) => point!.listen(0, '127.0.0.1', r));
    return `http://127.0.0.1:${(point.address() as AddressInfo).port}`;
  }
  const params = (url: string, directory: string) => ({ url, profile: 'serveur-local' as const, token: TOKEN, directory });

  it('sans dossier : refus qui nomme le réglage ; avec le dossier choisi : l’espace rejoint s’ouvre sur le dossier partagé', async () => {
    const url = await startPoint();
    const station = newStation();
    const joined = join(env.root, 'rejoint');
    const refused = await failure(station.call('sync.join', params(url, joined)));
    expect(refused?.code).toBe('VALIDATION');
    expect(refused?.details).toMatchObject({ setting: 'Dossier des documents' });
    expect(existsSync(join(joined, 'workspace.json'))).toBe(false);

    // L'inscription au faux point échoue ensuite (hors sujet ici) : l'espace rejoint est créé, ouvert et réglé.
    const after = await failure(station.call('sync.join', { ...params(url, joined), documentsFolderPath: shared }));
    expect(after?.message).toMatch(/L’espace rejoint a été créé et ouvert/);
    expect(station.settings.get().documentsFolders).toEqual({ [workspaceId]: shared });
    expect(station.currentSession?.info.id).toBe(workspaceId);
    const v = (await station.call('documents.get', { documentId })).versions[0]!;
    expect(v.absolutePath.startsWith(shared)).toBe(true);
    expect(v.intact).toBe(true);
  });

  it('refuse un dossier inaccessible avant de rien télécharger ni fermer', async () => {
    const url = await startPoint();
    const station = newStation();
    const joined = join(env.root, 'rejoint');
    const refused = await failure(station.call('sync.join', { ...params(url, joined), documentsFolderPath: join(env.root, 'absent') }));
    expect(refused?.code).toBe('VALIDATION');
    expect(refused?.message).toMatch(/injoignable/);
    expect(existsSync(joined)).toBe(false);
    expect(station.settings.get().documentsFolders).toEqual({});
  });
});
