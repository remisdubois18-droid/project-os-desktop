/** Phrases d'une comparaison de fichier ou d'outil : qui est maître d'un champ, et ce qui n'est pas recréé d'office. */
import type { SheetInput } from './spreadsheet';

type Mode = SheetInput['mode'];

const masterWord = (master: 'project' | 'file', mode: Mode) => (master === 'project' ? 'Project OS' : mode === 'incoming' ? 'l’outil' : 'le fichier');

export const ERASED_NOTE = 'Vous avez effacé définitivement l’élément repris de cet enregistrement : il n’est pas recréé sans votre choix.';

/** Champ sans dernier état connu : nouveau dans une ligne déjà suivie, première synchronisation, ou ligne nouvelle. */
export function firstExchangeNote(master: 'project' | 'file', mode: Mode, what: 'field' | 'connection' | 'line'): string {
  const word = masterWord(master, mode);
  if (what === 'field') return `Champ encore jamais synchronisé : ${word} est maître.`;
  if (what === 'connection') return `Première synchronisation : ${word} est maître de ce champ.`;
  return `Ligne encore jamais synchronisée par cette connexion : ${word} est maître de ce champ.`;
}

export const projectReplacedNote = (mode: Mode): string =>
  mode === 'incoming'
    ? 'Modification faite dans Project OS remplacée par la valeur de l’outil : l’outil est maître de ce champ.'
    : 'Modification faite dans Project OS remplacée par la valeur du fichier : le fichier est maître de ce champ.';
