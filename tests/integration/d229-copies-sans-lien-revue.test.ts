/**
 * D229-COPIES-SANS-LIEN (UC-26, UC-42), relance 1 — essais adverses de la revue d'ORCH repris (R1 à R7, jugés justes),
 * et voisins corrigés dans la même tranche :
 * - R1 (décision (D)) : un lien posé pendant la copie en version ne fait jamais entrer le texte du fichier visé dans la
 *   version : le texte est lu sur le fichier copié (temporaire à côté des versions), lecteur choisi par le nom de la copie ;
 * - R2 (décision (C)) : dossier du document remplacé par un lien de dossier : aucune version tirée d'un fichier hors de
 *   l'espace ; copie OneNote dans un tel dossier : refus OneNote d'origine, mot pour mot, lecteur jamais lancé ;
 * - R3, R4 : aucun faux refus d'une copie saine enregistrée « à la Word ou LibreOffice » (temporaire puis renommage) ;
 * - R5 : aucun descripteur laissé ouvert par les refus (Linux : `/proc/self/fd`) ;
 * - R6 (décision (B)) : « Ouvrir » une copie remplacée par un lien la recrée, le fichier visé reste intact ;
 * - R7 : une copie ordinaire n'est jamais refusée parce que son numéro de nœud change entre le relevé et l'ouverture
 *   (FAT32, exFAT : numéro instable), en Windows simulé ;
 * - (D), garde de non-régression : le texte d'un format dont le lecteur choisit sa lecture d'après l'extension (ODF à
 *   plat `.fodg`) est lu sur la copie sous l'extension de la copie de travail, double retiré ;
 * - `readDigest` sans suivre de lien : un fichier de version remplacé par un lien, même vers des octets identiques, est
 *   « illisible » (ouverture refusée, marque « intact » retirée), jamais ouvert à travers le lien ;
 * - (F) version cédée gardée sous `recovered/` (réception) : un lien sans cible à cet endroit n'est jamais suivi ; relance
 *   2, décision (7) d'ORCH : destination relevée par `lstat` avant la copie, refus rédigé, rien n'est écrit ;
 * - (G) retrait du dossier d'un lot d'import après un échec (`removeQuietly` des imports) : un lien est retiré lui-même,
 *   jamais `chmod` à travers lui ; relance 2, décision (2) : le dossier visé par une jonction et ses fichiers restent
 *   intacts (contenu et mode).
 * Windows simulé : `NO_FOLLOW_OPEN.flag = 0` (objet de réglage des essais de `bounded-file.ts`), jamais une variable
 * d'environnement. Modes : un fichier en lecture seule est relevé tel qu'il était avant l'essai (0o444 partout).
 */
import { chmodSync, constants, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, statSync, symlinkSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';
import { PosError } from '../../src/core/contracts/errors';
import * as one from '../../src/backend/modules/documents/one';
import { DocumentService } from '../../src/backend/modules/documents/service';
import { ImportService } from '../../src/backend/modules/imports/service';
import * as bounded from '../../src/backend/util/bounded-file';
import { NO_FOLLOW_OPEN } from '../../src/backend/util/bounded-file';
import { removeTreeSync, TEMP_SUFFIX } from '../../src/backend/util/files';
import { sha256 } from '../../src/backend/util/hash';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';

/** Enrobages de `node:fs` : ouvertures montrées à `onOpen` ; `inoShift` décale le numéro de nœud relevé sur un descripteur. */
const hook = vi.hoisted(() => ({ onOpen: null as null | ((path: string, flags: unknown) => void), inoShift: false }));
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  const openSync = ((path: Parameters<typeof actual.openSync>[0], ...rest: unknown[]) => {
    if (typeof path === 'string') hook.onOpen?.(path, rest[0]);
    return (actual.openSync as (...a: unknown[]) => number)(path, ...rest);
  }) as typeof actual.openSync;
  const fstatSync = ((fd: number, options?: unknown) => {
    const st = (actual.fstatSync as (...a: unknown[]) => import('node:fs').Stats | import('node:fs').BigIntStats)(fd, options);
    if (!hook.inoShift) return st;
    const ino = typeof st.ino === 'bigint' ? st.ino + 1n : st.ino + 1;
    return Object.assign(Object.create(Object.getPrototypeOf(st) as object) as object, st, { ino });
  }) as typeof actual.fstatSync;
  return { ...actual, openSync, fstatSync, default: { ...actual, openSync, fstatSync } };
});

