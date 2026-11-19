/**
 * Zone de saisie avec « @ » (BAO-21, étape 1 ; UC-16) : un `<textarea>` ordinaire (mêmes propriétés, même valeur, mêmes raccourcis)
 * qui, quand on tape « @ », propose les personnes de l'écran (`usePeople()`). Le choix écrit « @Nom » en clair dans le texte :
 * le commentaire reste du texte simple, rien d'autre n'est gardé. Hors contexte des personnes (`null`) : aucune liste, la saisie
 * reste libre.
 *
 * Clavier : flèches haut et bas pour parcourir la liste, Entrée (ou Tab) pour écrire le nom, Échap pour fermer la liste (sans fermer
 * la fenêtre qui contient la zone). Ctrl + Entrée garde son sens (publier ou enregistrer), liste ouverte ou non. Lecteur d'écran :
 * `aria-autocomplete`, `aria-controls`, `aria-activedescendant` et une zone d'état qui annonce le nombre de personnes proposées.
 * Le texte choisi est inscrit par l'événement natif `input` : le `onChange` du parent le reçoit comme une frappe.
 */
import { useId, useMemo, useRef, useState, type KeyboardEvent, type Ref, type TextareaHTMLAttributes } from 'react';
import { usePeople, type PersonChoice } from '../people-context';
import { insertMention, mentionAnnounce, mentionChosen, mentionProposals, mentionQuery, MENTION_LIST_LABEL } from './mentions-model';
import './mentions.css';

export type MentionTextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string; ref?: Ref<HTMLTextAreaElement> };

/** Inscrit `value` dans la zone comme une frappe (le `onChange` de React la reçoit), puis place le curseur. */
function typeInto(el: HTMLTextAreaElement, value: string, caret: number): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
  if (setter) setter.call(el, value);
  else el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.setSelectionRange(caret, caret);
}

export function MentionTextarea({ ref, value, onChange, onKeyDown, onSelect, onBlur, onClick, onKeyUp, ...rest }: MentionTextareaProps) {
  const people = usePeople();
  const own = useRef<HTMLTextAreaElement | null>(null);
  const listId = useId();
  const [caret, setCaret] = useState<number | null>(null);
  const [active, setActive] = useState(0);
  // Liste fermée par Échap pour ce « @ » : elle ne se rouvre qu'à un autre « @ ».
  const [dismissed, setDismissed] = useState<number | null>(null);
  const [said, setSaid] = useState('');

  const open = useMemo(() => {
    if (!people || people.length === 0 || caret === null) return null;
    const q = mentionQuery(value, caret);
    if (!q || q.start === dismissed) return null;
    return { ...q, proposals: mentionProposals(people, q.query) };
  }, [people, value, caret, dismissed]);
  const proposals = open?.proposals ?? [];
  const shown = open !== null && proposals.length > 0;
  const current = shown ? Math.min(active, proposals.length - 1) : -1;

  const track = (el: HTMLTextAreaElement) => {
    const at = el.selectionStart === el.selectionEnd ? el.selectionStart : null;
    if (at !== caret) setActive(0);
    setCaret(at);
  };

  const choose = (p: PersonChoice) => {
    const el = own.current;
    if (!el || !open || caret === null) return;
    const next = insertMention(value, open.start, caret, p.name);
    typeInto(el, next.value, next.caret);
    setCaret(next.caret);
    setActive(0);
    setSaid(mentionChosen(p.name.trim()));
    el.focus();
  };

  const keyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (shown && !(e.ctrlKey || e.metaKey || e.altKey)) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const n = proposals.length;
        setActive((current + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
        return;
      }
      if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') {
        e.preventDefault();
        choose(proposals[current]!);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setDismissed(open!.start);
        return;
      }
    }
    onKeyDown?.(e);
  };

  const optionId = (i: number) => `${listId}-o${i}`;
  return (
    <div className="mention-field">
      <textarea
        {...rest}
        ref={(el) => {
          own.current = el;
          if (typeof ref === 'function') ref(el);
          else if (ref) (ref as { current: HTMLTextAreaElement | null }).current = el;
        }}
        value={value}
        aria-autocomplete={people && people.length > 0 ? 'list' : undefined}
        aria-controls={shown ? listId : undefined}
        aria-activedescendant={shown ? optionId(current) : undefined}
        onChange={(e) => {
          track(e.currentTarget);
          onChange?.(e);
        }}
        onKeyDown={keyDown}
        onSelect={(e) => {
          track(e.currentTarget);
          onSelect?.(e);
        }}
        onKeyUp={(e) => {
          track(e.currentTarget);
          onKeyUp?.(e);
        }}
        onClick={(e) => {
          track(e.currentTarget);
          onClick?.(e);
        }}
        onBlur={(e) => {
          setCaret(null);
          onBlur?.(e);
        }}
      />
      {shown && (
        <ul id={listId} role="listbox" aria-label={MENTION_LIST_LABEL} className="mention-list" data-testid="mention-list">
          {proposals.map((p, i) => (
            <li
              key={p.name}
              id={optionId(i)}
              role="option"
              aria-selected={i === current}
              className="mention-option"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(p)}
            >
              {p.name}
            </li>
          ))}
        </ul>
      )}
      <span className="sr-only" role="status" aria-live="polite" data-testid="mention-status">
        {shown ? mentionAnnounce(proposals.length) : said}
      </span>
    </div>
  );
}
