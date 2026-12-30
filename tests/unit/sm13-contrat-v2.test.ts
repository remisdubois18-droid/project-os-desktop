/**
 * SM-13 — contrat de méthode v2 (`src/core/contracts/method-v2.ts`), fiche `docs/chantiers/SM-13-STUDIO-CONTRAT-V2.md`, points 1 et 2.
 *
 * - Schéma v2 : chaque membre neuf accepté seul et tous ensemble, objets stricts, `phase` requis (clé ou `null`), deux niveaux de point,
 *   `at_least` et `point` dans le « Si » d'une règle de la méthode seulement, quatre effets, aucune borne de taille dans le schéma.
 * - TÉMOIN : le schéma v1 juge exactement comme avant ce lot. La référence `REFERENCE_V1` a été relevée à la tête `50a47bfe`
 *   (avant toute retouche de `method.ts`) par ce même jeu de cas ; elle ne se régénère pas.
 */
import { describe, expect, it } from 'vitest';
import { ConditionSchema, MethodDefinitionSchema } from '../../src/core/contracts/method';
import { MethodDefinitionV2Schema } from '../../src/core/contracts/method-v2';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';

const LIBRARY_METHODS = METHOD_LIBRARY.filter((e) => !["pret.agilepm", "pret.safe"].includes(e.definition.key)).map((e) => e.definition);

type Json = Record<string, unknown>;

/** Petite méthode v1 valide : une sorte à étapes, deux étapes de projet, une sortie à prérequis, une clôture. */
function baseV1(): Json {
  return {
    format: 'project-os/method',
    formatVersion: 1,
    key: 'user.sm13',
    version: '1.0.0',
    name: 'Méthode SM-13',
    description: '',
    projectFields: [
      { key: 'criticite', label: 'Criticité', type: 'enum', options: [{ key: 'standard', label: 'Standard' }, { key: 'elevee', label: 'Élevée' }, { key: 'critique', label: 'Critique' }] },
      { key: 'budget', label: 'Budget', type: 'number' },
    ],
    objectTypes: [
      {
        key: 'action',
        label: 'Action',
        pluralLabel: 'Actions',
        refPrefix: 'A',
        traits: ['action'],
        fields: [
          { key: 'charge', label: 'Charge', type: 'number' },
          { key: 'double', label: 'Double', type: 'number', formula: { op: 'if', condition: { op: 'filled', field: 'charge' }, then: { field: 'charge' }, else: { value: 0 } } },
        ],
        workflow: 'wf',
        rules: [{ key: 'r1', condition: { op: 'gte', field: 'charge', value: 0 }, severity: 'warning', message: 'Charge positive.' }],
      },
      { key: 'note', label: 'Note', pluralLabel: 'Notes', refPrefix: 'N', traits: ['document'], fields: [], workflow: 'wf' },
    ],
    workflows: [
      {
        key: 'wf',
        label: 'Étapes',
        initial: 'a_faire',
        states: [
          { key: 'a_faire', label: 'À faire', category: 'todo' },
          { key: 'fait', label: 'Fait', category: 'done' },
        ],
        transitions: [{ from: ['a_faire'], to: 'fait', conditions: [{ op: 'filled', field: 'title' }] }],
      },
    ],
    phases: [
      {
        key: 'cadrage',
        label: 'Cadrage',
        exit: { label: 'Fin du cadrage', checks: [{ kind: 'all_items', typeKeys: ['action'], scope: 'phase', condition: { op: 'eq', field: 'category', value: 'done' }, message: 'Actions terminées.' }], derogable: true },
        suggestedDurationDays: 20,
      },
      { key: 'realisation', label: 'Réalisation' },
    ],
    projectRoles: [{ key: 'sponsor', label: 'Sponsor' }],
    views: [{ key: 'liste', label: 'Liste', kind: 'list', typeKeys: ['action'] }],
    closure: { checks: [{ kind: 'project', condition: { op: 'filled', field: 'budget' }, message: 'Budget renseigné.' }] },
  };
}

