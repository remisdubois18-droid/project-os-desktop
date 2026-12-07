/**
 * D-288, tranche Doc-H (S15-b) — comparer et fusionner deux versions natives, API réelle (base temporaire), sans changement de
 * contrat : les deux versions sont lues par `documents.readNative`, fusionnées par `core/documents/native-merge.ts` et le résultat
 * enregistré par `documents.saveNativeVersion` comme nouvelle version. Deux brouillons concurrents sur le procès-verbal de recette ;
 * version arrivée pendant la fusion (refus, rien d'écrit, nouvelle comparaison) ; passages verrouillés gardés à l'octet ; accès
 * limité (un lecteur compare mais n'enregistre rien ; un compte sans le projet ne lit aucune des deux versions).
 */
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Binding, NativeBlock, NativeDocument, NativeEditBlock } from '../../src/core/contracts/api/documents';
import { compareNativeVersions, mergeNativeVersions, nativeMergeEdits, type NativeMergeMine } from '../../src/core/documents/native-merge';
import { editDocx, readPart, writeDocx } from '../fixtures/documents/docx-builder';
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

const fieldIndex = (blocks: NativeBlock[], label: string) => blocks.findIndex((b) => b.kind === 'field' && b.label === label);
const reservesIndex = (blocks: NativeBlock[]) => blocks.flatMap((b, i) => (b.kind === 'table' ? [i] : []))[1]!;
const keepAll = (blocks: NativeBlock[]): NativeEditBlock[] => blocks.map((_, i) => ({ kind: 'keep', from: i }));
const setField = (blocks: NativeBlock[], label: string, text: string): NativeBlock[] => blocks.map((b) => (b.kind === 'field' && b.label === label ? { ...b, text } : b));

/** Brouillon de l'écran : chaque bloc à son rang dans la version de départ (comme `NativeEditor`). */
const asDraft = (blocks: NativeBlock[]): NativeMergeMine[] => blocks.map((block, i) => ({ from: i, block, ...(block.kind === 'table' ? { rowsFrom: block.rows.map((_, n) => n) } : {}) }));

/** Demande d'un bloc du brouillon, comme `draftEdit` de l'écran (rang dans la version arrivée, ou bloc réécrit sans rang). */
const mineEditOf = (mine: NativeMergeMine[]) => (i: number, from: number | null): NativeEditBlock => {
  const b = mine[i]!.block;
  const f = from === null ? {} : { from };
  if (b.kind === 'field') return { kind: 'field', label: b.label, text: b.text, ...f };
  if (b.kind === 'table') return { kind: 'table', columns: b.columns, rows: b.rows.map((r, n) => ({ cells: r.cells, ...(from !== null && mine[i]!.rowsFrom?.[n] != null ? { from: mine[i]!.rowsFrom![n]! } : {}) })), ...f };
  if (b.kind === 'locked') throw new Error('jamais un passage verrouillé du brouillon');
  return { kind: b.kind, text: b.text, ...f };
};

/** Deux auteurs partent de V1 : l'autre enregistre V2 (signataires, date, réserve ajoutée) ; mon brouillon (décision, réserve corrigée, signataires) est refusé. */
async function concurrentDrafts(documentId: string) {
  const v1 = await app.call('documents.readNative', { documentId });
  const ri = reservesIndex(v1.blocks);
  const reserves = v1.blocks[ri] as Table;
  const theirs = keepAll(v1.blocks);
  theirs[fieldIndex(v1.blocks, 'Signataires')] = { kind: 'field', label: 'Signataires', text: 'Lucie Bernard', from: fieldIndex(v1.blocks, 'Signataires') };
  theirs[fieldIndex(v1.blocks, 'Date de la décision')] = { kind: 'field', label: 'Date de la décision', text: '14/10/2031', from: fieldIndex(v1.blocks, 'Date de la décision') };
  theirs[ri] = { kind: 'table', from: ri, columns: reserves.columns, rows: [...reserves.rows.map((r, n) => ({ cells: r.cells, from: n })), { cells: reserves.columns.map((_, c) => (c === 1 ? 'Virement de novembre en retard' : '')) }] };
  await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: theirs });

  let mineBlocks = setField(v1.blocks, 'Décision', 'prononcée avec deux réserves');
  mineBlocks = setField(mineBlocks, 'Signataires', 'Camille Martin, cheffe de projet');
  mineBlocks = mineBlocks.map((b, i) => (i === ri ? { ...reserves, rows: reserves.rows.map((r) => ({ ...r, cells: r.cells.map((c, n) => (n === 1 ? 'Bulletin de décembre corrigé' : c)) })) } : b));
  const mine = asDraft(mineBlocks);
  const mineEdits = mine.map((m, i) => (m.block === v1.blocks[i] ? ({ kind: 'keep', from: i } as NativeEditBlock) : mineEditOf(mine)(i, i)));
  await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: mineEdits })).rejects.toMatchObject({ code: 'CONFLICT', details: { latestVersion: 2 } });
  return { v1, mine, ri };
}

