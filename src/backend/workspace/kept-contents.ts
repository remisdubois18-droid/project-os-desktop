/**
 * Contenus gardés par l'application dans `files/.contents/` (D-500), pour les modules : chercher, lire, prêter, retirer. Le magasin
 * (`content-store/store.ts`) est seul à connaître les fichiers ; il est rattaché à la base ouverte par `workspace/manager.ts`.
 *
 * Un contenu est désigné par son empreinte, ou par le nom que les lignes de la base lui donnent : `files/.contents/<empreinte>`. Ce nom
 * n'est pas un chemin à ouvrir : le fichier est chiffré, sous un autre nom.
 */
import { basename } from 'node:path';
import { SHA256_HEX } from '../../core/contracts/capture';
import { PosError } from '../../core/contracts/errors';
import type { Db } from '../db/sqlite';
import type { AppendWriter } from '../util/files';
import { keptAt } from '../util/kept-files';
import { CONTENTS_DIR } from './layout';
import { contentUse, type KnownContents } from './stored-contents';

export interface KeptContents {
  /** Taille et date d'un contenu présent et entier d'apparence ; `null` : absent. Ce qu'il contient est contrôlé à la lecture. */
  find(sha256: string): { size: number; mtime: Date } | null;
  /** Le contenu, bloc après bloc. Un contenu abîmé est refusé, au plus tard après le dernier bloc. */
  blocks(sha256: string): Generator<Buffer, void>;
  /**
   * Copie en clair nommée `fileName`, le temps de `use` : pour un autre programme, ou un lecteur qui veut un fichier. Dans le dossier privé
   * du poste (`util/private-dir.ts`), jamais dans l'Espace de travail.
   */
  lend<T>(content: { sha256: string; fileName: string }, use: (path: string) => Promise<T>): Promise<T>;
  /**
   * Copies en clair de plusieurs contenus, le temps de `use`, chacune à son chemin `rel` (séparateurs « / ») sous la racine donnée. `unread` :
   * les `rel` dont le contenu est absent ou abîmé, sans copie.
   */
  lendTree<T>(contents: readonly { sha256: string; rel: string }[], use: (root: string, unread: readonly string[]) => Promise<T>): Promise<T>;
  /**
   * Copie en clair, en lecture seule, à ouvrir avec le logiciel du poste. Nul ne sait quand il a fini : elle reste dans le dossier privé du
   * poste jusqu'à la fermeture ou au verrouillage de l'Espace de travail. La même copie sert tant qu'elle est intacte.
   */
  copyToOpen(content: { sha256: string; fileName: string }): Promise<string>;
  /** Dossier privé du poste, retiré avec les copies prêtées : pour un fichier provisoire en clair. */
  privateDir(): string;
  /** Vrai si un fichier porte ce contenu, même abîmé. */
  holds(sha256: string): boolean;
  /** Range un contenu sans rendre la main. Déjà rangé et entier, il n'est pas récrit. Rend vrai si le contenu n'y était pas du tout. */
  put(content: { sha256: string; size: number }, from: { bytes: Buffer } | { path: string }): boolean;
  /**
   * Range un gros fichier du poste, en rendant la main, avant la transaction qui le cite (`citeTaken`). `stopped`, demandé juste avant de
   * poser le contenu : vrai si l'Espace de travail s'est fermé.
   */
  take(absolutePath: string, opts: { maxBytes?: number; stopped?: () => boolean }): Promise<TakenContent>;
  /** Son en cours d'enregistrement : chaque morceau est chiffré avant d'être écrit dans `<target>.project-os-partial`. */
  captureWriter(target: string, opts: { failure: string; maxBytes: number }): Promise<AppendWriter>;
  /** Octets de son que porte ce fichier en cours, chiffré ou, d'une version d'avant, en clair. */
  captureSize(partialPath: string): number;
  /**
   * Range le son d'un fichier en cours, qui reste. Un morceau abîmé est sauté ; un début abîmé est refusé. `settled` : le son rangé est sûr sur
   * le disque, le fichier en cours peut partir.
   */
  takeCapture(partialPath: string, stopped: () => boolean): Promise<TakenContent & { settled: boolean }>;
  /** Chemin par lequel un lecteur de l'application lit ce contenu (`util/kept-files.ts`) ; un autre programme n'y trouve rien. */
  pathOf(sha256: string, fileName: string): string;
  /** Retire le contenu. L'appelant a vérifié que plus rien ne le cite (`contentUse`). */
  remove(sha256: string): 'removed' | 'left' | 'none';
  /**
   * Range chiffré ce contenu, encore en clair à ces places, puis les retire. Une place n'est retirée que si elle porte ce contenu, une fois la
   * copie chiffrée écrite, vidée sur le disque et relue. `atCalm` mène ce dernier geste sans rendre la main, quand personne ne lit ces
   * fichiers et que la base cite encore le contenu ; sinon elle rend faux, et rien n'a changé. `stopped`, demandé entre deux blocs, arrête tout.
   */
  sealExisting(sha256: string, places: readonly string[], atCalm: (gesture: () => SealedPlaces) => Promise<boolean>, stopped: () => boolean): Promise<SealedPlaces>;
  /** Empreintes des contenus encore en clair dans le magasin. */
  clearNames(): string[];
  /** Fichiers du magasin que la table des contenus ne cite pas, d'avant `before` (ms) : un dépôt en cours n'en est pas un. */
  uncited(known: KnownContents, before: number): UncitedFile[];
  /** Retire un fichier rendu par `uncited`. */
  removeFile(name: string): boolean;
  /** Fermeture ou verrouillage : les copies prêtées partent, plus rien n'est prêté. */
  close(): void;
}