/** Méthode v2 qui porte chaque membre neuf (fiche, point 2). */
function fullV2(): Json {
  const d = baseV1() as { phases: Json[]; closure: Json } & Json;
  d.formatVersion = 2;
  d.projectCriticality = { field: 'criticite' };
  d.durationUnit = 'work';
  d.deliverableCategories = [{ id: 'cat_etudes', label: 'Études' }];
  d.deliverables = [
    { id: 'doc_note', label: 'Note de cadrage', description: 'Le besoin et le périmètre.', phase: 'cadrage', point: 'pt_revue', category: 'cat_etudes', typeKey: 'note', obligation: 'required', appliesByDefault: true },
    { id: 'doc_bilan', label: 'Bilan', phase: null, typeKey: 'note', obligation: 'optional' },
  ];
  d.expectedMeetings = [{ id: 'reu_lancement', label: 'Réunion de lancement', objective: 'Partager le cadrage.', meetingType: 'lancement', phase: 'cadrage', point: 'pt_revue', roles: ['sponsor'], obligation: 'required', appliesByDefault: false }];
  d.conditionalRules = [
    {
      id: 'regle_critique',
      label: 'Analyse si critique',
      when: { op: 'all', conditions: [{ op: 'at_least', field: 'criticite', value: 'elevee' }, { op: 'not', condition: { op: 'point', point: 'pt_revue', is: 'refused' } }, { op: 'filled', field: 'budget' }] },
      then: [
        { do: 'require', target: { kind: 'deliverable', id: 'doc_bilan' } },
        { do: 'make_optional', target: { kind: 'meeting', id: 'reu_lancement' } },
        { do: 'include', target: { kind: 'projectField', id: 'budget' } },
        { do: 'exclude', target: { kind: 'point', id: 'pt_info' } },
      ],
    },
  ];
  const phase = d.phases[0]!;
  phase.color = 'blue';
  phase.points = [
    { id: 'pt_revue', label: 'Revue de cadrage', description: 'Relecture par le sponsor.', level: 'required', checks: [{ id: 'pre_actions', kind: 'min_items', typeKeys: ['action'], scope: 'phase', min: 1, message: 'Au moins une action.' }], derogable: false, deciderRole: 'sponsor', appliesByDefault: true },
    { id: 'pt_info', label: 'Point d’information', level: 'info', checks: [] },
  ];
  phase.exit = { ...(phase.exit as Json), id: 'pt_sortie', description: 'Sortie du cadrage.', level: 'required', appliesByDefault: true };
  d.closure = { ...d.closure, id: 'pt_cloture', level: 'required' };
  return d;
}

const v2 = (mutate: (d: ReturnType<typeof fullV2> & { phases: Json[]; deliverables: Json[]; expectedMeetings: Json[]; conditionalRules: { when: Json; then: Json[] }[] }) => void): boolean => {
  const d = fullV2() as never as Parameters<typeof mutate>[0];
  mutate(d);
  return MethodDefinitionV2Schema.safeParse(d).success;
};

