/**
 * SM-13 (UC-42) — un point et deux postes : une méthode au format 2 donne les mêmes lignes partout ; la forme minimale est la même
 * sur chaque poste (fonction pure sur l'opération reçue) ; les opérations FORGÉES qui portent un format inconnu, une définition
 * difforme ou une définition déclarée 1 porteuse d'un membre v2 sont refusées en entier au point et chez le second poste
 * (`VALIDATION`, jamais `INTERNAL`), rien d'écrit, la file continue, aucune ligne `METHOD_FORMAT_UNKNOWN` au rejeu.
 * Modèles : `sm11-deux-postes.test.ts`, `sm11-forge.test.ts` (harnais repris). Postes simulés, jamais deux PC.
 * R-ANCIEN (poste ou point sans ce lot) : déduit par lecture, non simulé (voir le journal de la fiche).
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { configureTechLog, readTechLog } from '../../src/backend/app/tech-log';
import { checksumOf } from '../../src/backend/util/hash';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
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

function app(name: string): { x: BackendApp; contexts: Map<string, ModuleContext> } {
  const contexts = new Map<string, ModuleContext>();
  const wrapped: BackendModule[] = BACKEND_MODULES.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m));
  const x = env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules: wrapped });
  return { x, contexts };
}

async function world() {
  env = testEnv();
  const root = env.root;
  const { x: a } = app('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const nina = await a.call('access.createAccount', { name: 'Nina' });
  const rw = await a.call('access.createRole', {
    name: 'Lecture et écriture',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
    ],
  });
  await a.call('access.assign', { accountId: nina.id, roleId: rw.id, scope: { kind: 'workspace' } });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const { x: p } = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const n = app('N');
  await n.x.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: nina.id, bootstrapToken: BOOT })).token, directory: join(root, 'espaces', 'N') });
  await n.x.call('access.selectAccount', { accountId: nina.id });
  return { a, p, n: n.x, ctxN: n.contexts, camille };
}
type World = Awaited<ReturnType<typeof world>>;
const sync = async (x: BackendApp) => expect((await x.call('sync.syncNow')).ok).toBe(true);
const settle = async (w: World) => {
  for (const x of [w.n, w.a, w.n, w.a]) await sync(x);
};
const rowsOf = <T>(x: BackendApp, sql: string, ...args: unknown[]) => x.requireSession().db.all<T>(sql, ...args);
const counts = (x: BackendApp) => ({
  versions: rowsOf<{ n: number }>(x, 'SELECT COUNT(*) AS n FROM method_versions')[0]!.n,
  archives: rowsOf<{ n: number }>(x, 'SELECT COUNT(*) AS n FROM method_draft_archive')[0]!.n,
  events: rowsOf<{ n: number }>(x, 'SELECT COUNT(*) AS n FROM events')[0]!.n,
});
const forge = (a: BackendApp, modelId: string, id: string, method: string, params: unknown, createdIds: string[]): void => {
  a.requireSession().db.run(
    `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
     SELECT ?, ?, ?, ?, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
    id,
    method,
    JSON.stringify(params),
    JSON.stringify(createdIds),
    modelId,
  );
};
const stateOf = (a: BackendApp, id: string) => rowsOf<{ state: string; error: string | null }>(a, 'SELECT state, error FROM sync_ops WHERE id = ?', id)[0];
const received = (w: World, id: string, method: string, params: unknown, createdIds: string[]) =>
  w.ctxN.get('sync')!.capture.replay({ id, method, params, createdIds, accountId: w.camille.id, accountName: w.camille.name, at: new Date().toISOString(), source: 'received' } as never);

afterAll(() => configureTechLog(null));
type Json = Record<string, any>;
/** Définition d'essai : forme libre (membres neufs posés et lus sans contrainte de type) ; le contrat la juge à l'exécution. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Souple = any;
const PHRASE = 'Cette méthode a été créée par une version plus récente de Project OS : mettez Project OS à jour pour l’importer. Rien n’a été modifié.';
const SECRET = 'Budget prévisionnel confidentiel 125 000 €';
const v1 = (key = 'user.sm13'): MethodDefinition => ({ ...structuredClone(phasesMethod), key, version: '1.0.0', name: 'Méthode SM-13' });
function v2(key = 'user.sm13'): Souple {
  const d: Souple = v1(key);
  d.formatVersion = 2;
  d.durationUnit = 'work';
  d.deliverables = [{ id: 'doc_note', label: 'Note de cadrage', phase: 'cadrage', point: 'pt_revue', typeKey: 'document', obligation: 'required' }];
  d.phases[0].points = [{ id: 'pt_revue', label: 'Revue de cadrage', level: 'required', checks: [] }];
  d.phases[0].color = 'blue';
  return d;
}
const ligne = (x: BackendApp, key: string, version: string) => rowsOf<{ checksum: string; status: string; definition: string }>(x, 'SELECT checksum, status, definition FROM method_versions WHERE method_key = ? AND version = ?', key, version)[0];
/** La même ligne (empreinte, état, texte de la définition) sur A, au point et sur B. */
const partout = (w: World, key: string, version: string) => {
  const a = ligne(w.a, key, version);
  expect(a, `${key}@${version} sur A`).toBeDefined();
  expect(ligne(w.p, key, version), `${key}@${version} au point`).toEqual(a);
  expect(ligne(w.n, key, version), `${key}@${version} sur B`).toEqual(a);
  return { ...a!, def: JSON.parse(a!.definition) as MethodDefinition & Json };
};

