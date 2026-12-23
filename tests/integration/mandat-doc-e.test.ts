/**
 * D-288, tranche Doc-E (L2.3-o) — preuves des opérations « Modifier dans Project OS » et « Diffuser » de la matrice des formats,
 * par l'API réelle (base temporaire), en réutilisant les voies livrées (Doc-A : éditeur par blocs ; Doc-C : copie à
 * l'identique, format `original`) :
 * - `formats:docx:edit` : le procès-verbal de recette généré est lu en blocs, complété, enregistré en version 2 ; la version 1
 *   reste à l'octet et se relit à l'identique ; la valeur reliée saisie garde son lien ; version concurrente refusée
 *   (`CONFLICT`, rien d'écrit) puis reprise du brouillon comme version suivante ; document Word de plus de 16 Mio : refus
 *   expliqué, aucune version écrite (relecture de la tranche, réserve R1 : chaque mot du détail de la case a son essai) ;
 *   document Word reçu : commentaire et révision montrés comme blocs verrouillés avec leur motif, ni acceptés ni refusés
 *   (les modifier est refusé), recopiés à l'octet dans la version suivante (réserve R3 : libellé de la case) ;
 * - `formats:<docx|xlsx|pptx|pdf|odt>:distribute` : copie à l'identique d'une version pour un destinataire, sans programme
 *   tiers (mêmes octets que le fichier reçu, empreinte de la version) ; destination jamais dans le dossier de l'espace,
 *   remplacement seulement confirmé ; présentation générée : copie sans ses repères invisibles, version de l'espace à l'octet ;
 * - pannes : une présentation avec macros (.pptm), un classeur avec macros (.xlsm) ou un document ODT reçus ne se modifient pas dans Project OS (refus qui renvoie à
 *   « Ouvrir pour modifier », aucune version écrite) ; version altérée : copie refusée, rien d'écrit ;
 * - concordance : chaque opération indispensable de la matrice dit ce que fait réellement le produit (écart bloquant = refus,
 *   partiel = geste réussi).
 */
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding, NativeBlock, NativeEditBlock } from '../../src/core/contracts/api/documents';
import { buildMatrix, essentialCells } from '../../src/core/formats/matrix';
import { methodePV, PV_BINDINGS } from '../fixtures/bao14/methode';
import { p, readPart, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { readZipPart, writeZip, zipEntries } from '../fixtures/formats/odf-builder';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { existsSync, readFileSync } from '../../src/backend/util/fs';
import { surDisque } from '../helpers/magasin';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let templateId: string;
let out: string;
const KEY = 'test.recette';

const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
/** Début ou fin de repère invisible d'une présentation générée (caractères d'étiquette Unicode, D-255). */
const MARK = /[\u{E007B}\u{E007D}]/u;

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
  out = join(env.root, 'destinataire');
  mkdirSync(out, { recursive: true });
});
afterEach(() => env.cleanup());

/** Fichiers reçus, un par format diffusable de la matrice. */
function received(): Record<string, string> {
  const pdf = join(env.root, 'rapport.pdf');
  writeFileSync(pdf, makePdf(2));
  return {
    docx: join(CORPUS_DIR, 'texte', 'note.docx'),
    xlsx: join(CORPUS_DIR, 'tableur', 'note.xlsx'),
    pptx: join(CORPUS_DIR, 'presentation', 'note.pptx'),
    pdf,
    odt: join(CORPUS_DIR, 'texte', 'note.odt'),
  };
}

async function importDoc(title: string, sourcePath: string) {
  const d = await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath, title });
  return { documentId: d.item.id, version: d.versions[0]! };
}

const fieldIndex = (blocks: NativeBlock[], label: string) => blocks.findIndex((b) => b.kind === 'field' && b.label === label);
const keepAll = (blocks: NativeBlock[]): NativeEditBlock[] => blocks.map((_, i) => ({ kind: 'keep', from: i }));
/** Brouillon : la version lue, champ « Décision » remplacé. */
function decided(blocks: NativeBlock[], text: string): NativeEditBlock[] {
  const edits = keepAll(blocks);
  const i = fieldIndex(blocks, 'Décision');
  expect(i).toBeGreaterThanOrEqual(0);
  edits[i] = { kind: 'field', label: 'Décision', text, from: i };
  return edits;
}

