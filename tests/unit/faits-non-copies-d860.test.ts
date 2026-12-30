/**
 * D-860 — une copie ne reprend pas ce qui est arrivé : accords, paiements, étapes faites, remises. Lu de la méthode, jamais d'une liste de clés.
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { asNew, happenedFields, happenedTypes, withoutHappened } from '../../src/core/domain/happened-fields';
import { copyableTypes, planProjectCopy, type SourceItem } from '../../src/core/domain/project-copy';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { planTransfer } from '../../src/core/transfer/project-transfer';

const ready = (key: string): MethodDefinition => METHOD_LIBRARY.map((e) => e.definition as MethodDefinition).filter((d) => d.key === key).at(-1)!;
const rollout = ready('pret.deploiement');
const event = ready('pret.evenement');
const facts = (def: MethodDefinition, type: string) => [...happenedFields(def, type)].sort();

let seq = 0;
const item = (typeKey: string, fields: FieldValues): SourceItem => ({ id: `i${(seq += 1)}`, typeKey, title: `Élément ${seq}`, fields, phase: null, ref: `R-${seq}`, deletedAt: null, rank: `00${seq}V` });
const copy = (def: MethodDefinition, items: SourceItem[], over: Partial<Parameters<typeof planProjectCopy>[0]> = {}) => {
  const r = planProjectCopy({
    description: '', projectFields: [], projectValues: {}, types: def.objectTypes, phases: [], items, archivedItemIds: new Set(), labels: [], assignments: [], listsOf: new Map(), links: [],
    typeKeys: def.objectTypes.map((t) => t.key).filter((k) => !def.objectTypes.find((t) => t.key === k)!.traits.includes('meeting')), dates: { mode: 'keep' }, factsOf: (k) => happenedFields(def, k), factTypes: happenedTypes(def), ...over,
  });
  if (!r.ok) throw new Error(r.message);
  return r.plan;
};

describe('ce qui est arrivé, lu de la méthode', () => {
  it('commande et facture : accord, bon à payer, date écrite par le passage, paiement', () => {
    expect(facts(rollout, 'commande')).toEqual(['accord_le', 'accord_par', 'date_piece']);
    expect(facts(rollout, 'facture')).toEqual(['bon_a_payer_le', 'bon_a_payer_par', 'date_paiement', 'date_piece', 'numero_facture', 'penalites', 'retenue_liberee_le']);
  });
  it('site déployé : les étapes faites et la raison d’un blocage, jamais la date prévue ni l’étape sans objet', () => {
    const site = rollout.modules!.rollout as { grids: { typeKey: string; skippedField: string; steps: { plannedField: string; doneField: string }[] }[] };
    const grid = site.grids[0]!;
    const set = happenedFields(rollout, grid.typeKey);
    for (const s of grid.steps) expect([set.has(s.doneField), set.has(s.plannedField)]).toEqual([true, false]);
    expect(set.has(grid.skippedField)).toBe(false);
  });
  it('argent reçu et livraisons', () => {
    expect(facts(event, 'somme_a_recevoir')).toEqual(['deja_recu', 'demandee_le', 'justificatif_remis', 'numero', 'recue_le']);
    expect([...happenedTypes(event)]).toEqual(['reception', 'ligne_reception']);
    expect(copyableTypes(event.objectTypes, happenedTypes(event)).map((t) => t.key)).not.toContain('reception');
  });
  it('le responsable, le début et l’échéance écrits par un passage organisent le travail : ils restent', () => {
    const def = structuredClone(rollout);
    const flow = def.workflows.find((w) => w.key === def.objectTypes.find((t) => t.key === 'action')!.workflow)!;
    const action = def.objectTypes.find((t) => t.key === 'action')!;
    flow.transitions = [{ from: '*', to: flow.states[1]!.key, set: [{ field: action.roles!.assignee!, to: 'me' }, { field: action.roles!.due!, to: 'today' }] }];
    expect(facts(def, 'action')).toEqual([]);
  });
});

describe('copie', () => {
  const order = item('commande', { montant: 1200, accord_par: 'Alex Petit', accord_le: '2026-10-02', date_piece: '2026-10-03' });
  it('un projet copié repart sans accord, et le bilan le compte', () => {
    const plan = copy(rollout, [order, item('reception', { recue_le: '2026-10-09' })]);
    expect(plan.items.map((i) => [i.typeKey, i.fields])).toEqual([['commande', { montant: 1200 }]]);
    expect(plan.skipped).toMatchObject({ factsCleared: 3, factsKept: 0, notChosen: 1 });
  });
  it('sans les informations de la méthode, rien n’est retiré', () => {
    expect(copy(rollout, [order], { factsOf: undefined, factTypes: undefined }).items[0]!.fields).toHaveProperty('accord_par', 'Alex Petit');
  });
  it('une information obligatoire dès le départ est gardée, et comptée', () => {
    const type = structuredClone(rollout.objectTypes.find((t) => t.key === 'commande')!);
    type.fields.find((f) => f.key === 'accord_par')!.required = true;
    expect(withoutHappened(order, type.fields, happenedFields(rollout, 'commande'), null)).toEqual({ fields: { montant: 1200, accord_par: 'Alex Petit' }, cleared: 2, kept: 1 });
  });
  it('un élément copié dans son projet aussi ; l’original ne change pas', () => {
    expect(asNew(rollout, order).fields).toEqual({ montant: 1200 });
    expect(order.fields).toHaveProperty('accord_le');
    const task = item('action', { responsable: 'Alex Petit' });
    expect(asNew(rollout, task)).toBe(task);
  });
  it('vers un autre projet : une copie repart de zéro, un déplacement garde l’accord', () => {
    const run = (mode: 'copy' | 'move') => {
      const r = planTransfer({ canPilot: true,
        mode, from: rollout, to: rollout, itemIds: [order.id], types: { commande: 'commande' }, done: new Set(), states: new Map([[order.id, null]]),
        source: { description: '', projectFields: [], projectValues: {}, types: rollout.objectTypes, phases: [], items: [order], archivedItemIds: new Set(), labels: [], assignments: [], listsOf: new Map(), links: [], factsOf: (k) => happenedFields(rollout, k), factTypes: happenedTypes(rollout) },
      });
      if (!r.ok) throw new Error(r.message);
      return r.transfer.plan.items[0]!.fields;
    };
    expect(run('copy')).toEqual({ montant: 1200 });
    expect(run('move')).toEqual(order.fields);
  });
});
