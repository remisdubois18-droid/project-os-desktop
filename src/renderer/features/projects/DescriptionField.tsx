/**
 * Champ « description » d'une carte (T7c) : le même texte qu'avant, avec une barre qui pose des marques simples et un bouton qui montre
 * le rendu. Mêmes `id`, `aria-describedby`, `aria-labelledby` et `aria-invalid` que `FieldInput` (le conteneur `FormField` les pose).
 * Le texte saisi est la seule valeur : l'aperçu ne l'altère jamais.
 *
 * EDITEUR (D-258) : la saisie se fait par défaut dans l'éditeur riche (`components/rich-editor/`), qui écrit le MÊME texte, avec les
 * mêmes marques ; la zone de texte de T7c reste derrière le bouton « Modifier le texte avec ses marques ». Passer de l'une à l'autre
 * n'écrit rien.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button } from '../../components/ui';
import { RichEditor } from '../../components/rich-editor/RichEditor';
import { RICH_EDITOR_MARKS_MODE } from '../../components/rich-editor/labels';
import { RichText } from './RichText';
import {
  RICH_BOLD, RICH_BULLETS, RICH_HEADING, RICH_HINT, RICH_ITALIC, RICH_LINK, RICH_NUMBERS, RICH_PREVIEW, RICH_PREVIEW_EMPTY, RICH_PREVIEW_ON, RICH_TOOLBAR_LABEL, RICH_UNDERLINE,
  applyGesture, type RichGesture,
} from './rich-text-text';
import './rich-text.css';

const GESTURES: ReadonlyArray<[RichGesture, string]> = [
  ['bold', RICH_BOLD],
  ['italic', RICH_ITALIC],
  ['underline', RICH_UNDERLINE],
  ['heading', RICH_HEADING],
  ['bullets', RICH_BULLETS],
  ['numbers', RICH_NUMBERS],
  ['link', RICH_LINK],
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
  // Saisie « avec ses marques » (zone de texte de T7c) ou, par défaut, éditeur riche. La bascule ne touche jamais la valeur.
  const [marksMode, setMarksMode] = useState(false);
  const switched = useRef(false);
  const switchMode = (marks: boolean): void => {
    switched.current = true;
    setPreview(false);
    setMarksMode(marks);
  };
  // Après une bascule, le curseur va dans la zone qui vient d'apparaître (le bouton cliqué n'existe plus).
  useEffect(() => {
    if (!switched.current) return;
    switched.current = false;
    const el = document.getElementById(id);
    (el?.matches('textarea') ? el : el?.querySelector<HTMLElement>('[tabindex]'))?.focus();
  }, [marksMode, id]);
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
  if (!marksMode) {
    return (
      <RichEditor
        id={id}
        value={value}
        onChange={onChange}
        toolbarLabel={RICH_TOOLBAR_LABEL}
        onMarksMode={() => switchMode(true)}
        aria-describedby={describedBy}
        aria-labelledby={labelledBy}
        aria-invalid={invalid}
      />
    );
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
        <Button size="sm" type="button" aria-pressed={true} onClick={() => switchMode(false)} data-testid="rich-marks-toggle">
          {RICH_EDITOR_MARKS_MODE}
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
