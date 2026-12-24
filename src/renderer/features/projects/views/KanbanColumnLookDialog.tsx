/** Réglages d'une colonne (D-551) : couleur, consigne et nombre minimum de cartes. Le minimum prévient, il ne bloque rien. */
import { useId, useState } from 'react';
import type { LabelColorKey } from '../../../../core/domain/labels';
import { COLUMN_NOTE_MAX, MIN_PROBLEM, type ColumnLook } from '../../../../core/domain/board-look';
import { limitProblem } from '../../../../core/domain/board-limits';
import { call, toApiError } from '../../../api/client';
import { FormField } from '../../../components/ui';
import { CardFormModal } from './KanbanCardDialogs';
import { KanbanColorChoice } from './KanbanColorChoice';

export function KanbanColumnLookDialog({ projectId, viewKey, column, look, onClose }: { projectId: string; viewKey: string; column: { key: string; label: string }; look: ColumnLook; onClose: () => void }) {
  const id = useId();
  const [color, setColor] = useState(look.color as LabelColorKey | null);
  const [note, setNote] = useState(look.note);
  const [min, setMin] = useState(look.minCards === null ? '' : String(look.minCards));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    const minCards = min.trim() === '' ? null : Number(min);
    if (minCards !== null && limitProblem(minCards) !== null) return setError(MIN_PROBLEM);
    setBusy(true);
    setError('');
    try {
      await call('board.setColumnLook', { projectId, viewKey, columnId: column.key, color, note: note.trim(), minCards });
      onClose();
    } catch (e) {
      const err = toApiError(e);
      setError(err.reasons?.[0] ?? err.message);
      setBusy(false);
    }
  };
  return (
    <CardFormModal title={`Colonne « ${column.label} »`} submit="Enregistrer" busy={busy} error={error} onSubmit={() => void submit()} onClose={onClose}>
      <KanbanColorChoice name="kanban-column-color" value={color} none="Aucune" onChange={setColor} />
      <FormField label="Consigne, écrite sous le nom de la colonne" htmlFor={`${id}-note`}>
        <textarea id={`${id}-note`} rows={3} maxLength={COLUMN_NOTE_MAX} value={note} placeholder="Exemple : relue par une deuxième personne" onChange={(e) => setNote(e.target.value)} />
      </FormField>
      <FormField label="Nombre minimum de cartes" htmlFor={`${id}-min`}>
        <input id={`${id}-min`} type="number" inputMode="numeric" min={1} max={999} step={1} value={min} autoComplete="off" onChange={(e) => setMin(e.target.value)} />
      </FormField>
      <p className="small muted">En dessous du minimum, la colonne le signale. Rien n’est bloqué.</p>
    </CardFormModal>
  );
}
