/**
 * Case de texte d'un modèle (D-673, D-755) : la personne lit et écrit avec le nom des données placées (« ‹Projet — Nom› »), jamais avec leur
 * repère. Le texte rendu à l'écran qui l'emploie garde ses repères ; un nom s'efface d'un coup (`editedText`).
 */
import { createContext, useContext, useLayoutEffect, useRef, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import type { Binding } from '../../../../core/contracts/api/documents';
import './slot-input.css';
import { editedText, readableText } from '../../../../core/documents/template-slots';

/** Données placées dans le modèle en cours d'écriture. */
export const PlacedData = createContext<readonly Binding[]>([]);

type Field = HTMLInputElement | HTMLTextAreaElement;
type OnText = (e: { target: { value: string } }) => void;

/** Lecture d'un texte, et retour de ce qui y est écrit ; le curseur reste où la personne écrit, même quand un nom entier part. */
function useSlotText<T extends Field>(value: string, onChange: OnText | undefined) {
  const placed = useContext(PlacedData);
  const field = useRef<T>(null);
  const caret = useRef<number | null>(null);
  const shown = readableText(value, placed);
  useLayoutEffect(() => {
    if (caret.current !== null && document.activeElement === field.current) field.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });
  return {
    field,
    shown,
    change: (e: { target: { value: string } }) => {
      const next = editedText(value, placed, e.target.value);
      if (readableText(next.text, placed) !== e.target.value) caret.current = next.caret;
      onChange?.({ target: { value: next.text } });
    },
  };
}

export function SlotInput({ value, onChange, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> & { value: string; onChange?: OnText }) {
  const { field, shown, change } = useSlotText<HTMLInputElement>(value, onChange);
  return (
    <span className="slot-input">
      <input {...rest} ref={field} type="text" value={shown} onChange={change} />
    </span>
  );
}

/** Case de plusieurs lignes, comme celles d'un tableau de page Word. */
export function SlotArea({ value, onChange, ...rest }: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & { value: string; onChange?: OnText }) {
  const { field, shown, change } = useSlotText<HTMLTextAreaElement>(value, onChange);
  return (
    <span className="slot-input slot-area">
      <textarea {...rest} ref={field} value={shown} onChange={change} />
    </span>
  );
}
