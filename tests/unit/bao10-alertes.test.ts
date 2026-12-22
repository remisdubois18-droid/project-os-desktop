/** BAO-10 étape 1 — alertes : plafond, facturé > commandé, préavis, seuils et ratio saisis par la méthode (aucun par défaut). */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin';
import { computeProcurement, resolveProcurementConfig, withRecommendedProcurement } from '../../src/core/procurement';

const base: MethodDefinition = withRecommendedProcurement({ ...simpleMethod, key: 'test.bao10', version: '1.0.0' });
const TODAY = '2026-11-19';

function tuned(settings: Record<string, unknown>): MethodDefinition {
  const d = structuredClone(base);
  d.modules!.procurement = { ...(d.modules!.procurement as object), ...settings };
  return d;
}

let seq = 0;
function item(typeKey: string, fields: FieldValues, st = 'en_cours'): Item {
  seq++;
  return { id: `id-${seq}`, projectId: 'p', typeKey, ref: `X-${seq}`, title: `Objet ${seq}`, state: st, fields, phase: null, rev: 1, deletedAt: null } as unknown as Item;
}
/** Espaces insécables des milliers (`formatAmount`) rendus en espaces ordinaires pour lire les attentes. */
const alertsOf = (def: MethodDefinition, items: Item[]) =>
  computeProcurement(def, resolveProcurementConfig(def), items, TODAY).alerts.map((a) => ({ ...a, message: a.message.replace(/\u00a0/g, ' ') }));

