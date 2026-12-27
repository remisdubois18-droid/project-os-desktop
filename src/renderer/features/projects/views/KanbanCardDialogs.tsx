/** Fenêtres ouvertes depuis le menu d'une carte (D-552, D-554) : modifier rapidement, déplacer vers une colonne, choisir une couverture. */
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import type { BoardCover } from '../../../../core/contracts/api/boards';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { COVER_IMAGE_MAX_BYTES, isCoverImage } from '../../../../core/domain/board-look';
import type { LabelColorKey } from '../../../../core/domain/labels';
import { findType } from '../../../../core/domain/method-model';
import { call, toApiError, withBatch } from '../../../api/client';
import { refusalText } from '../../../api/refusal';
import { useQuery } from '../../../api/hooks';
import { usePeople } from '../../../components/people-context';
import { PersonInput } from '../../../components/PersonInput';
import { Button, FormField, Modal, Spinner } from '../../../components/ui';
import { CoverImage } from '../../../components/CoverImage';
import { KanbanColorChoice } from './KanbanColorChoice';
import { touchesDates } from '../tasks/late-successors';
import { SAVE_AGAIN, TITLE, changedElsewhere, saveQuickEdit, valueOf, type Typed } from './quick-edit';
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
      setError(refusalText(toApiError(e)));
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

/** `item` est relu pendant la saisie : un champ que la personne n'a pas touché suit la carte ; les autres gardent ce qu'elle a tapé. */
export function KanbanQuickEdit({ item, def, onClose, onSaved }: { item: Item; def: MethodDefinition; onClose: () => void; /** `dates` : une date du planning a été enregistrée. */ onSaved: (dates: boolean) => void }) {
  const id = useId();
  const people = usePeople();
  const type = findType(def, item.typeKey);
  const field = (key: string | undefined) => type?.fields.find((f) => f.key === key && !f.formula);
  const person = field(type?.roles?.assignee);
  const priority = field(type?.roles?.priority);
  const due = field(type?.roles?.due ?? type?.roles?.date);
  const [typed, setTyped] = useState<Typed>({});
  const { busy, error, setError, save } = useSave(() => onSaved(due !== undefined && typed[due.key] !== undefined && touchesDates(def, item.typeKey, [due.key])));
  const shown = (key: string): string => typed[key]?.value ?? valueOf(item, key);
  const set = (key: string) => (value: string) => setTyped((t) => ({ ...t, [key]: { value, base: t[key]?.base ?? valueOf(item, key) } }));
  const submit = () => {
    const title = shown(TITLE).trim();
    if (title === '') return setError('Le titre est obligatoire.');
    const mine: Typed = typed[TITLE] ? { ...typed, [TITLE]: { ...typed[TITLE], value: title } } : typed;
    if (Object.entries(mine).every(([key, t]) => t.value === valueOf(item, key))) return onClose();
    void save(async () => {
      const { changed } = await saveQuickEdit(withBatch, item.id, mine);
      if (changed.length === 0) return;
      setTyped({ ...mine, ...Object.fromEntries(changed.map((c) => [c.key, { value: mine[c.key]!.value, base: c.now }])) });
      throw new Error([...changed.map((c) => changedElsewhere(field(c.key) ?? null, c.now)), SAVE_AGAIN].join(' '));
    });
  };
  return (
    <CardFormModal title={`Modifier ${item.ref}`} submit="Enregistrer" busy={busy} error={error} onSubmit={submit} onClose={onClose}>
      <FormField label="Titre" htmlFor={`${id}-title`}>
        <input id={`${id}-title`} type="text" value={shown(TITLE)} maxLength={500} autoComplete="off" data-autofocus="" onChange={(e) => set(TITLE)(e.target.value)} />
      </FormField>
      {person && (
        <FormField label={person.label} htmlFor={`${id}-person`}>
          <PersonInput id={`${id}-person`} value={shown(person.key)} choices={people} onChange={set(person.key)} />
        </FormField>
      )}
      {priority && (
        <FormField label={priority.label} htmlFor={`${id}-priority`}>
          <select id={`${id}-priority`} value={shown(priority.key)} onChange={(e) => set(priority.key)(e.target.value)}>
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
          <input id={`${id}-due`} type="date" value={shown(due.key)} onChange={(e) => set(due.key)(e.target.value)} />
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
        <select id={`${id}-column`} value={column} data-autofocus="" onChange={(e) => setColumn(e.target.value)}>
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
