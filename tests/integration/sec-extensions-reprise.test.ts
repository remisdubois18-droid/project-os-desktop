/**
 * Chantier `sec-fuites-modules`, correctif A, reprise après relecture hostile (UC-38, UC-36 ; décision SEC-2 du
 * propriétaire) : cas qui manquaient à `sec-extensions-activite`.
 *
 * - Copie partielle : une copie détenue par le poste (d'un AUTRE projet) ne fait pas de tout compte actif un « lecteur de
 *   tout l'espace » (la cible d'espace est accordée par la copie ; elle n'est pas un raccourci).
 * - Capacité au nom libre (choisi par l'extension) dans une exécution masquée : neutralisée, y compris un nom qui commence
 *   comme une capacité écrite par l'hôte (`isolation.…`).
 * - Objet qui ne se relit plus (type absent de la méthode, valeurs illisibles) : « non lu », jamais une exception.
 * - Compte qui lit la fiche d'un projet et un seul type : liste typée (y compris une seule liste dont le type lu vient
 *   en premier), liste sans types, création appliquée.
 * - Plus de 400 exécutions affichées (`limit` 500) : toutes sont examinées, y compris à la frontière d'un lot de 400.
 * - Cible inconnue : décidée sur un identifiant qu'aucune copie reçue ne peut porter (plus de 64 caractères).
 *
 * L'hôte est le DOUBLE DE TEST `FakeHost` (aucune isolation).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import type { AccessPermission, AccessScope } from '../../src/core/contracts/api/access';
import { UNKNOWN_TARGET_ID } from '../../src/backend/modules/extensions/service';
import type { ExtensionCallRecord, ExtensionRunRecord } from '../../src/core/contracts/api/extensions';
import { copyDocumentSchema } from '../../src/core/sync/protocol';
import { buildCodeExtension } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const ID = 'exemple.lecture';
const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readScope = (scope: AccessScope): AccessPermission => ({ grant: READ, scope });
type Reply = { ok: boolean; data?: unknown };
type Activity = { runs: ExtensionRunRecord[]; calls: ExtensionCallRecord[] };

const NEUTRAL_RUN = 'Détail non présenté : cette exécution a touché un élément ou un projet que ce compte ne lit pas.';
const NEUTRAL_CAPABILITY = 'capacité non présentée';
const KNOWN_CAPABILITIES = ['ui.render', 'projects.get', 'items.list', 'items.get', 'proposals.create', 'files.choose', 'network.fetch', 'isolation'];

const leaks = (value: unknown, secrets: string[]) => {
  const text = JSON.stringify(value);
  return secrets.filter((s) => text.includes(s));
};

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
  const host = new FakeHost();
  registerExtensionHost(app, host);
  const permissions = ['data.read', 'data.write', 'data.apply'];
  const path = buildCodeExtension(join(env.root, 'reprise.posext'), 'return 1;', { permissions });
  const i = await app.call('extensions.inspect', { path });
  await app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: permissions.map((permission) => ({ permission, scope: WS })) });
  const secret = await app.call('projects.create', { name: 'Projet SECRET-PNAME', methodKey: 'builtin.simple' });
  const hidden = await app.call('items.create', { projectId: secret.id, typeKey: 'action', title: 'Action SECRET-TITLE' });
  const lu = await app.call('projects.create', { name: 'Projet Lu', methodKey: 'builtin.simple' });
  await app.call('items.create', { projectId: lu.id, typeKey: 'action', title: 'Action lue' });
  const dec = await app.call('items.create', { projectId: lu.id, typeKey: 'decision', title: 'Décision SECRET-DEC' });
  return { app, host, secret, hidden, lu, dec };
}

/** Compte créé par le propriétaire, rôle à ces permissions assigné sur tout l'espace, puis choisi sur le poste. */
async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}

/** Exécutions terminées sans appel, insérées directement (`count`, de l'année `year`, identifiants `prefix-n`). */
function insertRuns(app: BackendApp, prefix: string, year: number, count: number) {
  const db = app.requireSession().db;
  for (let r = 0; r < count; r++) {
    db.run(
      "INSERT INTO extension_runs (id, extension_id, version, started_at, started_by, outcome, trigger, node, ended_at, message, calls, refused) VALUES (?, ?, '1.0.0', ?, 'X', 'completed', 'manual', NULL, ?, 'Terminée.', 0, 0)",
      `${prefix}-${r}`, ID, `${year}-01-01T00:00:00.${String(r).padStart(3, '0')}Z`, `${year}-01-01T01:00:00Z`,
    );
  }
}

