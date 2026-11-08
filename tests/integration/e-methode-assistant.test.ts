/**
 * E1-METHODE-GUIDEE, étape 1 (SM-11 : création en UN appel, `methods.createDraft` avec la définition initiale) ;
 * ici sur le vrai moteur, sans écran (les gestes de l'écran se prouvent à l'e2e). Preuves : `methods.validate` ne trouve aucun
 * problème sur une définition construite ; le brouillon relu est égal en forme canonique à la définition construite, hors clé et
 * version ; un doublon de clé donne `CONFLICT` ; un échec d'écriture ne laisse ni brouillon, ni archive (une seule transaction) ;
 * rejeu du couple sur un second poste qui possède déjà la même clé (CONSTAT E1, écrit dans la sortie).
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { canonicalJson } from '../../src/core/domain/canonical';
import { slugify } from '../../src/core/domain/text';
import { buildGuidedDraft, emptyAnswers, validateAnswers, type GuidedAnswers, type StagePlan } from '../../src/core/studio/guided';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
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

/** Clé que l'écran calcule (`uniqueMethodKey` de CreateDialogs : `user.` + nom, suffixe `_2`… si prise). */
function screenKey(name: string, taken: readonly string[]): string {
  const base = `user.${slugify(name)}`;
  let key = base;
  for (let i = 2; taken.includes(key); i++) key = `${base}_${i}`;
  return key;
}

const FREE: StagePlan = { kind: 'free' };
function answers(partial: Partial<GuidedAnswers>): GuidedAnswers {
  return { ...emptyAnswers(), name: 'Suivi des travaux', genres: ['action', 'decision', 'document'], views: ['list', 'kanban', 'calendar'], ...partial };
}
const CASES: [string, GuidedAnswers][] = [
  ['étapes fixes, décisions, documents', answers({})],
  ['tableau libre', answers({ genres: ['action', 'reunion'], views: ['kanban'], kinds: { action: { stages: FREE } } })],
  ['risques et noms libres', answers({ genres: ['autre', 'risque', 'document'], otherNames: ['Contrat'], documentNames: ['Compte rendu', 'Rapport'], views: ['list', 'timeline'] })],
];

describe('brouillon créé par l’assistant sur le vrai moteur', () => {
  it.each(CASES)('%s : aucun problème de validation, brouillon relu égal à la définition construite', async (_label, a) => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    expect(validateAnswers(a)).toEqual([]);
    const built = buildGuidedDraft(a);
    expect((await app.call('methods.validate', { definition: built })).issues).toEqual([]);

    const methods = await app.call('methods.list', { includeDrafts: true });
    const key = screenKey(a.name, methods.map((m) => m.key));
    const version = '1.0.0';
    const created = await app.call('methods.createDraft', { key, version, name: a.name.trim() });
    // Clé et version rendues telles que l'écran les a calculées.
    expect([created.key, created.version, created.status]).toEqual([key, version, 'draft']);
    const written = await app.call('methods.updateDraft', { key, version, definition: { ...built, key, version } });
    const read = await app.call('methods.get', { key, version });
    expect(read.checksum).toBe(written.checksum);
    expect(canonicalJson({ ...read.definition, key: '', version: '' })).toBe(canonicalJson({ ...built, key: '', version: '' }));
    expect(read.definition.key).toBe(key);
    expect(read.definition.version).toBe(version);
    // Le brouillon se lit et se revalide comme n'importe quel brouillon fait à la main.
    expect((await app.call('methods.validate', { definition: read.definition })).issues).toEqual([]);
  });

  it('un doublon de clé donne CONFLICT (comme « Nouvelle méthode »), la clé suivante est libre', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    await app.call('methods.createDraft', { key: 'user.suivi_des_travaux', version: '1.0.0', name: 'Suivi des travaux' });
    await expect(app.call('methods.createDraft', { key: 'user.suivi_des_travaux', version: '1.0.0', name: 'Suivi des travaux' })).rejects.toMatchObject({ code: 'CONFLICT' });
    const methods = await app.call('methods.list', { includeDrafts: true });
    const next = screenKey('Suivi des travaux', methods.map((m) => m.key));
    expect(next).toBe('user.suivi_des_travaux_2');
    await expect(app.call('methods.createDraft', { key: next, version: '1.0.0', name: 'Suivi des travaux' })).resolves.toMatchObject({ key: next });
  });

  it('une définition mal formée est refusée à l’écriture : ni brouillon, ni archive, ni événement (SM-11, un seul appel)', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const bad = { ...buildGuidedDraft(answers({})), views: [{ key: 'v', label: 'V', kind: 'inconnue', typeKeys: ['action'] }] } as unknown;
    const db = app.requireSession().db;
    const before = db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'method'`)!.n;
    await expect(app.call('methods.createDraft', { key: 'user.echec', version: '1.0.0', name: 'Échec', definition: bad as never })).rejects.toBeTruthy();
    expect((await app.call('methods.list', { includeDrafts: true })).some((m) => m.key === 'user.echec')).toBe(false);
    expect(db.all('SELECT 1 FROM method_draft_archive')).toEqual([]);
    expect(db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'method'`)!.n).toBe(before);
  });
});