describe('SM-13 : schéma v2 — membres neufs', () => {
  it('une v1 dont seul `formatVersion` vaut 2 est une v2 valide ; les 19 méthodes fournies aussi', () => {
    expect(MethodDefinitionV2Schema.safeParse({ ...baseV1(), formatVersion: 2 }).success).toBe(true);
    for (const def of [...BUILTIN_METHODS, ...LIBRARY_METHODS]) expect(MethodDefinitionV2Schema.safeParse({ ...def, formatVersion: 2 }).success, def.key).toBe(true);
    expect(MethodDefinitionV2Schema.safeParse(baseV1()).success, 'le schéma v2 ne lit pas une déclarée 1').toBe(false);
  });

  it('chaque membre neuf est accepté seul, et tous ensemble', () => {
    const full = fullV2() as Json & { phases: Json[]; closure: Json };
    expect(MethodDefinitionV2Schema.safeParse(full).success).toBe(true);
    const seuls: [string, (d: Json & { phases: Json[] }) => void][] = [
      ['projectCriticality', (d) => (d.projectCriticality = full.projectCriticality)],
      ['durationUnit work', (d) => (d.durationUnit = 'work')],
      ['durationUnit calendar', (d) => (d.durationUnit = 'calendar')],
      ['deliverableCategories', (d) => (d.deliverableCategories = full.deliverableCategories)],
      ['deliverables', (d) => (d.deliverables = [(full.deliverables as Json[])[1]])],
      ['expectedMeetings', (d) => (d.expectedMeetings = full.expectedMeetings)],
      ['conditionalRules', (d) => (d.conditionalRules = full.conditionalRules)],
      ['color', (d) => (d.phases[0]!.color = 'blue')],
      ['points', (d) => (d.phases[0]!.points = full.phases[0]!.points)],
      ['exit.id', (d) => ((d.phases[0]!.exit as Json).id = 'pt_sortie')],
      ['exit.description', (d) => ((d.phases[0]!.exit as Json).description = 'Texte')],
      ['exit.level', (d) => ((d.phases[0]!.exit as Json).level = 'required')],
      ['exit.appliesByDefault', (d) => ((d.phases[0]!.exit as Json).appliesByDefault = false)],
      ['closure.id', (d) => ((d.closure as Json).id = 'pt_cloture')],
      ['check.id', (d) => (((d.phases[0]!.exit as { checks: Json[] }).checks[0]!).id = 'pre_un')],
      ['tableaux vides', (d) => Object.assign(d, { deliverableCategories: [], deliverables: [], expectedMeetings: [], conditionalRules: [] })],
    ];
    for (const [nom, pose] of seuls) {
      const d = { ...baseV1(), formatVersion: 2 } as unknown as Json & { phases: Json[] };
      pose(d);
      const r = MethodDefinitionV2Schema.safeParse(d);
      expect(r.success, `${nom} : ${r.success ? '' : JSON.stringify(r.error.issues)}`).toBe(true);
    }
  });

  it('objets stricts : une clé de trop est refusée à chaque endroit ; aucune coordonnée ni position admise', () => {
    expect(v2((d) => ((d as Json).cleFuture = 1))).toBe(false);
    expect(v2((d) => ((d.projectCriticality as Json).levels = []))).toBe(false);
    expect(v2((d) => ((d.deliverableCategories as Json[])[0]!.color = 'red'))).toBe(false);
    expect(v2((d) => (d.deliverables[0]!.zz = 1))).toBe(false);
    expect(v2((d) => (d.expectedMeetings[0]!.zz = 1))).toBe(false);
    expect(v2((d) => ((d.conditionalRules[0] as Json).zz = 1))).toBe(false);
    expect(v2((d) => (d.conditionalRules[0]!.then[0]!.zz = 1))).toBe(false);
    expect(v2((d) => ((d.conditionalRules[0]!.then[0]!.target as Json).zz = 1))).toBe(false);
    expect(v2((d) => ((d.phases[0]!.points as Json[])[0]!.zz = 1))).toBe(false);
    for (const cle of ['x', 'y', 'position', 'coordinates', 'layout', 'width']) {
      expect(v2((d) => (d.deliverables[0]![cle] = 10)), cle).toBe(false);
      expect(v2((d) => (d.phases[0]![cle] = 10)), cle).toBe(false);
      expect(v2((d) => ((d.phases[0]!.points as Json[])[0]![cle] = 10)), cle).toBe(false);
      expect(v2((d) => ((d as Json)[cle] = 10)), cle).toBe(false);
    }
  });

  it('document et réunion attendus : `phase` absent refusé, `null` accepté ; `id`, `label`, `typeKey`, `obligation` requis', () => {
    expect(v2((d) => delete d.deliverables[0]!.phase)).toBe(false);
    expect(v2((d) => (d.deliverables[0]!.phase = null))).toBe(true);
    expect(v2((d) => delete d.expectedMeetings[0]!.phase)).toBe(false);
    expect(v2((d) => (d.expectedMeetings[0]!.phase = null))).toBe(true);
    for (const cle of ['id', 'label', 'typeKey', 'obligation']) expect(v2((d) => delete d.deliverables[0]![cle]), cle).toBe(false);
    for (const cle of ['id', 'label', 'obligation']) expect(v2((d) => delete d.expectedMeetings[0]![cle]), cle).toBe(false);
    expect(v2((d) => (d.deliverables[0]!.obligation = 'blocking'))).toBe(false);
    expect(v2((d) => (d.deliverables[0]!.id = 'Pas Une Clé'))).toBe(false);
    expect(v2((d) => (d.deliverables[0]!.id = `d${'a'.repeat(64)}`)), '65 signes').toBe(false);
    expect(v2((d) => (d.deliverables[0]!.id = `d${'a'.repeat(63)}`)), '64 signes').toBe(true);
    expect(v2((d) => (d.deliverables[0]!.label = '  '))).toBe(false);
  });

  it('niveaux (Q-VALIDATIONS) : deux valeurs ; « pour information » refusé à une sortie et à la clôture ; `id`, `label`, `level` requis dans `points[]`', () => {
    expect(v2((d) => ((d.phases[0]!.exit as Json).level = 'info'))).toBe(false);
    expect(v2((d) => ((d.closure as Json).level = 'info'))).toBe(false);
    expect(v2((d) => delete (d.phases[0]!.exit as Json).level)).toBe(true);
    expect(v2((d) => ((d.phases[0]!.points as Json[])[0]!.level = 'blocking'))).toBe(false);
    expect(v2((d) => ((d.phases[0]!.points as Json[])[1]!.level = 'required'))).toBe(true);
    for (const cle of ['id', 'label', 'level', 'checks']) expect(v2((d) => delete (d.phases[0]!.points as Json[])[0]![cle]), cle).toBe(false);
    expect(v2((d) => (d.durationUnit = 'hours'))).toBe(false);
  });

  it('`at_least` et `point` : acceptés dans le « Si » d’une règle de la méthode, refusés dans une transition, un prérequis, un contrôle et une formule', () => {
    const atLeast = { op: 'at_least', field: 'criticite', value: 'elevee' };
    const point = { op: 'point', point: 'pt_revue', is: 'approved' };
    for (const is of ['undecided', 'approved', 'refused', 'derogated']) expect(v2((d) => (d.conditionalRules[0]!.when = { op: 'point', point: 'pt_revue', is }))).toBe(true);
    expect(v2((d) => (d.conditionalRules[0]!.when = { op: 'point', point: 'pt_revue', is: 'approved_with_reservations' }))).toBe(false);
    expect(v2((d) => (d.conditionalRules[0]!.when = { op: 'any', conditions: [atLeast, { op: 'all', conditions: [point, { op: 'in', field: 'criticite', values: ['critique'] }] }] }))).toBe(true);
    expect(v2((d) => (d.conditionalRules[0]!.when = { op: 'linked', typeKey: 'action', via: { link: 'bloque' }, require: 'none' })), '`linked` reste réservé aux transitions').toBe(false);
    for (const c of [atLeast, point]) {
      expect(ConditionSchema.safeParse(c).success, 'condition v1').toBe(false);
      expect(v2((d) => (((d.workflows as Json[])[0]!.transitions as Json[])[0]!.conditions = [c])), 'transition').toBe(false);
      expect(v2((d) => (((d.phases[0]!.exit as { checks: Json[] }).checks[0]!).condition = c)), 'prérequis de sortie').toBe(false);
      expect(v2((d) => ((((d.phases[0]!.points as Json[])[0]!.checks as Json[])[0]!).condition = c)), 'prérequis de point').toBe(false);
      expect(v2((d) => ((((d.objectTypes as Json[])[0]!.rules as Json[])[0]!).condition = c)), 'contrôle').toBe(false);
      expect(v2((d) => (((((d.objectTypes as Json[])[0]!.fields as Json[])[1]!.formula as Json).condition) = c)), 'formule').toBe(false);
    }
  });

  it('effets (ARB-I-07) : les quatre sur un document, une réunion, une question ; sur un point, « est ajouté » et « est retiré » seulement', () => {
    for (const kind of ['deliverable', 'meeting', 'projectField']) {
      for (const effet of ['require', 'make_optional', 'include', 'exclude']) expect(v2((d) => (d.conditionalRules[0]!.then = [{ do: effet, target: { kind, id: 'x' } }])), `${effet} ${kind}`).toBe(true);
    }
    for (const effet of ['include', 'exclude']) expect(v2((d) => (d.conditionalRules[0]!.then = [{ do: effet, target: { kind: 'point', id: 'pt_info' } }]))).toBe(true);
    for (const effet of ['require', 'make_optional']) expect(v2((d) => (d.conditionalRules[0]!.then = [{ do: effet, target: { kind: 'point', id: 'pt_info' } }])), `${effet} sur un point`).toBe(false);
    expect(v2((d) => (d.conditionalRules[0]!.then = [{ do: 'notify', target: { kind: 'deliverable', id: 'x' } }])), 'effet inconnu').toBe(false);
    expect(v2((d) => (d.conditionalRules[0]!.then = [{ do: 'require', target: { kind: 'phase', id: 'cadrage' } }])), 'cible inconnue').toBe(false);
  });

  it('aucune borne de taille dans le schéma : une règle sans effet et une règle à 21 effets sont acceptées, comme 21 points et 101 étapes', () => {
    expect(v2((d) => (d.conditionalRules[0]!.then = []))).toBe(true);
    expect(v2((d) => (d.conditionalRules[0]!.then = Array.from({ length: 21 }, () => ({ do: 'require', target: { kind: 'deliverable', id: 'doc_bilan' } }))))).toBe(true);
    expect(v2((d) => (d.phases[0]!.points = Array.from({ length: 21 }, (_, i) => ({ id: `pt_${i}`, label: `Point ${i}`, level: 'info', checks: [] }))))).toBe(true);
    expect(v2((d) => (d.phases = Array.from({ length: 101 }, (_, i) => ({ key: `e${i}`, label: `Étape ${i}` })) as never))).toBe(true);
  });
});

