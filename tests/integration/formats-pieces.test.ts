/**
 * Mission 4 de L, part de L dans FMT-6, par l'API réelle : formats importés comme pièce d'un projet (document géré,
 * fichier conservé à l'identique), texte cherchable et aperçu (`documents.previewFile`) ; format non lu : aperçu refusé
 * avec une explication ; aucun modèle possible pour ces formats.
 */
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CONVERTER_ENV, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { DocumentService } from '../../src/backend/modules/documents/service';
import { PLANNING_TEXT_LIMITS } from '../../src/backend/modules/documents/readers';
import { sha256 } from '../../src/backend/util/hash';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { writeFakeConverter } from '../fixtures/formats/fake-converter';
import { withPrivateTmp } from '../fixtures/formats/private-tmp';
import { TIERS_DIR } from '../fixtures/formats/tiers';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lecteurOnePret } from '../helpers/exigence-composants.mjs';
import { copyFileSync, readFileSync } from '../../src/backend/util/fs';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY })).id;
});
afterEach(() => env.cleanup());

const CASES = [
  { format: 'wordxml', file: 'compte-rendu.xml', query: 'valider la phase', first: 'Compte rendu — comité' },
  { format: 'msg', file: 'message.eml', query: 'validé la phase', first: 'De : Camille Martin <camille@exemple.invalid>' },
  { format: 'msg', file: 'message.msg', query: 'Équipe projet', first: 'De : Camille Martin <camille@exemple.invalid>' },
  { format: 'odg', file: 'organisation.odg', query: 'Service projet', first: 'Page « Organisation »' },
  { format: 'odg', file: 'plan.fodg', query: 'Salle A', first: 'Page « Plan »' },
  { format: 'odf', file: 'formule.odf', query: 'm c^2', first: 'E = m c^2' },
  { format: 'vsdx', file: 'processus.vsdx', query: 'Mise en service', first: 'Page 1' },
  { format: 'mpp', file: 'planning.mpx', query: 'Étude préalable', first: 'Projet : Refonte intranet' },
  { format: 'mpp', file: 'planning-projet.xml', query: 'Étude préalable', first: 'Projet : Refonte intranet' },
] as const;

describe.each(CASES)('$file importé comme pièce', (k) => {
  it(`document géré, fichier identique, texte cherchable, aperçu (formats:${k.format}:import, formats:${k.format}:preview)`, async () => {
    const source = join(CORPUS_DIR, 'pieces', k.file);
    const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: source, title: 'Pièce' });
    expect(d.versions).toHaveLength(1);
    expect(sha256(readFileSync(d.versions[0]!.absolutePath))).toBe(sha256(readFileSync(source)));
    expect((await app.call('documents.search', { projectId, query: k.query }))[0]?.matchedIn).toEqual(['text']);
    const preview = await app.call('documents.previewFile', { documentId: d.item.id });
    expect(preview).toMatchObject({ version: 1 });
    expect(preview.paragraphs[0]).toBe(k.first);
    // Ni modèle ni génération pour ces formats.
    await expect(app.call('documents.importTemplate', { sourcePath: source, name: 'X' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('Types de fichiers lus') });
  });
});

