/**
 * Alertes de « Marchés et achats » : une ligne par fiche, ses raisons à la suite (D-1511). Au-delà de 20 fiches : un compte par sujet, le
 * plus grave d'abord ; chaque sujet s'ouvre sur ses fiches, par tranches (VIT-06, D-1122). Rien n'est caché : les comptes portent sur tout.
 */
import { useMemo, useState } from 'react';
import type { ProcurementAlert, ProcurementAlertKind } from '../../../core/contracts/api/procurement';
import { plural } from '../../../core/domain/text';
import { MoreItem, useSliced } from '../../components/slice-row';

/** Au-delà de ce nombre de fiches, une liste à la suite ne se lit plus : les alertes se rangent par sujet. */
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

/** Alertes d'une même fiche : son nom une fois, ses raisons à la suite, la plus grave en tête. */
export interface CardAlerts {
  itemId: string;
  level: ProcurementAlert['level'];
  text: string;
}

const NAMED = ' » : ';

export function alertsByCard(alerts: readonly ProcurementAlert[]): CardAlerts[] {
  const cards = new Map<string, ProcurementAlert[]>();
  for (const a of alerts) {
    const list = cards.get(a.itemId);
    if (list) list.push(a);
    else cards.set(a.itemId, [a]);
  }
  return [...cards].map(([itemId, list]) => {
    const worst = [...list].sort((a, b) => Number(b.level === 'danger') - Number(a.level === 'danger'));
    const [first, ...others] = worst as [ProcurementAlert, ...ProcurementAlert[]];
    const cut = first.message.indexOf(NAMED);
    const name = cut < 0 ? '' : first.message.slice(0, cut + NAMED.length);
    const reasons = others.map((a) => (name && a.message.startsWith(name) ? upperFirst(a.message.slice(name.length)) : a.message));
    return { itemId, level: first.level, text: [first.message, ...reasons].join(' ') };
  });
}

const upperFirst = (text: string) => text.charAt(0).toLocaleUpperCase('fr') + text.slice(1);

/** « Alertes (5) », ou « Alertes (10, sur 5 fiches) » quand une fiche en a plusieurs. */
export function alertsTitle(alerts: readonly ProcurementAlert[]): string {
  const cards = new Set(alerts.map((a) => a.itemId)).size;
  return cards === alerts.length ? `Alertes (${alerts.length})` : `Alertes (${alerts.length}, sur ${plural(cards, 'fiche', 'fiches')})`;
}

const Flag = ({ level }: { level: ProcurementAlert['level'] }) => <span className={`finance-flag finance-flag-${level}`}>{level === 'danger' ? 'Alerte' : 'Attention'}</span>;

function AlertList({ alerts, openItem, flagged }: { alerts: readonly ProcurementAlert[]; openItem: (id: string) => void; flagged: boolean }) {
  const cut = useSliced()(useMemo(() => alertsByCard(alerts), [alerts]));
  return (
    <ul className="finance-alerts">
      {cut.shown.map((a) => (
        <li key={a.itemId} className={`finance-alert-${a.level}`}>
          {flagged && <Flag level={a.level} />} {a.text}{' '}
          <button type="button" className="link-button small" onClick={() => openItem(a.itemId)}>
            Ouvrir la fiche
          </button>
        </li>
      ))}
      <MoreItem slice={cut} what="fiches" />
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
  const cards = useMemo(() => new Set(alerts.map((a) => a.itemId)).size, [alerts]);
  if (cards <= ALERTS_IN_A_ROW) return <AlertList alerts={alerts} openItem={openItem} flagged />;
  return (
    <div className="procurement-alert-groups" data-procurement="alertes-par-sujet">
      {groups.map((g) => (
        <Group key={g.key} group={g} openItem={openItem} />
      ))}
    </div>
  );
}
