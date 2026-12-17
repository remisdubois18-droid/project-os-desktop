/**
 * D229-COPIES-SANS-LIEN (UC-26, UC-42) — décision du propriétaire du 2026-11-15 sur le point 8 de
 * `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md`, option (a) : aucune copie de travail n'est lue ni rendue inscriptible à
 * travers un lien, quel que soit son format. Relance 1, décisions d'ORCH (A) à (H).
 *
 * Défaut reproduit (revue d'ORCH, vérifié sous Linux avec un DOCX) : la copie de travail d'un document remplacée par un
 * lien vers un autre fichier était lue à travers le lien par le relevé des modifications : `documents.syncExternal`
 * créait une version 2 « external » avec l'empreinte du fichier visé ; « Ouvrir » rendait le chemin du lien (le fichier
 * visé s'ouvrait dans l'éditeur) ; le remplacement de la copie faisait `chmod` à travers le lien.
 *
 * Après le correctif (lien relevé sans le suivre, `lstat` de chaque élément sous la racine des documents) :
 * - (A) relevé demandé (« Relire », « Vérifier les fichiers modifiés ») et conservation avant remplacement ou gel (import
 *   d'une version, archivage) : refus CONFLICT, même forme que le refus OneNote d'origine (« La copie OneNote n'a pas pu
 *   être lue (ELOOP)… »), avec un libellé neutre qui dit quoi faire ; le relevé d'un projet liste le document dans
 *   « refused » et relève les autres. Relevé automatique (retour dans l'application) : copie passée sans version, comme
 *   une copie verrouillée, empreinte mémorisée comprise (H).
 * - (B) ouverture : le lien lui-même est retiré (jamais le fichier visé), la copie est recréée depuis la dernière version,
 *   le chemin rendu est celui de la copie recréée ; le bandeau « supprimée du disque… recréée à la prochaine ouverture »
 *   (copie montrée `missing`) devient vrai, sans nouveau texte.
 * - (C) lien (ou jonction) à la place du dossier du document : mêmes refus, passage en relevé automatique. Ouverture
 *   (relance 2, décision (3) d'ORCH) : la dernière version n'est joignable qu'à travers ce lien ; le retirer rendrait
 *   toutes les versions introuvables. L'ouverture est donc refusée, le lien n'est pas retiré et rien n'est changé dans
 *   le dossier visé (« Le dossier de ce document a été remplacé par un lien… »).
 * - Course : un lien posé entre le contrôle de la copie et sa copie en version est passé comme une copie verrouillée
 *   (règle de l'essai (c2) T3a-f de `documents-one-gros.test.ts`), puis refusé au relevé suivant.
 * Le fichier (ou le dossier) visé n'est jamais modifié et garde sa protection en écriture.
 *
 * Chaque essai est joué deux fois : avec le drapeau `O_NOFOLLOW` de ce poste, puis en Windows simulé par l'objet de réglage
 * des essais (`NO_FOLLOW_OPEN.flag = 0`, `bounded-file.ts`), sans aucune variable d'environnement. Les ouvertures de la
 * copie sont relevées par un enrobage de `openSync` (`node:fs` doublé, convention de `documents-copie-illisible.test.ts`).
 * Sous Windows sans le droit de créer un lien symbolique de fichier (EPERM : ni mode développeur, ni administrateur), les
 * essais qui en posent un s'ignorent et le disent (même sonde que `documents-one-gros.test.ts`) ; le lien de dossier est
 * une jonction (`symlinkSync(…, 'junction')`), qui ne demande aucun droit. Modes attendus : 0o444 pour un fichier en
 * lecture seule sur toutes les plates-formes.
 */
