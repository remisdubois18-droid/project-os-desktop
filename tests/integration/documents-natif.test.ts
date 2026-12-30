/**
 * D-288, tranche Doc-A (L2.3-e, L2.3-g, L2.3-f, L2.3-k, L2.3-i, S15-a, L2.3-d) — éditeur natif d'un document Word par blocs, API
 * réelle (base temporaire) : le procès-verbal de recette d'une campagne, généré par la voie existante (`documents.generate` avec
 * `restrictLists`), est lu en blocs, complété dans Project OS (décision, date, signataires saisis, ligne de réserve ajoutée),
 * enregistré comme version 2 immuable ; la version 1 reste à l'octet et garde son visa ; les valeurs reliées gardent leur lien
 * (écarts relus) ; version concurrente refusée puis reprise ; arrêt pendant l'écriture sans trace ; contenu hors sous-ensemble
 * verrouillé et gardé à l'octet ; export DOCX à l'identique et PDF par le port d'impression (aucun convertisseur) ; un compte qui ne
 * lit pas le projet n'obtient rien, un lecteur n'enregistre rien.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding, NativeBlock, NativeDocument, NativeEditBlock } from '../../src/core/contracts/api/documents';
import { isMissingMarker } from '../../src/core/documents/missing-marker';
import { editDocx, readPart, writeDocx } from '../fixtures/documents/docx-builder';
import { methodePV, PV_BINDINGS } from '../fixtures/bao14/methode';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';
import { readFileSync } from '../../src/backend/util/fs';
import { keptContentsOf } from '../../src/backend/workspace/kept-contents';

let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
let projectId: string;
let templateId: string;
const ids: Record<string, string> = {};
const KEY = 'test.recette';

const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
const create = async (typeKey: string, title: string, fields: Record<string, unknown> = {}) => (await app.call('items.create', { projectId, typeKey, title, fields: fields as never })).id;

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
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

/** PV de la campagne 1, par la voie de l'onglet Recette (restriction des listes à la campagne). */
async function generatePv() {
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
const keepAll = (blocks: NativeBlock[]): NativeEditBlock[] => blocks.map((_, i) => ({ kind: 'keep', from: i }));

/** Brouillon du chef de projet : décision, date, signataires saisis ; réserve ajoutée au tableau des réserves ; paragraphe libre. */
function completed(doc: NativeDocument): NativeEditBlock[] {
  const edits = keepAll(doc.blocks);
  const set = (label: string, text: string) => {
    const i = fieldIndex(doc.blocks, label);
    expect(i, label).toBeGreaterThanOrEqual(0);
    edits[i] = { kind: 'field', label, text, from: i };
  };
  set('Décision', 'prononcée avec réserves');
  set('Date de la décision', '12/10/2031');
  set('Signataires', 'Camille Martin, cheffe de projet');
  // Tableau des réserves (le troisième tableau) : la ligne générée gardée, une ligne saisie ajoutée.
  const tables = doc.blocks.flatMap((b, i) => (b.kind === 'table' ? [i] : []));
  const ri = tables[2]!;
  const reserves = doc.blocks[ri] as Extract<NativeBlock, { kind: 'table' }>;
  edits[ri] = {
    kind: 'table',
    from: ri,
    columns: reserves.columns,
    rows: [...reserves.rows.map((r, n) => ({ cells: r.cells, from: n })), { cells: reserves.columns.map((_, c) => (c === 1 ? 'Export comptable à vérifier' : '')) }],
  };
  return edits;
}

describe('lecture en blocs du PV généré (L2.3-d, L2.3-e)', () => {
  it('titre, champs, tableaux limités à la campagne ; décision, date et signataires vides et reliés (jamais préremplis) ; rien de verrouillé', async () => {
    const documentId = await generatePv();
    const doc = await app.call('documents.readNative', { documentId });
    expect(doc).toMatchObject({ editable: true, refusal: null, version: 1, latestVersion: 1 });
    const kinds = doc.blocks.map((b) => b.kind);
    expect(kinds[0]).toBe('title');
    expect(kinds).not.toContain('locked');
    const title = doc.blocks[0] as Extract<NativeBlock, { kind: 'title' | 'heading' }>;
    expect(title.text).toBe('Procès-verbal de recette — Recette Paie');
    expect(title.links).toEqual([{ key: 'nom', text: 'Recette Paie', missing: false }]);
    for (const label of ['Décision', 'Date de la décision', 'Signataires']) {
      const f = doc.blocks[fieldIndex(doc.blocks, label)] as Extract<NativeBlock, { kind: 'field' }>;
      expect(isMissingMarker(f.text), label).toBe(true);
      expect(f.links).toHaveLength(1);
      expect(f.links[0]!.missing, label).toBe(true);
    }
    const tables = doc.blocks.filter((b): b is Extract<NativeBlock, { kind: 'table' }> => b.kind === 'table');
    expect(tables).toHaveLength(3);
    expect(tables[0]!.rows.map((r) => r.cells[1])).toEqual(['Exécution du net']);
    expect(tables[1]!.rows.map((r) => r.cells[0])).toEqual(['Aucun élément']);
    expect(tables[2]!.rows.map((r) => r.cells[1])).toEqual(['Bulletin de décembre à revoir']);
    expect(tables[2]!.rows[0]!.links[1]![0]!.key).toMatch(/^reserves_campagne\[RS-\d+\]\.titre$/);
  });

  it('un fichier qui n’est pas un DOCX n’est pas proposé : raison dite, aucun bloc', async () => {
    const path = join(env.root, 'note.txt');
    mkdirSync(env.root, { recursive: true });
    writeFileSync(path, 'Note simple');
    const d = await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: path, title: 'Note' });
    const doc = await app.call('documents.readNative', { documentId: d.item.id });
    expect(doc.editable).toBe(false);
    // D-288, tranche Doc-G : le motif nomme aussi la présentation (.pptx) et le classeur (.xlsx), modifiables depuis cette tranche.
    expect(doc.refusal).toMatch(/Seuls un document Word \(\.docx\), une présentation PowerPoint \(\.pptx\) et un classeur Excel \(\.xlsx\) se modifient dans Project OS/);
    expect(doc.blocks).toEqual([]);
  });
});

