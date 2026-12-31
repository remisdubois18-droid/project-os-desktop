/** D-773 à D-777 — accord avant commande, bon à payer, échéance, retenue de garantie, réceptions partielles, matériel remis. */
import { describe, expect, it } from 'vitest';
import type { ProcurementConfig } from '../../src/core/contracts/api/procurement';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { withRecommendedFinance } from '../../src/core/finance';
import { ACHATS_CLOTURE } from '../../src/core/methods/builtin/phases-1.16.0-achats';
import { phasesMethod_1_16_0 } from '../../src/core/methods/builtin/phases-1.16.0';
import { blankMethod, phasesMethod_1_15_0, simpleMethod } from '../../src/core/methods/builtin';
import {
  computeProcurement,
  procurementBudgetFeed,
  procurementCockpitFigures,
  procurementNoticeDeadlines,
  reduceProcurementSummary,
  resolveProcurementConfig,
  serialList,
  validateProcurementConfig,
  withRecommendedPayments,
  withRecommendedProcurement,
  withRecommendedChoiceReason,
  withRecommendedReceipts,
} from '../../src/core/procurement';
import { procurementList } from '../../src/core/documents/project-lists-print';

const def: MethodDefinition = withRecommendedProcurement(withRecommendedFinance({ ...simpleMethod, key: 'test.d773', version: '1.0.0' }));
const config = (d: MethodDefinition) => d.modules!.procurement as ProcurementConfig;
const TODAY = '2026-11-20';

let seq = 0;
function item(typeKey: string, fields: FieldValues, state: string | null, extra: Partial<Item> = {}): Item {
  seq++;
  return { id: `id-${seq}`, projectId: 'p', typeKey, ref: `${typeKey.slice(0, 2).toUpperCase()}-${seq}`, title: `Titre ${seq}`, state, fields, phase: null, origin: { kind: 'manual' }, rev: 1, createdAt: '', createdBy: 't', updatedAt: '', updatedBy: 't', deletedAt: null, ...extra } as Item;
}
const run = (items: Item[], d = def) => computeProcurement(d, resolveProcurementConfig(d), items, TODAY);
const kinds = (items: Item[], d = def) => run(items, d).alerts.map((a) => `${a.level}:${a.kind}`);

describe('méthode par phases 1.16.0', () => {
  it('ses achats écrits en toutes lettres sont ceux que le Studio ajoute à la 1.15.0', () => {
    const added = withRecommendedReceipts(withRecommendedPayments(withRecommendedChoiceReason(phasesMethod_1_15_0)));
    const byKey = <T extends { key: string }>(list: readonly T[], keys: string[]) => keys.map((k) => list.find((x) => x.key === k));
    const types = ['devis', 'commande', 'facture', 'ligne_commande', 'reception', 'ligne_reception', 'materiel'];
    const cycles = ['cycle_commande', 'cycle_facture', 'cycle_ligne_commande', 'cycle_reception', 'cycle_materiel'];
    expect(byKey(phasesMethod_1_16_0.objectTypes, types)).toEqual(byKey(added.objectTypes, types));
    expect(byKey(phasesMethod_1_16_0.workflows, cycles)).toEqual(byKey(added.workflows, cycles));
    expect(phasesMethod_1_16_0.modules!.procurement).toEqual(added.modules!.procurement);
    expect(validateMethodDefinition(phasesMethod_1_16_0).issues).toEqual([]);
  });
  it('la clôture demande qu’aucune commande ni facture ne reste ouverte, une dérogation reste possible (D-778)', () => {
    expect(phasesMethod_1_16_0.closure).toMatchObject({ derogable: true, checks: expect.arrayContaining(ACHATS_CLOTURE) });
  });
});

