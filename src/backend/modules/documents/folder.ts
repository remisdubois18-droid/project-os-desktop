/**
 * « Dossier des documents » de ce poste (P4B, UC-25/27, RC-18) : les fichiers de `files/documents/**` (documents, versions,
 * modèles) peuvent être rangés dans un dossier partagé de l'entreprise au lieu de l'espace. Réglage du **poste** (hors
 * espace, clé = identifiant d'espace : `app/settings.ts`), jamais synchronisé ni sauvegardé avec l'espace. Réunions,
 * imports et enregistrements ne sont pas concernés ; ProjectOS ne synchronise aucun fichier.
 *
 * Règles : un dossier injoignable ne bloque pas l'ouverture de l'espace mais refuse toute écriture de document — jamais
 * repliée dans l'espace local ; la copie vers un nouveau dossier est vérifiée par empreinte et n'écrase rien.
 *
 * Limites : pas de coédition ni de verrou entre postes (deux postes peuvent écrire le même fichier) ; le dossier est
 * sauvegardé par l'entreprise, pas par ProjectOS ; les droits sont ceux du partage ; sous Windows, chemins UNC
 * (`\\serveur\partage`), casse et chemins longs ne sont pas vérifiés ; un partage coupé peut bloquer une écriture
 * synchrone : le délai maximal ne borne que les contrôles asynchrones (`probeFolder`).
 */
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, existsSync, lstatSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import type { DocumentsFolderChange, DocumentsFolderState } from '../../../core/contracts/api/documents';
import type { Db } from '../../db/sqlite';
import { DOCUMENTS_FILES_PREFIX, attachDocumentsFolder, documentsFolderOf, requiredFiles } from '../../workspace/integrity';
import { TEMP_SUFFIX, copyFileAtomic } from '../../util/files';
import { placeReads, type PlaceReads } from '../../util/place';
import { isWithinDirectory } from '../../util/paths';
import { PROJECT_FILES_DIR } from '../../../core/contracts/project-file';
import { UUID_PATTERN } from '../../../core/domain/ids';

/** Délai maximal d'un contrôle asynchrone du dossier (partage coupé ou lent). */
export const PROBE_TIMEOUT_MS = 5000;
/** Un refus récent n'est pas recontrôlé tout de suite : un partage coupé ne bloque pas chaque écriture. */
const REFUSAL_MEMORY_MS = 10_000;
const DOCUMENTS_DIR = 'files/documents';

const lastProbe = new WeakMap<Db, { at: number; reason: string | null }>();

/** Racine des fichiers de documents : le dossier réglé sur ce poste, sinon `files/documents` de l'espace. */
export function documentsRoot(db: Db, workspaceDir: string): string {
  return documentsFolderOf(db) ?? join(workspaceDir, ...DOCUMENTS_DIR.split('/'));
}

/** Chemin absolu d'un chemin relatif à l'espace : fonction unique, dans `workspace/integrity.ts` (partagée avec le module `core`). */
export { resolveDocumentPath } from '../../workspace/integrity';

const unreachable = (folder: string, why: string) => `Le dossier des documents « ${folder} » est injoignable : ${why}`;

/** Contrôle synchrone : existe, est un dossier, inscriptible (fichier témoin retiré aussitôt). `null` si tout va bien. */
export function probeFolderSync(folder: string): string | null {
  try {
    if (!statSync(folder).isDirectory()) return unreachable(folder, 'ce n’est pas un dossier.');
  } catch {
    return unreachable(folder, 'il est introuvable (lecteur réseau déconnecté, dossier déplacé ou supprimé ?).');
  }
  const witness = join(folder, `.projectos-controle-${randomUUID()}${TEMP_SUFFIX}`);
  try {
    writeFileSync(witness, 'controle');
    rmSync(witness, { force: true });
  } catch {
    return unreachable(folder, 'votre compte n’y a pas le droit d’écrire.');
  }
  return null;
}

