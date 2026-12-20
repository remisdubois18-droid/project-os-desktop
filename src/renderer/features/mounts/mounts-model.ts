/**
 * Rubrique « Dossiers à autoriser » (D233-DISQUE-SANS-LETTRE, 1b-β) : textes et logique pure, sans écran.
 * Le chemin d'un dossier (`StationMount.path`) sert au seul geste (autoriser, retirer) : il peut porter un identifiant,
 * mot proscrit à l'écran. Il n'est jamais écrit dans un texte, un titre ou un libellé de cette rubrique.
 */
import type { StationMount, StationMounts } from '../../../core/contracts/api/core';
import type { call as Call } from '../../api/client';

export const MOUNTS_SECTION_KEY = 'disques-montes';
export const MOUNTS_SECTION_LABEL = 'Dossiers à autoriser';

export const MOUNTS_INTRO =
  'Quand Project OS refuse un dossier parce qu’il ne peut pas vérifier où il mène, ce dossier apparaît ici : autorisez-le seulement si vous savez où il mène. Le reste du logiciel continue de fonctionner.';
/** Détail replié sous l'introduction (audit du 18/12/2026, C3, PAR-T02) : le cas technique d'un disque monté. */
export const MOUNTS_DETAIL =
  'Sous Windows, un disque peut être monté dans un dossier sans lettre de lecteur. Project OS ne peut pas vérifier où mène un tel dossier : il refuse de s’en servir quand c’est un dossier qu’il a créé lui-même.';

export const REFUSED_TITLE = 'Refusés récemment sur ce poste';
export const REFUSED_HINT = 'Cette liste est celle du lancement en cours de Project OS : elle repart de zéro au prochain lancement.';
export const REFUSED_EMPTY = 'Aucun dossier refusé depuis le lancement de Project OS.';
export const ALLOWED_TITLE = 'Autorisés sur ce poste';
export const ALLOWED_EMPTY = 'Aucun dossier autorisé sur ce poste.';
export const ALLOWED_HINT = 'Une autorisation vaut pour ce dossier, sur ce poste seulement. Si vous la retirez, le refus revient au prochain usage du dossier.';

export const ALLOW_BUTTON = 'Autoriser ce dossier sur ce poste…';
export const FORGET_BUTTON = 'Retirer l’autorisation';
export const REFRESH_BUTTON = 'Actualiser la liste';

export const ALLOW_DIALOG_TITLE = 'Autoriser ce dossier sur ce poste';
export const ALLOW_WARNING =
  'Project OS ne peut pas vérifier où mène ce dossier. Autorisez-le seulement si vous avez monté ce disque vous-même, à cet endroit. Sinon, quelqu’un qui peut écrire dans le dossier partagé pourrait faire lire ou écrire des fichiers ailleurs. L’autorisation vaut pour ce dossier, sur ce poste seulement ; elle tombe d’elle-même si le dossier est remplacé.';
export const ALLOW_CHECKBOX = 'J’ai monté ce disque moi-même et j’accepte que Project OS s’en serve sans vérifier où il mène.';
export const ALLOW_CONFIRM = 'Autoriser';
export const ALLOW_CANCEL = 'Annuler';

export const ALLOWED_DONE = 'Dossier autorisé sur ce poste.';
export const FORGOTTEN_DONE = 'Autorisation retirée. Le refus reviendra au prochain usage de ce dossier.';

/** Endroit où un refus a été vu, dit pour une personne (« partage de projets », « documents », « synchronisation »). */
export function whereText(m: Pick<StationMount, 'place' | 'seenIn'>): string {
  const where = m.seenIn ?? m.place;
  return where === 'partage' ? 'partage de projets' : where === 'synchronisation' ? 'synchronisation' : 'documents';
}

/** Clé d'une ligne pour React : jamais affichée. */
export function mountKey(m: Pick<StationMount, 'place' | 'path'>): string {
  return `${m.place}\u0000${m.path}`;
}

/** Le bouton « Autoriser » de la fenêtre : inactif tant que la case n'est pas cochée, et pendant l'appel. */
export function canConfirmAllow(acknowledged: boolean, busy: boolean): boolean {
  return acknowledged && !busy;
}

type Api = typeof Call;

/**
 * Autorise un dossier refusé : `path` est celui du refus, tel quel ; `acknowledged: true` seulement quand la case est cochée
 * (le serveur refuse sinon). Sans la case : aucun appel. Rend les listes à mettre à la place des anciennes.
 */
export async function allowMount(api: Api, mount: Pick<StationMount, 'place' | 'path'>, acknowledged: boolean): Promise<StationMounts> {
  if (!acknowledged) throw new Error('Cochez la case pour confirmer que vous avez monté ce disque vous-même.');
  return api('workspace.allowMount', { place: mount.place, path: mount.path, acknowledged: true });
}

/** Retire l'autorisation d'un dossier : `path` tel quel. Rend les listes à mettre à la place des anciennes. */
export async function forgetMount(api: Api, mount: Pick<StationMount, 'place' | 'path'>): Promise<StationMounts> {
  return api('workspace.forgetMount', { place: mount.place, path: mount.path });
}