describe('écrire une page (D-590)', () => {
  it('créée en vrai fichier Word, relue bloc par bloc, trouvée par la recherche, modifiée en version 2', async () => {
    const d = await app.call('documents.createPage', { projectId, typeKey: 'document', title: 'Choix du portail', blocks: [{ kind: 'heading', level: 1, text: 'Contexte' }, { kind: 'text', text: 'Accès simple', role: 'bullet' }, { kind: 'text', text: 'Prévenir', role: 'todo' }, { kind: 'table', columns: ['Critère', 'A'], rows: [{ cells: ['Prix', '12'] }] }] });
    expect(d.versions).toMatchObject([{ version: 1, note: 'Page créée dans Project OS', intact: true }]);
    expect(d.versions[0]!.fileName).toMatch(/\.docx$/);
    const doc = await app.call('documents.readNative', { documentId: d.item.id });
    expect(doc).toMatchObject({ editable: true, version: 1 });
    expect(doc.blocks.slice(0, 5).map((b) => [b.kind, 'text' in b ? b.text : ''])).toEqual([['title', 'Choix du portail'], ['heading', 'Contexte'], ['text', 'Accès simple'], ['text', 'Prévenir'], ['table', '']]);
    expect(doc.blocks[3]).toMatchObject({ role: 'todo' });
    await app.call('documents.saveNativeVersion', { documentId: d.item.id, baseVersion: 1, blocks: [...keepAll(doc.blocks), { kind: 'text', text: 'Suite' }] });
    const again = await app.call('documents.readNative', { documentId: d.item.id });
    expect(again.version).toBe(2);
    expect(again.blocks.at(-1)).toMatchObject({ kind: 'text', text: 'Suite' });
  });

  it('refus sans rien créer : titre vide, type inconnu, bloc repris d’une version qui n’existe pas', async () => {
    const before = (await app.call('documents.list', { projectId })).length;
    for (const bad of [{ typeKey: 'document', title: '' }, { typeKey: 'inconnu', title: 'Page' }, { typeKey: 'document', title: 'Page', blocks: [{ kind: 'keep', from: 40 }] }]) await expect(app.call('documents.createPage', { projectId, ...bad } as never)).rejects.toThrow();
    expect(await app.call('documents.list', { projectId })).toHaveLength(before);
  });
});