/** `added` : le contenu n'était pas dans le magasin. */
export interface TakenContent {
  sha256: string;
  size: number;
  added: boolean;
}

/** Places d'un contenu maintenant chiffré : `removed` retirées, `held` encore en clair parce qu'un autre programme les retient ou qu'elles ne se lisent pas. */
export interface SealedPlaces {
  removed: string[];
  held: string[];
}

/** `disputed` : une autre colonne de la base le cite, il se garde. */
export interface UncitedFile {
  name: string;
  bytes: number;
  disputed: boolean;
}

const stores = new WeakMap<Db, KeptContents>();
export const attachKeptContents = (db: Db, contents: KeptContents): void => void stores.set(db, contents);
/** `null` : base ouverte sans son Espace de travail (essais, base d'une sauvegarde). */
export const keptContentsOf = (db: Db): KeptContents | null => stores.get(db) ?? null;

/**
 * Retire un contenu que plus rien ne cite, après un effacement définitif. Cité par la table des contenus, ou par une colonne qu'elle ne
 * connaît pas, il reste.
 */
export const removeUnusedContent = (db: Db, sha256: string): 'removed' | 'left' | 'none' => (SHA256_HEX.test(sha256) && contentUse(db, sha256) === 'free' ? (keptContentsOf(db)?.remove(sha256) ?? 'none') : 'none');

/**
 * Pièce refusée après la copie de son contenu (disque plein, projet changé entre-temps) : la copie, que rien ne cite, est retirée tout de suite
 * (DON-17) au lieu d'occuper la place. L'erreur d'origine est relancée. `added` : elle n'était pas là avant ce geste ; sinon elle reste.
 */
export async function dropRefused<T>(db: Db, content: { sha256: string; added: boolean }, act: () => Promise<T>): Promise<T> {
  try {
    return await act();
  } catch (e) {
    try {
      if (content.added) removeUnusedContent(db, content.sha256);
    } catch {
      /* Espace de travail fermé entre-temps : retirée avec les fichiers que rien ne cite */
    }
    throw e;
  }
}

/** Le contenu gardé de cet Espace de travail que désigne `path` (`KeptContents.pathOf`), ou `null` : un fichier ordinaire. */
function contentAt(db: Db, path: string): { contents: KeptContents; sha256: string; fileName: string } | null {
  const contents = keptContentsOf(db), place = keptAt(path), fileName = basename(path);
  return contents === null || place === null || contents.pathOf(place.sha256, fileName) !== path ? null : { contents, sha256: place.sha256, fileName };
}
/** `path`, ou, s'il désigne un contenu gardé, une copie en clair à ouvrir avec le logiciel du poste. */
export async function realFileToOpen(db: Db, path: string): Promise<string> {
  const kept = contentAt(db, path);
  return kept === null ? path : kept.contents.copyToOpen(kept);
}
/** `use` reçoit un vrai fichier : `path`, ou, s'il désigne un contenu gardé, une copie en clair retirée ensuite. */
export async function withRealFile<T>(db: Db, path: string, use: (path: string) => Promise<T>): Promise<T> {
  const kept = contentAt(db, path);
  return kept === null ? use(path) : kept.contents.lend(kept, use);
}

/** `e` : le contenu lu est abîmé, ou vient d'un autre Espace de travail (et non absent, ou d'une version plus récente). */
export const isAltered = (e: unknown): boolean => ['altered', 'otherKey'].includes(reasonOf(e));
/** Le contenu est là, mais le système n'a pas pu le lire : droits, disque, fichier retenu par un autre programme. */
export const UNREADABLE = 'unreadable';
export const isUnreadable = (e: unknown): boolean => reasonOf(e) === UNREADABLE;
const reasonOf = (e: unknown): string => (PosError.is(e) ? (e.details as { reason?: string } | undefined)?.reason : undefined) ?? '';

/** Vrai si le contenu, présent, se lit en entier. La main est rendue entre deux blocs. */
export async function isWhole(contents: KeptContents, sha256: string): Promise<boolean> {
  try {
    for (const _ of contents.blocks(sha256)) await new Promise<void>((resolve) => setImmediate(resolve));
    return true;
  } catch (e) {
    if (isAltered(e)) return false;
    throw e;
  }
}

/** Nom d'un contenu gardé, tel que la base et les sauvegardes l'écrivent. */
export const keptName = (sha256: string): string => `${CONTENTS_DIR}/${sha256}`;

/** Empreinte du contenu que désigne `rel`, ou `null` si `rel` n'est pas un contenu gardé. */
export function keptSha(rel: string): string | null {
  const sha256 = rel.startsWith(`${CONTENTS_DIR}/`) ? rel.slice(CONTENTS_DIR.length + 1) : '';
  return SHA256_HEX.test(sha256) ? sha256 : null;
}
