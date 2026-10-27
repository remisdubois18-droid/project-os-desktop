/**
 * DOC-3 (UC-42, UC-13) : les packs d'éléments créés ou importés sur un poste parviennent aux autres postes de l'équipe, à
 * l'identique, sans chemin ni lecture rejouée. `packs.create` et `packs.import` se journalisent sous `packs.record` (rejeu
 * seul) ; une même clé et version aux contenus différents est refusée par le point (message de `insert`), le pack du
 * perdant reste sur son poste et son contenu est versé au dossier de récupération. Deux postes et un point (même montage
 * que `imports-replication-deux-postes.test.ts`).
 */
import { writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { checksumOf } from '../../src/backend/util/hash';
import { buildElementPack, serializeElementPack } from '../../src/core/packs';
import { enteredValues } from '../../src/backend/modules/sync/recovery-fields';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { blankMethod } from '../../src/core/methods/builtin';
import { IDENTIFYING_PROPS, writeDocx } from '../fixtures/documents/docx-builder';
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
  env.cleanup();
});

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name });
}

function sourceMethod(): MethodDefinition {
  return {
    ...structuredClone(blankMethod),
    key: 'user.source',
    version: '1.0.0',
    name: 'Méthode source',
    views: [],
    phases: [],
    objectTypes: [
      {
        key: 'tache',
        label: 'Tâche',
        pluralLabel: 'Tâches',
        refPrefix: 'T',
        traits: ['action'],
        workflow: 'suivi',
        fields: [{ key: 'responsable', label: 'Responsable', type: 'person' }],
        form: { sections: [{ key: 'pilotage', label: 'Pilotage', fields: ['responsable'] }] },
      },
    ],
    workflows: [
      {
        key: 'suivi',
        label: 'Suivi',
        initial: 'a_faire',
        states: [
          { key: 'a_faire', label: 'À faire', category: 'todo' },
          { key: 'fait', label: 'Fait', category: 'done' },
        ],
        transitions: [{ from: ['a_faire'], to: 'fait' }],
      },
    ],
  };
}

const baseCreate = { methodKey: 'user.source', methodVersion: '1.0.0', key: 'suivi_taches', version: '1.0.0', name: 'Suivi des tâches', workflows: ['suivi'], forms: ['tache'], templates: [] };

/** Point + poste A (Camille, administratrice) + poste B (joint sous le compte de Bob : écriture ou lecture seule sur l'espace). */
async function montage(bobRights: 'write' | 'read' = 'write') {
  env = testEnv();
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: sourceMethod() });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const bob = await a.call('access.createAccount', { name: 'Bob' });
  const permissions = [
    { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
    ...(bobRights === 'write' ? [{ grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } }] : []),
  ] as const;
  const role = await a.call('access.createRole', { name: 'Équipe', permissions: [...permissions] });
  await a.call('access.assign', { accountId: bob.id, roleId: role.id, scope: { kind: 'workspace' } });
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server.keepAliveTimeout = 120_000;
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const b = app('Bob');
  await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: bob.id, bootstrapToken: BOOT })).token, directory: join(env.root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: bob.id });
  expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
  return { a, b, p };
}

const packRows = (x: BackendApp) => x.requireSession().db.all<Record<string, unknown>>('SELECT * FROM packs_versions ORDER BY pack_key, version');
const opsOf = (x: BackendApp) => x.requireSession().db.all<{ id: string; method: string; params: string | null; state: string; transactions: number; error: string | null }>('SELECT id, method, params, state, transactions, error FROM sync_ops ORDER BY local_seq');
const sync = async (...apps: BackendApp[]) => {
  for (const x of apps) expect(await x.call('sync.syncNow')).toMatchObject({ ok: true });
};
const round = async (a: BackendApp, b: BackendApp) => {
  await sync(a, b);
  await sync(a, b);
};

