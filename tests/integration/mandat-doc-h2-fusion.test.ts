/**
 * D-288, tranche doc-h2 (S15-b, reste) — fusionner deux versions **déjà enregistrées** d'un livrable, sans brouillon, API réelle
 * (base temporaire). Les trois versions (deux versions et leur version commune) sont lues par `documents.readNative`, fusionnées par
 * `mergeSavedVersions` (`core/documents/native-merge.ts`) et le résultat enregistré par `documents.saveNativeVersion` avec sa
 * **provenance structurée** (`merge`, ajout seul au contrat) : nouvelle version, les autres restent intactes. Versions non
 * consécutives ; version arrivée pendant la fusion (refus, rien d'écrit, reprise) ; demandes incohérentes refusées ; accès limité.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { join } from 'node:path';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Binding, NativeBlock, NativeEditBlock } from '../../src/core/contracts/api/documents';
import { mergeSavedVersions, nativeMergeEdits, type NativeMergeMine } from '../../src/core/documents/native-merge';
import { readPart } from '../fixtures/documents/docx-builder';
import { methodePV, PV_BINDINGS } from '../fixtures/bao14/methode';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let templateId: string;
const ids: Record<string, string> = {};
const KEY = 'test.recette';
const WS = { kind: 'workspace' } as const;
type Table = Extract<NativeBlock, { kind: 'table' }>;
type Field = Extract<NativeBlock, { kind: 'field' }>;

const create = async (typeKey: string, title: string, fields: Record<string, unknown> = {}) => (await app.call('items.create', { projectId, typeKey, title, fields: fields as never })).id;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: methodePV(KEY) });
  projectId = (await app.call('projects.create', { name: 'Recette Paie', code: 'PAI', methodKey: KEY })).id;
  const t = await app.call('documents.addFromLibrary', { libraryKey: 'generique.pv_recette' });
  await app.call('documents.associateTemplate', { templateId: t.id, methodKey: KEY, typeKey: 'document' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: PV_BINDINGS as unknown as Binding[] });
  templateId = (await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id })).id;
  ids.c1 = await create('campagne', 'Campagne paie');
  ids.t1 = await create('cas_test', 'Calcul du net', { niveau: 'validation' });
  ids.e1 = await create('execution', 'Exécution du net', { cas_test: ids.t1, campagne: ids.c1 });
  ids.r1 = await create('reserve', 'Bulletin de décembre à revoir', { campagne: ids.c1 });
});
afterEach(() => env.cleanup());

async function generatePv(): Promise<string> {
  const g = await app.call('documents.generate', {
    projectId,
    templateId,
    title: 'PV recette paie',
    restrictLists: [
      { typeKey: 'execution', itemIds: [ids.e1!] },
      { typeKey: 'reserve', itemIds: [ids.r1!] },
    ],
  });
  return g.document.item.id;
}

const fieldIndex = (blocks: readonly NativeBlock[], label: string) => blocks.findIndex((b) => b.kind === 'field' && b.label === label);
const fieldText = (blocks: readonly NativeBlock[], label: string) => (blocks[fieldIndex(blocks, label)] as Field).text;
const reservesIndex = (blocks: readonly NativeBlock[]) => blocks.flatMap((b, i) => (b.kind === 'table' ? [i] : []))[1]!;
const keepAll = (blocks: readonly NativeBlock[]): NativeEditBlock[] => blocks.map((_, i) => ({ kind: 'keep', from: i }));

/** Demande d'un bloc de la version reprise, comme l'écran (`draftEdit` : rang dans la version gardée, ou réécrit sans rang). */
const mineEditOf = (mine: readonly NativeMergeMine[]) => (i: number, from: number | null): NativeEditBlock => {
  const b = mine[i]!.block;
  const f = from === null ? {} : { from };
  if (b.kind === 'field') return { kind: 'field', label: b.label, text: b.text, ...f };
  if (b.kind === 'table') return { kind: 'table', columns: b.columns, rows: b.rows.map((r, n) => ({ cells: r.cells, ...(from !== null && mine[i]!.rowsFrom?.[n] != null ? { from: mine[i]!.rowsFrom![n]! } : {}) })), ...f };
  if (b.kind === 'locked') throw new Error('un passage verrouillé n’est jamais réécrit');
  return { kind: b.kind, text: b.text, ...f };
};

