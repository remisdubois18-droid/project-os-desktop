/**
 * BAO-15, étape 1 : cumul des impacts. Valeurs écrites à la main sur dix demandes de la méthode « par phases »
 * (workflow : demandee todo, en_instruction active, approuvee done, rejetee cancelled).
 */
import { describe, expect, it } from 'vitest';
import { approvedChanges, changeStatus, computeChangeImpacts, isApprovedChange, type ChangesConfig } from '../../src/core/changes';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';

const def: MethodDefinition = phasesMethod;
const config: ChangesConfig = { types: [{ typeKey: 'changement', delayField: 'impact_delai', costField: 'impact_cout' }] };

let n = 0;
function item(state: string | null, fields: Record<string, unknown>, typeKey = 'changement'): Item {
  n++;
  return { id: `c${n}`, projectId: 'p', typeKey, ref: `C-${n}`, title: `Demande ${n}`, state, fields, rev: 1, deletedAt: null } as unknown as Item;
}

const items = [
  item('approuvee', { impact_delai: 5, impact_cout: 1000 }), // C-1
  item('approuvee', { impact_delai: 3, impact_cout: 250.5 }), // C-2
  item('approuvee', { impact_delai: -2, impact_cout: -400 }), // C-3 : négatifs
  item('approuvee', { impact_cout: 0 }), // C-4 : délai vide, coût nul
  item('demandee', { impact_delai: 10, impact_cout: 5000 }), // C-5 : en attente
  item('en_instruction', { impact_delai: 1 }), // C-6 : en attente, coût vide
  item('rejetee', { impact_delai: 50, impact_cout: 99999 }), // C-7 : exclue
  item('approuvee', { impact_delai: 'beaucoup', impact_cout: 120 }), // C-8 : texte → non chiffré
  item(null, { impact_delai: 7 }), // C-9 : sans état → non compté
  item('a_faire', { impact_delai: 4 }, 'action'), // C-10 : pas une demande
];

describe('statut d’une demande : seulement la catégorie de l’état', () => {
  it('done = approuvée, todo/active = en attente, cancelled = exclue, inconnu', () => {
    expect(items.slice(0, 9).map((i) => changeStatus(def, i))).toEqual(['approved', 'approved', 'approved', 'approved', 'pending', 'pending', 'excluded', 'approved', 'unknown']);
    expect(isApprovedChange(def, items[0]!)).toBe(true);
    expect(isApprovedChange(def, items[6]!)).toBe(false);
    expect(approvedChanges(def, items).map((i) => i.ref)).toEqual(['C-1', 'C-2', 'C-3', 'C-4', 'C-8']);
  });
});

describe('cumul', () => {
  const r = computeChangeImpacts(def, config, items);
  const refs = (l: { ref: string }[]) => l.map((x) => x.ref);

  it('lignes : neuf demandes, l’action ignorée', () => {
    expect(refs(r.rows)).toEqual(['C-1', 'C-2', 'C-3', 'C-4', 'C-5', 'C-6', 'C-7', 'C-8', 'C-9']);
    expect(r.rows[3]!.delay).toEqual({ kind: 'empty' });
    expect(r.rows[0]!.cost).toEqual({ kind: 'value', value: 1000 });
  });

  it('approuvées : 5 + 3 = 8 jours ; 1000 + 250,5 + 0 + 120 = 1370,5 ; négatifs à part ; non chiffrés nommés', () => {
    expect(r.approved.delay).toEqual({
      total: 8,
      counted: 2,
      negativeTotal: -2,
      negatives: [{ id: 'c3', ref: 'C-3', title: 'Demande 3' }],
      unrated: [
        { id: 'c4', ref: 'C-4', title: 'Demande 4' },
        { id: 'c8', ref: 'C-8', title: 'Demande 8' },
      ],
      unset: [],
    });
    expect(r.approved.cost.total).toBe(1370.5);
    expect(r.approved.cost.counted).toBe(4);
    expect(r.approved.cost.negativeTotal).toBe(-400);
    expect(refs(r.approved.cost.unrated)).toEqual([]);
  });

  it('en attente : 10 + 1 = 11 jours ; 5000 ; C-6 non chiffré en coût ; refusée et sans état exclues', () => {
    expect(r.pending.delay.total).toBe(11);
    expect(r.pending.cost.total).toBe(5000);
    expect(refs(r.pending.cost.unrated)).toEqual(['C-6']);
    expect(r.pending.delay.negativeTotal).toBe(0);
  });

  it('bloc absent : demandes listées, impacts « non réglés », aucun total', () => {
    const none = computeChangeImpacts(def, null, items);
    expect(none.rows).toHaveLength(9);
    expect(none.rows[0]!.delay).toEqual({ kind: 'unset' });
    expect(none.approved.delay.total).toBe(0);
    expect(refs(none.approved.delay.unset)).toEqual(['C-1', 'C-2', 'C-3', 'C-4', 'C-8']);
  });

  it('type réglé sans champ de coût : coût non réglé', () => {
    const half = computeChangeImpacts(def, { types: [{ typeKey: 'changement', delayField: 'impact_delai' }] }, items);
    expect(half.approved.delay.total).toBe(8);
    expect(half.approved.cost.unset).toHaveLength(5);
    expect(half.approved.cost.total).toBe(0);
  });
});