describe('exemple et ajouts', () => {
  it('valide sur une méthode vierge, avec et sans budget', () => {
    for (const d of [def, withRecommendedProcurement({ ...blankMethod, key: 'test.v', version: '1.0.0' })]) {
      expect(validateMethodDefinition(d).issues).toEqual([]);
      expect(resolveProcurementConfig(d).issues).toEqual([]);
    }
  });

  it('se rajoute à la méthode par étapes déjà livrée : statuts d’avant repris, clés gardées, autres types intacts', () => {
    const base: MethodDefinition = { ...structuredClone(phasesMethod_1_15_0), key: 'test.phases', version: '1.0.0' };
    const d = withRecommendedReceipts(withRecommendedPayments(base));
    expect(validateMethodDefinition(d).issues).toEqual([]);
    expect(resolveProcurementConfig(d).issues).toEqual([]);
    const invoice = d.objectTypes.find((t) => t.key === 'facture')!;
    expect(invoice.workflow).toBe('cycle_facture');
    const states = (k: string) => d.workflows.find((w) => w.key === k)!.states.map((s) => s.key);
    for (const key of ['en_preparation', 'en_cours', 'close', 'annulee']) for (const w of ['cycle_facture', 'cycle_commande']) expect(states(w)).toContain(key);
    // Une ancienne facture « En cours » ne devient jamais « Bon à payer » d'elle-même.
    expect(d.workflows.find((w) => w.key === 'cycle_facture')!.states.find((s) => s.key === 'en_cours')!.label).toBe('En vérification');
    expect(d.objectTypes.find((t) => t.key === 'devis')).toEqual(base.objectTypes.find((t) => t.key === 'devis'));
    expect(withRecommendedReceipts(withRecommendedPayments(d))).toEqual(d);
  });

  it('des statuts propres à la méthode sont gardés : les champs s’ajoutent, aucun statut n’est désigné à sa place', () => {
    const base: MethodDefinition = { ...structuredClone(phasesMethod_1_15_0), key: 'test.maison', version: '1.0.0' };
    base.workflows.find((w) => w.key === 'cycle_piece_achat')!.states.push({ key: 'archivee', label: 'Archivée', category: 'done' });
    const d = withRecommendedPayments(base);
    expect(d.objectTypes.find((t) => t.key === 'facture')!.workflow).toBe('cycle_piece_achat');
    expect(config(d).pieces!.find((p) => p.kind === 'invoice')).toMatchObject({ dueField: 'date_echeance' });
    expect(config(d).pieces!.some((p) => p.approvedStates || p.pendingStates)).toBe(false);
    expect(resolveProcurementConfig(d).issues).toEqual([]);
  });

  it('sans ces réglages, une commande en préparation compte comme avant et aucune alerte nouvelle n’est donnée', () => {
    const old: MethodDefinition = { ...phasesMethod_1_15_0, key: 'test.avant' };
    const mc = item('marche', { montant_initial: 1000 }, 'en_cours');
    const s = run([mc, item('commande', { marche: mc.id, montant: 300 }, 'en_preparation')], old);
    expect(s.contracts[0]).toMatchObject({ ordered: 300, pending: 0 });
    expect(s.alerts).toEqual([]);
    expect([s.orderLines, s.receipts, s.equipment]).toEqual([[], [], []]);
  });

  it('un réglage faux est refusé avec son chemin', () => {
    const bad = (patch: (c: ProcurementConfig) => void) => {
      const d = structuredClone(def);
      patch(config(d));
      return validateProcurementConfig(config(d), d).issues.map((i) => i.path);
    };
    expect(bad((c) => void (c.pieces![1]!.pendingStates = ['inconnu']))).toEqual(['modules.procurement.pieces.1.pendingStates']);
    expect(bad((c) => void (c.pieces![0]!.dueField = 'date_piece'))).toEqual(['modules.procurement.pieces.0.dueField']);
    expect(bad((c) => void delete c.pieces![2]!.retentionField)).toEqual(['modules.procurement.pieces.2.retentionField']);
    expect(bad((c) => void (c.receiptLines![0]!.orderLineField = 'reception'))).toEqual(['modules.procurement.receiptLines.0.orderLineField']);
    expect(bad((c) => void (c.equipment![0]!.typeKey = 'commande'))).toContain('modules.procurement.equipment.0.typeKey');
  });
});

