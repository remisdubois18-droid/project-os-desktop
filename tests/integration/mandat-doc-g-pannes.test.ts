/**
 * D-288, tranche Doc-G — pannes et accès limité de la modification ciblée d'une présentation (`.pptx`) et d'un classeur
 * (`.xlsx`) reçus, par l'API réelle :
 * - version concurrente pendant la saisie : refus `CONFLICT`, rien d'écrit ; reprise du brouillon en version 3, la
 *   version 2 intacte ;
 * - copie de travail modifiée hors de Project OS : relevée comme version, puis la sauvegarde est refusée ;
 * - écriture du fichier de version empêchée : rien n'est écrit, copie de travail inchangée ;
 * - version altérée sur le disque : refus, rien d'écrit ;
 * - `.pptm`, `.xlsm` et fichier de plus de 16 Mio : non modifiables, avec le motif ; tout enregistrement refusé ;
 * - appel direct qui vise une cellule calculée, un paragraphe verrouillé, ou mélange les formes : refus `VALIDATION`, rien
 *   d'écrit ;
 * - accès limité (espace d'équipe simulé, D-291 Q25) : un lecteur des documents lit mais n'enregistre pas (`FORBIDDEN`) ; un
 *   compte sans le projet n'obtient rien.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { NativeDocument } from '../../src/core/contracts/api/documents';
import { methodePV } from '../fixtures/bao14/methode';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { editZip, readZipPart } from '../fixtures/formats/odf-builder';
import { PPTM_MAIN_TYPE, writeRecuPptx, writeRecuXlsx, XLSM_MAIN_TYPE } from '../fixtures/formats/recus-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
const KEY = 'test.recette';
const WS = { kind: 'workspace' } as const;

const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: methodePV(KEY) });
  projectId = (await app.call('projects.create', { name: 'Portail agents', code: 'POR', methodKey: KEY })).id;
});
afterEach(() => env.cleanup());

async function importRecu(title: string, path: string) {
  const d = await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: path, title });
  return { documentId: d.item.id, v1: d.versions[0]! };
}
const pptx = (name = 'support.pptx') => importRecu('Support', writeRecuPptx(join(env.root, name)));
const xlsx = () => importRecu('Suivi', writeRecuXlsx(join(env.root, 'suivi.xlsx')));
const versions = async (documentId: string) => (await app.call('documents.get', { documentId })).versions.map((v) => v.version);
const failure = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e as { code: string; message: string; details?: Record<string, unknown> });
/** Titre de la diapositive 1 corrigé. */
const titleEdit = (doc: NativeDocument, text: string) => {
  const t = doc.slides![0]!.paragraphs[0]!;
  return [{ part: t.part, paragraph: t.paragraph, text }];
};

describe('version concurrente, copie de travail modifiée, écriture empêchée, version altérée', () => {
  it('version concurrente pendant la saisie : CONFLICT, rien d’écrit ; brouillon repris en version 3, version 2 intacte', async () => {
    const { documentId } = await pptx();
    const v1 = await app.call('documents.readNative', { documentId });
    const d2 = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: [], slides: titleEdit(v1, 'Titre de Marie') });
    const v2Sha = sha(d2.versions[1]!.absolutePath);
    const refused = await failure(app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: [], slides: titleEdit(v1, 'Titre de Claire') }));
    expect(refused).toMatchObject({ code: 'CONFLICT', details: { baseVersion: 1, latestVersion: 2 } });
    expect(refused!.message).toMatch(/est plus récente que la version 1 que vous modifiez : rien n’a été enregistré\. Votre brouillon est gardé/);
    expect(await versions(documentId)).toEqual([1, 2]);
    const d3 = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 2, sourceVersion: 1, blocks: [], slides: titleEdit(v1, 'Titre de Claire') });
    expect(d3.versions[2]).toMatchObject({ version: 3, note: 'Modifiée dans Project OS à partir de la version 1' });
    expect(sha(d3.versions[1]!.absolutePath)).toBe(v2Sha);
    expect(readZipPart(d3.versions[2]!.absolutePath, 'ppt/slides/slide1.xml')).toContain('Titre de Claire');
  });

  it('copie de travail modifiée hors de Project OS pendant la saisie : relevée comme version 2, sauvegarde refusée (CONFLICT)', async () => {
    const { documentId } = await xlsx();
    const v1 = await app.call('documents.readNative', { documentId });
    const working = (await app.call('documents.get', { documentId })).workingPath!;
    editZip(working, (xml, name) => (name === 'xl/worksheets/sheet2.xml' ? xml.replace('<v>1200</v>', '<v>999</v>') : xml));
    const refused = await failure(app.call('documents.saveNativeVersion', { documentId, baseVersion: v1.latestVersion, blocks: [], cells: [{ sheet: 'Suivi', ref: 'B2', value: '1' }] }));
    expect(refused).toMatchObject({ code: 'CONFLICT', details: { baseVersion: 1, latestVersion: 2, external: true } });
    const detail = await app.call('documents.get', { documentId });
    expect(detail.versions.map((v) => [v.version, v.source])).toEqual([[1, 'imported'], [2, 'external']]);
  });

  it('écriture du fichier de version empêchée : aucune version, copie de travail inchangée ; réessai réussi', async () => {
    const { documentId, v1 } = await pptx();
    const doc = await app.call('documents.readNative', { documentId });
    const working = (await app.call('documents.get', { documentId })).workingPath!;
    const workingSha = sha(working);
    const blocker = join(v1.absolutePath, '..', v1.fileName.replace(/^v1-/, 'v2-'));
    mkdirSync(blocker);
    await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: [], slides: titleEdit(doc, 'Nouveau titre') })).rejects.toThrow();
    expect(await versions(documentId)).toEqual([1]);
    expect(sha(working)).toBe(workingSha);
    rmSync(blocker, { recursive: true });
    const ok = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: [], slides: titleEdit(doc, 'Nouveau titre') });
    expect(ok.currentVersion).toBe(2);
    expect(readZipPart(working, 'ppt/slides/slide1.xml')).toContain('Nouveau titre');
  });

  it('version altérée sur le disque : lecture et enregistrement refusés, rien d’écrit', async () => {
    const { documentId, v1 } = await xlsx();
    const doc = await app.call('documents.readNative', { documentId });
    const original = readFileSync(v1.absolutePath);
    rmSync(v1.absolutePath, { force: true });
    writeFileSync(v1.absolutePath, Buffer.concat([original, Buffer.from('altération')]));
    await expect(app.call('documents.readNative', { documentId })).rejects.toThrow();
    await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: doc.latestVersion, blocks: [], cells: [{ sheet: 'Suivi', ref: 'B2', value: '1' }] })).rejects.toThrow();
    expect(await versions(documentId)).toEqual([1]);
  });
});

