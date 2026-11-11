/**
 * SM-13 — contrôles croisés v2 et bornes v2 (`src/core/domain/method-validation.ts`), fiche points 6 et 7. Critères (6) et (13).
 * Chaque contrôle est bloquant ; son message nomme l'élément par son LIBELLÉ, jamais par son identifiant.
 * TÉMOINS : les 19 méthodes fournies et le jeu v1 ×3 gardent zéro problème ; l'appel existant du générateur rend les mêmes octets.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { METHOD_WRITE_LIMITS, methodBoundIssues, validateMethodDefinition } from '../../src/core/domain/method-validation';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { methodeVolumineuse } from '../fixtures/studio-volumineuse';

type Json = Record<string, any>;
/** Définition d'essai : forme libre (membres neufs posés et lus sans contrainte de type) ; le contrat la juge à l'exécution. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Souple = any;

/** v2 juste : deux étapes, un point par étape, documents, réunion, catégorie, règle, criticité. */
function v2Juste(): Json {
  return {
    format: 'project-os/method',
    formatVersion: 2,
    key: 'user.sm13_croise',
    version: '1.0.0',
    name: 'Méthode croisée',
    description: '',
    projectFields: [
      { key: 'criticite', label: 'Criticité', type: 'enum', options: [{ key: 'standard', label: 'Standard' }, { key: 'elevee', label: 'Élevée' }, { key: 'critique', label: 'Critique' }] },
      { key: 'budget', label: 'Budget', type: 'number' },
    ],
    objectTypes: [{ key: 'note', label: 'Note', pluralLabel: 'Notes', refPrefix: 'N', traits: ['document'], fields: [], workflow: 'wf' }, { key: 'reunion', label: 'Réunion', pluralLabel: 'Réunions', refPrefix: 'R', traits: ['meeting'], fields: [], workflow: 'wf' }],
    workflows: [{ key: 'wf', label: 'Étapes', initial: 'a_faire', states: [{ key: 'a_faire', label: 'À faire', category: 'todo' }, { key: 'fait', label: 'Fait', category: 'done' }] }],
    phases: [
      {
        key: 'cadrage',
        label: 'Cadrage',
        exit: { id: 'pt_sortie_cadrage', label: 'Fin du cadrage', checks: [{ id: 'pre_notes', kind: 'min_items', typeKeys: ['note'], scope: 'phase', min: 1, message: 'Une note au moins.' }] },
        points: [{ id: 'pt_revue', label: 'Revue de cadrage', level: 'required', checks: [], deciderRole: 'sponsor' }],
      },
      { key: 'realisation', label: 'Réalisation', points: [{ id: 'pt_demo', label: 'Démonstration', level: 'info', checks: [] }] },
    ],
    projectRoles: [{ key: 'sponsor', label: 'Sponsor' }],
    views: [{ key: 'liste', label: 'Liste', kind: 'list', typeKeys: ['note'] }],
    closure: { id: 'pt_cloture', label: 'Clôture', checks: [] },
    projectCriticality: { field: 'criticite' },
    deliverableCategories: [{ id: 'cat_etudes', label: 'Études' }],
    deliverables: [
      { id: 'doc_note', label: 'Note de cadrage', phase: 'cadrage', point: 'pt_revue', category: 'cat_etudes', typeKey: 'note', obligation: 'required' },
      { id: 'doc_bilan', label: 'Bilan', phase: null, typeKey: 'note', obligation: 'optional' },
    ],
    expectedMeetings: [{ id: 'reu_lancement', label: 'Réunion de lancement', phase: 'cadrage', point: 'pt_revue', roles: ['sponsor'], obligation: 'required' }],
    conditionalRules: [
      {
        id: 'regle_critique',
        label: 'Analyse si critique',
        when: { op: 'all', conditions: [{ op: 'at_least', field: 'criticite', value: 'elevee' }, { op: 'point', point: 'pt_revue', is: 'approved' }, { op: 'filled', field: 'budget' }] },
        then: [
          { do: 'require', target: { kind: 'deliverable', id: 'doc_bilan' } },
          { do: 'make_optional', target: { kind: 'meeting', id: 'reu_lancement' } },
          { do: 'require', target: { kind: 'projectField', id: 'budget' } },
          { do: 'include', target: { kind: 'point', id: 'pt_demo' } },
        ],
      },
    ],
  };
}
const IDS = ['pt_sortie_cadrage', 'pre_notes', 'pt_revue', 'pt_demo', 'pt_cloture', 'cat_etudes', 'doc_note', 'doc_bilan', 'reu_lancement', 'regle_critique', 'id_inconnu', 'doc_absent'];

