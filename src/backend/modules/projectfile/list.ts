/**
 * Liste des fichiers du projet du dossier partagé (F2, UC-42 partiel) : **les en-têtes seulement** (les 64 premiers Kio de
 * chaque fichier), jamais le corps. Le dossier est une entrée hostile : toute personne qui y écrit peut y préparer un nom, un
 * lien, un tube ou un fichier truqué. Règles : parcours itératif asynchrone et borné en entrées (`LIST_MAX_ENTRIES`), noms
 * portables seulement, fichiers ordinaires seulement (jamais un lien, un dossier ni un tube), ouverture non bloquante, en-tête
 * borné, 200 fichiers lus au plus (les plus récents), délai total (`LIST_TIMEOUT_MS`) ; un dossier qui ne répond pas est dit
 * **injoignable**, jamais vide ; un dossier trop rempli est dit **trop rempli**. Aucune écriture, aucun témoin, aucun programme.
 * Chaque en-tête est lu par l'ouverture sûre de l'aperçu (`read.ts` `openRegularFile`, D-227 point 2) : le fichier lui-même
 * (dernier élément du chemin) n'est pas lu à travers un lien, sur toutes les plates-formes, **sauf sous Windows** un échange,
 * entre le relevé et l'ouverture, vers une cible de même taille et de même date (risque résiduel ratifié, D-227 point 1).
 * Dossiers du chemin (D229-DOSSIER-RESERVE, décision du propriétaire sur D-226 point 7, option (a)) : l'identité du dossier
 * réservé (pas un lien, volume, numéro de fichier ; règle dans `shared.ts` `sameReserved`) est relevée au contrôle
 * (`inspectReserved`), puis de nouveau **après** la lecture des en-têtes (`reservedChanged`) : remplacé entre-temps par un lien
 * de dossier (jonction sous Windows), un fichier ou un autre dossier, déplacé ou retiré — ou le dossier partagé lui-même
 * remplacé —, le dossier est dit **injoignable** et aucune entrée n'est rendue ; une jonction que Node suit (cible qui n'est
 * pas une lettre de lecteur, sous Windows) est vue au contrôle par la place du dossier (`atItsPlace`). Risque restant, ratifié par le propriétaire :
 * un échange suivi d'une remise en place du même dossier pendant la lecture n'est pas vu (Node n'offre pas `openat`). Les
 * bornes, le lecteur d'en-tête, ses crochets (`noFollow`, `beforeOpen`) et les relevés du dossier réservé (`reservedIo`)
 * sont injectés par les essais, jamais lus d'une variable d'environnement.
 */
import { lstat, opendir } from 'node:fs/promises';
import { basename, join } from 'node:path';
import type { ProjectFileList, ProjectFileListEntry } from '../../../core/contracts/api/projectfile';
import { LIST_MAX_ENTRIES, LIST_MAX_FILES, LIST_TIMEOUT_MS, PROJECT_FILE_EXTENSION, PROJECT_FILE_LIMITS } from '../../../core/contracts/project-file';
import { isProgramFile } from '../../../core/documents/program-files';
import { displayText, isListableName, listEntryState, listFailureState, migrationSides, parseProjectFileHeader } from '../../../core/domain/project-file';
import type { Actor } from '../../../core/contracts/entities';
import type { WorkspaceSession } from '../../workspace/session';
import { inspectReserved, reservedChanged, type ReservedIo } from './shared';
import { relayInspection } from './relay';
import { makeJudge, signatureView } from './judge';
import { openRegularFile, type OpenInternals, type OpenRefusal } from './read';
import type { SecretStore } from '../../app/secrets';

export interface HeaderRead {
  /** Taille du fichier relevée sur le descripteur ouvert. */
  size: number;
  /** Au plus `headerBytes + 1` premiers octets. */
  bytes: Uint8Array;
}

/** Entrée qui n'est pas (ou plus) un fichier ordinaire au moment de l'ouverture : ignorée et comptée. */
export class NotRegularFile extends Error {}

export interface ListInternals {
  maxEntries?: number;
  maxFiles?: number;
  timeoutMs?: number;
  /** Lecteur d'en-tête (ouverture sûre, contrôle du type sur le descripteur, lecture bornée) ; remplace `readHeaderOf`. */
  readHeader?: (path: string) => Promise<HeaderRead>;
  /** Lecteur par défaut : drapeau d'ouverture « ne pas suivre de lien » ; 0 joue sous Linux le cas de Windows, où `O_NOFOLLOW` n'existe pas. */
  noFollow?: number;
  /** Lecteur par défaut : appelé entre le relevé (`lstat`) et l'ouverture de `path` (essai d'un échange dans l'intervalle). */
  beforeOpen?: (path: string) => void;
  /** Profil de ce poste : sans lui, aucune offre n'est dite « pour vous » (l'adressage se juge sur lui). */
  profile?: Actor;
  /** Coffre du poste (vue du module), lu **sans rien créer ni déverrouiller** : sert à reconnaître les fichiers de ce poste. Absent : aucun fichier n'est dit « de ce poste » (échec sûr). */
  secrets?: SecretStore;
  /** Relevés du dossier réservé (essais seulement) : jouent un volume sans numéro de fichier, sans date de création, ou dont le chemin réel ne se relève pas. */
  reservedIo?: ReservedIo;
}

