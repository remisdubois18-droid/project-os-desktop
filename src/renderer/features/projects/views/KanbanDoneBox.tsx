/**
 * Case « Terminé » (D3, UC-16) : la case de la carte du tableau et de la fiche, le mot et la date de la carte terminée, la
 * section de la fiche. Un simple repère du tableau (D-66) : cela ne change ni l'étape, ni l'avancement du projet. Mot visible
 * « Terminé », nom accessible « Terminé : A-3 — {titre} » (référence et titre en entier), aucune icône. Pas de `disabled` sur
 * l'élément qui a le focus : `aria-busy` pendant l'écriture. Deux niveaux pour la fiche : `ItemDoneView` (affichage pur, essayé
 * sans écran) et `ItemDoneSection` (lecture, droits, geste).
 */
import { useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { cardHasDoneBox, doneAnnouncement, doneDateSentence, DONE_NOTE, markedOnBoard } from '../../../../core/domain/board-done';
import { useProjectActive } from '../CardComments';
import { DONE_BOX_LABEL, DONE_NOTE_TITLE, doneBoxName } from './kanban-done-messages';
import { useDoneState } from './use-done-state';
import './kanban-done.css';

export interface DoneBoxHandlers {
  busy: boolean;
  /** Phrase d'échec de la dernière écriture, près de la case ; `null` sinon. */
  error: string | null;
  onChange: (next: boolean) => void;
  /** Le focus entre dans la case / en sort pour un autre élément (`true`) : le tableau sait si la case avait le focus. */
  onFocus: () => void;
  onBlur: (toOtherElement: boolean) => void;
}

export function KanbanDoneBox({ itemRef, title, done, busy, onChange, onFocus, onBlur }: { itemRef: string; title: string; done: boolean; busy: boolean; onChange: (next: boolean) => void; onFocus?: () => void; onBlur?: (toOtherElement: boolean) => void }) {
  return (
    <label className="kanban-done-box">
      <input
        type="checkbox"
        checked={done}
        aria-label={doneBoxName(itemRef, title)}
        {...(busy ? { 'aria-busy': true } : {})}
        data-testid="kanban-done-box"
        onChange={(e) => onChange(e.target.checked)}
        {...(onFocus ? { onFocus } : {})}
        {...(onBlur ? { onBlur: (e: { relatedTarget: EventTarget | null }) => onBlur(e.relatedTarget !== null) } : {})}
      />
      <span>{DONE_BOX_LABEL}</span>
    </label>
  );
}

/** Le mot « Terminée » et la date de la carte (« Terminée le 12/10/2026 »), ou le mot seul quand l'instant est illisible. */
export function DoneMark({ doneAt }: { doneAt: string | null | undefined }) {
  return (
    <span className="kanban-done-mark small" data-testid="kanban-done-mark">
      {doneDateSentence(doneAt)}
    </span>
  );
}

/** Section « Terminé » de la fiche (affichage pur). `box: null` : lecture seule, le mot sans la case. */
export function ItemDoneView({ itemRef, title, isDone, doneAt, box, status = '' }: { itemRef: string; title: string; isDone: boolean; doneAt: string | null; box: DoneBoxHandlers | null; status?: string }) {
  return (
    <section className="item-done-section" data-testid="item-done-section" {...(isDone ? { 'data-done': 'true' } : {})}>
      <h3>{DONE_NOTE_TITLE}</h3>
      {box && <KanbanDoneBox itemRef={itemRef} title={title} done={isDone} busy={box.busy} onChange={box.onChange} onFocus={box.onFocus} onBlur={box.onBlur} />}
      {isDone && <DoneMark doneAt={doneAt} />}
      {box?.error && (
        <p className="kanban-done-error small" role="alert">
          {box.error}
        </p>
      )}
      <p className="small muted">{DONE_NOTE}</p>
      <p className="sr-only" role="status" aria-live="polite" data-testid="item-done-status">
        {status}
      </p>
    </section>
  );
}

/** Section de la fiche d'une carte : seulement pour une carte qui peut porter la case et si le compte lit les marques. */
export function ItemDoneSection({ item, def, projectId }: { item: Item; def: MethodDefinition; projectId: string }) {
  const [status, setStatus] = useState('');
  const active = useProjectActive(projectId);
  const done = useDoneState({ projectId, readOnly: !active || !!item.deletedAt, copy: false });
  if (!cardHasDoneBox(def, item.typeKey) || done.limited || !done.ready) return null;
  const isDone = markedOnBoard(done.rows, [item.id]).has(item.id);
  const doneAt = done.rows.find((r) => r.itemId === item.id)?.doneAt ?? null;
  if (!done.canSet && !isDone) return null;
  const box: DoneBoxHandlers | null = done.canSet
    ? {
        busy: done.busy(item.id),
        error: done.errorOf(item.id),
        onChange: (next) => void done.set(item, next).then((r) => r && setStatus(r.ok ? doneAnnouncement(item.ref, r.done) : r.message)),
        onFocus: () => undefined,
        onBlur: () => undefined,
      }
    : null;
  return <ItemDoneView itemRef={item.ref} title={item.title} isDone={isDone} doneAt={doneAt} box={box} status={status} />;
}
