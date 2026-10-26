/**
 * P4E (UC-25, UC-42 ; décision D-44, point ouvert O3 de P4B) — « Dossier des documents » et réalignement de la copie locale
 * (R-48) sur un poste d'équipe. Backend réel, point de synchronisation réel, deux postes : le poste A (administrateur) fournit
 * l'état initial, le poste B (Noor, deux projets) règle un dossier partagé puis perd un projet : la copie de B est réalignée
 * sur la portée du compte. Sans changement de comportement du produit : l'essai constate, il ne corrige rien.
 *
 * Constaté ici : le réglage du poste (clé = identifiant d'espace) survit au réalignement ; le document du projet gardé se
 * relit dans le dossier partagé avant et après ; les fichiers du projet perdu restent intacts dans le dossier de
 * l'entreprise ; un poste dont le réglage manque après réalignement est refusé (signal `missing_file` de l'accueil, P4D), puis rouvert avec le dossier proposé.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { Binding } from '../../src/core/contracts/api/documents';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let root: string;
let server: Server | null = null;
const authorities: PointAuthority[] = [];
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  for (const a of authorities.splice(0)) a.close();
  env.cleanup();
});

const app = (name: string): BackendApp =>
  env.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });

const failure = async (p: Promise<unknown>) => {
  try {
    await p;
    return null;
  } catch (e) {
    return e as { code?: string; message: string; details?: Record<string, unknown> };
  }
};

const b_settings = (b: BackendApp) => b.settings.get().documentsFolders;
const stateOf = (b: BackendApp, key: string) => b.requireSession().db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = ?`, key)?.value ?? null;

/**
 * Espace d'équipe à deux projets portant chacun un document généré ; Noor collaboratrice sur Alpha et Beta (attribution
 * de Beta retirable). Point démarré sur l'archive ; B rejoint, règle son dossier partagé, puis se place sous Noor.
 */
async function setup(withFolder = true) {
  env = testEnv();
  root = env.root;
  const shared = join(root, 'partage-entreprise');
  mkdirSync(shared, { recursive: true });
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: noteMethod() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', code: 'AL', methodKey: NOTE_METHOD_KEY })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', code: 'BE', methodKey: NOTE_METHOD_KEY })).id;
  const t = await a.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte', 'note.odt'), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await a.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await a.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const docAlpha = (await a.call('documents.generate', { projectId: alpha, templateId: t.id, title: 'Doc Alpha' })).document.item.id;
  const docBeta = (await a.call('documents.generate', { projectId: beta, templateId: t.id, title: 'Doc Beta' })).document.item.id;
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const noor = await a.call('access.createAccount', { name: 'Noor' });
  const collab = await a.call('access.createRole', {
    name: 'Collaboration',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
    ],
  });
  await a.call('access.assign', { accountId: noor.id, roleId: collab.id, scope: { kind: 'project', projectId: alpha } });
  const assignBeta = await a.call('access.assign', { accountId: noor.id, roleId: collab.id, scope: { kind: 'project', projectId: beta } });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });

  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  const authority = new PointAuthority(p, pointDir);
  authorities.push(authority);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  const token = async (accountId: string) =>
    (await (await fetch(`${url}/v1/tokens`, { method: 'POST', headers: { authorization: `Bearer ${BOOT}`, 'content-type': 'application/json' }, body: JSON.stringify({ accountId }) })).json() as { token: string }).token;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: await token(camille.id) });
  await a.call('sync.register');

  const b = app('B');
  const dirB = join(root, 'espaces', 'B');
  await b.call('sync.join', { url, profile: 'poste', token: await token(noor.id), directory: dirB });
  const workspaceId = b.requireSession().info.id;
  // Réglage du poste B : fait par l'administrateur du poste (le réglage est local, hors espace), puis Noor reprend la main.
  await b.call('access.selectAccount', { accountId: camille.id });
  const change = withFolder ? await b.call('documents.setFolder', { folderPath: shared }) : null;
  await b.call('access.selectAccount', { accountId: noor.id });
  return { a, b, dirB, shared, url, workspaceId, alpha, beta, docAlpha, docBeta, noor, assignBeta, change };
}

/** Octets d'un fichier de document ouvert (lecture réelle du fichier du dossier). */
async function readDocument(b: BackendApp, documentId: string) {
  const v = (await b.call('documents.get', { documentId })).versions[0]!;
  return { path: v.absolutePath, intact: v.intact, bytes: readFileSync(v.absolutePath) };
}