describe('aperçu d’un fichier de document', () => {
  it('faux ONE : import refusé sans objet, version, index ni écriture de pièce', async () => {
    const existing = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'texte/note.docx'), title: 'Note existante' });
    const versionsBefore = app.requireSession().db.all('SELECT * FROM document_versions ORDER BY id');
    const documentsBefore = await app.call('documents.list', { projectId });
    const indexBefore = await app.call('documents.search', { projectId, query: 'Objectif' });
    expect(indexBefore.map((hit) => hit.document.item.id)).toEqual([existing.item.id]);
    const files = join(app.requireSession().info.directory, 'files', 'documents');
    const treeBefore = readdirSync(files, { recursive: true }).sort();
    const versionBytes = readFileSync(existing.versions[0]!.absolutePath);
    const workingBytes = readFileSync(existing.workingPath!);
    const one = join(env.root, 'notes.one');
    const fake = Buffer.concat([Buffer.from([0xe4, 0x52, 0x5c, 0x7b, 0x8c, 0xd8, 0xa7, 0x4d]), Buffer.from('marqueur-ONE-refuse')]);
    writeFileSync(one, fake);
    const status = await app.call('documents.oneStatus', { refresh: true });
    // Lecteur préparé (ou exigé, US-025) sur Linux x64 : il doit être disponible ; sinon le refus atomique est vérifié avec la cause rendue.
    if (process.platform === 'linux' && process.arch === 'x64' && lecteurOnePret()) expect(status.available, status.message).toBe(true);
    await expect(app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: one, title: 'Bloc-notes refusé' })).rejects.toMatchObject({
      code: 'UNSUPPORTED',
      details: { one: { reason: status.available ? 'UNREADABLE_OR_UNSUPPORTED_SECTION' : status.reason } },
    });
    expect(await app.call('documents.list', { projectId })).toEqual(documentsBefore);
    expect(app.requireSession().db.all('SELECT * FROM document_versions ORDER BY id')).toEqual(versionsBefore);
    expect(await app.call('documents.search', { projectId, query: 'Objectif' })).toEqual(indexBefore);
    expect(await app.call('documents.search', { projectId, query: 'marqueur-ONE-refuse' })).toEqual([]);
    expect(readdirSync(files, { recursive: true }).sort()).toEqual(treeBefore);
    expect(readFileSync(existing.versions[0]!.absolutePath)).toEqual(versionBytes);
    expect(readFileSync(existing.workingPath!)).toEqual(workingBytes);
    expect(readFileSync(one)).toEqual(fake);
  });

  it('format d’un adaptateur (texte relu) ; .vsd sans convertisseur : refus « à faire sur ce poste » (R-44)', async () => {
    const docx = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'texte/note.docx'), title: 'Note' });
    expect((await app.call('documents.previewFile', { documentId: docx.item.id })).paragraphs.join('\n')).toContain('Objectif : {{objectif}}');
    // `.vsd` : texte lu par conversion seulement (LibreOffice Draw) ; sans convertisseur sur le poste : refus expliqué.
    const vsd = join(env.root, 'schema.vsd');
    writeFileSync(vsd, readFileSync(join(TIERS_DIR, 'Visio11TextFieldsWithUnits.vsd')));
    const binary = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: vsd, title: 'Schéma' });
    const saved = process.env[CONVERTER_ENV];
    process.env[CONVERTER_ENV] = 'none';
    resetConverterCache();
    try {
      await expect(app.call('documents.previewFile', { documentId: binary.item.id })).rejects.toMatchObject({
        code: 'UNSUPPORTED',
        message: expect.stringMatching(/^Aperçu du texte de « .*\.vsd » \(par conversion\) : à faire sur ce poste, faute de convertisseur pour les dessins/u),
      });
    } finally {
      if (saved === undefined) delete process.env[CONVERTER_ENV];
      else process.env[CONVERTER_ENV] = saved;
      resetConverterCache();
    }
  });
});

describe('aperçu du texte : version résolue une seule fois (MC20-L-9, MC21-L-5)', () => {
  it('une seule résolution de la version (empreinte calculée une fois) par aperçu', async () => {
    const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'texte/note.docx'), title: 'Note' });
    const spy = vi.spyOn(DocumentService.prototype, 'versionFile');
    try {
      await app.call('documents.previewFile', { documentId: d.item.id });
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('aperçu par conversion d’un .vsd avec le convertisseur simulé (tout poste, MC21-L-4)', () => {
  it('texte lu par le lecteur du format produit ; dossiers temporaires créés dans le TMPDIR de l’essai, tous supprimés (MC23-L-4)', async () => {
    const saved = { converter: process.env[CONVERTER_ENV], mode: process.env['FAKE_CONVERTER_MODE'] };
    process.env[CONVERTER_ENV] = writeFakeConverter(mkdtempSync(join(env.root, 'conv-')));
    delete process.env['FAKE_CONVERTER_MODE'];
    resetConverterCache();
    try {
      // Le convertisseur simulé recopie l'entrée sous l'extension demandée : un dessin ODF nommé `.vsd` devient un `.odg`.
      const vsd = join(env.root, 'organisation.vsd');
      copyFileSync(join(CORPUS_DIR, 'pieces', 'organisation.odg'), vsd);
      const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: vsd, title: 'Organisation' });
      const { result, tmp, created } = await withPrivateTmp(env.root, () => app.call('documents.previewFile', { documentId: d.item.id }));
      expect(result.paragraphs).toEqual(['Page « Organisation »', 'Direction', 'Service projet']);
      // Création observée (non-vacuité), puis TMPDIR de l'essai entièrement vide : aucun dossier laissé, quel que soit son nom.
      expect(created.some((n) => n.startsWith('project-os-piece-'))).toBe(true);
      expect(created.some((n) => n.startsWith('project-os-conversion-'))).toBe(true);
      expect(readdirSync(tmp)).toEqual([]);
    } finally {
      for (const [k, v] of [[CONVERTER_ENV, saved.converter], ['FAKE_CONVERTER_MODE', saved.mode]] as const) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      resetConverterCache();
    }
  });
});

