/**
 * SM-25 — noyau de l’assistant « Créer ma méthode » en 7 pages (`core/studio/wizard-model.ts`) : réponses → définition de méthode.
 * Critères (1) Test A (5 étapes, 2 validations, 3 documents), (4) sans objet neuf : v1. La définition passe `validateMethodDraft`
 * (le juge de `methods.validate`) sans problème. Aucun écran, aucun client.
 */
import { describe, expect, it } from 'vitest';
import { validateMethodDraft } from '../../src/core/domain/method-validation';
import { ruleProblems } from '../../src/core/studio/rule-editing';
import {
  availableRuleTemplates,
  buildWizardDefinition,
  emptyWizardAnswers,
  validateWizard,
  wizardLevels,
  wizardSteps,
  type WizardAnswers,
} from '../../src/core/studio/wizard-model';

const ETAPES = 'Demande\nÉtude\nRéalisation\nRecette\nBilan';

/** Test A du parcours (STUDIO_PARCOURS § 5) : 5 étapes, 2 points, 3 documents obligatoires. */
function testA(): WizardAnswers {
  return {
    ...emptyWizardAnswers(),
    name: 'Méthode Atelier',
    stepsText: ETAPES,
    validations: { 1: 'Validation de l’étude', 3: 'Recette prononcée' },
    documents: [
      { label: 'Dossier d’étude', step: 1, required: true },
      { label: 'Procès-verbal de recette', step: 3, required: true },
      { label: 'Bilan du projet', step: 4, required: true },
    ],
  };
}
const issuesOf = (a: WizardAnswers) => validateWizard(a).map((i) => i.message);

describe('SM-25 (1) — Test A : 5 étapes, 2 validations, 3 documents', () => {
  it('rend les 5 étapes dans l’ordre, 2 points sur Étude et Recette, 3 documents obligatoires rattachés', () => {
    const def = buildWizardDefinition(testA());
    expect(def.phases.map((p) => p.label)).toEqual(['Demande', 'Étude', 'Réalisation', 'Recette', 'Bilan']);
    const points = def.phases.flatMap((p) => (p.points ?? []).map((pt) => ({ step: p.label, label: pt.label, level: pt.level })));
    expect(points).toEqual([
      { step: 'Étude', label: 'Validation de l’étude', level: 'required' },
      { step: 'Recette', label: 'Recette prononcée', level: 'required' },
    ]);
    const idOf = (label: string) => def.phases.flatMap((p) => p.points ?? []).find((p) => p.label === label)!.id;
    const docs = (def.deliverables ?? []).map((d) => ({ label: d.label, step: def.phases.find((p) => p.key === d.phase)?.label, obligation: d.obligation, point: d.point }));
    expect(docs).toEqual([
      { label: 'Dossier d’étude', step: 'Étude', obligation: 'required', point: idOf('Validation de l’étude') },
      { label: 'Procès-verbal de recette', step: 'Recette', obligation: 'required', point: idOf('Recette prononcée') },
      { label: 'Bilan du projet', step: 'Bilan', obligation: 'required', point: undefined },
    ]);
  });

  it('passe le juge de `methods.validate` sans aucun problème, en format 2', () => {
    const def = buildWizardDefinition(testA());
    const v = validateMethodDraft(def);
    expect(v.issues, JSON.stringify(v.issues)).toEqual([]);
    expect(v.ok).toBe(true);
    expect(def.formatVersion).toBe(2);
  });

  it('les identifiants des points et des documents sont neufs, jamais tirés d’un libellé', () => {
    const def = buildWizardDefinition(testA());
    const ids = [...(def.deliverables ?? []).map((d) => d.id), ...def.phases.flatMap((p) => (p.points ?? []).map((pt) => pt.id))];
    expect(new Set(ids).size).toBe(5);
    for (const id of ids) expect(id).not.toMatch(/etude|recette|bilan|dossier/i);
  });
});

