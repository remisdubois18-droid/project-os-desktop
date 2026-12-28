/**
 * BAO-10 étape 4 (UC-18 ; D-270, réponses 3 et 6 ; D-271, réponse 10) — écrans : mention « Payée le JJ/MM/AAAA » ou
 * « Non payée » dans le tableau des pièces d'un marché (rien pour un type qui ne désigne pas la date de paiement), et choix
 * « Date de paiement » au Studio, par type de facture du bloc seulement. Rendu par `react-dom/server`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod } from '../../src/core/methods/builtin';
import { computeProcurement, resolveProcurementConfig, withRecommendedProcurement } from '../../src/core/procurement';
import { PaymentDateChoices } from '../../src/renderer/features/procurement/ProcurementStudioInsert';
import { ContractCard } from '../../src/renderer/features/procurement/ProcurementTab';
import type { ProjectContext } from '../../src/renderer/features/types';

const base: MethodDefinition = withRecommendedProcurement(withRecommendedFinance({ ...simpleMethod, key: 'test.bao10.paiement', version: '1.0.0' }));

let seq = 0;
function item(typeKey: string, title: string, fields: FieldValues): Item {
  seq++;
  return { id: `id-${seq}`, projectId: 'p', typeKey, ref: `R-${seq}`, title, state: 'en_cours', fields, phase: null, rev: 1, deletedAt: null } as unknown as Item;
}

function card(def: MethodDefinition) {
  seq = 0;
  const mc = item('marche', 'Marché', { montant_initial: 9000 });
  const bc = item('commande', 'Commande A', { marche: mc.id, montant: 6000, date_piece: '2026-03-10' });
  const items = [
    mc,
    bc,
    item('facture', 'Facture payée', { marche: mc.id, commande: bc.id, montant: 2000, date_paiement: '2027-01-10' }),
    item('facture', 'Facture en attente', { marche: mc.id, commande: bc.id, montant: 1000 }),
    item('facture', 'Facture orpheline', { marche: mc.id, montant: 5 }),
  ];
  const s = computeProcurement(def, resolveProcurementConfig(def), items, '2026-11-27');
  const ctx = { project: { id: 'p' }, method: { definition: def }, items, moduleData: {}, openItem: () => undefined, createItem: () => undefined, showTab: () => undefined, showView: () => undefined } as unknown as ProjectContext;
  return renderToStaticMarkup(createElement(ContractCard, { c: s.contracts[0]!, s, ctx, writable: false, notice: null }));
}
/** Texte de la dernière cellule (« Remarque ») de la ligne du titre donné. */
const remark = (html: string, title: string) => {
  const row = html.split('<tr').find((r) => r.includes(`>${title}</button>`));
  const cells = row ? [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => [...m[1]!.matchAll(/(?:^|>)([^<>]*)/g)].map((t) => t[1]).join('')) : [];
  return cells.at(-1) ?? null;
};

describe('onglet : mention de paiement des factures', () => {
  it('type qui désigne la date de paiement : « Payée le 10/01/2027 » ou « Non payée » ; rien pour la commande', () => {
    const html = card(base);
    expect(remark(html, 'Facture payée')).toBe('Payée le 10/01/2027');
    expect(remark(html, 'Facture en attente')).toBe('Non payée');
    expect(remark(html, 'Commande A')).toBe('—');
    expect(remark(html, 'Facture orpheline')).toBe('Sans commande liée · Non payée');
  });

  it('type qui ne désigne pas la date de paiement : aucune mention (même si le champ est rempli)', () => {
    const d = structuredClone(base);
    delete (d.modules!.procurement as { pieces: { typeKey: string; paymentDateField?: string }[] }).pieces.find((p) => p.typeKey === 'facture')!.paymentDateField;
    const html = card(d);
    expect(remark(html, 'Facture payée')).toBe('—');
    expect(remark(html, 'Facture en attente')).toBe('—');
    expect(html).not.toContain('Payée le');
    expect(html).not.toContain('Non payée');
  });
});

describe('Studio : choix « Date de paiement » par type de facture', () => {
  const html = (d: MethodDefinition) =>
    renderToStaticMarkup(createElement(PaymentDateChoices, { draft: d, config: resolveProcurementConfig(d).config!, onChange: () => undefined }));
  const selects = (h: string) => [...h.matchAll(/<select[^>]*id="procurement-payment-([^"]*)"[^>]*>([\s\S]*?)<\/select>/g)].map((m) => ({ typeKey: m[1], inner: m[2]! }));
  const options = (inner: string) => [...inner.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].map((m) => [m[1], m[2]]);
  const selected = (inner: string) => inner.match(/<option value="([^"]*)" selected=""/)?.[1] ?? null;

  it('une seule liste, pour la facture ; champs `date` seulement ; « Date de paiement » choisie', () => {
    const h = html(base);
    expect(h).toContain('Date de paiement');
    const s = selects(h);
    expect(s.map((x) => x.typeKey)).toEqual(['facture']);
    expect(options(s[0]!.inner)).toEqual([
      ['', '— aucune —'],
      ['date_piece', 'Date'],
      ['date_paiement', 'Date de paiement'],
      ['date_echeance', 'Échéance de paiement'],
      ['retenue_a_liberer_le', 'Retenue à rendre le'],
      ['retenue_liberee_le', 'Retenue rendue le'],
      ['bon_a_payer_le', 'Bon à payer donné le'],
    ]);
    expect(selected(s[0]!.inner)).toBe('date_paiement');
  });

  it('bloc sans facture : aucune liste', () => {
    const d = structuredClone(base);
    const cfg = d.modules!.procurement as { pieces: { kind: string }[] };
    cfg.pieces = cfg.pieces.filter((p) => p.kind !== 'invoice');
    expect(selects(html(d))).toEqual([]);
  });
});
