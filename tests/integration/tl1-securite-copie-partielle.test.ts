/**
 * TL1, suite de sécurité (4) : copie partielle d'un tableau 1.2.0 (UC-08, UC-42 ; modèle `copies-partielles.test.ts`).
 * Un compte dont la lecture est réglée « seulement mes éléments » (portée partielle) reçoit, au tirage v2, les documents
 * du projet et des SEULES cartes qu'il lit. Aucune date, aucun responsable, aucun titre d'une carte qu'il ne lit pas ne
 * doit se trouver dans ses copies, ni dans ses lectures dérivées (liste, objet, historique), ni dans aucune table de son
 * poste. Chaîne réelle « poste → point → poste » (deux applications, un `PointAuthority`, le serveur HTTP du point).
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessAccount } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import type { Item, Project } from '../../src/core/contracts/entities';
import { copyDocumentSchema, partialItemDocumentSchema, partialProjectDocumentSchema, SYNC_CAP_LINK_END, SYNC_CAP_PARTIAL_V2, type PullResponseV2 } from '../../src/core/sync';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';

let env: TestEnv;
let server: Server | null = null;
afterEach(async () => {
  if (server) await new Promise<void>((r) => server!.close(() => r()));
  server = null;
  env?.cleanup();
});

async function rejects(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

function app(name: string): BackendApp {
  return env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
  });
}

async function listen(authority: PointAuthority): Promise<number> {
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server!.keepAliveTimeout = 120_000;
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  return (server!.address() as AddressInfo).port;
}

const copyRows = (x: BackendApp, kind: 'project' | 'item') =>
  x.requireSession().db.all<{ id: string; seq: number; document: string; received_at: string }>(
    `SELECT id, seq, document, received_at FROM sync_copy_documents WHERE kind = ? ORDER BY id`,
    kind,
  );

/** Copies partielles de la réponse : documents `project`/`item` et leurs retraits. */
const partialOf = (v: PullResponseV2) =>
  v.copies.filter((c) => c.kind === 'project' || c.kind === 'item' || (c.kind === 'withdraw' && (c.copyKind === 'project' || c.copyKind === 'item')));

/** Capacités annoncées par un poste à jour à chaque tirage (`x-pos-caps`) — les tirages d'inspection le simulent. */
const CAPS = [SYNC_CAP_LINK_END, SYNC_CAP_PARTIAL_V2];

/**
 * Poste A : équipe (Camille administratrice) ; Lou a une lecture réglée « seulement mes éléments »
 * (portée `partial`), Bob lit Alpha entier, Ève et Zoé sont libres de rôle ; puis le point (archive de
 * A), son serveur, l'inscription de Camille et le jeton de Lou.
 */
async function chain(seed: (a: BackendApp, alpha: Project, ids: Record<'lou' | 'bob' | 'eve' | 'zoe', AccessAccount>) => Promise<void>) {
  const root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.board' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const bob = await a.call('access.createAccount', { name: 'Bob' });
  const eve = await a.call('access.createAccount', { name: 'Ève' });
  const zoe = await a.call('access.createAccount', { name: 'Zoé' });
  // Lou : lecture sous règle « seulement mes éléments » → portée `partial` sur tout projet couvrant.
  const mesObjets = await a.call('access.createRole', {
    name: 'Mes objets',
    permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' }, rule: { op: 'eq', field: 'responsable', value: '@moi' } }],
  });
  await a.call('access.assign', { accountId: lou.id, roleId: mesObjets.id, scope: { kind: 'workspace' } });
  // Bob : lecteur entier d'Alpha.
  const lecture = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await a.call('access.assign', { accountId: bob.id, roleId: lecture.id, scope: { kind: 'project', projectId: alpha.id } });

  await seed(a, alpha, { lou, bob, eve, zoe });

  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  const authority = new PointAuthority(p, pointDir);
  const url = `http://127.0.0.1:${await listen(authority)}`;

  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const tokLou = await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT });
  return { root, a, p, authority, url, alpha, camille, lou, bob, eve, zoe, lecture, tokLou };
}

const SECRET_TITLE = 'SECRET-TITRE-ZED';
const SECRET_PERSON = 'Zed-Secret';
const SECRET_DATES = ['2031-09-09', '2031-10-10'];

/** Toutes les valeurs de toutes les tables du poste qui contiennent un des fragments. */
function leaksIn(x: BackendApp, fragments: readonly string[]): string[] {
  const db = x.requireSession().db;
  const out: string[] = [];
  for (const { name } of db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`)) {
    for (const row of db.all<Record<string, unknown>>(`SELECT * FROM "${name.replace(/"/g, '""')}"`)) {
      for (const [column, value] of Object.entries(row)) {
        const text = typeof value === 'string' ? value : JSON.stringify(value ?? null);
        for (const f of fragments) if (text.includes(f)) out.push(`${name}.${column} : ${f}`);
      }
    }
  }
  return [...new Set(out)];
}

