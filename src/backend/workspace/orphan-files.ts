/**
 * Fichiers sans propriétaire (audit du 16/12/2026, DATA-N04, D-420).
 *
 * Un fichier est copié sur le disque **avant** la validation de sa ligne en base (import de document, pièce jointe, version de
 * modèle) : un arrêt brutal, ou un lot de l'écran annulé par un processus disparu, le laisse dans `files/` sans plus aucune ligne
 * qui le cite. Ce module les relève, **sans jamais rien effacer** :
 *
 * - la sauvegarde ne les emporte plus (`backup/archive.ts`, liste des fichiers moins ce relevé) ;
 * - à l'ouverture de l'espace, ceux qui ont plus de 24 heures sont **mis de côté** (déplacés par renommage, jamais copiés ni
 *   effacés) sous `fichiers-mis-de-cote/<date>/` à la racine du dossier de l'espace, hors de `files/` : hors des sauvegardes, de
 *   l'export et des copies servies ; le Journal dit combien et où (`orphan_files_set_aside`). Remettre un fichier à sa place suffit
 *   à l'annuler.
 *
 * Règle prudente : un fichier n'est relevé que dans une **liste fermée** de dossiers dont le logiciel est seul à écrire les fichiers,
 * selon un **nom qu'il a fabriqué lui-même**, et que des tables citent tous :
 * - `files/cards/<carte>/<pièce>-<nom>` (`card_files`, chemin rangé et chemin dérivé) ;
 * - `files/meetings/<réunion>/<pièce>-<nom>` (`meeting_attachments`) ;
 * - `files/documents/<document>/versions/v<N>-<nom>` (`document_versions`) ;
 * - `files/documents/<document>/originals/<version>/original.<ext>` dont la version n'existe pas et qu'aucun événement n'ancre ;
 * - `files/documents/modeles/<modèle>/v<N>-<nom>` (`document_template_versions`) ;
 * - tout le dossier `files/documents/<id>/` (ou `modeles/<id>/`) d'un document (ou modèle) que **rien** ne connaît : ni élément,
 *   ni compléments, ni version, ni événement du Journal, et dont aucun fichier n'est cité (un document supprimé définitivement
 *   garde ses événements : son dossier n'est jamais touché, il peut contenir un fichier que la personne y a posé elle-même) ;
 * - les temporaires du logiciel (nom portant `.project-os-tmp`) sous ces dossiers, sauf le double d'une copie de travail
 *   (`<copie de travail>.<n>.project-os-tmp`, posé à côté d'elle avant un import `.one`) : après un arrêt brutal, il peut être la
 *   seule trace de la copie de la personne ; il reste où il est.
 *
 * Jamais touchés : la copie de travail d'un document et tout le reste de son dossier (la personne l'ouvre dans Word, qui y pose
 * ses propres fichiers), `recovered/`, le magasin des contenus (`.contents`), les dossiers propres au poste (`recordings`,
 * `connectors`, `imports`), les sauvegardes automatiques, un élément qui n'est ni un dossier ni un fichier ordinaire, ce qui se
 * trouve derrière un lien ou une jonction. Avec un « Dossier des documents » réglé ailleurs (ou un espace qui range ses
 * documents ailleurs), `files/documents/` n'est pas relevé du tout. Une table ou une colonne absente : son dossier n'est pas relevé.
 * Un fichier relevé dont le nom désigne, à la forme Unicode ou à la casse près, un fichier cité, ou qui est le même fichier sur le
 * disque (même volume, même numéro), n'est jamais relevé.
 */
import { lstatSync, mkdirSync, readdirSync, renameSync, rmdirSync, type BigIntStats } from '../util/fs';
import { join } from 'node:path';
import { UUID_PATTERN } from '../../core/domain/ids';
import { quoteIdent, type Db } from '../db/sqlite';
import { TEMP_SUFFIX } from '../util/files';
import { documentsFolderOf, documentsRangedOutside } from './integrity';
import { asideFiles } from './aside-events';
import { FILES_DIR } from './layout';

/** Âge minimal d'un fichier sans propriétaire avant sa mise de côté à l'ouverture (la sauvegarde, elle, ne l'emporte jamais). */
export const ORPHAN_MIN_AGE_MS = 24 * 60 * 60 * 1000;

