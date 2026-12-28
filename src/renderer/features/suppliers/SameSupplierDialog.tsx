/** « C'est le même fournisseur » : rattache un nom d'un projet à une fiche, ou réunit deux fiches (D-786). */
import { useId, useState } from 'react';
import type { SupplierCard } from '../../../core/contracts/api/suppliers';
import { mergedSupplier } from '../../../core/suppliers';
import { call, toApiError } from '../../api/client';
import { refusalText } from '../../api/refusal';
import { useToast } from '../../components/toast';
import { Button, FormField, Modal } from '../../components/ui';

export type SameSupplier = { name: string } | { other: SupplierCard; keepId?: string };

export function SameSupplierDialog({ same, cards, onClose }: { same: SameSupplier; cards: readonly SupplierCard[]; onClose(): void }) {
  const id = useId();
  const toast = useToast();
  const merging = 'other' in same;
  const name = merging ? same.other.name : same.name;
  const [keepId, setKeepId] = useState((merging && same.keepId) || '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const keep = cards.find((c) => c.id === keepId);
  const lost = merging && keep ? mergedSupplier(keep, same.other).lost : [];
  const apply = async () => {
    if (busy) return;
    if (!keep) return setError('Choisissez une fiche.');
    setBusy(true);
    try {
      await (merging ? call('suppliers.merge', { keepId: keep.id, keepRev: keep.rev, otherId: same.other.id, otherRev: same.other.rev }) : call('suppliers.attachName', { id: keep.id, name }));
      toast.success(merging ? `Il ne reste que la fiche de « ${keep.name} ».` : `« ${name} » désigne maintenant la fiche de « ${keep.name} ».`);
      onClose();
    } catch (e) {
      setError(refusalText(toApiError(e)));
      setBusy(false);
    }
  };
  return (
    <Modal
      title={merging ? `Réunir « ${name} » avec une autre fiche` : `« ${name} » est déjà dans l’annuaire`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy} onClick={() => void apply()}>
            {merging ? 'Réunir les deux fiches' : 'C’est le même'}
          </Button>
        </>
      }
    >
      <FormField label={merging ? 'Fiche à garder' : 'Sous quel nom ?'} htmlFor={`${id}-keep`} error={error ?? undefined}>
        <select
          id={`${id}-keep`}
          value={keepId}
          onChange={(e) => {
            setKeepId(e.target.value);
            setError(null);
          }}
        >
          <option value="">Choisir…</option>
          {cards
            .filter((c) => !merging || c.id !== same.other.id)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>
      </FormField>
      <p className="muted">{merging ? 'La fiche gardée reprend ce qui lui manque, et les deux noms la désignent. Ce geste ne se défait pas.' : 'Rien ne change dans le projet : les deux noms désigneront cette fiche.'}</p>
      {lost.length > 0 && (
        <div className="suppliers-warning" role="status">
          <p>La fiche gardée a déjà ces informations. Celles de « {name} » seront perdues :</p>
          <ul>
            {lost.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}