import { chmodSync, constants, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, renameSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';
import type { PosError } from '../../src/core/contracts/errors';
import { DIGEST_REUSE } from '../../src/backend/modules/documents/service-support';
import { DocumentService } from '../../src/backend/modules/documents/service';
import { NO_FOLLOW_OPEN } from '../../src/backend/util/bounded-file';
import { TEMP_SUFFIX } from '../../src/backend/util/files';
import { sha256 } from '../../src/backend/util/hash';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

/** Enrobage de `openSync` : chaque ouverture d'un chemin donné est d'abord montrée à `onOpen` (relevé ou échange). */
const hook = vi.hoisted(() => ({ onOpen: null as null | ((path: string, flags: unknown) => void) }));

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  const openSync = ((path: Parameters<typeof actual.openSync>[0], ...rest: unknown[]) => {
    if (typeof path === 'string') hook.onOpen?.(path, rest[0]);
    return (actual.openSync as (...a: unknown[]) => number)(path, ...rest);
  }) as typeof actual.openSync;
  return { ...actual, openSync, default: { ...actual, openSync } };
});

/** Drapeau réel de ce poste (0 sous Windows) ; rétabli après chaque essai. */
const REAL_FLAG = (constants.O_NOFOLLOW as number | undefined) ?? 0;
const PLATFORMS: [string, number][] = [
  [REAL_FLAG !== 0 ? 'avec O_NOFOLLOW (Linux, macOS)' : 'drapeau de ce poste (Windows : O_NOFOLLOW absent)', REAL_FLAG],
  ['Windows simulé (NO_FOLLOW_OPEN.flag = 0)', 0],
];

/** Refus d'un relevé demandé, copie de travail remplacée par un lien (libellé neutre, décision (A) d'ORCH), mot pour mot. */
const LINK_REFUSAL = 'La copie de travail n’a pas pu être lue (ELOOP) : un lien a pris sa place. Ouvrez le document pour recréer la copie depuis sa dernière version, puis réessayez. Aucune version n’a été créée.';
/** Ouverture refusée, dossier du document remplacé par un lien (relance 2, décision (3) d'ORCH), mot pour mot. */
const FOLDER_OPEN_REFUSAL = 'Le dossier de ce document a été remplacé par un lien : Project OS ne le suit pas et n’y a rien changé. Remettez le dossier du document à sa place, puis réessayez.';
const OLD = new Date('2026-03-04T05:06:07.890Z');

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
    rmSync(dir, { recursive: true, force: true });
  }
})();
const IGNORE = linkRefusal ? ` — ignoré : ce poste refuse de créer un lien symbolique (${linkRefusal})` : '';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let workspace: string;
/** Fichier visé par le lien : hors de l'espace, protégé en écriture, d'autres octets que toute version. */
let target: string;
let targetSha: string;
/** Ouvertures de la copie de travail relevées (drapeaux), depuis `watch`. */
let opens: unknown[];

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

/** Relève les ouvertures de `path` (ou des chemins qu'il admet) ; `act(n)` est appelé avant la n-ième, avant que le système ne l'ouvre. */
function watch(path: string | ((p: string) => boolean), act?: (n: number) => void): void {
  opens = [];
  hook.onOpen = (p, flags) => {
    if (typeof path === 'string' ? p !== path : !path(p)) return;
    opens.push(flags);
    act?.(opens.length);
  };
}

/** Remplace la copie de travail par un lien vers `target`. */
function linkInPlace(path: string): void {
  rmSync(path);
  symlinkSync(target, path);
}

/** Restes d'une copie en flux ou d'une écriture atomique dans l'espace. */
function leftovers(): string[] {
  return (readdirSync(workspace, { recursive: true }) as string[]).filter((f) => f.endsWith(TEMP_SUFFIX) || f.includes('.releve-'));
}

const versionsOf = async (documentId: string) => (await app.call('documents.get', { documentId })).versions.map((v) => [v.version, v.source]);