/**
 * Historique divergent, sans brouillon : V1 générée ; V2 (Claire) prononce la décision et corrige la réserve ; V3 (retour du
 * prestataire, parti de V1, enregistré « à partir de la version 1 ») nomme les signataires et ajoute une réserve.
 */
async function divergentVersions(documentId: string) {
  const v1 = await app.call('documents.readNative', { documentId });
  const ri = reservesIndex(v1.blocks);
  const reserves = v1.blocks[ri] as Table;
  const claire = keepAll(v1.blocks);
  claire[fieldIndex(v1.blocks, 'Décision')] = { kind: 'field', label: 'Décision', text: 'prononcée avec une réserve', from: fieldIndex(v1.blocks, 'Décision') };
  claire[ri] = { kind: 'table', from: ri, columns: reserves.columns, rows: reserves.rows.map((r, n) => ({ cells: r.cells.map((c, k) => (k === 1 ? 'Bulletin de décembre corrigé' : c)), from: n })) };
  await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: claire, note: 'Décision de Claire' });
  const presta = keepAll(v1.blocks);
  presta[fieldIndex(v1.blocks, 'Signataires')] = { kind: 'field', label: 'Signataires', text: 'Marie Martin', from: fieldIndex(v1.blocks, 'Signataires') };
  presta[ri] = { kind: 'table', from: ri, columns: reserves.columns, rows: [...reserves.rows.map((r, n) => ({ cells: r.cells, from: n })), { cells: reserves.columns.map((_, c) => (c === 1 ? 'Virement de novembre en retard' : '')) }] };
  await app.call('documents.saveNativeVersion', { documentId, baseVersion: 2, sourceVersion: 1, blocks: presta, note: 'Retour du prestataire' });
  const detail = await app.call('documents.get', { documentId });
  const read = (n: number) => app.call('documents.readNative', { documentId, versionId: detail.versions[n - 1]!.id });
  return { detail, ri, read };
}

