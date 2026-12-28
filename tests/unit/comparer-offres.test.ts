/** Comparer les offres reçues (D-797, D-798) : notes de prix, comparaison nouvelle, offre retenue, exemple du Studio. */
import { describe, expect, it } from 'vitest';
import { scoreDecisionMatrix } from '../../src/core/analyses/decision-matrix';
import type { AnalysisRecord } from '../../src/core/contracts/api/analyses';
import type { ProcurementConfig, ProcurementPieceRow } from '../../src/core/contracts/api/procurement';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { phasesMethod_1_15_0, simpleMethod } from '../../src/core/methods/builtin';
import {
  hasChoiceReason,
  newComparison,
  offerComparisons,
  orderFromQuote,
  priceNotes,
  resolveProcurementConfig,
  retainOffer,
  withPriceNotes,
  withRecommendedChoiceReason,
  withRecommendedProcurement,
} from '../../src/core/procurement';
import type { GestureCall } from '../../src/core/procurement/gestures';

const def: MethodDefinition = withRecommendedProcurement({ ...simpleMethod, key: 'test.d797', version: '1.0.0' });
const config = resolveProcurementConfig(def).config!;
const quote = (n: number, amount: number | null) => ({ id: `q${n}`, ref: `DV-${n}`, title: `Devis ${n}`, amount, supplier: { id: `s${n}`, label: `Société ${n}` } }) as unknown as ProcurementPieceRow;
const item = (n: number, fields: FieldValues = {}, state = 'en_cours') => ({ id: `q${n}`, ref: `DV-${n}`, title: `Devis ${n}`, typeKey: 'devis', projectId: 'p', rev: 1, state, fields }) as unknown as Item;

describe('notes de prix', () => {
  it('la moins chère a la meilleure note, une offre deux fois plus chère la moitié, sans montant aucune note', () => {
    const amounts = [{ id: 'a', amount: 1000 }, { id: 'b', amount: 2000 }, { id: 'c', amount: null }, { id: 'd', amount: 90000 }];
    const up = priceNotes(amounts, 'higher_better');
    expect([up.get('a'), up.get('b'), up.has('c')]).toEqual([5, 3, false]);
    expect(up.get('d')).toBeGreaterThanOrEqual(0);
    const down = priceNotes(amounts, 'higher_worse');
    expect(down.get('a')).toBeLessThan(down.get('b')!);
    expect(priceNotes([{ id: 'a', amount: 0 }, { id: 'b', amount: 10 }], 'higher_better').get('a')).toBe(up.get('a'));
    expect(priceNotes([], 'higher_better').size).toBe(0);
  });
  it('ne touche que le critère « Prix »', () => {
    const data = newComparison([quote(1, 100), quote(2, 200)], ['Qualité']);
    data.options[0]!.scores.c1 = 3;
    data.options[1]!.scores.prix = 5;
    const next = withPriceNotes(data, [{ id: 'q1', amount: 100 }, { id: 'q2', amount: 400 }]);
    expect(next.options[0]!.scores).toMatchObject({ c1: 3, prix: data.options[0]!.scores.prix });
    expect(next.options[1]!.scores.prix).toBeLessThan(5);
    expect(withPriceNotes({ ...data, criteria: data.criteria.slice(1) }, [])).toMatchObject({ options: data.options });
  });
});

describe('comparaison nouvelle', () => {
  const data = newComparison([quote(1, 100), quote(2, 200)], ['Qualité', ' ', 'prix', 'qualité', 'Délai']);
  it('« Prix » puis les critères écrits, sans doublon ; chaque option est le devis', () => {
    expect(data.criteria.map((c) => c.label)).toEqual(['Prix', 'Qualité', 'Délai']);
    expect(data.options.map((o) => [o.id, o.label])).toEqual([['q1', 'DV-1 Société 1'], ['q2', 'DV-2 Société 2']]);
    // Un critère sans note : aucune offre n'a de rang.
    expect(scoreDecisionMatrix(data).rows.every((r) => r.rank === null)).toBe(true);
    expect(scoreDecisionMatrix(newComparison([quote(1, 100), quote(2, 200)], [])).rows.find((r) => r.id === 'q1')!.rank).toBe(1);
  });
  it('se retrouve par ses devis ; une matrice d’un autre sujet ou archivée n’en est pas une', () => {
    const rec = (id: string, over: Partial<AnalysisRecord> = {}) => ({ id, kind: 'decision_matrix', archived: false, createdAt: `2026-12-0${id}`, data, ...over }) as AnalysisRecord;
    const list = [rec('1'), rec('2'), rec('3', { archived: true }), rec('4', { data: { criteria: [], options: [{ id: 'x', label: 'x', scores: {} }] } }), rec('5', { kind: 'swot' } as never)];
    expect(offerComparisons(list, new Set(['q1', 'q2'])).map((r) => r.id)).toEqual(['2', '1']);
  });
});