/** Dossier de mise de côté, à la racine du dossier de l'espace (hors de `files/` : jamais sauvegardé, exporté ni servi). */
export const SET_ASIDE_DIR = 'fichiers-mis-de-cote';

export type OrphanZone = 'cards' | 'meetings' | 'documents' | 'templates';

export interface OrphanFile {
  /** Chemin relatif au dossier de l'espace, séparateurs `/` (`files/…`). */
  rel: string;
  zone: OrphanZone;
  /**
   * Groupe qui se met de côté en entier ou pas du tout : dossier d'un document ou d'un modèle inconnu
   * (`files/documents/<id>`), sinon le fichier lui-même.
   */
  group: string;
  /** Instant (ms) le plus récent parmi les dates du fichier (modification, changement, création) et celles des dossiers de son groupe. */
  youngestMs: number;
}

/** Forme de comparaison d'un chemin : `/`, forme Unicode composée, sans la casse (prudent : deux noms voisins comptent comme cités). */
const keyOf = (rel: string): string => rel.replace(/\\/g, '/').normalize('NFC').toLowerCase();

const isTemp = (name: string): boolean => name.includes(TEMP_SUFFIX);
const VERSION_FILE = /^v\d+-./;
const ATTACHMENT_FILE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-./;
const ORIGINAL_FILE = /^original(\.[a-z0-9]{1,8})?$/;

type Entry = { name: string; kind: 'dir' | 'file' | 'other'; st: BigIntStats };

/** Contenu d'un dossier relevé sans suivre de lien ; `null` si le dossier est absent, illisible, ou n'est pas un vrai dossier. */
function listDir(abs: string): Entry[] | null {
  try {
    const self = lstatSync(abs);
    if (!self.isDirectory() || self.isSymbolicLink()) return null;
    return readdirSync(abs)
      .sort()
      .map((name) => {
        const st = lstatSync(join(abs, name), { bigint: true });
        return { name, kind: st.isSymbolicLink() ? 'other' : st.isDirectory() ? 'dir' : st.isFile() ? 'file' : 'other', st } as Entry;
      });
  } catch {
    return null;
  }
}

const youngest = (st: BigIntStats): number => Math.max(Number(st.mtimeMs), Number(st.ctimeMs), Number(st.birthtimeMs));

function hasColumns(db: Db, table: string, columns: readonly string[]): boolean {
  try {
    const have = new Set(db.all<{ name: string }>(`PRAGMA table_info(${quoteIdent(table)})`).map((r) => r.name));
    return columns.every((c) => have.has(c));
  } catch {
    return false;
  }
}

/** Chemins cités, rangés par dossier (clé de comparaison du dossier) : pour la comparaison des noms et des numéros de fichier. */
class Citations {
  private readonly keys = new Set<string>();
  private readonly byDir = new Map<string, string[]>();
  private readonly inodes = new Map<string, Set<string> | null>();
  constructor(private readonly directory: string) {}

  add(rel: string | null | undefined): void {
    if (typeof rel !== 'string' || rel === '') return;
    const clean = rel.replace(/\\/g, '/');
    this.keys.add(keyOf(clean));
    const dir = keyOf(clean.slice(0, Math.max(0, clean.lastIndexOf('/'))));
    const list = this.byDir.get(dir) ?? [];
    list.push(clean);
    this.byDir.set(dir, list);
  }

  /** Vrai si `rel` est cité par son nom, ou si le fichier `st` est l'un des fichiers cités de son dossier (même volume et numéro). */
  cites(rel: string, st: BigIntStats): boolean {
    if (this.keys.has(keyOf(rel))) return true;
    const dir = keyOf(rel.slice(0, rel.lastIndexOf('/')));
    let inodes = this.inodes.get(dir);
    if (inodes === undefined) {
      inodes = new Set<string>();
      for (const cited of this.byDir.get(dir) ?? []) {
        try {
          const c = lstatSync(join(this.directory, ...cited.split('/')), { bigint: true });
          inodes.add(`${c.dev}:${c.ino}`);
        } catch {
          /* fichier cité absent : rien à comparer */
        }
      }
      this.inodes.set(dir, inodes);
    }
    // Numéro de fichier nul (certains systèmes de fichiers réseau) : rien ne peut être prouvé, le fichier est tenu pour cité.
    if (st.ino === 0n) return true;
    return inodes !== null && inodes.has(`${st.dev}:${st.ino}`);
  }
}