describe('compléter, enregistrer V2, viser V1, retrouver (L2.3-e, L2.3-g, L2.3-i)', () => {
  it('V2 immuable écrite en DOCX ; V1 intacte avec son visa ; valeurs reliées gardées (écarts relus) ; Journal', async () => {
    const documentId = await generatePv();
    const v1 = await app.call('documents.readNative', { documentId });
    const before = await app.call('documents.get', { documentId });
    const v1Path = before.versions[0]!.absolutePath;
    const v1Sha = sha(v1Path);

    // Visa de V1 : circuit ouvert sur la version 1, visa reçu inscrit avec sa source (personne sans compte).
    const opened = await app.call('docReview.open', { documentId, versionId: before.versions[0]!.id, version: 1, reviewers: [{ accountId: null, name: 'Maître Durand' }] });
    const reviewer = opened.circuits[0]!.reviewers[0]!.id;
    await app.call('docReview.inscribeVisa', { reviewerId: reviewer, verdict: 'favorable', source: 'courriel du 10 octobre' });

    const after = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: completed(v1), note: 'Décision de recette' });
    expect(after.currentVersion).toBe(2);
    const v2 = after.versions[1]!;
    expect(v2).toMatchObject({ version: 2, source: 'imported', note: 'Modifiée dans Project OS — Décision de recette' });
    expect(v2.fileName).toMatch(/\.docx$/);
    // V1 à l'octet ; V2 est un vrai DOCX avec le texte saisi.
    expect(sha(v1Path)).toBe(v1Sha);
    const xml = readPart(v2.absolutePath);
    for (const t of ['prononcée avec réserves', '12/10/2031', 'Camille Martin, cheffe de projet', 'Export comptable à vérifier', 'Bulletin de décembre à revoir']) expect(xml).toContain(t);
    expect(xml).not.toContain('À compléter : décision');

    // Relu en blocs : la décision garde son lien (contrôle `pos:decision`), le marqueur est parti.
    const read2 = await app.call('documents.readNative', { documentId });
    const decision = read2.blocks[fieldIndex(read2.blocks, 'Décision')] as Extract<NativeBlock, { kind: 'field' }>;
    expect(decision).toMatchObject({ text: 'prononcée avec réserves', links: [{ key: 'decision', text: 'prononcée avec réserves', missing: false }] });
    const reserves = read2.blocks.filter((b): b is Extract<NativeBlock, { kind: 'table' }> => b.kind === 'table')[2]!;
    expect(reserves.rows.map((r) => r.cells[1])).toEqual(['Bulletin de décembre à revoir', 'Export comptable à vérifier']);
    expect(reserves.rows[1]!.links.flat()).toEqual([]);

    // Écarts de V2 : la décision saisie dans le document est vue comme « modifiée dans le document » (le lien tient).
    const div = await app.call('documents.divergences', { documentId, versionId: v2.id });
    expect(div.unavailable).toBeNull();
    expect(div.divergences.find((d) => d.key === 'decision')).toMatchObject({ kind: 'document_changed', documentValue: 'prononcée avec réserves' });
    // Aucune ligne de liste perdue : la réserve générée est toujours reliée.
    expect(div.divergences.filter((d) => d.kind === 'removed_from_document' || d.kind === 'row_removed')).toEqual([]);

    // Le visa reste attaché à la version 1.
    const circuits = await app.call('docReview.list', { documentId });
    expect(circuits.circuits[0]).toMatchObject({ version: 1, reviewers: [{ verdict: 'favorable' }] });

    // Retrouver une version : V1 se relit en blocs, inchangée.
    const again1 = await app.call('documents.readNative', { documentId, versionId: before.versions[0]!.id });
    expect(again1.blocks).toEqual(v1.blocks);
    expect(again1).toMatchObject({ version: 1, latestVersion: 2 });
    // Recherche plein texte : le texte saisi est trouvé.
    const hits = await app.call('documents.search', { projectId, query: 'Export comptable' });
    expect(hits.map((h) => h.document.item.id)).toEqual([documentId]);
    const events = await app.call('history.list', { projectId, entityId: documentId, limit: 50 });
    expect(JSON.stringify(events)).toContain('Version 2 modifiée dans Project OS');
  });

  it('tout garder rend les mêmes blocs ; un paragraphe libre mis en forme (marques de l’éditeur riche) se relit en passages', async () => {
    const documentId = await generatePv();
    const v1 = await app.call('documents.readNative', { documentId });
    const edits = keepAll(v1.blocks);
    edits.splice(1, 0, { kind: 'text', text: 'Recette **conforme** avec une *réserve* ++mineure++.', marks: true });
    await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: edits });
    const v2 = await app.call('documents.readNative', { documentId });
    expect(v2.blocks.slice(2)).toEqual(v1.blocks.slice(1));
    expect(v2.blocks[1]).toEqual({
      kind: 'text',
      text: 'Recette conforme avec une réserve mineure.',
      links: [],
      spans: [
        { kind: 'text', text: 'Recette ' },
        { kind: 'strong', text: 'conforme' },
        { kind: 'text', text: ' avec une ' },
        { kind: 'em', text: 'réserve' },
        { kind: 'text', text: ' ' },
        { kind: 'u', text: 'mineure' },
        { kind: 'text', text: '.' },
      ],
    });
  });

  it('texte fixe modifié autour d’une valeur reliée : le lien est retiré, jamais deviné ; texte fixe gardé : le lien tient', async () => {
    const documentId = await generatePv();
    const v1 = await app.call('documents.readNative', { documentId });
    const edits = keepAll(v1.blocks);
    edits[0] = { kind: 'title', text: 'Procès-verbal de recette — Recette Paie (lot 2)', from: 0 };
    await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: edits });
    let read = await app.call('documents.readNative', { documentId });
    expect(read.blocks[0]).toMatchObject({ text: 'Procès-verbal de recette — Recette Paie (lot 2)', links: [{ key: 'nom', text: 'Recette Paie (lot 2)', missing: false }] });
    const edits2 = keepAll(read.blocks);
    edits2[0] = { kind: 'title', text: 'PV de recette — Recette Paie', from: 0 };
    await app.call('documents.saveNativeVersion', { documentId, baseVersion: 2, blocks: edits2 });
    read = await app.call('documents.readNative', { documentId });
    expect(read.blocks[0]).toMatchObject({ text: 'PV de recette — Recette Paie', links: [] });
  });
});