describe('planning MPX piégé importé comme pièce (MC13-L-1)', () => {
  it('libellés de colonne longs : texte rangé et aperçu bornés, coupure signalée en tête et en dernier paragraphe', async () => {
    // 4 libellés de 2 000 caractères répétés sur 30 000 tâches (≈ 0,6 Mo) : sans borne, environ 240 millions de caractères.
    const lines = ['MPX,Microsoft Project for Windows,4.0,ANSI', '30,Piège', `60,${[1, 2, 3, 4].map((k) => `${'L'.repeat(1999)}${k}`).join(',')}`, '61,1,2,3,4'];
    for (let i = 0; i < 30_000; i++) lines.push(`70,tache${i},a,a,a`);
    const trap = join(env.root, 'piege.mpx');
    writeFileSync(trap, lines.join('\r\n'), 'latin1');
    const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: trap, title: 'Planning piégé' });
    const preview = await app.call('documents.previewFile', { documentId: d.item.id });
    // Longueur totale bornée (plus le « … » d'une ligne coupée), hors les lignes de coupure en tête et en fin.
    expect(preview.paragraphs.slice(1, -1).reduce((n, p) => n + p.length, 0)).toBeLessThanOrEqual(PLANNING_TEXT_LIMITS.totalChars + 1);
    expect(preview.paragraphs[3]).toMatch(/^L{200}… : tache0 ; /);
    expect(preview.paragraphs.at(-1)).toBe(preview.paragraphs[0]);
    expect(preview.paragraphs[0]).toMatch(/^Aperçu tronqué \(Tâches : texte arrêté à 5\s000\s000 caractères\)\.$/);
    // Le texte rangé à l'import est le même texte borné : le début est cherchable, la fin coupée ne l'est pas.
    expect((await app.call('documents.search', { projectId, query: 'tache0' }))[0]?.matchedIn).toEqual(['text']);
    expect(await app.call('documents.search', { projectId, query: 'tache29999' })).toEqual([]);
  });
});

describe('planning coupé par la lecture partagée de R importé comme pièce (MC15-L-1, MC16-R-1)', () => {
  it('coupure de R annoncée en tête de l’aperçu et rangée avec le texte de recherche', async () => {
    const file = join(env.root, 'nom-long.mpx');
    writeFileSync(file, ['MPX,Microsoft Project for Windows,4.0,ANSI', '30,Planning', '60,Nom', '61,1', `70,${'n'.repeat(100_001)}`, '70,Recette'].join('\r\n'), 'latin1');
    const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: file, title: 'Planning coupé' });
    const preview = await app.call('documents.previewFile', { documentId: d.item.id });
    expect(preview.paragraphs[0]).toMatch(/^Aperçu tronqué \(lecture : Ligne 5 : valeur de 100\D?001 caractères.*coupée à la lecture\)\.$/u);
    expect(preview.paragraphs.slice(1, 3)).toEqual(['Projet : Planning', 'Tâches (2 lues)']);
    expect(preview.paragraphs.at(-1)).toBe(preview.paragraphs[0]);
    expect((await app.call('documents.search', { projectId, query: 'coupée à la lecture' }))[0]?.matchedIn).toEqual(['text']);
  });
});
