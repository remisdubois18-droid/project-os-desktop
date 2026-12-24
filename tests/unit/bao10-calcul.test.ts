/** BAO-10 étape 1 — calcul par marché : montants, avenants, pièces, préavis et explications (sans titre ni n° d'objet). */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod } from '../../src/core/methods/builtin';
import { computeProcurement, resolveProcurementConfig, withRecommendedProcurement } from '../../src/core/procurement';

const def: MethodDefinition = withRecommendedProcurement(withRecommendedFinance({ ...simpleMethod, key: 'test.bao10', version: '1.0.0' }));
const state = resolveProcurementConfig(def);
const TODAY = '2026-11-19';

let seq = 0;
function item(typeKey: string, fields: FieldValues, st: string | null = 'en_cours', extra: Partial<Item> = {}): Item {
  seq++;
  return {
    id: `id-${seq}`,
    projectId: 'p',
    typeKey,
    ref: `${typeKey.slice(0, 2).toUpperCase()}-${seq}`,
    title: `Titre secret ${seq}`,
    state: st,
    fields,
    phase: null,
    origin: { kind: 'manual' },
    rev: 1,
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 't',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 't',
    deletedAt: null,
    ...extra,
  } as Item;
}

function scenario() {
  seq = 0;
  const fo = item('fournisseur', {}, null);
  const mc = item('marche', { numero: 'N-2026-7', titulaire: fo.id, procedure: 'procedure_2', montant_initial: 100_000, plafond: 120_000, date_debut: '2026-01-01', date_fin: '2026-12-31', preavis_jours: 30 });
  const av1 = item('avenant', { marche: mc.id, montant: 10_000 });
  const av2 = item('avenant', { marche: mc.id, montant: -2_500 });
  const avAnnule = item('avenant', { marche: mc.id, montant: 99_999 }, 'annulee');
  const avVide = item('avenant', { marche: mc.id });
  const dv1 = item('devis', { marche: mc.id, montant: 5_000 });
  const dv2 = item('devis', { marche: mc.id, montant: 7_000 });
  const bc1 = item('commande', { marche: mc.id, devis: dv1.id, montant: 40_000 });
  const bc2 = item('commande', { marche: mc.id, montant: 20_000.1 });
  const bcAnnulee = item('commande', { marche: mc.id, montant: 1_000_000 }, 'annulee');
  const fa1 = item('facture', { marche: mc.id, commande: bc1.id, montant: 30_000 });
  const fa2 = item('facture', { marche: mc.id, montant: 5_000.2 });
  const deleted = item('commande', { marche: mc.id, montant: 50_000 }, 'en_cours', { deletedAt: '2026-02-01T00:00:00Z' });
  return { fo, mc, av1, av2, avAnnule, avVide, dv1, dv2, bc1, bc2, bcAnnulee, fa1, fa2, deleted, all: [fo, mc, av1, av2, avAnnule, avVide, dv1, dv2, bc1, bc2, bcAnnulee, fa1, fa2, deleted] };
}

describe('computeProcurement — un marché', () => {
  const s = scenario();
  const r = computeProcurement(def, state, s.all, TODAY);
  const c = r.contracts[0]!;

  it('montants du marché', () => {
    expect(r.configured).toBe(true);
    expect(r.currency).toBe('€');
    expect(r.contracts).toHaveLength(1);
    expect(c).toMatchObject({
      number: 'N-2026-7',
      supplier: { itemId: s.fo.id, label: s.fo.title },
      procedure: { key: 'procedure_2', label: 'Procédure 2' },
      start: '2026-01-01',
      end: '2026-12-31',
      initial: 100_000,
      amendmentsTotal: 7_500,
      amendmentsCount: 3,
      current: 107_500,
      amendmentShare: 7.5,
      ceiling: 120_000,
      cap: 120_000,
      capSource: 'ceiling',
      ordered: 60_000.1,
      invoiced: 35_000.2,
      consumed: 60_000.1,
      remaining: 59_999.9,
      quotesPending: 1,
      noticeDays: 30,
      noticeDeadline: '2026-12-01',
      noticeDaysLeft: 12,
      open: true,
      excluded: false,
    });
    expect(c.amendmentIds).toEqual([s.av1.id, s.av2.id, s.avAnnule.id, s.avVide.id]);
    expect(c.pieceIds).not.toContain(s.deleted.id);
  });

  it('pièces : devis suivi, facture sans commande, annulées exclues, supprimées absentes', () => {
    const byId = new Map(r.pieces.map((p) => [p.id, p]));
    expect(byId.get(s.dv1.id)!.followed).toBe(true);
    expect(byId.get(s.dv2.id)!.followed).toBe(false);
    expect(byId.get(s.fa2.id)!.withoutOrder).toBe(true);
    expect(byId.get(s.fa1.id)!.withoutOrder).toBe(false);
    expect(byId.get(s.fa1.id)!.previousId).toBe(s.bc1.id);
    expect(byId.get(s.bcAnnulee.id)!.excluded).toBe(true);
    expect(byId.has(s.deleted.id)).toBe(false);
    expect(r.suppliers.map((x) => x.id)).toEqual([s.fo.id]);
  });

  it('chaque nombre a son explication, sans titre ni n° d’objet', () => {
    const t = Object.fromEntries(c.explanations.map((e) => [e.key, e.text.replace(/\u00a0/g, ' ')]));
    expect(t.initial).toBe('Valeur du champ « Montant initial » : 100 000,00 €.');
    expect(t.amendments).toBe('Total « Montant » sur 3 avenants ; 1 avenant sans montant, compté pour 0 ; 1 avenant annulé, non compté = 7 500,00 €.');
    expect(t.current).toBe('Montant initial + avenants = 100 000,00 € + 7 500,00 € = 107 500,00 €.');
    expect(t.amendment_share).toBe('Avenants ÷ montant initial = 7 500,00 € ÷ 100 000,00 € = 7,5 %.');
    expect(t.ordered).toBe('Total « Montant » sur 2 commandes ; 1 commande annulée, non comptée = 60 000,10 €.');
    expect(t.invoiced).toBe('Total « Montant » sur 2 factures = 35 000,20 €.');
    expect(t.remaining).toBe('Champ « Plafond » − consommé = 120 000,00 € − 60 000,10 € = 59 999,90 €.');
    expect(t.quotes_pending).toBe('2 devis non annulés liés, dont 1 sans commande qui le suit.');
    expect(t.notice).toBe('Fin (2026-12-31) − 30 jours de préavis (champ « Préavis (jours) », jours du calendrier) = 2026-12-01.');
    const serialised = JSON.stringify([c.explanations, r.explanations]);
    for (const i of s.all) {
      expect(serialised).not.toContain(i.title);
      expect(serialised).not.toContain(i.ref);
    }
    expect(serialised).not.toContain('N-2026-7');
  });
});