describe('doc-h2 — deux versions enregistrées fusionnées en une nouvelle version, avec leur provenance', () => {
  it('V2 et V3 (version commune V1) : chacune reprise là où elle seule a changé, réserves réunies ; V4 écrite, provenance structurée, V1 à V3 intactes', async () => {
    const documentId = await generatePv();
    const { detail, ri, read } = await divergentVersions(documentId);
    const [v1, v2, v3] = [await read(1), await read(2), await read(3)];
    const plan = mergeSavedVersions(v1, v2, v3);
    if ('refusal' in plan) throw new Error(plan.refusal);
    expect(plan.kept).toBe('second');
    expect(plan.merge.conflicts).toEqual([]);
    const result = nativeMergeEdits(plan.merge, {}, mineEditOf(plan.mine));
    if (!('edits' in result)) throw new Error('aucun choix attendu');
    const saved = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 3, sourceVersion: 3, blocks: result.edits, merge: { other: 2, common: 1 }, note: 'Relu avec Marie' });
    expect(saved.versions.map((v) => v.version)).toEqual([1, 2, 3, 4]);
    const v4row = saved.versions[3]!;
    expect(v4row.merged).toEqual({ versions: [2, 3], common: 1 });
    expect(v4row.note).toBe('Fusion dans Project OS des versions 2 et 3 (version commune 1) — Relu avec Marie');
    // Les versions d'avant ne portent aucune provenance de fusion et restent à l'octet.
    expect(saved.versions.slice(0, 3).map((v) => v.merged)).toEqual([undefined, undefined, undefined]);
    expect(saved.versions.slice(0, 3).map((v) => [v.sha256, v.intact])).toEqual(detail.versions.map((v) => [v.sha256, true]));

    const v4 = await app.call('documents.readNative', { documentId, versionId: v4row.id });
    expect(fieldText(v4.blocks, 'Décision')).toBe('prononcée avec une réserve');
    expect(fieldText(v4.blocks, 'Signataires')).toBe('Marie Martin');
    expect((v4.blocks[ri] as Table).rows.map((r) => r.cells[1])).toEqual(['Bulletin de décembre corrigé', 'Virement de novembre en retard']);
    // La ligne d'origine garde son lien à la donnée ; le champ repris de la version gardée reste relié.
    expect((v4.blocks[ri] as Table).rows[0]!.links[1]![0]!.key).toMatch(/^reserves_campagne\[RS-\d+\]\.titre$/);
    expect((v4.blocks[fieldIndex(v4.blocks, 'Signataires')] as Field).links).toHaveLength(1);
    // Provenance relue après réouverture de l'espace (stockée, pas seulement rendue).
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: join(env.workspacesDir, 'ws') });
    expect((await app.call('documents.get', { documentId })).versions[3]!.merged).toEqual({ versions: [2, 3], common: 1 });
  });

  it('versions non consécutives : V2 et V3 fusionnées alors que V4 existe déjà ; conflit tranché par la personne ; V5 écrite à partir de V3', async () => {
    const documentId = await generatePv();
    const { read } = await divergentVersions(documentId);
    const v3 = await read(3);
    // V4, sans rapport avec la fusion : le titre relu.
    const relu = keepAll(v3.blocks);
    relu[0] = { kind: 'title', text: 'Procès-verbal de recette (relu)', from: 0 };
    await app.call('documents.saveNativeVersion', { documentId, baseVersion: 3, blocks: relu });
    const [v1, v2] = [await read(1), await read(2)];
    // Les deux versions changent aussi la date différemment : conflit.
    const date = fieldIndex(v1.blocks, 'Date de la décision');
    const datedV2 = { ...v2, blocks: v2.blocks.map((b, i) => (i === date ? { ...(b as Field), text: '14/10/2031' } : b)) };
    const datedV3 = { ...v3, blocks: v3.blocks.map((b, i) => (i === date ? { ...(b as Field), text: '15/10/2031' } : b)) };
    const plan = mergeSavedVersions(v1, datedV2, datedV3);
    if ('refusal' in plan) throw new Error(plan.refusal);
    expect(plan.merge.conflicts).toEqual([`b${date}`]);
    expect(nativeMergeEdits(plan.merge, {}, mineEditOf(plan.mine))).toEqual({ missing: [`b${date}`] });
    const result = nativeMergeEdits(plan.merge, { [`b${date}`]: 'mine' }, mineEditOf(plan.mine));
    if (!('edits' in result)) throw new Error('choix attendu');
    const saved = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 4, sourceVersion: 3, blocks: result.edits, merge: { other: 2, common: 1 } });
    expect(saved.versions.map((v) => v.version)).toEqual([1, 2, 3, 4, 5]);
    expect(saved.versions[4]!.merged).toEqual({ versions: [2, 3], common: 1 });
    expect(saved.versions[4]!.note).toBe('Fusion dans Project OS des versions 2 et 3 (version commune 1)');
    const v5 = await app.call('documents.readNative', { documentId, versionId: saved.versions[4]!.id });
    expect(fieldText(v5.blocks, 'Date de la décision')).toBe('14/10/2031');
    expect(readPart(saved.versions[4]!.absolutePath)).not.toContain('(relu)');
  });
});