/** Problèmes d'une v2 fautive : la méthode est bloquée ; aucun message ne montre un identifiant. */
function problemes(pose: (d: Json) => void): string[] {
  const d = v2Juste();
  pose(d);
  const v = validateMethodDefinition(d);
  expect(v.ok, 'bloquant').toBe(false);
  expect(v.definition, 'la structure est admise : le problème vient du contrôle croisé').not.toBeNull();
  const messages = v.issues.map((i) => i.message);
  for (const m of messages) for (const id of IDS) expect(m, `identifiant montré : ${id}`).not.toContain(id);
  return messages;
}
const unSeul = (pose: (d: Json) => void, attendu: RegExp): void => {
  const m = problemes(pose);
  expect(m.join(' | ')).toMatch(attendu);
  expect(m, m.join(' | ')).toHaveLength(1);
};

describe('SM-13 (6) : contrôles croisés v2, chacun bloquant', () => {
  it('une v2 juste : aucun problème', () => {
    const v = validateMethodDefinition(v2Juste());
    expect(v.issues).toEqual([]);
    expect(v.ok).toBe(true);
  });

  it('identifiant en double : dans un genre, et entre deux genres', () => {
    unSeul((d) => d.deliverables.push({ ...d.deliverables[0], label: 'Copie de la note' }), /même identifiant.*« Note de cadrage ».*« Copie de la note »/);
    unSeul((d) => (d.deliverableCategories[0].id = 'reu_lancement') && (d.deliverables[0].category = 'reu_lancement'), /même identifiant.*« Études ».*« Réunion de lancement »|même identifiant.*« Réunion de lancement ».*« Études »/);
    unSeul((d) => (d.phases[0].exit.checks[0].id = 'pt_cloture'), /même identifiant/);
    unSeul((d) => (d.phases[0].exit.id = 'pt_demo'), /même identifiant.*« Fin du cadrage ».*« Démonstration »/);
  });

  it('document attendu : étape absente, point absent, point d’une autre étape, catégorie absente, sorte absente', () => {
    unSeul((d) => Object.assign(d.deliverables[0], { phase: 'recette', point: undefined }) && delete d.deliverables[0].point, /document « Note de cadrage ».*étape absente/);
    unSeul((d) => (d.deliverables[0].point = 'id_inconnu'), /document « Note de cadrage ».*point de validation absent/);
    // SM-14 : le point est « pour information » ; le document est facultatif pour que seul le contrôle d'étape soit en cause (assertion relevée au journal de SM-14).
    unSeul((d) => ((d.deliverables[0].point = 'pt_demo'), (d.deliverables[0].obligation = 'optional')), /document « Note de cadrage ».*« Démonstration ».*autre étape/);
    unSeul((d) => (d.deliverables[1].point = 'pt_demo'), /document « Bilan ».*« Démonstration ».*autre étape/);
    unSeul((d) => (d.deliverables[0].category = 'id_inconnu'), /document « Note de cadrage ».*catégorie absente/);
    unSeul((d) => (d.deliverables[0].typeKey = 'rapport'), /document « Note de cadrage ».*sorte d’élément absente/);
  });

  it('[intégration g31, revue] point de SORTIE d’une autre étape ou point de CLÔTURE cité par un document ou une réunion d’une étape : refusé ; témoins : sortie de la même étape, clôture citée hors étape', () => {
    unSeul((d) => (d.deliverables[0].point = 'pt_cloture'), /document « Note de cadrage ».*« Clôture ».*autre étape/);
    unSeul((d) => (d.deliverables[1].point = 'pt_sortie_cadrage'), /document « Bilan ».*« Fin du cadrage ».*autre étape/);
    unSeul((d) => (d.expectedMeetings[0].point = 'pt_cloture'), /réunion « Réunion de lancement ».*« Clôture ».*autre étape/);
    for (const pose of [(d: Json) => (d.deliverables[0].point = 'pt_sortie_cadrage'), (d: Json) => (d.deliverables[1].point = 'pt_cloture')]) {
      const d = v2Juste();
      pose(d);
      expect(validateMethodDefinition(d).issues).toEqual([]);
    }
  });

  it('réunion attendue : étape absente, point absent ou d’une autre étape, rôle absent', () => {
    unSeul((d) => (d.expectedMeetings[0].phase = 'recette') && delete d.expectedMeetings[0].point, /réunion « Réunion de lancement ».*étape absente/);
    unSeul((d) => (d.expectedMeetings[0].point = 'id_inconnu'), /réunion « Réunion de lancement ».*point de validation absent/);
    unSeul((d) => (d.expectedMeetings[0].point = 'pt_demo'), /réunion « Réunion de lancement ».*« Démonstration ».*autre étape/);
    unSeul((d) => (d.expectedMeetings[0].roles = ['sponsor', 'tresorier']), /réunion « Réunion de lancement ».*rôle de projet absent/);
  });

  it('point de validation : rôle du décideur absent ; prérequis contrôlés comme ceux d’une sortie', () => {
    unSeul((d) => (d.phases[0].points[0].deciderRole = 'tresorier'), /point de validation « Revue de cadrage ».*rôle de projet absent/);
    unSeul((d) => (d.phases[0].points[0].checks = [{ kind: 'min_items', typeKeys: ['rapport'], scope: 'phase', min: 1, message: 'Un rapport.' }]), /prérequis « Un rapport\. ».*type inconnu/);
  });

  it('criticité du projet : question absente, ou qui n’est pas une liste à choix unique', () => {
    unSeul((d) => (d.projectCriticality.field = 'gravite'), /criticité du projet.*question absente/);
    unSeul((d) => (d.projectCriticality.field = 'budget'), /criticité du projet.*« Budget ».*liste à choix unique/);
  });

  it('règle de la méthode : question lue absente ; « au moins » sur une question qui n’est pas une liste, ou sur un choix absent ; point lu absent', () => {
    unSeul((d) => (d.conditionalRules[0].when.conditions[2].field = 'delai'), /règle de la méthode « Analyse si critique ».*question absente/);
    unSeul((d) => (d.conditionalRules[0].when.conditions[0].field = 'budget'), /règle de la méthode « Analyse si critique ».*« Budget ».*liste à choix unique/);
    unSeul((d) => (d.conditionalRules[0].when.conditions[0].value = 'extreme'), /règle de la méthode « Analyse si critique ».*« Criticité ».*choix absent/);
    unSeul((d) => (d.conditionalRules[0].when.conditions[1].point = 'id_inconnu'), /règle de la méthode « Analyse si critique ».*lit un point de validation absent/);
    // Règle sans libellé : nommée par son rang.
    unSeul((d) => delete d.conditionalRules[0].label && (d.conditionalRules[0].when.conditions[2].field = 'delai'), /règle de la méthode n° 1.*question absente/);
  });

  it('cible d’un effet : absente (document, réunion, question, point) ; une sortie d’étape et la clôture ne sont jamais visées', () => {
    unSeul((d) => (d.conditionalRules[0].then[0].target.id = 'doc_absent'), /règle de la méthode « Analyse si critique ».*vise un document absent/);
    unSeul((d) => (d.conditionalRules[0].then[1].target.id = 'id_inconnu'), /règle de la méthode « Analyse si critique ».*vise une réunion absente/);
    unSeul((d) => (d.conditionalRules[0].then[2].target.id = 'delai'), /règle de la méthode « Analyse si critique ».*vise une question absente/);
    unSeul((d) => (d.conditionalRules[0].then[3].target.id = 'id_inconnu'), /règle de la méthode « Analyse si critique ».*vise un point de validation absent/);
    unSeul((d) => (d.conditionalRules[0].then[3].target.id = 'pt_sortie_cadrage'), /règle de la méthode « Analyse si critique ».*« Fin du cadrage ».*sortie d’étape/);
    unSeul((d) => (d.conditionalRules[0].then[3].target.id = 'pt_cloture'), /règle de la méthode « Analyse si critique ».*« Clôture ».*clôture/);
  });

  it('effet interdit (schéma fermé) : « devient obligatoire » sur un point, effet inconnu — refusés à la structure', () => {
    for (const effet of [{ do: 'require', target: { kind: 'point', id: 'pt_demo' } }, { do: 'notify', target: { kind: 'deliverable', id: 'doc_note' } }]) {
      const d = v2Juste();
      d.conditionalRules[0].then = [effet];
      const v = validateMethodDefinition(d);
      expect(v.ok).toBe(false);
      expect(v.definition).toBeNull();
    }
  });
});

