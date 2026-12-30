/** Fiche d'un fournisseur de l'annuaire (D-786). */
import { useId, useState, type FormEvent } from 'react';
import type { SupplierCard } from '../../../core/contracts/api/suppliers';
import { isSupplierEmail, SUPPLIER_ADDRESS_MAX, SUPPLIER_CONTACT_MAX, SUPPLIER_EMAIL_MAX, SUPPLIER_NAME_MAX, SUPPLIER_NOTES_MAX, SUPPLIER_PHONE_MAX } from '../../../core/suppliers';
import { call, toApiError } from '../../api/client';
import { refusalText } from '../../api/refusal';
import { useToast } from '../../components/toast';
import { Button, formatDateTime, FormField, Modal } from '../../components/ui';

export type SupplierStart = Partial<Pick<SupplierCard, 'name' | 'contact'>>;

const draftOf = (card: SupplierCard | null, start: SupplierStart) => ({
  name: card?.name ?? start.name ?? '',
  otherNames: card?.otherNames.join('\n') ?? '',
  contact: card?.contact ?? start.contact ?? '',
  phone: card?.phone ?? '',
  email: card?.email ?? '',
  address: card?.address ?? '',
  notes: card?.notes ?? '',
});

/** `readOnly` : la personne lit la fiche sans pouvoir la changer (D-1207). */
export function SupplierDialog({ card, start = {}, readOnly = false, onClose }: { card: SupplierCard | null; start?: SupplierStart; readOnly?: boolean; onClose(): void }) {
  const id = useId();
  const toast = useToast();
  const [first] = useState(() => draftOf(card, start));
  const [draft, setDraft] = useState(first);
  const [error, setError] = useState<{ field: 'name' | 'email' | 'save'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (next: Partial<typeof draft>) => {
    setDraft((d) => ({ ...d, ...next }));
    setError(null);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || readOnly) return;
    if (!draft.name.trim()) return setError({ field: 'name', text: 'Donnez un nom.' });
    if (!isSupplierEmail(draft.email.trim())) return setError({ field: 'email', text: 'Cette adresse n’est pas complète. Exemple : contact@exemple.fr' });
    const values = { ...draft, otherNames: draft.otherNames.split('\n').filter((n) => n.trim() !== '') };
    setBusy(true);
    try {
      const saved = await (card ? call('suppliers.update', { id: card.id, rev: card.rev, ...values }) : call('suppliers.add', values));
      toast.success(`« ${saved.name} » est ${card ? 'à jour' : 'dans l’annuaire'}.`);
      onClose();
    } catch (err) {
      setError({ field: 'save', text: refusalText(toApiError(err)) });
      setBusy(false);
    }
  };
  const optional = (label: string): string => (readOnly ? label : `${label} (facultatif)`);
  const field = (key: 'contact' | 'phone' | 'email', label: string, max: number, type: string, hint?: string) => (
    <FormField label={optional(label)} htmlFor={`${id}-${key}`} hint={hint} error={error?.field === key ? error.text : undefined}>
      <input id={`${id}-${key}`} readOnly={readOnly} type={type} maxLength={max} value={draft[key]} onChange={(e) => set({ [key]: e.target.value })} />
    </FormField>
  );
  return (
    <Modal
      title={readOnly && card ? `« ${card.name} »` : card ? `Modifier « ${card.name} »` : 'Ajouter un fournisseur'}
      onClose={onClose}
      unsaved={JSON.stringify(draft) !== JSON.stringify(first)}
      footer={
        readOnly ? (
          <Button onClick={onClose}>Fermer</Button>
        ) : (
          <>
            <Button onClick={onClose}>Annuler</Button>
            <Button variant="primary" type="submit" form={`${id}-form`} disabled={busy}>
              {card ? 'Enregistrer' : 'Ajouter'}
            </Button>
          </>
        )
      }
    >
      <form
        id={`${id}-form`}
        noValidate
        data-testid="supplier-form"
        onSubmit={(e) => {
          // La fenêtre peut s'ouvrir depuis la fiche d'un élément : son formulaire ne s'enregistre pas pour autant.
          e.stopPropagation();
          void submit(e);
        }}
      >
        {card?.updatedBy && (
          <p className="suppliers-author">
            Dernière modification par {card.updatedBy}
            {card.updatedAt ? ` le ${formatDateTime(card.updatedAt)}` : ''}.
          </p>
        )}
        <FormField label="Nom" htmlFor={`${id}-name`} required={!readOnly} error={error?.field === 'name' ? error.text : undefined}>
          <input id={`${id}-name`} readOnly={readOnly} type="text" maxLength={SUPPLIER_NAME_MAX} value={draft.name} onChange={(e) => set({ name: e.target.value })} />
        </FormField>
        <div className="suppliers-pair">
          {field('contact', 'Personne à joindre', SUPPLIER_CONTACT_MAX, 'text')}
          {field('phone', 'Téléphone', SUPPLIER_PHONE_MAX, 'tel')}
          {field('email', 'Courriel', SUPPLIER_EMAIL_MAX, 'email')}
        </div>
        <FormField label={optional('Adresse')} htmlFor={`${id}-address`}>
          <textarea id={`${id}-address`} readOnly={readOnly} rows={2} maxLength={SUPPLIER_ADDRESS_MAX} value={draft.address} onChange={(e) => set({ address: e.target.value })} />
        </FormField>
        <FormField label={optional('Notes')} htmlFor={`${id}-notes`}>
          <textarea id={`${id}-notes`} readOnly={readOnly} rows={3} maxLength={SUPPLIER_NOTES_MAX} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
        </FormField>
        {card && (
          <FormField label={optional('Autres écritures du nom')} htmlFor={`${id}-others`} hint="Une par ligne. Les projets qui l’écrivent ainsi retrouvent cette fiche.">
            <textarea id={`${id}-others`} readOnly={readOnly} rows={2} value={draft.otherNames} onChange={(e) => set({ otherNames: e.target.value })} />
          </FormField>
        )}
        {error?.field === 'save' && <p role="alert">{error.text}</p>}
      </form>
    </Modal>
  );
}