describe('SM-25 (4) — sans objet neuf, une définition v1', () => {
  it('nom seul : v1, aucune étape, aucun membre du format 2', () => {
    const def = buildWizardDefinition({ ...emptyWizardAnswers(), name: 'Simple' });
    expect(def.formatVersion).toBe(1);
    expect(def.phases).toEqual([]);
    for (const k of ['deliverables', 'expectedMeetings', 'conditionalRules', 'projectCriticality', 'deliverableCategories']) expect(def, k).not.toHaveProperty(k);
    expect(validateMethodDraft(def).ok).toBe(true);
  });

  it('nom et étapes seulement : toujours v1 (une étape n’est pas un objet neuf)', () => {
    const def = buildWizardDefinition({ ...emptyWizardAnswers(), name: 'Étapes', stepsText: ETAPES });
    expect(def.formatVersion).toBe(1);
    expect(def.phases).toHaveLength(5);
    for (const p of def.phases) expect(p).not.toHaveProperty('points');
    expect(validateMethodDraft(def).ok).toBe(true);
  });

  it('une validation, un document ou une réunion fait passer en format 2', () => {
    const base = { ...emptyWizardAnswers(), name: 'M', stepsText: 'A\nB' };
    expect(buildWizardDefinition({ ...base, validations: { 0: 'Valider A' } }).formatVersion).toBe(2);
    expect(buildWizardDefinition({ ...base, documents: [{ label: 'D', step: 0, required: false }] }).formatVersion).toBe(2);
    expect(buildWizardDefinition({ ...base, meetings: [{ label: 'R', step: 1, required: false }] }).formatVersion).toBe(2);
  });
});

describe('SM-25 — étapes : refus et bornes (ARB-I-19)', () => {
  it('deux étapes du même nom, casse et accents ignorés', () => {
    expect(issuesOf({ ...emptyWizardAnswers(), name: 'M', stepsText: 'Étude\nRéalisation\nétude' })).toContain('Deux étapes portent le même nom : « Étude ».');
  });
  it('101 étapes : « 100 étapes au plus. » ; 100 passent', () => {
    const lines = (n: number) => Array.from({ length: n }, (_, i) => `Étape ${i + 1}`).join('\n');
    expect(issuesOf({ ...emptyWizardAnswers(), name: 'M', stepsText: lines(101) })).toContain('100 étapes au plus.');
    expect(issuesOf({ ...emptyWizardAnswers(), name: 'M', stepsText: lines(100) })).toEqual([]);
  });
  it('les lignes vides sont ignorées ; les espaces sont retirés', () => {
    expect(wizardSteps({ ...emptyWizardAnswers(), stepsText: '  Demande \n\n\n Étude\n' })).toEqual(['Demande', 'Étude']);
  });
  it('un nom vide est refusé ; un « À quels projets » de plus de 500 signes aussi', () => {
    expect(issuesOf(emptyWizardAnswers())).toContain('Donnez un nom à votre méthode.');
    expect(issuesOf({ ...emptyWizardAnswers(), name: 'M', appliesTo: 'x'.repeat(501) }).join(' ')).toContain('500');
  });
  it('un document ou un point sur une étape qui n’existe plus est refusé', () => {
    const a = { ...emptyWizardAnswers(), name: 'M', stepsText: 'A', documents: [{ label: 'D', step: 3, required: false }] };
    expect(validateWizard(a).some((i) => i.path === 'documents')).toBe(true);
  });
});

describe('SM-25 — réunions attendues', () => {
  it('une réunion obligatoire sur une étape : sorte « réunion » fournie, réunion attendue rattachée à son point', () => {
    const a = { ...emptyWizardAnswers(), name: 'M', stepsText: 'Lancement\nBilan', validations: { 1: 'Bilan validé' }, meetings: [{ label: 'Réunion de bilan', step: 1, required: true }] };
    const def = buildWizardDefinition(a);
    expect(def.expectedMeetings).toHaveLength(1);
    expect(def.expectedMeetings![0]).toMatchObject({ label: 'Réunion de bilan', obligation: 'required', phase: def.phases[1]!.key, point: def.phases[1]!.points![0]!.id });
    expect(validateMethodDraft(def).issues).toEqual([]);
  });
  it('un document « à la fin du projet » (sans étape) est permis', () => {
    const def = buildWizardDefinition({ ...emptyWizardAnswers(), name: 'M', stepsText: 'A', documents: [{ label: 'Archive', step: null, required: false }] });
    expect(def.deliverables![0]!.phase).toBeNull();
    expect(validateMethodDraft(def).issues).toEqual([]);
  });
});