describe('commande : accord avant de compter (D-773)', () => {
  const mc = item('marche', { montant_initial: 1000, plafond: 1000 }, 'en_cours');
  const line = item('ligne_budgetaire', { montant_prevu: 5000 }, null);
  const order = (state: string, montant: number) => item('commande', { marche: mc.id, montant, ligne_budgetaire: line.id }, state);

  it('avant d’être passée, elle n’est ni dans le commandé ni dans le budget', () => {
    const items = [mc, line, order('accordee', 600), order('en_cours', 700), order('annulee', 90)];
    const s = run(items);
    expect(s.contracts[0]).toMatchObject({ ordered: 700, pending: 600, remaining: 300 });
    expect(s.contracts[0]!.explanations.find((e) => e.key === 'ordered')!.text).toMatch(/1 commande pas encore passée, non comptée/);
    expect(kinds(items)).toEqual(['warning:pending_over_cap']);
    expect(procurementBudgetFeed(def, resolveProcurementConfig(def), items).lines[0]).toMatchObject({ committed: 700 });
  });
  it('une ligne du budget sans commande passée garde le commandé saisi', () => {
    expect(procurementBudgetFeed(def, resolveProcurementConfig(def), [mc, line, order('accord_demande', 600)]).lines).toEqual([]);
  });
});

describe('facture : échéance, bon à payer, retenue (D-774, D-775)', () => {
  const invoice = (fields: FieldValues, state = 'bon_a_payer') => item('facture', { montant: 1000, ...fields }, state);
  const only = (i: Item, d = def) => kinds([i], d).filter((k) => !k.endsWith('without_order'));

  it('échéance passée : alerte forte tant que la facture n’est pas payée', () => {
    const late = invoice({ date_echeance: '2026-09-06' });
    expect(only(late)).toEqual(['danger:payment_late']);
    expect(run([late]).invoices[0]).toMatchObject({ lateDays: 75, approved: true, paid: false });
    expect(only(invoice({ date_echeance: '2026-09-06', date_paiement: '2026-09-01' }, 'close'))).toEqual([]);
    expect(only(invoice({ date_echeance: TODAY }))).toEqual([]);
    expect(only(invoice({ date_echeance: '2026-09-06' }, 'annulee'))).toEqual([]);
    // Contestée : le paiement attend, l'alerte le dit sans crier.
    expect(only(invoice({ date_echeance: '2026-09-06' }, 'contestee'))).toEqual(['warning:payment_late']);
  });
  it('« Payée » sans date de paiement n’est pas payée, comme dans le budget', () => {
    expect(run([invoice({}, 'close')]).invoices[0]!.paid).toBe(false);
  });
  it('échéance proche seulement si la méthode donne un horizon', () => {
    const d = structuredClone(def);
    config(d).paymentHorizonDays = 10;
    const soon = invoice({ date_echeance: '2026-11-25' }, 'en_cours');
    expect(only(soon)).toEqual([]);
    expect(only(soon, d)).toEqual(['warning:payment_soon']);
    expect(run([soon], d).alerts.find((a) => a.kind === 'payment_soon')!.message).toContain('pas encore « bon à payer »');
  });
  it('payée sans bon à payer : à vérifier', () => {
    expect(only(invoice({ date_paiement: '2026-11-01' }, 'en_cours'))).toEqual(['warning:paid_without_approval']);
  });

  it('acompte, pénalités et retenue : le budget suit chaque paiement à sa date', () => {
    const line = item('ligne_budgetaire', { montant_prevu: 20000 }, null);
    const deposit = item('facture', { montant: 3000, ligne_budgetaire: line.id, date_paiement: '2026-02-01' }, 'close');
    const last = (extra: FieldValues) => item('facture', { montant: 10000, acompte_deduit: 3000, penalites: 200, retenue_garantie: 500, retenue_a_liberer_le: '2026-11-01', ligne_budgetaire: line.id, date_paiement: '2026-06-01', ...extra }, 'close');
    const feed = (i: Item) => procurementBudgetFeed(def, resolveProcurementConfig(def), [line, deposit, i]).lines[0]!;
    const kept = last({});
    expect(run([line, deposit, kept]).invoices.find((f) => f.id === kept.id)).toMatchObject({ toPay: 6300, retention: 500 });
    expect(feed(kept)).toMatchObject({ actual: 9800, paid: 9300 });
    expect(feed(kept).explanation).toContain('2 factures non annulées liées');
    expect(kinds([kept])).toContain('warning:retention_due');
    const released = last({ retenue_liberee_le: '2027-06-01' });
    expect(feed(released)).toMatchObject({ actual: 9800, paid: 9800 });
    expect(feed(released).sources.filter((x) => x.itemId === released.id).map((x) => [x.amount, x.paidDate])).toEqual([[6300, '2026-06-01'], [500, '2027-06-01']]);
    expect(kinds([released])).not.toContain('warning:retention_due');
  });
  it('une retenue plus grande que la facture est bornée', () => {
    expect(run([invoice({ retenue_garantie: 5000 })]).invoices[0]).toMatchObject({ retention: 1000, toPay: 0 });
  });
});

