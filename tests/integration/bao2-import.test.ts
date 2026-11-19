/**
 * BAO-2 (D-259), étape 4 — import d'un planning qui garde la hiérarchie (UC-06, UC-16, UC-42). XML de projet et MPX réels
 * (`tests/fixtures/bao2/`) : aperçu (« sous la ligne N » avant toute écriture), exécution, saut de niveau, ligne ignorée,
 * parent rapproché d'un élément existant, réglage absent = import à plat comme avant, annulation du lot. Deux postes et un
 * point (montage de `imports-replication-deux-postes`) : même arbre au rejeu ; parent non appliqué sur un poste → enfant non
 * appliqué non plus, avec le même motif ; la création ignorée consomme son identifiant.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { ImportSettings } from '../../src/core/contracts/api/imports';
import type { Item } from '../../src/core/contracts/entities';
import { testEnv, type TestEnv } from '../helpers/backend';

const FIXTURES = join(__dirname, '..', 'fixtures', 'bao2');
const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let server: Server | null = null;
afterEach(async () => {
  if (server) await new Promise<void>((r) => server!.close(() => r()));
  server = null;
  env?.cleanup();
});

async function single() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const projectId = (await app.call('projects.create', { name: 'Reprise', methodKey: 'builtin.simple' })).id;
  return { app, projectId };
}
const copy = (name: string): string => {
  const path = join(env.root, name);
  writeFileSync(path, readFileSync(join(FIXTURES, name)));
  return path;
};
const mappingOf = (headers: string[]) => headers.map((h) => ({ Nom: 'title', Début: 'field:debut', Fin: 'field:echeance' })[h] ?? '');
/** Parent de chaque élément, par titres. */
const tree = (list: Item[]) => {
  const byId = new Map(list.map((i) => [i.id, i]));
  return Object.fromEntries(list.filter((i) => !i.deletedAt).map((i) => [i.title, i.parentId ? (byId.get(i.parentId)?.title ?? '?') : null]));
};