const REAL_FLAG = (constants.O_NOFOLLOW as number | undefined) ?? 0;
const PLATFORMS: [string, number][] = [
  [REAL_FLAG !== 0 ? 'avec O_NOFOLLOW (Linux, macOS)' : 'drapeau de ce poste (Windows : O_NOFOLLOW absent)', REAL_FLAG],
  ['Windows simulé (NO_FOLLOW_OPEN.flag = 0)', 0],
];
const OLD = new Date('2026-03-04T05:06:07.890Z');
const LINK_REFUSAL = 'La copie de travail n’a pas pu être lue (ELOOP) : un lien a pris sa place. Ouvrez le document pour recréer la copie depuis sa dernière version, puis réessayez. Aucune version n’a été créée.';
const ONE_LINK_REFUSAL = 'La copie OneNote n’a pas pu être lue (ELOOP) : vérifiez qu’elle est fermée dans l’éditeur du poste et toujours à sa place, puis relancez la vérification. Aucune version n’a été créée.';

/** Sonde : sous Windows, créer un lien symbolique de fichier demande un droit ; sans lui, EPERM. */
const linkRefusal = ((): string | null => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-lien-sonde-'));
  try {
    writeFileSync(join(dir, 'cible'), '');
    symlinkSync(join(dir, 'cible'), join(dir, 'lien'));
    return null;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EPERM' || code === 'EACCES') return code;
    throw e;
  } finally {
    removeTreeSync(dir);
  }
})();
const IGNORE = linkRefusal ? ` — ignoré : ce poste refuse de créer un lien symbolique (${linkRefusal})` : '';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let target: string;
let targetSha: string;

function service(): DocumentService {
  const session = (app as unknown as { session: WorkspaceSession }).session;
  return session.service('documents', (s) => new DocumentService(s));
}
async function rejection(p: Promise<unknown>): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    return e as PosError;
  }
  throw new Error('L’appel devait être refusé.');
}
async function importDocx(title: string): Promise<DocumentDetail> {
  return app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: writeDocx(join(env.root, `${title}.docx`)), title });
}
function importOne(title: string, value = 'premiers octets'): DocumentDetail {
  const path = join(env.root, `${title}.one`);
  const bytes = Buffer.from(value);
  return service().importFile({ projectId, typeKey: 'note', title, sourcePath: path }, { bytes, sha256: sha256(bytes), sourceName: basename(path), text: `Page 1\n${value}`, note: 'Octets fictifs : stockage seulement.' });
}
const versionText = (documentId: string, version: number) =>
  app.requireSession().db.get<{ content_text: string }>('SELECT content_text FROM document_versions WHERE document_id = ? AND version = ?', documentId, version)?.content_text;
const versionsOf = (documentId: string) =>
  app.requireSession().db.all<{ version: number; source: string; sha256: string }>('SELECT version, source, sha256 FROM document_versions WHERE document_id = ? ORDER BY version', documentId);
const fileState = (path: string): [string, number] => [sha256(readFileSync(path)), statSync(path).mode & 0o777];

