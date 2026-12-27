/**
 * Case de texte d'une composition (D-673) : tant que la personne n'y écrit pas, elle lit le nom de la donnée placée (« ‹Projet — Nom› ») et
 * non son repère. Le texte de la case ne change jamais ; seul un calque se pose dessus, retiré dès que la case reçoit le focus.
 */
import { createContext, useContext, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import type { Binding } from '../../../../core/contracts/api/documents';
import './slot-input.css';
import { readableText } from '../../../../core/documents/template-slots';

/** Données placées dans le modèle en cours d'écriture. */
export const PlacedData = createContext<readonly Binding[]>([]);

export function SlotInput({ className, value, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value'> & { value: string }) {
  const shown = readableText(value, useContext(PlacedData));
  return (
    <span className="slot-input">
      <input {...rest} type="text" value={value} className={className} title={shown === value ? undefined : shown} />
      {shown !== value && <span aria-hidden="true" className={`slot-input-shown${className ? ` ${className}` : ''}`} style={rest.style}>{shown}</span>}
    </span>
  );
}

/** Même calque sur une case de plusieurs lignes, comme celles d'un tableau de page Word (D-677). */
export function SlotArea({ value, ...rest }: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value'> & { value: string }) {
  const shown = readableText(value, useContext(PlacedData));
  return (
    <span className="slot-input slot-area">
      <textarea {...rest} value={value} title={shown === value ? rest.title : shown} />
      {shown !== value && <span aria-hidden="true" className="slot-input-shown">{shown}</span>}
    </span>
  );
}