describe('version concurrente, reprise, panne (S15-a, L2.3-g)', () => {
  it('base dépassée : refus CONFLICT nommant la version arrivée, rien d’écrit ; reprise du brouillon comme version suivante, l’autre intacte', async () => {
    const documentId = await generatePv();
    const v1 = await app.call('documents.readNative', { documentId });
    // Un autre auteur enregistre d'abord sa version 2.
    const other = keepAll(v1.blocks);
    other[fieldIndex(v1.blocks, 'Décision')] = { kind: 'field', label: 'Décision', text: 'refusée', from: fieldIndex(v1.blocks, 'Décision') };
    const d2 = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: other });
    const v2Sha = sha(d2.versions[1]!.absolutePath);
    // Le brouillon parti de V1 est refusé.
    const mine = completed(v1);
    const refused = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: mine }).then(
      () => null,
      (e: unknown) => e as { code: string; message: string; details: Record<string, unknown> },
    );
    expect(refused).toMatchObject({ code: 'CONFLICT', details: { baseVersion: 1, latestVersion: 2 } });
    expect(refused!.message).toMatch(/La version 2 \(ajoutée par .+\) est plus récente que la version 1 que vous modifiez : rien n’a été enregistré\. Votre brouillon est gardé/);
    expect((await app.call('documents.get', { documentId })).versions).toHaveLength(2);
    // Reprise : le brouillon (parti de V1) s'enregistre après V2 ; V2 reste à l'octet.
    const d3 = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 2, sourceVersion: 1, blocks: mine });
    expect(d3.versions[2]).toMatchObject({ version: 3, note: 'Modifiée dans Project OS à partir de la version 1' });
    expect(sha(d3.versions[1]!.absolutePath)).toBe(v2Sha);
    expect(readPart(d3.versions[1]!.absolutePath)).toContain('refusée');
    expect(readPart(d3.versions[2]!.absolutePath)).toContain('prononcée avec réserves');
  });

  it('arrêt pendant l’écriture du fichier de version : aucune ligne, aucun fichier partiel, copie de travail inchangée ; réessai réussi', async () => {
    const documentId = await generatePv();
    const v1 = await app.call('documents.readNative', { documentId });
    const before = await app.call('documents.get', { documentId });
    const working = before.workingPath!;
    const workingSha = sha(working);
    // Le disque refuse l'écriture du contenu de la version 2.
    const refused = vi.spyOn(keptContentsOf(app.requireSession().db)!, 'put').mockImplementation(() => {
      throw Object.assign(new Error('EIO : simulé'), { code: 'EIO' });
    });
    await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: completed(v1) })).rejects.toThrow();
    const after = await app.call('documents.get', { documentId });
    expect(after.versions).toHaveLength(1);
    expect(sha(working)).toBe(workingSha);
    refused.mockRestore();
    const ok = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: completed(v1) });
    expect(ok.currentVersion).toBe(2);
    expect(readPart(working)).toContain('prononcée avec réserves');
  });

  it('demande incohérente refusée sans rien écrire : rang inconnu, rang repris deux fois, ligne de mauvaise longueur', async () => {
    const documentId = await generatePv();
    const v1 = await app.call('documents.readNative', { documentId });
    const bad: NativeEditBlock[][] = [
      [{ kind: 'keep', from: 999 }],
      [{ kind: 'keep', from: 0 }, { kind: 'keep', from: 0 }],
      [{ kind: 'table', columns: ['A', 'B'], rows: [{ cells: ['seul'] }] }],
    ];
    for (const blocks of bad) await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('documents.get', { documentId })).versions).toHaveLength(1);
    expect(v1.blocks.length).toBeGreaterThan(3);
  });
});