/* -------------------------------------------------------------------------------------------- Rejeu à deux postes */

interface Team {
  a: BackendApp;
  b: BackendApp;
}

async function team(): Promise<Team> {
  env = testEnv();
  const app = (name: string) => env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name });
  const a = app('Camille');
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
  const point = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(point, pointDir, archive);
  authority = new PointAuthority(point, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const b = app('Lou');
  await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token, directory: join(env.root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: lou.id });
  return { a, b };
}

const constat = (label: string, value: unknown) => console.info(`CONSTAT E1 — ${label} : ${JSON.stringify(value)}`);

describe('équipe : rejeu du couple createDraft + updateDraft', () => {
  it('sur un second poste vierge, le brouillon arrive à l’identique', async () => {
    const t = await team();
    const a1 = answers({ name: 'Méthode partagée' });
    const built = buildGuidedDraft(a1);
    await t.a.call('methods.createDraft', { key: 'user.methode_partagee', version: '1.0.0', name: a1.name });
    await t.a.call('methods.updateDraft', { key: 'user.methode_partagee', version: '1.0.0', definition: { ...built, key: 'user.methode_partagee', version: '1.0.0' } });
    expect(await t.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    const received = await t.b.call('sync.syncNow');
    expect(received).toMatchObject({ ok: true, receivedFailed: 0 });
    const onA = await t.a.call('methods.get', { key: 'user.methode_partagee', version: '1.0.0' });
    const onB = await t.b.call('methods.get', { key: 'user.methode_partagee', version: '1.0.0' });
    expect(onB.checksum).toBe(onA.checksum);
    expect(canonicalJson(onB.definition)).toBe(canonicalJson(onA.definition));
  });

  it('sur un second poste qui possède déjà la même clé : constat du comportement', async () => {
    const t = await team();
    // B a déjà, sur son poste et avant toute synchronisation, un brouillon de même clé (même nom choisi, même clé calculée).
    await t.b.call('methods.createDraft', { key: 'user.methode_partagee', version: '1.0.0', name: 'Méthode partagée' });
    const own = await t.b.call('methods.updateDraft', {
      key: 'user.methode_partagee',
      version: '1.0.0',
      definition: { ...buildGuidedDraft(answers({ name: 'Méthode partagée', description: 'Version de Lou' })), key: 'user.methode_partagee', version: '1.0.0' },
    });
    const a1 = answers({ name: 'Méthode partagée', description: 'Version de Camille' });
    await t.a.call('methods.createDraft', { key: 'user.methode_partagee', version: '1.0.0', name: a1.name });
    await t.a.call('methods.updateDraft', { key: 'user.methode_partagee', version: '1.0.0', definition: { ...buildGuidedDraft(a1), key: 'user.methode_partagee', version: '1.0.0' } });

    const sentA = await t.a.call('sync.syncNow');
    constat('A pousse createDraft + updateDraft', sentA);
    expect(sentA).toMatchObject({ ok: true, refused: 0 });
    const recvB = await t.b.call('sync.syncNow');
    constat('B reçoit les deux opérations de A, alors qu’il possède déjà la clé', recvB);
    const failed = t.b.requireSession().db.all<{ method: string; outcome: string; error: string }>(`SELECT method, outcome, error FROM sync_received WHERE method LIKE 'methods.%' ORDER BY rowid`);
    constat('B : opérations reçues (méthode, issue, erreur)', failed);
    const onB = await t.b.call('methods.get', { key: 'user.methode_partagee', version: '1.0.0' });
    constat('B : description du brouillon après réception', { avant: 'Version de Lou', apres: onB.definition.description, empreinteAvant: own.checksum, empreinteApres: onB.checksum });
    const sentB = await t.b.call('sync.syncNow');
    constat('B : synchronisation suivante', sentB);
    const onA = await t.a.call('methods.get', { key: 'user.methode_partagee', version: '1.0.0' });
    constat('A : description du brouillon après la synchronisation de B', onA.definition.description);

    // CONSTAT (comportement actuel, ni voulu ni corrigé ici : même chemin que « Nouvelle méthode » avec une clé explicite) :
    // la création reçue de A échoue (CONFLICT), mais l'écriture qui suit vise la clé de B et remplace son brouillon par celui de A.
    expect(failed.find((f) => f.method === 'methods.createDraft')).toMatchObject({ outcome: 'failed' });
    expect(failed.find((f) => f.method === 'methods.createDraft')!.error).toContain('CONFLICT');
    expect(onB.definition.description).toBe('Version de Camille');
    // Aucune méthode supplémentaire n'a été créée sous une autre clé.
    const keys = (await t.b.call('methods.list', { includeDrafts: true })).filter((m) => m.key.startsWith('user.')).map((m) => m.key);
    expect(keys).toEqual(['user.methode_partagee']);
  });
});
