/** Module Finance (UC-18) : configuration, agrégats budgétaires, explications, périodes et charge. */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import {
  computeBudget,
  computeWorkload,
  distributeLoad,
  formatAmount,
  periodOf,
  periodsBetween,
  resolveFinanceConfig,
  splitCapacities,
  validateFinanceConfig,
  withRecommendedFinance,
} from '../../src/core/finance';
// Base sans module configuré : la méthode simple 1.3.0 (la 1.4.0 intègre la configuration recommandée).
import { blankMethod, simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.finance', version: '1.0.0' });
const state = resolveFinanceConfig(def);

let seq = 0;
function item(typeKey: string, fields: FieldValues, state: string, extra: Partial<Item> = {}): Item {
  seq++;
  return {
    id: `id-${seq}`,
    projectId: 'p',
    typeKey,
    ref: `${typeKey === 'action' ? 'A' : 'B'}-${seq}`,
    title: `Objet ${seq}`,
    state,
    fields,
    provenance: { kind: 'manual' },
    rev: 1,
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 't',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 't',
    deletedAt: null,
    ...extra,
  } as Item;
}
const line = (fields: FieldValues, st = 'demande', extra: Partial<Item> = {}) => item('ligne_budgetaire', fields, st, extra);
const action = (fields: FieldValues, st = 'a_faire') => item('action', fields, st);

describe('configuration recommandée et validation', () => {
  it('produit une méthode valide ; la charge est ajoutée au type action', () => {
    expect(validateMethodDefinition(def).issues).toEqual([]);
    expect(state.source).toBe('method');
    expect(state.config!.workload).toEqual({ types: [{ typeKey: 'action', loadField: 'charge' }], period: 'week', unit: 'j' });
    expect(def.objectTypes.find((t) => t.key === 'action')!.fields.some((f) => f.key === 'charge')).toBe(true);
  });

  it('méthode vierge : budget seul (aucun type action pour la charge)', () => {
    const d = withRecommendedFinance({ ...blankMethod, key: 'test.vierge', version: '1.0.0' });
    expect(validateMethodDefinition(d).issues).toEqual([]);
    expect(resolveFinanceConfig(d).config).toMatchObject({ budget: { currency: '€' } });
    expect(resolveFinanceConfig(d).config!.workload).toBeUndefined();
  });

  it('sans bloc : non configuré', () => {
    expect(resolveFinanceConfig(simpleMethod)).toEqual({ config: null, source: 'none', issues: [] });
    const b = computeBudget(simpleMethod, resolveFinanceConfig(simpleMethod), []);
    expect(b.configured).toBe(false);
    expect(b.explanations[0]!.text).toBe('La méthode de ce projet ne suit pas de budget.');
    expect(computeWorkload(simpleMethod, resolveFinanceConfig(simpleMethod), []).explanations[0]).toBe('La méthode de ce projet ne suit pas la charge.');
  });

  it('refuse un bloc vide, sans montant, en double ou mal typé', () => {
    expect(validateFinanceConfig({}).issues[0]!.message).toBe('Le bloc doit configurer le budget, la charge, ou les deux.');
    expect(validateFinanceConfig({ budget: { types: [{ typeKey: 'x' }, { typeKey: 'x', plannedField: 'a' }] } }).issues.map((i) => i.message)).toEqual([
      'Type budgétaire configuré deux fois : x.',
      'Le type « x » doit désigner au moins un montant (prévu, commandé ou payé).',
    ]);
    expect(validateFinanceConfig({ workload: { types: [{ typeKey: 'a', loadField: 'c' }], period: 'day', unit: 'j' } }).issues[0]!.path).toBe('modules.finance.workload.period');
    const r = validateFinanceConfig(
      {
        budget: { types: [{ typeKey: 'action', plannedField: 'titre', categoryField: 'debut' }], envelopeField: 'objectif' },
        workload: { types: [{ typeKey: 'decision', loadField: 'description' }], period: 'month', unit: 'h' },
      },
      def,
    );
    expect(r.issues.map((i) => i.message)).toEqual([
      'Le type « Action » doit porter l’usage « Ligne budgétaire (module Budget) ».',
      'Montant prévu : champ « titre » inconnu dans le type « Action ».',
      'Catégorie : le champ « Début » doit être de type enum (actuellement date).',
      'Enveloppe : le champ « Objectif » doit être de type number.',
      'Charge : le champ « Description » doit être de type number (actuellement longtext).',
      'Période : le type « Décision » n’a aucune date (début ou fin) pour répartir la charge.',
    ]);
  });
});

describe('agrégats budgétaires', () => {
  const lines = [
    line({ categorie: 'materiel', montant_prevu: 1000, montant_engage: 1200, montant_realise: 500 }, 'commandee'), // dépassement engagé
    line({ categorie: 'logiciel', montant_prevu: 2000.1, montant_engage: 1000.2 }, 'demande'), // réalisé vide
    line({ montant_prevu: 500 }, 'demande'), // sans catégorie, engagé et réalisé vides
    line({ categorie: 'materiel', montant_prevu: 9999, montant_engage: 9999, montant_realise: 9999 }, 'annulee'), // exclue
    line({ categorie: 'materiel', montant_prevu: 7, montant_engage: 7 }, 'demande', { deletedAt: '2026-02-02T00:00:00Z' }), // supprimée
    line({ categorie: 'prestation', montant_engage: 300 }, 'commandee'), // engagé sans prévu
  ];
  const b = computeBudget(def, state, lines, { enveloppe_budgetaire: 3400 });

  it('totaux sur les lignes non annulées, valeurs vides comptées pour 0, arrondis au centime', () => {
    expect(b.totals).toEqual({ planned: 3500.1, committed: 2500.2, actual: 500 });
    expect(b.variances).toEqual({ committed: 999.9, actual: 3000.1 });
    expect(b.lines).toHaveLength(5);
    expect(b.lines.find((l) => l.excluded)!.stateLabel).toBe('Annulée');
  });

  it('explique chaque calcul', () => {
    const planned = b.explanations.find((e) => e.key === 'planned')!;
    expect(planned.text).toBe(
      'Total « Montant prévu » sur 4 lignes (Lignes budgétaires) ; 1 ligne sans montant, comptée pour 0 ; 1 ligne annulée, non comptée = 3 500,10 €.',
    );
    expect(b.explanations.find((e) => e.key === 'actual')!.text).toContain('3 lignes sans montant, comptées pour 0');
    expect(b.explanations.find((e) => e.key === 'variance_committed')!.text).toBe(
      'Total prévu − total commandé = 3 500,10 € − 2 500,20 € = 999,90 € (marge restante).',
    );
    expect(b.explanations.find((e) => e.key === 'envelope')!.text).toContain('3 400,00 €');
  });

  it('alerte sur les dépassements de ligne, d’enveloppe, de seuil et l’engagé sans prévu', () => {
    expect(b.alerts.map((a) => [a.level, a.message])).toEqual([
      ['danger', 'Le total prévu (3 500,10 €) dépasse « Enveloppe budgétaire » (3 400,00 €).'],
      ['danger', 'B-1 « Objet 1 » : commandé 1 200,00 € supérieur au prévu 1 000,00 €.'],
      ['warning', 'B-6 « Objet 6 » : montant commandé ou payé sans montant prévu.'],
    ]);
    const over = computeBudget(def, state, [line({ montant_prevu: 100, montant_engage: 20 }), line({ montant_prevu: 100, montant_realise: 250 })]);
    expect(over.alerts.map((a) => a.message)).toEqual([
      'Dépassement : le total payé (250,00 €) dépasse le total prévu (200,00 €) de 50,00 €.',
      `B-${seq} « Objet ${seq} » : payé 250,00 € supérieur au prévu 100,00 €.`,
      // BAO-8 étape 4a et relance 1 (D-269, D-270, D-271) : un payé au-delà du commandé (ici aucun commandé), cause facultative.
      `B-${seq} « Objet ${seq} » : payé 250,00 € au-delà du commandé 0,00 € — dépassement de 250,00 €`,
    ]);
    const near = computeBudget(def, state, [line({ montant_prevu: 100, montant_engage: 95 })]);
    expect(near.alerts.map((a) => [a.level, a.message])).toEqual([
      ['warning', 'Seuil d’alerte atteint : le total commandé (95,00 €) atteint 95 % du prévu (seuil : 90 %).'],
    ]);
  });

  it('ventile par catégorie (somme = totaux) et par état du cycle d’achat', () => {
    expect(b.byCategory.map((g) => [g.label, g.count, g.totals.planned, g.overrun])).toEqual([
      ['Matériel', 1, 1000, true],
      ['Logiciel', 1, 2000.1, false],
      ['Prestation', 1, 0, true],
      ['Sans catégorie', 1, 500, false],
    ]);
    const sum = b.byCategory.reduce((a, g) => a + g.totals.committed, 0);
    expect(Math.round(sum * 100) / 100).toBe(b.totals.committed);
    expect(b.byState.map((g) => [g.label, g.count])).toEqual([
      ['Demandée', 2],
      ['Commandée', 2],
      ['Annulée (exclu des totaux)', 1],
    ]);
  });

  it('recalcule après transition (annulation) et modification', () => {
    const moved = lines.map((l) => (l.id === lines[0]!.id ? { ...l, state: 'annulee' } : l));
    expect(computeBudget(def, state, moved).totals.committed).toBe(1300.2);
    const edited = lines.map((l) => (l.id === lines[2]!.id ? { ...l, fields: { ...l.fields, montant_engage: 400 } } : l));
    expect(computeBudget(def, state, edited).totals.committed).toBe(2900.2);
  });
});

describe('format', () => {
  it('met en forme les montants en français', () => {
    expect(formatAmount(1234567.891)).toBe('1 234 567,89');
    expect(formatAmount(-2000)).toBe('−2 000');
    expect(formatAmount(0.5)).toBe('0,5');
    expect(formatAmount(0)).toBe('0');
  });
});

describe('périodes et répartition', () => {
  it('semaine du lundi au dimanche, mois civil', () => {
    expect(periodOf('week', '2026-10-07')).toEqual({ key: '2026-10-05', label: 'Semaine du 05/10/2026', start: '2026-10-05', end: '2026-10-11' });
    expect(periodOf('week', '2026-10-05').key).toBe('2026-10-05');
    expect(periodOf('week', '2026-10-11').key).toBe('2026-10-05');
    expect(periodOf('month', '2024-02-10')).toEqual({ key: '2024-02', label: 'février 2024', start: '2024-02-01', end: '2024-02-29' });
    expect(periodOf('month', '2026-12-31').end).toBe('2026-12-31');
    expect(periodsBetween('month', '2026-11-15', '2027-01-02').map((p) => p.key)).toEqual(['2026-11', '2026-12', '2027-01']);
  });

  it('répartit au prorata des jours (calendaires avec `null`, de travail sans paramètre : CAL-g, D-132) ; une seule date : tout dans sa période', () => {
    // Du jeudi 08/10 au mercredi 14/10 : 4 jours semaine 1, 3 jours semaine 2 (jours du calendrier, `null`) ; en jours de travail (départ) 2 et 3 sur 5.
    expect(Object.fromEntries(distributeLoad('week', 7, '2026-10-08', '2026-10-14', null))).toEqual({ '2026-10-05': 4, '2026-10-12': 3 });
    expect(Object.fromEntries(distributeLoad('week', 7, '2026-10-08', '2026-10-14'))).toEqual({ '2026-10-05': 2.8, '2026-10-12': 4.2 });
    expect(Object.fromEntries(distributeLoad('week', 3, null, '2026-10-14'))).toEqual({ '2026-10-12': 3 });
    expect(Object.fromEntries(distributeLoad('week', 3, '2026-10-14', null))).toEqual({ '2026-10-12': 3 });
    expect(Object.fromEntries(distributeLoad('week', 3, '2026-10-20', '2026-10-14'))).toEqual({ '2026-10-12': 3 });
    expect(distributeLoad('week', 3, null, null).size).toBe(0);
  });
});

describe('charge par ressource', () => {
  const actions = [
    action({ responsable: 'Alice', charge: 7, debut: '2026-10-08', echeance: '2026-10-14' }, 'en_cours'),
    action({ responsable: ' Alice ', charge: 2, echeance: '2026-10-09' }),
    action({ responsable: 'Bob', charge: 1, echeance: '2026-10-20' }),
    action({ responsable: 'Bob', charge: 5 }), // non planifiée
    action({ charge: 1, echeance: '2026-10-06' }), // sans ressource
    action({ responsable: 'Alice', charge: 10, echeance: '2026-10-06' }, 'terminee'), // terminée : exclue
    action({ responsable: 'Alice', charge: 10, echeance: '2026-10-06' }, 'annulee'), // annulée : exclue
    action({ responsable: 'Alice', echeance: '2026-10-06' }), // sans charge
  ].map((a, i) => ({ ...a, ref: `A-${i + 1}` }));

  it('agrège par ressource et période, signale la surcharge au-delà de la capacité', () => {
    // CAL-g : `null` = jours du calendrier, la règle d'origine de cet essai (la répartition en jours de travail est essayée dans `cal-charge-jours`).
    const w = computeWorkload(def, state, actions, { Alice: 5, Carole: 3 }, null);
    expect(w.periods.map((p) => p.key)).toEqual(['2026-10-05', '2026-10-12', '2026-10-19']);
    const alice = w.resources.find((r) => r.resource === 'Alice')!;
    expect(alice.cells.map((c) => [c.load, c.overload])).toEqual([
      [6, true],
      [3, false],
      [0, false],
    ]);
    expect(alice.cells[0]!.contributions.map((c) => [c.ref, c.load])).toEqual([
      ['A-1', 4],
      ['A-2', 2],
    ]);
    expect(alice).toMatchObject({ capacity: 5, total: 9, overloadedPeriods: 1, unscheduled: 0 });
    // D-328 : seules les personnes chargées dans le projet ont une ligne (Carole, capacité seule, n'en a pas).
    expect(w.resources.map((r) => r.label)).toEqual(['Alice', 'Bob', 'Sans ressource']);
    expect(w.resources.find((r) => r.resource === 'Bob')).toMatchObject({ capacity: null, total: 6, unscheduled: 5 });
    expect(w.unscheduled.map((u) => u.ref)).toEqual(['A-4']);
    expect(w.alerts).toEqual([
      { resource: 'Alice', period: '2026-10-05', message: 'Surcharge : Alice — Semaine du 05/10/2026 : 6 j pour une capacité de 5 j (dépassement de 1 j).' },
    ]);
    expect(w.explanations.join(' ')).toContain('éléments terminés et annulés exclus : l’onglet montre le travail qui reste à faire (1 élément terminé ignoré)');
  });

  it('la case `includeDone` est sans effet sur l’onglet « Charge »', () => {
    const cfg = { ...state, config: { ...state.config!, workload: { ...state.config!.workload!, includeDone: true } } };
    const w = computeWorkload(def, cfg, actions, {});
    expect(w.resources.find((r) => r.resource === 'Alice')!.total).toBe(9);
  });

  it('sans aucune charge : aucune période', () => {
    const w = computeWorkload(def, state, [], { Alice: 5 });
    expect(w.periods).toEqual([]);
    expect(w.resources).toEqual([]);
  });
});

describe('relance 2 : défauts corrigés', () => {
  // Deux types budgétaires : le second ne configure que le montant engagé.
  const multi: MethodDefinition = structuredClone(def);
  multi.objectTypes.push({
    key: 'frais',
    label: 'Frais',
    pluralLabel: 'Frais',
    refPrefix: 'F',
    traits: ['cost'],
    fields: [{ key: 'engage', label: 'Engagé', type: 'number' }],
  });
  (multi.modules!.finance as { budget: { types: unknown[] } }).budget.types.push({ typeKey: 'frais', committedField: 'engage' });
  const multiState = resolveFinanceConfig(multi);

  it('configuration à deux types valide', () => {
    expect(multiState.issues).toEqual([]);
  });

  it('pas d’alerte « sans montant prévu » pour un type qui ne configure pas de prévu', () => {
    const frais = { ...item('frais', { engage: 50 }, ''), ref: 'F-1', state: null };
    const b = computeBudget(multi, multiState, [line({ montant_prevu: 100, montant_engage: 10 }), frais]);
    expect(b.alerts.map((a) => a.message).filter((m) => m.includes('sans montant prévu'))).toEqual([]);
    expect(b.totals).toEqual({ planned: 100, committed: 60, actual: 0 });
  });

  it('l’explication ne compte comme « sans valeur » que les lignes dont le type configure le montant', () => {
    const frais = { ...item('frais', { engage: 50 }, ''), ref: 'F-1', state: null };
    const b = computeBudget(multi, multiState, [line({ montant_prevu: 100 }), frais]);
    const planned = b.explanations.find((e) => e.key === 'planned')!.text;
    expect(planned).not.toContain('sans valeur');
    expect(planned).toContain('1 ligne dont le type n’a pas ce montant');
  });

  it('refuse un seuil d’alerte supérieur à 1 (sans effet : le dépassement est déjà une alerte)', () => {
    expect(validateFinanceConfig({ budget: { types: [{ typeKey: 'x', plannedField: 'a' }], warningRatio: 1.2 } }).issues.map((i) => i.message)).toEqual([
      'Le seuil d’alerte est une part du prévu, comprise entre 0 et 1 (ex. 0,9 pour 90 %).',
    ]);
  });

  it('l’explication de charge ne parle pas de « charge restante » (la charge saisie est comptée entière)', () => {
    const w = computeWorkload(def, state, [action({ responsable: 'Alice', charge: 2, echeance: '2026-10-06' }, 'en_cours')], {});
    expect(w.explanations.join(' ')).not.toContain('charge restante');
    expect(w.explanations.join(' ')).toContain('charge saisie des éléments non terminés');
  });
});

describe('capacités : unité et période de la saisie (EC-26)', () => {
  const config = { types: [{ typeKey: 'action', loadField: 'charge' }], period: 'week' as const, unit: 'j' };

  it('applique une capacité saisie dans l’unité et la période de la méthode, ignore les autres sans conversion', () => {
    const { applied, ignored } = splitCapacities(config, [
      { resource: 'Alice', capacity: 5, unit: 'j', period: 'week' },
      { resource: 'Bruno', capacity: 30, unit: 'h', period: 'week' },
      { resource: 'Carole', capacity: 20, unit: 'j', period: 'month' },
    ]);
    expect(applied).toEqual({ Alice: 5 });
    expect(ignored).toEqual([
      { resource: 'Bruno', capacity: 30, unit: 'h', period: 'week' },
      { resource: 'Carole', capacity: 20, unit: 'j', period: 'month' },
    ]);
  });

  it('applique telle quelle une capacité sans unité mémorisée, et toutes les capacités si la charge n’est pas configurée', () => {
    expect(splitCapacities(config, [{ resource: 'Alice', capacity: 5, unit: null, period: null }])).toEqual({ applied: { Alice: 5 }, ignored: [] });
    expect(splitCapacities(undefined, [{ resource: 'Bruno', capacity: 30, unit: 'h', period: 'week' }])).toEqual({ applied: { Bruno: 30 }, ignored: [] });
  });
});