/** La copie est toujours le lien, le fichier visé intact et protégé, aucune version de plus ; la copie est montrée absente. */
async function untouched(doc: DocumentDetail): Promise<void> {
  hook.onOpen = null;
  expect(lstatSync(doc.workingPath!).isSymbolicLink()).toBe(true);
  expect(readlinkSync(doc.workingPath!)).toBe(target);
  expect(sha256(readFileSync(target))).toBe(targetSha);
  expect(statSync(target).mode & 0o777).toBe(0o444);
  const after = await app.call('documents.get', { documentId: doc.item.id });
  expect(after.versions.map((v) => [v.version, v.source])).toEqual([[1, 'imported']]);
  expect(after.versions.some((v) => v.sha256 === targetSha)).toBe(false);
  // Bandeau « La copie de travail a été supprimée du disque : elle sera recréée… à la prochaine ouverture ».
  expect(after.workingCopy).toBe('missing');
  expect(leftovers()).toEqual([]);
}

describe.each(PLATFORMS)('copie de travail remplacée par un lien — %s', (_label, flag) => {
  beforeEach(async () => {
    NO_FOLLOW_OPEN.flag = flag;
    hook.onOpen = null;
    env = testEnv();
    app = env.makeApp();
    workspace = join(env.workspacesDir, 'ws');
    await app.call('workspace.create', { directory: workspace, name: 'WS' });
    await app.call('methods.importDefinition', { definition: noteMethod() });
    projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
    mkdirSync(join(env.root, 'ailleurs'));
    target = writeDocx(join(env.root, 'ailleurs', 'Autre document.docx'), undefined, 'Contenu d’un autre fichier, hors de l’espace');
    utimesSync(target, OLD, OLD);
    chmodSync(target, 0o444);
    targetSha = sha256(readFileSync(target));
  });
  afterEach(() => {
    hook.onOpen = null;
    NO_FOLLOW_OPEN.flag = REAL_FLAG;
    delete NO_FOLLOW_OPEN.beforeOpen;
    DIGEST_REUSE.recentChangeMs = 10_000;
    env.cleanup();
  });

  it.skipIf(linkRefusal !== null)(`(A) « Relire » : refus CONFLICT (ELOOP) qui dit quoi faire, aucune version, la copie n’est jamais ouverte${IGNORE}`, async () => {
    const doc = await importDocx('Compte rendu');
    linkInPlace(doc.workingPath!);
    watch(doc.workingPath!);
    expect(await rejection(app.call('documents.syncExternal', { documentId: doc.item.id }))).toMatchObject({ code: 'CONFLICT', message: LINK_REFUSAL, details: { systemCode: 'ELOOP' } });
    expect(opens).toEqual([]);
    await untouched(doc);
  });

  it.skipIf(linkRefusal !== null)(`(A) « Vérifier les fichiers modifiés » : document listé dans « refused », l’autre document relevé${IGNORE}`, async () => {
    const a = await importDocx('A');
    const doc = await importDocx('Compte rendu');
    writeDocx(a.workingPath!, undefined, 'En-tête modifié dans l’éditeur');
    linkInPlace(doc.workingPath!);
    watch(doc.workingPath!);
    const e = await rejection(app.call('documents.syncExternal', { projectId }));
    expect(e).toMatchObject({ code: 'CONFLICT', details: { refused: [{ code: 'CONFLICT', documentId: doc.item.id }], recorded: [{ ref: a.item.ref, version: 2 }] } });
    expect(e.message).toBe(`Un document n’a pas été relevé — ${doc.item.ref} « Compte rendu » : ${LINK_REFUSAL} Modifications enregistrées pour les autres documents : ${a.item.ref} (version 2).`);
    expect(opens).toEqual([]);
    expect(await versionsOf(a.item.id)).toEqual([[1, 'imported'], [2, 'external']]);
    await untouched(doc);
  });

  it.skipIf(linkRefusal !== null)(`(A) relevé automatique (retour dans l’application) : copie passée sans version ni refus${IGNORE}`, async () => {
    const doc = await importDocx('Compte rendu');
    // L'onglet « Documents » liste d'abord (empreintes de l'affichage), puis relève au montage et à chaque retour.
    await app.call('documents.list', { projectId });
    linkInPlace(doc.workingPath!);
    watch(doc.workingPath!);
    expect(await app.call('documents.syncExternal', { projectId, automatic: true })).toEqual([]);
    expect(await app.call('documents.syncExternal', { projectId, automatic: true })).toEqual([]);
    expect(opens).toEqual([]);
    await untouched(doc);
  });

  it.skipIf(linkRefusal !== null)(`(H) relevé automatique avec l’empreinte mémorisée de l’ancienne copie : passé, jamais lu à travers le lien${IGNORE}`, async () => {
    DIGEST_REUSE.recentChangeMs = 0;
    const doc = await importDocx('Compte rendu');
    // Dates anciennes avant la liste : l'empreinte de la copie est mémorisée sous son identité (relevé automatique admis).
    utimesSync(doc.workingPath!, OLD, OLD);
    await new Promise((r) => setTimeout(r, 40));
    await app.call('documents.list', { projectId });
    expect((service() as unknown as { digests: Map<string, unknown> }).digests.has(doc.workingPath!)).toBe(true);
    linkInPlace(doc.workingPath!);
    watch(doc.workingPath!);
    expect(await app.call('documents.syncExternal', { projectId, automatic: true })).toEqual([]);
    expect(opens).toEqual([]);
    await untouched(doc);
  });

  it.skipIf(linkRefusal !== null)(`(A) import d’une version et archivage (conservation avant remplacement ou gel) : même refus, rien remplacé ni figé${IGNORE}`, async () => {
    const doc = await importDocx('Compte rendu');
    linkInPlace(doc.workingPath!);
    watch(doc.workingPath!);
    const source = writeDocx(join(env.root, 'Nouvelle version.docx'), undefined, 'Nouvelle version importée');
    expect(await rejection(app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: source }))).toMatchObject({ code: 'CONFLICT', message: LINK_REFUSAL });
    expect(await rejection(app.call('documents.setArchived', { documentId: doc.item.id, archived: true }))).toMatchObject({ code: 'CONFLICT', message: LINK_REFUSAL });
    expect(opens).toEqual([]);
    expect((await app.call('documents.get', { documentId: doc.item.id })).archived).toBe(false);
    await untouched(doc);
  });

  it.skipIf(linkRefusal !== null)(`lien posé entre le contrôle de la copie modifiée et sa copie en version : passé comme une copie verrouillée, aucune version tirée du fichier visé ; refusé au relevé suivant${IGNORE}`, async () => {
    const doc = await importDocx('Compte rendu');
    writeDocx(doc.workingPath!, undefined, 'En-tête modifié dans l’éditeur');
    // Première ouverture : le contrôle (copie ordinaire, modifiée) ; la deuxième, la copie en version, trouve le lien.
    // Règle de la course, celle de l'essai (c2) T3a-f de `documents-one-gros.test.ts` : copie passée, relevée une fois
    // lisible ; le relevé suivant voit le lien et le refuse.
    watch(doc.workingPath!, (n) => {
      if (n === 2) linkInPlace(doc.workingPath!);
    });
    expect(await app.call('documents.syncExternal', { documentId: doc.item.id })).toEqual([]);
    expect(opens).toHaveLength(2);
    if (flag !== 0) for (const f of opens) expect(typeof f === 'number' && (f & flag) !== 0).toBe(true);
    expect(await rejection(app.call('documents.syncExternal', { documentId: doc.item.id }))).toMatchObject({ code: 'CONFLICT', message: LINK_REFUSAL });
    expect(opens).toHaveLength(2);
    await untouched(doc);
  });

  it.skipIf(linkRefusal !== null)(`lien posé entre le relevé et le remplacement de la copie (import d’une version) : refus, protection du fichier visé gardée${IGNORE}`, async () => {
    const doc = await importDocx('Compte rendu');
    // La copie est intacte (relevé sans version) ; le lien prend sa place quand l'écriture de la nouvelle copie commence
    // (temporaire propre à l'appel, à côté de la copie : `<copie>.<aléa>.project-os-tmp`).
    watch((p) => p.startsWith(`${doc.workingPath!}.`) && p.endsWith(TEMP_SUFFIX), () => linkInPlace(doc.workingPath!));
    const source = writeDocx(join(env.root, 'Nouvelle version.docx'), undefined, 'Nouvelle version importée');
    const e = await rejection(app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: source }));
    expect(opens).toHaveLength(1);
    expect(e).toMatchObject({ code: 'VALIDATION', message: `Un lien a pris la place du fichier « ${basename(doc.workingPath!)} » : Project OS ne le suit pas, ne change pas les droits du fichier visé et n’a rien remplacé. Remettez à cet emplacement le fichier lui-même, puis réessayez.` });
    await untouched(doc);
  });

  it.skipIf(linkRefusal !== null)(`(B) ouverture : le lien lui-même est retiré, la copie recréée depuis la dernière version, le fichier visé intact${IGNORE}`, async () => {
    const doc = await importDocx('Compte rendu');
    const version = doc.versions[0]!;
    linkInPlace(doc.workingPath!);
    const targetMode = statSync(target).mode & 0o777;
    expect((await app.call('documents.get', { documentId: doc.item.id })).workingCopy).toBe('missing');
    expect(await app.call('documents.pathToOpen', { documentId: doc.item.id })).toEqual({ path: doc.workingPath, readOnly: false, protectedView: false, activeContent: [] });
    const st = lstatSync(doc.workingPath!);
    expect(st.isSymbolicLink()).toBe(false);
    expect(st.isFile()).toBe(true);
    expect(sha256(readFileSync(doc.workingPath!))).toBe(version.sha256);
    expect(sha256(readFileSync(target))).toBe(targetSha);
    expect(statSync(target).mode & 0o777).toBe(targetMode);
    const after = await app.call('documents.get', { documentId: doc.item.id });
    expect(after.workingCopy).toBe('unchanged');
    expect(after.versions.map((v) => [v.version, v.source])).toEqual([[1, 'imported']]);
    // Relevé suivant : copie intacte, aucune version, aucun refus.
    expect(await app.call('documents.syncExternal', { documentId: doc.item.id })).toEqual([]);
    expect(leftovers()).toEqual([]);
  });
});