/** Vrai si une ligne de `table` a `value` dans `column` (tables et colonnes vérifiées avant). */
function exists(db: Db, table: string, column: string, value: string): boolean {
  return db.get(`SELECT 1 AS x FROM ${quoteIdent(table)} WHERE ${quoteIdent(column)} = ? LIMIT 1`, value) !== undefined;
}

/** Tous les fichiers ordinaires d'un dossier, sans suivre de lien ; `null` si un élément n'est ni un dossier ni un fichier ordinaire. */
function wholeTree(abs: string, rel: string, dirs: BigIntStats[]): { rel: string; st: BigIntStats }[] | null {
  const entries = listDir(abs);
  if (!entries) return null;
  const out: { rel: string; st: BigIntStats }[] = [];
  for (const e of entries) {
    if (e.kind === 'other') return null;
    if (e.kind === 'dir') {
      dirs.push(e.st);
      const inner = wholeTree(join(abs, e.name), `${rel}/${e.name}`, dirs);
      if (!inner) return null;
      out.push(...inner);
    } else out.push({ rel: `${rel}/${e.name}`, st: e.st });
  }
  return out;
}

/** Relevé d'un dossier « pièce par ligne » (`files/cards/<id>/`, `files/meetings/<id>/`). */
function attachmentZone(directory: string, zone: 'cards' | 'meetings', cited: Citations, out: OrphanFile[]): void {
  const root = join(directory, FILES_DIR, zone);
  for (const owner of listDir(root) ?? []) {
    if (owner.kind !== 'dir' || !UUID_PATTERN.test(owner.name)) continue;
    for (const f of listDir(join(root, owner.name)) ?? []) {
      if (f.kind !== 'file' || !(ATTACHMENT_FILE.test(f.name) || isTemp(f.name))) continue;
      const rel = `${FILES_DIR}/${zone}/${owner.name}/${f.name}`;
      if (!cited.cites(rel, f.st)) out.push({ rel, zone, group: rel, youngestMs: youngest(f.st) });
    }
  }
}

/**
 * Fichiers sans propriétaire de l'espace `directory` d'après la base `db` (tous âges). Lecture seule : rien n'est écrit, rien n'est
 * déplacé. Une erreur de lecture d'un dossier le fait simplement sauter.
 */