/** Copie partielle d'un AUTRE projet (sans rapport avec le projet secret), détenue par ce poste (L5-3b). */
function holdPartialCopy(app: BackendApp) {
  const db = app.requireSession().db;
  const at = '2026-10-09T10:00:00Z';
  db.run('INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES (?, ?, ?, ?, ?)', 'project', 'p-copie', 1, JSON.stringify({ projectId: 'p-copie', name: 'Projet copié', methodPart: { key: 'builtin.simple' } }), at);
  db.run(
    'INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES (?, ?, ?, ?, ?)',
    'item', 'itm-c1', 1, JSON.stringify({ id: 'itm-c1', projectId: 'p-copie', ref: 'C-1', typeKey: 'action', title: 'Objet copié', fields: {}, rev: 1, updatedAt: '2026-10-09T08:00:00Z' }), at,
  );
}

describe('A extensions.activity, reprise après relecture (SEC-2)', () => {
  it('copie partielle posée : un compte partiel ne lit pas tout ; propriétaire et lecteur de tout : inchangés', async () => {
    const s = await setup();
    const runs: Record<string, string> = {};
    const launch = async (name: string, program: FakeHost['program']) => {
      s.host.program = program;
      runs[name] = (await s.app.call('extensions.run', { id: ID })).run.id;
    };
    await launch('secretMessage', async (ctx) => {
      const item = (await ctx.call('items.get', { id: s.hidden.id })) as Reply;
      throw new Error(`Traitement impossible de « ${(item.data as { title: string }).title} »`);
    });
    await launch('unknownTarget', async (ctx) => {
      await ctx.call('items.get', { id: 'a b' });
      throw new Error('Cible inconnue SECRET-UNKNOWN');
    });
    await launch('noDesignation', async (ctx) => {
      await ctx.call('ui.render', { blocks: [] });
      return null;
    });
    const individual: Activity = await s.app.call('extensions.activity', { id: ID });
    const SECRETS = [s.hidden.id, 'SECRET-TITLE', 'SECRET-UNKNOWN'];
    expect(leaks(individual, SECRETS)).toEqual(SECRETS);

    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    holdPartialCopy(s.app);
    await member(s.app, owner.id, 'Eve', [group('extensions')]);
    // La copie est bien en vigueur pour Eve (projet copié lisible), le secret ne l'est pas.
    expect((await s.app.call('projects.get', { id: 'p-copie' })).project.name).toBe('Projet copié');
    await expect(s.app.call('items.get', { id: s.hidden.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(s.app.call('projects.get', { id: s.secret.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const eve: Activity = await s.app.call('extensions.activity', { id: ID });
    expect(leaks(eve, SECRETS)).toEqual([]);
    const message = (k: string) => eve.runs.find((r) => r.id === runs[k])!.message;
    expect([message('secretMessage'), message('unknownTarget')]).toEqual([NEUTRAL_RUN, NEUTRAL_RUN]);
    expect(eve.runs.find((r) => r.id === runs.noDesignation)).toEqual(individual.runs.find((r) => r.id === runs.noDesignation));

    // Lecteur de tout l'espace et propriétaire, copie posée : journal entier (cible inconnue comprise).
    await member(s.app, owner.id, 'Wil', [group('extensions'), readScope(WS)]);
    expect(await s.app.call('extensions.activity', { id: ID })).toEqual(individual);
    await s.app.call('access.selectAccount', { accountId: owner.id });
    expect(await s.app.call('extensions.activity', { id: ID })).toEqual(individual);
  }, 60_000);

  it('capacité au nom libre dans une exécution masquée : neutralisée ; capacités connues gardées ; propriétaire inchangé', async () => {
    const s = await setup();
    s.host.program = async (ctx) => {
      const item = (await ctx.call('items.get', { id: s.hidden.id })) as Reply;
      const title = (item.data as { title: string }).title;
      // Nom hors motif : relevé tel quel par le courtier (64 caractères ASCII imprimables).
      await ctx.raw({ token: ctx.request.token, seq: 999, capability: title, params: {} });
      // Nom au bon format mais inconnu.
      await ctx.call(title.toLowerCase().replace(/[^a-z0-9._]/g, '.'), {});
      return null;
    };
    await s.app.call('extensions.run', { id: ID });
    const individual: Activity = await s.app.call('extensions.activity', { id: ID });
    const SECRETS = ['SECRET-TITLE', 'secret.title'];
    expect(leaks(individual.calls.map((c) => c.capability), SECRETS)).toEqual(SECRETS);

    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await s.app.call('extensions.activity', { id: ID })).toEqual(individual);
    await member(s.app, owner.id, 'Eve', [group('extensions')]);
    const eve: Activity = await s.app.call('extensions.activity', { id: ID });
    expect(eve.runs[0]!.message).toBe(NEUTRAL_RUN);
    expect(leaks(eve, SECRETS)).toEqual([]);
    expect(eve.calls.map((c) => c.capability)).toEqual(individual.calls.map((c) => (KNOWN_CAPABILITIES.includes(c.capability) ? c.capability : NEUTRAL_CAPABILITY)));
    expect(eve.calls.map((c) => c.capability)).toContain('items.get');
    expect(eve.calls.filter((c) => c.capability === NEUTRAL_CAPABILITY)).toHaveLength(2);
  }, 60_000);

  it('objet qui ne se relit plus (type absent de la méthode) : « non lu » pour un compte partiel, jamais une erreur', async () => {
    const s = await setup();
    s.host.program = async (ctx) => {
      await ctx.call('items.get', { id: s.hidden.id });
      return null;
    };
    await s.app.call('extensions.run', { id: ID });
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    s.app.requireSession().db.run("UPDATE items SET type_key = 'type_disparu' WHERE id = ?", s.hidden.id);
    const ownerView: Activity = await s.app.call('extensions.activity', { id: ID });
    expect(ownerView.runs[0]!.message).not.toBe(NEUTRAL_RUN);
    await member(s.app, owner.id, 'Eve', [group('extensions')]);
    const eve: Activity = await s.app.call('extensions.activity', { id: ID });
    expect(eve.runs[0]!.message).toBe(NEUTRAL_RUN);
    expect(leaks(eve, [s.hidden.id, 'type_disparu'])).toEqual([]);
  }, 60_000);

  it('fiche du projet et un seul type : liste typée, liste sans types et création appliquée → masquées', async () => {
    const s = await setup();
    const titlesOf = (r: Reply) => (r.ok ? (r.data as { title: string }[]).map((x) => x.title).join(' ; ') : 'refus');
    s.host.program = async (ctx) => {
      throw new Error(`Liste : ${titlesOf((await ctx.call('items.list', { projectId: s.lu.id, typeKeys: ['action', 'decision'] })) as Reply)}`);
    };
    await s.app.call('extensions.run', { id: ID });
    s.host.program = async (ctx) => {
      throw new Error(`Liste : ${titlesOf((await ctx.call('items.list', { projectId: s.lu.id })) as Reply)}`);
    };
    await s.app.call('extensions.run', { id: ID });
    let created = '';
    s.host.program = async (ctx) => {
      const r = (await ctx.call('proposals.create', { projectId: s.lu.id, targetTypeKey: 'decision', title: 'Décision créée' })) as Reply;
      created = (r.data as { itemId?: string }).itemId ?? '';
      return null;
    };
    await s.app.call('extensions.run', { id: ID });
    expect(created).not.toBe('');
    const individual: Activity = await s.app.call('extensions.activity', { id: ID });
    expect(leaks(individual, ['SECRET-DEC', created])).toEqual(['SECRET-DEC', created]);

    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    // Bob : fiche des projets (groupe « projects ») et lecture du seul type « action » ; ni décisions, ni tout le projet.
    await member(s.app, owner.id, 'Bob', [group('extensions'), group('projects'), readScope({ kind: 'type', typeKey: 'action' })]);
    expect((await s.app.call('projects.get', { id: s.lu.id })).project.name).toBe('Projet Lu');
    await expect(s.app.call('items.get', { id: s.dec.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(s.app.call('items.get', { id: created })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const bob: Activity = await s.app.call('extensions.activity', { id: ID });
    expect(leaks(bob, ['SECRET-DEC', created])).toEqual([]);
    expect(bob.runs.map((r) => r.message)).toEqual([NEUTRAL_RUN, NEUTRAL_RUN, NEUTRAL_RUN]);
  }, 60_000);

  it('plus de 400 exécutions affichées (limit 500) : l’exécution la plus ancienne reste examinée', async () => {
    const s = await setup();
    s.host.program = async (ctx) => {
      const r = (await ctx.call('items.get', { id: s.dec.id })) as Reply;
      throw new Error(`Traitement de « ${(r.data as { title: string }).title} »`);
    };
    const first = (await s.app.call('extensions.run', { id: ID })).run.id;
    const db = s.app.requireSession().db;
    db.exec('BEGIN');
    insertRuns(s.app, 'zz', 2099, 420);
    db.exec('COMMIT');
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(s.app, owner.id, 'Eve', [group('extensions')]);
    const eve: Activity = await s.app.call('extensions.activity', { id: ID, limit: 500 });
    expect(eve.runs).toHaveLength(421);
    expect(eve.runs.findIndex((r) => r.id === first)).toBeGreaterThanOrEqual(400);
    expect(leaks(eve, ['SECRET-DEC'])).toEqual([]);
    expect(eve.runs.find((r) => r.id === first)!.message).toBe(NEUTRAL_RUN);
  }, 60_000);

  it('exécution qui touche un objet non lu en 400e position (frontière d’un lot de 400) : examinée', async () => {
    const s = await setup();
    s.host.program = async (ctx) => {
      const h = (await ctx.call('items.get', { id: s.hidden.id })) as Reply;
      throw new Error(`Lu : ${(h.data as { title: string }).title}`);
    };
    const secretRun = (await s.app.call('extensions.run', { id: ID })).run.id;
    const db = s.app.requireSession().db;
    db.exec('BEGIN');
    // 399 exécutions plus récentes, 21 plus anciennes : l'exécution secrète est la 400e (indice 399), dernière du 1er lot.
    insertRuns(s.app, 'zz', 2099, 399);
    insertRuns(s.app, 'aa', 2000, 21);
    db.exec('COMMIT');
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(s.app, owner.id, 'Eve', [group('extensions')]);
    const eve: Activity = await s.app.call('extensions.activity', { id: ID, limit: 500 });
    expect(eve.runs).toHaveLength(421);
    expect(eve.runs.findIndex((r) => r.id === secretRun)).toBe(399);
    expect(eve.runs[399]!.message).toBe(NEUTRAL_RUN);
    expect(leaks(eve, ['SECRET-TITLE', s.hidden.id])).toEqual([]);
  }, 60_000);

  it('une seule liste typée, type lu d’abord puis type non lu : masquée (mémoire par projet ET par type)', async () => {
    const s = await setup();
    // Aucune autre désignation : seule la liste typée décide (l'ordre des types ne doit pas masquer un défaut de mémoire).
    s.host.program = async (ctx) => {
      const r = (await ctx.call('items.list', { projectId: s.lu.id, typeKeys: ['action', 'decision'] })) as Reply;
      throw new Error(`Liste : ${(r.data as { title: string }[]).map((x) => x.title).join(' ; ')}`);
    };
    await s.app.call('extensions.run', { id: ID });
    const individual: Activity = await s.app.call('extensions.activity', { id: ID });
    expect(leaks(individual, ['SECRET-DEC'])).toEqual(['SECRET-DEC']);
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(s.app, owner.id, 'Bob', [group('extensions'), group('projects'), readScope({ kind: 'type', typeKey: 'action' })]);
    await expect(s.app.call('items.get', { id: s.dec.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const bob: Activity = await s.app.call('extensions.activity', { id: ID });
    expect(bob.runs[0]!.message).toBe(NEUTRAL_RUN);
    expect(leaks(bob, ['SECRET-DEC'])).toEqual([]);
  }, 60_000);

  it('objet aux valeurs illisibles (la relecture de la ligne lève) : « non lu » pour un compte partiel, jamais une erreur', async () => {
    const s = await setup();
    s.host.program = async (ctx) => {
      const h = (await ctx.call('items.get', { id: s.hidden.id })) as Reply;
      throw new Error(`Lu : ${(h.data as { title: string }).title}`);
    };
    await s.app.call('extensions.run', { id: ID });
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    s.app.requireSession().db.run("UPDATE items SET fields = '{pas du json' WHERE id = ?", s.hidden.id);
    // Propriétaire : la réponse est rendue (refus prudent possible, sans erreur).
    expect((await s.app.call('extensions.activity', { id: ID })).runs).toHaveLength(1);
    await member(s.app, owner.id, 'Eve', [group('extensions')]);
    const eve: Activity = await s.app.call('extensions.activity', { id: ID });
    expect(eve.runs[0]!.message).toBe(NEUTRAL_RUN);
    expect(leaks(eve, ['SECRET-TITLE', s.hidden.id])).toEqual([]);
  }, 60_000);

  it('capacité « isolation.… » au nom libre dans une exécution masquée : neutralisée (seul « isolation » exact est gardé)', async () => {
    const s = await setup();
    s.host.program = async (ctx) => {
      const h = (await ctx.call('items.get', { id: s.hidden.id })) as Reply;
      await ctx.call(`isolation.${(h.data as { title: string }).title.toLowerCase().replace(/[^a-z0-9._]/g, '.')}`, {});
      return null;
    };
    await s.app.call('extensions.run', { id: ID });
    const individual: Activity = await s.app.call('extensions.activity', { id: ID });
    expect(leaks(individual, ['secret.title'])).toEqual(['secret.title']);
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(s.app, owner.id, 'Eve', [group('extensions')]);
    const eve: Activity = await s.app.call('extensions.activity', { id: ID });
    expect(leaks(eve, ['secret.title', 'SECRET-TITLE'])).toEqual([]);
    // Appels du plus récent au plus ancien : la capacité au nom libre, puis la lecture.
    expect(eve.calls.map((c) => c.capability)).toEqual([NEUTRAL_CAPABILITY, 'items.get']);
  }, 60_000);

  it('cible inconnue : aucune copie reçue ne peut porter l’identifiant sur lequel elle est décidée', async () => {
    const s = await setup();
    s.host.program = async (ctx) => {
      await ctx.call('items.get', { id: 'a b' });
      throw new Error('Cible inconnue SECRET-UNKNOWN');
    };
    await s.app.call('extensions.run', { id: ID });
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(s.app, owner.id, 'Eve', [group('extensions')]);
    expect(leaks(await s.app.call('extensions.activity', { id: ID }), ['SECRET-UNKNOWN'])).toEqual([]);
    const copy = (id: string) => ({
      kind: 'item' as const,
      id,
      seq: 1,
      document: { id, projectId: 'p-x', ref: 'X-1', typeKey: 'action', title: 'x', fields: {}, rev: 1, updatedAt: '2026-10-09T08:00:00Z' },
    });
    // Le protocole refuse une copie qui porterait l'identifiant de la cible inconnue (plus de 64 caractères)…
    expect(UNKNOWN_TARGET_ID.length).toBeGreaterThan(64);
    expect(copyDocumentSchema.safeParse(copy(UNKNOWN_TARGET_ID)).success).toBe(false);
    // … et la plus longue copie qu'il admet, posée comme le ferait un tirage, ne rend pas la cible inconnue lisible.
    const longest = copy(UNKNOWN_TARGET_ID.slice(0, 64));
    expect(copyDocumentSchema.safeParse(longest).success).toBe(true);
    s.app.requireSession().db.run(
      'INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES (?, ?, ?, ?, ?)',
      'item', longest.id, 1, JSON.stringify(longest.document), '2026-10-09T10:00:00Z',
    );
    const eve: Activity = await s.app.call('extensions.activity', { id: ID });
    expect(eve.runs[0]!.message).toBe(NEUTRAL_RUN);
    expect(leaks(eve, ['SECRET-UNKNOWN'])).toEqual([]);
  }, 60_000);
});
