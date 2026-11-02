/**
 * Champ « description » d'une carte (T7c) : le même texte qu'avant, avec une barre qui pose des marques simples et un bouton qui montre
 * le rendu. Mêmes `id`, `aria-describedby`, `aria-labelledby` et `aria-invalid` que `FieldInput` (le conteneur `FormField` les pose).
 * Le texte saisi est la seule valeur : l'aperçu ne l'altère jamais.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button } from '../../components/ui';
import { RichText } from './RichText';
import {
  RICH_BOLD, RICH_BULLETS, RICH_HEADING, RICH_HINT, RICH_ITALIC, RICH_NUMBERS, RICH_PREVIEW, RICH_PREVIEW_EMPTY, RICH_PREVIEW_ON, RICH_TOOLBAR_LABEL,
  applyGesture, type RichGesture,
} from './rich-text-text';
import './rich-text.css';

const GESTURES: ReadonlyArray<[RichGesture, string]> = [
  ['bold', RICH_BOLD],
  ['italic', RICH_ITALIC],
  ['heading', RICH_HEADING],
  ['bullets', RICH_BULLETS],
  ['numbers', RICH_NUMBERS],
];

export function DescriptionField({
  id,
  name,
  value,
  onChange,
  readOnly,
  'aria-describedby': describedBy,
  'aria-labelledby': labelledBy,
  'aria-invalid': invalid,
}: {
  id: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean | undefined;
  'aria-describedby'?: string | undefined;
  'aria-labelledby'?: string | undefined;
  'aria-invalid'?: boolean | undefined;
}) {
  const [preview, setPreview] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const pending = useRef<{ start: number; end: number } | null>(null);
  // Une erreur de champ doit pouvoir recevoir le focus : on revient à la saisie.
  useEffect(() => {
    if (invalid) setPreview(false);
  }, [invalid]);
  useLayoutEffect(() => {
    const sel = pending.current;
    if (sel && area.current) {
      area.current.focus();
      area.current.setSelectionRange(sel.start, sel.end);
    }
    pending.current = null;
  });

  if (readOnly) {
    return value.trim() ? <RichText text={value} id={id} labelledBy={labelledBy} /> : <div id={id} className="muted small" role="group" aria-labelledby={labelledBy}>—</div>;
  }
  const apply = (g: RichGesture): void => {
    const el = area.current;
    if (!el) return;
    const r = applyGesture(value, el.selectionStart, el.selectionEnd, g);
    pending.current = { start: r.start, end: r.end };
    onChange(r.value);
  };
  return (
    <div className="rich-text-field">
      <div className="rich-text-bar" role="toolbar" aria-label={RICH_TOOLBAR_LABEL}>
        {GESTURES.map(([g, label]) => (
          <Button key={g} size="sm" type="button" disabled={preview} onClick={() => apply(g)} data-gesture={g}>
            {label}
          </Button>
        ))}
        <Button size="sm" type="button" aria-pressed={preview} onClick={() => setPreview(!preview)} data-testid="rich-preview-toggle">
          {RICH_PREVIEW}
        </Button>
      </div>
      <textarea
        ref={area}
        id={id}
        name={name}
        rows={6}
        hidden={preview}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={describedBy}
        aria-labelledby={labelledBy}
        aria-invalid={invalid}
      />
      {preview && (
        <>
          {value.trim() ? <RichText text={value} /> : <p className="muted small rich-text-note">{RICH_PREVIEW_EMPTY}</p>}
          <p className="muted small rich-text-note" role="status">{RICH_PREVIEW_ON}</p>
        </>
      )}
      {!preview && <p className="muted small rich-text-note">{RICH_HINT}</p>}
    </div>
  );
}
