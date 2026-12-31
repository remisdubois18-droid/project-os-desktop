/**
 * Alertes de « Marchés et achats ». Peu d'alertes : la liste, comme avant. Au-delà de 20 : un compte par sujet, le plus grave d'abord ;
 * chaque sujet s'ouvre sur ses alertes, par tranches (VIT-06, D-1122). Rien n'est caché : le total et chaque compte portent sur tout.
 */
import { useMemo, useState } from 'react';
import type { ProcurementAlert, ProcurementAlertKind } from '../../../core/contracts/api/procurement';
import { MoreItem, useSliced } from '../../components/slice-row';

/** Au-delà, une liste à la suite ne se lit plus : les alertes se rangent par sujet. */
export const ALERTS_IN_A_ROW = 20;

const SUBJECTS: Record<ProcurementAlertKind, string> = {
  ceiling: 'Plafond ou montant atteint',
  invoiced_over_ordered: 'Facturé au-delà du commandé',
  notice: 'Préavis de fin de marché',
  threshold: 'Seuil de la méthode atteint',
  amendments: 'Part des avenants élevée',
  contract_not_signed: 'Marché pas encore signé',
  negative: 'Montant négatif',
  without_order: 'Facture sans commande',
  pending_over_cap: 'Commandes en attente au-delà du plafond',
  payment_late: 'Paiement en retard',
  payment_soon: 'Paiement à venir',
  paid_without_approval: 'Payé sans « bon à payer »',
  paid_not_closed: 'Payé, statut à mettre à jour',
  agreement_changed: 'Montant changé depuis l’accord',
  paid_over_due: 'Payé plus que prévu',
  paid_short: 'Payé, puis montant augmenté',
  paid_cancelled: 'Facture annulée déjà payée',
  paid_on_cancelled: 'Payé sur une commande annulée',
  deposit_over: 'Acompte plus grand que la facture',
  same_number: 'Même numéro de facture',
  paid_ahead: 'Date de paiement à venir',
  retention_due: 'Retenue de garantie à rendre',
  delivery_late: 'Livraison en retard',
  order_not_placed: 'Commande pas encore passée',
  over_delivery: 'Reçu plus que commandé',
  invoiced_over_received: 'Facturé au-delà du reçu',
  serial_twice: 'Numéro de série en double',
  old_not_returned: 'Ancien matériel à reprendre',
};

export interface AlertGroup {
  key: string;
  level: ProcurementAlert['level'];
  label: string;
  alerts: ProcurementAlert[];
}

/** Un groupe par sujet et par gravité : les alertes d'abord, puis les points d'attention ; dans chacun, le plus nombreux en tête. */
export function alertGroups(alerts: readonly ProcurementAlert[]): AlertGroup[] {
  const groups = new Map<string, AlertGroup>();
  for (const a of alerts) {
    const key = `${a.level}:${a.kind}`;
    const group = groups.get(key);
    if (group) group.alerts.push(a);
    else groups.set(key, { key, level: a.level, label: SUBJECTS[a.kind], alerts: [a] });
  }
  return [...groups.values()].sort((a, b) => Number(b.level === 'danger') - Number(a.level === 'danger') || b.alerts.length - a.alerts.length);
}

const Flag = ({ level }: { level: ProcurementAlert['level'] }) => <span className={`finance-flag finance-flag-${level}`}>{level === 'danger' ? 'Alerte' : 'Attention'}</span>;

function AlertList({ alerts, openItem, flagged }: { alerts: readonly ProcurementAlert[]; openItem: (id: string) => void; flagged: boolean }) {
  const cut = useSliced()(alerts);
  return (
    <ul className="finance-alerts">
      {cut.shown.map((a, k) => (
        <li key={k} className={`finance-alert-${a.level}`}>
          {flagged && <Flag level={a.level} />} {a.message}{' '}
          <button type="button" className="link-button small" onClick={() => openItem(a.itemId)}>
            Ouvrir la fiche
          </button>
        </li>
      ))}
      <MoreItem slice={cut} what="alertes" />
    </ul>
  );
}

function Group({ group, openItem }: { group: AlertGroup; openItem: (id: string) => void }) {
  // Les lignes ne sont dessinées qu'une fois le sujet ouvert.
  const [open, setOpen] = useState(false);
  return (
    <details className="procurement-alert-group" data-alert-kind={group.key} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <Flag level={group.level} /> {group.label} ({group.alerts.length})
      </summary>
      {open && <AlertList alerts={group.alerts} openItem={openItem} flagged={false} />}
    </details>
  );
}

export function ProcurementAlerts({ alerts, openItem }: { alerts: readonly ProcurementAlert[]; openItem: (id: string) => void }) {
  const groups = useMemo(() => alertGroups(alerts), [alerts]);
  if (alerts.length <= ALERTS_IN_A_ROW) return <AlertList alerts={alerts} openItem={openItem} flagged />;
  return (
    <div className="procurement-alert-groups" data-procurement="alertes-par-sujet">
      {groups.map((g) => (
        <Group key={g.key} group={g} openItem={openItem} />
      ))}
    </div>
  );
}