describe('relecture indépendante (réserves R1 à R3)', () => {
  it('R1 — copie de travail modifiée dans l’éditeur du poste pendant la saisie : relevée comme version suivante, brouillon refusé (CONFLICT), reprise à partir de la version de départ', async () => {
    const documentId = await generatePv();
    const v1 = await app.call('documents.readNative', { documentId });
    const working = (await app.call('documents.get', { documentId })).workingPath!;
    // Modification faite dans Word sur la copie de travail (« Ouvrir dans l’éditeur du poste »).
    editDocx(working, (xml, name) => (name === 'word/document.xml' ? xml.replace('<w:sectPr>', '<w:p><w:r><w:t>Paragraphe ajouté dans Word</w:t></w:r></w:p><w:sectPr>') : xml));
    const refused = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: completed(v1) }).then(
      () => null,
      (e: unknown) => e as { code: string; message: string; details: Record<string, unknown> },
    );
    expect(refused).toMatchObject({ code: 'CONFLICT', details: { baseVersion: 1, latestVersion: 2 } });
    expect(refused!.message).toMatch(/modifiée hors de Project OS .*version 2.*Votre brouillon n’a pas été enregistré/);
    let detail = await app.call('documents.get', { documentId });
    expect(detail.versions.map((v) => [v.version, v.source])).toEqual([[1, 'generated'], [2, 'external']]);
    expect(readPart(detail.versions[1]!.absolutePath)).toContain('Paragraphe ajouté dans Word');
    // Reprise (« Enregistrer mon brouillon comme version 3 ») : la note dit la version de départ ; la version 2 reste intacte.
    const v2Sha = sha(detail.versions[1]!.absolutePath);
    detail = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 2, sourceVersion: 1, blocks: completed(v1) });
    expect(detail.versions[2]).toMatchObject({ version: 3, source: 'imported', note: 'Modifiée dans Project OS à partir de la version 1' });
    expect(sha(detail.versions[1]!.absolutePath)).toBe(v2Sha);
  });

  it('R2 — signet, police, couleur, propriétés de la marque de paragraphe : modifiables et gardés (D-590) ; zone de permission verrouillée ; identifiant des contrôles recopié', async () => {
    const body = [
      '<w:p><w:bookmarkStart w:id="0" w:name="renvoi"/><w:r><w:t>Paragraphe à signet</w:t></w:r><w:bookmarkEnd w:id="0"/></w:p>',
      '<w:p><w:permStart w:id="7" w:edGrp="everyone"/><w:r><w:t>Zone permise</w:t></w:r><w:permEnd w:id="7"/></w:p>',
      '<w:p><w:r><w:rPr><w:lang w:val="fr-FR"/></w:rPr><w:t>Paragraphe en français</w:t></w:r></w:p>',
      '<w:p><w:r><w:rPr><w:noProof/></w:rPr><w:t>Sans vérification</w:t></w:r></w:p>',
      '<w:p><w:r><w:rPr><w:color w:val="FF0000"/></w:rPr><w:t>Texte en rouge</w:t></w:r></w:p>',
      '<w:p><w:r><w:rPr><w:rFonts w:ascii="Arial"/></w:rPr><w:t>Texte en Arial</w:t></w:r></w:p>',
      '<w:p><w:pPr><w:rPr><w:b/></w:rPr></w:pPr><w:r><w:t>Marque de paragraphe en gras</w:t></w:r></w:p>',
      '<w:p><w:r><w:t>Paragraphe simple.</w:t></w:r></w:p>',
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>',
    ].join('');
    const d = await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: writeDocx(join(env.root, 'renvois.docx'), body), title: 'Note à renvois' });
    const documentId = d.item.id;
    const doc = await app.call('documents.readNative', { documentId });
    // Tranche word-langue (D-288, constat de Doc-F) : une langue seule, la même sur tout le paragraphe, ne verrouille plus ; elle est
    // gardée à la réécriture (essais `mandat-word-langue`). D-590 : signet autour du texte, police, couleur et marque de paragraphe
    // sont gardés de même quand le texte change ; `styled` dit que l'écran ne les montre pas.
    expect(doc.blocks.map((b) => b.kind)).toEqual(['text', 'locked', 'text', 'text', 'text', 'text', 'text', 'text']);
    expect(doc.blocks[1]).toMatchObject({ reason: expect.stringMatching(/permission/) });
    expect(doc.blocks[4]).toMatchObject({ spans: [{ text: 'Texte en rouge', color: 'FF0000' }] });
    expect(doc.blocks[5]).toMatchObject({ styled: true });
    const edits = keepAll(doc.blocks);
    for (const i of [0, 3, 5, 6]) edits[i] = { kind: 'text', text: `Texte ${i}`, from: i };
    edits[4] = { kind: 'text', text: 'Texte 4', spans: [{ kind: 'text', text: 'Texte 4', color: 'FF0000' }], from: 4 };
    edits[7] = { kind: 'text', text: 'Paragraphe relu.', from: 7 };
    const saved = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: edits });
    const v2xml = readPart(saved.versions[1]!.absolutePath);
    for (const fragment of ['<w:bookmarkStart w:id="0" w:name="renvoi"/>', '<w:permStart w:id="7" w:edGrp="everyone"/>', '<w:lang w:val="fr-FR"/>', '<w:noProof/>', '<w:color w:val="FF0000"/>', '<w:rFonts w:ascii="Arial"/>', '<w:pPr><w:rPr><w:b/></w:rPr></w:pPr>', 'Paragraphe relu.', '>Texte 0</w:t></w:r><w:bookmarkEnd w:id="0"/>']) expect(v2xml).toContain(fragment);

    // Contrôles de contenu du PV généré : chaque valeur modifiée garde l'identifiant (`w:id`) posé par la génération.
    const pv = await generatePv();
    const p1 = await app.call('documents.readNative', { documentId: pv });
    const s2 = await app.call('documents.saveNativeVersion', { documentId: pv, baseVersion: 1, blocks: completed(p1) });
    const idsOf = (xml: string) => [...xml.matchAll(/<w:tag w:val="([^"]*)"\/><w:id w:val="(\d+)"\/>/g)].map((m) => `${m[1]}=${m[2]}`).sort();
    const sdts = (xml: string) => (xml.match(/<w:sdt>/g) ?? []).length;
    const x1 = readPart(s2.versions[0]!.absolutePath);
    const x2 = readPart(s2.versions[1]!.absolutePath);
    expect(sdts(x1)).toBeGreaterThan(3);
    expect(idsOf(x1)).toHaveLength(sdts(x1));
    expect(idsOf(x2)).toEqual(idsOf(x1));
  });

  it('R3 — document archivé : aucune version (IMMUTABLE) ; une même ligne de tableau reprise deux fois : refus, rien d’écrit', async () => {
    const documentId = await generatePv();
    const v1 = await app.call('documents.readNative', { documentId });
    const ri = v1.blocks.flatMap((b, i) => (b.kind === 'table' ? [i] : []))[1]!;
    const reserves = v1.blocks[ri] as Extract<NativeBlock, { kind: 'table' }>;
    const twice = keepAll(v1.blocks);
    twice[ri] = { kind: 'table', from: ri, columns: reserves.columns, rows: [{ cells: reserves.rows[0]!.cells, from: 0 }, { cells: reserves.rows[0]!.cells, from: 0 }] };
    await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: twice })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/déjà reprise/) });
    expect((await app.call('documents.get', { documentId })).versions).toHaveLength(1);

    await app.call('documents.setArchived', { documentId, archived: true });
    await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: completed(v1) })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    expect((await app.call('documents.get', { documentId })).versions).toHaveLength(1);
  });
});