/** Contrôle asynchrone borné : un partage qui ne répond pas dans `timeoutMs` est déclaré injoignable. */
export async function probeFolder(folder: string, timeoutMs = PROBE_TIMEOUT_MS): Promise<string | null> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<string | null>((done) => {
    timer = setTimeout(() => done(unreachable(folder, `il ne répond pas (plus de ${Math.round(timeoutMs / 1000)} secondes).`)), timeoutMs);
    timer.unref();
  });
  const check = (async (): Promise<string | null> => {
    try {
      if (!(await stat(folder)).isDirectory()) return unreachable(folder, 'ce n’est pas un dossier.');
    } catch {
      return unreachable(folder, 'il est introuvable (lecteur réseau déconnecté, dossier déplacé ou supprimé ?).');
    }
    const witness = join(folder, `.projectos-controle-${randomUUID()}${TEMP_SUFFIX}`);
    try {
      await writeFile(witness, 'controle');
      await rm(witness, { force: true });
    } catch {
      return unreachable(folder, 'votre compte n’y a pas le droit d’écrire.');
    }
    return null;
  })();
  try {
    return await Promise.race([check, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** Mémorise le résultat d'un contrôle du dossier réglé (affichage et refus d'écriture). */
export function rememberProbe(db: Db, reason: string | null): void {
  lastProbe.set(db, { at: Date.now(), reason });
}

/** Contrôle à l'ouverture de l'espace : jamais bloquant, jamais d'erreur ; le résultat sert à l'affichage. */
export async function checkFolderAtOpen(db: Db): Promise<void> {
  const folder = documentsFolderOf(db);
  if (folder === null) return;
  try {
    rememberProbe(db, await probeFolder(folder));
  } catch {
    /* le contrôle est informatif : l'écriture est de toute façon recontrôlée avant d'écrire */
  }
}

/**
 * Garde d'écriture : le dossier réglé doit être joignable et inscriptible **maintenant**. Sinon l'écriture est refusée,
 * jamais repliée dans l'espace local. Sans dossier réglé, rien à contrôler.
 */
export function assertFolderWritable(db: Db): void {
  const folder = documentsFolderOf(db);
  if (folder === null) return;
  const last = lastProbe.get(db);
  let reason: string | null;
  if (last && last.reason !== null && Date.now() - last.at < REFUSAL_MEMORY_MS) reason = last.reason;
  else {
    reason = probeFolderSync(folder);
    rememberProbe(db, reason);
  }
  if (reason !== null) {
    throw new PosError('NOT_FOUND', `${reason} Rien n’a été écrit : les documents ne sont jamais rangés dans l’espace local à la place. Rétablissez l’accès au dossier, ou changez le dossier des documents.`, {
      folderUnreachable: true,
      folder,
    });
  }
}

/** Où chercher un fichier manquant dans un message : l'espace, ou le dossier réglé (dit injoignable si le dernier contrôle l'a constaté). */
export function whereMissing(db: Db): string {
  if (documentsFolderOf(db) === null) return 'dans l’espace';
  return lastProbe.get(db)?.reason ? 'dans le dossier des documents, qui est injoignable' : 'dans le dossier des documents';
}

/** Fichiers de documents rangés dans le dossier réglé (versions de documents et de modèles) : non inclus aux sauvegardes. */
function countInFolder(db: Db): number {
  return new Set(requiredFiles(db).filter((f) => f.path.startsWith(DOCUMENTS_FILES_PREFIX) && f.table.startsWith('document_')).map((f) => f.path)).size;
}

export async function folderState(db: Db, candidate?: string): Promise<DocumentsFolderState> {
  if (candidate !== undefined && !isAbsolute(candidate)) throw new PosError('VALIDATION', 'Indiquez le chemin complet du dossier des documents (par exemple Z:\\Documents ProjectOS).');
  const folder = candidate === undefined ? documentsFolderOf(db) : resolve(candidate);
  if (folder === null) return { folder: null, status: 'none', message: null, notInBackups: 0 };
  const reason = await probeFolder(folder);
  if (candidate === undefined) rememberProbe(db, reason);
  return {
    folder,
    status: reason === null ? 'reachable' : 'unreachable',
    message: reason,
    notInBackups: candidate === undefined ? countInFolder(db) : 0,
  };
}

/* ------------------------------------------------------------------ Changement de dossier */

const isTemporary = (name: string) => name.endsWith(TEMP_SUFFIX) || name.endsWith('.gen') || name.endsWith('.anon') || /^\.(import|releve)-/.test(name);

/** Fichiers ordinaires sous `root` (chemins relatifs en `/`), hors temporaires ; liens et éléments spéciaux ignorés. */
function listFiles(root: string): string[] {
  const out: string[] = [];
  if (!existsSync(root)) return out;
  const walk = (dir: string, rel: string) => {
    for (const name of readdirSync(dir).sort()) {
      if (isTemporary(name)) continue;
      // Dossier réservé aux fichiers du projet (F2) : propre au dossier partagé, il ne se copie ni vers un autre dossier ni dans l'espace.
      if (rel === '' && name === PROJECT_FILES_DIR) continue;
      const path = join(dir, name);
      const st = lstatSync(path);
      if (st.isDirectory()) walk(path, rel ? `${rel}/${name}` : name);
      else if (st.isFile()) out.push(rel ? `${rel}/${name}` : name);
    }
  };
  walk(root, '');
  return out;
}

function hashFile(path: string): Promise<string> {
  return new Promise((done, fail) => {
    const hash = createHash('sha256');
    createReadStream(path)
      .on('data', (chunk) => hash.update(chunk))
      .on('error', fail)
      .on('end', () => done(hash.digest('hex')));
  });
}

const copyFailure = 'Le fichier n’a pas pu être copié vers le nouveau dossier des documents : rien n’a été remplacé.';

/**
 * Réglage d'essai du changement de dossier (D234-CHANGEMENT-DOSSIER, étape b) : un point d'injection, comme `COPY_PLACE` du
 * service. Le produit ne le change jamais et ne lit aucune variable d'environnement. `reads` et `platform` : relevés de la marche
 * de la **nouvelle** racine (la racine en usage se règle par `COPY_PLACE`). Les crochets sont appelés entre un contrôle et un usage.
 */
export interface FolderChangeSettings {
  reads: PlaceReads;
  platform?: NodeJS.Platform | undefined;
  /** Après la marche de l'appelant, juste avant l'appel de la suite commune pour un fichier de l'ancien dossier. */
  beforeSource?: ((source: string) => void) | undefined;
  /** Dans l'usage du descripteur, après le premier verdict, juste avant la copie. */
  beforeCopy?: ((source: string, target: string) => void) | undefined;
  /** Après la copie dans le temporaire, juste avant les contrôles d'avant la publication. */
  beforeRecheck?: ((copy: { size: number; sha256: string; temp: string }, source: string, target: string) => void) | undefined;
  /** Après la création des dossiers de la cible, juste avant la marche d'avant la copie. */
  afterCreate?: ((directory: string) => void) | undefined;
  /** Entre deux fichiers de la phase de copie : chemin du fichier qui suit, dans l'ancien dossier. */
  betweenFiles?: ((next: string) => void) | undefined;
}
export const FOLDER_CHANGE: FolderChangeSettings = { reads: placeReads() };

export interface ChangeFolderInput {
  db: Db;
  workspaceDir: string;
  /** Nouveau dossier (chemin absolu) ou `null` : retour dans l'espace. */
  folder: string | null;
  /** Écrit le réglage du poste (clé = identifiant d'espace) une fois la copie faite et vérifiée. */
  store: (folder: string | null) => void;
}

/**
 * Change le dossier des documents : contrôles, copie vérifiée par empreinte des documents existants (jamais d'écrasement,
 * conflits listés avant toute copie), puis réglage. Les anciens fichiers ne sont pas supprimés (copies inutilisées
 * possibles : limite écrite). Un retour dans l'espace exige que tous les fichiers enregistrés y soient.
 */
export async function changeFolder(input: ChangeFolderInput): Promise<DocumentsFolderChange> {
  const { db, workspaceDir } = input;
  const target = input.folder === null ? null : resolve(input.folder);
  if (target !== null) {
    if (!isAbsolute(input.folder!)) throw new PosError('VALIDATION', 'Indiquez le chemin complet du dossier des documents (par exemple Z:\\Documents ProjectOS).');
    if (isWithinDirectory(workspaceDir, target) || isWithinDirectory(target, workspaceDir)) {
      throw new PosError('VALIDATION', 'Le dossier des documents doit être situé en dehors du dossier de l’espace (et ne pas le contenir). Choisissez un autre dossier.', { path: target });
    }
    const reason = await probeFolder(target);
    if (reason !== null) throw new PosError('VALIDATION', `${reason} Le réglage n’a pas été modifié.`, { folder: target });
  }
  const from = documentsRoot(db, workspaceDir);
  const to = target ?? join(workspaceDir, ...DOCUMENTS_DIR.split('/'));
  const same = resolve(from) === resolve(to);

  let copied = 0;
  let alreadyThere = 0;
  if (!same) {
    // Un dossier partagé ne reçoit que les documents de l'espace : il est vide, ou ne contient que des éléments connus
    // (dossiers des documents et des modèles, dossier réservé aux fichiers du projet), comme celui qu'un autre poste a déjà
    // rempli. Un nom de forme identifiant ne peut être que celui d'un document (le chemin d'une version est contrôlé contre le
    // chemin dérivé) : le dossier d'un document d'un autre poste est connu sans que cet espace le connaisse (F2).
    if (target !== null && existsSync(target)) {
      const known = new Set(['modeles', PROJECT_FILES_DIR, ...db.all<{ id: string }>('SELECT document_id AS id FROM document_details').map((r) => r.id)]);
      // Un nom de forme identifiant n'est celui d'un document que si c'est un vrai dossier (jamais un fichier ni un lien).
      const isDocumentFolder = (name: string): boolean => UUID_PATTERN.test(name) && lstatSync(join(target, name)).isDirectory();
      const foreign = readdirSync(target).filter((name) => !isTemporary(name) && !known.has(name) && !isDocumentFolder(name));
      if (foreign.length > 0) {
        throw new PosError(
          'VALIDATION',
          `Le dossier choisi contient déjà d’autres éléments (par exemple « ${foreign[0]} »). Choisissez un dossier vide, réservé aux documents de ProjectOS. Le réglage n’a pas été modifié.`,
          { foreign: foreign.slice(0, 20) },
        );
      }
    }
    // Plan avant toute copie : un fichier déjà présent à l'identique est laissé, un fichier différent est un conflit.
    const todo: string[] = [];
    const conflicts: string[] = [];
    for (const rel of listFiles(from)) {
      const dst = join(to, ...rel.split('/'));
      if (!existsSync(dst)) todo.push(rel);
      else {
        FOLDER_CHANGE.beforeSource?.(join(from, ...rel.split('/')));
        if ((await hashFile(join(from, ...rel.split('/')))) === (await hashFile(dst))) alreadyThere += 1;
        else conflicts.push(rel);
      }
    }
    if (conflicts.length > 0) {
      throw new PosError(
        'CONFLICT',
        `${conflicts.length} fichier${conflicts.length > 1 ? 's existent déjà' : ' existe déjà'} dans le dossier choisi avec un contenu différent (par exemple « ${conflicts[0]} ») : rien n’a été copié ni écrasé et le réglage n’a pas été modifié.`,
        { conflicts: conflicts.slice(0, 50) },
      );
    }
    for (const rel of todo) {
      const src = join(from, ...rel.split('/'));
      const dst = join(to, ...rel.split('/'));
      FOLDER_CHANGE.betweenFiles?.(src);
      await mkdir(join(dst, '..'), { recursive: true });
      FOLDER_CHANGE.afterCreate?.(join(dst, '..'));
      FOLDER_CHANGE.beforeSource?.(src);
      FOLDER_CHANGE.beforeCopy?.(src, dst);
      const done = await copyFileAtomic(src, dst, {
        failure: copyFailure,
        beforePublish: (copy) => {
          FOLDER_CHANGE.beforeRecheck?.(copy, src, dst);
          return Promise.resolve(true);
        },
      });
      if (done === null || (await hashFile(dst)) !== done.sha256) {
        await rm(dst, { force: true });
        throw new PosError('INTERNAL', `La copie de « ${rel} » ne correspond pas à l’original (support défaillant ?) : elle a été retirée et le réglage n’a pas été modifié.`, { path: rel });
      }
      copied += 1;
    }
  }

  // Fichiers enregistrés (versions de documents et de modèles) qui manquent encore dans la nouvelle racine.
  const wanted = new Set(requiredFiles(db).filter((f) => f.path.startsWith(DOCUMENTS_FILES_PREFIX) && f.table.startsWith('document_')).map((f) => f.path));
  let missing = 0;
  for (const rel of wanted) if (!existsSync(join(to, ...rel.slice(DOCUMENTS_FILES_PREFIX.length).split('/')))) missing += 1;
  if (target === null && missing > 0) {
    throw new PosError(
      'VALIDATION',
      `${missing} fichier${missing > 1 ? 's' : ''} de document ${missing > 1 ? 'sont' : 'est'} introuvable${missing > 1 ? 's' : ''} : l’espace ne pourrait plus s’ouvrir en reprenant les documents dans l’espace. Rétablissez l’accès au dossier actuel pour les rapatrier ; le réglage n’a pas été modifié.`,
      { missing },
    );
  }

  input.store(target);
  attachDocumentsFolder(db, target);
  lastProbe.delete(db);
  const state = await folderState(db);
  return { ...state, copied, alreadyThere, missing };
}
