/**
 * D-288, tranche Doc-E (L2.3-o) — preuves des opérations « Modifier dans Project OS » et « Diffuser » de la matrice des formats,
 * par l'API réelle (base temporaire), en réutilisant les voies livrées (Doc-A : éditeur par blocs ; Doc-C : copie à
 * l'identique, format `original`) :
 * - `formats:docx:edit` : le procès-verbal de recette généré est lu en blocs, complété, enregistré en version 2 ; la version 1
 *   reste à l'octet et se relit à l'identique ;
 * - `formats:<docx|xlsx|pptx|pdf|odt>:distribute` : copie à l'identique d'une version pour un destinataire, sans programme
 *   tiers (mêmes octets que le fichier reçu, empreinte de la version) ;
 * - pannes : un classeur XLSX ou une présentation PPTX reçus ne se modifient pas dans Project OS (refus qui renvoie à
 *   « Ouvrir pour modifier », aucune version écrite) ; version altérée : copie refusée, rien d'écrit ;
 * - concordance : chaque opération indispensable de la matrice dit ce que fait réellement le produit (écart bloquant = refus,
 *   partiel = geste réussi).
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding, NativeBlock, NativeEditBlock } from '../../src/core/contracts/api/documents';
import { buildMatrix, essentialCells } from '../../src/core/formats/matrix';
import { methodePV, PV_BINDINGS } from '../fixtures/bao14/methode';
import { readPart } from '../fixtures/documents/docx-builder';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let templateId: string;
let out: string;
const KEY = 'test.recette';

const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');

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

describe('Modifier dans Project OS : document Word', () => {
  it('formats:docx:edit — PV de recette lu en blocs, complété, enregistré en version 2 ; version 1 intacte', async () => {
    const g = await app.call('documents.generate', { projectId, templateId, title: 'PV recette paie' });
    const documentId = g.document.item.id;
    const v1Path = g.document.versions[0]!.absolutePath;
    const v1Sha = sha(v1Path);
    const v1 = await app.call('documents.readNative', { documentId });
    expect(v1).toMatchObject({ editable: true, refusal: null, version: 1 });
    expect(v1.blocks[0]!.kind).toBe('title');
    const edits: NativeEditBlock[] = v1.blocks.map((_, i) => ({ kind: 'keep', from: i }));
    const i = fieldIndex(v1.blocks, 'Décision');
    expect(i).toBeGreaterThanOrEqual(0);
    edits[i] = { kind: 'field', label: 'Décision', text: 'prononcée sans réserve', from: i };
    const after = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: edits });
    expect(after.currentVersion).toBe(2);
    expect(after.versions[1]!.fileName).toMatch(/\.docx$/);
    expect(readPart(after.versions[1]!.absolutePath)).toContain('prononcée sans réserve');
    // Version 1 à l'octet, relue à l'identique.
    expect(sha(v1Path)).toBe(v1Sha);
    const again = await app.call('documents.readNative', { documentId, versionId: g.document.versions[0]!.id });
    expect(again.blocks).toEqual(v1.blocks);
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
});

describe('pannes', () => {
  it('classeur XLSX et présentation PPTX reçus : modification refusée avec renvoi à « Ouvrir pour modifier », aucune version écrite', async () => {
    const files = received();
    for (const format of ['xlsx', 'pptx']) {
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

  it('version altérée sur le disque : diffusion refusée, rien n’est écrit', async () => {
    const { documentId, version } = await importDoc('Rapport', received().pdf!);
    const original = readFileSync(version.absolutePath);
    rmSync(version.absolutePath, { force: true });
    writeFileSync(version.absolutePath, Buffer.concat([original, Buffer.from('altération')]));
    const target = join(out, 'rapport.pdf');
    await expect(app.call('documents.exportNative', { documentId, versionId: version.id, format: 'original', targetPath: target })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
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