describe('alertes', () => {
  it('sans réglage : aucune alerte de seuil, de ratio, de préavis proche ni de plafond préventive (R-06)', () => {
    seq = 0;
    const mc = item('marche', { montant_initial: 10_000_000, plafond: 100, date_fin: '2026-11-25', preavis_jours: 1 });
    item('avenant', {});
    const av = item('avenant', { marche: mc.id, montant: 9_000_000 });
    const bc = item('commande', { marche: mc.id, montant: 95 });
    expect(alertsOf(base, [mc, av, bc])).toEqual([]);
  });

  it('plafond : seuil d’alerte de la méthode puis dépassement', () => {
    const d = tuned({ warningRatio: 0.9 });
    seq = 0;
    const mc = item('marche', { montant_initial: 1000, plafond: 100 });
    const ok = [mc, item('commande', { marche: mc.id, montant: 89 })];
    expect(alertsOf(d, ok)).toEqual([]);
    const warn = [mc, item('commande', { marche: mc.id, montant: 90 })];
    expect(alertsOf(d, warn)).toEqual([{ level: 'warning', kind: 'ceiling', itemId: mc.id, message: 'X-1 « Objet 1 » : consommé 90,00 €, soit 90 % du plafond (seuil d’alerte : 90 %).' }]);
    const over = [mc, item('commande', { marche: mc.id, montant: 100.5 })];
    expect(alertsOf(d, over)).toEqual([{ level: 'danger', kind: 'ceiling', itemId: mc.id, message: 'X-1 « Objet 1 » : consommé 100,50 € supérieur au plafond (100,00 €) de 0,50 €.' }]);
  });

  it('facturé supérieur au commandé ; facture sans commande signalée', () => {
    seq = 0;
    const mc = item('marche', { montant_initial: 1000 });
    const bc = item('commande', { marche: mc.id, montant: 100 });
    const fa = item('facture', { marche: mc.id, commande: bc.id, montant: 150 });
    const fa2 = item('facture', { marche: mc.id, montant: 1 });
    const a = alertsOf(base, [mc, bc, fa, fa2]);
    expect(a).toContainEqual({ level: 'warning', kind: 'invoiced_over_ordered', itemId: mc.id, message: 'X-1 « Objet 1 » : facturé 151,00 € supérieur au commandé 100,00 €.' });
    expect(a).toContainEqual({ level: 'warning', kind: 'without_order', itemId: fa2.id, message: 'X-4 « Objet 4 » : facture sans commande liée (comptée dans le facturé).' });
    expect(a).toHaveLength(2);
  });

  it('préavis proche (horizon de la méthode) ou passé, marché encore ouvert seulement', () => {
    const d = tuned({ noticeHorizonDays: 10 });
    seq = 0;
    const proche = item('marche', { date_fin: '2026-12-29', preavis_jours: 30 }); // limite 2026-11-29 : dans 10 jours
    const loin = item('marche', { date_fin: '2026-12-30', preavis_jours: 30 }); // limite 2026-11-30 : dans 11 jours
    const passe = item('marche', { date_fin: '2026-12-01', preavis_jours: 30 }); // limite 2026-11-01 : passée
    const solde = item('marche', { date_fin: '2026-12-01', preavis_jours: 30 }, 'solde');
    const annule = item('marche', { date_fin: '2026-12-01', preavis_jours: 30 }, 'annule');
    const a = alertsOf(d, [proche, loin, passe, solde, annule]);
    expect(a).toEqual([
      { level: 'warning', kind: 'notice', itemId: proche.id, message: 'X-1 « Objet 1 » : date limite de préavis le 2026-11-29, dans 10 jours du calendrier.' },
      { level: 'danger', kind: 'notice', itemId: passe.id, message: 'X-3 « Objet 3 » : date limite de préavis passée (2026-11-01).' },
    ]);
    // Sans horizon : la limite passée seule est signalée.
    expect(alertsOf(base, [proche, passe]).map((x) => x.itemId)).toEqual([passe.id]);
  });

  it('seuils saisis par la méthode : le plus haut atteint, « à vérifier par une personne »', () => {
    const d = tuned({ thresholds: [{ label: 'Seuil A', amount: 1000 }, { label: 'Seuil B', amount: 5000 }] });
    seq = 0;
    const sous = item('marche', { montant_initial: 999.99 });
    const a = item('marche', { montant_initial: 1000 });
    const b = item('marche', { montant_initial: 4000 });
    const avB = item('avenant', { marche: b.id, montant: 1000 }); // montant actuel 5000
    const alerts = alertsOf(d, [sous, a, b, avB]);
    expect(alerts).toEqual([
      { level: 'warning', kind: 'threshold', itemId: a.id, message: 'X-2 « Objet 2 » : montant 1 000,00 € supérieur ou égal au seuil « Seuil A » (1 000,00 €) saisi par la méthode : à vérifier par une personne.' },
      { level: 'warning', kind: 'threshold', itemId: b.id, message: 'X-3 « Objet 3 » : montant 5 000,00 € supérieur ou égal au seuil « Seuil B » (5 000,00 €) saisi par la méthode : à vérifier par une personne.' },
    ]);
  });

  it('part des avenants au-delà du ratio saisi ; montant actuel négatif', () => {
    const d = tuned({ amendmentRatio: 0.1 });
    seq = 0;
    const mc = item('marche', { montant_initial: 1000 });
    const egal = [mc, item('avenant', { marche: mc.id, montant: 100 })];
    expect(alertsOf(d, egal)).toEqual([]);
    const au_dela = [mc, item('avenant', { marche: mc.id, montant: 100.1 })];
    expect(alertsOf(d, au_dela)).toEqual([
      { level: 'warning', kind: 'amendments', itemId: mc.id, message: 'X-1 « Objet 1 » : avenants 100,10 €, soit 10 % du montant initial (au-delà de 10 % saisi par la méthode) : à vérifier par une personne.' },
    ]);
    const neg = [mc, item('avenant', { marche: mc.id, montant: -1500 })];
    expect(alertsOf(base, neg)).toEqual([{ level: 'danger', kind: 'negative', itemId: mc.id, message: 'X-1 « Objet 1 » : montant actuel négatif (−500,00 €) : avenants en moins-value supérieurs au montant initial.' }]);
  });

  it('marché annulé : aucune alerte', () => {
    const d = tuned({ warningRatio: 0.5, thresholds: [{ label: 'S', amount: 0 }] });
    seq = 0;
    const mc = item('marche', { montant_initial: 10, plafond: 1 }, 'annule');
    expect(alertsOf(d, [mc, item('commande', { marche: mc.id, montant: 5 })])).toEqual([]);
  });
});