describe('réceptions (D-776)', () => {
  const scene = (o: { orderState?: string; deliveries?: [number, number, string?][]; expected?: string; lineState?: string } = {}) => {
    const bc = item('commande', { montant: 1000 }, o.orderState ?? 'en_cours');
    const lc = item('ligne_commande', { commande: bc.id, quantite: 10, prix_unitaire: 100, date_attendue: o.expected ?? '2026-11-10' }, o.lineState ?? 'a_recevoir', { title: 'Écran 24 pouces' });
    const receipts = (o.deliveries ?? []).flatMap(([delivered, refused, state]) => {
      const rc = item('reception', { commande: bc.id, date_reception: '2026-11-05' }, state ?? 'a_controler');
      return [rc, item('ligne_reception', { reception: rc.id, ligne_commande: lc.id, quantite_livree: delivered, quantite_refusee: refused, motif_refus: 'cassé' }, null)];
    });
    return { bc, lc, all: [bc, lc, ...receipts] };
  };

  it('livraison en deux fois, un refus : le refusé reste à livrer, la ligne est en retard', () => {
    const s = run(scene({ deliveries: [[6, 1], [2, 0]] }).all);
    expect(s.orderLines[0]).toMatchObject({ delivered: 8, refused: 1, accepted: 7, remaining: 3, status: 'partial', lateDays: 10, amount: 1000 });
    expect(s.orders[0]).toMatchObject({ delivery: 'partial', receivedShare: 0.7 });
    expect(s.alerts.map((a) => a.kind)).toEqual(['delivery_late']);
    expect(s.alerts[0]!.message).toContain('reste 3 à livrer');
  });
  it('tout reçu : plus de retard ; trop reçu : à vérifier', () => {
    expect(run(scene({ deliveries: [[10, 0]] }).all).orders[0]!.delivery).toBe('received');
    expect(kinds(scene({ deliveries: [[10, 0]] }).all)).toEqual([]);
    expect(kinds(scene({ deliveries: [[12, 0]] }).all)).toEqual(['warning:over_delivery']);
  });
  it('réception annulée ou supprimée : ses quantités ne comptent plus', () => {
    expect(run(scene({ deliveries: [[10, 0, 'annulee']] }).all).orderLines[0]).toMatchObject({ delivered: 0, status: 'waiting' });
    const { all } = scene({ deliveries: [[10, 0]] });
    expect(run(all.map((i) => (i.typeKey === 'reception' ? { ...i, deletedAt: '2026-11-06' } : i))).orderLines[0]!.delivered).toBe(0);
  });
  it('ligne soldée sans tout recevoir : plus de reste ni d’alerte, et c’est dit', () => {
    const s = run(scene({ deliveries: [[4, 0]], lineState: 'soldee' }).all);
    expect(s.orderLines[0]).toMatchObject({ status: 'closed', remaining: 0 });
    expect(s.orders[0]!.delivery).toBe('closed');
    expect(s.alerts).toEqual([]);
  });
  it('commande pas encore passée alors que la livraison est attendue ; commande annulée : rien', () => {
    expect(kinds(scene({ orderState: 'accord_demande' }).all)).toEqual(['warning:order_not_placed']);
    expect(kinds(scene({ orderState: 'annulee' }).all)).toEqual([]);
  });
  it('payer plus que reçu se signale dès la première réception ; un acompte avant livraison, non', () => {
    const { bc, all } = scene({ deliveries: [[4, 0]], expected: '2026-12-10' });
    const paid = item('facture', { commande: bc.id, montant: 1000, date_paiement: '2026-11-06' }, 'close');
    expect(kinds([...all, paid])).toEqual(['warning:invoiced_over_received']);
    const before = scene({ expected: '2026-12-10' });
    expect(kinds([...before.all, item('facture', { commande: before.bc.id, montant: 300, date_paiement: '2026-11-06' }, 'close')])).toEqual([]);
    // Une facture encore en vérification ne déclenche rien.
    expect(kinds([...all, item('facture', { commande: bc.id, montant: 1000 }, 'en_cours')])).toEqual([]);
  });
  it('les Rappels disent la livraison attendue et la retenue à rendre', () => {
    const { all } = scene({});
    const fa = item('facture', { montant: 100, retenue_garantie: 5, retenue_a_liberer_le: '2026-11-01' }, 'bon_a_payer');
    const titles = procurementNoticeDeadlines(def, [...all, fa], TODAY, null).map((d) => d.title);
    expect(titles).toEqual(['Livraison attendue : Écran 24 pouces', `Retenue de garantie à rendre : ${fa.title}`]);
    expect(procurementNoticeDeadlines(def, scene({ deliveries: [[10, 0]] }).all, TODAY, null)).toEqual([]);
    expect(procurementNoticeDeadlines(def, scene({ expected: '2027-03-01' }).all, TODAY, null)).toEqual([]);
  });
  it('export, tableau de bord et droits suivent', () => {
    const { bc, lc, all } = scene({ deliveries: [[6, 1]] });
    const s = run([...all, item('facture', { commande: bc.id, montant: 600, date_echeance: '2026-12-01' }, 'en_cours')]);
    expect(procurementList(s).tables.map((t) => t.heading)).toEqual(['Devis, commandes et factures', 'Paiement des factures', 'Lignes de commande', 'Réceptions', 'Alertes']);
    expect(procurementCockpitFigures(s)).toMatchObject({ toPay: { count: 0, amount: 0, toCheck: 1 }, toReceive: 1 });
    const seen = reduceProcurementSummary(s, (id) => id !== lc.id);
    expect(seen.orderLines).toEqual([]);
    expect(seen.receipts[0]!.lines[0]!.orderLineId).toBeNull();
    expect(seen.alerts.some((a) => a.itemId === lc.id)).toBe(false);
  });
});

