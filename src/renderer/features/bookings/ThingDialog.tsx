/** Fiche d'une salle ou d'un matériel partagé (D-806). */
import { useId, useState, type FormEvent } from 'react';
import { THING_COUNT_MAX, THING_KIND_LABELS, THING_KINDS, THING_NAME_MAX, THING_NOTES_MAX, THING_PLACE_MAX, type ThingKind } from '../../../core/bookings';
import type { SharedThing } from '../../../core/contracts/api/bookings';
import { call, toApiError } from '../../api/client';
import { refusalText } from '../../api/refusal';
import { useToast } from '../../components/toast';
import { Button, FormField, Modal } from '../../components/ui';

/** Matériel d'un projet à rendre réservable : ce que la fiche nouvelle propose, à relire par la personne. */
export interface ThingStart {
  name: string;
  place: string;
  count: number;
  materialId: string;
}

const draftOf = (t: SharedThing | null, from?: ThingStart) => ({ name: t?.name ?? from?.name ?? '', kind: t?.kind ?? ((from ? 'equipment' : 'room') as ThingKind), place: t?.place ?? from?.place ?? '', count: String(t?.count ?? from?.count ?? 1), notes: t?.notes ?? '' });

export function ThingDialog({ thing, from, onClose, onSaved }: { thing: SharedThing | null; from?: ThingStart; onClose(): void; onSaved?(t: SharedThing): void }) {
  const id = useId();
  const toast = useToast();
  const [start] = useState(() => draftOf(thing, from));
  const [draft, setDraft] = useState(start);
  const [error, setError] = useState<{ field: 'name' | 'count' | 'save'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (next: Partial<typeof draft>) => {
    setDraft((d) => ({ ...d, ...next }));
    setError(null);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!draft.name.trim()) return setError({ field: 'name', text: 'Donnez un nom.' });
    const count = draft.kind === 'room' ? 1 : Number(draft.count);
    if (!Number.isInteger(count) || count < 1 || count > THING_COUNT_MAX) return setError({ field: 'count', text: `Un nombre entier, de 1 à ${THING_COUNT_MAX}.` });
    const values = { name: draft.name, kind: draft.kind, place: draft.place, count, notes: draft.notes };
    setBusy(true);
    try {
      const saved = await (thing ? call('bookings.updateThing', { id: thing.id, rev: thing.rev, ...values }) : call('bookings.addThing', { ...values, ...(from ? { materialId: from.materialId } : {}) }));
      toast.success(`« ${saved.name} » est ${thing ? 'à jour' : 'dans la liste'}.`);
      onClose();
      onSaved?.(saved);
    } catch (err) {
      setError({ field: 'save', text: refusalText(toApiError(err)) });
      setBusy(false);
    }
  };
  return (
    <Modal
      title={thing ? `Modifier « ${thing.name} »` : from ? `Mettre « ${from.name} » en réservation` : 'Ajouter une salle ou un matériel'}
      onClose={onClose}
      unsaved={JSON.stringify(draft) !== JSON.stringify(start)}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form={`${id}-form`} disabled={busy}>
            {thing ? 'Enregistrer' : 'Ajouter'}
          </Button>
        </>
      }
    >
      <form id={`${id}-form`} onSubmit={(e) => void submit(e)} noValidate>
        {from && <p className="small muted">Cette fiche rejoint « Matériel et salles », commun à tous vos projets. Dans une équipe, tous les membres la lisent.</p>}
        <FormField label="Nom" htmlFor={`${id}-name`} required error={error?.field === 'name' ? error.text : undefined}>
          <input id={`${id}-name`} type="text" maxLength={THING_NAME_MAX} value={draft.name} onChange={(e) => set({ name: e.target.value })} />
        </FormField>
        <div className="bookings-pair">
          <FormField label="Sorte" htmlFor={`${id}-kind`}>
            <select id={`${id}-kind`} value={draft.kind} onChange={(e) => set({ kind: e.target.value as ThingKind })}>
              {THING_KINDS.map((k) => (
                <option key={k} value={k}>
                  {THING_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </FormField>
          {draft.kind === 'equipment' && (
            <FormField label="Nombre d’exemplaires" htmlFor={`${id}-count`} hint="Ceux que l’on peut réserver en même temps." error={error?.field === 'count' ? error.text : undefined}>
              <input id={`${id}-count`} type="number" min={1} max={THING_COUNT_MAX} step={1} value={draft.count} onChange={(e) => set({ count: e.target.value })} />
            </FormField>
          )}
        </div>
        <FormField label="Lieu (facultatif)" htmlFor={`${id}-place`}>
          <input id={`${id}-place`} type="text" maxLength={THING_PLACE_MAX} value={draft.place} onChange={(e) => set({ place: e.target.value })} />
        </FormField>
        <FormField label="À savoir (facultatif)" htmlFor={`${id}-notes`} hint="Nombre de places, équipement, clé à demander…">
          <textarea id={`${id}-notes`} rows={3} maxLength={THING_NOTES_MAX} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
        </FormField>
        {error?.field === 'save' && <p role="alert">{error.text}</p>}
      </form>
    </Modal>
  );
}
