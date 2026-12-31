/** D-1410 : une commande sans montant reprend le total de ses articles, compté dans sa propre saisie, HT ou TTC. */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import { computeProcurement, orderAmountFields, resolveProcurementConfig } from '../../src/core/procurement';
import { phasesMethod_1_16_0 as def } from '../../src/core/methods/builtin/phases-1.16.0';
import { trackedItems, vatOf, type Vat } from '../../src/core/vat';

const state = resolveProcurementConfig(def);
const TODAY = '2026-12-30';
let seq = 0;
const item = (typeKey: string, fields: FieldValues): Item => {
  seq++;
  return { id: `id-${seq}`, projectId: 'p', typeKey, ref: `X-${seq}`, title: `Titre ${seq}`, state: null, fields, phase: null, origin: { kind: 'manual' }, rev: 1, createdAt: '', createdBy: 't', updatedAt: '', updatedBy: 't', deletedAt: null } as Item;
};
const run = (fields: FieldValues, lines: FieldValues[], vat: Vat | null = null) => {
  const order = item('commande', fields);
  const items = [order, ...lines.map((l) => item('ligne_commande', { commande: order.id, ...l }))];
  const s = computeProcurement(def, state, items, TODAY, undefined, vat);
  const taken = orderAmountFields(def, state.config!, vat, items, order, s.orderLines.filter((l) => l.orderId === order.id));
  // Une fois écrit, le montant se relit comme le total montré sur la commande.
  const read = taken && (trackedItems(def, [{ ...order, fields: { ...order.fields, ...taken } }], vat)[0]!.fields.montant as number);
  return { taken, total: s.orders[0]!.linesTotal, read };
};

describe('prendre le total des articles', () => {
  it('455,20 € d’articles : le montant proposé est exactement celui-là', () => {
    expect(run({}, [{ quantite: 300, prix_unitaire: 1.234 }, { quantite: 1000, prix_unitaire: 0.085 }])).toEqual({ taken: { montant: 455.2 }, total: 455.2, read: 455.2 });
  });
  it('rien n’est proposé si un article n’a pas de prix ou de quantité, sans article, ou à zéro', () => {
    const cases: FieldValues[][] = [[], [{ quantite: 2, prix_unitaire: 5 }, { quantite: 1 }], [{ quantite: 2, prix_unitaire: 5 }, { prix_unitaire: 5 }], [{ prix_unitaire: 5 }], [{ quantite: 3, prix_unitaire: 0 }]];
    for (const lines of cases) expect(run({}, lines).taken).toBeNull();
  });
  it('TVA gérée : le total s’écrit dans la saisie de la commande, sans centime d’arrondi en trop', () => {
    const vat = vatOf({ outil_tva_suivi: 'ttc', outil_tva_saisie: 'ht', outil_tva_taux: 20 })!;
    const three = [1, 2, 3].map(() => ({ quantite: 1, prix_unitaire: 0.33 }));
    expect(run({}, three, vat)).toEqual({ taken: { montant: 0.99 }, total: 1.2, read: 1.19 });
    // Commande écrite en TTC dans un projet suivi en HT : ses articles aussi, et le montant relu est celui du total.
    const net = vatOf({ outil_tva_suivi: 'ht', outil_tva_saisie: 'ht', outil_tva_taux: 20 })!;
    expect(run({ outil_tva_saisi: 'ttc' }, [{ quantite: 2, prix_unitaire: 60 }], net)).toEqual({ taken: { montant: 120 }, total: 100, read: 100 });
  });
  it('un montant calculé par la méthode ne s’écrit pas', () => {
    const own = structuredClone(def);
    own.objectTypes.find((t) => t.key === 'commande')!.fields.find((f) => f.key === 'montant')!.formula = '1 + 1' as never;
    const order = item('commande', {});
    const line = item('ligne_commande', { commande: order.id, quantite: 1, prix_unitaire: 5 });
    expect(orderAmountFields(own, state.config!, null, [order, line], order, [{ id: line.id, typeKey: line.typeKey, quantity: 1 }])).toBeNull();
  });
});