describe('Modifier dans Project OS : document Word', () => {
  it('formats:docx:edit — PV de recette lu en blocs, complété, enregistré en version 2 ; version 1 intacte', async () => {
    const g = await app.call('documents.generate', { projectId, templateId, title: 'PV recette paie' });
    const documentId = g.document.item.id;
    const v1Path = g.document.versions[0]!.absolutePath;
    const v1Sha = sha(v1Path);
    const v1 = await app.call('documents.readNative', { documentId });
    expect(v1).toMatchObject({ editable: true, refusal: null, version: 1 });
    expect(v1.blocks[0]!.kind).toBe('title');
    const after = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: decided(v1.blocks, 'prononcée sans réserve') });
    expect(after.currentVersion).toBe(2);
    expect(after.versions[1]!.fileName).toMatch(/\.docx$/);
    expect(readPart(after.versions[1]!.absolutePath)).toContain('prononcée sans réserve');
    // Valeur reliée gardée : la décision saisie garde son lien (`pos:decision`), relue en version 2.
    const v2 = await app.call('documents.readNative', { documentId });
    expect(v2.blocks[fieldIndex(v2.blocks, 'Décision')]).toMatchObject({ text: 'prononcée sans réserve', links: [{ key: 'decision', missing: false }] });
    // Version 1 à l'octet, relue à l'identique.
    expect(sha(v1Path)).toBe(v1Sha);
    const again = await app.call('documents.readNative', { documentId, versionId: g.document.versions[0]!.id });
    expect(again.blocks).toEqual(v1.blocks);
  });

  it('formats:docx:edit — version concurrente : refus CONFLICT, rien d’écrit ; reprise du brouillon comme version suivante', async () => {
    const g = await app.call('documents.generate', { projectId, templateId, title: 'PV recette paie' });
    const documentId = g.document.item.id;
    const v1 = await app.call('documents.readNative', { documentId });
    const d2 = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: decided(v1.blocks, 'refusée') });
    const v2Sha = sha(d2.versions[1]!.absolutePath);
    const mine = decided(v1.blocks, 'prononcée avec réserves');
    await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: mine })).rejects.toMatchObject({
      code: 'CONFLICT',
      message: expect.stringContaining('Votre brouillon est gardé à l’écran'),
      details: { baseVersion: 1, latestVersion: 2 },
    });
    expect((await app.call('documents.get', { documentId })).versions).toHaveLength(2);
    const d3 = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 2, sourceVersion: 1, blocks: mine });
    expect(d3.versions[2]).toMatchObject({ version: 3, note: 'Modifiée dans Project OS à partir de la version 1' });
    expect(sha(d3.versions[1]!.absolutePath)).toBe(v2Sha);
    expect(readPart(d3.versions[2]!.absolutePath)).toContain('prononcée avec réserves');
  });

  it('formats:docx:edit — document Word reçu : commentaire et révision montrés verrouillés avec leur motif, ni acceptés ni refusés, gardés à l’octet', async () => {
    const comment = '<w:p><w:commentRangeStart w:id="0"/><w:r><w:t>Délai à confirmer</w:t></w:r><w:commentRangeEnd w:id="0"/><w:r><w:commentReference w:id="0"/></w:r></w:p>';
    const revision = '<w:p><w:ins w:id="1" w:author="Fournisseur" w:date="2031-01-10T09:00:00Z"><w:r><w:t>Ajout du fournisseur</w:t></w:r></w:ins></w:p>';
    const source = writeDocx(join(env.root, 'fournisseur.docx'), `${p('Compte rendu du fournisseur')}${comment}${revision}${p('Suite à donner')}`);
    const { documentId } = await importDoc('CR fournisseur', source);
    const doc = await app.call('documents.readNative', { documentId });
    expect(doc.editable).toBe(true);
    expect(doc.blocks.map((b) => (b.kind === 'locked' ? `verrouillé : ${b.reason} — ${b.preview}` : b.kind))).toEqual([
      'text',
      'verrouillé : commentaire de relecture — Délai à confirmer',
      'verrouillé : révisions (suivi des modifications) — Ajout du fournisseur',
      'text',
    ]);
    // Ni accepter ni refuser : réécrire ou retirer un bloc verrouillé est refusé, rien n'est écrit.
    for (const blocks of [
      [{ kind: 'keep', from: 0 }, { kind: 'text', text: 'Délai à confirmer', from: 1 }, { kind: 'keep', from: 2 }, { kind: 'keep', from: 3 }],
      [{ kind: 'keep', from: 0 }, { kind: 'keep', from: 1 }, { kind: 'keep', from: 3 }],
    ] as NativeEditBlock[][]) {
      await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks })).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    expect((await app.call('documents.get', { documentId })).versions).toHaveLength(1);
    // Gardés : recopiés à l'octet dans la version 2, le reste se complète.
    const edits = keepAll(doc.blocks);
    edits[3] = { kind: 'text', text: 'Suite à donner : relancer le fournisseur', from: 3 };
    const saved = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: edits });
    const v2 = readPart(saved.versions[1]!.absolutePath);
    expect(v2).toContain(comment);
    expect(v2).toContain(revision);
    expect(v2).toContain('relancer le fournisseur');
  });

  it('formats:docx:edit — document Word de plus de 16 Mio : refus expliqué (« Ouvrir pour modifier »), aucune version écrite', async () => {
    // Document Word reçu, grossi par une partie binaire incompressible (non référencée) au-delà de 16 Mio.
    const big = writeZip(join(env.root, 'gros.docx'), [
      ...zipEntries(join(CORPUS_DIR, 'texte', 'note.docx')).map(({ name, data }) => ({ name, data })),
      { name: 'word/media/annexe.bin', data: randomBytes(16 * 1024 * 1024 + 4096) },
    ]);
    const { documentId, version } = await importDoc('Rapport volumineux', big);
    expect(version.size).toBeGreaterThan(16 * 1024 * 1024);
    const doc = await app.call('documents.readNative', { documentId });
    expect(doc).toMatchObject({ editable: false, blocks: [] });
    expect(doc.refusal).toBe('Ce document dépasse 16 Mio : il se modifie dans l’éditeur du poste (« Ouvrir pour modifier »).');
    await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: [] })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('16 Mio') });
    expect((await app.call('documents.get', { documentId })).versions.map((v) => v.version)).toEqual([1]);
    expect(sha(version.absolutePath)).toBe(version.sha256);
  });
});

