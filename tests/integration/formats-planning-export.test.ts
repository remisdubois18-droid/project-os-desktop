/**
 * Mission 4 de L, réponse L-13 (3), par l'API réelle : export en XML de projet (`documents.exportProjectXml`) d'une
 * version de planning importée comme pièce ; fichier relu par la lecture unique de R ; refus expliqués (dans l'espace,
 * fichier existant, pas un planning, planning coupé à la lecture), rien d'écrit.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { sha256 } from '../../src/backend/util/hash';
import { parseMspdi } from '../../src/core/imports/mspdi';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';
import { existsSync, readFileSync } from '../../src/backend/util/fs';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let workspace: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  workspace = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: workspace, name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY })).id;
});
afterEach(() => env.cleanup());

const importPiece = async (sourcePath: string) => (await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath, title: 'Planning' })).item.id;

describe('export en XML de projet d’un planning importé comme pièce', () => {
  it.each(['planning.mpx', 'planning-projet.xml'])('%s : fichier écrit hors de l’espace, relu par la lecture de R ; aucune nouvelle version (formats:mpp:export)', async (name) => {
    const documentId = await importPiece(join(CORPUS_DIR, 'pieces', name));
    const target = join(env.root, `${name}.export.xml`);
    const r = await app.call('documents.exportProjectXml', { documentId, targetPath: target });
    const data = readFileSync(target);
    expect(r).toMatchObject({ path: target, version: 1, tasks: 2, resources: 1, size: data.length, sha256: sha256(data) });
    const p = parseMspdi(data.toString('utf8'));
    expect(p.issues).toEqual([]);
    expect(p.title).toBe('Refonte intranet');
    expect(p.tasks.map((t) => [t.name, t.start])).toEqual([
      ['Étude préalable', '2026-10-16'],
      ['Recette', '2026-11-02'],
    ]);
    expect(p.tasks[0]!.resourceNames).toEqual(['Camille Martin']);
    expect((await app.call('documents.get', { documentId })).versions).toHaveLength(1);
  });

  it('refus expliqués, rien d’écrit : dans l’espace, fichier existant, pas un planning, planning coupé à la lecture', async () => {
    const mpx = await importPiece(join(CORPUS_DIR, 'pieces', 'planning.mpx'));
    const inside = join(workspace, 'export.xml');
    await expect(app.call('documents.exportProjectXml', { documentId: mpx, targetPath: inside })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(inside)).toBe(false);
    const taken = join(env.root, 'pris.xml');
    writeFileSync(taken, 'à garder');
    await expect(app.call('documents.exportProjectXml', { documentId: mpx, targetPath: taken })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(taken, 'utf8')).toBe('à garder');

    const word = await importPiece(join(CORPUS_DIR, 'pieces', 'compte-rendu.xml'));
    const out = join(env.root, 'word.xml');
    await expect(app.call('documents.exportProjectXml', { documentId: word, targetPath: out })).rejects.toMatchObject({
      code: 'UNSUPPORTED',
      message: expect.stringMatching(/^Export en XML de projet : « .*\.xml » n’est pas un planning \(MPX ou XML de projet\)\.$/u),
    });
    const docx = await importPiece(join(CORPUS_DIR, 'texte', 'note.docx'));
    await expect(app.call('documents.exportProjectXml', { documentId: docx, targetPath: out })).rejects.toMatchObject({ code: 'UNSUPPORTED' });

    const long = join(env.root, 'nom-long.mpx');
    writeFileSync(long, ['MPX,Microsoft Project for Windows,4.0,ANSI', '30,P', '60,Nom', '61,1', `70,${'n'.repeat(100_001)}`].join('\r\n'), 'latin1');
    const cut = await importPiece(long);
    await expect(app.call('documents.exportProjectXml', { documentId: cut, targetPath: out })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/^Export en XML de projet : le planning n’a pas été lu en entier \(Ligne 5 : valeur de 100\D?001 caractères.*\) ; rien n’a été écrit\.$/u),
    });
    expect(existsSync(out)).toBe(false);
  });

  it('XML de projet coupé à la lecture (note de 100 001 caractères) : refus, rien d’écrit (MC17-L-3)', async () => {
    const xml = join(env.root, 'note-longue.xml');
    writeFileSync(
      xml,
      `<?xml version="1.0" encoding="UTF-8"?><Project xmlns="http://schemas.microsoft.com/project"><Title>P</Title><Tasks><Task><UID>1</UID><ID>1</ID><Name>A</Name><Notes>${'n'.repeat(100_001)}</Notes></Task></Tasks></Project>`,
    );
    const documentId = await importPiece(xml);
    const out = join(env.root, 'coupe.xml');
    await expect(app.call('documents.exportProjectXml', { documentId, targetPath: out })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/^Export en XML de projet : le planning n’a pas été lu en entier \(.*valeur de 100\D?001 caractères.*\) ; rien n’a été écrit\.$/u),
    });
    expect(existsSync(out)).toBe(false);
  });

  it('valeurs au-delà des champs déclarés : perte annoncée, export refusé sans écriture', async () => {
    const mpx = join(env.root, 'en-trop.mpx');
    writeFileSync(mpx, ['MPX,Microsoft Project for Windows,4.0,ANSI', '30,P', '60,Nom', '61,1', '70,a,en trop,encore', '70,b'].join('\r\n'), 'latin1');
    const documentId = await importPiece(mpx);
    expect((await app.call('documents.previewFile', { documentId })).paragraphs[0]).toMatch(/^Aperçu tronqué \(lecture : .*au-delà des champs déclarés/u);
    const out = join(env.root, 'en-trop.xml');
    await expect(app.call('documents.exportProjectXml', { documentId, targetPath: out })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(out)).toBe(false);
  });

  it('tâche avant la définition des champs : perte visible, exports XML et PDF refusés, source conservée', async () => {
    const mpx = join(env.root, 'avant-definition.mpx');
    const source = ['MPX,Microsoft Project for Windows,4.0,ANSI', '30,P', '70,perdue', '60,Nom', '61,1', '70,b'].join('\r\n');
    writeFileSync(mpx, source, 'latin1');
    const documentId = await importPiece(mpx);
    const preview = (await app.call('documents.previewFile', { documentId })).paragraphs;
    expect(preview[0]).toMatch(/^Aperçu tronqué.*avant la définition/);
    for (const op of ['documents.exportProjectXml', 'documents.exportPlanningPdf'] as const) {
      const out = join(env.root, op.endsWith('Pdf') ? 'avant-definition.pdf' : 'avant-definition.xml');
      await expect(app.call(op, { documentId, targetPath: out })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('avant la définition') });
      expect(existsSync(out)).toBe(false);
      writeFileSync(out, 'destination préexistante');
      await expect(app.call(op, { documentId, targetPath: out, overwrite: true })).rejects.toMatchObject({ code: 'VALIDATION' });
      expect(readFileSync(out, 'utf8')).toBe('destination préexistante');
    }
    expect(readFileSync(mpx, 'latin1')).toBe(source);
    const detail = await app.call('documents.get', { documentId });
    expect(detail.versions).toHaveLength(1);
    expect(readFileSync(detail.versions[0]!.absolutePath, 'latin1')).toBe(source);
  });

  it('tâche vide ignorée par la lecture (sans perte) : l’export n’est pas refusé (MC17-L-5)', async () => {
    const mpx = join(env.root, 'vide.mpx');
    writeFileSync(mpx, ['MPX,Microsoft Project for Windows,4.0,ANSI', '30,P', '60,Nom', '61,1', '70,', '70,Recette'].join('\r\n'), 'latin1');
    const documentId = await importPiece(mpx);
    const out = join(env.root, 'vide.xml');
    expect(await app.call('documents.exportProjectXml', { documentId, targetPath: out })).toMatchObject({ tasks: 1 });
    expect(parseMspdi(readFileSync(out, 'utf8')).tasks.map((t) => t.name)).toEqual(['Recette']);
  });
});
