/**
 * stu-C1 — Contrat des éléments de départ (bloc `modules.starter`, décision Q-STU-4) : schéma tolérant, contrôles
 * appliqués par les mêmes fonctions que la création d'un élément, identifiant `starter` réservé.
 */
import { describe, expect, it } from 'vitest';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { STARTER_MODULE_ID, StarterBlockSchema, type MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { phasesMethod_1_0_0 } from '../../src/core/methods/builtin';
import { starterBlockIssues, starterItems } from '../../src/core/studio/starter-items';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';

const withStarter = (block: unknown, def: MethodDefinition = phasesMethod_1_0_0): MethodDefinition => ({
  ...structuredClone(def),
  modules: { ...(def.modules ?? {}), [STARTER_MODULE_ID]: block },
});

const ok = {
  items: [
    { typeKey: 'livrable', title: 'Rédiger la note de cadrage', phase: 'cadrage', fields: { description: 'Objectifs, périmètre, organisation.' } },
    { typeKey: 'action', title: 'Recenser les parties prenantes', fields: { priorite: 'haute' }, checked: false },
    { typeKey: 'reunion', title: 'Réunion de lancement', phase: 'cadrage', meetingType: 'generique' },
  ],
};

describe('stu-C1 : contrat des éléments de départ', () => {
  it('identifiant `starter` réservé : aucun module ni espace de noms d’API ne le porte', () => {
    expect(STARTER_MODULE_ID).toBe('starter');
    expect(BACKEND_MODULES.map((m) => m.id)).not.toContain(STARTER_MODULE_ID);
    expect(Object.keys(API_MODULE_PARAMS)).not.toContain(STARTER_MODULE_ID);
  });

  it('un bloc correct est sans problème, lisible, et la définition reste valide', () => {
    const def = withStarter(ok);
    expect(starterBlockIssues(def)).toEqual([]);
    expect(validateMethodDefinition(def).ok).toBe(true);
    expect(starterItems(def).map((i) => [i.title, i.checked ?? true])).toEqual([
      ['Rédiger la note de cadrage', true],
      ['Recenser les parties prenantes', false],
      ['Réunion de lancement', true],
    ]);
  });

  it('schéma tolérant : une propriété inconnue (version future) est acceptée, à tous les niveaux', () => {
    const future = { items: [{ ...ok.items[0], ordre: 3, relatif: { jours: 10 } }], affichage: 'liste' };
    expect(StarterBlockSchema.safeParse(future).success).toBe(true);
    expect(starterBlockIssues(withStarter(future))).toEqual([]);
  });

  it('bloc absent : rien ; bloc mal formé : chemins précis, et `starterItems` ne lève jamais', () => {
    expect(starterBlockIssues(phasesMethod_1_0_0)).toEqual([]);
    const bad = withStarter({ items: [{ typeKey: 'livrable', title: '' }] });
    expect(starterBlockIssues(bad).map((i) => i.path)).toEqual(['modules.starter.items[0].title']);
    expect(starterItems(bad)).toEqual([]);
    expect(starterBlockIssues(withStarter({ items: [] })).map((i) => i.path)).toEqual(['modules.starter.items']);
  });

  it('cohérence avec la méthode : type, phase, type de réunion', () => {
    const msgs = (items: unknown[]) => starterBlockIssues(withStarter({ items })).map((i) => `${i.path} ${i.message}`);
    expect(msgs([{ typeKey: 'inconnu', title: 'X' }])).toEqual(['modules.starter.items[0].typeKey L’élément de départ « X » cite un type inconnu : inconnu.']);
    expect(msgs([{ typeKey: 'action', title: 'X', phase: 'nulle_part' }])[0]).toContain('phase inconnue');
    expect(msgs([{ typeKey: 'action', title: 'X', meetingType: 'generique' }])[0]).toContain('n’est pas une réunion');
    expect(msgs([{ typeKey: 'reunion', title: 'X', meetingType: 'comite' }])[0]).toContain('type de réunion inconnu');
  });

  it('interdits : personne (même un champ texte responsable), date, référence, champ calculé, champ inconnu', () => {
    const def = structuredClone(phasesMethod_1_0_0);
    def.objectTypes.find((t) => t.key === 'action')!.fields.push(
      { key: 'lie', label: 'Lié à', type: 'reference', refType: 'livrable' },
      { key: 'duree', label: 'Durée', type: 'number', formula: { value: 1 } },
    );
    const msgs = (fields: Record<string, unknown>) => starterBlockIssues(withStarter({ items: [{ typeKey: 'action', title: 'X', fields }] }, def)).map((i) => i.message);
    expect(msgs({ responsable: 'Alex' })[0]).toContain('désigne une personne');
    expect(msgs({ echeance: '2026-11-01' })[0]).toContain('ne fixe pas de date');
    expect(msgs({ lie: 'abc' })[0]).toContain('désigne un autre élément');
    expect(msgs({ duree: 3 })[0]).toContain('est calculé');
    expect(msgs({ absent: 1 })[0]).toContain('n’a pas de champ « absent »');
    // Assignee de type texte : refusé aussi (sinon un nom passerait).
    const text = structuredClone(phasesMethod_1_0_0);
    const action = text.objectTypes.find((t) => t.key === 'action')!;
    action.fields = action.fields.map((f) => (f.key === 'responsable' ? { ...f, type: 'text' as const } : f));
    expect(starterBlockIssues(withStarter({ items: [{ typeKey: 'action', title: 'X', fields: { responsable: 'Alex' } }] }, text))[0]!.message).toContain('désigne une personne');
  });

  it('mêmes règles que la création : valeur hors options, obligatoire manquant, contrôle bloquant ; date obligatoire laissée à la création', () => {
    const def = structuredClone(phasesMethod_1_0_0);
    const action = def.objectTypes.find((t) => t.key === 'action')!;
    action.fields.push({ key: 'lieu', label: 'Lieu', type: 'text', required: true });
    action.rules = [...(action.rules ?? []), { key: 'pas_basse', severity: 'error', message: 'Priorité basse interdite', condition: { op: 'neq', field: 'priorite', value: 'basse' } }];
    const msgs = (fields: Record<string, unknown>) => starterBlockIssues(withStarter({ items: [{ typeKey: 'action', title: 'X', fields }] }, def)).map((i) => i.message);
    expect(msgs({ lieu: 'Salle', priorite: 'urgente' }).join()).toMatch(/urgente|option/);
    expect(msgs({ priorite: 'haute' }).join()).toContain('« Lieu » est obligatoire');
    expect(msgs({ lieu: 'Salle', priorite: 'basse' }).join()).toContain('contrôle bloquant « Priorité basse interdite »');
    expect(msgs({ lieu: 'Salle', priorite: 'haute' })).toEqual([]);
    // La réunion de la méthode par phases a une date obligatoire : non bloquant (demandée à la création).
    expect(starterBlockIssues(withStarter({ items: [{ typeKey: 'reunion', title: 'Lancement' }] }))).toEqual([]);
  });
});
