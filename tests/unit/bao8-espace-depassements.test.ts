/**
 * BAO-8, étape 4d (D-271, réponse 14 ; UC-18, UC-37, UC-08) — espace des dépassements : reconstruction pure des dépassements
 * passés et présents d'une ligne depuis les événements de son historique (`budgetOverrunEpisodes`), données de la section
 * (`budgetOverrunSection`) et tableau « Dépassements » de l'export. Événements écrits À LA MAIN d'après la fiche
 * (`docs/chantiers/BAO-8-BUDGET-COMPLET.md`, « Étape 4d ») :
 * - un dépassement apparaît quand payé > commandé (vide compté 0) d'une ligne non annulée ; il ne prend fin, et le suivant
 *   n'est nouveau, que par la marque « dépassement disparu » (réponses 13, 15, 16) ;
 * - annulation, suppression, disparition sans marque : étapes du même dépassement ;
 * - retour exact aux montants du geste (réponses 17, 18 ; R1) : même dépassement, étape « revenu aux montants du geste » ;
 * - chaque geste garde sa date, son auteur (celui de SON événement) et sa somme ; toutes les causes restent (réponse 12) ;
 * - sans historique : l'état présent seulement, et la phrase.
 */
import { describe, expect, it } from 'vitest';
import { BUDGET_LINE_TOOL_FIELDS, type BudgetLine, type BudgetSummary } from '../../src/core/contracts/api/finance';
import type { FieldValues, HistoryEvent, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import {
  BUDGET_OVERRUN_LINE_NO_HISTORY,
  BUDGET_OVERRUN_NOT_IN_FILE,
  BUDGET_OVERRUN_NO_HISTORY,
  budgetExportDocument,
  budgetOverrunEpisodeText,
  budgetOverrunEpisodes,
  budgetOverrunReplay,
  budgetOverrunSection,
  computeBudget,
  formatMoney,
  gatedOverrunHistory,
  paidOverrunLabel,
  readOverrunHistory,
  resolveFinanceConfig,
  withRecommendedFinance,
} from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';

const T = BUDGET_LINE_TOOL_FIELDS;
const def: MethodDefinition = (() => {
  const d = structuredClone(withRecommendedFinance({ ...simpleMethod, key: 'test.bao8.espace', version: '1.0.0' }));
  d.modules = { ...d.modules, finance: { budget: { types: [{ typeKey: 'ligne_budgetaire', plannedField: 'montant_prevu', committedField: 'montant_engage', actualField: 'montant_realise' }], currency: '€' } } };
  return d;
})();
const cfgs = resolveFinanceConfig(def).config!.budget!.types;
const money = (n: number) => `${formatMoney(n)} €`;
/** Espaces de `formatAmount` (insécables fines) ramenées à l'espace simple, pour écrire les textes attendus à la main. */
const norm = (s: string) => s.replace(/[\u202f\u00a0]/g, ' ');

type Change = Record<string, [unknown, unknown]>;
let seq = 0;
function ev(day: string, by: string, action: string, changes: { field: string; before: unknown; after: unknown }[], data: Record<string, unknown> = {}, id = 'id-LB-3'): HistoryEvent {
  seq += 1;
  return { seq, id: `e${seq}`, at: `${day}T10:00:00.000Z`, actorId: by, actorName: by, projectId: 'p', entityKind: 'item', entityId: id, action, changes, data, correlationId: null } as HistoryEvent;
}
const created = (day: string, by: string, fields: FieldValues, id = 'id-LB-3') => ev(day, by, 'created', [], { ref: 'LB-3', typeKey: 'ligne_budgetaire', title: 'Licences', state: 'demande', fields }, id);
const upd = (day: string, by: string, c: Change, id = 'id-LB-3') => ev(day, by, 'updated', Object.entries(c).map(([k, [before, after]]) => ({ field: `fields.${k}`, before, after })), { ref: 'LB-3' }, id);
const state = (day: string, by: string, from: string, to: string) => ev(day, by, 'transitioned', [{ field: 'state', before: from, after: to }], { ref: 'LB-3' });
const act = (day: string, by: string, action: 'deleted' | 'restored') => ev(day, by, action, [], { ref: 'LB-3' });

/** État d'aujourd'hui rejoué par l'essai (valeurs et état), pour construire la ligne par le vrai calcul du budget. */
function today(events: HistoryEvent[]): { fields: FieldValues; state: string } {
  let fields: Record<string, unknown> = {};
  let st = 'demande';
  for (const e of [...events].sort((a, b) => a.seq - b.seq)) {
    if (e.action === 'created') fields = { ...((e.data as { fields: FieldValues }).fields) };
    for (const c of e.changes) {
      if (c.field === 'state') st = c.after as string;
      else if (c.field.startsWith('fields.')) {
        if (c.after === null) delete fields[c.field.slice(7)];
        else fields[c.field.slice(7)] = c.after;
      }
    }
  }
  return { fields: fields as FieldValues, state: st };
}
function item(ref: string, fields: FieldValues, st = 'demande', title = 'Licences'): Item {
  return { id: `id-${ref}`, projectId: 'p', typeKey: 'ligne_budgetaire', ref, title, state: st, fields, rev: 1, createdAt: '', createdBy: 't', updatedAt: '', updatedBy: 't', deletedAt: null } as unknown as Item;
}
const summaryOf = (items: Item[]): BudgetSummary => computeBudget(def, resolveFinanceConfig(def), items, {});
function lineOf(events: HistoryEvent[]): BudgetLine {
  const t = today(events);
  return summaryOf([item('LB-3', t.fields, t.state)]).lines[0]!;
}
/** Dépassements d'une ligne, avec le contrôle d'égalité de l'état présent (`linePaidOverrun` appelé sur les valeurs rejouées). */
function episodes(events: HistoryEvent[]) {
  const line = lineOf(events);
  const replay = budgetOverrunReplay(def, cfgs, line, events);
  expect(replay.final).toEqual(line.excluded ? null : (line.paidOverrun ?? null));
  expect(budgetOverrunEpisodes(def, cfgs, line, events)).toEqual(replay.episodes);
  return { line, eps: replay.episodes, texts: replay.episodes.map((e) => norm(budgetOverrunEpisodeText(e, money, e.present ? paidOverrunLabel(line, money) : null))) };
}

const F0 = { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500 };
const SEEN: Change = { [T.seen]: [null, true], [T.treated]: [null, 500], [T.committed]: [null, 6000] };
/** Exemple de la réponse 14 : « vu » par A, commande relevée, nouveau dépassement, cause par B. */
const example14 = () => [
  created('2026-03-01', 'Compte A', F0),
  upd('2026-03-03', 'Compte A', SEEN),
  upd('2026-04-10', 'Compte C', { montant_engage: [6000, 7000], [T.gone]: [null, true] }),
  upd('2026-05-02', 'Compte C', { montant_realise: [6500, 7300] }),
  upd('2026-05-05', 'Compte B', { [T.cause]: [null, 'Frais de port'], [T.treated]: [500, 300], [T.committed]: [6000, 7000], [T.gone]: [true, null], [T.seen]: [true, null] }),
];

describe('4d — reconstruction : apparition, gestes, disparition par la marque', () => {
  it('exemple de la réponse 14 : deux dépassements, chacun avec sa justification, ses dates et son auteur', () => {
    const { eps, texts } = episodes(example14());
    expect(eps).toHaveLength(2);
    expect(eps[0]).toMatchObject({
      lineId: 'id-LB-3', ref: 'LB-3', title: 'Licences', historyRead: true,
      appearedAt: '2026-03-01T10:00:00.000Z', paidAtAppearance: 6500, committedAtAppearance: 6000, highest: 500,
      endedAt: '2026-04-10T10:00:00.000Z', endReason: 'committed_raised', present: false, steps: [],
    });
    expect(eps[0]!.gestures).toEqual([{ at: '2026-03-03T10:00:00.000Z', by: 'Compte A', kind: 'seen', cause: null, cost: null, treatedFor: 500 }]);
    expect(eps[1]).toMatchObject({ appearedAt: '2026-05-02T10:00:00.000Z', paidAtAppearance: 7300, committedAtAppearance: 7000, highest: 300, endedAt: null, endReason: null, present: true });
    expect(eps[1]!.gestures).toEqual([{ at: '2026-05-05T10:00:00.000Z', by: 'Compte B', kind: 'cause', cause: 'Frais de port', cost: null, treatedFor: 300 }]);
    expect(texts).toEqual([
      'dépassement apparu le 01/03/2026 (payé 6 500,00 €, commandé 6 000,00 €), « vu » pour 500,00 € le 03/03/2026 par Compte A, disparu le 10/04/2026 (commande relevée)',
      'dépassement apparu le 02/05/2026 (payé 7 300,00 €, commandé 7 000,00 €), cause « Frais de port » le 05/05/2026 par Compte B, présent : expliqué',
    ]);
  });

  it('exemple 15 (55) : disparition par un avoir → « payé baissé » ; par la marque seule (envoyée à la main) → « marque posée »', () => {
    const avoir = episodes([created('2026-03-01', 'A', F0), upd('2026-03-03', 'A', SEEN), upd('2026-04-10', 'B', { montant_realise: [6500, 5900], [T.gone]: [null, true] })]);
    expect(avoir.eps).toHaveLength(1);
    expect(avoir.eps[0]).toMatchObject({ endedAt: '2026-04-10T10:00:00.000Z', endReason: 'paid_lowered', present: false });
    expect(avoir.texts[0]).toContain('disparu le 10/04/2026 (payé baissé)');
    const both = episodes([created('2026-03-01', 'A', F0), upd('2026-03-03', 'A', SEEN), upd('2026-04-10', 'B', { montant_realise: [6500, 6400], montant_engage: [6000, 6400], [T.gone]: [null, true] })]);
    expect(both.texts[0]).toContain('disparu le 10/04/2026 (commande relevée et payé baissé)');
    const alone = episodes([created('2026-03-01', 'A', F0), upd('2026-03-03', 'A', SEEN), upd('2026-04-10', 'B', { [T.gone]: [null, true] })]);
    expect(alone.eps[0]).toMatchObject({ endedAt: '2026-04-10T10:00:00.000Z', endReason: 'mark' });
    expect(alone.texts[0]).toContain('disparu le 10/04/2026 (marque « dépassement disparu » posée)');
  });

  it('(55) dépassement jamais traité, payé baissé puis remonté, sans marque : le même dépassement, étape « sans dépassement du … au … »', () => {
    const { eps, texts } = episodes([created('2026-03-01', 'A', F0), upd('2026-03-10', 'A', { montant_realise: [6500, 5900] }), upd('2026-03-20', 'A', { montant_realise: [5900, 6300] })]);
    expect(eps).toHaveLength(1);
    expect(eps[0]).toMatchObject({ endedAt: null, present: true, highest: 500, steps: [{ kind: 'no_overrun', from: '2026-03-10T10:00:00.000Z', to: '2026-03-20T10:00:00.000Z' }] });
    expect(texts[0]).toBe('dépassement apparu le 01/03/2026 (payé 6 500,00 €, commandé 6 000,00 €), sans dépassement du 10/03/2026 au 20/03/2026, présent : de 300,00 €');
    const still = episodes([created('2026-03-01', 'A', F0), upd('2026-03-10', 'A', { montant_realise: [6500, 5900] })]);
    expect(still.eps[0]).toMatchObject({ present: false, endedAt: null, steps: [{ kind: 'no_overrun', from: '2026-03-10T10:00:00.000Z', to: null }] });
    expect(still.texts[0]).toBe('dépassement apparu le 01/03/2026 (payé 6 500,00 €, commandé 6 000,00 €), sans dépassement depuis le 10/03/2026');
  });

  it('une ligne sans dépassement, jamais : aucun dépassement ; le dépassement peut apparaître après la création', () => {
    expect(episodes([created('2026-03-01', 'A', { montant_prevu: 10000, montant_engage: 6000, montant_realise: 1000 })]).eps).toEqual([]);
    const later = episodes([created('2026-03-01', 'A', { montant_prevu: 10000, montant_engage: 6000 }), upd('2026-03-09', 'B', { montant_realise: [null, 6500] })]);
    expect(later.eps[0]).toMatchObject({ appearedAt: '2026-03-09T10:00:00.000Z', paidAtAppearance: 6500, committedAtAppearance: 6000 });
    const noOrder = episodes([created('2026-03-01', 'A', { montant_prevu: 10000, montant_realise: 500 })]);
    expect(noOrder.eps[0]).toMatchObject({ paidAtAppearance: 500, committedAtAppearance: 0, highest: 500 });
  });
});

describe('4d — étapes sans marque (réponse 16) : le même dépassement', () => {
  it('(61) annulée puis rétablie sans changer les montants : une étape « ligne annulée du … au … », aucun dépassement nouveau', () => {
    const { eps, texts } = episodes([created('2026-03-01', 'A', F0), upd('2026-03-03', 'A', SEEN), state('2026-04-12', 'B', 'demande', 'annulee'), state('2026-04-13', 'B', 'annulee', 'demande')]);
    expect(eps).toHaveLength(1);
    expect(eps[0]).toMatchObject({ present: true, endedAt: null, steps: [{ kind: 'cancelled', from: '2026-04-12T10:00:00.000Z', to: '2026-04-13T10:00:00.000Z' }] });
    expect(texts[0]).toBe('dépassement apparu le 01/03/2026 (payé 6 500,00 €, commandé 6 000,00 €), « vu » pour 500,00 € le 03/03/2026 par A, ligne annulée du 12/04/2026 au 13/04/2026, présent : vu');
  });

  it('ligne encore annulée : étape ouverte « ligne annulée depuis le … », pas de dépassement présent', () => {
    const { eps, texts } = episodes([created('2026-03-01', 'A', F0), state('2026-04-12', 'B', 'demande', 'annulee')]);
    expect(eps[0]).toMatchObject({ present: false, steps: [{ kind: 'cancelled', to: null }] });
    expect(texts[0]).toContain('ligne annulée depuis le 12/04/2026');
  });

  it('(61) supprimée puis restaurée : une étape « supprimée du … au … », aucun dépassement nouveau', () => {
    const { eps, texts } = episodes([created('2026-03-01', 'A', F0), act('2026-04-12', 'B', 'deleted'), act('2026-04-14', 'B', 'restored')]);
    expect(eps).toHaveLength(1);
    expect(eps[0]!.steps).toEqual([{ kind: 'deleted', from: '2026-04-12T10:00:00.000Z', to: '2026-04-14T10:00:00.000Z' }]);
    expect(texts[0]).toContain('supprimée du 12/04/2026 au 14/04/2026');
  });

  it('migration qui fait disparaître le dépassement sans marque, puis retour : étape « sans dépassement », même dépassement', () => {
    const start = [created('2026-03-01', 'A', F0), upd('2026-03-03', 'A', SEEN)];
    const mig = ev('2026-04-01', 'B', 'migrated', [{ field: 'fields.montant_realise', before: 6500, after: null }], { ref: 'LB-3' });
    const back = ev('2026-04-02', 'B', 'migration_reverted', [{ field: 'fields.montant_realise', before: null, after: 6500 }], { ref: 'LB-3' });
    const { eps } = episodes([...start, mig, back]);
    expect(eps).toHaveLength(1);
    expect(eps[0]!.steps).toEqual([{ kind: 'no_overrun', from: '2026-04-01T10:00:00.000Z', to: '2026-04-02T10:00:00.000Z' }]);
  });
});

describe('4d — retour exact aux montants du geste (réponses 17 et 18, R1)', () => {
  const wrong = () => [created('2026-03-01', 'A', F0), upd('2026-03-03', 'A', SEEN), upd('2026-04-10', 'B', { montant_engage: [6000, 7000], [T.gone]: [null, true] })];

  it('(68) réponse 17 : marque posée puis retirée par l’outil → un seul dépassement, étape « disparu du … au …, revenu aux montants du geste »', () => {
    const { eps, texts } = episodes([...wrong(), upd('2026-04-12', 'B', { montant_engage: [7000, 6000], [T.gone]: [true, null] })]);
    expect(eps).toHaveLength(1);
    expect(eps[0]).toMatchObject({ endedAt: null, endReason: null, present: true, steps: [{ kind: 'gone_returned', from: '2026-04-10T10:00:00.000Z', to: '2026-04-12T10:00:00.000Z' }] });
    expect(texts[0]).toBe('dépassement apparu le 01/03/2026 (payé 6 500,00 €, commandé 6 000,00 €), « vu » pour 500,00 € le 03/03/2026 par A, disparu du 10/04/2026 au 12/04/2026, revenu aux montants du geste, présent : vu');
  });

  it('(74) un retrait par l’outil n’est jamais lu comme un geste : un seul geste, celui du 03/03', () => {
    const { eps } = episodes([...wrong(), upd('2026-04-12', 'B', { montant_engage: [7000, 6000], [T.gone]: [true, null] })]);
    expect(eps[0]!.gestures.map((g) => [g.at, g.by, g.kind])).toEqual([['2026-03-03T10:00:00.000Z', 'A', 'seen']]);
  });

  it('réponse 18 : avoir partiel (6 100 €), erreur 7 000 €, corrigée à 6 000 € (marque gardée) → dépassement nouveau de 100 €', () => {
    const { eps, texts } = episodes([
      created('2026-03-01', 'A', F0),
      upd('2026-03-03', 'A', SEEN),
      upd('2026-04-01', 'B', { montant_realise: [6500, 6100] }),
      upd('2026-04-10', 'B', { montant_engage: [6000, 7000], [T.gone]: [null, true] }),
      upd('2026-04-12', 'B', { montant_engage: [7000, 6000] }),
    ]);
    expect(eps).toHaveLength(2);
    expect(eps[0]).toMatchObject({ endedAt: '2026-04-10T10:00:00.000Z', endReason: 'committed_raised', present: false });
    expect(eps[1]).toMatchObject({ appearedAt: '2026-04-12T10:00:00.000Z', paidAtAppearance: 6100, committedAtAppearance: 6000, highest: 100, present: true, gestures: [] });
    expect(texts[1]).toBe('dépassement apparu le 12/04/2026 (payé 6 100,00 €, commandé 6 000,00 €), présent : de 100,00 € — nouveau : le précédent, traité pour 500,00 €, a disparu ; sa trace reste dans l’historique de la ligne');
  });

  it('(75) R1 : avoir 5 900 € (marque), 6 300 € (nouveau, non traité), 6 500 € (retour exact) : le dépassement de 300 € se clôt « revenu aux montants du geste précédent », le premier reprend', () => {
    const { eps, texts } = episodes([
      created('2026-03-01', 'A', F0),
      upd('2026-03-03', 'A', SEEN),
      upd('2026-04-10', 'B', { montant_realise: [6500, 5900], [T.gone]: [null, true] }),
      upd('2026-04-15', 'B', { montant_realise: [5900, 6300] }),
      upd('2026-04-20', 'B', { montant_realise: [6300, 6500], [T.gone]: [true, null] }),
    ]);
    expect(eps).toHaveLength(2);
    expect(eps[0]).toMatchObject({ appearedAt: '2026-03-01T10:00:00.000Z', endedAt: null, present: true, steps: [{ kind: 'gone_returned', from: '2026-04-10T10:00:00.000Z', to: '2026-04-20T10:00:00.000Z' }] });
    expect(eps[1]).toMatchObject({ appearedAt: '2026-04-15T10:00:00.000Z', highest: 300, endedAt: '2026-04-20T10:00:00.000Z', endReason: 'returned_to_previous', present: false, gestures: [] });
    expect(eps.filter((e) => e.present)).toHaveLength(1);
    expect(texts[1]).toBe('dépassement apparu le 15/04/2026 (payé 6 300,00 €, commandé 6 000,00 €), disparu le 20/04/2026 (revenu aux montants du geste précédent)');
  });

  it('R1, suite : le dépassement de 300 € reçoit un « vu » (geste qui retire la marque) ; le premier reste clos, le geste va au nouveau', () => {
    const { eps } = episodes([
      created('2026-03-01', 'A', F0),
      upd('2026-03-03', 'A', SEEN),
      upd('2026-04-10', 'B', { montant_realise: [6500, 5900], [T.gone]: [null, true] }),
      upd('2026-04-15', 'B', { montant_realise: [5900, 6300] }),
      upd('2026-04-16', 'D', { [T.treated]: [500, 300], [T.gone]: [true, null] }),
      upd('2026-04-20', 'B', { montant_realise: [6300, 6500] }),
    ]);
    expect(eps).toHaveLength(2);
    expect(eps[0]).toMatchObject({ endedAt: '2026-04-10T10:00:00.000Z', endReason: 'paid_lowered', present: false, steps: [] });
    expect(eps[0]!.gestures).toHaveLength(1);
    expect(eps[1]).toMatchObject({ present: true, highest: 500, endedAt: null });
    expect(eps[1]!.gestures).toEqual([{ at: '2026-04-16T10:00:00.000Z', by: 'D', kind: 'sum', cause: null, cost: null, treatedFor: 300 }]);
  });
});

describe('4d — gestes : hausse, causes successives, auteur de chaque geste', () => {
  it('hausse dans un même dépassement : « dépassement le plus haut » 800 €, état présent « revenue : traitée pour 500 € », un seul dépassement', () => {
    const { eps, texts } = episodes([created('2026-03-01', 'A', F0), upd('2026-03-03', 'A', SEEN), upd('2026-03-20', 'B', { montant_realise: [6500, 6800] }), upd('2026-03-25', 'B', { montant_realise: [6800, 6700] })]);
    expect(eps).toHaveLength(1);
    expect(eps[0]).toMatchObject({ highest: 800, present: true });
    expect(texts[0]).toContain('présent : de 700,00 € — revenue : traitée pour 500,00 €');
  });

  it('(57) causes successives d’un même dépassement : toutes gardées, dans l’ordre ; (56) chaque geste à l’auteur de SON événement', () => {
    const { eps, texts } = episodes([
      created('2026-03-01', 'A', F0),
      upd('2026-03-03', 'Compte A', { [T.cause]: [null, 'Licences'], [T.cost]: [null, 450], [T.treated]: [null, 500], [T.committed]: [null, 6000] }),
      upd('2026-03-08', 'Compte B', { [T.cause]: ['Licences', 'Serveurs'], [T.cost]: [450, null] }),
      upd('2026-03-09', 'Compte C', { [T.seen]: [null, true] }),
      upd('2026-03-10', 'Compte D', { montant_prevu: [10000, 12000] }),
    ]);
    expect(eps[0]!.gestures).toEqual([
      { at: '2026-03-03T10:00:00.000Z', by: 'Compte A', kind: 'cause', cause: 'Licences', cost: 450, treatedFor: 500 },
      { at: '2026-03-08T10:00:00.000Z', by: 'Compte B', kind: 'cause', cause: 'Serveurs', cost: null, treatedFor: 500 },
      { at: '2026-03-09T10:00:00.000Z', by: 'Compte C', kind: 'seen', cause: 'Serveurs', cost: null, treatedFor: 500 },
    ]);
    expect(texts[0]).toBe(
      'dépassement apparu le 01/03/2026 (payé 6 500,00 €, commandé 6 000,00 €), cause « Licences » (coût 450,00 €) le 03/03/2026 par Compte A, cause « Serveurs » le 08/03/2026 par Compte B, « vu » pour 500,00 € le 09/03/2026 par Compte C, présent : expliqué',
    );
  });

  it('geste retiré (« vu » remis à vide) et coût saisi seul : gardés comme gestes, avec leur auteur', () => {
    const { eps, texts } = episodes([created('2026-03-01', 'A', F0), upd('2026-03-03', 'A', SEEN), upd('2026-03-04', 'B', { [T.seen]: [true, null] }), upd('2026-03-05', 'C', { [T.cost]: [null, 420] })]);
    expect(eps[0]!.gestures.map((g) => [g.kind, g.by, g.cost])).toEqual([['seen', 'A', null], ['removed', 'B', null], ['cost', 'C', 420]]);
    expect(texts[0]).toContain('geste retiré le 04/03/2026 par B, coût saisi 420,00 € le 05/03/2026 par C');
  });

  it('auteur inconnu (événement sans nom) : « par un compte non connu »', () => {
    const c = created('2026-03-01', 'A', F0);
    const e = upd('2026-03-03', 'A', SEEN);
    const { texts } = episodes([c, { ...e, actorName: null }]);
    expect(texts[0]).toContain('« vu » pour 500,00 € le 03/03/2026 par un compte non connu');
  });
});

describe('4d — départ non connu, événements d’une autre ligne, ordre', () => {
  it('ligne sans événement created lisible (copie) : départ « non connu », montants de l’apparition « — »', () => {
    const events = [upd('2026-03-03', 'A', SEEN)];
    const line = summaryOf([item('LB-3', { ...F0, [T.seen]: true, [T.treated]: 500, [T.committed]: 6000 })]).lines[0]!;
    const eps = budgetOverrunEpisodes(def, cfgs, line, events);
    expect(eps).toHaveLength(1);
    expect(eps[0]).toMatchObject({ appearedAt: null, paidAtAppearance: 6500, committedAtAppearance: 6000, present: true });
    expect(eps[0]!.gestures).toHaveLength(1);
    expect(norm(budgetOverrunEpisodeText(eps[0]!, money, paidOverrunLabel(line, money)))).toBe('dépassement présent au début de l’historique lu (date d’apparition non connue ; payé 6 500,00 €, commandé 6 000,00 €), « vu » pour 500,00 € le 03/03/2026 par A, présent : vu');
  });

  it('aucun événement lu pour une ligne en dépassement : l’état présent, départ non connu, aucun geste', () => {
    const line = summaryOf([item('LB-3', { ...F0, [T.cause]: 'Licences', [T.treated]: 500, [T.committed]: 6000 })]).lines[0]!;
    const eps = budgetOverrunEpisodes(def, cfgs, line, []);
    expect(eps).toMatchObject([{ appearedAt: null, present: true, gestures: [], steps: [] }]);
  });

  it('(51) un événement d’une autre ligne, glissé dans la liste, n’est jamais employé', () => {
    const mine = [created('2026-03-01', 'A', F0)];
    const other = [created('2026-03-01', 'Z', F0, 'id-AUTRE'), upd('2026-03-02', 'Z', { [T.cause]: [null, 'Cause-secrete-QZ71'], [T.treated]: [null, 500] }, 'id-AUTRE')];
    const line = lineOf(mine);
    const eps = budgetOverrunEpisodes(def, cfgs, line, [...mine, ...other]);
    expect(JSON.stringify(eps)).not.toContain('QZ71');
    expect(eps).toEqual(budgetOverrunEpisodes(def, cfgs, line, mine));
  });

  it('événements donnés dans le désordre : rejoués par seq', () => {
    const events = example14();
    const line = lineOf(events);
    expect(budgetOverrunEpisodes(def, cfgs, line, [...events].reverse())).toEqual(budgetOverrunEpisodes(def, cfgs, line, events));
  });

  it('type qui ne suit pas le commandé et le payé, ou type non budgétaire : aucun dépassement, jamais d’erreur', () => {
    const line = lineOf([created('2026-03-01', 'A', F0)]);
    expect(budgetOverrunEpisodes(def, [], line, [created('2026-03-01', 'A', F0)])).toEqual([]);
    expect(budgetOverrunEpisodes(def, [{ typeKey: 'ligne_budgetaire', plannedField: 'montant_prevu' }], { ...line, paidOverrun: null }, [])).toEqual([]);
  });
});

describe('4d — données de la section (budgetOverrunSection)', () => {
  const A = () => example14();
  const fieldsA = () => today(A()).fields;
  const twoLines = () => summaryOf([item('LB-3', fieldsA()), item('LB-10', F0, 'demande', 'Serveurs'), item('LB-2', { montant_prevu: 100, montant_engage: 100, montant_realise: 50 }, 'demande', 'Sans dépassement')]);
  const historyOf = () =>
    new Map<string, HistoryEvent[]>([
      ['id-LB-3', A()],
      ['id-LB-10', [created('2026-02-01', 'A', F0, 'id-LB-10')]],
      ['id-LB-2', []],
    ]);

  it('historique lu : les dépassements de chaque ligne du budget, par référence puis par date ; aucune phrase', () => {
    const s = budgetOverrunSection(def, twoLines(), historyOf());
    expect(s.history).toBe(true);
    expect(s.notice).toBeNull();
    expect(s.episodes.map((e) => [e.ref, e.appearedAt?.slice(0, 10), e.present])).toEqual([
      ['LB-3', '2026-03-01', false],
      ['LB-3', '2026-05-02', true],
      ['LB-10', '2026-02-01', true],
    ]);
  });

  it('(51, 60) seules les lignes du budget reçu : l’historique d’une ligne absente du budget n’entre ni dans la liste ni dans un nombre', () => {
    const only = summaryOf([item('LB-10', F0, 'demande', 'Serveurs')]);
    const s = budgetOverrunSection(def, only, historyOf());
    expect(s.episodes.map((e) => e.ref)).toEqual(['LB-10']);
    expect(JSON.stringify(s)).not.toContain('LB-3');
    expect(JSON.stringify(s)).not.toContain('Frais de port');
    const alone = budgetOverrunSection(def, only, new Map([['id-LB-10', historyOf().get('id-LB-10')!]]));
    expect(s).toEqual(alone);
  });

  it('(54) sans historique : l’état présent seulement (dépassements d’aujourd’hui), la phrase, aucun geste, aucune date', () => {
    const s = budgetOverrunSection(def, twoLines(), null);
    expect(s.history).toBe(false);
    expect(s.notice).toBe(BUDGET_OVERRUN_NO_HISTORY);
    expect(BUDGET_OVERRUN_NO_HISTORY).toBe('L’historique des dépassements n’est pas montré : votre compte ne lit pas l’historique de ce projet.');
    expect(s.episodes.map((e) => [e.ref, e.present, e.historyRead, e.appearedAt, e.gestures.length, e.steps.length, e.endedAt])).toEqual([
      ['LB-3', true, false, null, 0, 0, null],
      ['LB-10', true, false, null, 0, 0, null],
    ]);
    const line = twoLines().lines.find((l) => l.ref === 'LB-3')!;
    expect(budgetOverrunEpisodeText(s.episodes[0]!, money, paidOverrunLabel(line, money))).toBe('dépassement présent : expliqué');
    expect(JSON.stringify(s)).not.toContain('Compte A');
    expect(JSON.stringify(s)).not.toContain('2026-0');
  });

  it('ligne annulée aujourd’hui : rien dans l’état présent ; budget non configuré : section vide', () => {
    const s = budgetOverrunSection(def, summaryOf([item('LB-3', F0, 'annulee')]), null);
    expect(s.episodes).toEqual([]);
    const off = { ...simpleMethod, key: 'test.sans', version: '1.0.0', modules: {} } as MethodDefinition;
    expect(budgetOverrunSection(off, computeBudget(off, resolveFinanceConfig(off), [], {}), new Map()).episodes).toEqual([]);
  });
});

describe('4d, relance 1 — lecture ligne par ligne, sans projectId (readOverrunHistory ; réponse 20)', () => {
  type Q = { entityId: string; kinds: ['item']; limit: number; beforeSeq?: number };
  const page = (n: number, from: number, id: string) => Array.from({ length: n }, (_, k) => ({ ...upd('2026-03-03', 'A', {}, id), seq: from - k }));
  const refusal = (code: string) => Object.assign(new Error('refus'), { code });

  it('(76, 82b) un appel par ligne du budget, sans projectId, kinds item, limite 1 000, page suivante par beforeSeq tant qu’une page est pleine', async () => {
    const calls: Record<string, unknown>[] = [];
    const list = async (p: Q) => {
      calls.push(p);
      if (p.entityId === 'id-LB-3') return p.beforeSeq === undefined ? page(1000, 5000, p.entityId) : page(3, p.beforeSeq - 1, p.entityId);
      return page(2, 10, p.entityId);
    };
    const out = await readOverrunHistory(list, [{ id: 'id-LB-3' }, { id: 'id-LB-10' }]);
    expect(calls).toEqual([
      { entityId: 'id-LB-3', kinds: ['item'], limit: 1000 },
      { entityId: 'id-LB-3', kinds: ['item'], limit: 1000, beforeSeq: 4001 },
      { entityId: 'id-LB-10', kinds: ['item'], limit: 1000 },
    ]);
    expect(calls.every((c) => !('projectId' in c))).toBe(true);
    expect([out.get('id-LB-3')!.length, out.get('id-LB-10')!.length]).toEqual([1003, 2]);
  });

  it('aucune ligne : aucun appel', async () => {
    let n = 0;
    const out = await readOverrunHistory(async () => (n++, []), []);
    expect([n, out.size]).toEqual([0, 0]);
  });

  it('(82) refus FORBIDDEN d’une ligne : attrapé pour cette ligne seule (entrée `null`), les autres lignes sont lues, un seul appel pour la ligne refusée', async () => {
    const calls: string[] = [];
    const out = await readOverrunHistory(
      async (p: Q) => {
        calls.push(p.entityId);
        if (p.entityId === 'id-LB-3') throw refusal('FORBIDDEN');
        return page(2, 10, p.entityId);
      },
      [{ id: 'id-LB-3' }, { id: 'id-LB-10' }, { id: 'id-LB-11' }],
    );
    expect(calls).toEqual(['id-LB-3', 'id-LB-10', 'id-LB-11']);
    expect(out.get('id-LB-3')).toBeNull();
    expect([out.get('id-LB-10')!.length, out.get('id-LB-11')!.length]).toEqual([2, 2]);
  });

  it('(86) toute autre erreur remonte (jamais cachée en « ligne non lue »)', async () => {
    for (const code of ['VALIDATION', 'INTERNAL', 'CONFLICT', undefined]) {
      const failing = readOverrunHistory(
        async () => {
          throw code === undefined ? new Error('panne') : refusal(code);
        },
        [{ id: 'id-LB-3' }],
      );
      await expect(failing, String(code)).rejects.toThrow();
    }
  });

  it('(81) garde de l’écran : aperçu « yes » ou « partial » → lecture ligne par ligne ; « no » ou section fermée → aucun appel', async () => {
    for (const [open, permission, expected] of [[true, 'yes', 2], [true, 'partial', 2], [true, 'no', 0], [false, 'yes', 0], [false, 'partial', 0]] as const) {
      const calls: unknown[] = [];
      const out = await gatedOverrunHistory(
        open,
        async () => ({ permission, account: 'c1' }),
        async (account, q) => {
          calls.push([account, q]);
          return [];
        },
        [{ id: 'id-LB-3' }, { id: 'id-LB-10' }],
      );
      expect(calls.length, `${open} ${permission}`).toBe(expected);
      expect(out === null, `${open} ${permission}`).toBe(expected === 0);
      if (expected) expect(calls[0]).toEqual(['c1', { entityId: 'id-LB-3', kinds: ['item'], limit: 1000 }]);
    }
  });
});

describe('4d, relance 1 — marque retirée à la main (m2, D25 a), geste hors dépassement (m3), ligne à historique non lu (réponse 20)', () => {
  it('(78) marque retirée sans geste ni changement de montant : le dépassement d’avant reprend ; le retrait est un geste, avec sa date et son auteur ; l’étape garde « disparu du … au … »', () => {
    const { eps, texts } = episodes([
      created('2026-03-01', 'Compte A', F0),
      upd('2026-03-03', 'Compte A', SEEN),
      upd('2026-04-10', 'Compte C', { montant_engage: [6000, 7000], [T.gone]: [null, true] }),
      upd('2026-04-12', 'Zoé', { [T.gone]: [true, null] }),
    ]);
    expect(eps).toHaveLength(1);
    expect(eps[0]).toMatchObject({ endedAt: null, endReason: null });
    expect(eps[0]!.gestures).toEqual([
      { at: '2026-03-03T10:00:00.000Z', by: 'Compte A', kind: 'seen', cause: null, cost: null, treatedFor: 500 },
      { at: '2026-04-12T10:00:00.000Z', by: 'Zoé', kind: 'mark_removed', cause: null, cost: null, treatedFor: null },
    ]);
    expect(eps[0]!.steps[0]).toEqual({ kind: 'mark_removed', from: '2026-04-10T10:00:00.000Z', to: '2026-04-12T10:00:00.000Z' });
    expect(texts[0]).toContain('disparu du 10/04/2026 au 12/04/2026, marque « dépassement disparu » retirée le 12/04/2026 par Zoé');
  });

  it('(78) export : une ligne de geste « Marque retirée », avec son auteur et sa date', () => {
    const events = [created('2026-03-01', 'Compte A', F0), upd('2026-04-10', 'Compte C', { montant_realise: [6500, 6000], [T.gone]: [null, true] }), upd('2026-04-12', 'Zoé', { [T.gone]: [true, null] })];
    const summary = summaryOf([item('LB-3', today(events).fields)]);
    const overruns = budgetOverrunSection(def, summary, new Map([['id-LB-3', events]]));
    const { doc: d } = budgetExportDocument({ summary, projectName: 'P', projectCode: null, today: '2026-11-25', footer: 'f', overruns });
    const rows = d.tables.find((t) => (t.heading ?? '').startsWith('Dépassements ('))!.rows.map((r) => r.map(norm));
    expect(rows.map((r) => [r[0], r[6], r[10], r[11]])).toEqual([['LB-3', 'Marque retirée', 'Zoé', '12/04/2026']]);
  });

  it('(79) geste écrit hors dépassement, puis dépassement : rattaché au dépassement qui suit, « écrit le … avant le dépassement » ; la ligne dit « revenue : traitée pour 10 € »', () => {
    const { line, eps, texts } = episodes([
      created('2026-03-01', 'A', { montant_prevu: 10000, montant_engage: 6000, montant_realise: 5000 }),
      upd('2026-03-02', 'B', { [T.cause]: [null, 'Port'], [T.treated]: [null, 10], [T.committed]: [null, 6000] }),
      upd('2026-03-05', 'C', { montant_realise: [5000, 6400] }),
    ]);
    expect(norm(paidOverrunLabel(line, money) ?? '')).toMatch(/revenue.*traitée pour 10,00 €/);
    expect(eps).toHaveLength(1);
    expect(eps[0]).toMatchObject({ appearedAt: '2026-03-05T10:00:00.000Z', paidAtAppearance: 6400, committedAtAppearance: 6000, highest: 400, present: true });
    expect(eps[0]!.gestures).toEqual([{ at: '2026-03-02T10:00:00.000Z', by: 'B', kind: 'cause', cause: 'Port', cost: null, treatedFor: 10, beforeOverrun: true }]);
    expect(texts[0]).toContain('dépassement apparu le 05/03/2026 (payé 6 400,00 €, commandé 6 000,00 €), cause « Port » écrite le 02/03/2026 avant le dépassement, par B, présent : ');
  });

  it('(79) geste écrit à la création, sans dépassement, puis dépassement : rattaché de même', () => {
    const { eps } = episodes([created('2026-03-01', 'A', { montant_prevu: 10000, montant_engage: 6000, montant_realise: 5000, [T.cause]: 'Port', [T.treated]: 10, [T.committed]: 6000 }), upd('2026-03-05', 'C', { montant_realise: [5000, 6400] })]);
    expect(eps[0]!.gestures.map((g) => [g.kind, g.by, g.at.slice(0, 10), g.beforeOverrun])).toEqual([['cause', 'A', '2026-03-01', true]]);
  });

  it('(79) geste hors dépassement qu’aucun dépassement ne suit : listé à part sous la ligne, « geste sans dépassement » ; rien n’est perdu', () => {
    const events = [created('2026-03-01', 'A', { montant_prevu: 10000, montant_engage: 6000, montant_realise: 5000 }), upd('2026-03-02', 'B', { [T.cause]: [null, 'Port'], [T.treated]: [null, 10], [T.committed]: [null, 6000] })];
    const line = lineOf(events);
    const replay = budgetOverrunReplay(def, cfgs, line, events);
    expect(replay.episodes).toEqual([]);
    expect(replay.loose).toEqual([{ at: '2026-03-02T10:00:00.000Z', by: 'B', kind: 'cause', cause: 'Port', cost: null, treatedFor: 10 }]);
    const summary = summaryOf([item('LB-3', today(events).fields)]);
    const section = budgetOverrunSection(def, summary, new Map([['id-LB-3', events]]));
    expect(section.episodes).toEqual([]);
    expect(section.loose).toEqual([{ lineId: 'id-LB-3', ref: 'LB-3', title: 'Licences', gestures: replay.loose }]);
    const { doc: d } = budgetExportDocument({ summary, projectName: 'P', projectCode: null, today: '2026-11-25', footer: 'f', overruns: section });
    const t = d.tables.find((x) => (x.heading ?? '').startsWith('Dépassements ('))!;
    expect(t.heading).toBe('Dépassements (0)');
    expect(t.rows.map((r) => r.map(norm))).toEqual([['LB-3', 'Licences', '—', '—', '—', '—', 'Cause écrite', 'Port', '—', '10,00 €', 'B', '02/03/2026', '—', 'geste sans dépassement']]);
  });

  it('un geste sous la marque, sans dépassement nouveau, puis dépassement nouveau : rattaché au nouveau, jamais perdu', () => {
    const { eps } = episodes([
      created('2026-03-01', 'A', F0),
      upd('2026-04-10', 'C', { montant_engage: [6000, 7000], [T.gone]: [null, true] }),
      upd('2026-04-11', 'B', { [T.cost]: [null, 42] }),
      upd('2026-05-02', 'C', { montant_realise: [6500, 7300] }),
    ]);
    expect(eps).toHaveLength(2);
    expect(eps.flatMap((e) => e.gestures).map((g) => [g.kind, g.by, g.cost])).toEqual([['cost', 'B', 42]]);
    expect(eps[1]!.gestures[0]).toMatchObject({ beforeOverrun: true });
  });

  const A = () => example14();
  const two = () => summaryOf([item('LB-3', today(A()).fields), item('LB-10', F0, 'demande', 'Serveurs'), item('LB-2', { montant_prevu: 100, montant_engage: 100, montant_realise: 50 }, 'demande', 'Sans dépassement')]);

  it('(83, 84) ligne lue dont l’historique est refusé (`null`) : état présent seulement, la phrase de CETTE ligne ; les autres lignes sont lues normalement ; aucune phrase générale', () => {
    const section = budgetOverrunSection(def, two(), new Map<string, HistoryEvent[] | null>([['id-LB-3', null], ['id-LB-10', [created('2026-02-01', 'A', F0, 'id-LB-10')]], ['id-LB-2', null]]));
    expect([section.history, section.notice]).toEqual([true, null]);
    expect(section.refused).toEqual([{ lineId: 'id-LB-2', ref: 'LB-2', title: 'Sans dépassement' }, { lineId: 'id-LB-3', ref: 'LB-3', title: 'Licences' }]);
    expect(section.episodes.map((e) => [e.ref, e.historyRead, e.present, e.appearedAt, e.gestures.length])).toEqual([['LB-3', false, true, null, 0], ['LB-10', true, true, '2026-02-01T10:00:00.000Z', 0]]);
    expect(BUDGET_OVERRUN_LINE_NO_HISTORY).toBe('Historique de cette ligne non lu par votre compte.');
    expect(BUDGET_OVERRUN_LINE_NO_HISTORY).not.toMatch(/LB-|Licences|Serveurs/);
  });

  it('(83) des événements glissés pour une ligne refusée ne peuvent pas exister : l’entrée est `null`, rien de passé n’en sort à l’export ; la phrase est sur la seule ligne refusée', () => {
    const summary = two();
    const overruns = budgetOverrunSection(def, summary, new Map<string, HistoryEvent[] | null>([['id-LB-3', null], ['id-LB-10', [created('2026-02-01', 'A', F0, 'id-LB-10')]], ['id-LB-2', []]]));
    const { doc: d } = budgetExportDocument({ summary, projectName: 'P', projectCode: null, today: '2026-11-25', footer: 'f', overruns });
    const rows = d.tables.find((t) => (t.heading ?? '').startsWith('Dépassements ('))!.rows.map((r) => r.map(norm));
    expect(rows).toEqual([
      ['LB-3', 'Licences', '—', '—', '—', '—', 'Cause écrite', 'Frais de port', '—', '300,00 €', '—', '—', '—', `présent : expliqué ; ${BUDGET_OVERRUN_LINE_NO_HISTORY}`],
      ['LB-10', 'Serveurs', '01/02/2026', '6 500,00 €', '6 000,00 €', '500,00 €', '—', '—', '—', '—', '—', '—', '—', 'présent : de 500,00 €'],
    ]);
    expect(JSON.stringify(d)).not.toContain('Compte A');
    expect(d.tables.some((t) => (t.heading ?? '').startsWith('Dépassements — historique'))).toBe(false);
  });

  it('ligne refusée sans dépassement présent : une ligne du tableau avec la seule phrase (le passé n’est pas dit absent)', () => {
    const summary = two();
    const overruns = budgetOverrunSection(def, summary, new Map<string, HistoryEvent[] | null>([['id-LB-3', A()], ['id-LB-10', []], ['id-LB-2', null]]));
    const { doc: d } = budgetExportDocument({ summary, projectName: 'P', projectCode: null, today: '2026-11-25', footer: 'f', overruns });
    const rows = d.tables.find((t) => (t.heading ?? '').startsWith('Dépassements ('))!.rows.map((r) => r.map(norm));
    expect(rows.find((r) => r[0] === 'LB-2')).toEqual(['LB-2', 'Sans dépassement', '—', '—', '—', '—', '—', '—', '—', '—', '—', '—', '—', BUDGET_OVERRUN_LINE_NO_HISTORY]);
  });

  it('(85) phrase du fichier sans historique : celle du compte qui ne le lit pas par défaut ; « n’est pas dans ce fichier » si le compte le lit et ne l’a pas demandé', () => {
    expect(budgetOverrunSection(def, two(), null).notice).toBe(BUDGET_OVERRUN_NO_HISTORY);
    expect(budgetOverrunSection(def, two(), null, { notice: BUDGET_OVERRUN_NOT_IN_FILE }).notice).toBe('L’historique des dépassements n’est pas dans ce fichier.');
    expect(budgetOverrunSection(def, two(), new Map(), { notice: BUDGET_OVERRUN_NOT_IN_FILE }).notice).toBeNull();
  });

  it('ligne du budget absente de l’historique reçu (pas encore lue) : état présent seulement, sans phrase', () => {
    const section = budgetOverrunSection(def, two(), new Map<string, HistoryEvent[] | null>([['id-LB-10', [created('2026-02-01', 'A', F0, 'id-LB-10')]]]));
    expect(section.refused).toEqual([]);
    expect(section.episodes.map((e) => [e.ref, e.historyRead])).toEqual([['LB-3', false], ['LB-10', true]]);
  });
});

describe('4d — export : tableau « Dépassements »', () => {
  const doc = (history: Map<string, HistoryEvent[]> | null | undefined, items = [item('LB-3', today(example14()).fields), item('LB-10', F0, 'demande', 'Serveurs')]) => {
    const summary = summaryOf(items);
    const overruns = history === undefined ? undefined : budgetOverrunSection(def, summary, history);
    return budgetExportDocument({ summary, projectName: 'P', projectCode: null, today: '2026-11-25', footer: 'f', ...(overruns ? { overruns } : {}) });
  };
  const hist = () => new Map<string, HistoryEvent[]>([['id-LB-3', example14()], ['id-LB-10', [created('2026-02-01', 'A', F0, 'id-LB-10')]]]);
  const COLUMNS = ['Réf.', 'Objet', 'Apparu le', 'Payé à l’apparition', 'Commandé à l’apparition', 'Dépassement le plus haut', 'Geste', 'Cause', 'Coût du dépassement', 'Somme gardée', 'Geste par', 'Geste le', 'Disparu le', 'Raison'];

  it('après les lignes : une ligne par geste, une ligne pour un dépassement sans geste ; colonnes de la fiche', () => {
    const { doc: d } = doc(hist());
    const headings = d.tables.map((t) => t.heading ?? '');
    const at = headings.findIndex((h) => h.startsWith('Dépassements'));
    expect(headings[at - 1]).toMatch(/^Lignes \(/);
    const t = d.tables[at]!;
    expect(t.heading).toBe('Dépassements (3)');
    expect(t.columns).toEqual(COLUMNS);
    expect(t.rows.map((r) => r.map(norm))).toEqual([
      ['LB-3', 'Licences', '01/03/2026', '6 500,00 €', '6 000,00 €', '500,00 €', 'Vu', '—', '—', '500,00 €', 'Compte A', '03/03/2026', '10/04/2026', 'commande relevée'],
      ['LB-3', 'Licences', '02/05/2026', '7 300,00 €', '7 000,00 €', '300,00 €', 'Cause écrite', 'Frais de port', '—', '300,00 €', 'Compte B', '05/05/2026', '—', 'présent : expliqué'],
      ['LB-10', 'Serveurs', '01/02/2026', '6 500,00 €', '6 000,00 €', '500,00 €', '—', '—', '—', '—', '—', '—', '—', 'présent : de 500,00 €'],
    ]);
    expect(headings.some((h) => h.startsWith('Dépassements — historique'))).toBe(false);
  });

  it('(58) montants en cellules nombre au format de la devise, dates en dates, « — » jamais typé', () => {
    const { doc: d, typed } = doc(hist());
    const at = d.tables.findIndex((t) => t.heading?.startsWith('Dépassements'));
    const row = typed.tables[at]![0]!;
    expect(row[2]).toEqual({ kind: 'date', value: '2026-03-01' });
    expect([row[3], row[4], row[5], row[9]]).toEqual([{ kind: 'amount', value: 6500 }, { kind: 'amount', value: 6000 }, { kind: 'amount', value: 500 }, { kind: 'amount', value: 500 }]);
    expect([row[11], row[12]]).toEqual([{ kind: 'date', value: '2026-03-03' }, { kind: 'date', value: '2026-04-10' }]);
    expect([row[0], row[6], row[7], row[8], row[10], row[13]]).toEqual([null, null, null, null, null, null]);
    expect(typed.tables[at]![2]!.slice(6, 13)).toEqual([null, null, null, null, null, null, null]);
  });

  it('retour exact : « Disparu le » = pose de la marque, « Raison » = « revenu aux montants du geste le … » ; dépassement nouveau clos par ce retour : « revenu aux montants du geste précédent »', () => {
    const events = [
      created('2026-03-01', 'A', F0),
      upd('2026-03-03', 'A', SEEN),
      upd('2026-04-10', 'B', { montant_realise: [6500, 5900], [T.gone]: [null, true] }),
      upd('2026-04-15', 'B', { montant_realise: [5900, 6300] }),
      upd('2026-04-20', 'B', { montant_realise: [6300, 6500], [T.gone]: [true, null] }),
    ];
    const { doc: d } = doc(new Map([['id-LB-3', events]]), [item('LB-3', today(events).fields)]);
    const t = d.tables.find((x) => x.heading?.startsWith('Dépassements'))!;
    const col = (n: string) => t.columns.indexOf(n);
    expect(t.rows.map((r) => [r[col('Apparu le')], r[col('Disparu le')], r[col('Raison')]])).toEqual([
      ['01/03/2026', '10/04/2026', 'revenu aux montants du geste le 20/04/2026 ; présent : vu'],
      ['15/04/2026', '20/04/2026', 'revenu aux montants du geste précédent'],
    ]);
  });

  it('(54, 59) sans historique : état présent seulement (cause, coût, « vu » de la ligne), la phrase dans un bloc à part, aucun geste passé', () => {
    const { doc: d, typed } = doc(null);
    const at = d.tables.findIndex((t) => t.heading?.startsWith('Dépassements ('));
    const t = d.tables[at]!;
    expect(t.heading).toBe('Dépassements (2)');
    expect(t.columns).toEqual(COLUMNS);
    expect(t.rows.map((r) => r.map(norm))).toEqual([
      ['LB-3', 'Licences', '—', '—', '—', '—', 'Cause écrite', 'Frais de port', '—', '300,00 €', '—', '—', '—', 'présent : expliqué'],
      ['LB-10', 'Serveurs', '—', '—', '—', '—', '—', '—', '—', '—', '—', '—', '—', 'présent : de 500,00 €'],
    ]);
    expect(typed.tables[at]![0]![9]).toEqual({ kind: 'amount', value: 300 });
    const notice = d.tables[at + 1]!;
    expect([notice.heading, notice.columns, notice.rows]).toEqual(['Dépassements — historique', ['Message'], [[BUDGET_OVERRUN_NO_HISTORY]]]);
    const all = JSON.stringify(d);
    expect(all).not.toContain('Compte A');
    expect(all).not.toContain('03/03/2026');
    expect(all).not.toContain('commande relevée');
  });

  it('section non fournie (appel d’avant l’étape 4d) : le document est celui d’avant, sans tableau « Dépassements »', () => {
    const { doc: d } = doc(undefined);
    expect(d.tables.some((t) => t.heading?.startsWith('Dépassements'))).toBe(false);
  });

  it('aucun dépassement : tableau vide « Dépassements (0) », sans ligne', () => {
    const items = [item('LB-2', { montant_prevu: 100, montant_engage: 100, montant_realise: 50 })];
    const { doc: d } = doc(new Map(), items);
    const t = d.tables.find((x) => x.heading?.startsWith('Dépassements'))!;
    expect([t.heading, t.rows]).toEqual(['Dépassements (0)', []]);
  });
});