describe.each(PLATFORMS)('dossier du document remplacé par un lien de dossier (jonction sous Windows) — %s', (_label, flag) => {
  /** Dossier visé par le lien : hors de l'espace, avec les fichiers du document (versions en lecture seule) et une copie d'autres octets. */
  let outside: string;
  let outsideCopySha: string;
  let snapshot: [string, string, number][];

  const listing = (dir: string): [string, string, number][] =>
    (readdirSync(dir, { recursive: true }) as string[])
      .filter((f) => statSync(join(dir, f)).isFile())
      .sort()
      .map((f) => [f, sha256(readFileSync(join(dir, f))), statSync(join(dir, f)).mode & 0o777]);

  /** Déplace le dossier du document hors de l'espace, y change la copie, et pose un lien de dossier à sa place. */
  function linkFolder(doc: DocumentDetail): string {
    const docDir = dirname(doc.workingPath!);
    renameSync(docDir, outside);
    writeDocx(join(outside, basename(doc.workingPath!)), undefined, 'Copie d’un autre dossier, hors de l’espace');
    outsideCopySha = sha256(readFileSync(join(outside, basename(doc.workingPath!))));
    symlinkSync(outside, docDir, 'junction');
    snapshot = listing(outside);
    return docDir;
  }

  async function folderUntouched(doc: DocumentDetail): Promise<void> {
    hook.onOpen = null;
    expect(listing(outside)).toEqual(snapshot);
    const after = await app.call('documents.get', { documentId: doc.item.id });
    expect(after.versions.map((v) => [v.version, v.source])).toEqual([[1, 'imported']]);
    expect(after.versions.some((v) => v.sha256 === outsideCopySha)).toBe(false);
    expect(after.workingCopy).toBe('missing');
  }

  beforeEach(async () => {
    NO_FOLLOW_OPEN.flag = flag;
    hook.onOpen = null;
    env = testEnv();
    app = env.makeApp();
    workspace = join(env.workspacesDir, 'ws');
    await app.call('workspace.create', { directory: workspace, name: 'WS' });
    await app.call('methods.importDefinition', { definition: noteMethod() });
    projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
    outside = join(env.root, 'dossier-ailleurs');
  });
  afterEach(() => {
    hook.onOpen = null;
    NO_FOLLOW_OPEN.flag = REAL_FLAG;
    env.cleanup();
  });

  it('(C) « Relire », « Vérifier les fichiers modifiés », import d’une version : même refus ; relevé automatique : passé ; rien lu du dossier visé', async () => {
    const doc = await importDocx('Compte rendu');
    linkFolder(doc);
    // Copie de travail, par le lien ou dans le dossier visé : jamais ouverte (les fichiers des versions, relus et
    // contrôlés par leur empreinte à l'affichage, ne sont pas l'objet de cet essai).
    watch((p) => p === doc.workingPath || p === join(outside, basename(doc.workingPath!)));
    expect(await rejection(app.call('documents.syncExternal', { documentId: doc.item.id }))).toMatchObject({ code: 'CONFLICT', message: LINK_REFUSAL });
    const e = await rejection(app.call('documents.syncExternal', { projectId }));
    expect(e).toMatchObject({ code: 'CONFLICT', details: { refused: [{ code: 'CONFLICT', documentId: doc.item.id }], recorded: [] } });
    expect(e.message).toBe(`Un document n’a pas été relevé — ${doc.item.ref} « Compte rendu » : ${LINK_REFUSAL}`);
    expect(await app.call('documents.syncExternal', { projectId, automatic: true })).toEqual([]);
    const source = writeDocx(join(env.root, 'Nouvelle version.docx'), undefined, 'Nouvelle version importée');
    expect(await rejection(app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: source }))).toMatchObject({ code: 'CONFLICT', message: LINK_REFUSAL });
    expect(opens).toEqual([]);
    await folderUntouched(doc);
  });

  it('(C) ouverture : refusée sans retirer le lien de dossier (les versions sont derrière lui) ; rien n’est changé dans le dossier visé', async () => {
    const doc = await importDocx('Compte rendu');
    const docDir = linkFolder(doc);
    // Limite dite (relance 2) : le bandeau de la copie montrée absente (« recréée à la prochaine ouverture ») est alors
    // inexact ; aucun état d'écran neuf dans cette tranche.
    expect((await app.call('documents.get', { documentId: doc.item.id })).workingCopy).toBe('missing');
    watch((p) => p === doc.workingPath || p.startsWith(`${outside}${sep}`));
    expect(await rejection(app.call('documents.pathToOpen', { documentId: doc.item.id }))).toMatchObject({ code: 'CONFLICT', message: FOLDER_OPEN_REFUSAL });
    expect(opens).toEqual([]);
    expect(lstatSync(docDir).isSymbolicLink()).toBe(true);
    // Deuxième ouverture : même refus, toujours rien retiré.
    expect(await rejection(app.call('documents.pathToOpen', { documentId: doc.item.id }))).toMatchObject({ code: 'CONFLICT', message: FOLDER_OPEN_REFUSAL });
    expect(lstatSync(docDir).isSymbolicLink()).toBe(true);
    await folderUntouched(doc);
  });
});
