/**
 * AUD-3 (D-216), angle 2 : trous des essais du domaine « pilotage », prouvés par mutation (une mutation du code qui laissait
 * tous les essais existants verts). Chaque essai ci-dessous échoue avec la mutation citée.
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { renderCommunication } from '../../src/core/communications';
import { computeBudget, resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin';
import { computeReminders, type ReminderProject } from '../../src/core/reminders/compute';

const today = '2026-10-28'; // mercredi

let n = 0;
function item(typeKey: string, fields: FieldValues, state: string | null, over: Partial<Item> = {}): Item {
  n++;
  return {
    id: `id-${n}`, projectId: 'p', typeKey, ref: `X-${n}`, title: `Objet ${n}`, state, fields, phase: null, origin: { kind: 'manual' },
    createdAt: '2026-10-01T08:00:00.000Z', createdBy: 'a', updatedAt: '2026-10-01T08:00:00.000Z', updatedBy: 'a', rev: 1, deletedAt: null, ...over,
  } as Item;
}

describe('rappels : jalons et éléments supprimés', () => {
  const definition: MethodDefinition = (() => {
    const d = structuredClone(simpleMethod_1_3_0) as MethodDefinition;
    const meeting = d.objectTypes.find((t) => t.key === 'reunion')!;
    d.objectTypes.push({ ...structuredClone(meeting), key: 'jalon', label: 'Jalon', pluralLabel: 'Jalons', refPrefix: 'J', traits: ['milestone'], fields: [{ key: 'date_jalon', label: 'Date', type: 'date' }], roles: { date: 'date_jalon' } } as never);
    return d;
  })();
  const project = (items: Item[]): ReminderProject => ({ id: 'p', name: 'Alpha', definition, items });
  const refs = (r: ReturnType<typeof computeReminders>, key: string) => r.groups.find((g) => g.key === key)!.lines.map((l) => l.ref);

  // Mutation : `afterOf(i, date) <= SOON_DAYS` remplacé par `<` dans le groupe « Jalons ».
  it('un jalon au troisième jour de travail après aujourd’hui est rappelé, le quatrième non', () => {
    const on = item('jalon', { date_jalon: '2026-11-02' }, 'planifiee'); // jeudi, vendredi, lundi
    const off = item('jalon', { date_jalon: '2026-11-03' }, 'planifiee');
    expect(refs(computeReminders([project([on, off])], today), 'milestones')).toEqual([on.ref]);
  });

  // Mutation : `!i.deletedAt` retiré du filtre des éléments.
  it('un élément supprimé (corbeille) ne rappelle ni échéance proche ni jalon', () => {
    const gone = item('action', { echeance: '2026-10-29' }, 'a_faire', { deletedAt: '2026-10-27T10:00:00.000Z' });
    const goneMilestone = item('jalon', { date_jalon: '2026-10-29' }, 'planifiee', { deletedAt: '2026-10-27T10:00:00.000Z' });
    const r = computeReminders([project([gone, goneMilestone])], today);
    expect(r.total).toBe(0);
  });
});

describe('budget : égalité prévu / réalisé', () => {
  // Mutation : `actual > planned` remplacé par `>=` dans le calcul d’une ligne.
  it('une ligne dont le réalisé égale le prévu n’est pas en dépassement', () => {
    const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod_1_3_0, key: 'test.finance', version: '1.0.0' });
    const l = item('ligne_budgetaire', { categorie: 'materiel', montant_prevu: 1000, montant_realise: 1000, montant_engage: 1000 }, 'demande');
    const b = computeBudget(def, resolveFinanceConfig(def), [l]);
    expect(b.lines[0]!.overruns).toEqual([]);
    expect(b.alerts.filter((a) => /dépass/i.test(a.message))).toEqual([]);
  });
});

describe('communications : liste connue et vide', () => {
  // Mutation : la phrase « vide » d’une liste variable au milieu d’une phrase n’est plus rendue.
  it('une liste vide au milieu d’une phrase dit sa phrase, pas une chaîne vide', () => {
    const ctx = { risques: { kind: 'list' as const, items: [], empty: 'aucun risque ouvert' } };
    const r = renderCommunication({ title: 'T', subject: 'Risques : {{risques}}', body: 'Voici {{risques}}.' }, ctx, 'text');
    expect(r.subject).toBe('Risques : aucun risque ouvert');
    expect(r.body).toBe('Voici aucun risque ouvert.');
    expect(r.missing).toEqual([]);
  });
});