describe('mandat-doc-h — deux brouillons concurrents fusionnés en une nouvelle version', () => {
  it('blocs changés d’un seul côté repris, réserve corrigée et réserve ajoutée réunies, conflit des signataires tranché par la personne ; V3 écrite, V1 et V2 intactes', async () => {
    const documentId = await generatePv();
    const { v1, mine, ri } = await concurrentDrafts(documentId);
    const v2 = await app.call('documents.readNative', { documentId });
    expect(v2.version).toBe(2);
    const merge = mergeNativeVersions(v1.blocks, mine, v2.blocks);
    const signataires = `b${fieldIndex(v1.blocks, 'Signataires')}`;
    expect(merge.conflicts).toEqual([signataires]);
    // Sans choix : aucune demande, rien d'écrit.
    expect(nativeMergeEdits(merge, {}, mineEditOf(mine))).toEqual({ missing: [signataires] });
    const result = nativeMergeEdits(merge, { [signataires]: 'theirs' }, mineEditOf(mine));
    if (!('edits' in result)) throw new Error('choix attendu');
    const saved = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 2, blocks: result.edits, note: 'Fusion d’un brouillon (à partir de la version 1) et de la version 2' });
    expect(saved.versions.map((v) => v.version)).toEqual([1, 2, 3]);
    expect(saved.versions[2]!.note).toBe('Modifiée dans Project OS — Fusion d’un brouillon (à partir de la version 1) et de la version 2');

    const v3 = await app.call('documents.readNative', { documentId, versionId: saved.versions[2]!.id });
    const text = (label: string) => (v3.blocks[fieldIndex(v3.blocks, label)] as Extract<NativeBlock, { kind: 'field' }>).text;
    expect(text('Décision')).toBe('prononcée avec deux réserves');
    expect(text('Date de la décision')).toBe('14/10/2031');
    expect(text('Signataires')).toBe('Lucie Bernard');
    const reserves = v3.blocks[ri] as Table;
    expect(reserves.rows.map((r) => r.cells[1])).toEqual(['Bulletin de décembre corrigé', 'Virement de novembre en retard']);
    // La ligne d'origine garde son lien à la donnée (rang de départ rendu) ; les champs repris de la version 2 restent reliés.
    expect(reserves.rows[0]!.links[1]![0]!.key).toMatch(/^reserves_campagne\[RS-\d+\]\.titre$/);
    expect((v3.blocks[fieldIndex(v3.blocks, 'Signataires')] as Extract<NativeBlock, { kind: 'field' }>).links).toHaveLength(1);
    // V1 et V2 à l'octet.
    expect(readPart(saved.versions[1]!.absolutePath)).toContain('Lucie Bernard');
    expect(readPart(saved.versions[1]!.absolutePath)).not.toContain('prononcée avec deux réserves');
    expect(readPart(saved.versions[0]!.absolutePath)).not.toContain('Lucie Bernard');
    expect(readPart(saved.versions[2]!.absolutePath)).not.toContain('Camille Martin, cheffe de projet');
  });

  it('choix « mon brouillon » sur le conflit : ma valeur enregistrée, réécrite sans rang (le lien n’est jamais rattaché à l’autre texte)', async () => {
    const documentId = await generatePv();
    const { v1, mine } = await concurrentDrafts(documentId);
    const v2 = await app.call('documents.readNative', { documentId });
    const merge = mergeNativeVersions(v1.blocks, mine, v2.blocks);
    const result = nativeMergeEdits(merge, { [merge.conflicts[0]!]: 'mine' }, mineEditOf(mine));
    if (!('edits' in result)) throw new Error('choix attendu');
    const saved = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 2, blocks: result.edits });
    const v3 = await app.call('documents.readNative', { documentId, versionId: saved.versions[2]!.id });
    const sig = v3.blocks[fieldIndex(v3.blocks, 'Signataires')] as Extract<NativeBlock, { kind: 'field' }>;
    expect(sig.text).toBe('Camille Martin, cheffe de projet');
    expect(sig.links).toEqual([]);
  });

  it('panne : une version 3 arrive pendant la fusion → enregistrement refusé (CONFLICT), rien d’écrit ; nouvelle comparaison avec la version 3 puis V4', async () => {
    const documentId = await generatePv();
    const { v1, mine } = await concurrentDrafts(documentId);
    const v2 = await app.call('documents.readNative', { documentId });
    const merge = mergeNativeVersions(v1.blocks, mine, v2.blocks);
    const result = nativeMergeEdits(merge, { [merge.conflicts[0]!]: 'theirs' }, mineEditOf(mine));
    if (!('edits' in result)) throw new Error('choix attendu');
    // Un troisième auteur enregistre la version 3 pendant que la personne fusionne.
    const third = keepAll(v2.blocks);
    third[0] = { kind: 'title', text: 'Procès-verbal de recette — Recette Paie (relu)', from: 0 };
    await app.call('documents.saveNativeVersion', { documentId, baseVersion: 2, blocks: third });
    await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 2, blocks: result.edits })).rejects.toMatchObject({ code: 'CONFLICT', details: { latestVersion: 3 } });
    expect((await app.call('documents.get', { documentId })).versions.map((v) => v.version)).toEqual([1, 2, 3]);
    // Nouvelle comparaison : même brouillon, version arrivée = 3.
    const v3 = await app.call('documents.readNative', { documentId });
    const again = mergeNativeVersions(v1.blocks, mine, v3.blocks);
    const r2 = nativeMergeEdits(again, Object.fromEntries(again.conflicts.map((id) => [id, 'theirs' as const])), mineEditOf(mine));
    if (!('edits' in r2)) throw new Error('choix attendu');
    const saved = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 3, blocks: r2.edits });
    const xml4 = readPart(saved.versions[3]!.absolutePath);
    for (const t of ['(relu)', 'prononcée avec deux réserves', 'Lucie Bernard', 'Bulletin de décembre corrigé', 'Virement de novembre en retard']) expect(xml4).toContain(t);
  });
});