describe('BAO-2 — import qui garde la hiérarchie (un poste)', () => {
  it('XML de projet : aperçu « sous la ligne N », saut de niveau averti, exécution, arbre gardé', async () => {
    const { app, projectId } = await single();
    const path = copy('decoupage.xml');
    const p0 = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action' });
    expect(p0.source.format).toBe('mspdi');
    const settings: ImportSettings = { mapping: mappingOf(p0.columns.map((c) => c.header)), keepHierarchy: true };
    const p = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action', settings });
    expect(p.problems).toEqual([]);
    const line = (title: string) => p.rows.find((r) => r.title === title)!.line;
    const under = Object.fromEntries(p.rows.map((r) => [r.title, r.parentLine ?? null]));
    expect(under).toEqual({
      'Lot conception': null,
      Cadrer: line('Lot conception'),
      Maquetter: line('Lot conception'),
      'Atelier utilisateurs': line('Maquetter'),
      'Lot réalisation': null,
      Développer: line('Lot réalisation'),
      Recetter: line('Lot réalisation'),
    });
    expect(p.rows.find((r) => r.title === 'Développer')!.warnings).toContain(`Niveau 3 après un niveau 1 : rattachée à la ligne ${line('Lot réalisation')}.`);
    expect(await app.call('items.list', { projectId })).toEqual([]); // rien d'écrit avant l'exécution
    const batch = await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings, fingerprint: p.fingerprint });
    expect(batch.counts).toMatchObject({ created: 7, error: 0 });
    expect(tree(await app.call('items.list', { projectId }))).toEqual({
      'Lot conception': null,
      Cadrer: 'Lot conception',
      Maquetter: 'Lot conception',
      'Atelier utilisateurs': 'Maquetter',
      'Lot réalisation': null,
      Développer: 'Lot réalisation',
      Recetter: 'Lot réalisation',
    });
    // « Annuler le lot » retire aussi les sous-éléments créés.
    await app.call('imports.revert', { id: batch.id, reason: 'Essai BAO-2' });
    expect(await app.call('items.list', { projectId })).toEqual([]);
  });

  it('réglage absent ou faux : à plat, comme avant ; l’empreinte de l’aperçu ne change qu’avec le réglage', async () => {
    const { app, projectId } = await single();
    const path = copy('decoupage.xml');
    const p0 = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action' });
    const mapping = mappingOf(p0.columns.map((c) => c.header));
    const flat = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action', settings: { mapping } });
    const off = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action', settings: { mapping, keepHierarchy: false } });
    const on = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action', settings: { mapping, keepHierarchy: true } });
    expect(flat.rows.every((r) => !('parentLine' in r))).toBe(true);
    expect(off.rows).toEqual(flat.rows);
    expect(on.fingerprint).not.toBe(flat.fingerprint);
    await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings: { mapping }, fingerprint: flat.fingerprint });
    const list = await app.call('items.list', { projectId });
    expect(list).toHaveLength(7);
    expect(list.some((i) => 'parentId' in i)).toBe(false);
  });

  it('ligne ignorée : son enfant est rattaché à l’ancêtre importé le plus proche, avec un avertissement', async () => {
    const { app, projectId } = await single();
    const path = copy('decoupage.xml');
    const p0 = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action' });
    const maquetter = p0.rows.find((r) => r.cells.some((c) => c.raw === 'Maquetter'))!.index;
    const settings: ImportSettings = { mapping: mappingOf(p0.columns.map((c) => c.header)), keepHierarchy: true, decisions: { [String(maquetter)]: 'skip' } };
    const p = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action', settings });
    const atelier = p.rows.find((r) => r.title === 'Atelier utilisateurs')!;
    const lot = p.rows.find((r) => r.title === 'Lot conception')!;
    const skipped = p.rows.find((r) => r.index === maquetter)!;
    expect(atelier.parentLine).toBe(lot.line);
    expect(atelier.warnings).toContain(`La ligne ${skipped.line} (parent) n’est pas importée : rattachée à la ligne ${lot.line}.`);
    await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings, fingerprint: p.fingerprint });
    expect(tree(await app.call('items.list', { projectId }))['Atelier utilisateurs']).toBe('Lot conception');
  });

  it('parent rapproché d’un élément existant : l’élément existant devient le parent ; il garde son propre parent (limite écrite)', async () => {
    const { app, projectId } = await single();
    const racine = await app.call('items.create', { projectId, typeKey: 'action', title: 'Programme' });
    const lot = await app.call('items.create', { projectId, typeKey: 'action', title: 'Lot conception', parentId: racine.id });
    const path = copy('decoupage.xml');
    const p0 = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action' });
    const settings: ImportSettings = { mapping: mappingOf(p0.columns.map((c) => c.header)), keepHierarchy: true };
    const p = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action', settings });
    expect(p.rows.find((r) => r.title === 'Lot conception')).toMatchObject({ match: { itemId: lot.id } });
    await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings, fingerprint: p.fingerprint });
    const after = await app.call('items.list', { projectId });
    expect(after.filter((i) => i.title === 'Lot conception')).toHaveLength(1);
    expect(tree(after)).toMatchObject({ 'Lot conception': 'Programme', Cadrer: 'Lot conception', Maquetter: 'Lot conception' });
  });

  it('MPX : même hiérarchie par la colonne « Niveau hiérarchique »', async () => {
    const { app, projectId } = await single();
    const path = copy('decoupage.mpx');
    const p0 = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action' });
    expect(p0.source.format).toBe('mpx');
    expect(p0.columns.map((c) => c.header)).toContain('Niveau hiérarchique');
    const settings: ImportSettings = { mapping: mappingOf(p0.columns.map((c) => c.header)), keepHierarchy: true };
    const p = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action', settings });
    await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings, fingerprint: p.fingerprint });
    expect(tree(await app.call('items.list', { projectId }))).toEqual({
      'Lot conception': null,
      Cadrer: 'Lot conception',
      Maquetter: 'Lot conception',
      'Atelier utilisateurs': 'Maquetter',
      'Lot realisation': null,
      Recetter: 'Lot realisation',
    });
  });
});

/* ------------------------------------------------------------------------------ Deux postes */

