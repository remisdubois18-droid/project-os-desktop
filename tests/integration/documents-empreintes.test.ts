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
 * Après correctif : tout usage relit les octets ; seule la mémoire d'affichage ressert une empreinte, sous l'identité
 * complète du fichier et jamais pour un fichier qui vient de changer. Le pas d'horloge NTFS (identité inchangée malgré
 * l'altération) est simulé en boîte blanche.
 *
 * Suites de la relecture « docs-sha-cache » (2026-10-16) : le relevé des modifications hors application décide de
 * créer une version ; il s'appuyait sur la mémoire. Il relit désormais les octets (« Relire » d'un document, relevé d'un
 * projet demandé par le bouton « Vérifier les fichiers modifiés », relevé OneNote), comme l'archivage, qui enregistre
 * d'abord une modification non relevée. Seule exception admise, hors de l'affichage (fiche, liste, recherche) : le relevé
 * automatique d'un projet au retour dans l'application (`automatic: true`, aucune demande de la personne), qui ne relit
 * pas une copie dont l'identité réutilisable n'a pas bougé (coût borné ; une modification ainsi manquée n'est que
 * différée, voir `syncOne`). Essais rouges avant correctif (sept, vérifiés) : « Relire », relevé d'un projet, relevé
 * OneNote et archivage sous empreinte mémorisée périmée ; archivage sans mémoire (aucun relevé avant le gel) ;
 * divergences (version relue sans contrôle : valeur altérée reportée dans les données de référence) ; copie de travail
 * recréée depuis une version altérée. Les essais du modèle et de l'import d'une version sous empreinte périmée, verts
 * avant comme après, tuent les mutations `reuse` restées sans essai (contrôle du modèle, conservation avant import).
 *
 * Relecture croisée du 2026-10-16 (constat 3) : le bouton « Vérifier les fichiers modifiés » passait par le relevé
 * automatique et décidait sur l'empreinte mémorisée (rouge avant correctif : `[]` sous l'empreinte périmée). Copie
 * présente mais illisible : `documents-copie-illisible.test.ts` ; relevé d'un projet (OneNote refusé, coût, taille) :
 * `documents-releve-projet.test.ts`.
 */
import { chmodSync, closeSync, openSync, rmSync, utimesSync, writeSync } from 'node:fs';
import { basename, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding, DocumentDetail, DocumentVersion } from '../../src/core/contracts/api/documents';
import { DIGEST_REUSE, reusableStamp } from '../../src/backend/modules/documents/service-support';
import { DocumentService } from '../../src/backend/modules/documents/service';
import { sha256 } from '../../src/backend/util/hash';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import { ZipReader, ZipWriter } from '../../src/backend/util/zip';
import { editDocx, setControlText, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { existsSync, readFileSync, statSync } from '../../src/backend/util/fs';

/** Fichiers en clair sur le disque, comme ceux d'avant D-500 : ce sont leurs protections qui sont essayées ici. */
vi.mock('../../src/backend/workspace/document-contents', async (original) => ({ ...(await original<typeof import('../../src/backend/workspace/document-contents')>()), storesDocuments: () => false }));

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
    expect(await app.call('documents.pathToOpen', { documentId: d.item.id, versionId: v1.id })).toMatchObject({ path: v1.absolutePath, readOnly: true, protectedView: false });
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

  it('enregistrée comme nouvelle version au retour dans l’application (relevé automatique)', async () => {
    const { d, edited } = await editedWorkingCopy();
    expect(await app.call('documents.syncExternal', { projectId, automatic: true })).toEqual([{ documentId: d.item.id, ref: d.item.ref, version: 2 }]);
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

  it('archivage : la modification est enregistrée comme version avant le gel du document', async () => {
    const { d, edited } = await editedWorkingCopy();
    const archived = await app.call('documents.setArchived', { documentId: d.item.id, archived: true });
    expect(archived.archived).toBe(true);
    expect(archived.versions.map((v) => [v.version, v.source, v.sha256])).toEqual([
      [1, 'imported', sha256(readFileSync(source))],
      [2, 'external', sha256(edited)],
    ]);
    const actions = (await app.call('history.list', { entityId: d.item.id })).map((h) => h.action);
    expect(actions.slice(0, 2)).toEqual(['documents.archived', 'documents.external_change']);
  });
});

/** Service des documents de l'espace ouvert : même instance, donc même mémoire, que les appels de l'API. */
function service(): DocumentService {
  const session = (app as unknown as { session: WorkspaceSession }).session;
  return session.service('documents', (s) => new DocumentService(s));
}

/** Empreintes mémorisées du service de l'espace ouvert (boîte blanche : seul moyen de simuler sous Linux un pas NTFS). */
function memory(): Map<string, { stamp: string; sha: string }> {
  return (service() as unknown as { digests: Map<string, { stamp: string; sha: string }> }).digests;
}

/** Mémorise pour `path` l'empreinte `sha` sous son identité actuelle : ce qu'un poste NTFS garderait d'avant l'altération. */
function remember(path: string, sha: string): void {
  memory().set(path, { stamp: identity(path), sha });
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
    // Relevé automatique au retour, qui admet l'identité mémorisée : elle a bougé, la copie est relue.
    expect((await app.call('documents.syncExternal', { projectId, automatic: true })).map((r) => r.version)).toEqual([2]);
  });

  it('copie revenue au contenu de la dernière version : aucune version créée, même si la mémoire la disait modifiée', async () => {
    const d = await importedDocument();
    memory().set(d.workingPath!, { stamp: identity(d.workingPath!), sha: sha256('autre contenu') });
    expect((await app.call('documents.get', { documentId: d.item.id })).workingCopy).toBe('modified');
    // Même le relevé automatique, qui croit la mémoire, valide sa décision sur les octets lus.
    expect(await app.call('documents.syncExternal', { projectId, automatic: true })).toEqual([]);
    expect((await app.call('documents.get', { documentId: d.item.id })).versions).toHaveLength(1);
  });
});

