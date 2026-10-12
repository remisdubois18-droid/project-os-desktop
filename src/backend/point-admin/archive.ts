/**
 * Sauvegarde et restauration du dossier du point de synchronisation (chantier O, UC-42, lot C6 ; NOUVEAU-V7-07).
 * Responsable : chantier O. Réutilisées par le changement de point du chantier K (C7 (d)).
 *
 * - Le point doit être **arrêté** (fichier `point-admin.lock` d'un processus vivant : refus).
 * - Le dossier est copié **tel quel** : espace du point (`espace/`), réglages, jetons des comptes par empreinte, nœuds
 *   attribués ; seul le verrou de lancement est exclu. Rien n'est retiré ni réécrit : la numérotation des opérations
 *   est conservée (à la différence d'un nouveau point créé depuis l'archive de l'espace).
 * - Archive ZIP écrite et lue par le moteur commun des sauvegardes (`stream-zip.ts`, CH-07 : aucun troisième moteur),
 *   avec un manifeste (`project-os-point.json`) : taille et empreinte SHA-256 de chaque fichier, contrôlées à la
 *   restauration.
 * - Restauration dans un dossier **vide ou absent** seulement, par préparation dans un dossier voisin puis renommage :
 *   un échec ne laisse jamais un dossier de point à moitié restauré.
 */
import { createHash, randomBytes } from 'node:crypto';
import { closeSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, rmdirSync, statSync, writeSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { StreamZipReader, StreamZipWriter } from '../modules/backup/stream-zip';
import { ACL_MARKER_FILE } from '../util/acl';
import { isWithinDirectory } from '../util/paths';
import { heldPointLock, POINT_LOCK, POINT_STOP } from './lock';

export const POINT_BACKUP_FORMAT = 'project-os/point-backup';
export const POINT_BACKUP_VERSION = 1;
export const POINT_MANIFEST = 'project-os-point.json';
export { POINT_LOCK, POINT_STOP } from './lock';
/** Ancien état initial gardé dans le dossier du point (jusqu'à `a951ff8`) : exclu des sauvegardes (MC11-O-1). */
export const LEGACY_INITIAL_ARCHIVE = 'etat-initial.posbackup';

export interface PointArchiveSummary {
  files: number;
  bytes: number;
  sha256: string;
}

interface ManifestFile {
  name: string;
  size: number;
  sha256: string;
}

interface PointManifest {
  format: typeof POINT_BACKUP_FORMAT;
  version: number;
  createdAt: string;
  files: ManifestFile[];
}

export function assertPointStopped(directory: string): void {
  if (heldPointLock(directory)) {
    throw new PosError('CONFLICT', 'Le point de synchronisation est en marche : arrêtez-le avant de sauvegarder ou de modifier son dossier.');
  }
}

/** Fichiers du dossier (chemins relatifs avec « / »), verrou exclu ; liens symboliques refusés. */
function listFiles(root: string): { name: string; path: string; size: number; mtime: Date }[] {
  const out: { name: string; path: string; size: number; mtime: Date }[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir).sort()) {
      const path = join(dir, entry);
      const st = lstatSync(path);
      const name = relative(root, path).split(sep).join('/');
      if (st.isSymbolicLink()) throw new PosError('VALIDATION', 'Le dossier du point contient un lien symbolique : sauvegarde refusée.', { entry: name });
      if (st.isDirectory()) walk(path);
      else if (st.isFile()) {
        // Verrou, demande d'arrêt, ancien état initial (données propres au poste, MC11-O-1) et marqueur du
        // durcissement NTFS (propre au poste, lié au chemin, à quelque profondeur que ce soit ; CH-102,
        // SEC-D-5) : jamais sauvegardés.
        const leaf = name.split('/').pop()!;
        if (name === POINT_LOCK || name === POINT_STOP || name === LEGACY_INITIAL_ARCHIVE || leaf === ACL_MARKER_FILE) continue;
        out.push({ name, path, size: st.size, mtime: st.mtime });
      }
    }
  };
  walk(root);
  return out;
}

/** Chemins réels (liens résolus, EC-32 ; revue MC10-O-2). */
const inside = (parent: string, child: string) => isWithinDirectory(parent, child);

const yieldLoop = () => new Promise<void>((r) => setImmediate(r));

