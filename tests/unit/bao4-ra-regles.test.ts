/**
 * BAO-4 relance D-264, étape R-a (UC-18) — règles de calcul répondues par le propriétaire (D-264, questions 8, 11, 12 ; D-265, question 14) :
 *   - tâche annulée : son prévu est **retiré** du total du prévu (charge totale), ses heures faites **restent** dans le réalisé ;
 *   - tâche terminée : comptée dans la charge totale et la charge réalisée, pas dans la charge restante ; dans l'onglet « Charge »
 *     (`computeWorkload`), une tâche terminée ne compte **jamais**, la case `includeDone` de la méthode n'y a plus d'effet ;
 *   - le reste à faire est réparti **à partir d'aujourd'hui inclus** ; il n'est « non planifié » que si la fin est **avant** aujourd'hui.
 * Nombres écrits en dur ; semaines du lundi 5 et du lundi 12 octobre 2026 (jours de travail par défaut : lundi à vendredi).
 * Mutations visées : départ au lendemain, terminé compté au restant du tableau, terminé compté par la case `includeDone`, annulé compté
 * au prévu.
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { findWorkflow } from '../../src/core/domain/method-model';
import { computeWorkload, resolveFinanceConfig, withRecommendedFinance, workloadDateKeys, workloadLateRemainingText } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import type { PeopleDirectory } from '../../src/core/people';
import { summarize, type TimeEntry } from '../../src/core/timesheets';

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.bao4.ra', version: '1.0.0' });
const state = resolveFinanceConfig(def);
const workload = state.config!.workload!;
const withDone = { ...state, config: { ...state.config!, workload: { ...workload, includeDone: true } } };
const stateOf = (category: string) => findWorkflow(def, 'action')!.states.find((s) => s.category === category)!.key;
let seq = 0;
function action(fields: FieldValues, over: Partial<Item> = {}): Item {
  seq++;
  return { id: `ra-${seq}`, projectId: 'p', typeKey: 'action', ref: `A-${seq}`, title: `Élément ${seq}`, state: 'a_faire', fields, provenance: { kind: 'manual' }, rev: 1, createdAt: '2026-01-01T00:00:00Z', createdBy: 't', updatedAt: '2026-01-01T00:00:00Z', updatedBy: 't', deletedAt: null, ...over } as unknown as Item;
}
const people: PeopleDirectory = { people: [{ id: 'm', name: 'Marie Durand', aliases: [] }] };
const time = (itemId: string, quantity: number, over: Partial<TimeEntry> = {}): TimeEntry => ({ itemId, personId: 'm', day: '2026-10-05', quantity, unit: 'j', ...over });
const cellsOf = (w: ReturnType<typeof computeWorkload>, name: string | null) => Object.fromEntries((w.resources.find((r) => r.resource === name)?.cells ?? []).map((c) => [c.period, c.load]));
const W1 = '2026-10-05';
const W2 = '2026-10-12';

describe('R-a — tableau « prévu, réalisé, reste à faire » : annulé et terminé', () => {
  it('annulé après 3 h sur 10 h prévues : sa ligne garde son prévu, le total du prévu le retire, le réalisé garde les 3 h, ni reste ni écart', () => {
    const open = action({ charge: 5 });
    const cancelled = action({ charge: 10 }, { state: stateOf('cancelled') });
    const core = summarize(def, workload, [open, cancelled], [time(open.id, 2), time(cancelled.id, 3)], []);
    const row = core.rows.find((r) => r.itemId === cancelled.id)!;
    expect(row).toMatchObject({ status: 'cancelled', planned: 10, plannedCounted: false, actual: 3, remaining: null, variance: null });
    expect(core.rows.find((r) => r.itemId === open.id)).toMatchObject({ planned: 5, plannedCounted: true });
    // Total du prévu : 5 (et non 15) ; total réalisé : 2 + 3 = 5 ; reste : 3 ; écart : celui de l'élément ouvert seul (2 + 3 − 5 = 0).
    expect(core.totals).toEqual({ planned: 5, actual: 5, remaining: 3, variance: 0 });
  });

  it('terminé : son prévu compte au total (charge totale), ses temps au réalisé (charge réalisée), son reste est nul (charge restante)', () => {
    const done = action({ charge: 8 }, { state: stateOf('done') });
    const core = summarize(def, workload, [done], [time(done.id, 6)], []);
    expect(core.rows[0]).toMatchObject({ status: 'done', planned: 8, plannedCounted: true, actual: 6, remaining: 0, remainingSource: 'done' });
    expect(core.totals).toMatchObject({ planned: 8, actual: 6, remaining: 0 });
  });

  it('sans prévu : `plannedCounted` faux (rien à compter)', () => {
    const none = action({});
    expect(summarize(def, workload, [none], [time(none.id, 1)], []).rows[0]).toMatchObject({ planned: null, plannedCounted: false });
  });
});

describe('R-a — onglet « Charge » : un élément terminé ne compte jamais (D-265, question 14)', () => {
  it('méthode qui coche « compter les terminés » : aucune charge pour l’élément terminé, avec ou sans le paramètre `remaining`', () => {
    const done = action({ responsable: 'Marie Durand', charge: 8, echeance: '2026-10-09' }, { state: stateOf('done') });
    const open = action({ responsable: 'Marie Durand', charge: 2, echeance: '2026-10-09' });
    for (const remaining of [undefined, { asOf: '2026-10-06', byItem: new Map([[done.id, 8]]) }]) {
      const w = computeWorkload(def, withDone, [done, open], {}, undefined, people, null, remaining);
      expect(w.resources.map((r) => [r.resource, r.total])).toEqual([['Marie Durand', 2]]);
      expect(w.resources[0]!.cells.flatMap((c) => c.contributions.map((x) => x.itemId))).toEqual([open.id]);
    }
  });

  it('une seule phrase des terminés, que la case soit cochée ou non : « la rubrique montre le travail qui reste à faire »', () => {
    const done = action({ responsable: 'Marie Durand', charge: 8, echeance: '2026-10-09' }, { state: stateOf('done') });
    for (const s of [state, withDone]) {
      for (const remaining of [undefined, { asOf: '2026-10-06', byItem: new Map<string, number>() }]) {
        const text = computeWorkload(def, s, [done], {}, undefined, people, null, remaining).explanations.join(' ');
        expect(text).toContain('Éléments terminés et annulés exclus : la rubrique montre le travail qui reste à faire (1 élément terminé ignoré).');
        expect(text).not.toContain('réglage de la méthode');
      }
    }
  });
});

describe('R-a — le reste à faire part d’aujourd’hui inclus (D-264, question 12)', () => {
  it('6 j restants, fin dans 3 jours de travail (vendredi 9 → mardi 13) : 2 j aujourd’hui, puis lundi et mardi — et non 3 j sur 2 jours', () => {
    const a = action({ responsable: 'Marie Durand', charge: 10, debut: '2026-10-01', echeance: '2026-10-13' });
    const w = computeWorkload(def, state, [a], {}, undefined, people, null, { asOf: '2026-10-09', byItem: new Map([[a.id, 6]]) });
    expect(cellsOf(w, 'Marie Durand')).toEqual({ [W1]: 2, [W2]: 4 });
    expect(w.explanations.join(' ')).toContain('réparti à partir du 09/10/2026 inclus jusqu’à la fin de l’élément');
    expect(w.explanations.join(' ')).not.toContain('lendemain');
  });

  it('fin aujourd’hui : le reste reste planifié aujourd’hui, jamais « non planifié »', () => {
    const a = action({ responsable: 'Marie Durand', charge: 5, echeance: '2026-10-06' });
    const w = computeWorkload(def, state, [a], {}, undefined, people, null, { asOf: '2026-10-06', byItem: new Map([[a.id, 2]]) });
    expect(w.unscheduled).toEqual([]);
    expect(cellsOf(w, 'Marie Durand')).toEqual({ [W1]: 2 });
    expect(w.explanations.some((e) => e.includes('non planifié », il n’est reporté'))).toBe(false);
  });

  it('fin hier : « non planifié », et la phrase dit « avant le » jour du serveur', () => {
    const a = action({ responsable: 'Marie Durand', charge: 5, echeance: '2026-10-05' });
    const w = computeWorkload(def, state, [a], {}, undefined, people, null, { asOf: '2026-10-06', byItem: new Map([[a.id, 2]]) });
    expect(w.unscheduled).toEqual([{ itemId: a.id, ref: a.ref, title: a.title, load: 2, late: true }]);
    expect(w.explanations).toContain(workloadLateRemainingText(1, '2026-10-06'));
    expect(workloadLateRemainingText(1, '2026-10-06')).toContain('fin (ou sa seule date) est avant le 06/10/2026');
    expect(workloadLateRemainingText(2, '2026-10-06')).toContain('fin (ou leur seule date) est avant le 06/10/2026');
  });

  it('début aujourd’hui ou passé : ramené à aujourd’hui ; début à venir : gardé', () => {
    const past = action({ responsable: 'Marie Durand', charge: 10, debut: '2026-09-28', echeance: '2026-10-07' });
    // Mardi 6 et mercredi 7 : 2 jours de travail → 3 j chacun, la semaine du 5.
    expect(cellsOf(computeWorkload(def, state, [past], {}, undefined, people, null, { asOf: '2026-10-06', byItem: new Map([[past.id, 6]]) }), 'Marie Durand')).toEqual({ [W1]: 6 });
    const later = action({ responsable: 'Marie Durand', charge: 10, debut: '2026-10-12', echeance: '2026-10-16' });
    expect(cellsOf(computeWorkload(def, state, [later], {}, undefined, people, null, { asOf: '2026-10-06', byItem: new Map([[later.id, 6]]) }), 'Marie Durand')).toEqual({ [W2]: 6 });
  });
});

describe('R-a — `workloadDateKeys` : clés des dates de la charge, par type (employée par R-d)', () => {
  it('champ du bloc s’il est dit, sinon rôle du type (début, échéance)', () => {
    const keys = workloadDateKeys(def, workload);
    expect(keys.get('action')).toEqual({ start: 'debut', end: 'echeance' });
    const custom = workloadDateKeys(def, { ...workload, types: workload.types.map((t) => ({ ...t, startField: 'echeance', endField: 'debut' })) });
    expect(custom.get('action')).toEqual({ start: 'echeance', end: 'debut' });
    expect(keys.has('inconnu')).toBe(false);
  });
});