describe('DOC-3 : réplication des packs d’éléments sur deux postes', () => {
  it('un pack créé sur A (avec référence de modèle) est sur B, identique à l’octet près ; trois espaces identiques ; rien du poste ne voyage', async () => {
    const { a, b, p } = await montage();
    const docx = writeDocx(join(env.root, 'Compte rendu.docx'), undefined, undefined, IDENTIFYING_PROPS);
    const tpl = await a.call('documents.importTemplate', { sourcePath: docx, name: 'Compte rendu' });
    const created = await a.call('packs.create', { ...baseCreate, templates: [{ templateId: tpl.id }] });
    expect(created.content.templates).toHaveLength(1);
    // Le journal porte le résultat, pas le geste.
    expect((await a.call('sync.journal')).entries.map((e) => ({ method: e.method, state: e.state })).filter((e) => e.method.startsWith('packs.'))).toEqual([{ method: 'packs.record', state: 'pending' }]);
    await round(a, b);
    expect(packRows(a)).toHaveLength(1);
    expect(packRows(b)).toEqual(packRows(a));
    expect(packRows(p)).toEqual(packRows(a));
    expect(await b.call('packs.get', { key: 'suivi_taches', version: '1.0.0' })).toEqual(created);
    expect((await b.call('packs.list')).map((x) => x.key)).toEqual(['suivi_taches']);
    // Aucun chemin, aucun octet : seulement le pack complet.
    const sent = opsOf(a).find((o) => o.method === 'packs.record')!;
    expect(sent.params).not.toContain(env.root);
    expect(sent.params).not.toContain('"path"');
    expect(sent.params).not.toContain('sourcePath');
    expect(JSON.parse(sent.params!)).toMatchObject({ key: 'suivi_taches', version: '1.0.0', checksum: created.checksum, origin: 'created', source: null });
    // Depuis DOC-2, le modèle de A est sur B : la référence du pack se résout sur le modèle reçu (même nom, première version).
    const resolved = await b.call('packs.resolveTemplates', { key: 'suivi_taches', version: '1.0.0' });
    expect(resolved).toHaveLength(1);
    expect(resolved[0]).toMatchObject({ ref: created.content.templates[0], match: { templateName: 'Compte rendu', version: 1 } });
    expect((await b.call('documents.listTemplates', { includeArchived: true })).map((t) => t.name)).toEqual(['Compte rendu']);
  }, 90_000);

  it('un pack importé d’un fichier (copie sous une autre clé) arrive sur B sans le chemin du fichier', async () => {
    const { a, b } = await montage();
    await a.call('packs.create', baseCreate);
    const file = join(env.root, 'pack.json');
    await a.call('packs.export', { key: 'suivi_taches', version: '1.0.0', path: file });
    const preview = await a.call('packs.read', { path: file });
    const copy = await a.call('packs.import', { path: file, checksum: preview.pack.checksum, targetKey: 'suivi_copie' });
    expect(copy.created).toBe(true);
    expect(opsOf(a).map((o) => o.method).filter((m) => m === 'packs.create' || m === 'packs.import' || m === 'packs.record')).toEqual(['packs.record', 'packs.record']);
    for (const o of opsOf(a).filter((x) => x.method === 'packs.record')) {
      expect(o.params).not.toContain(env.root);
      expect(o.params).not.toContain('"path"');
    }
    await round(a, b);
    expect(packRows(a)).toHaveLength(2);
    expect(packRows(b)).toEqual(packRows(a));
    expect((await b.call('packs.get', { key: 'suivi_copie', version: '1.0.0' })).origin).toBe('imported');
  }, 90_000);

  it('un pack importé par une extension garde sa provenance sur B', async () => {
    const { a, b } = await montage();
    const content = (await a.call('packs.create', baseCreate)).content;
    const file = join(env.root, 'pack-extension.json');
    const pack = buildElementPack({ key: 'pack_extension', version: '1.0.0', name: 'Pack d’extension', description: '', author: '', createdAt: '2026-10-01T08:00:00.000Z', software: { name: 'Project OS', version: '0.0.0' } }, content, checksumOf);
    writeFileSync(file, serializeElementPack(pack), 'utf8');
    const via = { extensionId: 'ext.exemple', extensionVersion: '2.0.0' };
    const preview = await a.call('packs.read', { path: file });
    const imported = await a.call('packs.import', { path: file, checksum: preview.pack.checksum, via });
    expect(imported.detail.source).toEqual({ kind: 'extension', ...via });
    await round(a, b);
    expect((await b.call('packs.get', { key: 'pack_extension', version: '1.0.0' })).source).toEqual({ kind: 'extension', ...via });
    expect(packRows(b)).toEqual(packRows(a));
  }, 90_000);

  it('même clé et même version sur deux postes, contenus différents : le second est refusé avec le message existant, son pack reste et va au dossier de récupération', async () => {
    const { a, b, p } = await montage();
    await a.call('packs.create', { ...baseCreate, name: 'Version de Camille' });
    await b.call('packs.create', { ...baseCreate, name: 'Version de Bob', workflows: [] });
    const mineB = packRows(b)[0]!;
    await sync(a);
    const result = await b.call('sync.syncNow');
    expect(result).toMatchObject({ ok: true, refused: 1 });
    const refused = opsOf(b).find((o) => o.method === 'packs.record')!;
    expect(refused.state).toBe('refused');
    const error = JSON.parse(refused.error!) as { code: string; message: string };
    expect(error.code).toBe('CONFLICT');
    expect(error.message).toContain('existe déjà dans l’espace');
    expect(error.message).not.toBe('Cette valeur est déjà utilisée.');
    // Rien n'est effacé ni écrasé : le point garde le premier, le poste du perdant garde le sien.
    expect(packRows(p)).toHaveLength(1);
    expect(packRows(p)[0]!.name).toBe('Version de Camille');
    expect(packRows(b).find((r) => r.name === 'Version de Bob')).toEqual(mineB);
    // Le dossier de récupération verse le contenu du pack du perdant.
    const { values } = enteredValues('packs.record', JSON.parse(refused.params!), { created: false, changes: null, transactions: refused.transactions });
    expect(values).toEqual({ content: JSON.parse(refused.params!).content });
    expect((values.content as { workflows: unknown[] }).workflows).toEqual([]);
  }, 90_000);

  it('même clé, même version et même contenu sur deux postes : idempotent, aucun refus ; un pack rejoué deux fois reste une seule ligne', async () => {
    const { a, b, p } = await montage();
    await a.call('packs.create', baseCreate);
    const file = join(env.root, 'pack.json');
    await a.call('packs.export', { key: 'suivi_taches', version: '1.0.0', path: file });
    await round(a, b);
    // B reçoit le pack de A ; on rejoue l'opération telle quelle une seconde fois (même contenu).
    const original = opsOf(a).find((o) => o.method === 'packs.record')!;
    a.requireSession().db.run(
      `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
       SELECT 'op-rejouee', method, params, created_ids, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
      original.id,
    );
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    await round(a, b);
    expect(packRows(p)).toHaveLength(1);
    expect(packRows(b)).toHaveLength(1);
    expect(packRows(a)).toHaveLength(1);
    expect(packRows(b)).toEqual(packRows(a));
  }, 90_000);

  it('l’appel direct de packs.record est refusé (rejeu seul) ; un compte en lecture seule ne crée rien mais reçoit les packs', async () => {
    const { a, b } = await montage('read');
    const detail = await a.call('packs.create', baseCreate);
    await expect(
      a.call('packs.record', {
        key: 'direct',
        version: '1.0.0',
        name: 'Direct',
        description: '',
        author: '',
        createdAt: detail.createdAt,
        software: detail.software,
        checksum: detail.checksum,
        content: detail.content,
        origin: 'created',
        source: null,
        summary: 'Pack direct',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(b.call('packs.create', { ...baseCreate, key: 'autre' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(opsOf(b).filter((o) => o.method.startsWith('packs.'))).toEqual([]);
    await round(a, b);
    expect(packRows(b)).toEqual(packRows(a));
    expect(await b.call('packs.get', { key: 'suivi_taches', version: '1.0.0' })).toEqual(detail);
  }, 90_000);
});