describe('SM-13 (13) : bornes v2, à l’écriture seulement', () => {
  const x3 = (): Souple => methodeVolumineuse({ types: 'types', facteur: 3, modulesPlafonnes: true, v2: true });

  it('le jeu ×3 v2 (90 étapes, 600 documents, 300 règles, 150 réunions attendues) : structure, contrôles croisés et bornes sans problème', () => {
    const d = x3();
    expect(d.formatVersion).toBe(2);
    expect([d.phases.length, d.deliverables.length, d.conditionalRules.length, d.expectedMeetings.length]).toEqual([90, 600, 300, 150]);
    const v = validateMethodDefinition(d);
    expect(v.issues.slice(0, 3)).toEqual([]);
    expect(methodBoundIssues(d)).toEqual([]);
    const x1: Souple = methodeVolumineuse({ types: 'types', facteur: 1, v2: true });
    expect([x1.phases.length, x1.deliverables.length, x1.conditionalRules.length, x1.expectedMeetings.length]).toEqual([30, 200, 100, 50]);
    expect(validateMethodDefinition(x1).issues.slice(0, 3)).toEqual([]);
    expect(methodBoundIssues(x1)).toEqual([]);
  }, 60_000);

  it('une unité de plus par genre : la phrase qui nomme le genre', () => {
    const L = METHOD_WRITE_LIMITS as Record<string, number>;
    expect([L.pointsPerPhase, L.checksPerPoint, L.deliverables, L.expectedMeetings, L.conditionalRules, L.effectsPerRule]).toEqual([20, 20, 1000, 200, 500, 20]);
    const borne = (pose: (d: Json) => void): string[] => {
      const d = v2Juste();
      pose(d);
      return methodBoundIssues(d as MethodDefinition).map((i) => i.message);
    };
    expect(borne(() => undefined)).toEqual([]);
    const point = (i: number) => ({ id: `pt_n${i}`, label: `Point ${i}`, level: 'info', checks: [] });
    expect(borne((d) => (d.phases[0].points = Array.from({ length: 20 }, (_, i) => point(i))))).toEqual([]);
    expect(borne((d) => (d.phases[0].points = Array.from({ length: 21 }, (_, i) => point(i))))).toEqual(['L’étape « Cadrage » compte 21 points de validation : 20 points au plus par étape.']);
    const check = (i: number) => ({ kind: 'project', condition: { op: 'filled', field: 'budget' }, message: `Prérequis ${i}.` });
    expect(borne((d) => (d.phases[0].points[0].checks = Array.from({ length: 21 }, (_, i) => check(i))))).toEqual(['Le point de validation « Revue de cadrage » compte 21 prérequis : 20 prérequis au plus par point.']);
    const doc = (i: number) => ({ id: `doc_n${i}`, label: `Document ${i}`, phase: null, typeKey: 'note', obligation: 'optional' });
    expect(borne((d) => (d.deliverables = Array.from({ length: 1000 }, (_, i) => doc(i))))).toEqual([]);
    expect(borne((d) => (d.deliverables = Array.from({ length: 1001 }, (_, i) => doc(i))))).toEqual([`La méthode compte ${(1001).toLocaleString('fr-FR')} documents attendus : ${(1000).toLocaleString('fr-FR')} documents au plus.`]);
    const reu = (i: number) => ({ id: `reu_n${i}`, label: `Réunion ${i}`, phase: null, obligation: 'optional' });
    expect(borne((d) => (d.expectedMeetings = Array.from({ length: 201 }, (_, i) => reu(i))))).toEqual(['La méthode compte 201 réunions attendues : 200 réunions au plus.']);
    const regle = (i: number) => ({ id: `regle_n${i}`, when: { op: 'filled', field: 'budget' }, then: [] });
    expect(borne((d) => (d.conditionalRules = Array.from({ length: 501 }, (_, i) => regle(i))))).toEqual(['La méthode compte 501 règles de la méthode : 500 règles au plus.']);
    const effet = { do: 'require', target: { kind: 'deliverable', id: 'doc_bilan' } };
    expect(borne((d) => (d.conditionalRules[0].then = Array.from({ length: 20 }, () => effet)))).toEqual([]);
    expect(borne((d) => (d.conditionalRules[0].then = Array.from({ length: 21 }, () => effet)))).toEqual(['La règle de la méthode « Analyse si critique » compte 21 effets : 20 effets au plus par règle.']);
    expect(borne((d) => delete d.conditionalRules[0].label && (d.conditionalRules[0].then = Array.from({ length: 21 }, () => effet)))).toEqual(['La règle de la méthode n° 1 compte 21 effets : 20 effets au plus par règle.']);
  });

  it('21 effets dans une règle : acceptés par la structure et les contrôles croisés (la borne n’est jamais un message du schéma)', () => {
    const d = v2Juste();
    d.conditionalRules[0].then = Array.from({ length: 21 }, () => ({ do: 'require', target: { kind: 'deliverable', id: 'doc_bilan' } }));
    expect(validateMethodDefinition(d).ok).toBe(true);
  });

  it('bornes sur une définition stockée d’une forme inattendue : jamais d’exception pour les membres v2', () => {
    const d = v2Juste();
    Object.assign(d, { deliverables: 3, expectedMeetings: null, conditionalRules: [null, { then: 4 }] });
    d.phases[0].points = 'a';
    expect(() => methodBoundIssues(d as MethodDefinition)).not.toThrow();
  });
});