/**
 * Empreinte mémorisée périmée : identité inchangée malgré l'altération (pas d'horloge NTFS simulé ; sous Windows, dates
 * remises à dessein ou mises à jour différées, hypothèse). Seul l'affichage peut se tromper ; toute décision relit les
 * octets. Chaque essai remet l'empreinte périmée avant l'appel qu'il juge : une relecture corrige la mémoire.
 */
describe('empreinte mémorisée périmée (pas d’horloge NTFS simulé) : seul l’affichage se trompe, jamais une décision', () => {
  /** Version 1 et copie de travail altérées sur place, de même taille et même date ; la mémoire garde leurs empreintes d'avant. */
  async function staleDocument(): Promise<{ d: DocumentDetail; v1: DocumentVersion; edited: Buffer }> {
    const d = await importedDocument();
    const v1 = d.versions[0]!;
    const edited = sameSizeVariant(source, 'Responsable : ', 'RESPONSABLE : ');
    freeze(v1.absolutePath);
    freeze(d.workingPath!);
    rewriteInPlace(v1.absolutePath, sameSizeVariant(source, 'Objectif : ', 'OBJECTIF : '));
    rewriteInPlace(d.workingPath!, edited);
    remember(v1.absolutePath, v1.sha256);
    remember(d.workingPath!, v1.sha256);
    // Affichage seul (fiche, liste) : l'empreinte mémorisée est resservie, périmée — limite admise.
    const shown = await app.call('documents.get', { documentId: d.item.id });
    expect([shown.versions[0]!.intact, shown.workingCopy]).toEqual([true, 'unchanged']);
    expect((await app.call('documents.list', { projectId }))[0]!.workingCopy).toBe('unchanged');
    return { d, v1, edited };
  }

  /** Versions 1 et 2 attendues : la copie modifiée conservée comme version « hors application ». */
  const keptAsVersion2 = (v1: DocumentVersion, edited: Buffer) => [
    [1, 'imported', v1.sha256],
    [2, 'external', sha256(edited)],
  ];
  const versionsOf = (d: DocumentDetail) => d.versions.map((v) => [v.version, v.source, v.sha256]);

  it('« Relire » un document (syncExternal) : la modification est enregistrée', async () => {
    const { d, v1, edited } = await staleDocument();
    expect(await app.call('documents.syncExternal', { documentId: d.item.id })).toEqual([{ documentId: d.item.id, ref: d.item.ref, version: 2 }]);
    const after = await app.call('documents.get', { documentId: d.item.id });
    expect(versionsOf(after)).toEqual(keptAsVersion2(v1, edited));
    expect(after.workingCopy).toBe('unchanged');
  });

  it('relevé automatique d’un projet au retour dans l’application (automatic) : identité réutilisable admise, la modification est différée ; « Relire » relit toujours', async () => {
    // Mémoire périmée injectée (identité de l'état altéré, dates de changement comprises) : état que la règle des 10 s
    // ne laisse pas se former (une écriture après la mémorisation avance la date de changement). Le relevé automatique,
    // qui ne relit que les copies dont l'identité a bougé (coût au retour dans l'application), la passe — différé
    // seulement : « Relire » relit les octets et l'enregistre.
    const { d, v1, edited } = await staleDocument();
    expect(await app.call('documents.syncExternal', { projectId, automatic: true })).toEqual([]);
    expect(await app.call('documents.syncExternal', { documentId: d.item.id })).toEqual([{ documentId: d.item.id, ref: d.item.ref, version: 2 }]);
    expect(versionsOf(await app.call('documents.get', { documentId: d.item.id }))).toEqual(keptAsVersion2(v1, edited));
  });

  it('« Vérifier les fichiers modifiés » (relevé d’un projet demandé par la personne) : octets relus, la modification est enregistrée', async () => {
    // Constat 3 de la relecture croisée : avant correctif, ce bouton passait par le relevé automatique et rendait `[]`.
    const { d, v1, edited } = await staleDocument();
    expect(await app.call('documents.syncExternal', { projectId })).toEqual([{ documentId: d.item.id, ref: d.item.ref, version: 2 }]);
    expect(versionsOf(await app.call('documents.get', { documentId: d.item.id }))).toEqual(keptAsVersion2(v1, edited));
  });

  it('relevé automatique d’un projet : une modification réelle après une mémoire valide (date de changement avancée) est enregistrée', async () => {
    const d = await importedDocument();
    const v1 = d.versions[0]!;
    // Mémoire valide : identité relevée sur la copie intacte (date de modification figée).
    freeze(d.workingPath!);
    remember(d.workingPath!, v1.sha256);
    // Modification réelle de même taille, date de modification remise à l'identique (comme un éditeur qui préserve la
    // date) : la date de changement, elle, avance (utimes ne la règle pas) — l'identité diffère, la copie est relue.
    const edited = sameSizeVariant(source, 'Responsable : ', 'RESPONSABLE : ');
    await settle();
    rewriteInPlace(d.workingPath!, edited);
    expect(await app.call('documents.syncExternal', { projectId, automatic: true })).toEqual([{ documentId: d.item.id, ref: d.item.ref, version: 2 }]);
    expect(versionsOf(await app.call('documents.get', { documentId: d.item.id }))).toEqual(keptAsVersion2(v1, edited));
  });

  it('archivage : la modification est enregistrée avant le gel', async () => {
    const { d, v1, edited } = await staleDocument();
    const archived = await app.call('documents.setArchived', { documentId: d.item.id, archived: true });
    expect(archived.archived).toBe(true);
    expect(versionsOf(archived)).toEqual(keptAsVersion2(v1, edited));
  });

  it('ouverture et aperçu d’une version : octets relus, version altérée refusée', async () => {
    const { d, v1 } = await staleDocument();
    await expect(app.call('documents.pathToOpen', { documentId: d.item.id, versionId: v1.id })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    remember(v1.absolutePath, v1.sha256);
    await expect(app.call('documents.previewFile', { documentId: d.item.id, versionId: v1.id })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
  });

  it('génération : la modification est conservée avant que la copie soit remplacée', async () => {
    const t = await publishedTemplate();
    const { d, v1, edited } = await staleDocument();
    const g = await app.call('documents.generate', { projectId, templateId: t.id, documentId: d.item.id });
    expect(versionsOf(g.document)).toEqual([...keptAsVersion2(v1, edited), [3, 'generated', g.version.sha256]]);
  });

  it('import d’une version : la modification est conservée avant que la copie soit remplacée', async () => {
    const { d, v1, edited } = await staleDocument();
    const other = join(env.root, 'autre.docx');
    storedDocx(writeDocx(join(env.root, 'autre-base.docx'), undefined, 'Autre en-tête'), other);
    const after = await app.call('documents.importVersion', { documentId: d.item.id, sourcePath: other });
    expect(versionsOf(after)).toEqual([...keptAsVersion2(v1, edited), [3, 'imported', sha256(readFileSync(other))]]);
    expect(sha256(readFileSync(after.workingPath!))).toBe(sha256(readFileSync(other)));
  });

  it('modèle altéré : contrôlé sur ses octets, ni aperçu, ni génération, ni export', async () => {
    const templateSource = join(env.root, 'modele.docx');
    storedDocx(writeDocx(join(env.root, 'modele-base.docx')), templateSource);
    const t = await publishedTemplate(templateSource);
    const tv = t.versions[0]!;
    freeze(tv.absolutePath);
    rewriteInPlace(tv.absolutePath, sameSizeVariant(templateSource, 'Objectif : ', 'OBJECTIF : '));
    const altered = { code: 'WORKSPACE_INVALID', message: expect.stringContaining('modifié sur le disque') };
    remember(tv.absolutePath, tv.sha256);
    await expect(app.call('documents.previewTemplate', { versionId: tv.id })).rejects.toMatchObject(altered);
    remember(tv.absolutePath, tv.sha256);
    await expect(app.call('documents.generate', { projectId, templateId: t.id, title: 'Note' })).rejects.toMatchObject(altered);
    remember(tv.absolutePath, tv.sha256);
    await expect(app.call('documents.exportTemplateFile', { versionId: tv.id, targetPath: join(env.root, 'export.docx') })).rejects.toMatchObject(altered);
    expect(existsSync(join(env.root, 'export.docx'))).toBe(false);
    expect(await app.call('documents.list', { projectId })).toEqual([]);
  });

  it('copie OneNote (oneExternalSnapshot) : relevée sur ses octets relus', () => {
    const one = join(env.root, 'carnet.one');
    const first = Buffer.from('premiers octets');
    const next = Buffer.from('PREMIERS octets');
    const svc = service();
    const doc = svc.importFile(
      { projectId, typeKey: 'note', title: 'Carnet', sourcePath: one },
      { bytes: first, sha256: sha256(first), sourceName: basename(one), text: 'Page 1\npremiers octets', note: 'Octets fictifs : stockage seulement, aucun parseur.' },
    );
    const working = doc.workingPath!;
    freeze(working);
    rewriteInPlace(working, next);
    remember(working, sha256(first));
    expect(svc.get(doc.item.id).workingCopy).toBe('unchanged');
    remember(working, sha256(first));
    const snapshot = svc.oneExternalSnapshot(doc.item.id);
    expect(snapshot?.source.sha256).toBe(sha256(next));
    expect(snapshot?.previousVersionId).toBe(doc.versions[0]!.id);
  });
});

describe('divergences : valeurs relues dans une version contrôlée (UC-28)', () => {
  it('version altérée : ni comparée ni reportée dans les données de référence, même sous empreinte mémorisée', async () => {
    const t = await publishedTemplate();
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Note' });
    const documentId = g.document.item.id;
    const v1 = g.version;
    expect((await app.call('documents.divergences', { documentId })).unavailable).toBeNull();
    // Valeur changée dans le fichier de la version figée, hors application.
    chmodSync(v1.absolutePath, 0o644);
    editDocx(v1.absolutePath, (x, name) => (name === 'word/document.xml' ? setControlText(x, 'pos:objectif', 'Valeur glissée hors application') : x));
    chmodSync(v1.absolutePath, 0o444);
    const refused = expect.stringContaining('altéré');
    expect(await app.call('documents.divergences', { documentId, versionId: v1.id })).toMatchObject({ version: 1, divergences: [], unavailable: refused });
    await expect(app.call('documents.applyDivergence', { documentId, versionId: v1.id, key: 'objectif' })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', message: refused });
    // Même verdict sous l'empreinte mémorisée d'avant l'altération : la relecture d'une version ne s'y fie pas.
    remember(v1.absolutePath, v1.sha256);
    expect((await app.call('documents.divergences', { documentId, versionId: v1.id })).unavailable).toEqual(refused);
    remember(v1.absolutePath, v1.sha256);
    await expect(app.call('documents.applyDivergence', { documentId, versionId: v1.id, key: 'objectif' })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    expect((await app.call('projects.get', { id: projectId })).project.fields.objectif).toBe('Moderniser l’intranet');
    expect((await app.call('history.list', { entityId: documentId })).map((h) => h.action)).not.toContain('documents.divergence_applied');
  });
});

describe('copie de travail absente, recréée depuis la dernière version (UC-26)', () => {
  it('jamais depuis une version altérée ou absente ; depuis une version intacte, octets contrôlés', async () => {
    const d = await importedDocument();
    const v1 = d.versions[0]!;
    const original = readFileSync(v1.absolutePath);
    rmSync(d.workingPath!);
    freeze(v1.absolutePath);
    rewriteInPlace(v1.absolutePath, sameSizeVariant(source, 'Objectif : ', 'OBJECTIF : '));
    remember(v1.absolutePath, v1.sha256);
    await expect(app.call('documents.pathToOpen', { documentId: d.item.id })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', message: expect.stringContaining('altéré') });
    expect(existsSync(d.workingPath!)).toBe(false);
    // Version rétablie : copie recréée, mêmes octets que la version.
    rewriteInPlace(v1.absolutePath, original);
    expect(await app.call('documents.pathToOpen', { documentId: d.item.id })).toMatchObject({ path: d.workingPath, readOnly: false, protectedView: false });
    expect(sha256(readFileSync(d.workingPath!))).toBe(v1.sha256);
    // Version absente : signalée, rien n'est écrit.
    rmSync(d.workingPath!);
    rmSync(v1.absolutePath);
    await expect(app.call('documents.pathToOpen', { documentId: d.item.id })).rejects.toMatchObject({ code: 'NOT_FOUND', message: expect.stringContaining('introuvable') });
    expect(existsSync(d.workingPath!)).toBe(false);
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