/**
 * Refus de l'ouverture sûre, vu de la liste : une erreur du système passe telle quelle (droits refusés : entrée
 * « illisible » ; disparu, ou lien refusé à l'ouverture par `O_NOFOLLOW` : ignorée) ; ce qui n'est pas (ou plus) un fichier
 * ordinaire, ou qui a changé entre le relevé et le descripteur, est **ignoré et compté** (`NotRegularFile`), jamais lu.
 */
const asListRefusal = (refusal: OpenRefusal): unknown => (refusal.kind === 'failed' ? refusal.cause : new NotRegularFile());

/**
 * En-tête d'une entrée, lu par la **même ouverture sûre que l'aperçu** (`read.ts` `openRegularFile`, D-227 point 2) : relevé
 * sans suivre de lien, ouverture non bloquante (un tube nommé sans écrivain ne gèle rien), type sur le descripteur ; sous
 * Windows (`O_NOFOLLOW` absent), recoupement du descripteur avec le relevé — un fichier remplacé par un lien entre le
 * parcours et l'ouverture ne fait pas lister l'en-tête de la cible, **sauf** le risque résiduel ratifié (D-227 point 1) : un
 * échange vers une cible de même taille et de même date passe. Seul le dernier élément de `path` est gardé (un dossier du
 * chemin remplacé par un lien est traversé ici ; la liste le voit ensuite par le recoupement du dossier réservé, voir l'en-tête
 * du module). Taille relevée sur le descripteur, 64 Kio + 1 lus au plus.
 * @param internals essais seulement : `noFollow` (0 joue Windows sous Linux) et `beforeOpen` (échange dans l'intervalle)
 */
export async function readHeaderOf(path: string, internals: OpenInternals = {}): Promise<HeaderRead> {
  const { handle, st } = await openRegularFile(path, internals, asListRefusal);
  try {
    const buffer = Buffer.alloc(Math.min(st.size, PROJECT_FILE_LIMITS.headerBytes + 1));
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    return { size: st.size, bytes: buffer.subarray(0, bytesRead) };
  } finally {
    await handle.close();
  }
}

/** L'offre d'une entrée, vue de ce poste (l'en-tête n'est pas couvert par le code de contrôle : indication, recoupée à l'aperçu). */
function relayOfSummary(session: WorkspaceSession, h: Parameters<typeof relayInspection>[1], profile: Actor | undefined): ProjectFileListEntry['summary'] extends infer S ? (S extends { relay: infer R } ? R : never) : never {
  const r = relayInspection(session, h, profile ?? { id: '', name: '' });
  return r.offer === null ? null : { ...r.offer, addressedToMe: profile ? r.addressedToMe : false, alreadyTaken: r.alreadyTaken, motiveRequired: r.motiveRequired };
}

const EMPTY = { entries: [], ignored: 0, truncatedList: 0, tooManyEntries: false } as const;

const mapLimited = async <T, R>(items: readonly T[], width: number, work: (item: T) => Promise<R>): Promise<R[]> => {
  const out: R[] = new Array(items.length);
  let next = 0;
  const lane = async (): Promise<void> => {
    for (let i = next++; i < items.length; i = next++) out[i] = await work(items[i]!);
  };
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, lane));
  return out;
};

