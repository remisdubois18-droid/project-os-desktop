/**
 * A2-METHODES-DOCUMENT — règle R-ANCIEN étendue aux méthodes fournies, CONSTATÉE (UC-42, non modifié) : les méthodes fournies ne
 * voyagent pas comme des opérations, chaque poste (et le point) installe celles de son code à l'ouverture de l'espace. Un point
 * et deux postes dans un processus ; le catalogue « ancien » est simulé par un interrupteur global au processus, mis à
 * l'ouverture du poste ou du point ancien seulement. L'état initial de chaque poste ancien est fabriqué avec le catalogue
 * ancien (sa table `method_versions` n'a pas les nouvelles lignes) ; aucun identifiant n'est fabriqué à la main (D-60 (6)).
 * Les messages réels obtenus sont écrits dans la sortie (« CONSTAT A2 ») pour le journal de la fiche.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { exampleModelBindings } from '../../src/core/documents/example-model';
import { findType } from '../../src/core/domain/method-model';
import { simpleMethod_1_6_0 } from '../../src/core/methods/builtin';
import { addExampleModel, type StepCall } from '../../src/renderer/features/documents/example-model-steps';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

/** Interrupteur du catalogue : tant qu'il est levé, l'espace qui s'ouvre ne reçoit PAS les nouvelles versions (poste ancien). */
const old = vi.hoisted(() => ({ on: false }));
const NEW_VERSIONS = ['builtin.simple@1.6.0', 'builtin.phases@1.3.0', 'builtin.blank@1.1.0'];
vi.mock('../../src/core/methods/builtin', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/core/methods/builtin')>();
  return {
    ...actual,
    get BUILTIN_METHODS() {
      return old.on ? actual.BUILTIN_METHODS.filter((m) => !NEW_VERSIONS.includes(`${m.key}@${m.version}`)) : actual.BUILTIN_METHODS;
    },
  };
});

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';

let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
afterEach(async () => {
  old.on = false;
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
});

interface Team {
  a: BackendApp;
  b: BackendApp;
  point: BackendApp;
  pdf: string;
}

/**
 * Monte une équipe dont tous les espaces sont créés avec le catalogue ANCIEN, puis met à jour A et, si demandé, le point
 * (réouverture de leur espace avec le catalogue courant). B reste ancien (il n'est jamais rouvert).
 */
