/**
 * Chantier G — Studio 2 : aides d'édition pures des formulaires (UC-08), des formules (UC-11), des blocs de
 * modules (E-3) et règles de simulation ajoutées (UC-12). Aller-retour sans perte de propriétés.
 */
import { describe, expect, it } from 'vitest';
import type { Expression, FieldDef, MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { applyFormulas } from '../../src/core/domain/expressions';
import { formSections, OTHER_FIELDS_SECTION } from '../../src/core/domain/method-model';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { simpleMethod } from '../../src/core/methods/builtin';
import { validateRisksConfig } from '../../src/core/risks/config';
import {
  addOperand,
  addSection,
  analyzeFormula,
  disableForm,
  enableForm,
  formulaInputs,
  getAt,
  kindOf,
  makeComputed,
  makeEntered,
  moduleBlockIssues,
  moveFieldInSection,
  moveSection,
  newBudgetPart,
  newExpressionOfKind,
  newMeetingType,
  newRiskLevel,
  newRisksBlock,
  newWorkloadPart,
  placeField,
  previewFormula,
  recommendedAdditions,
  removeOperand,
  removeSection,
  resultType,
  sectionOfField,
  setAt,
  setModuleBlock,
  simulateMethod,
  startFromRecommended,
  unplacedFields,
  updateSection,
} from '../../src/core/studio';

const clone = <T>(v: T): T => structuredClone(v);
const valid = (def: MethodDefinition) => expect(validateMethodDefinition(def).issues).toEqual([]);

function withType(def: MethodDefinition, key: string, change: (t: ObjectTypeDef) => ObjectTypeDef): MethodDefinition {
  return { ...def, objectTypes: def.objectTypes.map((t) => (t.key === key ? change(t) : t)) };
}
const actionOf = (def: MethodDefinition) => def.objectTypes.find((t) => t.key === 'action')!;

describe('mise en page des formulaires (UC-08)', () => {
  const action = clone(actionOf(simpleMethod));

  it('activer la mise en page reprend tous les champs dans une première section', () => {
    const t = enableForm(action);
    expect(t.form?.sections).toHaveLength(1);
    expect(t.form!.sections[0]!.fields).toEqual(action.fields.map((f) => f.key));
    expect(unplacedFields(t)).toEqual([]);
    expect(disableForm(t).form).toBeUndefined();
  });

  it('une nouvelle section prend ses champs aux autres ; une section vidée est retirée', () => {
    let t = enableForm(action, 'Général');
    t = addSection(t, 'Planification', ['debut', 'echeance', 'duree']);
    expect(t.form!.sections.map((s) => s.label)).toEqual(['Général', 'Planification']);
    expect(sectionOfField(t, 'debut')).toBe('planification');
    expect(t.form!.sections[0]!.fields).not.toContain('debut');
    // Section vide refusée par le contrat : l'aide ne la crée pas.
    expect(addSection(t, 'Vide', [])).toBe(t);
    // Tous les champs de « Général » déplacés : la section disparaît.
    const general = t.form!.sections[0]!.fields;
    const moved = general.reduce((acc, k) => placeField(acc, k, 'planification'), t);
    expect(moved.form!.sections.map((s) => s.key)).toEqual(['planification']);
  });

  it('un champ retiré des sections reste affiché dans « Autres informations »', () => {
    let t = addSection(enableForm(action), 'Planification', ['debut', 'echeance']);
    t = placeField(t, 'charge', null);
    expect(unplacedFields(t)).toEqual(['charge']);
    const view = formSections(t);
    expect(view[view.length - 1]!.key).toBe(OTHER_FIELDS_SECTION);
    expect(view[view.length - 1]!.fields.map((f) => f.key)).toEqual(['charge']);
  });

  it('renommer, décrire, replier, réordonner, retirer', () => {
    let t = addSection(enableForm(action), 'Planification', ['debut', 'echeance']);
    t = updateSection(t, 'planification', { label: 'Calendrier', description: 'Dates prévues', collapsed: true });
    expect(t.form!.sections[1]).toMatchObject({ key: 'planification', label: 'Calendrier', description: 'Dates prévues', collapsed: true });
    t = updateSection(t, 'planification', { description: '', collapsed: false });
    expect(t.form!.sections[1]).not.toHaveProperty('description');
    expect(t.form!.sections[1]).not.toHaveProperty('collapsed');
    t = moveSection(t, 'planification', -1);
    expect(t.form!.sections[0]!.key).toBe('planification');
    t = moveFieldInSection(t, 'planification', 'echeance', -1);
    expect(t.form!.sections[0]!.fields).toEqual(['echeance', 'debut']);
    t = removeSection(t, 'planification');
    expect(unplacedFields(t)).toEqual(['debut', 'echeance']);
    t = removeSection(t, t.form!.sections[0]!.key);
    expect(t.form).toBeUndefined();
  });

  it('aller-retour : la définition éditée reste valide et garde les propriétés non éditées', () => {
    const def = withType(clone(simpleMethod), 'action', (t) => addSection(enableForm(t), 'Planification', ['debut', 'echeance', 'duree']));
    valid(def);
    const after = actionOf(def);
    expect(after.rules).toEqual(action.rules);
    expect(after.roles).toEqual(action.roles);
    expect(after.fields).toEqual(action.fields);
    expect(def.modules).toEqual(simpleMethod.modules);
  });
});

describe('saisie guidée des formules (UC-11)', () => {
  const fields: FieldDef[] = clone(actionOf(simpleMethod).fields);
  const ctx = { fields, selfKey: 'duree' };

  it('changer de genre reprend l’expression précédente comme premier opérande', () => {
    const prev: Expression = { field: 'charge' };
    expect(newExpressionOfKind('round', ctx, 'number', prev)).toEqual({ op: 'round', arg: prev });
    expect(newExpressionOfKind('mul', ctx, 'number', prev)).toEqual({ op: 'mul', args: [prev, { value: 1 }] });
    const days = newExpressionOfKind('days_between', ctx);
    expect(days).toEqual({ op: 'days_between', from: { field: 'debut' }, to: { field: 'echeance' } });
    expect(kindOf(newExpressionOfKind('lookup', ctx))).toBe('lookup');
  });

  it('chemins : lecture et remplacement d’une sous-expression sans modifier l’entrée', () => {
    const e: Expression = { op: 'add', args: [{ op: 'round', arg: { field: 'charge' } }, { value: 1 }] };
    expect(getAt(e, ['args', 0, 'arg'])).toEqual({ field: 'charge' });
    const next = setAt(e, ['args', 0, 'arg'], { value: 2 });
    expect(next).toEqual({ op: 'add', args: [{ op: 'round', arg: { value: 2 } }, { value: 1 }] });
    expect(getAt(e, ['args', 0, 'arg'])).toEqual({ field: 'charge' });
    expect((addOperand(e, ctx) as { args: Expression[] }).args).toHaveLength(3);
    expect(removeOperand({ op: 'add', args: [{ value: 1 }] }, 0)).toEqual({ op: 'add', args: [{ value: 1 }] });
  });

  it('analyse : champ inconnu, type incompatible, division par zéro possible ou certaine', () => {
    const f = (formula: Expression, type: FieldDef['type'] = 'number'): FieldDef => ({ key: 'calc', label: 'Calcul', type, formula });
    const all = (x: FieldDef) => [...fields, x];
    const msgs = (x: FieldDef) => analyzeFormula(x, all(x)).map((i) => `${i.severity}: ${i.message}`);
    expect(msgs(f({ field: 'inconnu' }))).toEqual(['error: Champ inconnu : inconnu.']);
    expect(msgs(f({ op: 'add', args: [{ field: 'debut' }, { value: 1 }] }))[0]).toMatch(/^error: L’opérande 1 de l’addition attend un nombre, pas une date/);
    expect(msgs(f({ op: 'days_between', from: { field: 'charge' }, to: { field: 'echeance' } }))[0]).toMatch(/La date de départ attend une date/);
    const byField = analyzeFormula(f({ op: 'div', args: [{ field: 'charge' }, { field: 'duree' }] }), all(f({ value: 1 })));
    expect(byField).toEqual([expect.objectContaining({ severity: 'warning', path: ['args', 1], message: expect.stringContaining('Division par zéro possible') })]);
    expect(msgs(f({ op: 'div', args: [{ field: 'charge' }, { value: 0 }] }))).toEqual(['error: Division par zéro : le résultat sera toujours vide.']);
    expect(msgs(f({ field: 'charge' }, 'date'))[0]).toMatch(/donne un nombre alors que le champ attend une date/);
    expect(msgs(f({ field: 'calc' }))).toContain('error: Le champ ne peut pas se calculer à partir de lui-même.');
    // Texte : tout résultat est converti, aucune erreur de type.
    expect(msgs(f({ field: 'charge' }, 'text'))).toEqual([]);
  });

  it('analyse d’une correspondance : champ à options, options inconnues ou sans valeur', () => {
    const lookup = (table: Record<string, number>, field = 'priorite'): FieldDef => ({ key: 'poids', label: 'Poids', type: 'number', formula: { op: 'lookup', field, table } });
    const x = lookup({ basse: 1, haute: 3 });
    expect(analyzeFormula(x, [...fields, x])).toEqual([expect.objectContaining({ severity: 'warning', message: expect.stringContaining('« Normale »') })]);
    const y = lookup({ basse: 1, normale: 2, haute: 3, extreme: 4 });
    expect(analyzeFormula(y, [...fields, y]).map((i) => i.message)).toEqual(['La table cite une option inconnue de « Priorité » : extreme.']);
    const z = lookup({}, 'charge');
    expect(analyzeFormula(z, [...fields, z])[0]!.message).toMatch(/n’en est pas un/);
    expect(resultType(y.formula!, fields)).toBe('number');
  });

  it('valeurs hors options pour un champ calculé de type liste', () => {
    const f: FieldDef = {
      key: 'niveau',
      label: 'Niveau',
      type: 'enum',
      options: [{ key: 'bas', label: 'Bas' }, { key: 'haut', label: 'Haut' }],
      formula: { op: 'if', condition: { op: 'gt', field: 'charge', value: 5 }, then: { value: 'haut' }, else: { value: 'moyen' } },
    };
    expect(analyzeFormula(f, [...fields, f]).map((i) => i.message)).toEqual(['Valeur(s) hors des options du champ : moyen (le résultat sera vide dans ce cas).']);
  });

  it('aperçu par le moteur du noyau, avec explication d’un résultat vide', () => {
    const p = previewFormula(fields, 'duree', { debut: '2026-10-01', echeance: '2026-10-05' });
    expect(p).toEqual({ value: 5, raw: 5, note: null });
    expect(previewFormula(fields, 'duree', { debut: '2026-10-01' }).note).toMatch(/Une valeur utilisée est vide/);
    const ratio: FieldDef = { key: 'ratio', label: 'Ratio', type: 'number', formula: { op: 'div', args: [{ field: 'charge' }, { field: 'duree' }] } };
    const withRatio = [...fields, ratio];
    // Dépendance à travers un autre champ calculé (durée) : l'aperçu la calcule.
    expect(formulaInputs(withRatio, 'ratio')).toEqual(['debut', 'echeance', 'charge']);
    expect(previewFormula(withRatio, 'ratio', { charge: 10, debut: '2026-10-01', echeance: '2026-10-05' }).value).toBe(2);
    const zero: FieldDef = { ...ratio, formula: { op: 'div', args: [{ field: 'charge' }, { value: 0 }] } };
    expect(previewFormula([...fields, zero], 'ratio', { charge: 3 }).note).toBe('Division par zéro : la valeur calculée est vide.');
    const asDate: FieldDef = { key: 'd', label: 'D', type: 'date', formula: { field: 'charge' } };
    expect(previewFormula([...fields, asDate], 'd', { charge: 3 }).note).toMatch(/n’est pas compatible avec le type du champ/);
    // Une valeur saisie pour un champ calculé est ignorée : le moteur la recalcule.
    expect(previewFormula(fields, 'duree', { debut: '2026-10-01', echeance: '2026-10-01', duree: 99 }).value).toBe(1);
  });

  it('rendre un champ calculé puis saisissable ; aller-retour valide et évalué comme dans un projet', () => {
    const base: FieldDef = { key: 'score', label: 'Score', type: 'number', required: true, defaultValue: 3, min: 0 };
    const computed = makeComputed(base, [...fields, base]);
    expect(computed).not.toHaveProperty('required');
    expect(computed).not.toHaveProperty('defaultValue');
    expect(computed.min).toBe(0);
    expect(computed.formula).toEqual({ field: 'duree' }); // premier champ numérique
    expect(makeEntered(computed)).toEqual({ key: 'score', label: 'Score', type: 'number', min: 0 });
    // Formule composée avec les aides : poids de la priorité × charge.
    let formula = newExpressionOfKind('mul', { fields, selfKey: 'score' }, 'number', { op: 'lookup', field: 'priorite', table: { basse: 1, normale: 2, haute: 3 } });
    formula = setAt(formula, ['args', 1], { field: 'charge' });
    const def = withType(clone(simpleMethod), 'action', (t) => ({ ...t, fields: [...t.fields, { ...computed, formula }] }));
    valid(def);
    expect(applyFormulas(actionOf(def).fields, { priorite: 'haute', charge: 2 }).score).toBe(6);
  });
});

describe('blocs de modules (E-3)', () => {
  const bare = (): MethodDefinition => {
    const def = clone(simpleMethod);
    delete def.modules;
    return def;
  };

  it('partir de l’exemple recommandé : bloc valide, éléments existants conservés', () => {
    const def = bare();
    const risks = startFromRecommended(def, 'risks');
    expect(moduleBlockIssues(risks, 'risks')).toEqual([]);
    expect(recommendedAdditions(def, 'risks')).toEqual([]); // le type « Risque » existe déjà
    expect(risks.objectTypes).toEqual(def.objectTypes);
    const finance = startFromRecommended(def, 'finance');
    expect(moduleBlockIssues(finance, 'finance')).toEqual([]);
    const meetings = startFromRecommended(def, 'meetings');
    expect(moduleBlockIssues(meetings, 'meetings')).toEqual([]);
    // Bloc déjà présent : aucun changement.
    expect(startFromRecommended(risks, 'risks')).toBe(risks);
  });

  it('méthode sans type de risque : l’exemple ajoute le type et son workflow, annoncés avant', () => {
    const def = { ...bare(), objectTypes: bare().objectTypes.filter((t) => t.key !== 'risque'), workflows: bare().workflows.filter((w) => w.key !== 'risque') };
    expect(recommendedAdditions(def, 'risks')).toEqual(['type d’objet « Risque »', 'workflow « Suivi des risques »']);
    const next = startFromRecommended(def, 'risks');
    valid(next);
    expect(moduleBlockIssues(next, 'risks')).toEqual([]);
  });

  it('les autres blocs sont conservés ; le dernier retiré supprime `modules`', () => {
    const def = clone(simpleMethod);
    const withoutRisks = setModuleBlock(def, 'risks', undefined);
    expect(withoutRisks.modules).toEqual({ finance: def.modules!.finance });
    expect(setModuleBlock(withoutRisks, 'finance', undefined)).not.toHaveProperty('modules');
    const custom = setModuleBlock(def, 'extension_x', { a: 1 });
    expect(custom.modules!.extension_x).toEqual({ a: 1 });
    expect(custom.modules!.risks).toEqual(def.modules!.risks);
  });

  it('bloc Risques minimal, niveaux croissants, erreurs de seuils cliquables', () => {
    const def = bare();
    const block = newRisksBlock(def)!;
    expect(block.types[0]).toMatchObject({ typeKey: 'risque', probabilityField: 'probabilite', impactField: 'impact', scoreField: 'criticite', ownerField: 'proprietaire' });
    const levels = [...block.levels, newRiskLevel(block.levels, 'Élevé')];
    expect(levels[1]).toEqual({ key: 'eleve', label: 'Élevé', min: 2 });
    expect(validateRisksConfig({ ...block, levels }, def).issues).toEqual([]);
    const bad = setModuleBlock(def, 'risks', { ...block, levels: [...levels, { key: 'x', label: 'X', min: 2 }] });
    expect(moduleBlockIssues(bad, 'risks')).toEqual([expect.objectContaining({ path: 'modules.risks.levels.2.min' })]);
  });

  it('parties budget et charge par défaut ; types de réunion', () => {
    const def = bare();
    const budget = newBudgetPart(def)!;
    expect(budget.types[0]).toMatchObject({ typeKey: 'ligne_budgetaire', plannedField: 'montant_prevu', categoryField: 'categorie' });
    const workload = newWorkloadPart(def)!;
    expect(workload).toEqual({ types: [{ typeKey: 'action', loadField: 'charge' }], period: 'week', unit: 'j' });
    expect(moduleBlockIssues(setModuleBlock(def, 'finance', { budget, workload }), 'finance')).toEqual([]);
    const meetings = { meetingTypes: [newMeetingType({ meetingTypes: [] }, 'Comité de pilotage')] };
    expect(meetings.meetingTypes[0]!.key).toBe('comite_de_pilotage');
    expect(moduleBlockIssues(setModuleBlock(def, 'meetings', meetings), 'meetings')).toEqual([]);
  });
});

describe('simulation étendue (UC-12)', () => {
  it('méthode fournie : aucune alerte de formule ni de formulaire', () => {
    const rules = simulateMethod(simpleMethod).findings.map((f) => f.rule);
    expect(rules).not.toContain('impossible_formula');
    expect(rules).not.toContain('form_section');
  });

  it('formule toujours vide (alerte) et division par un champ (information)', () => {
    const def = withType(clone(simpleMethod), 'action', (t) => ({
      ...t,
      fields: [
        ...t.fields,
        { key: 'faux', label: 'Faux', type: 'date', formula: { field: 'charge' } },
        { key: 'ratio', label: 'Ratio', type: 'number', formula: { op: 'div', args: [{ field: 'charge' }, { field: 'duree' }] } },
      ],
    }));
    const found = simulateMethod(def).findings.filter((f) => f.rule === 'impossible_formula');
    expect(found).toEqual([
      expect.objectContaining({ severity: 'warning', path: expect.stringMatching(/fields\[\d+\]\.formula$/), message: expect.stringContaining('« Faux »') }),
      expect.objectContaining({ severity: 'info', message: expect.stringContaining('Division par zéro possible') }),
    ]);
  });

  it('sections : intitulés en double, champ obligatoire replié, tout replié', () => {
    const def = withType(clone(simpleMethod), 'reunion', (t) => {
      let x = addSection(enableForm(t, 'Infos'), 'Infos', ['lieu', 'participants', 'description']);
      x = updateSection(x, x.form!.sections[0]!.key, { collapsed: true });
      x = updateSection(x, x.form!.sections[1]!.key, { collapsed: true });
      return x;
    });
    const msgs = simulateMethod(def).findings.filter((f) => f.rule === 'form_section').map((f) => `${f.severity}: ${f.message}`);
    expect(msgs).toEqual([
      'warning: Plusieurs sections du formulaire de « Réunion » s’intitulent « Infos ».',
      'info: La section repliée « Infos » (type « Réunion ») contient un champ obligatoire (Date) : elle ne s’ouvrira qu’en cas d’erreur.',
      'warning: Plusieurs sections du formulaire de « Réunion » s’intitulent « Infos ».',
      'info: Toutes les sections du formulaire de « Réunion » sont repliées : la fiche s’ouvre sans champ visible.',
    ]);
  });
});