describe('doc-h2 — panne et demandes incohérentes', () => {
  it('une version arrive pendant la fusion : refus (CONFLICT), rien d’écrit ; reprise sur la dernière version, même fusion', async () => {
    const documentId = await generatePv();
    const { read } = await divergentVersions(documentId);
    const [v1, v2, v3] = [await read(1), await read(2), await read(3)];
    const plan = mergeSavedVersions(v1, v2, v3);
    if ('refusal' in plan) throw new Error(plan.refusal);
    const result = nativeMergeEdits(plan.merge, {}, mineEditOf(plan.mine));
    if (!('edits' in result)) throw new Error('aucun choix attendu');
    await app.call('documents.saveNativeVersion', { documentId, baseVersion: 3, blocks: keepAll(v3.blocks), note: 'Arrivée pendant la fusion' });
    await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 3, sourceVersion: 3, blocks: result.edits, merge: { other: 2, common: 1 } })).rejects.toMatchObject({ code: 'CONFLICT', details: { latestVersion: 4 } });
    expect((await app.call('documents.get', { documentId })).versions.map((v) => [v.version, v.merged])).toEqual([[1, undefined], [2, undefined], [3, undefined], [4, undefined]]);
    const saved = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 4, sourceVersion: 3, blocks: result.edits, merge: { other: 2, common: 1 } });
    expect(saved.versions[4]!.merged).toEqual({ versions: [2, 3], common: 1 });
  });

  it('provenance incohérente : refusée (VALIDATION ou NOT_FOUND), rien d’écrit', async () => {
    const documentId = await generatePv();
    const { read } = await divergentVersions(documentId);
    const blocks = keepAll((await read(3)).blocks);
    const bad: [{ other: number; common: number }, string][] = [
      [{ other: 3, common: 1 }, 'VALIDATION'], // la version fusionnée est la version gardée
      [{ other: 2, common: 2 }, 'VALIDATION'], // version commune = l'une des deux
      [{ other: 2, common: 3 }, 'VALIDATION'], // version commune plus récente
      [{ other: 7, common: 1 }, 'VALIDATION'], // version inexistante
    ];
    for (const [merge, code] of bad) {
      await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 3, sourceVersion: 3, blocks, merge })).rejects.toMatchObject({ code });
    }
    expect((await app.call('documents.get', { documentId })).versions).toHaveLength(3);
  });
});

describe('doc-h2 — accès limité (espace d’équipe simulé)', () => {
  it('un lecteur des documents lit et compare les versions mais n’enregistre aucune fusion ; un compte sans le projet ne lit aucune version', async () => {
    const documentId = await generatePv();
    const { detail } = await divergentVersions(documentId);
    await app.call('access.enableTeam', { confirm: true });
    const adminId = (await app.call('access.status')).currentAccount!.id;
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const perms: AccessPermission[] = [
      { grant: { kind: 'capability', method: 'projects.get' }, scope: WS },
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'document' } },
    ];
    const role = await app.call('access.createRole', { name: 'Lecteur des documents', permissions: perms });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: WS });
    const max = await app.call('access.createAccount', { name: 'Max' });

    await app.call('access.selectAccount', { accountId: lou.id });
    const read = (n: number) => app.call('documents.readNative', { documentId, versionId: detail.versions[n - 1]!.id });
    const plan = mergeSavedVersions(await read(1), await read(2), await read(3));
    if ('refusal' in plan) throw new Error(plan.refusal);
    const result = nativeMergeEdits(plan.merge, {}, mineEditOf(plan.mine));
    if (!('edits' in result)) throw new Error('aucun choix attendu');
    await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 3, sourceVersion: 3, blocks: result.edits, merge: { other: 2, common: 1 } })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    await app.call('access.selectAccount', { accountId: max.id });
    await expect(app.call('documents.get', { documentId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    for (const v of detail.versions) await expect(app.call('documents.readNative', { documentId, versionId: v.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 3, sourceVersion: 3, blocks: result.edits, merge: { other: 2, common: 1 } })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    await app.call('access.selectAccount', { accountId: adminId });
    expect((await app.call('documents.get', { documentId })).versions).toHaveLength(3);
  });
});