export function findOrphanFiles(db: Db, directory: string): OrphanFile[] {
  const out: OrphanFile[] = [];
  const filesRoot = listDir(join(directory, FILES_DIR));
  if (!filesRoot) return out;
  // Fichiers d'une suite de projet gardée à part (D-485) : aucune ligne du projet ne les cite plus, et ils peuvent y revenir.
  const kept = asideFiles(db);

  if (hasColumns(db, 'card_files', ['relative_path', 'item_id', 'id', 'file_name'])) {
    const cited = new Citations(directory);
    for (const r of db.all<{ relative_path: string; item_id: string; id: string; file_name: string }>('SELECT relative_path, item_id, id, file_name FROM card_files')) {
      cited.add(r.relative_path);
      cited.add(`${FILES_DIR}/cards/${r.item_id}/${r.id}-${r.file_name}`);
    }
    kept.forEach((path) => cited.add(path));
    attachmentZone(directory, 'cards', cited, out);
  }
  if (hasColumns(db, 'meeting_attachments', ['relative_path'])) {
    const cited = new Citations(directory);
    for (const r of db.all<{ relative_path: string }>('SELECT relative_path FROM meeting_attachments')) cited.add(r.relative_path);
    kept.forEach((path) => cited.add(path));
    attachmentZone(directory, 'meetings', cited, out);
  }

  // Documents rangés ailleurs (dossier réglé sur ce poste, ou espace qui les range dans un dossier partagé) : rien n'est relevé.
  let elsewhere = documentsFolderOf(db) !== null;
  try {
    elsewhere ||= documentsRangedOutside(db);
  } catch {
    elsewhere = true;
  }
  const documentsReady =
    hasColumns(db, 'items', ['id']) &&
    hasColumns(db, 'events', ['entity_id', 'data']) &&
    hasColumns(db, 'document_details', ['document_id']) &&
    hasColumns(db, 'document_versions', ['id', 'document_id', 'relative_path']);
  if (elsewhere || !documentsReady) return out;
  const docsRoot = join(directory, FILES_DIR, 'documents');
  const docEntries = listDir(docsRoot);
  if (!docEntries) return out;
  const versions = new Citations(directory);
  for (const r of db.all<{ relative_path: string }>('SELECT relative_path FROM document_versions')) versions.add(r.relative_path);
  kept.forEach((path) => versions.add(path));
  const knownDocument = (id: string): boolean =>
    exists(db, 'items', 'id', id) || exists(db, 'document_details', 'document_id', id) || exists(db, 'document_versions', 'document_id', id) || exists(db, 'events', 'entity_id', id);

  for (const e of docEntries) {
    const rel = `${FILES_DIR}/documents/${e.name}`;
    if (e.kind === 'file') {
      // Temporaires d'un import interrompu, posés à la racine des documents (`.import-…`, `.original-…`).
      if (isTemp(e.name)) out.push({ rel, zone: 'documents', group: rel, youngestMs: youngest(e.st) });
      continue;
    }
    if (e.kind !== 'dir') continue;
    if (e.name === 'modeles') {
      templatesZone(db, directory, out);
      continue;
    }
    if (!UUID_PATTERN.test(e.name)) continue;
    if (!knownDocument(e.name)) {
      unknownFolder(join(docsRoot, e.name), rel, e.st, 'documents', versions, out);
      continue;
    }
    // Document connu : versions non citées, originaux sans version ni ancre, temporaires. Rien d'autre (copie de travail, recovered/).
    for (const f of listDir(join(docsRoot, e.name, 'versions')) ?? []) {
      if (f.kind !== 'file' || !(VERSION_FILE.test(f.name) || isTemp(f.name))) continue;
      const frel = `${rel}/versions/${f.name}`;
      if (!versions.cites(frel, f.st)) out.push({ rel: frel, zone: 'documents', group: frel, youngestMs: youngest(f.st) });
    }
    for (const v of listDir(join(docsRoot, e.name, 'originals')) ?? []) {
      if (v.kind !== 'dir' || !UUID_PATTERN.test(v.name)) continue;
      if (exists(db, 'document_versions', 'id', v.name)) continue;
      if (db.get('SELECT 1 AS x FROM events WHERE entity_id = ? AND instr(data, ?) > 0 LIMIT 1', e.name, v.name) !== undefined) continue;
      for (const f of listDir(join(docsRoot, e.name, 'originals', v.name)) ?? []) {
        if (f.kind !== 'file' || !(ORIGINAL_FILE.test(f.name) || isTemp(f.name))) continue;
        const frel = `${rel}/originals/${v.name}/${f.name}`;
        out.push({ rel: frel, zone: 'documents', group: frel, youngestMs: youngest(f.st) });
      }
    }
    // Temporaires posés dans le dossier du document, sauf le double de la copie de travail (`<copie>.<n>.project-os-tmp`, import
    // `.one`) : la copie de la personne avant son remplacement, jamais relevée.
    const working = workingPathOf(db, e.name);
    for (const f of listDir(join(docsRoot, e.name)) ?? []) {
      if (f.kind !== 'file' || !isTemp(f.name)) continue;
      const frel = `${rel}/${f.name}`;
      if (working !== null && keyOf(frel).startsWith(`${working}.`)) continue;
      out.push({ rel: frel, zone: 'documents', group: frel, youngestMs: youngest(f.st) });
    }
  }
  return out;
}

/** Clé de comparaison de la copie de travail d'un document (`document_details.working_path`), `null` si elle n'est pas connue. */
function workingPathOf(db: Db, documentId: string): string | null {
  if (!hasColumns(db, 'document_details', ['document_id', 'working_path'])) return null;
  const row = db.get<{ working_path: string | null }>('SELECT working_path FROM document_details WHERE document_id = ?', documentId);
  return typeof row?.working_path === 'string' && row.working_path !== '' ? keyOf(row.working_path) : null;
}

/**
 * Dossier entier d'un document ou d'un modèle que rien ne connaît : tout ou rien, jamais s'il contient un lien ou un élément spécial,
 * ni si l'un de ses fichiers est cité par une ligne (`cited`, même nom ou même fichier sur le disque).
 */
function unknownFolder(abs: string, rel: string, self: BigIntStats, zone: 'documents' | 'templates', cited: Citations, out: OrphanFile[]): void {
  const dirs: BigIntStats[] = [self];
  const files = wholeTree(abs, rel, dirs);
  if (!files || files.length === 0) return;
  if (files.some((f) => cited.cites(f.rel, f.st))) return;
  const youngestMs = Math.max(...dirs.map(youngest), ...files.map((f) => youngest(f.st)));
  for (const f of files) out.push({ rel: f.rel, zone, group: rel, youngestMs });
}

