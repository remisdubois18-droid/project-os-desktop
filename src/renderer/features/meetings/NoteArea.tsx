/**
 * Champ de notes avec listes et cases (D-1071) : trois boutons, Entrée qui continue la liste, et les cases à cocher d'un clic sous le texte. Le
 * texte reste lisible partout (`note-text.ts`). « Annuler » et Ctrl+Z (D-1109, D-1261) : une liste posée par l'écran échappe à l'annulation du
 * navigateur, le champ tient donc sa propre pile.
 */
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { caretAfter } from '../../../core/domain/shared-text';
import { continueNoteList, noteBoxes, setNoteBox, toggleNoteMark, type NoteEdit, type NoteMark } from '../../../core/meetings/note-text';
import { Button } from '../../components/ui';
import { UndoButtons } from '../../components/undo/UndoButtons';
import { typingSource } from '../../components/undo/typing-source';
import { trackChange, tracked, trackStep, type UndoStep } from '../../components/undo/undo-history';
import './notes.css';

const TOOLS: { mark: NoteMark; sign: string; label: string }[] = [
  { mark: 'bullet', sign: '•', label: 'Liste' },
  { mark: 'number', sign: '1.', label: 'Liste numérotée' },
  { mark: 'box', sign: '☐', label: 'Cases à cocher' },
];

export function NoteArea({ id, value, rows, editable, what, onChange, onLeave, maxLength }: { id: string; value: string; rows: number; editable: boolean; /** Ce que le champ contient, pour le nom des boutons. */ what: string; onChange: (value: string) => void; /** Le champ est quitté : enregistrer. */ onLeave: () => void; maxLength?: number }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const caret = useCaret(field, value);
  const [typed, setTyped] = useState(() => tracked(value));
  // Texte venu d'ailleurs (autre personne, reprise après un arrêt) : « Annuler » ne le défait pas.
  const undo = typed.now === value ? typed : tracked(value);
  const change = (text: string, source: unknown) => {
    setTyped(trackChange(undo, text, source, Date.now()));
    onChange(text);
  };
  const step = (kind: UndoStep) => {
    const next = trackStep(undo, kind);
    if (next === undo) return;
    const end = lastChange(value, next.now);
    caret.wanted.current = { start: end, end };
    setTyped(next);
    onChange(next.now);
    field.current?.focus();
  };
  const apply = (e: NoteEdit | null): boolean => {
    if (!e || (maxLength !== undefined && e.text.length > maxLength)) return false;
    caret.wanted.current = { start: e.start, end: e.end };
    change(e.text, null);
    return true;
  };
  const here = (): NoteEdit => {
    const f = field.current!;
    return { text: value, start: f.selectionStart, end: f.selectionEnd };
  };
  const key = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing) return;
    if (apply(continueNoteList(here()))) e.preventDefault();
  };
  const boxes = noteBoxes(value);
  return (
    <div
      ref={box}
      className="note-area"
      onBlur={(e) => {
        // Vers les boutons du même champ, ou vers « Enregistrer », qui écrit lui-même : rien à faire.
        const to = e.relatedTarget as HTMLElement | null;
        if (!box.current?.contains(to) && !to?.closest('[data-note-save]')) onLeave();
      }}
    >
      {editable && (
        <div className="note-tools" role="group" aria-label={`Mise en forme : ${what}`}>
          {TOOLS.map((t) => (
            <Button
              key={t.mark}
              size="sm"
              variant="ghost"
              title={t.label}
              aria-label={`${t.label}, ${what}`}
              onClick={() => {
                const e = here();
                if (apply(toggleNoteMark(e, t.mark))) field.current!.focus();
              }}
            >
              <span aria-hidden="true" data-sign={t.sign} />
            </Button>
          ))}
          <UndoButtons history={undo.history} onStep={step} compact within=".note-area" fields="textarea" />
        </div>
      )}
      <textarea ref={field} id={id} rows={rows} value={value} disabled={!editable} maxLength={maxLength} onKeyDown={key} onSelect={caret.keep} onChange={(e) => {
        caret.keep();
        change(e.target.value, sameLines(value, e.target.value) ? typingSource() : null);
      }} />
      {boxes.length > 0 && (
        <ul className="note-boxes" aria-label={`Cases : ${what}`}>
          {boxes.map((b) => (
            <li key={b.line}>
              <label className="checkbox">
                <input type="checkbox" checked={b.done} disabled={!editable} onChange={(e) => change(setNoteBox(value, b.line, e.target.checked), null)} />
                <span className={b.done ? 'note-done' : undefined}>{b.text}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Une ligne de plus ou de moins fait sa propre entrée : « Annuler » défait une ligne à la fois, pas toute la réunion. */
const sameLines = (a: string, b: string): boolean => a.split('\n').length === b.split('\n').length;

/** Fin de ce qui diffère entre deux textes, dans le second : le curseur y revient. */
function lastChange(from: string, to: string): number {
  let tail = 0;
  while (tail < from.length && tail < to.length && from[from.length - 1 - tail] === to[to.length - 1 - tail]) tail++;
  let head = 0;
  while (head < to.length - tail && head < from.length - tail && from[head] === to[head]) head++;
  return Math.max(head, to.length - tail);
}

/**
 * Une valeur posée par le code renvoie le curseur à la fin : il revient à la place voulue. Un texte changé ailleurs (D-1205) le laisse dans la ligne où la
 * personne écrit : la suite de sa phrase irait sinon dans celle d'un collègue.
 */
function useCaret(field: RefObject<HTMLTextAreaElement | null>, value: string) {
  const wanted = useRef<{ start: number; end: number } | null>(null);
  const last = useRef<NoteEdit | null>(null);
  const keep = () => {
    const f = field.current;
    if (f) last.current = { text: f.value, start: f.selectionStart, end: f.selectionEnd };
  };
  useLayoutEffect(() => {
    const f = field.current;
    const at = last.current;
    const place = wanted.current ?? (at && at.text !== value && document.activeElement === f ? { start: caretAfter(at.text, value, at.start), end: caretAfter(at.text, value, at.end) } : null);
    wanted.current = null;
    if (!f || !place) return;
    f.setSelectionRange(place.start, place.end);
    last.current = { text: value, ...place };
  }, [value, field]);
  return { wanted, keep };
}

/** État d'un texte qui s'enregistre seul, lu par un lecteur d'écran seulement quand il a fini. */
export function SaveState({ dirty, state, joined }: { dirty: boolean; state: 'idle' | 'saving' | 'saved'; joined: boolean }) {
  return (
    <>
      {dirty ? <span className="small meetings-dirty">Modifications non enregistrées</span> : state === 'saved' && <span className="small muted" data-note-saved>Enregistré</span>}
      {joined && (
        <span className="small meetings-dirty" role="status">
          Ce texte a aussi été changé ailleurs : les deux saisies sont réunies, relisez-les.
        </span>
      )}
    </>
  );
}