describe('SM-13 : TÉMOINS v1', () => {
  it('les 19 méthodes fournies : zéro problème, zéro borne', () => {
    for (const def of [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((e) => e.definition)]) {
      expect(validateMethodDefinition(def).issues, def.key).toEqual([]);
      expect(methodBoundIssues(def), def.key).toEqual([]);
    }
  });

  it('le jeu v1 ×3 : zéro problème ; les appels existants du générateur rendent les mêmes octets (relevés à `862b54ff`)', () => {
    const sha = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
    expect(sha(methodeVolumineuse({ types: 'options', facteur: 1 }))).toBe('eb7d2d203c123715edc03222757ca06af5eb92617f7ae361d131a6094d86412b');
    expect(sha(methodeVolumineuse({ types: 'types', facteur: 1 }))).toBe('887cce84355a3b25bef746120cbb3e84649c68953fa50b2b45e78bcd5a1c11e8');
    expect(sha(methodeVolumineuse({ types: 'options', facteur: 3 }))).toBe('0146cbe83d32c9a4dd6d84a04cb3f5438a1b8cc0fe68c246f24d98a095df7b9d');
    expect(sha(methodeVolumineuse({ types: 'types', facteur: 3 }))).toBe('8ccc3c5fc8064697199fff36f51ae51da33b05c1e11ba0b3b6a5639cf64991e0');
    const x3 = methodeVolumineuse({ types: 'types', facteur: 3, modulesPlafonnes: true });
    expect(sha(x3)).toBe('29e44aef62610f7f228d7bde9daa70e4a72a1ae74d9c8b6b7d7e1f421d396f38');
    expect(x3.formatVersion).toBe(1);
    expect(validateMethodDefinition(x3).issues).toEqual([]);
    expect(methodBoundIssues(x3)).toEqual([]);
  }, 60_000);
});