export async function listProjectFiles(session: WorkspaceSession, internals: ListInternals = {}): Promise<ProjectFileList> {
  const maxEntries = internals.maxEntries ?? LIST_MAX_ENTRIES;
  const maxFiles = internals.maxFiles ?? LIST_MAX_FILES;
  const timeoutMs = internals.timeoutMs ?? LIST_TIMEOUT_MS;
  const { noFollow, beforeOpen } = internals;
  const readHeader = internals.readHeader ?? ((path: string) => readHeaderOf(path, { noFollow, beforeOpen: beforeOpen && (() => beforeOpen(path)) }));
  // L'état de signature se juge sur l'en-tête seul : jamais un corps lu pour la liste, jamais de clé créée ni de déverrouillage.
  const judge = makeJudge(session, internals.secrets);

  const state = await inspectReserved(session.db, internals.reservedIo);
  if (state.kind === 'none') return { folder: { state: 'none', path: null, message: null }, ...EMPTY, entries: [] };
  if (state.kind === 'unreachable') return { folder: { state: 'unreachable', path: state.path, message: state.message }, ...EMPTY, entries: [] };
  if (state.kind === 'absent') return { folder: { state: 'ready', path: state.path, message: null }, ...EMPTY, entries: [] };

  const mine = session.db.all<{ id: string }>('SELECT id FROM _migrations').map((m) => m.id);
  const stopped = { value: false };

  const scan = async (): Promise<ProjectFileList> => {
    let ignored = 0;
    let examined = 0;
    let tooMany = false;
    const candidates: string[] = [];
    const dir = await opendir(state.path);
    try {
      for await (const d of dir) {
        if (stopped.value) break;
        if (++examined > maxEntries) {
          tooMany = true;
          break;
        }
        const name = d.name;
        const stem = name.slice(0, -PROJECT_FILE_EXTENSION.length);
        if (!isListableName(name) || isProgramFile(stem)) {
          ignored++;
          continue;
        }
        if (d.isFile()) candidates.push(name);
        else if (d.isDirectory() || d.isSymbolicLink() || d.isFIFO() || d.isSocket() || d.isCharacterDevice() || d.isBlockDevice()) ignored++;
        else candidates.push(name); // type que le système de fichiers ne donne pas : relevé ci-dessous
      }
    } finally {
      await dir.close().catch(() => undefined);
    }

    // Date de modification et type de chaque candidat (sans suivre de lien), puis les plus récents d'abord.
    const stats = await mapLimited(candidates, 32, async (name) => {
      try {
        const st = await lstat(join(state.path, name));
        return st.isFile() ? { name, mtimeMs: st.mtimeMs } : null;
      } catch {
        return null;
      }
    });
    const files = stats.filter((s): s is { name: string; mtimeMs: number } => s !== null);
    ignored += stats.length - files.length;
    files.sort((a, b) => b.mtimeMs - a.mtimeMs || a.name.localeCompare(b.name));
    const chosen = files.slice(0, maxFiles);
    const truncatedList = files.length - chosen.length;

    const read = await mapLimited(chosen, 8, async (f): Promise<ProjectFileListEntry | 'ignored'> => {
      if (stopped.value) return 'ignored';
      const path = join(state.path, f.name);
      const base = { path, fileName: basename(path), modifiedAt: new Date(f.mtimeMs).toISOString() };
      let head: HeaderRead;
      try {
        head = await readHeader(path);
      } catch (e) {
        const code = (e as NodeJS.ErrnoException).code;
        if (code === 'EACCES' || code === 'EPERM') return { ...base, size: 0, status: 'unreadable', signature: null, compat: null, alreadyHere: false, summary: null };
        return 'ignored'; // disparu, devenu un lien ou un tube entre-temps
      }
      if (head.size > PROJECT_FILE_LIMITS.fileBytes) return { ...base, size: head.size, status: 'too-big', signature: null, compat: null, alreadyHere: false, summary: null };
      const parsed = parseProjectFileHeader(head.bytes);
      if (!parsed.ok) return { ...base, size: head.size, status: listFailureState(parsed.reason), signature: null, compat: null, alreadyHere: false, summary: null };
      const h = parsed.header;
      return {
        ...base,
        size: head.size,
        status: listEntryState(parsed.headerBytes, h, head.size),
        signature: signatureView(judge(h), h),
        compat: migrationSides(mine, h.schema.migrations),
        alreadyHere: !!session.db.get('SELECT 1 AS x FROM projects WHERE id = ?', h.project.id),
        summary: {
          projectId: displayText(h.project.id),
          name: displayText(h.project.name),
          code: displayText(h.project.code),
          status: displayText(h.project.status),
          createdAt: displayText(h.createdAt),
          createdBy: { id: displayText(h.createdBy.id), name: displayText(h.createdBy.name) },
          workspaceName: displayText(h.origin.workspaceName),
          events: h.history.events,
          counts: h.counts,
          bodySha256: h.body.sha256,
          relay: relayOfSummary(session, h, internals.profile),
        },
      };
    });
    // Tout ce qui précède a lu par des chemins recomposés sous `state.path` : si le dossier réservé n'est plus celui du
    // contrôle, ces noms et ces en-têtes peuvent venir d'un autre dossier. Aucun n'est rendu, le dossier est dit injoignable.
    const changed = await reservedChanged(state, internals.reservedIo);
    if (changed !== null) return { folder: { state: 'unreachable', path: state.path, message: changed }, ...EMPTY, entries: [] };
    const entries = read.filter((r): r is ProjectFileListEntry => r !== 'ignored');
    ignored += read.length - entries.length;
    return { folder: { state: 'ready', path: state.path, message: null }, entries, ignored, truncatedList, tooManyEntries: tooMany };
  };

  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<'timeout'>((done) => {
    timer = setTimeout(() => done('timeout'), timeoutMs);
    timer.unref();
  });
  try {
    const scanning = scan();
    scanning.catch(() => undefined); // un parcours abandonné par le délai ne doit pas laisser de rejet non traité
    const result = await Promise.race([scanning, timeout]);
    if (result === 'timeout') {
      // Le dossier ne répond pas : jamais « vide ». Une lecture déjà lancée peut finir ou rester bloquée en arrière-plan (limite dite).
      stopped.value = true;
      return { folder: { state: 'unreachable', path: state.path, message: `Le dossier partagé « ${state.folder} » ne répond pas (plus de ${Math.round(timeoutMs / 1000)} secondes) : réessayez dans un moment.` }, ...EMPTY, entries: [] };
    }
    return result;
  } catch {
    stopped.value = true;
    return { folder: { state: 'unreachable', path: state.path, message: `Le dossier partagé « ${state.folder} » ne peut pas être lu : vérifiez qu’il est accessible, puis réessayez.` }, ...EMPTY, entries: [] };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
