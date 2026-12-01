/**
 * EQUIPE-DROITS, S2a, point 1 — rubriques et classement (D-275, D-276 ; conception
 * `docs/conception/droits-simples-2026-12-01.md` § 0, § 2.1, § 2.3). Noyau pur : rien n'est branché.
 *
 * 1. Neuf rubriques et leurs libellés ; les seize lignes de G0 regroupées ; un type, une rubrique.
 * 2. Chaque capacité du catalogue est classée dans une rubrique ou dite « hors rubriques » : aucune n'est oubliée. Les totaux
 *    ne sont pas figés (une méthode ajoutée par un autre chantier suit la procédure G1a-D1) : ils sont écrits à la console.
 */
import { describe, expect, it } from 'vitest';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { ACCESS_GRID_LINES, ACCESS_RUBRICS, type AccessRubricKey } from '../../src/core/contracts/api/access';
import {
  PROFILE_ASSISTANT_HISTORY_READS,
  PROFILE_ELEMENT_RUBRICS,
  PROFILE_RIGHT_LABELS,
  PROFILE_RUBRIC_LABELS,
  PROFILE_RUBRIC_OF_GRID_LINE,
  PROFILE_WHOLE_PROJECT_METHODS,
  SHARING_METHODS,
  buildRules,
  gridPlaceOf,
  profilePlaceOf,
  profileRubricOfTraits,
  type ProfilePlace,
} from '../../src/core/access';

const RULES = buildRules(API_MODULE_PARAMS);
const placeOf = (method: string): ProfilePlace => profilePlaceOf(method, RULES.get(method));

describe('S2a, point 1 : neuf rubriques', () => {
  it('libellés du § 0, dans l’ordre du contrat ; trois droits nommés', () => {
    expect(ACCESS_RUBRICS.map((r) => PROFILE_RUBRIC_LABELS[r].label)).toEqual(['Projet et étapes', 'Tâches', 'Risques', 'Décisions', 'Budget', 'Temps', 'Réunions', 'Documents', 'Autres éléments']);
    for (const r of ACCESS_RUBRICS) expect(PROFILE_RUBRIC_LABELS[r].summary.length, r).toBeGreaterThan(10);
    expect(PROFILE_RIGHT_LABELS).toEqual({ read: 'Lecture', edit: 'Modification', delete: 'Suppression' });
  });

  it('les seize lignes de G0 : treize regroupées en neuf rubriques, trois sans case (historique, import, ia)', () => {
    expect(PROFILE_RUBRIC_OF_GRID_LINE).toEqual({
      projet: 'pilotage', phases: 'pilotage', actions: 'taches', risques: 'risques', decisions: 'decisions', changements: 'decisions', budget: 'budget', temps: 'temps',
      reunions: 'reunions', enregistrements: 'reunions', documents: 'documents', livrables: 'documents', autres: 'autres',
    });
    const without = ACCESS_GRID_LINES.map((l) => l.key).filter((k) => !(k in PROFILE_RUBRIC_OF_GRID_LINE));
    expect(without).toEqual(['historique', 'import', 'ia']);
    expect(new Set(Object.values(PROFILE_RUBRIC_OF_GRID_LINE))).toEqual(new Set(ACCESS_RUBRICS));
  });

  it('rubriques d’éléments : les huit sauf Temps', () => {
    expect(PROFILE_ELEMENT_RUBRICS).toEqual(['pilotage', 'taches', 'risques', 'decisions', 'budget', 'reunions', 'documents', 'autres']);
  });

  it('un type, une rubrique : celle de sa ligne G0 ; sans trait connu, « Autres éléments »', () => {
    const expected: [string[], AccessRubricKey][] = [
      [['milestone'], 'pilotage'], [['action'], 'taches'], [['risk'], 'risques'], [['decision'], 'decisions'], [['change'], 'decisions'], [['cost'], 'budget'],
      [['meeting'], 'reunions'], [['document'], 'documents'], [['deliverable'], 'documents'], [[], 'autres'], [['inconnu'], 'autres'],
      // Ordre de `gridLineOfTraits`, inchangé : réunions, documents, décisions, actions…
      [['action', 'meeting'], 'reunions'], [['risk', 'action'], 'taches'], [['cost', 'document'], 'documents'],
    ];
    for (const [traits, rubric] of expected) expect(profileRubricOfTraits(traits), traits.join('+')).toBe(rubric);
  });
});