/**
 * Sauvegarde le dossier du point dans `destination` (hors du dossier). `overwrite` : remplace une archive existante,
 * seulement après l'écriture complète de la nouvelle (renommage).
 */
export async function backupPointDirectory(directory: string, destination: string, opts: { overwrite?: boolean } = {}): Promise<PointArchiveSummary> {
  if (!isAbsolute(directory) || !isAbsolute(destination)) throw new PosError('VALIDATION', 'Chemins absolus attendus.');
  if (!existsSync(directory) || !statSync(directory).isDirectory()) throw new PosError('NOT_FOUND', 'Le dossier du point est introuvable.');
  if (!existsSync(join(directory, 'espace'))) throw new PosError('VALIDATION', 'Ce dossier n’est pas le dossier d’un point de synchronisation (aucun espace du point).');
  if (inside(directory, destination)) throw new PosError('VALIDATION', 'L’archive doit être enregistrée hors du dossier du point.');
  if (existsSync(destination)) {
    if (!opts.overwrite) throw new PosError('CONFLICT', 'Un fichier existe déjà à cet emplacement.');
    // Remplacement réservé à une archive de point (MC10-O-2) : jamais une base, un document ou un autre fichier.
    if (!(await isPointArchive(destination))) throw new PosError('VALIDATION', 'Le fichier existant n’est pas une sauvegarde de dossier de point : il n’est pas remplacé.');
  }
  assertPointStopped(directory);

  const files = listFiles(directory);
  const tmp = join(dirname(destination), `.${basename(destination)}.${randomBytes(6).toString('hex')}.partiel`);
  const writer = new StreamZipWriter(tmp);
  const manifest: PointManifest = { format: POINT_BACKUP_FORMAT, version: POINT_BACKUP_VERSION, createdAt: new Date().toISOString(), files: [] };
  let bytes = 0;
  try {
    let steps = 0;
    for (const f of files) {
      const hash = createHash('sha256');
      const gen = writer.add(f.name, { kind: 'file', path: f.path, size: f.size }, f.mtime, (c) => hash.update(c));
      for (let r = gen.next(); !r.done; r = gen.next()) if (++steps % 64 === 0) await yieldLoop();
      manifest.files.push({ name: f.name, size: f.size, sha256: hash.digest('hex') });
      bytes += f.size;
    }
    const gen = writer.add(POINT_MANIFEST, { kind: 'buffer', data: Buffer.from(JSON.stringify(manifest, null, 2), 'utf8') }, new Date());
    for (let r = gen.next(); !r.done; r = gen.next());
    writer.finish();
  } catch (e) {
    writer.close();
    rmSync(tmp, { force: true });
    throw e;
  }
  try {
    // Point relancé pendant la copie : l'archive ne serait pas cohérente.
    if (heldPointLock(directory)) throw new PosError('CONFLICT', 'Le point a été démarré pendant la sauvegarde : archive abandonnée, recommencez point arrêté.');
    renameSync(tmp, destination);
  } catch (e) {
    rmSync(tmp, { force: true });
    throw e;
  }
  return { files: files.length, bytes, sha256: sha256File(destination) };
}

function sha256File(path: string): string {
  const hash = createHash('sha256');
  hash.update(readFileSync(path));
  return hash.digest('hex');
}

/** Nom d'entrée sûr : relatif, « / », sans « .. », sans lettre de lecteur ni caractère de contrôle. */
function safeEntryName(name: string): boolean {
  if (!name || name.length > 1024 || name.startsWith('/') || name.includes('\\') || /[\u0000-\u001f:]/.test(name)) return false;
  return name.split('/').every((s) => s !== '' && s !== '.' && s !== '..');
}

/** Vrai si `path` est une sauvegarde de dossier de point lisible (manifeste reconnu). */
export async function isPointArchive(path: string): Promise<boolean> {
  try {
    if (!statSync(path).isFile()) return false;
    // Le lecteur garde un descripteur ouvert : le fermer, sinon le fichier reste verrouillé (Windows)
    // et le renommage du remplacement échouerait.
    const reader = StreamZipReader.open(path);
    try {
      await readManifest(reader);
    } finally {
      reader.close();
    }
    return true;
  } catch {
    return false;
  }
}