describe('SM-25 — niveaux (criticité, SM-15)', () => {
  it('des niveaux créent une question « Criticité » en liste, désignée comme criticité, du plus bas au plus haut', () => {
    const def = buildWizardDefinition({ ...emptyWizardAnswers(), name: 'M', levelsText: 'Faible\nMoyenne\nÉlevée' });
    const field = def.projectFields.find((f) => f.key === def.projectCriticality?.field)!;
    expect(field.type).toBe('enum');
    expect(field.label).toBe('Criticité');
    expect((field.options ?? []).map((o) => o.label)).toEqual(['Faible', 'Moyenne', 'Élevée']);
    expect(validateMethodDraft(def).issues).toEqual([]);
  });
  it('aucun niveau : pas de criticité ; un seul niveau est refusé ; doublon refusé', () => {
    expect(buildWizardDefinition({ ...emptyWizardAnswers(), name: 'M' })).not.toHaveProperty('projectCriticality');
    expect(issuesOf({ ...emptyWizardAnswers(), name: 'M', levelsText: 'Seul' })).toContain('Écrivez au moins deux niveaux, ou aucun.');
    expect(issuesOf({ ...emptyWizardAnswers(), name: 'M', levelsText: 'Haut\nhaut' })).toContain('Deux niveaux portent le même nom : « Haut ».');
    expect(wizardLevels({ ...emptyWizardAnswers(), levelsText: ' a \n\n b' })).toEqual(['a', 'b']);
  });
});

describe('SM-25 — règles de la méthode par modèles (SM-22)', () => {
  const base = (): WizardAnswers => ({
    ...testA(),
    levelsText: 'Faible\nMoyenne\nÉlevée',
    meetings: [{ label: 'Réunion de bilan', step: 4, required: false }],
  });
  it('seuls sont offerts les modèles dont la méthode a la matière ; les autres disent pourquoi', () => {
    const none = availableRuleTemplates({ ...emptyWizardAnswers(), name: 'M' });
    expect(none.every((t) => !t.available && t.why !== '')).toBe(true);
    const some = Object.fromEntries(availableRuleTemplates(base()).map((t) => [t.key, t.available]));
    expect(some.criticite).toBe(true);
    expect(some.point).toBe(true);
    expect(some.budget).toBe(false);
    expect(some.fournisseur).toBe(false);
  });
  it('un modèle « Criticité » avec l’élément visé et l’effet choisis : une règle de la méthode sans problème, aucun effet deviné', () => {
    const a = { ...base(), rules: [{ template: 'criticite' as const, target: 'meeting:0', effect: 'require' as const }] };
    expect(validateWizard(a)).toEqual([]);
    const def = buildWizardDefinition(a);
    expect(def.conditionalRules).toHaveLength(1);
    const rule = def.conditionalRules![0]!;
    expect(rule.then).toEqual([{ do: 'require', target: { kind: 'meeting', id: def.expectedMeetings![0]!.id } }]);
    expect(rule.when).toMatchObject({ op: 'at_least', field: def.projectCriticality!.field });
    expect(ruleProblems(def, rule)).toEqual([]);
    expect(validateMethodDraft(def).issues).toEqual([]);
  });
  it('un modèle coché sans élément visé est refusé avec une phrase', () => {
    const a = { ...base(), rules: [{ template: 'criticite' as const, target: '', effect: 'require' as const }] };
    expect(issuesOf(a).join(' ')).toMatch(/élément visé/);
  });
  it('le même modèle choisi deux fois est refusé', () => {
    const a = { ...base(), rules: [{ template: 'criticite' as const, target: 'meeting:0', effect: 'require' as const }, { template: 'criticite' as const, target: 'deliverable:0', effect: 'require' as const }] };
    expect(issuesOf(a)).toContain('Le modèle « Criticité » est choisi deux fois.');
  });
  it('un modèle sans matière dans la méthode est refusé (modèle « Budget » sans question)', () => {
    const a = { ...base(), rules: [{ template: 'budget' as never, target: 'meeting:0', effect: 'require' as const }] };
    expect(validateWizard(a).some((i) => i.path === 'rules')).toBe(true);
  });
  it('le modèle « Décision d’un point » lit la première validation ; la règle passe le juge', () => {
    const a = { ...base(), rules: [{ template: 'point' as const, target: 'deliverable:2', effect: 'require' as const }] };
    const def = buildWizardDefinition(a);
    expect(def.conditionalRules![0]!.when).toMatchObject({ op: 'point', is: 'refused' });
    expect(validateMethodDraft(def).issues).toEqual([]);
  });
});

describe('SM-25 — mots à l’écran', () => {
  it('aucun message ne contient « (s) », « règle » seul ni de clé technique', () => {
    const a = { ...emptyWizardAnswers(), stepsText: 'A\na', levelsText: 'x', appliesTo: 'x'.repeat(501) };
    const texts = [...validateWizard(a), ...availableRuleTemplates(a).map((t) => ({ message: `${t.label} ${t.help} ${t.why ?? ''}` }))].map((i) => i.message);
    for (const t of texts) {
      expect(t).not.toContain('(s)');
      expect(t.replace(/règles? de la méthode/g, '')).not.toMatch(/\brègles?\b/i);
      expect(t).not.toMatch(/at_least|projectFields|phases/);
    }
  });
});