/** `files/documents/modeles/<modèle>/v<N>-<nom>` : versions de modèles non citées, et dossiers de modèles inconnus. */
function templatesZone(db: Db, directory: string, out: OrphanFile[]): void {
  if (!hasColumns(db, 'document_templates', ['id']) || !hasColumns(db, 'document_template_versions', ['template_id', 'relative_path'])) return;
  const root = join(directory, FILES_DIR, 'documents', 'modeles');
  const cited = new Citations(directory);
  for (const r of db.all<{ relative_path: string }>('SELECT relative_path FROM document_template_versions')) cited.add(r.relative_path);
  const known = (id: string): boolean => exists(db, 'document_templates', 'id', id) || exists(db, 'document_template_versions', 'template_id', id) || exists(db, 'events', 'entity_id', id);
  for (const t of listDir(root) ?? []) {
    if (t.kind !== 'dir' || !UUID_PATTERN.test(t.name)) continue;
    const rel = `${FILES_DIR}/documents/modeles/${t.name}`;
    if (!known(t.name)) {
      unknownFolder(join(root, t.name), rel, t.st, 'templates', cited, out);
      continue;
    }
    for (const f of listDir(join(root, t.name)) ?? []) {
      if (f.kind !== 'file' || !(VERSION_FILE.test(f.name) || isTemp(f.name))) continue;
      const frel = `${rel}/${f.name}`;
      if (!cited.cites(frel, f.st)) out.push({ rel: frel, zone: 'templates', group: frel, youngestMs: youngest(f.st) });
    }
  }
}

/** Chemins relatifs des fichiers sans propriétaire (tous âges), pour la sauvegarde ; vide si le relevé échoue. */
export function orphanPaths(db: Db, directory: string): Set<string> {
  try {
    return new Set(findOrphanFiles(db, directory).map((o) => o.rel));
  } catch {
    return new Set();
  }
}

export interface SetAsideResult {
  /** Fichiers déplacés. */
  moved: number;
  /** Fichiers relevés, assez anciens, mais restés en place (fichier retenu, renommage refusé, autre volume, groupe incomplet). */
  left: number;
  /** Dossier de cette mise de côté, relatif au dossier de l'espace (`fichiers-mis-de-cote/<date>`), `null` si rien n'a été déplacé. */
  folder: string | null;
}

/**
 * Nom court du dossier d'une mise de côté, à l'heure du poste : `AAAAMMJJ-HHMMSS` (15 signes ; un horodatage ISO en prend 24) —
 * le chemin d'un fichier mis de côté reprend tout son chemin sous `files/`, il doit rester loin de la limite de 260 signes de
 * Windows (DATA-N14).
 */
export function setAsideStamp(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
}

/** Crée un dossier daté neuf sous `fichiers-mis-de-cote/` (`AAAAMMJJ-HHMMSS`, suffixe `-2`… s'il est pris) ; rend son nom, `null` si impossible. */
export function newSetAsideFolder(directory: string, now: Date): string | null {
  const stamp = setAsideStamp(now);
  const base = join(directory, SET_ASIDE_DIR);
  try {
    mkdirSync(base, { recursive: true, mode: 0o700 });
    // Jamais à travers un lien ou une jonction posé à la place du dossier de mise de côté.
    const st = lstatSync(base);
    if (!st.isDirectory() || st.isSymbolicLink()) return null;
    let folder = stamp;
    for (let n = 2; ; n++) {
      try {
        mkdirSync(join(base, folder), { mode: 0o700 });
        return folder;
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST' || n > 50) throw e;
        folder = `${stamp}-${n}`;
      }
    }
  } catch {
    return null;
  }
}

/** Vrai si `from` est encore un fichier ordinaire, assez ancien, et si `to` est libre : il peut être mis de côté. */
function movable(from: string, to: string, limit: number): boolean {
  try {
    const st = lstatSync(from);
    if (!st.isFile() || st.isSymbolicLink() || Math.max(st.mtimeMs, st.ctimeMs, st.birthtimeMs) > limit) return false;
    // Jamais par-dessus un fichier : le dossier de cette mise de côté est neuf, un nom déjà pris y serait une anomalie.
    return lstatSync(to, { throwIfNoEntry: false }) === undefined;
  } catch {
    return false;
  }
}

