/** Ouverture d'un fichier reçu, source hostile : partagée par l'aperçu d'un projet et la liste du dossier partagé. */
import { constants, type Stats } from 'node:fs';
import { type FileHandle, lstat, open } from 'node:fs/promises';
import { READ_NONBLOCK } from './bounded-file';

/** Drapeau « ne pas suivre de lien » de la plate-forme : absent sous Windows (0). */
const NO_FOLLOW = constants.O_NOFOLLOW ?? 0;

/** Crochets de l'ouverture sûre (`noFollow`, `beforeOpen`), partagés par l'aperçu et la liste ; jamais lus d'une variable d'environnement. */
export interface OpenInternals {
  /** Drapeau d'ouverture « ne pas suivre de lien » ; 0 joue sous Linux le cas de Windows, où `O_NOFOLLOW` n'existe pas. */
  noFollow?: number | undefined;
  /** Appelé entre le relevé (`lstat`) et l'ouverture : essai d'un échange du fichier dans cet intervalle. */
  beforeOpen?: (() => void) | undefined;
}

/**
 * Refus de l'ouverture sûre, remis à l'appelant qui choisit ce qu'il lève (`refuse`) :
 * - `failed` : le relevé, l'ouverture ou le relevé du descripteur a échoué ; `cause` est l'erreur du système, telle quelle ;
 * - `not-regular` : ce n'est pas (ou plus) un fichier ordinaire (lien, dossier, tube), au relevé ou sur le descripteur ;
 * - `changed` : sans `O_NOFOLLOW`, le descripteur ne recoupe pas le relevé, au premier essai comme au second.
 */
export type OpenRefusal = { kind: 'failed'; cause: unknown } | { kind: 'not-regular' } | { kind: 'changed' };

/**
 * Ouverture d'une source hostile **sans suivre de lien au dernier élément du chemin** (le fichier lui-même), sur toutes les
 * plates-formes, sauf le risque résiduel de Windows dit ci-dessous ; les dossiers du chemin sont traversés tels que le
 * système les résout (un lien ou une jonction de dossier n'est pas vu ici, limite). Partagée par l'aperçu et la lecture
 * entière (ci-dessous, refus `unreadable_source`) et par la **liste du dossier partagé** (`list.ts` `readHeaderOf`, D-227
 * point 2 : entrée ignorée et comptée). Convention du dépôt (`backup/schedule.ts` `identityAt`, `cardfiles/service.ts`
 * `addFromSource`) : relevé `lstat` avant l'ouverture — ce qui n'est pas un fichier ordinaire (lien, dossier, tube) est
 * refusé sans ouverture.
 * - Là où `O_NOFOLLOW` existe (Linux, macOS), un lien posé après le relevé est refusé à l'ouverture même (ELOOP) : le
 *   descripteur n'est contrôlé que par son type, comme avant (aucun recoupement par chemin, donc aucun faux refus nouveau
 *   sur un partage réseau dont le cache de métadonnées serait en retard).
 * - Sous Windows (`O_NOFOLLOW` absent, D-226), l'ouverture suivrait un lien posé dans l'intervalle : le descripteur est
 *   recoupé avec le relevé (type, taille, date de modification ; pas de numéro de nœud, instable sur FAT32 ou exFAT). Un
 *   écart est relevé une seconde fois avant le refus : un cache de métadonnées en retard (client SMB) ne fait pas refuser
 *   un fichier sain, et un lien posé dans l'intervalle est vu au second relevé. Risque résiduel, ratifié par le
 *   propriétaire (D-227 point 1) et valable pour l'aperçu comme pour la liste : un échange vers une cible de même taille et
 *   de même date passe (essais « limite connue » de `f1a-lecture-lien-windows` et `f2-liste-lien-windows`).
 * Ouverture non bloquante : un tube nommé sans écrivain ne gèle pas un fil du moteur. Descripteur fermé sur tout refus.
 * @param refuse ce qui est levé pour chaque refus (appelé une fois, au moment du refus)
 */
export async function openRegularFile(path: string, internals: OpenInternals, refuse: (refusal: OpenRefusal) => unknown): Promise<{ handle: FileHandle; st: Stats }> {
  const noFollow = internals.noFollow ?? NO_FOLLOW;
  for (let attempt = 1; ; attempt++) {
    let before: Stats;
    try {
      before = await lstat(path);
    } catch (cause) {
      throw refuse({ kind: 'failed', cause });
    }
    // Ni lien (le relevé ne le suit pas), ni dossier, ni fichier spécial : refusé sans ouverture.
    if (!before.isFile()) throw refuse({ kind: 'not-regular' });
    internals.beforeOpen?.();
    let handle: FileHandle;
    try {
      handle = await open(path, READ_NONBLOCK | noFollow);
    } catch (cause) {
      throw refuse({ kind: 'failed', cause });
    }
    let st: Stats;
    try {
      st = await handle.stat();
    } catch (cause) {
      await handle.close();
      throw refuse({ kind: 'failed', cause });
    }
    if (!st.isFile()) {
      await handle.close();
      throw refuse({ kind: 'not-regular' });
    }
    if (noFollow !== 0 || (st.size === before.size && st.mtimeMs === before.mtimeMs)) return { handle, st };
    await handle.close();
    if (attempt >= 2) throw refuse({ kind: 'changed' });
  }
}