describe('P4E — réalignement de la copie d’un poste dont le « Dossier des documents » est réglé', () => {
  it('perte d’un projet : le réglage, le document gardé dans le dossier partagé et l’absence de copie parasite', async () => {
    const s = await setup();
    const { b, dirB, shared, workspaceId } = s;
    expect(s.change!.copied).toBeGreaterThan(0);
    const before = await readDocument(b, s.docAlpha);
    expect(before.path.startsWith(shared)).toBe(true);
    expect(before.intact).toBe(true);
    const sharedBefore = readdirSync(join(shared), { recursive: true }).map(String).sort();
    const beta = await readDocument(b, s.docBeta);
    expect(beta.path.startsWith(shared)).toBe(true);

    // Beta retirée à Noor au point ; le poste synchronise : réalignement de sa copie sur l'état réduit.
    await s.a.call('access.unassign', { id: s.assignBeta.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const res = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean };
    expect(res.ok).toBe(true);
    expect(res.realigned).toBe(true);
    expect(stateOf(b, 'needs_realign')).toBeNull();

    // Réglage du poste conservé (clé = identifiant d'espace, inchangé) et espace toujours ouvert sur le même identifiant.
    expect(b.requireSession().info.id).toBe(workspaceId);
    expect(b.settings.get().documentsFolders).toEqual({ [workspaceId]: shared });
    // Document du projet gardé : relu dans le dossier partagé, même contenu, intact.
    const after = await readDocument(b, s.docAlpha);
    expect(after.path).toBe(before.path);
    expect(after.intact).toBe(true);
    expect(after.bytes.equals(before.bytes)).toBe(true);
    // Document du projet perdu : plus lisible par Noor, mais ses fichiers restent intacts dans le dossier de l'entreprise.
    expect(await failure(b.call('documents.get', { documentId: s.docBeta }))).not.toBeNull();
    expect(existsSync(beta.path)).toBe(true);
    expect(readdirSync(shared, { recursive: true }).map(String).sort()).toEqual(sharedBefore);
    // Aucune copie locale parasite du projet perdu dans l'espace réaligné (le réglage décide, jamais un repli local).
    expect(existsSync(join(dirB, 'files', 'documents', s.docBeta))).toBe(false);
    expect(existsSync(join(root, 'espaces', '.B.preparation-pos'))).toBe(false);
    expect(existsSync(join(root, 'espaces', '.B.realign-ancien'))).toBe(false);
    // Le dossier reste joignable et la synchronisation suivante ne réaligne plus.
    expect((await b.call('documents.getFolder', {})).status).toBe('reachable');
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(stateOf(b, 'needs_realign')).toBeNull();
  });

  it('réglage manquant après réalignement : l’espace refuse de s’ouvrir sur le signal que l’accueil utilise pour demander le dossier', async () => {
    const s = await setup();
    const { b, dirB, shared, workspaceId } = s;
    await s.a.call('access.unassign', { id: s.assignBeta.id });
    await s.a.call('sync.syncNow');
    expect(((await b.call('sync.syncNow')) as { realigned?: boolean }).realigned).toBe(true);
    expect(b.settings.get().documentsFolders[workspaceId]).toBe(shared);

    // Poste dont le réglage a disparu (réglages effacés) et sans copie locale utilisable : l'ouverture dit ce qui manque.
    // (La copie locale que le réalignement recrée est retirée ici : voir l'essai « défaut connu » ci-dessous.)
    await b.call('workspace.close', {});
    rmSync(join(dirB, 'files', 'documents'), { recursive: true, force: true });
    b.settings.update((draft) => {
      delete draft.documentsFolders[workspaceId];
    });
    const refused = await failure(b.call('workspace.open', { directory: dirB }));
    expect(refused).not.toBeNull();
    // Le refus est celui de l'intégrité (le texte ne nomme pas le réglage) ; son signal — fichier de document absent sous
    // `files/documents/` — est celui sur lequel l'accueil (P4D) demande le dossier partagé : rien n'est réparé en silence.
    expect(refused!.code).toBe('WORKSPACE_INVALID');
    expect(refused!.details).toMatchObject({ integrity: 'missing_file', table: 'document_versions' });
    expect(String(refused!.details!.path)).toMatch(/^files\/documents\//);
    expect(refused!.message).toMatch(/fichier conservé référencé par la base est absent/);
    // Le réglage retrouvé (ou proposé à l'ouverture), le même document se relit dans le dossier partagé.
    await b.call('workspace.open', { directory: dirB, documentsFolderPath: shared });
    await b.call('access.selectAccount', { accountId: s.noor.id });
    const again = await readDocument(b, s.docAlpha);
    expect(again.path.startsWith(shared)).toBe(true);
    expect(again.intact).toBe(true);
  });

  // Défaut D1 de P4E, corrigé par P4F : le réalignement ne recrée plus `files/documents/**` quand le dossier partagé est réglé.
  it('aucune copie locale de document ne réapparaît dans l’espace réaligné d’un poste au dossier réglé', async () => {
    const s = await setup();
    rmSync(join(s.dirB, 'files', 'documents'), { recursive: true, force: true });
    await s.a.call('access.unassign', { id: s.assignBeta.id });
    await s.a.call('sync.syncNow');
    expect(((await s.b.call('sync.syncNow')) as { realigned?: boolean }).realigned).toBe(true);
    expect(existsSync(join(s.dirB, 'files', 'documents', s.docAlpha))).toBe(false);
  });

  it('sans réglage du dossier : le réalignement garde le comportement actuel (copie locale servie, document relu dans l’espace)', async () => {
    const s = await setup(false);
    expect(b_settings(s.b)).toEqual({});
    await s.a.call('access.unassign', { id: s.assignBeta.id });
    await s.a.call('sync.syncNow');
    expect(((await s.b.call('sync.syncNow')) as { realigned?: boolean }).realigned).toBe(true);
    expect(existsSync(join(s.dirB, 'files', 'documents', s.docAlpha))).toBe(true);
    expect(existsSync(join(s.dirB, 'files', 'documents', s.docBeta))).toBe(false);
    const doc = await readDocument(s.b, s.docAlpha);
    expect(doc.path.startsWith(s.dirB)).toBe(true);
    expect(doc.intact).toBe(true);
  });
});