/**
 * Met de côté les fichiers sans propriétaire de plus de `minAgeMs` (24 h) : renommage sous `fichiers-mis-de-cote/<date>/<chemin>`,
 * jamais une copie, jamais un effacement. Un groupe (dossier d'un document inconnu) ne bouge qu'en entier : chacun de ses fichiers
 * est relevé de nouveau (toujours ordinaire, toujours ancien, place libre) **avant** le premier déplacement ; un renommage refusé
 * en cours de groupe remet à leur place ceux déjà déplacés. Un dossier de mise de côté resté vide est retiré.
 * À appeler hors de tout lot et de toute opération en cours (ouverture de l'espace). `rename` : renommage (essais seulement).
 */
export function setAsideOrphans(db: Db, directory: string, now: Date, minAgeMs = ORPHAN_MIN_AGE_MS, rename: (from: string, to: string) => void = renameSync): SetAsideResult {
  const found = findOrphanFiles(db, directory);
  const limit = now.getTime() - minAgeMs;
  // Fichier déjà effacé pour la personne, que son retrait attend encore (D-841) : le mettre de côté le garderait pour toujours.
  const erased = hasColumns(db, 'trash_pending_files', ['path']) ? db.all<{ path: string }>('SELECT path FROM trash_pending_files').map((r) => keyOf(r.path)) : [];
  const waits = new Set(found.filter((o) => erased.some((p) => keyOf(o.rel) === p || keyOf(o.rel).startsWith(`${p}/`))).map((o) => o.group));
  const eligible = found.filter((o) => o.youngestMs <= limit && !waits.has(o.group));
  if (eligible.length === 0) return { moved: 0, left: 0, folder: null };
  const base = join(directory, SET_ASIDE_DIR);
  const folder = newSetAsideFolder(directory, now);
  if (folder === null) return { moved: 0, left: eligible.length, folder: null };
  const groups = new Map<string, OrphanFile[]>();
  for (const o of eligible) {
    const list = groups.get(o.group);
    if (list) list.push(o);
    else groups.set(o.group, [o]);
  }
  let moved = 0;
  let left = 0;
  const emptied = new Set<string>();
  for (const [group, members] of groups) {
    const pairs = members.map((o) => ({ from: join(directory, ...o.rel.split('/')), to: join(base, folder, ...o.rel.split('/')) }));
    if (!pairs.every((p) => movable(p.from, p.to, limit))) {
      left += pairs.length;
      continue;
    }
    const done: { from: string; to: string }[] = [];
    try {
      for (const p of pairs) {
        mkdirSync(join(p.to, '..'), { recursive: true, mode: 0o700 });
        rename(p.from, p.to);
        done.push(p);
      }
      moved += done.length;
      if (members.length > 1 || members[0]!.rel !== group) emptied.add(group);
    } catch {
      // Tout ou rien : ce qui a déjà bougé reprend sa place ; un retour refusé reste mis de côté (compté comme tel).
      let stuck = 0;
      for (const p of done.reverse()) {
        try {
          rename(p.to, p.from);
        } catch {
          stuck++;
        }
      }
      moved += stuck;
      left += pairs.length - stuck;
    }
  }
  // Dossiers d'un document ou d'un modèle inconnu vidés : retirés s'ils sont vides (jamais un dossier qui garde un élément).
  for (const group of emptied) removeEmptyTree(join(directory, ...group.split('/')));
  // Sous-dossiers préparés pour un groupe resté en place : retirés s'ils sont vides ; rien n'a bougé : dossier daté retiré aussi.
  removeEmptyTree(join(base, folder));
  if (moved === 0) {
    try {
      rmdirSync(base);
    } catch {
      /* il garde une mise de côté précédente */
    }
  }
  return { moved, left, folder: moved > 0 ? `${SET_ASIDE_DIR}/${folder}` : null };
}