/** Document reçu avec des passages hors du sous-ensemble (style, image, révision). */
function mixedDocx(path: string): string {
  const body = [
    '<w:p><w:pPr><w:spacing w:after="240"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="32"/></w:rPr><w:t xml:space="preserve">Compte rendu fournisseur</w:t></w:r></w:p>',
    '<w:p><w:pPr><w:pStyle w:val="Titre1"/></w:pPr><w:r><w:t>Chapitre stylé</w:t></w:r></w:p>',
    '<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"/></w:drawing></w:r></w:p>',
    '<w:p><w:ins w:id="1" w:author="Fournisseur"><w:r><w:t>Phrase ajoutée en révision</w:t></w:r></w:ins></w:p>',
    '<w:p><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Statut : </w:t></w:r><w:r><w:t>à relire</w:t></w:r></w:p>',
    '<w:p><w:r><w:t>Paragraphe simple.</w:t></w:r></w:p>',
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>',
  ].join('');
  return writeDocx(path, body, 'En-tête du fournisseur');
}

describe('mandat-doc-h — version reçue comparée à la précédente (lecture seule)', () => {
  it('fichier reçu importé comme version 2 : comparé à la version 1 bloc par bloc et ligne par ligne, rien n’est écrit', async () => {
    const documentId = await generatePv();
    const v1 = await app.call('documents.readNative', { documentId });
    const received = join(env.workspacesDir, '..', 'recu', 'PV recette paie (prestataire).docx');
    mkdirSync(join(received, '..'), { recursive: true });
    copyFileSync((await app.call('documents.get', { documentId })).versions[0]!.absolutePath, received);
    editDocx(received, (xml, name) => (name === 'word/document.xml' ? xml.replace('Bulletin de décembre à revoir', 'Bulletin de décembre refait par le prestataire') : xml));
    await app.call('documents.importVersion', { documentId, sourcePath: received, note: 'Retour du prestataire' });
    const detail = await app.call('documents.get', { documentId });
    expect(detail.versions.map((v) => v.version)).toEqual([1, 2]);
    const v2 = await app.call('documents.readNative', { documentId, versionId: detail.versions[1]!.id });
    expect(v2.editable).toBe(true);
    const c = compareNativeVersions(v1.blocks, v2.blocks);
    expect(c.counts).toEqual({ same: v1.blocks.length - 1, changed: 1, added: 0, removed: 0 });
    const ri = reservesIndex(v1.blocks);
    const changed = c.pieces.find((p) => p.status === 'changed')!;
    expect(changed).toMatchObject({ before: ri, after: ri });
    expect(changed.rows!.filter((r) => r.status !== 'same')).toEqual([{ status: 'changed', before: expect.arrayContaining(['Bulletin de décembre à revoir']), after: expect.arrayContaining(['Bulletin de décembre refait par le prestataire']) }]);
    expect((await app.call('documents.get', { documentId })).versions).toHaveLength(2);
  });
});