describe.each(PLATFORMS)('revue — %s', (_label, flag) => {
  beforeEach(async () => {
    NO_FOLLOW_OPEN.flag = flag;
    hook.onOpen = null;
    hook.inoShift = false;
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    await app.call('methods.importDefinition', { definition: noteMethod() });
    projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'x' } })).id;
    mkdirSync(join(env.root, 'ailleurs'));
    target = writeDocx(join(env.root, 'ailleurs', 'Autre document.docx'), p('SECRETCIBLE hors espace'));
    utimesSync(target, OLD, OLD);
    chmodSync(target, 0o444);
    targetSha = sha256(readFileSync(target));
  });
  afterEach(() => {
    hook.onOpen = null;
    hook.inoShift = false;
    NO_FOLLOW_OPEN.flag = REAL_FLAG;
    delete NO_FOLLOW_OPEN.beforeOpen;
    vi.restoreAllMocks();
    env.cleanup();
  });

  it.skipIf(linkRefusal !== null)(`R1 lien posé pendant la copie en version : la version porte les octets copiés et leur texte, jamais le texte du fichier visé${IGNORE}`, async () => {
    const doc = await importDocx('Compte rendu');
    writeDocx(doc.workingPath!, p('En-tête modifié dans l’éditeur'));
    const modifiedSha = sha256(readFileSync(doc.workingPath!));
    let done = false;
    // La copie est déjà ouverte (descripteur de la copie modifiée) quand le temporaire à côté des versions est créé.
    hook.onOpen = (path) => {
      if (!done && path.includes('.releve-') && path.endsWith(TEMP_SUFFIX)) {
        done = true;
        unlinkSync(doc.workingPath!);
        symlinkSync(target, doc.workingPath!);
      }
    };
    expect(await app.call('documents.syncExternal', { documentId: doc.item.id })).toEqual([{ documentId: doc.item.id, ref: doc.item.ref, version: 2 }]);
    hook.onOpen = null;
    expect(done).toBe(true);
    expect(versionsOf(doc.item.id).map((v) => [v.version, v.source, v.sha256 === modifiedSha])).toEqual([[1, 'imported', false], [2, 'external', true]]);
    expect(versionText(doc.item.id, 2)).toContain('En-tête modifié dans l’éditeur');
    expect(versionText(doc.item.id, 2)).not.toContain('SECRETCIBLE');
    expect(await app.call('documents.search', { projectId, query: 'SECRETCIBLE' })).toEqual([]);
    expect(fileState(target)).toEqual([targetSha, 0o444]);
    // Relevé suivant : la copie est maintenant le lien, refusée sans être lue.
    expect(await rejection(app.call('documents.syncExternal', { documentId: doc.item.id }))).toMatchObject({ code: 'CONFLICT', message: LINK_REFUSAL });
  });

  it('R2 dossier du document remplacé par un lien de dossier : aucune version tirée d’un fichier hors de l’espace', async () => {
    const doc = await importDocx('Compte rendu');
    const docDir = dirname(doc.workingPath!);
    const outside = join(env.root, 'dossier-ailleurs');
    renameSync(docDir, outside);
    writeDocx(join(outside, basename(doc.workingPath!)), p('SECRETCIBLE hors espace'));
    const outsideSha = sha256(readFileSync(join(outside, basename(doc.workingPath!))));
    symlinkSync(outside, docDir, 'junction');
    expect(await rejection(app.call('documents.syncExternal', { documentId: doc.item.id }))).toMatchObject({ code: 'CONFLICT', message: LINK_REFUSAL });
    expect(versionsOf(doc.item.id).some((v) => v.sha256 === outsideSha)).toBe(false);
    expect(await app.call('documents.search', { projectId, query: 'SECRETCIBLE' })).toEqual([]);
  });

  it('R2 copie OneNote dans un dossier remplacé par un lien de dossier : refus OneNote d’origine mot pour mot, lecteur jamais lancé ; relevé automatique : passé', async () => {
    const carnet = importOne('Carnet');
    const docDir = dirname(carnet.workingPath!);
    const outside = join(env.root, 'dossier-ailleurs');
    renameSync(docDir, outside);
    writeFileSync(join(outside, basename(carnet.workingPath!)), 'autres octets ONE');
    symlinkSync(outside, docDir, 'junction');
    const reader = vi.spyOn(one, 'readOne');
    const read = vi.spyOn(bounded, 'readBoundedFile');
    expect(await rejection(app.call('documents.syncExternal', { documentId: carnet.item.id }))).toMatchObject({ code: 'CONFLICT', message: ONE_LINK_REFUSAL, details: { systemCode: 'ELOOP' } });
    const e = await rejection(app.call('documents.syncExternal', { projectId }));
    expect(e.message).toBe(`Un document n’a pas été relevé — ${carnet.item.ref} « Carnet » : ${ONE_LINK_REFUSAL}`);
    expect(await app.call('documents.syncExternal', { projectId, automatic: true })).toEqual([]);
    expect(reader).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalledWith(carnet.workingPath, expect.anything(), expect.anything(), expect.anything());
    expect(versionsOf(carnet.item.id).map((v) => v.version)).toEqual([1]);
  });

  it.skipIf(linkRefusal !== null)(`copie OneNote remplacée par un lien, relevé automatique : passée sans version ni refus, lecteur jamais lancé${IGNORE}`, async () => {
    const carnet = importOne('Carnet');
    unlinkSync(carnet.workingPath!);
    writeFileSync(join(env.root, 'ailleurs', 'Autre.one'), 'autres octets ONE');
    symlinkSync(join(env.root, 'ailleurs', 'Autre.one'), carnet.workingPath!);
    const reader = vi.spyOn(one, 'readOne');
    expect(await app.call('documents.syncExternal', { projectId, automatic: true })).toEqual([]);
    // Appel direct du service en relevé automatique (le gestionnaire passe par `needsRelease`) : passé de même.
    expect(service().oneExternalSnapshot(carnet.item.id, { projectId, automatic: true })).toBeNull();
    expect(reader).not.toHaveBeenCalled();
    expect(versionsOf(carnet.item.id).map((v) => v.version)).toEqual([1]);
  });

  it('(D) relevé d’un dessin ODF à plat (.fodg) : texte lu sur les octets copiés, sous l’extension de la copie, double retiré', async () => {
    const source = join(CORPUS_DIR, 'pieces', 'plan.fodg');
    const xml = readFileSync(source, 'utf8');
    expect(xml).toContain('Salle A');
    const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: source, title: 'Plan' });
    writeFileSync(d.workingPath!, xml.replace('Salle A', 'Salle Z'));
    expect(await app.call('documents.syncExternal', { documentId: d.item.id })).toEqual([{ documentId: d.item.id, ref: d.item.ref, version: 2 }]);
    expect(versionText(d.item.id, 2)).toContain('Salle Z');
    expect(readdirSync(join(dirname(d.workingPath!), 'versions')).sort()).toEqual([`v1-${basename(d.workingPath!)}`, `v2-${basename(d.workingPath!)}`]);
  });

  it.skipIf(linkRefusal !== null)(`fichier de version remplacé par un lien vers des octets identiques : « illisible », jamais ouvert à travers le lien${IGNORE}`, async () => {
    const doc = await importDocx('Compte rendu');
    const v1 = doc.versions[0]!;
    const same = join(env.root, 'ailleurs', 'meme-version.docx');
    writeFileSync(same, readFileSync(v1.absolutePath));
    chmodSync(v1.absolutePath, 0o644);
    unlinkSync(v1.absolutePath);
    symlinkSync(same, v1.absolutePath);
    expect(await rejection(app.call('documents.pathToOpen', { documentId: doc.item.id, versionId: v1.id }))).toMatchObject({ code: 'NOT_FOUND', message: 'Le fichier de la version 1 est illisible dans l’espace.' });
    expect((await app.call('documents.get', { documentId: doc.item.id })).versions[0]!.intact).toBe(false);
  });

  it('R3 copie saine enregistrée par fichier temporaire puis renommage (Word, LibreOffice) : version créée, aucun faux refus', async () => {
    const doc = await importDocx('Compte rendu');
    const tmp = join(dirname(doc.workingPath!), '~WRL0001.tmp');
    writeDocx(tmp, p('Enregistré par Word'));
    renameSync(tmp, doc.workingPath!);
    expect(await app.call('documents.syncExternal', { documentId: doc.item.id })).toHaveLength(1);
    // Relevé automatique après une seconde sauvegarde par renommage.
    await app.call('documents.list', { projectId });
    writeDocx(tmp, p('Enregistré par LibreOffice'));
    renameSync(tmp, doc.workingPath!);
    expect(await app.call('documents.syncExternal', { projectId, automatic: true })).toHaveLength(1);
    // Import d'une version (conservation avant remplacement) après une sauvegarde par renommage : relevé puis import.
    writeDocx(tmp, p('Troisième sauvegarde'));
    renameSync(tmp, doc.workingPath!);
    const d = await app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: writeDocx(join(env.root, 'N.docx'), p('Nouvelle')) });
    expect(d.versions.map((v) => v.source)).toEqual(['imported', 'external', 'external', 'external', 'imported']);
    expect(versionText(doc.item.id, 4)).toContain('Troisième sauvegarde');
  });

  it.skipIf(flag !== 0)('R4 renommage par l’éditeur pile entre le relevé lstat et l’ouverture (Windows simulé, une fois) : version créée, aucun faux refus', async () => {
    const doc = await importDocx('Compte rendu');
    writeDocx(doc.workingPath!, p('Première sauvegarde'));
    let n = 0;
    NO_FOLLOW_OPEN.beforeOpen = (path) => {
      if (path !== doc.workingPath || n++ > 0) return;
      const tmp = join(dirname(path), '~WRL0002.tmp');
      writeDocx(tmp, p('Sauvegarde pendant le relevé, plus longue de quelques octets'));
      renameSync(tmp, path);
    };
    expect(await app.call('documents.syncExternal', { documentId: doc.item.id })).toHaveLength(1);
    expect(n).toBeGreaterThan(0);
  });

  it.skipIf(linkRefusal !== null || !existsSync('/proc/self/fd'))(`R5 descripteurs : 30 relevés et refus sur une copie-lien ne laissent aucun descripteur ouvert (Linux)${IGNORE}`, async () => {
    const fdCount = (): number => readdirSync('/proc/self/fd').length;
    const doc = await importDocx('Compte rendu');
    unlinkSync(doc.workingPath!);
    symlinkSync(target, doc.workingPath!);
    await app.call('documents.syncExternal', { documentId: doc.item.id }).catch(() => undefined);
    const before = fdCount();
    for (let i = 0; i < 30; i++) {
      await app.call('documents.syncExternal', { documentId: doc.item.id }).catch(() => undefined);
      await app.call('documents.syncExternal', { projectId }).catch(() => undefined);
      await app.call('documents.syncExternal', { projectId, automatic: true });
      await app.call('documents.list', { projectId });
      await app.call('documents.setArchived', { documentId: doc.item.id, archived: true }).catch(() => undefined);
    }
    expect(fdCount() - before).toBeLessThanOrEqual(2);
    expect(fileState(target)).toEqual([targetSha, 0o444]);
    expect(lstatSync(doc.workingPath!).isSymbolicLink()).toBe(true);
  });

  it.skipIf(linkRefusal !== null)(`R6 « Ouvrir » une copie remplacée par un lien : copie recréée (fichier ordinaire, octets de la version), fichier visé intact${IGNORE}`, async () => {
    const doc = await importDocx('Compte rendu');
    unlinkSync(doc.workingPath!);
    symlinkSync(target, doc.workingPath!);
    const opened = await app.call('documents.pathToOpen', { documentId: doc.item.id });
    expect(opened).toMatchObject({ path: doc.workingPath, readOnly: false, protectedView: false });
    expect(lstatSync(doc.workingPath!).isFile()).toBe(true);
    expect(sha256(readFileSync(doc.workingPath!))).toBe(doc.versions[0]!.sha256);
    expect(fileState(target)).toEqual([targetSha, 0o444]);
  });

  it('R7 numéro de nœud différent entre le relevé et le descripteur (FAT32, exFAT) : copie ordinaire relevée, aucun refus', async () => {
    const doc = await importDocx('Compte rendu');
    writeDocx(doc.workingPath!, p('Modifiée sur une clé exFAT'));
    hook.inoShift = true;
    expect(await app.call('documents.syncExternal', { documentId: doc.item.id })).toEqual([{ documentId: doc.item.id, ref: doc.item.ref, version: 2 }]);
    hook.inoShift = false;
    expect(versionText(doc.item.id, 2)).toContain('Modifiée sur une clé exFAT');
  });

  it.skipIf(linkRefusal !== null)(`(F) version cédée gardée sous « recovered » : un lien sans cible à cet emplacement n’est jamais suivi, rien n’est créé hors de l’espace ; la version cède sa place sans être gardée (le point fait foi)${IGNORE}`, async () => {
    const doc = await importDocx('Compte rendu');
    const svc = service() as unknown as {
      docContext(id: string): { project: unknown; item: unknown; details: unknown };
      displaceLocalVersions(project: unknown, item: unknown, details: unknown, fromNumber: number, keepIds: ReadonlySet<string>, cleanup: string[]): void;
    };
    const c = svc.docContext(doc.item.id);
    const recovered = join(dirname(doc.workingPath!), 'recovered');
    mkdirSync(recovered);
    const created = join(env.root, 'ailleurs', 'cree-par-le-lien.docx');
    symlinkSync(created, join(recovered, doc.versions[0]!.fileName));
    const cleanup: string[] = [];
    let error: unknown = null;
    // Comme dans le produit (réception d'une opération) : dans une transaction. Revue des corrections d'ORCH (B1-a) : la
    // réception ne refuse plus (une opération reçue refusée n'est jamais rejouée) ; rien n'est écrit à travers le lien.
    const session = app.requireSession() as unknown as { tx<T>(fn: () => T): T };
    try {
      session.tx(() => svc.displaceLocalVersions(c.project, c.item, c.details, 1, new Set(), cleanup));
    } catch (e) {
      error = e;
    }
    expect(error).toBeNull();
    expect(existsSync(created)).toBe(false);
    expect(lstatSync(join(recovered, doc.versions[0]!.fileName)).isSymbolicLink()).toBe(true);
    expect(cleanup).toEqual([doc.versions[0]!.absolutePath]);
    expect(versionsOf(doc.item.id).map((v) => v.version)).toEqual([]);
  });
});