/* ------------------------------------------------------------------------------------------------ TÉMOIN v1 */

type Cas = [nom: string, entree: unknown];
const mut = (f: (d: any) => void): unknown => {
  const d = baseV1();
  f(d);
  return d;
};

/** Jeu fixe : v1 fautives (clé, libellé, chaque feuille de condition), v1 porteuses d'un membre v2, formats mal formés. */
const CAS_V1: Cas[] = [
  ['clé de sorte invalide', mut((d) => (d.objectTypes[0].key = 'Bad Key'))],
  ['libellé de sorte vide', mut((d) => (d.objectTypes[0].label = '   '))],
  ['libellé d’étape absent', mut((d) => delete d.phases[0].label)],
  ['clé de champ invalide', mut((d) => (d.objectTypes[0].fields[0].key = '9x'))],
  ['clé de méthode invalide', mut((d) => (d.key = 'Méthode'))],
  ['version invalide', mut((d) => (d.version = '1.0'))],
  ['préfixe invalide', mut((d) => (d.objectTypes[0].refPrefix = 'abc'))],
  ['filled : champ invalide', mut((d) => (d.workflows[0].transitions[0].conditions = [{ op: 'filled', field: 'A' }]))],
  ['comparaison sans valeur', mut((d) => (d.workflows[0].transitions[0].conditions = [{ op: 'eq', field: 'charge' }]))],
  ['comparaison à deux cibles', mut((d) => (d.workflows[0].transitions[0].conditions = [{ op: 'eq', field: 'charge', value: 1, otherField: 'double' }]))],
  ['comparaison : valeur objet', mut((d) => (d.objectTypes[0].rules[0].condition = { op: 'gte', field: 'charge', value: { a: 1 } }))],
  ['comparaison entre champs : champ invalide', mut((d) => (d.objectTypes[0].rules[0].condition = { op: 'lt', field: 'charge', otherField: 'Double' }))],
  ['in : valeurs absentes', mut((d) => (d.objectTypes[0].rules[0].condition = { op: 'in', field: 'charge' }))],
  ['in : clé de trop', mut((d) => (d.objectTypes[0].rules[0].condition = { op: 'in', field: 'charge', values: [1], zz: 1 }))],
  ['op inconnu', mut((d) => (d.objectTypes[0].rules[0].condition = { op: 'matches', field: 'charge', value: 'x' }))],
  ['all vide', mut((d) => (d.phases[0].exit.checks[0].condition = { op: 'all', conditions: [] }))],
  ['not sans condition', mut((d) => (d.phases[0].exit.checks[0].condition = { op: 'not' }))],
  ['filled imbriqué fautif', mut((d) => (d.phases[0].exit.checks[0].condition = { op: 'any', conditions: [{ op: 'not', condition: { op: 'filled', field: 'x', zz: 1 } }] }))],
  ['linked : exigence inconnue', mut((d) => (d.workflows[0].transitions[0].conditions = [{ op: 'linked', typeKey: 'action', via: { link: 'bloque' }, require: 'some' }]))],
  ['formule : condition fautive', mut((d) => (d.objectTypes[0].fields[1].formula.condition = { op: 'filled' }))],
  ['at_least dans une transition', mut((d) => (d.workflows[0].transitions[0].conditions = [{ op: 'at_least', field: 'criticite', value: 'elevee' }]))],
  ['point dans un prérequis', mut((d) => (d.phases[0].exit.checks[0].condition = { op: 'point', point: 'pt', is: 'approved' }))],
  ['min sur un prérequis all_items', mut((d) => (d.phases[0].exit.checks[0].min = 1))],
  ['prérequis : sorte inconnue', mut((d) => (d.phases[0].exit.checks[0].kind = 'some_items'))],
  ['clé inconnue à la racine', mut((d) => (d.cleFuture = 1))],
  ['clé inconnue dans une étape', mut((d) => (d.phases[1].cleFuture = 1))],
  ['v1 + deliverables vide', mut((d) => (d.deliverables = []))],
  ['v1 + durationUnit', mut((d) => (d.durationUnit = 'work'))],
  ['v1 + points', mut((d) => (d.phases[0].points = []))],
  ['v1 + couleur d’étape', mut((d) => (d.phases[0].color = 'blue'))],
  ['v1 + level de sortie', mut((d) => (d.phases[0].exit.level = 'required'))],
  ['v1 + id de prérequis', mut((d) => (d.phases[0].exit.checks[0].id = 'pre_un'))],
  ['v1 + id de clôture', mut((d) => (d.closure.id = 'pt_cloture'))],
  ['formatVersion absent', mut((d) => delete d.formatVersion)],
  ['formatVersion 0', mut((d) => (d.formatVersion = 0))],
  ['formatVersion -1', mut((d) => (d.formatVersion = -1))],
  ['formatVersion 1.5', mut((d) => (d.formatVersion = 1.5))],
  ['formatVersion « 2 »', mut((d) => (d.formatVersion = '2'))],
  ['formatVersion « 3 »', mut((d) => (d.formatVersion = '3'))],
  ['formatVersion 2', mut((d) => (d.formatVersion = 2))],
  ['formatVersion 3', mut((d) => (d.formatVersion = 3))],
  ['formatVersion 99', mut((d) => (d.formatVersion = 99))],
  ['autre format', mut((d) => (d.format = 'x'))],
  ['autre format, version 3', mut((d) => Object.assign(d, { format: 'autre/chose', formatVersion: 3 }))],
  ['étapes texte', mut((d) => (d.phases = 'a'))],
  ['étapes [null]', mut((d) => (d.phases = [null]))],
  ['null', null],
  ['tableau', [baseV1()]],
  ['texte', 'méthode'],
  ['nombre', 3],
  ['objet vide', {}],
];

