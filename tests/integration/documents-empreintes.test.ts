/**
 * Empreintes des fichiers de documents (UC-25 à UC-27) : une modification sur place, de même taille, dont la date de
 * modification ne bouge pas, ne passe jamais pour un fichier inchangé.
 *
 * Défaut reproduit (même classe que le coffre, 919f0ac9) : le service mémorisait l'empreinte de chaque fichier par
 * chemin, taille et date de modification, et la resservait sans relire les octets tant que ces deux valeurs étaient
 * égales. Sous NTFS, une écriture dans le même pas d'horloge garde la date ; sous Linux, les dates sont figées ici par
 * `utimesSync` pour obtenir la même situation. Conséquences constatées avant correctif (six essais rouges ci-dessous) :
 * version altérée ouverte et prévisualisée, modèle altéré prévisualisé, modification de la copie de travail ni signalée
 * ni relevée, puis écrasée par une génération ou un import sans être conservée.
 *
 * Après correctif : tout usage relit les octets ; seule la mémoire d'affichage (fiche, liste, relevé au retour dans
 * l'application) ressert une empreinte, sous l'identité complète du fichier et jamais pour un fichier qui vient de
 * changer. Le pas d'horloge NTFS (identité inchangée malgré l'altération) est simulé en boîte blanche.
 */
import { chmodSync, closeSync, openSync, readFileSync, statSync, utimesSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding, DocumentDetail } from '../../src/core/contracts/api/documents';
import { DIGEST_REUSE, DocumentService, reusableStamp } from '../../src/backend/modules/documents/service';
import { sha256 } from '../../src/backend/util/hash';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import { ZipReader, ZipWriter } from '../../src/backend/util/zip';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

/** Date figée (milliseconde entière : reproduite à l'identique par `utimesSync` sous Linux comme sous NTFS). */
const FROZEN = new Date('2026-03-04T05:06:07.890Z');

let env: TestEnv;
let app: BackendApp;
let projectId: string;
/** DOCX stocké sans compression : un texte remplacé par un autre de même longueur garde la taille exacte du fichier. */
let source: string;

/** Réécrit les parties d'un DOCX sans compression, à date fixe ; `transform` agit sur `word/document.xml`. */
function storedDocx(from: string, target: string, transform: (xml: string) => string = (x) => x): Buffer {
  const z = ZipReader.open(from);
  const entries = z.entries.map((e) => ({ name: e.name, data: z.read(e) }));
  z.close();
  const w = new ZipWriter(target);
  for (const e of entries) w.add(e.name, e.name === 'word/document.xml' ? Buffer.from(transform(e.data.toString('utf8'))) : e.data, FROZEN, { store: true });
  w.finish();
  return readFileSync(target);
}

/** Même DOCX, un texte changé à longueur égale : autre contenu, même taille. */
function sameSizeVariant(from: string, search: string, replacement: string): Buffer {
  expect(Buffer.byteLength(replacement)).toBe(Buffer.byteLength(search));
  const bytes = storedDocx(from, join(env.root, `variante-${replacement.replace(/\W/g, '')}.docx`), (x) => {
    expect(x).toContain(search);
    return x.replace(search, replacement);
  });
  expect(bytes.length).toBe(statSync(from).size);
  return bytes;
}

function freeze(path: string): void {
  utimesSync(path, FROZEN, FROZEN);
}

/**
 * Laisse passer quelques pas d'horloge : avec `DIGEST_REUSE.recentChangeMs = 0`, un fichier changé dans la milliseconde
 * (ou le pas NTFS) où commence la lecture n'est toujours pas mémorisé.
 */
function settle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 40));
}

/**
 * Écrit `bytes` sur place (même nœud, même taille) puis remet la date figée : l'altération qu'un poste NTFS ne
 * distingue pas par les métadonnées quand elle tombe dans le même pas d'horloge. Le fichier garde son mode.
 */