describe('SM-13 : méthode v2 entre deux postes', () => {
  it('brouillon v2 créé, modifié et publié sur A : même empreinte au point et sur B ; forme minimale identique partout', async () => {
    const w = await world();
    const def = v2();
    const d = await w.a.call('methods.createDraft', { key: def.key, version: def.version, name: def.name, definition: def });
    const modifiee = { ...def, description: 'Décrite sur A' };
    await w.a.call('methods.updateDraft', { key: d.key, version: d.version, definition: modifiee });
    await w.a.call('methods.publish', { key: d.key, version: d.version });
    await settle(w);
    const publiee = partout(w, def.key, '1.0.0');
    expect(publiee.status).toBe('published');
    expect(publiee.checksum).toBe(checksumOf(modifiee));
    expect(publiee.def.formatVersion).toBe(2);

    // Membre neuf ajouté puis retiré : 2, puis 1 et l'empreinte d'avant, sur chaque poste.
    const b = await w.a.call('methods.createDraft', { key: 'user.sm13_b', name: 'B', definition: v1('user.sm13_b') });
    await w.a.call('methods.updateDraft', { key: b.key, version: b.version, definition: { ...b.definition, formatVersion: 2, durationUnit: 'work' } as never });
    await settle(w);
    expect(partout(w, b.key, b.version).def.formatVersion).toBe(2);
    await w.a.call('methods.updateDraft', { key: b.key, version: b.version, definition: { ...b.definition, formatVersion: 2, deliverables: [], durationUnit: 'calendar' } as never });
    await settle(w);
    const revenue = partout(w, b.key, b.version);
    expect(revenue.def.formatVersion).toBe(1);
    expect(revenue.checksum).toBe(b.checksum);

    // Définition DÉCLARÉE 1 porteuse d'un membre neuf (l'écran n'a pas à connaître `formatVersion`) : 2 partout.
    const c = await w.a.call('methods.createDraft', { key: 'user.sm13_c', name: 'C', definition: { ...v1('user.sm13_c'), durationUnit: 'work' } as never });
    expect(c.definition.formatVersion).toBe(2);
    await settle(w);
    expect(partout(w, c.key, c.version).def).toMatchObject({ formatVersion: 2, durationUnit: 'work' });

    // Copie et nouvelle version d'une v1 importée « déclarée 2 » : `formatVersion` 1 sur B aussi.
    await w.a.call('methods.importDefinition', { definition: { ...v1('user.sm13_declaree'), formatVersion: 2 } as never });
    const copie = await w.a.call('methods.createDraft', { from: { key: 'user.sm13_declaree', version: '1.0.0' }, key: 'user.sm13_copie' });
    const suivante = await w.a.call('methods.createDraft', { from: { key: 'user.sm13_declaree', version: '1.0.0' } });
    await settle(w);
    expect(partout(w, 'user.sm13_declaree', '1.0.0').def.formatVersion).toBe(2);
    expect(partout(w, copie.key, copie.version).def.formatVersion).toBe(1);
    expect(partout(w, suivante.key, suivante.version).def.formatVersion).toBe(1);
    // B modifie à son tour le brouillon v2 de A : même ligne partout.
    await w.n.call('methods.updateDraft', { key: c.key, version: c.version, definition: { ...c.definition, description: 'Reprise sur B' } as never });
    await settle(w);
    expect(partout(w, c.key, c.version).def).toMatchObject({ formatVersion: 2, description: 'Reprise sur B' });
  }, 300_000);
});

