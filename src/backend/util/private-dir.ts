/**
 * Dossiers privés de l'application dans le dossier temporaire du poste : aperçus PDF, copies en clair prêtées le temps d'un geste, dossiers de
 * travail (FDP-05, D-500). Jamais dans l'Espace de travail, qui peut être synchronisé.
 *
 * Droits 0700 ; un dossier remplacé par un lien, ou ouvert à d'autres comptes, est refusé. Chaque dossier porte le numéro de son
 * processus : après un arrêt brutal, le lancement suivant reconnaît celui d'un processus disparu et le retire.
 */
import { chmodSync, lstatSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { removeTreeSync } from './files';

/** Aperçus PDF, ouverts dans la visionneuse du poste. */
export const PREVIEW_PREFIX = 'project-os-apercus-';
/** Contenus gardés par l'application, en clair le temps d'un geste. */
export const LENT_PREFIX = 'project-os-copies-';
const PREFIXES = [PREVIEW_PREFIX, LENT_PREFIX];

/** Fichier qui porte le numéro du processus propriétaire. */
const OWNER_FILE = '.processus';

/** Dossiers de travail d'un geste (`temporaryFolder`) : leur nom porte le numéro du processus, ils n'ont pas de fichier à eux. */
const WORK_FOLDER = /^(?:project-os|pos)-[a-z0-9-]+-p(\d+)-[^-]{6}$/;

/**
 * Dossier de travail neuf, à la personne seule, dans le dossier temporaire du poste (ou `parent`). Celui qui le demande le retire ; un arrêt
 * brutal l'en empêche, et le lancement suivant le fait. Tout dossier provisoire de la partie locale passe par ici.
 */
export const temporaryFolder = (prefix: `project-os-${string}-` | `pos-${string}-`, parent: string = tmpdir()): string => mkdtempSync(join(parent, `${prefix}p${process.pid}-`));

/** Dossier créé au premier usage, retiré par `dispose` et au plus tard à la sortie du processus. */
export class PrivateDir {
  private dir: string | null = null;
  private closed = false;
  private readonly onExit = () => this.dispose();

  /** `what` et `name` : début des messages de refus, et le nom qu'ils donnent à ce dossier. */
  constructor(
    private readonly prefix: string,
    private readonly what: string,
    private readonly name: string,
  ) {}

  /** Refus une fois le dossier libéré : à appeler après toute attente (V-07). */
  assertOpen(what: string = this.what): void {
    if (this.closed) throw new PosError('CONFLICT', `${what} : l’Espace de travail n’est plus ouvert. Rien n’a été gardé ; rouvrez l’Espace de travail puis recommencez.`);
  }

  /** Chemin du dossier, contrôlé à chaque appel. */
  path(): string {
    this.assertOpen();
    if (!this.dir) {
      this.dir = mkdtempSync(join(tmpdir(), this.prefix));
      chmodSync(this.dir, 0o700);
      process.once('exit', this.onExit);
      writeFileSync(join(this.dir, OWNER_FILE), String(process.pid), { flag: 'wx', mode: 0o600 });
    }
    const st = lstatSync(this.dir);
    if (!st.isDirectory() || st.isSymbolicLink() || !mine(st.uid) || (process.platform !== 'win32' && (st.mode & 0o077) !== 0)) {
      throw new PosError('VALIDATION', `${this.what} : le dossier privé ${this.name} a été remplacé ou ouvert à d’autres comptes ; rien n’y a été écrit.`, { dir: this.dir });
    }
    return this.dir;
  }

  /** Dossier du moment (essais) ; `null` avant le premier usage. */
  get directory(): string | null {
    return this.dir;
  }

  /** Vide et retire le dossier ; plus aucune écriture ensuite. */
  dispose(): void {
    this.closed = true;
    process.removeListener('exit', this.onExit);
    if (!this.dir) return;
    // Un fichier tenu par un autre programme est repris au lancement suivant.
    removeWhatCan(this.dir);
    this.dir = null;
  }
}

/**
 * Retire un dossier privé, ou une partie. Un fichier tenu par un autre programme (antivirus, visionneuse) reste, seul avec ses dossiers : il
 * n'empêche pas de retirer les autres. Vrai si tout est parti. Ne lève jamais, ne suit aucun lien et n'entre dans aucun autre disque.
 */
export function removeWhatCan(path: string, device?: number): boolean {
  let whole = true;
  try {
    const st = lstatSync(path);
    if (device !== undefined && st.isDirectory() && st.dev !== device) return false;
    if (st.isDirectory()) for (const name of readdirSync(path)) whole = removeWhatCan(join(path, name), st.dev) && whole;
    // Copies en lecture seule comprises : sous Windows, `rmSync` les laisserait.
    if (whole) removeTreeSync(path);
    return whole;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'ENOENT';
  }
}

function mine(uid: number): boolean {
  return typeof process.getuid !== 'function' || process.getuid() === uid;
}

/**
 * Retire les dossiers privés laissés par un arrêt brutal : numéro d'un processus disparu, ou aucune marque (versions d'avant). Appelé au
 * lancement par le processus principal, avant la partie locale : l'application n'a qu'une instance par compte. Rend les dossiers retirés ;
 * ne lève jamais.
 */
export function cleanStalePrivateDirs(parent: string = tmpdir()): string[] {
  const removed: string[] = [];
  let names: string[];
  try {
    names = readdirSync(parent);
  } catch {
    return removed;
  }
  for (const name of names) {
    const work = WORK_FOLDER.exec(name);
    if (work === null && !PREFIXES.some((prefix) => name.startsWith(prefix))) continue;
    const dir = join(parent, name);
    try {
      const st = lstatSync(dir);
      // Un lien ou un dossier d'un autre compte n'est jamais parcouru.
      if (!st.isDirectory() || st.isSymbolicLink() || !mine(st.uid)) continue;
      const owner = work === null ? ownerOf(dir) : Number(work[1]);
      if (owner !== null && processAlive(owner)) continue;
      if (removeWhatCan(dir)) removed.push(dir);
    } catch {
      /* dossier illisible : repris au lancement suivant */
    }
  }
  return removed;
}

/** Numéro du processus noté dans le dossier, ou `null` (aucune marque, marque illisible). */
function ownerOf(dir: string): number | null {
  try {
    const pid = Number(readFileSync(join(dir, OWNER_FILE), 'utf8').trim());
    return Number.isSafeInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
}

/** Processus vivant (signal 0 : rien n'est envoyé) ; un refus de droits veut dire qu'il existe. */
function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}