/** DOCX hors sous-ensemble : image, style de paragraphe, révision ; plus un paragraphe et un champ modifiables. */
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

describe('contenu hors sous-ensemble (L2.3-e : lecture seule avec motif)', () => {
  it('image, révision verrouillées avec motif, style gardé (D-590) ; gardés à l’octet ; les omettre est refusé ; PDF sans convertisseur refusé', async () => {
    const d = await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: mixedDocx(join(env.root, 'fournisseur.docx')), title: 'CR fournisseur' });
    const documentId = d.item.id;
    const doc = await app.call('documents.readNative', { documentId });
    expect(doc.blocks.map((b) => (b.kind === 'locked' ? `locked:${b.reason}` : b.kind))).toEqual([
      'title',
      'text',
      'locked:image ou objet',
      'locked:révisions (suivi des modifications)',
      'field',
      'text',
    ]);
    expect(doc.blocks[1]).toMatchObject({ text: 'Chapitre stylé', styled: true });
    // Omettre un bloc verrouillé : refus, rien d'écrit.
    const withoutLocked: NativeEditBlock[] = [{ kind: 'keep', from: 0 }, { kind: 'keep', from: 4 }, { kind: 'keep', from: 5 }];
    await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: withoutLocked })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/verrouillé/) });
    // Le modifier : refus aussi.
    await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: [...keepAll(doc.blocks).slice(0, 2), { kind: 'text', text: 'x', from: 2 }, ...keepAll(doc.blocks).slice(3)] })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Les garder en modifiant le champ : les blocs verrouillés sont recopiés à l'octet, l'en-tête du paquet aussi.
    const edits = keepAll(doc.blocks);
    edits[4] = { kind: 'field', label: 'Statut', text: 'relu', from: 4 };
    const saved = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: edits });
    const v1xml = readPart(saved.versions[0]!.absolutePath);
    const v2xml = readPart(saved.versions[1]!.absolutePath);
    for (const fragment of ['<w:pPr><w:pStyle w:val="Titre1"/></w:pPr><w:r><w:t>Chapitre stylé</w:t></w:r>', '<w:drawing><wp:inline', '<w:ins w:id="1" w:author="Fournisseur">']) {
      expect(v1xml).toContain(fragment);
      expect(v2xml).toContain(fragment);
    }
    expect(v2xml).toContain('relu');
    expect(readPart(saved.versions[1]!.absolutePath, 'word/header1.xml')).toContain('En-tête du fournisseur');
    await expect(app.call('documents.exportNative', { documentId, format: 'pdf', targetPath: join(env.root, 'cr.pdf') })).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringMatching(/image ou objet|mise en forme de paragraphe/) });
    expect(printer.calls).toHaveLength(0);
  });
});