describe('copie partielle d’un tableau 1.2.0 (compte limité)', () => {
  it('Lou ne reçoit que sa carte (dates et responsable compris) : rien des cartes qu’il ne lit pas, ni dans les copies ni dans le poste', async () => {
    env = testEnv();
    let sienne!: Item, autre!: Item, orpheline!: Item;
    const { root, url, alpha, lou, tokLou, authority } = await chain(async (a, alpha) => {
      sienne = await a.call('items.create', { projectId: alpha.id, typeKey: 'carte', title: 'Carte de Lou', fields: { responsable: 'Lou', debut: '2026-11-02', echeance: '2026-11-20' } });
      autre = await a.call('items.create', { projectId: alpha.id, typeKey: 'carte', title: SECRET_TITLE, fields: { responsable: SECRET_PERSON, debut: SECRET_DATES[1]!, echeance: SECRET_DATES[0]! } });
      orpheline = await a.call('items.create', { projectId: alpha.id, typeKey: 'carte', title: 'Carte sans responsable', fields: { echeance: '2031-11-11' } });
    });
    expect(alpha.methodVersion).toBe('1.2.0');

    const b = app('Lou-poste');
    const joined = await b.call('sync.join', { url, profile: 'poste', token: tokLou.token, directory: join(root, 'espaces', 'B') });
    await b.call('access.selectAccount', { accountId: lou.id });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });

    // Copies reçues : le projet (nom, méthode 1.2.0) et la seule carte de Lou, avec ses trois champs.
    expect(copyRows(b, 'project').map((x) => x.id)).toEqual([alpha.id]);
    const objets = copyRows(b, 'item');
    expect(objets.map((x) => x.id)).toEqual([sienne.id]);
    const pdoc = partialProjectDocumentSchema.parse(JSON.parse(copyRows(b, 'project')[0]!.document));
    expect(pdoc).toEqual({ projectId: alpha.id, name: 'Alpha', methodPart: { key: 'builtin.board', version: '1.2.0' } });
    const idoc = partialItemDocumentSchema.parse(JSON.parse(objets[0]!.document));
    expect(idoc).toMatchObject({ id: sienne.id, title: 'Carte de Lou', fields: { responsable: 'Lou', debut: '2026-11-02', echeance: '2026-11-20' } });

    // Lectures dérivées de la copie : la seule carte de Lou ; les autres refusées sans rien citer.
    expect((await b.call('items.list', { projectId: alpha.id })).map((x: { id: string }) => x.id)).toEqual([sienne.id]);
    for (const hidden of [autre, orpheline]) {
      const e = await rejects(b.call('items.get', { id: hidden.id }), 'FORBIDDEN');
      expect(JSON.stringify(e)).not.toMatch(/SECRET|Zed|2031-/);
    }
    expect(await b.call('history.list', { projectId: alpha.id })).toEqual([]);

    // Aucune trace des cartes non lues sur le poste de Lou (toutes les tables), ni dans les copies, ni dans la mémoire du point.
    expect(leaksIn(b, [SECRET_TITLE, SECRET_PERSON, ...SECRET_DATES, '2031-11-11', 'Carte sans responsable'])).toEqual([]);
    // Contrôle positif : le poste de départ, lui, les contient (le balayage sait voir).
    expect(leaksIn(b, ['Carte de Lou']).length).toBeGreaterThan(0);
    void joined;
  }, 120_000);

  it('une date modifiée sur une carte non lue n’atteint pas Lou ; la carte désignée qui change de responsable disparaît de ses copies', async () => {
    env = testEnv();
    let sienne!: Item, autre!: Item;
    const { root, url, a, alpha, lou, tokLou } = await chain(async (x, alpha) => {
      sienne = await x.call('items.create', { projectId: alpha.id, typeKey: 'carte', title: 'Carte de Lou', fields: { responsable: 'Lou', echeance: '2026-11-20' } });
      autre = await x.call('items.create', { projectId: alpha.id, typeKey: 'carte', title: SECRET_TITLE, fields: { responsable: SECRET_PERSON, echeance: SECRET_DATES[0]! } });
    });
    const b = app('Lou-poste');
    await b.call('sync.join', { url, profile: 'poste', token: tokLou.token, directory: join(root, 'espaces', 'B') });
    await b.call('access.selectAccount', { accountId: lou.id });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(copyRows(b, 'item').map((x) => x.id)).toEqual([sienne.id]);

    // La carte non lue change d'échéance et de responsable : rien n'arrive chez Lou.
    await a.call('items.update', { id: autre.id, rev: autre.rev, fields: { echeance: SECRET_DATES[1]!, responsable: 'Zed-Autre-Secret' } });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(copyRows(b, 'item').map((x) => x.id)).toEqual([sienne.id]);
    expect(leaksIn(b, [SECRET_TITLE, SECRET_PERSON, 'Zed-Autre-Secret', ...SECRET_DATES])).toEqual([]);

    // La carte de Lou passe à une autre personne : elle sort de la portée de Lou, la copie est retirée, la date n'y reste pas.
    await a.call('items.update', { id: sienne.id, rev: sienne.rev, fields: { responsable: 'Quelqu’un d’autre', echeance: '2031-12-12' } });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(copyRows(b, 'item')).toEqual([]);
    expect(leaksIn(b, ['2031-12-12', 'Quelqu’un d’autre'])).toEqual([]);
    void alpha;
  }, 120_000);
});
