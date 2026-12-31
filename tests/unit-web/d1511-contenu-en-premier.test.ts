/** D-1511 (UXE-04) : le contenu principal d'abord. « Marchés et achats » : une ligne par fiche, ses raisons à la suite. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ProcurementAlert } from '../../src/core/contracts/api/procurement';
import { ALERTS_IN_A_ROW, ProcurementAlerts, alertsByCard, alertsTitle } from '../../src/renderer/features/procurement/ProcurementAlerts';

const alert = (itemId: string, message: string, level: ProcurementAlert['level'] = 'warning', kind: ProcurementAlert['kind'] = 'payment_late'): ProcurementAlert => ({ level, kind, itemId, message: `${itemId} « Pièce ${itemId} » : ${message}` });
const screen = (alerts: ProcurementAlert[]) => renderToStaticMarkup(createElement(ProcurementAlerts, { alerts, openItem: () => undefined }));

describe('alertes des marchés et achats', () => {
  const three = [alert('FA-2', 'facture sans commande liée.'), alert('FA-2', 'paiement en retard de 12 jours.', 'danger'), alert('FA-3', 'date de paiement à venir.'), alert('FA-2', 'reçu moins que facturé.')];

  it('une ligne par fiche : son nom une seule fois, la raison la plus grave en tête, un seul bouton', () => {
    expect(alertsByCard(three)).toEqual([
      { itemId: 'FA-2', level: 'danger', text: 'FA-2 « Pièce FA-2 » : paiement en retard de 12 jours. Facture sans commande liée. Reçu moins que facturé.' },
      { itemId: 'FA-3', level: 'warning', text: 'FA-3 « Pièce FA-3 » : date de paiement à venir.' },
    ]);
    expect(screen(three).match(/Ouvrir la fiche/g)).toHaveLength(2);
  });

  it('le titre dit le nombre d’alertes, et le nombre de fiches quand il diffère', () => {
    expect(alertsTitle(three)).toBe('Alertes (4, sur 2 fiches)');
    expect(alertsTitle(three.slice(1, 3))).toBe('Alertes (2)');
  });

  it('le rangement par sujet compte des fiches, pas des alertes', () => {
    const many = Array.from({ length: ALERTS_IN_A_ROW }, (_, i) => [alert(`FA-${i}`, 'un.'), alert(`FA-${i}`, 'deux.')]).flat();
    expect(screen(many)).not.toContain('<details');
    expect(screen([...many, alert('FA-99', 'un.')])).toContain('<details');
  });

  it('un message sans nom de fiche reste entier', () => {
    const plain = (message: string): ProcurementAlert => ({ level: 'warning', kind: 'payment_late', itemId: 'x', message });
    expect(alertsByCard([plain('Un.'), plain('Deux.')])[0]!.text).toBe('Un. Deux.');
  });
});