/**
 * D-461 (suite de D-420) : fichier de version `files/documents/<document>/versions/v<N>-<nom>` resté sans sa ligne après un arrêt
 * brutal pendant l'enregistrement d'une version, et qui occupe le nom de la version suivante. Il est mis de côté **tout de suite**
 * (même renommage que `setAsideOrphans`, sans attendre 24 h) seulement s'il est prouvé qu'aucune ligne ne le cite, par les règles
 * du relevé : documents rangés dans l'espace (jamais avec un « Dossier des documents » ailleurs), tables présentes, nom de version
 * fabriqué par le logiciel, chaque dossier du chemin et le fichier lui-même ordinaires (aucun lien suivi), aucune ligne de
 * `document_versions` qui le cite par son nom (forme Unicode et casse près) ni par le même fichier sur le disque (numéro nul :
 * rien n'est prouvé). Lu dans la transaction de l'appelant : une ligne écrite plus tôt dans la même transaction compte.
 * Rend le chemin du fichier mis de côté (relatif à l'espace), `null` si rien n'a bougé (l'appelant garde alors son refus).
 * `rename` : renommage (essais seulement).
 */
export function setAsideUncitedVersion(db: Db, directory: string, rel: string, now: Date, rename: (from: string, to: string) => void = renameSync): string | null {
  const parts = rel.split('/');
  if (parts.length !== 5 || parts[0] !== FILES_DIR || parts[1] !== 'documents' || !UUID_PATTERN.test(parts[2]!) || parts[3] !== 'versions' || !VERSION_FILE.test(parts[4]!)) return null;
  let elsewhere: boolean;
  try {
    elsewhere = documentsFolderOf(db) !== null || documentsRangedOutside(db);
  } catch {
    return null;
  }
  if (elsewhere || !hasColumns(db, 'document_versions', ['relative_path'])) return null;
  // Version d'une suite gardée à part, retenue un instant par un autre programme : elle a déjà sa place (`settleAsideFiles`).
  if (asideFiles(db).includes(rel)) return null;
  // Chaque dossier du chemin est un vrai dossier (pas un lien) ; le fichier, un fichier ordinaire.
  for (let i = 1; i < parts.length - 1; i++) if (listDir(join(directory, ...parts.slice(0, i + 1))) === null) return null;
  const from = join(directory, ...parts);
  let st: BigIntStats;
  try {
    st = lstatSync(from, { bigint: true });
  } catch {
    return null;
  }
  if (!st.isFile() || st.isSymbolicLink()) return null;
  const cited = new Citations(directory);
  for (const r of db.all<{ relative_path: string }>('SELECT relative_path FROM document_versions')) cited.add(r.relative_path);
  if (cited.cites(rel, st)) return null;
  const folder = newSetAsideFolder(directory, now);
  if (folder === null) return null;
  const to = join(directory, SET_ASIDE_DIR, folder, ...parts);
  try {
    mkdirSync(join(to, '..'), { recursive: true, mode: 0o700 });
    if (lstatSync(to, { throwIfNoEntry: false }) !== undefined) throw new Error('place prise');
    rename(from, to);
  } catch {
    removeEmptyTree(join(directory, SET_ASIDE_DIR, folder));
    return null;
  }
  return `${SET_ASIDE_DIR}/${folder}/${rel}`;
}

function removeEmptyTree(abs: string): void {
  const entries = listDir(abs);
  if (!entries) return;
  for (const e of entries) if (e.kind === 'dir') removeEmptyTree(join(abs, e.name));
  try {
    rmdirSync(abs);
  } catch {
    /* dossier non vide ou retenu : il reste */
  }
}

/** Phrase du Journal pour une mise de côté. */
export function setAsideSummary(r: SetAsideResult): string {
  const n = r.moved;
  const what =
    n > 0
      ? `${n} fichier${n > 1 ? 's' : ''} que plus rien ne cite (copie interrompue par un arrêt brutal) ${n > 1 ? 'ont été mis' : 'a été mis'} de côté dans « ${r.folder} » du dossier de l’Espace de travail : ${n > 1 ? 'ils ne partent' : 'il ne part'} plus dans les sauvegardes. Rien n’a été effacé ; vous pouvez supprimer ce dossier après l’avoir vérifié.`
      : '';
  const stay = r.left > 0 ? `${r.left} fichier${r.left > 1 ? 's' : ''} sans propriétaire ${r.left > 1 ? 'sont restés' : 'est resté'} en place (fichier retenu par un autre programme ?) ; ${r.left > 1 ? 'ils ne partent' : 'il ne part'} pas dans les sauvegardes.` : '';
  return [what, stay].filter(Boolean).join(' ');
}