describe('exports sans programme tiers (L2.3-k)', () => {
  it('DOCX : copie à l’identique de la version ; PDF : impression interne depuis les blocs (aucun convertisseur), texte échappé', async () => {
    const documentId = await generatePv();
    const v1 = await app.call('documents.readNative', { documentId });
    const edits = completed(v1);
    edits.push({ kind: 'text', text: '<script>alert(1)</script> & suite' });
    const saved = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: edits });
    const v2 = saved.versions[1]!;
    const out = join(env.root, 'exports');
    mkdirSync(out, { recursive: true });

    const docx = await app.call('documents.exportNative', { documentId, versionId: v2.id, format: 'docx', targetPath: join(out, 'pv.docx') });
    expect(docx).toMatchObject({ format: 'docx', version: 2, engine: 'Project OS', replaced: false, sha256: v2.sha256 });
    expect(sha(docx.path)).toBe(v2.sha256);

    const pdf = await app.call('documents.exportNative', { documentId, format: 'pdf', targetPath: join(out, 'pv') });
    expect(pdf).toMatchObject({ format: 'pdf', version: 2, engine: 'Project OS' });
    expect(pdf.path).toMatch(/pv\.pdf$/);
    expect(readFileSync(pdf.path).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(printer.calls).toHaveLength(1);
    const html = printer.calls[0]!.html;
    expect(printer.calls[0]!.options.orientation).toBe('portrait');
    expect(html).toContain('<h1>Procès-verbal de recette — Recette Paie</h1>');
    expect(html).toContain('<strong>Décision :</strong> prononcée avec réserves');
    expect(html).toContain('Export comptable à vérifier');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; suite');
    expect(html).not.toContain('<script>');
    // Fichier existant non confirmé : refus, rien de remplacé.
    await expect(app.call('documents.exportNative', { documentId, format: 'docx', targetPath: join(out, 'pv.docx') })).rejects.toMatchObject({ code: 'CONFLICT' });
    // Jamais dans le dossier de l'espace (R-41).
    await expect(app.call('documents.exportNative', { documentId, format: 'docx', targetPath: join(env.workspacesDir, 'ws', 'copie.docx') })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