function readManifest(reader: StreamZipReader): Promise<PointManifest> {
  const entry = reader.find(POINT_MANIFEST);
  if (!entry || entry.size > 16 * 1024 * 1024) throw new PosError('VALIDATION', 'Ce fichier n’est pas une sauvegarde de dossier de point (manifeste absent).');
  const chunks: Buffer[] = [];
  return reader.readEntry(entry, (c) => void chunks.push(c)).then(() => {
    let m: PointManifest;
    try {
      m = JSON.parse(Buffer.concat(chunks).toString('utf8')) as PointManifest;
    } catch {
      throw new PosError('VALIDATION', 'Manifeste de la sauvegarde du point illisible.');
    }
    if (m?.format !== POINT_BACKUP_FORMAT || !Array.isArray(m.files)) throw new PosError('VALIDATION', 'Ce fichier n’est pas une sauvegarde de dossier de point.');
    if (typeof m.version !== 'number' || m.version > POINT_BACKUP_VERSION) throw new PosError('VALIDATION', 'Sauvegarde de point d’une version plus récente : mettez le logiciel à jour.');
    return m;
  });
}

/** Restaure l'archive `archive` dans `directory` (vide ou absent), telle quelle, empreintes contrôlées. */
export async function restorePointDirectory(archive: string, directory: string): Promise<PointArchiveSummary> {
  if (!isAbsolute(archive) || !isAbsolute(directory)) throw new PosError('VALIDATION', 'Chemins absolus attendus.');
  if (existsSync(directory)) {
    if (!statSync(directory).isDirectory() || readdirSync(directory).length > 0) throw new PosError('CONFLICT', 'Le dossier de destination doit être vide ou absent.');
  }
  if (inside(directory, archive)) throw new PosError('VALIDATION', 'L’archive ne peut pas se trouver dans le dossier de destination.');
  const reader = StreamZipReader.open(archive);
  let manifest: PointManifest;
  try {
    manifest = await readManifest(reader);
  } catch (e) {
    reader.close();
    throw e;
  }
  const expected = new Map(manifest.files.map((f) => [f.name, f]));
  const names = reader.entries.map((e) => e.name).filter((n) => n !== POINT_MANIFEST);
  if (names.length !== expected.size || names.some((n) => !expected.has(n))) throw new PosError('VALIDATION', 'Sauvegarde du point incomplète ou modifiée (contenu différent du manifeste).');
  if (!expected.has('espace/project-os-workspace.json')) throw new PosError('VALIDATION', 'Sauvegarde sans espace du point.');

  const parent = dirname(directory);
  mkdirSync(parent, { recursive: true });
  const staging = join(parent, `.${basename(directory)}.${randomBytes(6).toString('hex')}.restauration`);
  mkdirSync(staging);
  let bytes = 0;
  try {
    for (const entry of reader.entries) {
      if (entry.name === POINT_MANIFEST) continue;
      if (!safeEntryName(entry.name)) throw new PosError('VALIDATION', 'Nom de fichier refusé dans la sauvegarde du point.', { entry: entry.name });
      const want = expected.get(entry.name)!;
      if (want.size !== entry.size) throw new PosError('VALIDATION', 'Taille d’un fichier différente du manifeste.', { entry: entry.name });
      const target = join(staging, ...entry.name.split('/'));
      if (!inside(staging, target)) throw new PosError('VALIDATION', 'Nom de fichier refusé dans la sauvegarde du point.', { entry: entry.name });
      mkdirSync(dirname(target), { recursive: true });
      const fd = openSync(target, 'wx');
      const hash = createHash('sha256');
      try {
        await reader.readEntry(entry, (c) => {
          hash.update(c);
          let done = 0;
          while (done < c.length) done += writeSync(fd, c, done, c.length - done);
        });
      } finally {
        closeSync(fd);
      }
      if (hash.digest('hex') !== want.sha256) throw new PosError('VALIDATION', 'Empreinte d’un fichier différente du manifeste : sauvegarde altérée.', { entry: entry.name });
      bytes += entry.size;
    }
    if (existsSync(directory)) rmdirSync(directory);
    renameSync(staging, directory);
  } catch (e) {
    rmSync(staging, { recursive: true, force: true });
    throw e;
  } finally {
    // Descripteur de l'archive relâché dans tous les cas (verrou Windows).
    reader.close();
  }
  return { files: expected.size, bytes, sha256: sha256File(archive) };
}
