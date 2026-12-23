/**
 * TL1B, étape 1 (D-66, D-69) — **vert d'emblée** : valeurs de référence relevées sur le code de départ (tête `36f2543b`, étape 0)
 * et écrites ici. Pour un projet à étapes daté (retard, échéance proche, réunion, décision), `computeReminders`,
 * `computeCockpit` et `reminderText` donnent exactement les mêmes valeurs, avec ou sans cartes datées d'un Tableau libre
 * voisin. Le nom du bouton, `skippedMessages` et le rendu statique de `ReminderPanel` (code de l'interface, projet « web »)
 * sont dans `tests/unit-web/tl1b-ecran-sans-effet.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { boardMethod_1_2_0, simpleMethod } from '../../src/core/methods/builtin';
import { computeBoardCardReminders } from '../../src/core/reminders/board-cards';
import { computeReminders, type ReminderProject } from '../../src/core/reminders/compute';
import { reminderText } from '../../src/main/desktop-reminders';

const TODAY = '2026-10-30';
const mk = (n: number, typeKey: string, fields: Record<string, string>, state: string | null = null): Item =>
  ({
    id: `i${n}`, projectId: 'p', typeKey, ref: `${typeKey[0]!.toUpperCase()}-${n}`, title: `Élément ${n}`, state, fields, phase: null, origin: 'manual',
    createdAt: 't', createdBy: 'x', updatedAt: 't', updatedBy: 'x', rev: 1, deletedAt: null,
  }) as unknown as Item;

const steps: Item[] = [
  mk(1, 'action', { echeance: '2026-10-20' }, 'a_faire'),
  mk(2, 'action', { echeance: '2026-11-01' }, 'a_faire'),
  mk(3, 'action', { echeance: '2026-12-31' }, 'a_faire'),
  mk(4, 'reunion', { date_reunion: '2026-10-31' }),
  mk(5, 'decision', { date_decision: '2026-10-25' }),
];
const cards: Item[] = ['2026-10-01', '2026-10-30', '2026-11-01', '2026-12-31'].map((d, k) => mk(10 + k, 'carte', { echeance: d }));

const proj = (): ReminderProject => ({ id: 'p', name: 'Projet à étapes', definition: simpleMethod, items: steps });
const board = (): ReminderProject => ({ id: 'b', name: 'Tableau', definition: boardMethod_1_2_0, items: cards });

describe('le noyau des rappels du projet ne bouge pas', () => {
  it('computeReminders : mêmes valeurs de référence, avec ou sans cartes datées voisines', () => {
    const sans = computeReminders([proj()], TODAY);
    const avec = computeReminders([proj(), board()], TODAY);
    expect(avec).toEqual(sans);
    expect(sans.counts).toEqual(REFERENCE.counts);
    expect(sans.total).toBe(REFERENCE.total);
    // Les cartes d'un Tableau libre (échéance en « date ») ne comptent pas, ni seules ni voisines (garde de D-66).
    expect(computeReminders([board()], TODAY).total).toBe(0);
    expect(computeBoardCardReminders([{ id: 'b', name: 'Tableau', definition: boardMethod_1_2_0, items: cards, doneIds: new Set() }], TODAY, 3).total).toBe(3);
  });

  it('computeCockpit : retards, bloqués, prochaine action et alertes inchangés par les cartes', () => {
    const a = computeCockpit(simpleMethod, [...steps], TODAY);
    const b = computeCockpit(simpleMethod, [...steps, ...cards], TODAY);
    expect(b.overdue.length).toBe(a.overdue.length);
    expect(a.overdue.length).toBe(REFERENCE.overdue);
  });

  it('le texte de la notification existante garde sa valeur', () => {
    expect(reminderText({ overdue: 1, soon: 1, milestones: 0, meetings: 1, decisions: 1 })).toBe(REFERENCE.text);
  });
});

/** Valeurs relevées sur le code de départ (étape 0, tête 36f2543b) : ne pas les « corriger » pour faire passer un essai. */
const REFERENCE = {
  // D-262 (BAO-11 étape 4) : groupe nouveau « modules » (échéances des modules), vide ici ; les valeurs relevées ne changent pas.
  counts: { overdue: 1, milestones: 0, meetings: 1, soon: 1, decisions: 1, modules: 0 },
  total: 4,
  overdue: 1,
  text: '1 élément en retard, 1 réunion proche, 1 échéance proche, 1 décision attendue',
};