describe('Diffuser : copie à l’identique pour un destinataire', () => {
  for (const format of ['docx', 'xlsx', 'pptx', 'pdf', 'odt']) {
    it(`formats:${format}:distribute — version copiée à l’identique à l’emplacement choisi, sans programme tiers`, async () => {
      const source = received()[format]!;
      const { documentId, version } = await importDoc(`Pièce ${format}`, source);
      const ext = extname(version.fileName).toLowerCase();
      expect(ext).toBe(`.${format}`);
      const target = join(out, `Pièce ${format} v1${ext}`);
      const r = await app.call('documents.exportNative', { documentId, versionId: version.id, format: 'original', targetPath: target });
      expect(r).toMatchObject({ path: target, version: 1, sha256: version.sha256, identical: true, engine: 'Project OS', replaced: false });
      expect(readFileSync(target).equals(readFileSync(source))).toBe(true);
      expect(sha(version.absolutePath)).toBe(version.sha256);
    });
  }

  it('formats:xlsx:distribute — destination : jamais dans le dossier de l’espace, remplacement seulement confirmé', async () => {
    const { documentId, version } = await importDoc('Budget', received().xlsx!);
    const inside = join(env.workspacesDir, 'ws', 'budget.xlsx');
    await expect(app.call('documents.exportNative', { documentId, format: 'original', targetPath: inside })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('en dehors du dossier de l’Espace de travail ouvert') });
    expect(existsSync(inside)).toBe(false);
    const target = join(out, 'budget.xlsx');
    writeFileSync(target, 'ancien');
    await expect(app.call('documents.exportNative', { documentId, format: 'original', targetPath: target })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('Confirmez le remplacement') });
    expect(readFileSync(target, 'utf8')).toBe('ancien');
    const r = await app.call('documents.exportNative', { documentId, format: 'original', targetPath: target, overwrite: true });
    expect(r).toMatchObject({ replaced: true, identical: true, sha256: version.sha256 });
    expect(sha(target)).toBe(version.sha256);
  });

  it('formats:pptx:distribute — présentation générée : copie sans ses repères invisibles, version de l’espace à l’octet', async () => {
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const noteProject = (await app.call('projects.create', { name: 'Refonte intranet', code: 'INT', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
    const t = await app.call('documents.importTemplate', { sourcePath: received().pptx!, name: 'note.pptx', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const g = await app.call('documents.generate', { projectId: noteProject, templateId: t.id, title: 'Présentation de lancement' });
    const v = g.document.versions[0]!;
    expect(readZipPart(v.absolutePath, 'ppt/slides/slide1.xml')).toMatch(MARK);
    const target = join(out, 'lancement.pptx');
    const r = await app.call('documents.exportNative', { documentId: g.document.item.id, versionId: v.id, format: 'original', targetPath: target });
    expect(r).toMatchObject({ version: 1, identical: false, markersRemoved: true, engine: 'Project OS' });
    expect(readZipPart(target, 'ppt/slides/slide1.xml')).not.toMatch(MARK);
    expect(readZipPart(target, 'ppt/slides/slide1.xml')).toContain('Refonte intranet');
    expect(sha(v.absolutePath)).toBe(v.sha256);
  });
});

describe('pannes', () => {
  // D-288, tranche Doc-G : un .xlsx ou un .pptx reçu se modifie désormais ; le refus ne vaut plus que pour .pptm, .xlsm et .odt.
  it('présentation .pptm, classeur .xlsm et document .odt reçus : modification refusée avec renvoi à « Ouvrir pour modifier », aucune version écrite', async () => {
    const files: Record<string, string> = { pptm: join(CORPUS_DIR, 'presentation', 'note.pptm'), xlsm: join(CORPUS_DIR, 'tableur', 'note.xlsm'), odt: received().odt! };
    for (const format of ['pptm', 'xlsm', 'odt']) {
      const { documentId, version } = await importDoc(`Reçu ${format}`, files[format]!);
      const doc = await app.call('documents.readNative', { documentId });
      expect(doc.editable, format).toBe(false);
      expect(doc.refusal, format).toContain('« Ouvrir pour modifier »');
      expect(doc.blocks).toEqual([]);
      await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: [] })).rejects.toMatchObject({ code: 'VALIDATION' });
      const detail = await app.call('documents.get', { documentId });
      expect(detail.versions.map((v) => v.version), format).toEqual([1]);
      expect(sha(version.absolutePath)).toBe(version.sha256);
    }
  });

  it('version altérée, puis absente, sur le disque : diffusion refusée, rien n’est écrit', async () => {
    const { documentId, version } = await importDoc('Rapport', received().pdf!);
    const kept = surDisque(app, version.absolutePath);
    const original = readFileSync(kept);
    rmSync(kept, { force: true });
    writeFileSync(kept, Buffer.concat([original, Buffer.from('altération')]));
    const target = join(out, 'rapport.pdf');
    await expect(app.call('documents.exportNative', { documentId, versionId: version.id, format: 'original', targetPath: target })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    expect(existsSync(target)).toBe(false);
    // Fichier de version absent : refus, rien d'écrit.
    rmSync(kept, { force: true });
    await expect(app.call('documents.exportNative', { documentId, versionId: version.id, format: 'original', targetPath: target })).rejects.toThrow();
    expect(existsSync(target)).toBe(false);
  });
});

describe('concordance entre la matrice et le produit', () => {
  it('écart bloquant = refus du produit ; partiel = geste réussi ; ODT « Modifier » à faire = refus', async () => {
    const files = received();
    const cells = essentialCells(buildMatrix());
    expect(cells.length).toBe(7);
    for (const { row, operation, cell } of cells) {
      const format = row.format.key;
      const { documentId, version } = await importDoc(`${format} ${operation}`, files[format]!);
      if (operation === 'edit') {
        const doc = await app.call('documents.readNative', { documentId });
        expect(doc.editable, `${format} ${cell.state}`).toBe(cell.state !== 'blocking');
      } else {
        expect(cell.state, format).toBe('partial');
        const r = await app.call('documents.exportNative', { documentId, versionId: version.id, format: 'original', targetPath: join(out, `${format}-${operation}${extname(version.fileName)}`) });
        expect(r.identical, format).toBe(true);
      }
    }
    const odt = buildMatrix().find((r) => r.format.key === 'odt' && r.module === 'documents')!;
    expect(odt.cells.edit.state).toBe('todo');
    const { documentId } = await importDoc('Note ODF', files.odt!);
    expect((await app.call('documents.readNative', { documentId })).editable).toBe(false);
  });
});