/** Problèmes rendus par le schéma v1 : chemin, code, message (dans l'ordre rendu). */
function problemesV1(entree: unknown): [string, string, string][] {
  const r = MethodDefinitionSchema.safeParse(entree);
  return r.success ? [] : r.error.issues.map((i) => [i.path.map(String).join('.'), i.code, i.message]);
}

/** Relevée à `50a47bfe`, avant ce lot. Ne jamais régénérer : un écart est un changement de comportement de la v1. */
const REFERENCE_V1: Record<string, [string, string, string][]> = {
  "clé de sorte invalide": [["objectTypes.0.key","invalid_format","Clé invalide : minuscules, chiffres et « _ », commençant par une lettre."]],
  "libellé de sorte vide": [["objectTypes.0.label","too_small","Libellé obligatoire."]],
  "libellé d’étape absent": [["phases.0.label","invalid_type","Invalid input: expected string, received undefined"]],
  "clé de champ invalide": [["objectTypes.0.fields.0.key","invalid_format","Clé invalide : minuscules, chiffres et « _ », commençant par une lettre."]],
  "clé de méthode invalide": [["key","invalid_format","Clé de méthode invalide."]],
  "version invalide": [["version","invalid_format","Version attendue au format MAJEUR.MINEUR.CORRECTIF."]],
  "préfixe invalide": [["objectTypes.0.refPrefix","invalid_format","Préfixe : 1 à 6 majuscules/chiffres, commençant par une lettre."]],
  "filled : champ invalide": [["workflows.0.transitions.0.conditions.0.field","invalid_format","Invalid string: must match pattern /^[a-z][a-z0-9_]*$/"]],
  "comparaison sans valeur": [["workflows.0.transitions.0.conditions.0","invalid_union","Invalid input"]],
  "comparaison à deux cibles": [["workflows.0.transitions.0.conditions.0","invalid_union","Invalid input"]],
  "comparaison : valeur objet": [["objectTypes.0.rules.0.condition","invalid_union","Invalid input"]],
  "comparaison entre champs : champ invalide": [["objectTypes.0.rules.0.condition.otherField","invalid_format","Invalid string: must match pattern /^[a-z][a-z0-9_]*$/"]],
  "in : valeurs absentes": [["objectTypes.0.rules.0.condition","invalid_union","Invalid input"]],
  "in : clé de trop": [["objectTypes.0.rules.0.condition","unrecognized_keys","Unrecognized key: \"zz\""]],
  "op inconnu": [["objectTypes.0.rules.0.condition","invalid_union","Invalid input"]],
  "all vide": [["phases.0.exit.checks.0.condition.conditions","too_small","Too small: expected array to have >=1 items"]],
  "not sans condition": [["phases.0.exit.checks.0","invalid_union","Invalid input"]],
  "filled imbriqué fautif": [["phases.0.exit.checks.0.condition.conditions.0.condition","unrecognized_keys","Unrecognized key: \"zz\""]],
  "linked : exigence inconnue": [["workflows.0.transitions.0.conditions.0","invalid_union","Invalid input"]],
  "formule : condition fautive": [["objectTypes.0.fields.1.formula","invalid_union","Invalid input"]],
  "at_least dans une transition": [["workflows.0.transitions.0.conditions.0","invalid_union","Invalid input"]],
  "point dans un prérequis": [["phases.0.exit.checks.0","invalid_union","Invalid input"]],
  "min sur un prérequis all_items": [["phases.0.exit.checks.0","unrecognized_keys","Unrecognized key: \"min\""]],
  "prérequis : sorte inconnue": [["phases.0.exit.checks.0","invalid_union","Invalid input"]],
  "clé inconnue à la racine": [["","unrecognized_keys","Unrecognized key: \"cleFuture\""]],
  "clé inconnue dans une étape": [["phases.1","unrecognized_keys","Unrecognized key: \"cleFuture\""]],
  "v1 + deliverables vide": [["","unrecognized_keys","Unrecognized key: \"deliverables\""]],
  "v1 + durationUnit": [["","unrecognized_keys","Unrecognized key: \"durationUnit\""]],
  "v1 + points": [["phases.0","unrecognized_keys","Unrecognized key: \"points\""]],
  "v1 + couleur d’étape": [["phases.0","unrecognized_keys","Unrecognized key: \"color\""]],
  "v1 + level de sortie": [["phases.0.exit","unrecognized_keys","Unrecognized key: \"level\""]],
  "v1 + id de prérequis": [["phases.0.exit.checks.0","unrecognized_keys","Unrecognized key: \"id\""]],
  "v1 + id de clôture": [["closure","unrecognized_keys","Unrecognized key: \"id\""]],
  "formatVersion absent": [["formatVersion","invalid_value","Invalid input: expected 1"]],
  "formatVersion 0": [["formatVersion","invalid_value","Invalid input: expected 1"]],
  "formatVersion -1": [["formatVersion","invalid_value","Invalid input: expected 1"]],
  "formatVersion 1.5": [["formatVersion","invalid_value","Invalid input: expected 1"]],
  "formatVersion « 2 »": [["formatVersion","invalid_value","Invalid input: expected 1"]],
  "formatVersion « 3 »": [["formatVersion","invalid_value","Invalid input: expected 1"]],
  "formatVersion 2": [["formatVersion","invalid_value","Invalid input: expected 1"]],
  "formatVersion 3": [["formatVersion","invalid_value","Invalid input: expected 1"]],
  "formatVersion 99": [["formatVersion","invalid_value","Invalid input: expected 1"]],
  "autre format": [["format","invalid_value","Invalid input: expected \"project-os/method\""]],
  "autre format, version 3": [["format","invalid_value","Invalid input: expected \"project-os/method\""],["formatVersion","invalid_value","Invalid input: expected 1"]],
  "étapes texte": [["phases","invalid_type","Invalid input: expected array, received string"]],
  "étapes [null]": [["phases.0","invalid_type","Invalid input: expected object, received null"]],
  "null": [["","invalid_type","Invalid input: expected object, received null"]],
  "tableau": [["","invalid_type","Invalid input: expected object, received array"]],
  "texte": [["","invalid_type","Invalid input: expected object, received string"]],
  "nombre": [["","invalid_type","Invalid input: expected object, received number"]],
  "objet vide": [["format","invalid_value","Invalid input: expected \"project-os/method\""],["formatVersion","invalid_value","Invalid input: expected 1"],["key","invalid_type","Invalid input: expected string, received undefined"],["version","invalid_type","Invalid input: expected string, received undefined"],["name","invalid_type","Invalid input: expected string, received undefined"],["description","invalid_type","Invalid input: expected string, received undefined"],["projectFields","invalid_type","Invalid input: expected array, received undefined"],["objectTypes","invalid_type","Invalid input: expected array, received undefined"],["workflows","invalid_type","Invalid input: expected array, received undefined"],["phases","invalid_type","Invalid input: expected array, received undefined"],["views","invalid_type","Invalid input: expected array, received undefined"]],
};