describe('matériel remis (D-777)', () => {
  it('stock, remis, garantie, ancien à reprendre, numéro porté deux fois', () => {
    const a = item('materiel', { numero_serie: 'SN-1', fin_garantie: '2026-01-01' }, 'en_stock');
    const b = item('materiel', { numero_serie: 'sn-1', remis_a: 'Camille', lieu: 'Bureau 12', date_remise: '2026-11-02', ancien_materiel: 'Écran 4471' }, 'remis');
    const s = run([a, b]);
    expect(s.equipment).toMatchObject([
      { status: 'stock', warrantyOver: true, quantity: 1 },
      { status: 'handed', holder: 'Camille', place: 'Bureau 12', old: 'Écran 4471', oldReturned: null },
    ]);
    expect(s.alerts.map((x) => x.kind).sort()).toEqual(['old_not_returned', 'serial_twice', 'serial_twice']);
    expect(kinds([{ ...a, state: 'retire' }, { ...b, fields: { ...b.fields, ancien_repris_le: '2026-11-03' } }])).toEqual([]);
  });
  it('numéros collés : un par ligne, sans vide ni double', () => {
    expect(serialList('A1\r\n\n a2 \nA1\nA2')).toEqual(['A1', 'a2']);
  });
});

describe('constats de la relecture', () => {
  it('commande à la corbeille ou close : ses lignes n’attendent plus rien', () => {
    const bc = item('commande', { montant: 100 }, 'en_cours');
    const line = item('ligne_commande', { commande: bc.id, quantite: 2, date_attendue: '2026-11-01' }, 'a_recevoir');
    expect(kinds([bc, line])).toEqual(['warning:delivery_late']);
    expect(kinds([line])).toEqual([]);
    expect(procurementNoticeDeadlines(def, [line], TODAY, null)).toEqual([]);
    const closed = run([{ ...bc, state: 'close' }, line]);
    expect([closed.alerts, closed.orders[0]!.delivery]).toEqual([[], 'closed']);
    expect(procurementCockpitFigures(closed).toReceive).toBe(0);
  });
  it('le nom d’un lieu ou d’un ancien matériel illisible ne sort pas', () => {
    const d = structuredClone(def);
    Object.assign(d.objectTypes.find((t) => t.key === 'materiel')!.fields.find((f) => f.key === 'lieu')!, { type: 'reference', refType: 'fournisseur' });
    const secret = item('fournisseur', {}, null, { title: 'SECRET' });
    const s = run([secret, item('materiel', { lieu: secret.id }, 'en_stock')], d);
    expect(s.equipment[0]!.place).toBe('SECRET');
    expect(JSON.stringify(reduceProcurementSummary(s, (id) => id !== secret.id).equipment)).not.toContain('SECRET');
  });
  it('une déduction ne reprend ni le montant, ni un champ calculé ; une retenue a sa date de restitution', () => {
    const issues = (patch: object) => {
      const c = structuredClone(config(def));
      Object.assign(c.pieces!.find((p) => p.kind === 'invoice')!, patch);
      return validateProcurementConfig(c, def).issues.map((i) => i.path!.split('.').at(-1));
    };
    expect(issues({})).toEqual([]);
    expect(issues({ depositField: 'montant' })).toEqual(['depositField']);
    expect(issues({ retentionField: 'net_a_payer' })).toEqual(['retentionField']);
    expect(issues({ retentionReleasedField: undefined })).toEqual(['retentionReleasedField']);
  });
  it('les ajouts gardent les lignes de la méthode, et un type étranger de même clé', () => {
    const base = withRecommendedPayments(phasesMethod_1_15_0);
    const own = structuredClone(def.objectTypes.find((t) => t.key === 'ligne_commande')!);
    const d = structuredClone(base);
    d.workflows.push(structuredClone(def.workflows.find((w) => w.key === own.workflow)!));
    d.objectTypes.push({ ...own, key: 'mon_article', refPrefix: 'MA' }, { ...own, key: 'reception', label: 'Accueil', refPrefix: 'AC', fields: [{ key: 'salle', label: 'Salle', type: 'text' }], roles: {} });
    config(d).orderLines = [{ typeKey: 'mon_article', orderField: 'commande', quantityField: 'quantite' }];
    const out = withRecommendedReceipts(d);
    expect(config(out)).toMatchObject({ orderLines: [{ typeKey: 'mon_article' }], receipts: [{ typeKey: 'reception_2' }], receiptLines: [{ typeKey: 'ligne_reception' }], equipment: [{ typeKey: 'materiel' }] });
    expect(out.objectTypes.find((t) => t.key === 'reception')!.label).toBe('Accueil');
    expect([validateMethodDefinition(out).issues, resolveProcurementConfig(out).issues]).toEqual([[], []]);
    // Retiré puis remis : les types déjà ajoutés sont repris, pas doublés.
    const again = structuredClone(out);
    for (const k of ['receipts', 'receiptLines', 'equipment'] as const) delete config(again)[k];
    expect(withRecommendedReceipts(again).objectTypes).toHaveLength(out.objectTypes.length);
  });
  it('facture annulée hors de l’export des paiements ; centimes arrondis sans fausse explication', () => {
    const s = run([item('facture', { montant: 100, date_echeance: '2026-12-01' }, 'annulee')]);
    expect(procurementList(s).tables.map((t) => t.heading)).not.toContain('Paiement des factures');
    const m = item('marche', { montant_initial: 1000 }, 'en_cours');
    const old = run([m, item('facture', { marche: m.id, montant: 100.125 }, 'en_preparation')], phasesMethod_1_15_0);
    expect(JSON.stringify(old)).not.toContain('acomptes déduits');
    expect(procurementList(old).tables.map((t) => t.heading)).not.toContain('Paiement des factures');
  });
});