describe('offre retenue', () => {
  function world(allowed = true, ask?: { field: string; required: boolean }[]) {
    const log: unknown[][] = [];
    const call = (async (method: string, p: { id: string; to?: string; fields?: FieldValues; comment?: string }) => {
      if (method === 'items.availableTransitions') return ['close', 'annulee'].map((to) => ({ to, allowed, ...(ask ? { ask } : {}) }));
      log.push([method, p.id, p.to ?? p.fields, p.comment]);
      return method === 'items.create' ? { ...p, id: 'cmd', ref: 'BC-1' } : { ...item(Number(p.id.slice(1)), p.fields), rev: 2 };
    }) as unknown as GestureCall;
    return { log, call };
  }
  const winner = item(1, { fournisseur: 's1', montant: 100, marche: 'm1' });
  it('note le motif, écarte les autres et prépare la commande', async () => {
    const { log, call } = world();
    const out = await retainOffer(call, def, config, { winner, losers: [item(2)], reason: ' Meilleur suivi ', order: true });
    expect(out).toMatchObject({ left: [], order: { ref: 'BC-1' } });
    expect(log).toEqual([
      ['items.update', 'q1', { motif_choix: 'Meilleur suivi' }, undefined],
      ['items.transition', 'q1', 'close', 'Meilleur suivi'],
      ['items.update', 'q2', { motif_choix: 'Offre non retenue. Meilleur suivi' }, undefined],
      ['items.transition', 'q2', 'annulee', 'Offre non retenue. Meilleur suivi'],
      ['items.create', undefined, { devis: 'q1', fournisseur: 's1', marche: 'm1', montant: 100 }, undefined],
    ]);
  });
  it('sans motif, ou si le statut ne peut pas changer : refus', async () => {
    const { log, call } = world(false);
    await expect(retainOffer(call, def, config, { winner, losers: [], reason: ' ', order: false })).rejects.toThrow('Écrivez pourquoi');
    expect(log).toEqual([]);
    await expect(retainOffer(call, def, config, { winner, losers: [], reason: 'x', order: false })).rejects.toThrow('DV-1');
  });
  it('un passage qui demande le motif se fait ; un autre champ vide le renvoie à la fiche', async () => {
    const input = { winner, losers: [], reason: 'x', order: false };
    await expect(retainOffer(world(true, [{ field: 'motif_choix', required: true }]).call, def, config, input)).resolves.toMatchObject({ left: [] });
    await expect(retainOffer(world(true, [{ field: 'autre', required: true }]).call, def, config, input)).rejects.toThrow('DV-1');
  });
  it('sans type de commande, rien n’est préparé', () => {
    expect(orderFromQuote(def, { ...config, pieces: config.pieces!.filter((p) => p.kind === 'quote') }, winner)).toBeNull();
  });
});

describe('réglage du motif', () => {
  it('s’ajoute aux devis d’une méthode qui n’en a pas, une seule fois', () => {
    const out = withRecommendedChoiceReason({ ...phasesMethod_1_15_0, key: 'test.p' });
    const block = out.modules!.procurement as ProcurementConfig;
    expect([hasChoiceReason(phasesMethod_1_15_0.modules!.procurement as ProcurementConfig), hasChoiceReason(block)]).toEqual([false, true]);
    expect(validateMethodDefinition(out).issues).toEqual([]);
    expect(resolveProcurementConfig(out).issues).toEqual([]);
    expect(withRecommendedChoiceReason(out)).toBe(out);
  });
  it('n’est permis que sur un devis, dans un champ de texte', () => {
    const wrong = structuredClone(def);
    const pieces = (wrong.modules!.procurement as ProcurementConfig).pieces!;
    pieces.find((p) => p.kind === 'order')!.choiceReasonField = 'montant';
    expect(resolveProcurementConfig(wrong).issues.length).toBeGreaterThan(0);
  });
});