describe('SM-13 : TÉMOIN — le schéma v1 juge comme avant ce lot (référence figée)', () => {
  it('les 26 méthodes fournies : acceptées, rendues à l’identique', () => {
    // Témoin du schéma v1 : les 2.0.0 (SM-31, SM-32) sont au format 2 et jugées par le schéma v2 (essais sm31-*).
    const toutes = [...BUILTIN_METHODS, ...LIBRARY_METHODS.filter((d) => d.formatVersion === 1)];
    expect(toutes).toHaveLength(60); // + Tableau libre 1.3.0 (D-1231) ; + phases 1.17.0 et Agile itératif 1.7.0 (D-870, D-871) ; + Agile itératif 1.6.0 et Hybride 1.6.0 (D-803) ; + simple 1.17.0 et phases 1.15.0 (revue du 28/12) ; + Scrum 2.5.0, Agile itératif 1.5.0 et Hybride 1.5.0 (D-709) ; + builtin.simple 1.16.0 et builtin.phases 1.14.0 (D-674) ; + builtin.simple 1.15.0 et builtin.phases 1.13.0 (mots-finaux) ; + agile 1.4.0, hybride 1.4.0 et builtin.blank 1.2.0 (suite de STU-08) ; + builtin.phases 1.12.0 (STU-08) ; + builtin.simple 1.14.0 (STU-08) ; + builtin.simple 1.13.0 et builtin.phases 1.11.0 (S6, D-443) ; + builtin.simple 1.12.0 et builtin.phases 1.10.0 (D-393) ; + builtin.simple 1.11.0 et builtin.phases 1.9.0 (D-386) ; 23 + agile 1.3.0, hybride 1.3.0 et builtin.phases 1.4.0, + builtin.simple 1.7.0 et builtin.phases 1.5.0 (audit du 2026-12-11), + builtin.simple 1.8.0 et builtin.phases 1.6.0 (D-335), + builtin.simple 1.9.0 et builtin.phases 1.7.0 (D-352), + builtin.simple 1.10.0 et builtin.phases 1.8.0 (D-362) (format 1, D-294, tranche CH-RD-M)
    for (const def of toutes) {
      const r = MethodDefinitionSchema.safeParse(def);
      expect(r.success, def.key).toBe(true);
      if (r.success) expect(r.data).toEqual(def);
    }
    expect(MethodDefinitionSchema.safeParse(baseV1()).success).toBe(true);
  });

  it(`le jeu fixe de ${CAS_V1.length} entrées fautives : mêmes problèmes, mêmes chemins, mêmes messages`, () => {
    expect(Object.keys(REFERENCE_V1).sort()).toEqual(CAS_V1.map(([n]) => n).sort());
    for (const [nom, entree] of CAS_V1) expect(problemesV1(entree), nom).toEqual(REFERENCE_V1[nom]);
  });

  it('chaque entrée du jeu est refusée par le schéma v1 (aucune référence vide)', () => {
    for (const [nom] of CAS_V1) expect(REFERENCE_V1[nom]!.length, nom).toBeGreaterThan(0);
  });
});
