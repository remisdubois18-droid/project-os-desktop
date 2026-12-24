/** Fenêtres ouvertes depuis le menu d'une carte (D-552, D-554) : modifier rapidement, déplacer vers une colonne, choisir une couverture. */
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import type { BoardCover } from '../../../../core/contracts/api/boards';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { COVER_IMAGE_MAX_BYTES, isCoverImage } from '../../../../core/domain/board-look';
import type { LabelColorKey } from '../../../../core/domain/labels';
import { findType } from '../../../../core/domain/method-model';
import { call, toApiError } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { usePeople } from '../../../components/people-context';
import { PersonInput } from '../../../components/PersonInput';
import { Button, FormField, Modal, Spinner } from '../../../components/ui';
import { CoverImage } from './KanbanCardCover';
import { KanbanColorChoice } from './KanbanColorChoice';
import './kanban-look.css';

const CANCEL = 'Annuler';

/** Une écriture à la fois ; un refus reste écrit dans la fenêtre. */
function useSave(onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async (write: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await write();
      onDone();
    } catch (e) {
      const err = toApiError(e);
      setError([err.message, ...(err.reasons ?? []).filter((r) => r !== err.message)].join(' '));
      setBusy(false);
    }
  };
  return { busy, error, setError, save };
}

export function CardFormModal({ title, submit, busy, disabled = false, error, onSubmit, onClose, children }: { title: string; submit: string; busy: boolean; disabled?: boolean; error: string; onSubmit: () => void; onClose: () => void; children: ReactNode }) {
  const form = useId();
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{CANCEL}</Button>
          <Button type="submit" form={form} variant="primary" disabled={busy || disabled}>
            {submit}
          </Button>
        </>
      }
    >
      <form
        id={form}
        className="kanban-form"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        {children}
        {error && (
          <p className="kanban-form-error small" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}

const text = (v: unknown): string => (typeof v === 'string' ? v : '');

/** `item` est relu pendant la saisie : la fiche de l'ouverture sert de base, pour qu'une modification faite entre-temps soit refusée, jamais effacée. */
export function KanbanQuickEdit({ item: now, def, onClose, onSaved }: { item: Item; def: MethodDefinition; onClose: () => void; onSaved: () => void }) {
  const [item] = useState(now);
  const id = useId();
  const people = usePeople();
  const type = findType(def, item.typeKey);
  const field = (key: string | undefined) => type?.fields.find((f) => f.key === key && !f.formula);
  const person = field(type?.roles?.assignee);
  const priority = field(type?.roles?.priority);
  const due = field(type?.roles?.due ?? type?.roles?.date);
  const shown = [person, priority, due].filter((f) => f !== undefined);
  const [title, setTitle] = useState(item.title);
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(shown.map((f) => [f.key, text(item.fields[f.key])])));
  const { busy, error, setError, save } = useSave(onSaved);
  const set = (key: string) => (value: string) => setValues((v) => ({ ...v, [key]: value }));
  const submit = () => {
    if (title.trim() === '') return setError('Le titre est obligatoire.');
    const changed = Object.fromEntries(shown.filter((f) => values[f.key] !== text(item.fields[f.key])).map((f) => [f.key, values[f.key] || null]));
    const renamed = title.trim() !== item.title;
    if (!renamed && Object.keys(changed).length === 0) return onClose();
    void save(() => call('items.update', { id: item.id, rev: item.rev, ...(renamed ? { title: title.trim() } : {}), ...(Object.keys(changed).length > 0 ? { fields: changed } : {}) }));
  };
  return (
    <CardFormModal title={`Modifier ${item.ref}`} submit="Enregistrer" busy={busy} error={error} onSubmit={submit} onClose={onClose}>
      <FormField label="Titre" htmlFor={`${id}-title`}>
        <input id={`${id}-title`} type="text" value={title} maxLength={500} autoComplete="off" autoFocus onChange={(e) => setTitle(e.target.value)} />
      </FormField>
      {person && (
        <FormField label={person.label} htmlFor={`${id}-person`}>
          <PersonInput id={`${id}-person`} value={values[person.key]!} choices={people} onChange={set(person.key)} />
        </FormField>
      )}
      {priority && (
        <FormField label={priority.label} htmlFor={`${id}-priority`}>
          <select id={`${id}-priority`} value={values[priority.key]} onChange={(e) => set(priority.key)(e.target.value)}>
            <option value="">—</option>
            {(priority.options ?? []).map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </select>
        </FormField>
      )}
      {due && (
        <FormField label={due.label} htmlFor={`${id}-due`}>
          <input id={`${id}-due`} type="date" value={values[due.key]} onChange={(e) => set(due.key)(e.target.value)} />
        </FormField>
      )}
    </CardFormModal>
  );
}

export function KanbanMoveDialog({ item, columns, current, onMove, onClose }: { item: Item; columns: readonly { key: string; label: string }[]; current: string; onMove: (columnKey: string, at: 'top' | 'bottom') => void; onClose: () => void }) {
  const id = useId();
  const [column, setColumn] = useState(current);
  const [at, setAt] = useState<'top' | 'bottom'>('top');
  return (
    <CardFormModal title={`Déplacer ${item.ref}`} submit="Déplacer" busy={false} error="" onSubmit={() => onMove(column, at)} onClose={onClose}>
      <FormField label="Colonne" htmlFor={`${id}-column`}>
        <select id={`${id}-column`} value={column} autoFocus onChange={(e) => setColumn(e.target.value)}>
          {columns.map((c) => (
            <option key={c.key} value={c.key}>
              {c.key === current ? `${c.label} (colonne actuelle)` : c.label}
            </option>
          ))}
        </select>
      </FormField>
      <fieldset className="kanban-form-choices">
        <legend>Place</legend>
        {(['top', 'bottom'] as const).map((place) => (
          <label key={place}>
            <input type="radio" name={`${id}-place`} checked={at === place} onChange={() => setAt(place)} />
            {place === 'top' ? 'En haut' : 'En bas'}
          </label>
        ))}
      </fieldset>
    </CardFormModal>
  );
}

type Choice = { color: LabelColorKey } | { fileId: string } | null;

export function KanbanCoverDialog({ item, cover, onClose, onSaved }: { item: Item; cover: BoardCover | undefined; onClose: () => void; onSaved: () => void }) {
  const files = useQuery(() => call('cardfile.list', { itemId: item.id }), [item.id]);
  const [choice, setChoice] = useState<Choice>(() => (!cover ? null : 'color' in cover ? { color: cover.color } : { fileId: cover.fileId }));
  const { busy, error, save } = useSave(onSaved);
  const images = (files.data?.files ?? []).filter((f) => isCoverImage(f.fileName) && f.size <= COVER_IMAGE_MAX_BYTES);
  return (
    <CardFormModal title={`Couverture de ${item.ref}`} submit="Enregistrer" busy={busy} error={error} onSubmit={() => void save(() => call('board.setCover', { itemId: item.id, cover: choice }))} onClose={onClose}>
      <KanbanColorChoice name="kanban-cover-color" value={choice && 'color' in choice ? choice.color : choice ? '' : null} none="Aucune" onChange={(color) => setChoice(color ? { color } : null)} />
      <fieldset className="kanban-form-choices">
        <legend>Image jointe à la carte</legend>
        {files.data === undefined && !files.failed && <Spinner />}
        {files.failed && <p className="small muted">Les pièces jointes n’ont pas pu être lues.</p>}
        {files.data !== undefined && images.length === 0 && <p className="small muted">Aucune image de 5 Mo au plus. Ajoutez-en une dans les pièces jointes de la fiche.</p>}
        <div className="kanban-cover-choices">
          {images.map((f) => (
            <label key={f.id}>
              <input type="radio" name="kanban-cover-file" checked={choice !== null && 'fileId' in choice && choice.fileId === f.id} onChange={() => setChoice({ fileId: f.id })} />
              <CoverImage fileId={f.id} />
              <span className="small">{f.fileName}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </CardFormModal>
  );
}