describe('SM-13 : opérations forgées refusées en entier au point et chez un second poste', () => {
  it('format 3, jeux A et B, entrées difformes, `importDefinition` d’une déclarée 1 porteuse d’un membre v2 : rien d’écrit, la file continue, aucune ligne au journal technique', async () => {
    const w = await world();
    const base = await w.a.call('methods.createDraft', { key: 'user.sm13', name: 'Méthode SM-13', definition: v1() });
    await settle(w);
    const modelId = rowsOf<{ id: string }>(w.a, `SELECT id FROM sync_ops WHERE method = 'methods.createDraft' ORDER BY rowid`)[0]!.id;
    const jeuA = { ...v1(), formatVersion: 2, cleFuture: SECRET };
    const jeuB = { ...v2(), cleFuture: SECRET };
    const format3 = { ...v2(), formatVersion: 3, description: SECRET };
    const UID = '0192f3b0-0000-7000-8000-00000000000c';
    const creer = (definition: unknown, i: number) => ({ key: `user.forge_${i}`, version: '1.0.0', name: 'Forgée', definition, methodUid: UID.replace(/c$/, String(i % 10)) });
    const modifier = (definition: unknown) => ({ key: base.key, version: base.version, definition });
    const cas: [string, string, unknown][] = [
      ['createDraft au format 3', 'methods.createDraft', creer(format3, 1)],
      ['createDraft du jeu A', 'methods.createDraft', creer(jeuA, 2)],
      ['createDraft du jeu B', 'methods.createDraft', creer(jeuB, 3)],
      ['createDraft difforme (étapes en texte)', 'methods.createDraft', creer({ ...v2(), phases: 'a', description: SECRET }, 4)],
      ['createDraft difforme (étape nulle)', 'methods.createDraft', creer({ ...v1(), phases: [null], description: SECRET }, 5)],
      ['updateDraft au format 3', 'methods.updateDraft', modifier(format3)],
      ['updateDraft du jeu A', 'methods.updateDraft', modifier(jeuA)],
      ['updateDraft du jeu B', 'methods.updateDraft', modifier(jeuB)],
      ['updateDraft difforme (règles en objet)', 'methods.updateDraft', modifier({ ...v2(), conditionalRules: {}, description: SECRET })],
      ['updateDraft difforme (points en nombre)', 'methods.updateDraft', modifier({ ...v2(), phases: [{ ...v2().phases[0], points: 3 }], description: SECRET })],
      ['importDefinition d’une déclarée 1 porteuse d’un membre v2', 'methods.importDefinition', { definition: { ...v1('user.forge_import'), durationUnit: 'work', description: SECRET } }],
      ['importDefinition au format 3', 'methods.importDefinition', { definition: { ...format3, key: 'user.forge_import3' } }],
    ];
    configureTechLog(mkdtempSync(join(tmpdir(), 'sm13-journal-')));
    const before = { p: counts(w.p), n: counts(w.n) };
    let i = 0;
    for (const [titre, method, params] of cas) {
      const id = `op-forgee-${++i}`;
      forge(w.a, modelId, id, method, params, []);
      await sync(w.a);
      const st = stateOf(w.a, id);
      expect(st?.state, `${titre} : ${JSON.stringify(st)}`).toBe('refused');
      const erreur = JSON.parse(st!.error!) as { code?: string; message: string };
      // eslint-disable-next-line no-console
      console.log(`CONSTAT SM-13 forgée « ${titre} » : ${erreur.code ?? ''} ${erreur.message}`);
      expect(st!.error!, titre).not.toContain(SECRET);
      expect(st!.error!, titre).not.toContain('INTERNAL');
      if (/format 3|jeu [AB]/.test(titre)) expect(erreur.message, titre).toBe(PHRASE);
      else expect(erreur.message, titre).not.toBe(PHRASE);
      const r = (await received(w, `${id}-n`, method, params, [])) as { ok: boolean; error?: { code?: string; message?: string } };
      expect(r.ok, titre).toBe(false);
      expect(JSON.stringify(r), titre).not.toContain('INTERNAL');
      expect(JSON.stringify(r), titre).not.toContain(SECRET);
    }
    await settle(w);
    expect(counts(w.p)).toEqual(before.p);
    expect(counts(w.n)).toEqual(before.n);
    expect(ligne(w.p, base.key, base.version)!.checksum).toBe(base.checksum);
    expect(ligne(w.n, base.key, base.version)!.checksum).toBe(base.checksum);
    // Rejeu : jamais de ligne `METHOD_FORMAT_UNKNOWN` (le poste d'origine a déjà écrit la sienne, s'il a refusé).
    expect(readTechLog()).not.toContain('METHOD_FORMAT_UNKNOWN');
    expect(readTechLog()).not.toContain(SECRET);
    // La file continue : une opération saine passe ensuite, v2 comprise.
    const saine = await w.a.call('methods.createDraft', { key: 'user.sm13_saine', name: 'Suite saine', definition: v2('user.sm13_saine') });
    await settle(w);
    expect(partout(w, saine.key, saine.version).def.formatVersion).toBe(2);
  }, 600_000);
});