async function team(upgradePoint: boolean, upgradeB = false): Promise<Team> {
  env = testEnv();
  const app = (name: string) => env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name });
  old.on = true;
  let a = app('Camille');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const rw = await a.call('access.createRole', {
    name: 'Lecture et écriture',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
    ],
  });
  await a.call('access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  let point = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(point, pointDir, archive);
  authority = new PointAuthority(point, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const port = (server!.address() as AddressInfo).port;
  const url = `http://127.0.0.1:${port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  let b = app('B');
  await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token, directory: join(env.root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: lou.id });
  // Tout le monde est ancien. Mises à jour : A (toujours), le point, B.
  old.on = false;
  a.dispose();
  a = app('Camille');
  const reopened = await a.reopenLast();
  expect(reopened.error).toBeNull();
  await a.call('access.selectAccount', { accountId: camille.id });
  // Le jeton n'est gardé que par le processus : le poste rouvert se ré-inscrit avec un jeton de son compte (même point, même URL).
  const renew = async (who: BackendApp, accountId: string) => {
    let token = '';
    for (let attempt = 0; !token; attempt++) {
      try {
        token = (await a.call('sync.issueAccountToken', { accountId, bootstrapToken: BOOT })).token;
      } catch (e) {
        // Connexion gardée ouverte avec l'ancien serveur, coupée par son arrêt : un nouvel essai ouvre la nouvelle.
        if (attempt >= 2) throw e;
      }
    }
    await who.call('sync.setToken', { token });
    await who.call('sync.register');
  };
  if (upgradePoint) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
    authority.close();
    point.dispose();
    point = app('Point');
    await openPointWorkspace(point, pointDir, undefined);
    authority = new PointAuthority(point, pointDir);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    await new Promise<void>((r) => server!.listen(port, '127.0.0.1', () => r()));
  }
  await renew(a, camille.id);
  if (upgradeB) {
    b.dispose();
    b = app('B');
    expect((await b.reopenLast()).error).toBeNull();
    await b.call('access.selectAccount', { accountId: lou.id });
    await renew(b, lou.id);
  }
  const dir = join(env.root, 'sources');
  mkdirSync(dir, { recursive: true });
  const pdf = join(dir, 'plan.pdf');
  writeFileSync(pdf, makePdf(1));
  return { a, b, point, pdf };
}

const versionOf = (app: BackendApp, name: string): string | undefined => app.requireSession().db.get<{ method_version: string }>('SELECT method_version FROM projects WHERE name = ?', name)?.method_version;
const hasVersion = (app: BackendApp, id: string): boolean => {
  const [key, version] = id.split('@');
  return !!app.requireSession().db.get('SELECT 1 FROM method_versions WHERE method_key = ? AND version = ?', key, version);
};
const constat = (label: string, value: unknown) => console.info(`CONSTAT A2 — ${label} : ${JSON.stringify(value)}`);

describe('A2 — équipe (R-ANCIEN) : constats', () => {
  it('(a) deux postes et un point à jour : le projet en 1.6.0, son document et sa migration arrivent sur l’autre poste', async () => {
    const t = await team(true, true);
    for (const id of NEW_VERSIONS) for (const [n, who] of [['A', t.a], ['B', t.b], ['point', t.point]] as const) expect(hasVersion(who, id), `${n} ${id}`).toBe(true);
    const p = await t.a.call('projects.create', { name: 'Équipe neuve', methodKey: 'builtin.simple', methodVersion: '1.3.0' });
    await t.a.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Une action' });
    const { project } = await t.a.call('projects.migrate', { id: p.id, rev: p.rev, toVersion: '1.6.0' });
    expect(project.methodVersion).toBe('1.6.0');
    const d = await t.a.call('documents.importFile', { projectId: p.id, typeKey: 'document', sourcePath: t.pdf, title: 'Plan' });
    const first = await t.a.call('sync.syncNow');
    expect(first).toMatchObject({ ok: true, refused: 0 });
    await t.b.call('sync.syncNow');
    expect(versionOf(t.b, 'Équipe neuve')).toBe('1.6.0');
    expect((await t.b.call('documents.list', { projectId: p.id })).map((x) => x.item.id)).toEqual([d.item.id]);
    expect((await t.b.call('items.list', { projectId: p.id })).map((i) => i.title).sort()).toEqual(['Plan', 'Une action']);
  });

  it('(b) poste récepteur ancien : avec ou sans version dans l’appel, opération non appliquée sans arrêt (la version résolue est portée par l’opération, CORR-VERSION-PROJET)', async () => {
    const t = await team(true, false);
    expect(hasVersion(t.b, 'builtin.simple@1.6.0')).toBe(false);
    expect(hasVersion(t.point, 'builtin.simple@1.6.0')).toBe(true);
    const withVersion = await t.a.call('projects.create', { name: 'Avec version', methodKey: 'builtin.simple', methodVersion: '1.6.0' });
    expect(await t.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    const rb1 = await t.b.call('sync.syncNow');
    constat('(b) poste ancien, projects.create avec methodVersion 1.6.0 : résultat de la synchronisation de B', rb1);
    expect(rb1).toMatchObject({ ok: true, received: 0, receivedFailed: 1 });
    expect(rb1.message).toContain('1 reçue(s) non appliquée(s) ici');
    constat('(b) état de la synchronisation de B', await t.b.call('sync.status'));
    expect(versionOf(t.b, 'Avec version')).toBeUndefined();
    // La synchronisation ne s'arrête pas : une opération suivante arrive.
    const without = await t.a.call('projects.create', { name: 'Sans version', methodKey: 'builtin.simple' });
    expect(without.methodVersion).toBe('1.6.0');
    await t.a.call('sync.syncNow');
    const rb2 = await t.b.call('sync.syncNow');
    constat('(b) poste ancien, projects.create sans methodVersion (version résolue portée par l’opération) : résultat de B', rb2);
    expect(rb2).toMatchObject({ ok: true, received: 0, receivedFailed: 1 });
    expect(versionOf(t.b, 'Sans version')).toBeUndefined();
    expect(withVersion.methodVersion).toBe('1.6.0');
  });

  it('(c) point plus ancien que le poste qui écrit : refus durable avec ou sans version dans l’appel (la version résolue est portée par l’opération, CORR-VERSION-PROJET)', async () => {
    const t = await team(false, false);
    expect(hasVersion(t.point, 'builtin.simple@1.6.0')).toBe(false);
    expect(hasVersion(t.a, 'builtin.simple@1.6.0')).toBe(true);
    await t.a.call('projects.create', { name: 'Refusé au point', methodKey: 'builtin.simple', methodVersion: '1.6.0' });
    const r1 = await t.a.call('sync.syncNow');
    constat('(c) point ancien, projects.create avec methodVersion 1.6.0 : résultat de A', r1);
    expect(r1).toMatchObject({ ok: true, refused: 1 });
    constat('(c) état de la synchronisation de A', await t.a.call('sync.status'));
    expect(versionOf(t.point, 'Refusé au point')).toBeUndefined();
    const silent = await t.a.call('projects.create', { name: 'Divergent', methodKey: 'builtin.simple' });
    expect(silent.methodVersion).toBe('1.6.0');
    const r2 = await t.a.call('sync.syncNow');
    constat('(c) point ancien, projects.create sans methodVersion (version résolue portée par l’opération) : résultat de A', r2);
    expect(r2).toMatchObject({ ok: true, sent: 0, refused: 1 });
    expect(versionOf(t.point, 'Divergent')).toBeUndefined();
  });

  it('(e) modèle d’exemple : créé et publié sur A, présent sur B ; B génère un document identique à celui de A pour le texte relu', async () => {
    const t = await team(true, true);
    const p = await t.a.call('projects.create', { name: 'Suivi partagé', methodKey: 'builtin.simple' });
    await t.a.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Première', fields: { responsable: 'Alex Durand', echeance: '2026-11-15' } });
    const bindings = exampleModelBindings(simpleMethod_1_6_0, findType(simpleMethod_1_6_0, 'document')!);
    if (!bindings.ok) throw new Error(bindings.reason);
    const run = await addExampleModel(((m: string, q: unknown) => t.a.call(m as never, q as never)) as StepCall, { methodKey: 'builtin.simple', docTypeKey: 'document', bindings: bindings.bindings });
    expect(run.ok).toBe(true);
    if (!run.ok) return;
    const fromA = await t.a.call('documents.generate', { projectId: p.id, templateId: run.templateId, title: 'Suivi A' });
    const r1 = await t.a.call('sync.syncNow');
    constat('(e) synchronisation de A après modèle d’exemple et document', r1);
    expect(r1).toMatchObject({ ok: true, refused: 0 });
    await t.b.call('sync.syncNow');
    const onB = await t.b.call('documents.getTemplate', { templateId: run.templateId });
    expect(onB).toMatchObject({ name: 'Tableau de suivi (exemple)', methodKey: 'builtin.simple', typeKey: 'document', publishedVersion: 1 });
    const textA = (await t.b.call('documents.previewFile', { documentId: fromA.document.item.id })).paragraphs.join('\n');
    const fromB = await t.b.call('documents.generate', { projectId: p.id, templateId: run.templateId, title: 'Suivi B' });
    const textB = (await t.b.call('documents.previewFile', { documentId: fromB.document.item.id })).paragraphs.join('\n');
    expect(textB).toBe(textA);
    expect(textA).toContain('Alex Durand');
  });
});