describe('fichiers non modifiables ici', () => {
  it('.pptm, .xlsm, fichier de plus de 16 Mio : non modifiables, motif dit ; enregistrement refusé, rien d’écrit', async () => {
    const cases = [
      { path: writeRecuPptx(join(env.root, 'macros.pptm'), { main: PPTM_MAIN_TYPE }), why: /avec macros \(\.pptm\)/, edit: { slides: [{ part: 'ppt/slides/slide1.xml', paragraph: 0, text: 'x' }] } },
      { path: writeRecuXlsx(join(env.root, 'macros.xlsm'), { main: XLSM_MAIN_TYPE }), why: /avec macros \(\.xlsm\)/, edit: { cells: [{ sheet: 'Suivi', ref: 'B2', value: '1' }] } },
      { path: writeRecuPptx(join(env.root, 'gros.pptx'), { bigMedia: 17 * 1024 * 1024 }), why: /dépasse 16 Mio/, edit: { slides: [{ part: 'ppt/slides/slide1.xml', paragraph: 0, text: 'x' }] } },
    ];
    for (const c of cases) {
      const { documentId, v1 } = await importRecu(`Reçu ${c.path}`, c.path);
      const doc = await app.call('documents.readNative', { documentId });
      expect(doc.editable, c.path).toBe(false);
      expect(doc.refusal, c.path).toMatch(c.why);
      expect(doc.refusal, c.path).toContain('« Ouvrir pour modifier »');
      expect(doc.slides).toBeUndefined();
      expect(doc.sheets).toBeUndefined();
      await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: [], ...c.edit })).rejects.toMatchObject({ code: 'VALIDATION' });
      expect(await versions(documentId)).toEqual([1]);
      expect(sha(v1.absolutePath)).toBe(v1.sha256);
    }
  });

  it('modèle .potx, modèle .xltx, diaporama .ppsx : non modifiables, motif propre ; enregistrement refusé (relance 1, matrice R1)', async () => {
    const cases: [string, RegExp][] = [
      [join(CORPUS_DIR, 'presentation', 'note.potx'), /Un modèle de présentation \(\.potx\) ne se modifie pas dans Project OS/],
      [join(CORPUS_DIR, 'tableur', 'note.xltx'), /Un modèle de classeur \(\.xltx\) ne se modifie pas dans Project OS/],
      [join(CORPUS_DIR, 'presentation', 'note.ppsx'), /Un diaporama \(\.ppsx\) ne se modifie pas dans Project OS/],
    ];
    for (const [path, why] of cases) {
      const { documentId, v1 } = await importRecu(`Reçu ${path}`, path);
      const doc = await app.call('documents.readNative', { documentId });
      expect(doc.editable, path).toBe(false);
      expect(doc.refusal, path).toMatch(why);
      expect(doc.refusal, path).toContain('« Ouvrir pour modifier »');
      await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: [], slides: [{ part: 'ppt/slides/slide1.xml', paragraph: 0, text: 'x' }] })).rejects.toMatchObject({ code: 'VALIDATION' });
      expect(await versions(documentId)).toEqual([1]);
      expect(sha(v1.absolutePath)).toBe(v1.sha256);
    }
  });

  it('présentation envoyée à l’export PDF sans convertisseur (réservé au DOCX) : motif juste, sans renvoi à « Ouvrir pour modifier »', async () => {
    const { documentId } = await pptx();
    const e = await failure(app.call('documents.exportNative', { documentId, format: 'pdf', targetPath: join(env.root, 'support.pdf') }));
    expect(e).toMatchObject({ code: 'UNSUPPORTED' });
    expect(e!.message).toContain('ne vaut que pour un document Word (.docx)');
    expect(e!.message).not.toContain('Ouvrir pour modifier');
  });

  it('un .pptx dont la partie principale est « avec macros » : non modifiable, motif dit', async () => {
    const { documentId } = await importRecu('Déguisé', writeRecuPptx(join(env.root, 'deguise.pptx'), { main: PPTM_MAIN_TYPE }));
    const doc = await app.call('documents.readNative', { documentId });
    expect(doc.editable).toBe(false);
    expect(doc.refusal).toMatch(/sans macros/);
  });
});

