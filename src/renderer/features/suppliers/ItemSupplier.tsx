/** Dans la fiche d'un fournisseur d'un projet : ses coordonnées communes, retrouvées par son nom, ou de quoi l'ajouter à l'annuaire (D-788). */
import { useMemo, useState } from 'react';
import type { SupplierCard } from '../../../core/contracts/api/suppliers';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { resolveProcurementConfig } from '../../../core/procurement';
import { SUPPLIER_DETAIL_LABELS, SUPPLIER_NAME_MAX, SupplierDirectory } from '../../../core/suppliers';
import { ReadFailed } from '../../components/query-state';
import { Button } from '../../components/ui';
import { useSuppliers } from './data';
import { SupplierDialog } from './SupplierDialog';

const SHOWN = ['contact', 'phone', 'email', 'address'] as const;

interface ItemSupplierProps {
  item: Item;
  type: ObjectTypeDef;
  definition: MethodDefinition;
  writable: boolean;
}

export function ItemSupplier(p: ItemSupplierProps) {
  const isSupplier = useMemo(() => resolveProcurementConfig(p.definition).config?.suppliers?.some((s) => s.typeKey === p.type.key) ?? false, [p.definition, p.type.key]);
  return isSupplier ? <CommonCard {...p} /> : null;
}

function CommonCard({ item, type, writable }: ItemSupplierProps) {
  const q = useSuppliers();
  // La fiche telle qu'à l'ouverture de la fenêtre : si quelqu'un la change entre-temps, l'enregistrement est refusé au lieu d'écraser son texte.
  const [editing, setEditing] = useState<{ card: SupplierCard | null } | null>(null);
  const card = q.data ? new SupplierDirectory(q.data.suppliers).find(item.title) : null;
  const person = type.fields.find((f) => f.type === 'person');
  const contact = person ? item.fields[person.key] : null;
  const details = card ? SHOWN.filter((f) => card[f] !== '') : [];
  return (
    <>
      {q.failed && <ReadFailed what="l’annuaire des fournisseurs" error={q.error!} onRetry={q.reload} stale={q.data !== undefined} />}
      {q.data && (card || (writable && q.data.mayWrite)) && (
        <section className="item-supplier" aria-label="Fiche commune du fournisseur" data-testid="item-supplier">
          {card && (
            <p>
              <strong>{card.name}</strong> <span className="muted small">dans l’annuaire, pour tous les projets</span>
            </p>
          )}
          {card && details.length === 0 && <p className="muted small">Ni téléphone, ni courriel pour l’instant.</p>}
          {card && details.length > 0 && (
            <dl>
              {details.map((f) => (
                <div key={f}>
                  <dt>{SUPPLIER_DETAIL_LABELS[f]}</dt>
                  <dd>{card[f]}</dd>
                </div>
              ))}
            </dl>
          )}
          {q.data.mayWrite && (
            <Button size="sm" onClick={() => setEditing({ card })}>
              {card ? 'Modifier les coordonnées…' : 'Ajouter à l’annuaire…'}
            </Button>
          )}
        </section>
      )}
      {editing && <SupplierDialog card={editing.card} start={{ name: item.title.slice(0, SUPPLIER_NAME_MAX), ...(typeof contact === 'string' ? { contact } : {}) }} onClose={() => setEditing(null)} />}
    </>
  );
}
