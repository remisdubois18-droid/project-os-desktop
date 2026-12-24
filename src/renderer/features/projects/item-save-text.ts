/**
 * Ce que la fiche dit de son enregistrement (D-478, ERG-07) : une seule phrase, toujours au même endroit, et ce qui est annoncé aux
 * lecteurs d'écran (jamais une annonce par champ enregistré). Fonctions pures.
 */
import type { FieldValue, Item } from '../../../core/contracts/entities';
import type { ObjectTypeDef } from '../../../core/contracts/method';
import type { ItemNames } from '../../../core/domain/fields';
import type { ApiError } from '../../api/client';
import type { AutosaveSnapshot } from './item-autosave';
import { issuePlace } from './item-issues';
import { keyLabel, shownValue, type ItemKey } from './item-merge';

export const SAVE_IDLE = 'Chaque champ s’enregistre quand vous le quittez.';
export const SAVE_TYPING = 'Votre saisie s’enregistre en quittant le champ.';
export const SAVE_SENDING = 'Enregistrement…';
export const SAVE_RETRY = 'Réessayer';
export const UNDO_LABEL = 'Annuler la dernière modification';
export const ANNOUNCE_SAVED = 'Modifications enregistrées.';

/** « 14 h 32 ». */
export function clockText(at: Date): string {
  return `${at.getHours()} h ${String(at.getMinutes()).padStart(2, '0')}`;
}

export interface SaveState {
  kind: 'idle' | 'typing' | 'sending' | 'saved' | 'undone' | 'blocked' | 'failed';
  text: string;
}

const named = (labels: readonly string[]) => labels.map((l) => `« ${l} »`).join(', ');

export function saveState(s: AutosaveSnapshot, type: ObjectTypeDef): SaveState {
  if (s.failure) return { kind: 'failed', text: `Non enregistré : ${s.failure.message}` };
  const rest = s.savedAt && !s.pending ? ' Le reste est enregistré.' : '';
  if (s.conflicts.length > 0) {
    return { kind: 'blocked', text: `Non enregistré : ${named(s.conflicts.map((c) => c.label))} a changé ailleurs. Choisissez la valeur à garder, en haut de la fiche.${rest}` };
  }
  if (s.held.size > 0) {
    const labels = named([...s.held.keys()].map((k) => keyLabel(type, k)));
    // Champ non touché en cause (élément déjà incomplet) : la phrase le nomme, son message est sous lui.
    const others = new Set<string>();
    for (const [key, issues] of s.held) {
      for (const i of issues) {
        const place = issuePlace(type, i.path);
        if (place && place !== key && !s.held.has(place) && !i.path?.startsWith('rules.')) others.add(keyLabel(type, place));
      }
    }
    if (others.size > 0) return { kind: 'blocked', text: `Non enregistré : ${labels}. Complétez d’abord ${named([...others])}.${rest}` };
    return { kind: 'blocked', text: `Non enregistré : ${labels}, à corriger.${rest}` };
  }
  if (s.sending) return { kind: 'sending', text: SAVE_SENDING };
  if (s.dirty) return { kind: 'typing', text: SAVE_TYPING };
  const saved = s.savedAt ? `Enregistré à ${clockText(s.savedAt)}` : null;
  if (s.undone) {
    const kept = s.undone.skipped.length ? `${named(s.undone.skipped)} a changé ailleurs depuis : valeur gardée.` : '';
    const names = named(s.undone.labels);
    const back = !s.undone.labels.length ? '' : s.undone.saved ? `${saved ? `${saved}. ` : ''}Valeur d’avant remise : ${names}.` : `Saisie retirée : ${names}.`;
    const refused = s.undone.refused ? `Retour en arrière impossible : ${s.undone.refused}` : '';
    return { kind: 'undone', text: [back, kept, refused].filter(Boolean).join(' ') };
  }
  return saved ? { kind: 'saved', text: saved } : { kind: 'idle', text: SAVE_IDLE };
}

export interface Announcement {
  text: string;
  /** Un enregistrement réussi a déjà été dit : les suivants restent muets. */
  savedTold: boolean;
}
export const NOTHING_ANNOUNCED: Announcement = { text: '', savedTold: false };

/** Annonce suivante : tout empêchement et tout retour en arrière ; un enregistrement réussi, une fois, puis seulement après un empêchement. */
export function nextAnnouncement(before: Announcement, state: SaveState): Announcement {
  switch (state.kind) {
    case 'blocked':
    case 'failed':
      return { text: state.text, savedTold: false };
    case 'undone':
      return { text: state.text, savedTold: true };
    case 'saved':
      return before.savedTold ? before : { text: ANNOUNCE_SAVED, savedTold: true };
    default:
      return before;
  }
}

/**
 * Notification d'une saisie valide refusée après la fermeture de la fiche : l'élément, et chaque valeur perdue. Espace fermé entre-temps
 * (verrouillage, D-481) : ni titre ni valeur, la notification resterait lisible par-dessus l'accueil.
 */
export function lostNotice(
  item: Pick<Item, 'title' | 'ref'>,
  type: ObjectTypeDef,
  lost: readonly { key: ItemKey; label: string; value: FieldValue }[],
  error: ApiError | null,
  phaseLabel: (key: string | null) => string,
  names?: ItemNames,
): { title: string; lines: string[] } {
  if (error?.code === 'WORKSPACE_NOT_OPEN') return { title: 'Une saisie n’a pas été enregistrée : l’Espace de travail s’est fermé avant.', lines: [] };
  return {
    title: `« ${item.title} » : une saisie n’a pas été enregistrée (${item.ref})`,
    lines: [...lost.map((l) => `${l.label} : ${shownValue(type, l.key, l.value, phaseLabel, names)}`), ...(error ? [error.message] : [])],
  };
}