describe('appels directs refusés, rien d’écrit', () => {
  it('cellule calculée, cellule fusionnée masquée, paragraphe verrouillé, formes mêlées : VALIDATION', async () => {
    const x = await xlsx();
    for (const cells of [[{ sheet: 'Suivi', ref: 'D2', value: '0' }], [{ sheet: 'Suivi', ref: 'F3', value: '0' }], [{ sheet: 'Suivi', ref: 'B6', value: 'x' }], [{ sheet: 'Paramètres', ref: 'A1', value: 'x' }]]) {
      const e = await failure(app.call('documents.saveNativeVersion', { documentId: x.documentId, baseVersion: 1, blocks: [], cells }));
      expect(e, cells[0]!.ref).toMatchObject({ code: 'VALIDATION' });
      expect(e!.message).toContain('rien n’a été enregistré');
    }
    await expect(app.call('documents.saveNativeVersion', { documentId: x.documentId, baseVersion: 1, blocks: [{ kind: 'keep', from: 0 }], cells: [{ sheet: 'Suivi', ref: 'B2', value: '1' }] })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('documents.saveNativeVersion', { documentId: x.documentId, baseVersion: 1, blocks: [], slides: [{ part: 'ppt/slides/slide1.xml', paragraph: 0, text: 'x' }] })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await versions(x.documentId)).toEqual([1]);

    const p = await pptx();
    const doc = await app.call('documents.readNative', { documentId: p.documentId });
    const mixed = doc.slides![0]!.paragraphs.find((q) => q.locked !== null)!;
    for (const slides of [[{ part: mixed.part, paragraph: mixed.paragraph, text: 'x' }], [{ part: 'ppt/slideMasters/slideMaster1.xml', paragraph: 0, text: 'x' }], [{ part: 'ppt/slides/slide1.xml', paragraph: 500, text: 'x' }]]) {
      await expect(app.call('documents.saveNativeVersion', { documentId: p.documentId, baseVersion: 1, blocks: [], slides })).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    await expect(app.call('documents.saveNativeVersion', { documentId: p.documentId, baseVersion: 1, blocks: [] })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await versions(p.documentId)).toEqual([1]);

    // Document Word : `slides` et `cells` refusés.
    const w = await importRecu('Courrier', join(CORPUS_DIR, 'texte', 'note.docx'));
    const wd = await app.call('documents.readNative', { documentId: w.documentId });
    await expect(app.call('documents.saveNativeVersion', { documentId: w.documentId, baseVersion: 1, blocks: wd.blocks.map((_, i) => ({ kind: 'keep' as const, from: i })), cells: [{ sheet: 'A', ref: 'A1', value: 'x' }] })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await versions(w.documentId)).toEqual([1]);
  });
});

describe('accès limité (espace d’équipe simulé)', () => {
  it('un lecteur des documents lit la présentation mais n’enregistre rien (FORBIDDEN) ; un compte sans le projet n’obtient rien', async () => {
    const { documentId } = await pptx();
    const x = await xlsx();
    const doc = await app.call('documents.readNative', { documentId });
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
    expect((await app.call('documents.readNative', { documentId })).slides).toEqual(doc.slides);
    await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: [], slides: titleEdit(doc, 'Fuite') })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('documents.saveNativeVersion', { documentId: x.documentId, baseVersion: 1, blocks: [], cells: [{ sheet: 'Suivi', ref: 'B2', value: '1' }] })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    await app.call('access.selectAccount', { accountId: max.id });
    await expect(app.call('documents.readNative', { documentId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('documents.readNative', { documentId: x.documentId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: [], slides: titleEdit(doc, 'Fuite') })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    await app.call('access.selectAccount', { accountId: adminId });
    expect(await versions(documentId)).toEqual([1]);
    expect(await versions(x.documentId)).toEqual([1]);
  });
});