describe('(G) imports : dossier d’un lot retiré après un échec, sans suivre de lien', () => {
  const SETTINGS = { mapping: ['externalKey', 'title'], externalSource: 'jira' };
  let outside: string;

  beforeEach(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    outside = join(env.root, 'ailleurs');
    mkdirSync(outside);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    env.cleanup();
  });

  /** Lot dont l'écriture échoue après l'enregistrement de son fichier ; `plant(dossier du lot)` pose le lien juste avant. */
  async function failingImport(plant: (batchDir: string) => void): Promise<PosError> {
    const sourcePath = join(env.root, 'tickets.csv');
    writeFileSync(sourcePath, 'Clé;Titre\nPRJ-1;Premier ticket\n', 'utf8');
    const preview = await app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action', settings: SETTINGS });
    const directory = app.requireSession().info.directory;
    vi.spyOn(ImportService.prototype as unknown as { applyBatch: (p: unknown, storedPath: string | null) => void }, 'applyBatch').mockImplementation((_p, storedPath) => {
      plant(dirname(join(directory, storedPath!)));
      throw new PosError('CONFLICT', 'Échec simulé du lot.');
    });
    return rejection(app.call('imports.execute', { target: { projectId }, sourcePath, typeKey: 'action', settings: SETTINGS, fingerprint: preview.fingerprint }));
  }

  it.skipIf(linkRefusal !== null)(`lien de fichier dans le dossier du lot : retiré lui-même, le fichier visé garde sa protection en écriture${IGNORE}`, async () => {
    const file = join(outside, 'protégé.csv');
    writeFileSync(file, 'octets hors de l’espace');
    chmodSync(file, 0o444);
    const before = fileState(file);
    let batchDir = '';
    const e = await failingImport((dir) => {
      batchDir = dir;
      symlinkSync(file, join(dir, 'lien.csv'));
    });
    expect(e).toMatchObject({ code: 'CONFLICT', message: 'Échec simulé du lot.' });
    expect(existsSync(batchDir)).toBe(false);
    expect(fileState(file)).toEqual(before);
  });

  it('dossier du lot remplacé par un lien de dossier (jonction sous Windows) : le lien est retiré lui-même, le dossier visé et ses fichiers restent intacts (contenu et mode)', async () => {
    const moved = join(outside, 'lot-deplace');
    /** Chaque élément du dossier visé (fichier : empreinte et mode ; dossier : mode), puis le mode du dossier lui-même. */
    const tree = (dir: string): unknown[] => [
      ...(readdirSync(dir, { recursive: true }) as string[]).sort().map((f) => (statSync(join(dir, f)).isFile() ? [f, ...fileState(join(dir, f))] : [f, statSync(join(dir, f)).mode & 0o777])),
      ['.', statSync(dir).mode & 0o777],
    ];
    let batchDir = '';
    let before: unknown[] = [];
    let name = '';
    const e = await failingImport((dir) => {
      batchDir = dir;
      renameSync(dir, moved);
      name = readdirSync(moved)[0]!;
      // Un sous-dossier et un second fichier protégé : rien n'y est touché non plus.
      mkdirSync(join(moved, 'annexe'));
      writeFileSync(join(moved, 'annexe', 'note.txt'), 'note hors de l’espace');
      chmodSync(join(moved, 'annexe', 'note.txt'), 0o444);
      before = tree(moved);
      symlinkSync(moved, dir, 'junction');
    });
    expect(e).toMatchObject({ code: 'CONFLICT', message: 'Échec simulé du lot.' });
    expect(fileState(join(moved, name))[1]).toBe(0o444);
    expect(lstatSync(batchDir, { throwIfNoEntry: false })).toBeUndefined();
    expect(tree(moved)).toEqual(before);
  });
});