describe('mandat-doc-h — passages verrouillés jamais fusionnés', () => {
  it('le statut changé par l’un, le paragraphe par l’autre : fusion sans conflit, style, image et révision gardés à l’octet', async () => {
    const d = await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: mixedDocx(join(env.root, 'fournisseur.docx')), title: 'CR fournisseur' });
    const documentId = d.item.id;
    const v1: NativeDocument = await app.call('documents.readNative', { documentId });
    expect(v1.blocks.filter((b) => b.kind === 'locked')).toHaveLength(3);
    const theirs = keepAll(v1.blocks);
    theirs[4] = { kind: 'field', label: 'Statut', text: 'relu', from: 4 };
    await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: theirs });
    const v2 = await app.call('documents.readNative', { documentId });
    const mine = asDraft(v1.blocks.map((b, i) => (i === 5 ? { kind: 'text', text: 'Paragraphe simple, complété.', links: [], spans: [{ kind: 'text', text: 'Paragraphe simple, complété.' }] } : b)));
    const merge = mergeNativeVersions(v1.blocks, mine, v2.blocks);
    expect(merge.conflicts).toEqual([]);
    expect(merge.pieces.map((p) => (p.kind === 'theirs' ? p.status : p.kind))).toEqual(['same', 'locked', 'locked', 'locked', 'theirs', 'mine']);
    const result = nativeMergeEdits(merge, {}, mineEditOf(mine));
    if (!('edits' in result)) throw new Error('aucun choix attendu');
    const saved = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 2, blocks: result.edits });
    const xml3 = readPart(saved.versions[2]!.absolutePath);
    for (const fragment of ['<w:pPr><w:pStyle w:val="Titre1"/></w:pPr><w:r><w:t>Chapitre stylé</w:t></w:r>', '<w:drawing><wp:inline', '<w:ins w:id="1" w:author="Fournisseur">', 'relu', 'Paragraphe simple, complété.']) expect(xml3).toContain(fragment);
    expect(readPart(saved.versions[2]!.absolutePath, 'word/header1.xml')).toContain('En-tête du fournisseur');
  });
});

describe('mandat-doc-h — accès limité', () => {
  it('un lecteur des documents compare les deux versions mais n’enregistre aucune fusion ; un compte sans le projet ne lit aucune des deux', async () => {
    const documentId = await generatePv();
    const { v1, mine } = await concurrentDrafts(documentId);
    const v2id = (await app.call('documents.get', { documentId })).versions[1]!.id;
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
    const v2 = await app.call('documents.readNative', { documentId, versionId: v2id });
    const merge = mergeNativeVersions(v1.blocks, mine, v2.blocks);
    const result = nativeMergeEdits(merge, Object.fromEntries(merge.conflicts.map((id) => [id, 'theirs' as const])), mineEditOf(mine));
    if (!('edits' in result)) throw new Error('choix attendu');
    await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 2, blocks: result.edits })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // Comparaison en lecture seule de la version 2 et de la précédente (chemin de l'écran : liste des versions, puis lecture en blocs).
    const lv1 = (await app.call('documents.get', { documentId })).versions.find((v) => v.version === 1)!;
    const before = await app.call('documents.readNative', { documentId, versionId: lv1.id });
    expect(compareNativeVersions(before.blocks, v2.blocks).counts).toMatchObject({ changed: 3, added: 0, removed: 0 });

    await app.call('access.selectAccount', { accountId: max.id });
    await expect(app.call('documents.get', { documentId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('documents.readNative', { documentId, versionId: v2id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('documents.readNative', { documentId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 2, blocks: result.edits })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    await app.call('access.selectAccount', { accountId: adminId });
    expect((await app.call('documents.get', { documentId })).versions).toHaveLength(2);
  });
});