function rewriteInPlace(path: string, bytes: Buffer): void {
  const before = statSync(path);
  expect(bytes.length).toBe(before.size);
  expect(sha256(readFileSync(path))).not.toBe(sha256(bytes));
  const readOnly = (before.mode & 0o222) === 0;
  if (readOnly) chmodSync(path, 0o644);
  const fd = openSync(path, 'r+');
  try {
    writeSync(fd, bytes, 0, bytes.length, 0);
  } finally {
    closeSync(fd);
  }
  if (readOnly) chmodSync(path, 0o444);
  freeze(path);
  const after = statSync(path);
  // Préalable de l'essai : seuls les octets ont changé — même nœud, même taille, même date de modification.
  expect([after.ino, after.size, after.mtimeMs, after.mode]).toEqual([before.ino, before.size, before.mtimeMs, before.mode]);
  expect(sha256(readFileSync(path))).toBe(sha256(bytes));
}

async function publishedTemplate(from = writeDocx(join(env.root, 'Note de lancement.docx'))) {
  const t = await app.call('documents.importTemplate', { sourcePath: from, name: 'Note de lancement', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  const v = t.versions[0]!;
  await app.call('documents.setBindings', { versionId: v.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  return app.call('documents.publishTemplateVersion', { versionId: v.id });
}

/** Document importé : version 1 et copie de travail portent les octets du DOCX stocké `source`. */
async function importedDocument(): Promise<DocumentDetail> {
  const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: source, title: 'Compte rendu' });
  expect(sha256(readFileSync(d.versions[0]!.absolutePath))).toBe(sha256(readFileSync(source)));
  expect(sha256(readFileSync(d.workingPath!))).toBe(sha256(readFileSync(source)));
  return d;
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
  source = join(env.root, 'compte-rendu.docx');
  storedDocx(writeDocx(join(env.root, 'base.docx')), source);
});
afterEach(() => env.cleanup());

describe('version altérée sur place, même taille et même date (UC-27)', () => {
  it('jamais ouverte ni prévisualisée ; signalée comme altérée', async () => {
    const d = await importedDocument();
    const v1 = d.versions[0]!;
    freeze(v1.absolutePath);
    // Observations avant l'altération : la version est intacte, et peut être ouverte.
    expect((await app.call('documents.get', { documentId: d.item.id })).versions[0]!.intact).toBe(true);
    expect(await app.call('documents.pathToOpen', { documentId: d.item.id, versionId: v1.id })).toEqual({ path: v1.absolutePath, readOnly: true });
    expect((await app.call('documents.previewFile', { documentId: d.item.id, versionId: v1.id })).paragraphs.join('\n')).toContain('Objectif : ');

    rewriteInPlace(v1.absolutePath, sameSizeVariant(source, 'Objectif : ', 'OBJECTIF : '));

    await expect(app.call('documents.pathToOpen', { documentId: d.item.id, versionId: v1.id })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', message: expect.stringContaining('altéré') });
    await expect(app.call('documents.previewFile', { documentId: d.item.id, versionId: v1.id })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    expect((await app.call('documents.get', { documentId: d.item.id })).versions[0]!.intact).toBe(false);
  });
});

describe('modèle altéré sur place, même taille et même date (UC-23, UC-25)', () => {
  it('ni aperçu, ni génération, ni relecture, ni copie, ni export ; rien n’est créé', async () => {
    const templateSource = join(env.root, 'modele.docx');
    storedDocx(writeDocx(join(env.root, 'modele-base.docx')), templateSource);
    const t = await publishedTemplate(templateSource);
    const tv = t.versions[0]!;
    expect(sha256(readFileSync(tv.absolutePath))).toBe(sha256(readFileSync(templateSource)));
    freeze(tv.absolutePath);
    expect((await app.call('documents.previewTemplate', { versionId: tv.id })).paragraphs.join('\n')).toContain('Objectif : ');

    rewriteInPlace(tv.absolutePath, sameSizeVariant(templateSource, 'Objectif : ', 'OBJECTIF : '));

    const altered = { code: 'WORKSPACE_INVALID', message: expect.stringContaining('modifié sur le disque') };
    await expect(app.call('documents.previewTemplate', { versionId: tv.id })).rejects.toMatchObject(altered);
    await expect(app.call('documents.previewTemplate', { versionId: tv.id, projectId })).rejects.toMatchObject(altered);
    await expect(app.call('documents.generate', { projectId, templateId: t.id, title: 'Note' })).rejects.toMatchObject(altered);
    await expect(app.call('documents.reviewTemplate', { versionId: tv.id })).rejects.toMatchObject(altered);
    await expect(app.call('documents.copyTemplate', { templateId: t.id, name: 'Copie' })).rejects.toMatchObject(altered);
    await expect(app.call('documents.exportTemplateFile', { versionId: tv.id, targetPath: join(env.root, 'export.docx') })).rejects.toMatchObject(altered);
    expect(await app.call('documents.list', { projectId })).toEqual([]);
    expect((await app.call('documents.listTemplates', {})).map((x) => x.id)).toEqual([t.id]);
  });
});

describe('copie de travail modifiée sur place, même taille et même date (UC-26)', () => {
  async function editedWorkingCopy(): Promise<{ d: DocumentDetail; edited: Buffer }> {
    const d = await importedDocument();
    freeze(d.workingPath!);
    expect((await app.call('documents.get', { documentId: d.item.id })).workingCopy).toBe('unchanged');
    expect((await app.call('documents.list', { projectId }))[0]!.workingCopy).toBe('unchanged');
    const edited = sameSizeVariant(source, 'Responsable : ', 'RESPONSABLE : ');
    rewriteInPlace(d.workingPath!, edited);
    return { d, edited };
  }

  it('détectée et signalée comme modifiée', async () => {
    const { d } = await editedWorkingCopy();
    expect((await app.call('documents.get', { documentId: d.item.id })).workingCopy).toBe('modified');
    expect((await app.call('documents.list', { projectId }))[0]!.workingCopy).toBe('modified');
  });

  it('enregistrée comme nouvelle version au retour dans l’application', async () => {
    const { d, edited } = await editedWorkingCopy();
    expect(await app.call('documents.syncExternal', { projectId })).toEqual([{ documentId: d.item.id, ref: d.item.ref, version: 2 }]);
    const after = await app.call('documents.get', { documentId: d.item.id });
    expect(after.versions.map((v) => [v.version, v.source, v.sha256, v.intact])).toEqual([
      [1, 'imported', sha256(readFileSync(source)), true],
      [2, 'external', sha256(edited), true],
    ]);
    expect(after.workingCopy).toBe('unchanged');
  });

  it('génération : la modification est conservée comme version avant que la copie soit remplacée (rien n’est perdu)', async () => {
    const t = await publishedTemplate();
    const { d, edited } = await editedWorkingCopy();
    const g = await app.call('documents.generate', { projectId, templateId: t.id, documentId: d.item.id });
    expect(g.document.versions.map((v) => [v.version, v.source])).toEqual([[1, 'imported'], [2, 'external'], [3, 'generated']]);
    expect(sha256(readFileSync(g.document.versions[1]!.absolutePath))).toBe(sha256(edited));
    expect(g.document.versions[1]!.sha256).toBe(sha256(edited));
    expect(sha256(readFileSync(g.document.workingPath!))).toBe(g.version.sha256);
  });

  it('import d’une nouvelle version : la modification est conservée d’abord', async () => {
    const { d, edited } = await editedWorkingCopy();
    const other = join(env.root, 'autre.docx');
    storedDocx(writeDocx(join(env.root, 'autre-base.docx'), undefined, 'Autre en-tête'), other);
    const after = await app.call('documents.importVersion', { documentId: d.item.id, sourcePath: other });
    expect(after.versions.map((v) => [v.version, v.source])).toEqual([[1, 'imported'], [2, 'external'], [3, 'imported']]);
    expect(after.versions[1]!.sha256).toBe(sha256(edited));
    expect(after.versions[2]!.sha256).toBe(sha256(readFileSync(other)));
  });
});

/** Empreintes mémorisées du service de l'espace ouvert (boîte blanche : seul moyen de simuler sous Linux un pas NTFS). */
function memory(): Map<string, { stamp: string; sha: string }> {
  const session = (app as unknown as { session: WorkspaceSession }).session;
  return (session.service('documents', (s) => new DocumentService(s)) as unknown as { digests: Map<string, { stamp: string; sha: string }> }).digests;
}

/** Identité actuelle d'un fichier, telle que la mémoire d'affichage la relève (dates quelconques admises). */
function identity(path: string): string {
  return reusableStamp(statSync(path, { bigint: true }), Number.MAX_SAFE_INTEGER, 0)!;
}

describe('mémoire d’affichage des empreintes', () => {
  afterEach(() => {
    DIGEST_REUSE.recentChangeMs = 10_000;
  });

  it('jamais pour un fichier qui vient de changer ; admise pour un fichier ancien', async () => {
    const d = await importedDocument();
    await app.call('documents.get', { documentId: d.item.id });
    // Fichiers écrits il y a moins de 10 s : une écriture dans le même pas d'horloge garderait leur identité.
    expect(memory().has(d.versions[0]!.absolutePath)).toBe(false);
    expect(memory().has(d.workingPath!)).toBe(false);
    DIGEST_REUSE.recentChangeMs = 0;
    await settle();
    await app.call('documents.get', { documentId: d.item.id });
    // Identité relevée sur le descripteur à la lecture = identité relevée sur le chemin à la consultation suivante :
    // sinon la mémoire ne servirait jamais (sans danger, mais chaque affichage relirait tout).
    expect(memory().get(d.versions[0]!.absolutePath), 'identité par descripteur et par chemin').toEqual({ stamp: identity(d.versions[0]!.absolutePath), sha: d.versions[0]!.sha256 });
    expect(memory().get(d.workingPath!)).toEqual({ stamp: identity(d.workingPath!), sha: d.versions[0]!.sha256 });
  });

  it('mémoire admise : une modification sur place, même taille et même date, change l’identité (date de changement)', async () => {
    DIGEST_REUSE.recentChangeMs = 0;
    const d = await importedDocument();
    freeze(d.versions[0]!.absolutePath);
    freeze(d.workingPath!);
    await settle();
    expect((await app.call('documents.get', { documentId: d.item.id })).versions[0]!.intact).toBe(true);
    expect(memory().has(d.versions[0]!.absolutePath)).toBe(true);
    expect(memory().has(d.workingPath!)).toBe(true);
    rewriteInPlace(d.versions[0]!.absolutePath, sameSizeVariant(source, 'Objectif : ', 'OBJECTIF : '));
    const edited = sameSizeVariant(source, 'Responsable : ', 'RESPONSABLE : ');
    rewriteInPlace(d.workingPath!, edited);
    const after = await app.call('documents.get', { documentId: d.item.id });
    expect(after.versions[0]!.intact).toBe(false);
    expect(after.workingCopy).toBe('modified');
    expect((await app.call('documents.syncExternal', { projectId })).map((r) => r.version)).toEqual([2]);
  });

  it('identité inchangée malgré l’altération (pas d’horloge NTFS simulé) : l’affichage peut être périmé, jamais un usage ni un remplacement', async () => {
    const t = await publishedTemplate();
    const d = await importedDocument();
    const v1 = d.versions[0]!;
    const edited = sameSizeVariant(source, 'Responsable : ', 'RESPONSABLE : ');
    freeze(v1.absolutePath);
    freeze(d.workingPath!);
    rewriteInPlace(v1.absolutePath, sameSizeVariant(source, 'Objectif : ', 'OBJECTIF : '));
    rewriteInPlace(d.workingPath!, edited);
    // Empreintes d'avant l'altération, sous l'identité actuelle : ce qu'un poste NTFS garderait si l'écriture était
    // tombée dans le pas d'horloge de la lecture précédente.
    memory().set(v1.absolutePath, { stamp: identity(v1.absolutePath), sha: v1.sha256 });
    memory().set(d.workingPath!, { stamp: identity(d.workingPath!), sha: v1.sha256 });
    const shown = await app.call('documents.get', { documentId: d.item.id });
    expect([shown.versions[0]!.intact, shown.workingCopy]).toEqual([true, 'unchanged']);
    expect(await app.call('documents.syncExternal', { projectId })).toEqual([]);
    // Tout usage relit les octets.
    await expect(app.call('documents.pathToOpen', { documentId: d.item.id, versionId: v1.id })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    await expect(app.call('documents.previewFile', { documentId: d.item.id, versionId: v1.id })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    // Remplacement de la copie de travail : la modification est conservée d'abord, sur ses octets relus.
    const g = await app.call('documents.generate', { projectId, templateId: t.id, documentId: d.item.id });
    expect(g.document.versions.map((v) => [v.version, v.source, v.sha256])).toEqual([
      [1, 'imported', v1.sha256],
      [2, 'external', sha256(edited)],
      [3, 'generated', g.version.sha256],
    ]);
  });

  it('copie revenue au contenu de la dernière version : aucune version créée, même si la mémoire la disait modifiée', async () => {
    const d = await importedDocument();
    memory().set(d.workingPath!, { stamp: identity(d.workingPath!), sha: sha256('autre contenu') });
    expect((await app.call('documents.get', { documentId: d.item.id })).workingCopy).toBe('modified');
    expect(await app.call('documents.syncExternal', { projectId })).toEqual([]);
    expect((await app.call('documents.get', { documentId: d.item.id })).versions).toHaveLength(1);
  });
});

describe('règle de réutilisation d’une empreinte (reusableStamp)', () => {
  const ns = (ms: number) => BigInt(ms) * 1_000_000n;
  const start = Date.parse('2026-10-16T08:00:00.000Z');
  const st = (mtimeMs: number, ctimeMs: number) => ({ dev: 1n, ino: 2n, size: 3n, mtimeNs: ns(mtimeMs), ctimeNs: ns(ctimeMs) });

  it('refusée si la date de modification ou de changement a moins de `recentMs` d’avance sur la lecture', () => {
    expect(reusableStamp(st(start - 10_001, start - 10_001), start, 10_000)).toBe(`1:2:3:${ns(start - 10_001)}:${ns(start - 10_001)}`);
    expect(reusableStamp(st(start - 10_000, start - 60_000), start, 10_000)).toBeNull();
    // Date de modification remise dans le passé (utimes, copie qui garde la date) : la date de changement décide.
    expect(reusableStamp(st(start - 3_600_000, start - 5), start, 10_000)).toBeNull();
    // Date future (horloge d'un partage en avance) : jamais réutilisée.
    expect(reusableStamp(st(start + 60_000, start + 60_000), start, 10_000)).toBeNull();
  });

  it('l’identité distingue les dates à la nanoseconde, date de changement comprise', () => {
    const a = { ...st(start - 60_000, start - 60_000) };
    expect(reusableStamp({ ...a, ctimeNs: a.ctimeNs + 100n }, start, 10_000)).not.toBe(reusableStamp(a, start, 10_000));
    expect(reusableStamp({ ...a, mtimeNs: a.mtimeNs + 100n }, start, 10_000)).not.toBe(reusableStamp(a, start, 10_000));
    expect(reusableStamp({ ...a, ino: 9n }, start, 10_000)).not.toBe(reusableStamp(a, start, 10_000));
  });
});
