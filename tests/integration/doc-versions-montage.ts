/**
 * DOC-1b-réduit — montage commun des essais `doc-versions-*` : un point réel (`PointAuthority` + serveur HTTP en boucle
 * locale), un poste A inscrit, un poste B joint et, à la demande, d'autres postes joints (C…). Même montage que
 * `documents-replication-deux-postes.test.ts`. Statut maximal de la preuve : « intégré (Linux), postes simulés ».
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { expect } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { differingTables, replicatedFingerprints } from '../../src/backend/modules/sync/concordance';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { Binding } from '../../src/core/contracts/api/documents';
import { noteBody, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

export const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';

export interface Banc {
  env: TestEnv;
  server: Server | null;
  authority: PointAuthority | null;
  apps: BackendApp[];
  contexts: Map<string, ModuleContext>;
}

export const banc: Banc = { env: undefined as unknown as TestEnv, server: null, authority: null, apps: [], contexts: new Map() };

/** À appeler dans `afterEach`. */
export async function nettoyer(): Promise<void> {
  if (banc.server) {
    banc.server.closeAllConnections?.();
    await new Promise<void>((r) => banc.server!.close(() => r()));
  }
  banc.server = null;
  banc.authority?.close();
  banc.authority = null;
  for (const a of banc.apps.splice(0)) a.dispose();
  banc.env?.cleanup();
}

function withContexts(modules: readonly BackendModule[]): BackendModule[] {
  return modules.map((m) =>
    m.createHandlers
      ? {
          ...m,
          createHandlers: (ctx: ModuleContext) => {
            banc.contexts.set(m.id, ctx);
            return m.createHandlers!(ctx);
          },
        }
      : m,
  );
}

export function app(name: string, modules: readonly BackendModule[] = BACKEND_MODULES): BackendApp {
  const a = banc.env.makeApp({
    settingsDir: join(banc.env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(banc.env.root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
    modules: withContexts(modules),
  });
  banc.apps.push(a);
  return a;
}

export const sync = async (...xs: BackendApp[]) => {
  for (const x of xs) {
    const r = await x.call('sync.syncNow');
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
  }
};
/** Trois cycles croisés : ce qui part de l'un arrive chez les autres, contenus compris. */
export const settle = async (...xs: BackendApp[]) => {
  await sync(...xs);
  await sync(...xs);
  await sync(...xs);
};
export const rows = <T>(x: BackendApp, sql: string, ...args: unknown[]) => x.requireSession().db.all<T>(sql, ...args);
export const dirOf = (x: BackendApp) => x.requireSession().info.directory;
/** Autre version du même type de fichier (octets différents). */
export const variant = (name: string, label: string) => writeDocx(join(banc.env.root, name), noteBody(), label);
export const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

export interface Montage {
  a: BackendApp;
  b: BackendApp;
  p: BackendApp;
  projectId: string;
  templateId: string;
  dirA: string;
  dirB: string;
  camilleId: string;
  url: string;
  token: string;
  /** Joint un autre poste du même compte (C…). */
  addPoste(name: string): Promise<BackendApp>;
}

export async function montage(opts: { modulesPoint?: readonly BackendModule[]; modulesB?: readonly BackendModule[] } = {}): Promise<Montage> {
  banc.env = testEnv();
  banc.contexts.clear();
  const env = banc.env;
  const dirA = join(env.root, 'espaces', 'A');
  const dirB = join(env.root, 'espaces', 'B');
  const a = app('Camille');
  await a.call('workspace.create', { directory: dirA, name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: noteMethod() });
  const projectId = (await a.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: NOTE_METHOD_KEY })).id;
  const t = await a.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await a.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await a.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point', opts.modulesPoint ?? BACKEND_MODULES);
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  banc.authority = new PointAuthority(p, pointDir);
  banc.server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: banc.authority });
  await new Promise<void>((r) => banc.server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(banc.server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const tokA = await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT });
  await a.call('sync.setToken', { token: tokA.token });
  await a.call('sync.register');
  const addPoste = async (name: string) => {
    const x = app(name);
    await x.call('sync.join', { url, profile: 'poste', token: tokA.token, directory: join(env.root, 'espaces', name) });
    await x.call('access.selectAccount', { accountId: camille.id });
    return x;
  };
  const b = app('Camille-2', opts.modulesB ?? BACKEND_MODULES);
  await b.call('sync.join', { url, profile: 'poste', token: tokA.token, directory: dirB });
  await b.call('access.selectAccount', { accountId: camille.id });
  return { a, b, p, projectId, templateId: t.id, dirA, dirB, camilleId: camille.id, url, token: tokA.token, addPoste };
}

const fingerprints = (x: BackendApp) => replicatedFingerprints(x.requireSession().db, x.modules);
/** Espaces identiques : empreintes de chaque table répliquée des postes comparées à celles du point. */
export function identical(p: BackendApp, ...xs: BackendApp[]): void {
  const ref = fingerprints(p);
  for (const x of xs) expect(differingTables(fingerprints(x), ref)).toEqual([]);
}

export interface VRow { id: string; version: number; source: string; relative_path: string; sha256: string; size: number; project_id: string | null; created_by: string; created_at: string }
export const versionsOf = (x: BackendApp, documentId: string) =>
  rows<VRow>(x, 'SELECT id, version, source, relative_path, sha256, size, project_id, created_by, created_at FROM document_versions WHERE document_id = ? ORDER BY version', documentId);
export const bytesOf = (x: BackendApp, relativePath: string) => readFileSync(join(dirOf(x), ...relativePath.split('/')));

export async function generated(a: BackendApp, projectId: string, templateId: string, title = 'Rapport A') {
  const g = await a.call('documents.generate', { projectId, templateId, title });
  return { documentId: g.document.item.id, workingPath: g.document.workingPath!, g };
}

/** Parcourt un dossier et rend les chemins des fichiers dont le contenu a cette empreinte (le travail est-il encore quelque part ?). */
export function filesWithDigest(dir: string, digest: string): string[] {
  const found: string[] = [];
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile() && sha(readFileSync(p)) === digest) found.push(p);
    }
  };
  walk(dir);
  return found;
}