function station(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name });
}
async function montage() {
  env = testEnv();
  const a = station('Camille');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = station('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, pointDir) });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const tok = await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT });
  await a.call('sync.setToken', { token: tok.token });
  await a.call('sync.register');
  const b = station('Camille-2');
  await b.call('sync.join', { url, profile: 'poste', token: tok.token, directory: join(env.root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: camille.id });
  return { a, b, alpha };
}
const sync = async (...apps: BackendApp[]) => {
  for (const x of apps) expect(await x.call('sync.syncNow')).toMatchObject({ ok: true });
};
const rows = (x: BackendApp) =>
  x.requireSession().db.all<{ id: string; title: string; parent: string | null; deleted: number }>(
    'SELECT i.id AS id, i.title AS title, p.title AS parent, i.deleted_at IS NOT NULL AS deleted FROM items i LEFT JOIN items p ON p.id = i.parent_id ORDER BY i.ref',
  );

describe('BAO-2 — import hiérarchique rejoué sur un autre poste', () => {
  it('même arbre sur B ; l’opération journalisée porte parentIndex ; « Annuler le lot » retire aussi les sous-éléments partout', async () => {
    const { a, b, alpha } = await montage();
    const path = copy('decoupage.xml');
    const p0 = await a.call('imports.preview', { target: { projectId: alpha.id }, sourcePath: path, typeKey: 'action' });
    const settings: ImportSettings = { mapping: mappingOf(p0.columns.map((c) => c.header)), keepHierarchy: true };
    const p = await a.call('imports.preview', { target: { projectId: alpha.id }, sourcePath: path, typeKey: 'action', settings });
    const batch = await a.call('imports.execute', { target: { projectId: alpha.id }, sourcePath: path, typeKey: 'action', settings, fingerprint: p.fingerprint });
    const op = a.requireSession().db.get<{ params: string }>("SELECT params FROM sync_ops WHERE method = 'imports.apply'")!;
    const writes = (JSON.parse(op.params) as { rows: { write?: { parentIndex?: number } }[] }).rows.map((r) => r.write?.parentIndex ?? null);
    expect(writes).toEqual([null, 0, 0, 2, null, 4, 4]);
    await sync(a, b);
    await sync(a, b);
    expect(rows(b)).toEqual(rows(a));
    expect(rows(b).filter((r) => r.parent).length).toBe(5);
    await a.call('imports.revert', { id: batch.id, reason: 'Essai BAO-2' });
    await sync(a, b);
    await sync(a, b);
    expect(rows(b).every((r) => r.deleted === 1)).toBe(true);
    expect(rows(b)).toEqual(rows(a));
  }, 120_000);

  it('piège du rejeu : la ligne parent ne s’applique pas sur B → l’enfant non plus, même motif ; identifiants consommés', async () => {
    const { a, b, alpha } = await montage();
    // « Lot conception » existe déjà sur les deux postes ; la ligne du fichier le rapproche (inchangée).
    const lot = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Lot conception' });
    await sync(a, b);
    await sync(a, b);
    // B supprime le lot pendant que A importe.
    await b.call('items.delete', { id: lot.id, rev: lot.rev });
    const csvPath = join(env.root, 'plan.csv');
    writeFileSync(csvPath, 'Titre;Niveau hiérarchique\nLot conception;1\nCadrer;2\nAutre lot;1\nRecetter;2\n', 'utf8');
    const settings: ImportSettings = { mapping: ['title', ''], keepHierarchy: true };
    const p = await a.call('imports.preview', { target: { projectId: alpha.id }, sourcePath: csvPath, typeKey: 'action', settings });
    expect(p.rows.map((r) => [r.title, r.status, r.parentLine ?? null])).toEqual([
      ['Lot conception', 'unchanged', null],
      ['Cadrer', 'create', 2],
      ['Autre lot', 'create', null],
      ['Recetter', 'create', 4],
    ]);
    const batch = await a.call('imports.execute', { target: { projectId: alpha.id }, sourcePath: csvPath, typeKey: 'action', settings, fingerprint: p.fingerprint });
    expect(batch.counts).toMatchObject({ created: 3 });
    // Sur A, la ligne parent inchangée (rapprochée, non réécrite) est bien le parent de « Cadrer ».
    expect(rows(a).find((r) => r.title === 'Cadrer')!.parent).toBe('Lot conception');
    await sync(a);
    await sync(b);
    const onB = await b.call('imports.get', { id: batch.id });
    const cadrer = onB.rows.find((r) => r.title === 'Cadrer')!;
    expect(cadrer.outcome).toBe('skipped');
    expect(cadrer.message).toContain('Non appliquée : parent non importé sur ce poste');
    // Les autres lignes s'appliquent ; les identifiants suivent les lignes (mêmes que sur A).
    const aIds = new Map(rows(a).map((r) => [r.title, r.id]));
    const bRows = rows(b);
    expect(bRows.find((r) => r.title === 'Cadrer')).toBeUndefined();
    expect(bRows.find((r) => r.title === 'Recetter')).toMatchObject({ id: aIds.get('Recetter'), parent: 'Autre lot' });
    expect(bRows.find((r) => r.title === 'Autre lot')!.id).toBe(aIds.get('Autre lot'));
  }, 120_000);
});
