/**
 * Dernier champ où la personne a écrit dans l'éditeur de modèle : « Insérer une donnée » y pose son texte, à la place du curseur, alors
 * que le clic sur le bouton a déjà déplacé le focus.
 */
import { useRef, type FocusEvent } from 'react';

type Field = HTMLInputElement | HTMLTextAreaElement;

const isField = (x: EventTarget | null): x is Field => x instanceof HTMLTextAreaElement || (x instanceof HTMLInputElement && x.type === 'text');

/** Écrit comme une frappe : l'écran reçoit l'événement et garde la valeur dans son propre état. */
function type(field: Field, text: string): void {
  const from = field.selectionStart ?? field.value.length;
  const to = field.selectionEnd ?? from;
  const next = field.value.slice(0, from) + text + field.value.slice(to);
  const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(field, next);
  field.focus({ preventScroll: true });
  field.setSelectionRange(from + text.length, from + text.length);
  // En dernier : une case qui montre le nom des données (`SlotInput`) replace elle-même le curseur après lui.
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

export interface LastField {
  onFocus: (e: FocusEvent<HTMLElement>) => void;
  /** Faux : aucun champ n'a encore été choisi (ou il n'est plus à l'écran). */
  insert: (text: string) => boolean;
}

export function useLastField(): LastField {
  const last = useRef<Field | null>(null);
  return {
    onFocus: (e) => {
      // Un champ qui ne reçoit pas de donnée (description d'une image, nom d'une feuille) se déclare par `data-no-insert`.
      if (isField(e.target) && !e.target.closest('[data-no-insert]')) last.current = e.target;
      else if (e.target.isContentEditable) last.current = null;
    },
    insert: (text) => {
      const field = last.current;
      if (!field?.isConnected || field.disabled || field.readOnly || field.closest('[inert]')) return false;
      type(field, text);
      return true;
    },
  };
}
