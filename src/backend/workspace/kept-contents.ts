/**
 * Contenus gardés par l'application dans `files/.contents/` (D-500), pour les modules : chercher, lire, prêter, retirer. Le magasin
 * (`content-store/store.ts`) est seul à connaître les fichiers ; il est rattaché à la base ouverte par `workspace/manager.ts`.
 *
 * Un contenu est désigné par son empreinte, ou par le nom que les lignes de la base lui donnent : `files/.contents/<empreinte>`. Ce nom
 * n'est pas un chemin à ouvrir : le fichier est chiffré, sous un autre nom.
 */
import { SHA256_HEX } from '../../core/contracts/capture';
import { PosError } from '../../core/contracts/errors';
import type { Db } from '../db/sqlite';
import { CONTENTS_DIR } from './layout';
import { contentUse } from './stored-contents';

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
  /** Retire le contenu. L'appelant a vérifié que plus rien ne le cite (`contentUse`). */
  remove(sha256: string): 'removed' | 'left' | 'none';
  /** Fermeture ou verrouillage : les copies prêtées partent, plus rien n'est prêté. */
  close(): void;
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

/** `e` : le contenu lu est abîmé, ou vient d'un autre Espace de travail (et non absent, ou d'une version plus récente). */
export const isAltered = (e: unknown): boolean => PosError.is(e) && ['altered', 'otherKey'].includes((e.details as { reason?: string } | undefined)?.reason ?? '');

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
