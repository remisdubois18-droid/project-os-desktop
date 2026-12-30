/** Fiches de fournisseurs changées par quelqu'un d'autre (D-1207), dans « Rappels » de qui suit des achats : à confirmer avant un paiement. */
import type { ApiResult } from '../../../core/contracts/api';
import { call, toApiError } from '../../api/client';
import { useQuery, type QueryState } from '../../api/hooks';
import { refusalText } from '../../api/refusal';
import { formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import { supplierAnchor, type Route } from '../../shell/navigation';

export const SUPPLIERS_TITLE = 'Fiches de fournisseurs changées';

type Changes = ApiResult<'suppliers.changes'>;

/** Monté une fois, avec le bouton « Rappels ». */
export const useSupplierChanges = (): QueryState<Changes> => useQuery(() => call('suppliers.changes', {}), [], (n) => n.some((x) => x.projectId === null));

export function SupplierChanges({ read, onOpen }: { read: QueryState<Changes>; onOpen(route: Route): void }) {
  const toast = useToast();
  const { changes = [], to = '' } = read.data ?? {};
  if (changes.length === 0) return null;
  const seen = () =>
    call('suppliers.changesSeen', { to }).then(
      () => read.reload(),
      (e: unknown) => toast.error('L’avis n’a pas pu être écarté.', [refusalText(toApiError(e))]),
    );
  return (
    <section className="reminders-group" aria-label={SUPPLIERS_TITLE} data-testid="reminders-suppliers">
      <h3>
        {SUPPLIERS_TITLE} ({changes.length})
      </h3>
      <p className="muted small">Avant un paiement, confirmez ces changements avec le fournisseur, à un numéro que vous connaissiez déjà.</p>
      <ul className="reminders-list">
        {changes.map((c) => (
          <li key={c.id}>
            <button type="button" className="reminders-line" onClick={() => onOpen({ kind: 'section', key: 'suppliers', anchor: supplierAnchor(c.id) })}>
              {c.name}
              <span className="reminders-meta">
                {c.what.join(', ')}. Par {c.by.join(' et ')}, le {formatDateTime(c.at)}
                {c.late ? ' (heure à vérifier)' : ''}.
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-sm btn-secondary" onClick={() => void seen()}>
        J’ai vu {changes.length > 1 ? 'ces changements' : 'ce changement'}
      </button>
    </section>
  );
}