describe('computeProcurement — cas limites', () => {
  it('préavis démesuré : pas d’échéance, au lieu d’une synthèse impossible (D-619)', () => {
    seq = 0;
    for (const preavis_jours of [1_234_567, 9e15]) {
      const r = computeProcurement(def, state, [item('marche', { montant_initial: 1000, date_fin: '2026-12-31', preavis_jours })], TODAY);
      expect(r.contracts[0]).toMatchObject({ noticeDays: preavis_jours, noticeDeadline: null, noticeDaysLeft: null });
    }
  });

  it('sans plafond : le montant actuel sert de plafond ; sans montant : rien d’inventé', () => {
    seq = 0;
    const mc = item('marche', { montant_initial: 1000 });
    const vide = item('marche', {});
    const r = computeProcurement(def, state, [mc, vide], TODAY);
    expect(r.contracts[0]).toMatchObject({ cap: 1000, capSource: 'current', remaining: 1000, ceiling: null, noticeDeadline: null, noticeDaysLeft: null });
    expect(r.contracts[1]).toMatchObject({ initial: null, current: null, cap: null, capSource: null, remaining: null, amendmentShare: null });
    expect(r.contracts[1]!.explanations.find((e) => e.key === 'initial')!.text).toBe('Champ « Montant initial » non renseigné : compté pour 0.');
  });

  it('lien vers un objet supprimé ou d’un type hors du bloc : traité comme absent, dit dans l’explication', () => {
    seq = 0;
    const mc = item('marche', { montant_initial: 1000 });
    const gone = item('marche', { montant_initial: 5 }, 'en_cours', { deletedAt: '2026-01-02T00:00:00Z' });
    const action = item('action', {}, 'a_faire');
    const bc1 = item('commande', { marche: gone.id, montant: 10 });
    const bc2 = item('commande', { marche: action.id, montant: 20 });
    const r = computeProcurement(def, state, [mc, gone, action, bc1, bc2], TODAY);
    expect(r.contracts.map((x) => x.id)).toEqual([mc.id]);
    expect(r.contracts[0]!.ordered).toBe(0);
    expect(r.pieces.every((p) => p.contractId === null)).toBe(true);
    const ex = Object.fromEntries(r.explanations.map((e) => [e.key, e.text]));
    expect(ex.missing_links).toBe('1 lien vise un objet supprimé ou absent : traités comme vides.');
    expect(ex.foreign_links).toBe('1 lien vise un objet d’un type non désigné par le bloc : ignorés.');
    expect(ex.outside).toBe('2 pièces non annulées sans marché retenu : comptées dans aucun marché.');
  });

  it('fournisseur saisi en texte, devise du budget, marché soldé non ouvert', () => {
    const d2 = structuredClone(def);
    const t = d2.objectTypes.find((x) => x.key === 'marche')!;
    t.fields.find((f) => f.key === 'titulaire')!.type = 'text';
    delete t.fields.find((f) => f.key === 'titulaire')!.refType;
    (d2.modules!.finance as { budget: { currency: string } }).budget.currency = 'CHF';
    seq = 0;
    const mc = item('marche', { titulaire: 'Entreprise Exemple', montant_initial: 10 }, 'solde');
    const r = computeProcurement(d2, resolveProcurementConfig(d2), [mc], TODAY);
    expect(r.currency).toBe('CHF');
    expect(r.contracts[0]!.supplier).toEqual({ itemId: null, label: 'Entreprise Exemple' });
    expect(r.contracts[0]!.open).toBe(false);
  });

  it('non configuré ou invalide : résumé vide expliqué', () => {
    const none = computeProcurement(simpleMethod, resolveProcurementConfig(simpleMethod), [], TODAY);
    expect(none.configured).toBe(false);
    expect(none.explanations[0]!.text).toContain('ne suit ni marchés ni achats');
    const bad = structuredClone(def);
    bad.modules!.procurement = { contracts: [] };
    const r = computeProcurement(bad, resolveProcurementConfig(bad), [], TODAY);
    expect(r.configured).toBe(false);
    expect(r.issues.length).toBeGreaterThan(0);
    expect(r.explanations[0]!.text).toBe('Le suivi des marchés et achats est mal réglé dans la méthode : corrigez-le dans Méthodes, onglet « Modules ».');
  });
});