describe('S2a, point 1 : classement de chaque capacité du catalogue', () => {
  it('aucune capacité oubliée : chacune a une place, jamais « non classée »', () => {
    const unclassified = [...RULES.keys()].filter((m) => placeOf(m).kind === 'unclassified');
    expect(unclassified, 'méthode sans place : lui donner sa place dans GRID_CAPABILITY_PLACES (procédure G1a-D1), puis relire profiles.ts').toEqual([]);
    expect(RULES.size).toBeGreaterThan(600);
  });

  it('administration, toujours permises, liste des accès : hors rubriques, par règle', () => {
    for (const rule of RULES.values()) {
      const place = placeOf(rule.method);
      if (rule.status === 'always') expect(place, rule.method).toEqual({ kind: 'outside', reason: 'toujours-permise' });
      else if (rule.nature === 'admin') expect(place, rule.method).toEqual({ kind: 'outside', reason: 'administration' });
    }
    for (const m of SHARING_METHODS) expect(placeOf(m), m).toEqual({ kind: 'outside', reason: 'administration' });
  });

  it('les neuf gestes sur le projet entier : hors rubriques (propriétaire et administrateur seulement)', () => {
    expect([...PROFILE_WHOLE_PROJECT_METHODS].sort()).toEqual([
      'projects.archive', 'projects.close', 'projects.delete', 'projects.migrate', 'projects.reopen', 'projects.resolveLeftBehind', 'projects.restore', 'projects.revertMigration',
      'projects.unarchive',
    ]);
    for (const m of PROFILE_WHOLE_PROJECT_METHODS) {
      expect(RULES.get(m)?.nature, m).toBe('write');
      expect(placeOf(m), m).toEqual({ kind: 'outside', reason: 'projet-entier' });
    }
  });

  it('lectures : toutes dans la Lecture, sauf la liste des personnes et les sept lectures de l’assistant (cas 1)', () => {
    const notRead = [...RULES.values()].filter((r) => r.nature === 'read' && r.status !== 'always' && placeOf(r.method).kind !== 'read').map((r) => r.method).sort();
    expect(notRead).toEqual([
      'assistantFill.marks', 'assistantFill.preview', 'assistantSettings.dataClasses', 'people.list', 'providers.askPreview', 'providers.askRuns', 'providers.preview', 'providers.runs',
    ]);
    expect(placeOf('people.list')).toEqual({ kind: 'people-names' });
    // Aperçus : avec l'écriture qu'ils préparent (§ 2.6 i).
    expect(placeOf('providers.preview')).toEqual({ kind: 'all-elements' });
    expect(placeOf('providers.askPreview')).toEqual({ kind: 'all-elements' });
    expect(placeOf('assistantFill.preview')).toEqual({ kind: 'element' });
    // Historique et réglage : non tranchés par la conception pour un compte en Modification — refusés (choix à confirmer).
    expect([...PROFILE_ASSISTANT_HISTORY_READS].sort()).toEqual(['assistantFill.marks', 'assistantSettings.dataClasses', 'providers.askRuns', 'providers.runs']);
    for (const m of PROFILE_ASSISTANT_HISTORY_READS) expect(placeOf(m), m).toEqual({ kind: 'outside', reason: 'a-confirmer' });
    // Les quatre lectures des fournisseurs gardées par l'Observateur restent dans la Lecture.
    for (const m of ['providers.catalog', 'providers.list', 'providers.get', 'providers.localEngine']) expect(placeOf(m), m).toEqual({ kind: 'read' });
  });

  it('écritures : la place suit celle de G1a et les lignes regroupées du § 2.1', () => {
    const cases: [string, ProfilePlace][] = [
      // Projet et étapes : places projet:edit, phases:edit, phases:validate.
      ['projects.update', { kind: 'rubric', rubric: 'pilotage', line: 'projet' }],
      ['survey.create', { kind: 'rubric', rubric: 'pilotage', line: 'projet' }],
      // S2c-1 : attente changée. Avant : `survey.answer` en « Projet et étapes ». Depuis S2c-1 : « à confirmer » (remplace une réponse sans retour).
      ['survey.answer', { kind: 'outside', reason: 'a-confirmer' }],
      ['phases.plan', { kind: 'rubric', rubric: 'pilotage', line: 'phases' }],
      ['phases.decide', { kind: 'rubric', rubric: 'pilotage', line: 'phases' }],
      // Temps, Réunions (enregistrements compris), Documents (visa compris).
      ['timesheets.setFor', { kind: 'rubric', rubric: 'temps', line: 'temps' }],
      ['timesheets.approve', { kind: 'rubric', rubric: 'temps', line: 'temps' }],
      ['meetings.schedule', { kind: 'rubric', rubric: 'reunions', line: 'reunions' }],
      ['meetings.publishMinutes', { kind: 'rubric', rubric: 'reunions', line: 'reunions' }],
      ['recordings.startCapture', { kind: 'rubric', rubric: 'reunions', line: 'enregistrements' }],
      ['documents.importFile', { kind: 'rubric', rubric: 'documents', line: 'documents' }],
      ['docReview.giveVisa', { kind: 'rubric', rubric: 'documents', line: 'documents' }],
      // Gestes sur un élément : rubrique du type de l'élément (règle 2) ; proposition, remplissage par l'assistant (§ 2.6 i).
      ['items.update', { kind: 'element' }],
      ['items.delete', { kind: 'element' }],
      ['comment.add', { kind: 'element' }],
      ['proposals.create', { kind: 'element' }],
      ['proposals.accept', { kind: 'element' }],
      ['assistantFill.fill', { kind: 'element' }],
      ['assistantFill.undo', { kind: 'element' }],
      // Gestes sans type, liens (règle provisoire), import, assistant sur le projet : toutes les rubriques d'éléments.
      ['board.moveAllCards', { kind: 'all-elements' }],
      ['board.archiveCards', { kind: 'all-elements' }],
      ['label.create', { kind: 'all-elements' }],
      ['rule.begin', { kind: 'all-elements' }],
      ['links.create', { kind: 'all-elements' }],
      ['links.delete', { kind: 'all-elements' }],
      ['imports.execute', { kind: 'all-elements' }],
      ['imports.revert', { kind: 'all-elements' }],
      ['connectors.archive', { kind: 'all-elements' }],
      ['providers.run', { kind: 'all-elements' }],
      ['providers.ask', { kind: 'all-elements' }],
      ['recordings.extractActions', { kind: 'all-elements' }],
      ['recordingShares.publishProposals', { kind: 'all-elements' }],
      // Hors rubriques (§ 2.3).
      ['timesheets.set', { kind: 'own-time' }],
      ['timesheets.setRemaining', { kind: 'own-time' }],
      ['people.add', { kind: 'people-list' }],
      // S2b, point 2 : fusionner efface une personne — même place que `people.remove` (avant : `people-list`).
      ['people.merge', { kind: 'workspace' }],
      ['people.remove', { kind: 'workspace' }],
      ['methods.createDraft', { kind: 'workspace' }],
      ['documents.updateTemplate', { kind: 'workspace' }],
      ['portfolio.saveCriterion', { kind: 'workspace' }],
      ['packs.import', { kind: 'workspace' }],
      ['boardmodel.archive', { kind: 'workspace' }],
      ['projects.create', { kind: 'outside', reason: 'tout-compte' }],
      // Non tranchés par la conception : refusés (choix à confirmer par la coordination).
      ['connectors.m365Connect', { kind: 'outside', reason: 'a-confirmer' }],
      ['portfolio.setScore', { kind: 'outside', reason: 'a-confirmer' }],
      ['resources.setRate', { kind: 'outside', reason: 'a-confirmer' }],
      ['extensions.run', { kind: 'outside', reason: 'a-confirmer' }],
      ['documents.setFolder', { kind: 'outside', reason: 'a-confirmer' }],
    ];
    for (const [method, place] of cases) {
      expect(RULES.has(method), `${method} au catalogue`).toBe(true);
      expect(placeOf(method), method).toEqual(place);
    }
  });

  it('une écriture classée dans une rubrique vient toujours d’une place de G1a sur une ligne de cette rubrique', () => {
    for (const rule of RULES.values()) {
      const place = placeOf(rule.method);
      if (place.kind !== 'rubric') continue;
      expect(rule.nature, rule.method).toBe('write');
      expect(gridPlaceOf(rule.method, rule)?.startsWith(`${place.line}:`), rule.method).toBe(true);
      expect(PROFILE_RUBRIC_OF_GRID_LINE[place.line], rule.method).toBe(place.rubric);
    }
  });

  it('méthode inconnue du catalogue ou sous la règle par défaut : hors rubriques, jamais accordée', () => {
    expect(profilePlaceOf('inconnue.methode', undefined)).toEqual({ kind: 'outside', reason: 'a-confirmer' });
    expect(profilePlaceOf('inconnue.methode', { nature: 'write', group: 'default', target: { kind: 'workspace' } })).toEqual({ kind: 'outside', reason: 'a-confirmer' });
    // Écriture nouvelle à cible projet, sans place dans G1a : « non classée », l'essai d'exhaustivité la nomme.
    expect(profilePlaceOf('inconnue.methode', { nature: 'write', group: 'items', target: { kind: 'project', param: 'projectId' } })).toEqual({ kind: 'unclassified' });
  });

  it('totaux à la tête (écrits, non figés)', () => {
    const counts = new Map<string, number>();
    for (const rule of RULES.values()) {
      const p = placeOf(rule.method);
      const key = p.kind === 'rubric' ? `rubrique ${p.rubric}` : p.kind === 'outside' ? `hors rubriques (${p.reason})` : p.kind;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const lines = [...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, n]) => `${k} : ${n}`);
    console.info(`S2a classement — ${RULES.size} capacités\n${lines.join('\n')}`);
    expect([...counts.values()].reduce((a, b) => a + b, 0)).toBe(RULES.size);
  });
});
