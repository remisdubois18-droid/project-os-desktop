/**
 * Chantier G — Studio 2 : aides d'édition pures des formulaires (UC-08), des blocs de modules (E-3) et règle de
 * simulation `form_section` (UC-12). Aller-retour sans perte de propriétés. (Formules : éditeur du chantier B.)
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { formSections, OTHER_FIELDS_SECTION } from '../../src/core/domain/method-model';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { simpleMethod } from '../../src/core/methods/builtin';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { validateRisksConfig } from '../../src/core/risks/config';
import { EXAMPLE_MEETINGS_CONFIG } from '../../src/core/meetings/examples';
import {
  addSection,
  disableForm,
  enableForm,
  moduleBlockIssues,
  forgetField,
  moveFieldInSection,
  moveFieldToSection,
  moveSection,
  newBudgetPart,
  newMeetingType,
  newRiskLevel,
  newRisksBlock,
  newWorkloadPart,
  placeField,
  recommendedAdditions,
  removeSection,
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
    expect(t.form!.sections[1]!.fields).toContain('debut');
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
    t = placeField(t, 'responsable', null);
    expect(unplacedFields(t)).toEqual(['responsable']);
    const view = formSections(t);
    expect(view[view.length - 1]!.key).toBe(OTHER_FIELDS_SECTION);
    expect(view[view.length - 1]!.fields.map((f) => f.key)).toEqual(['responsable']);
  });

  it('opérations de la coordination : déplacer un champ, oublier un champ supprimé', () => {
    const layout = addSection(enableForm(action), 'Planification', ['debut']).form!;
    expect(moveFieldToSection(layout, 'echeance', 'planification').sections[1]!.fields).toEqual(['debut', 'echeance']);
    // Section vidée retirée dès l'aide d'édition (contrôle des chevauchements, CH-02) : jamais de section vide.
    const forgotten = forgetField(layout, 'debut');
    expect(forgotten.sections.map((s) => s.key)).toEqual([layout.sections[0]!.key]);
    expect(forgotten.sections.every((s) => s.fields.length > 0)).toBe(true);
    // L'éditeur retire la section vidée pour rester conforme au contrat.
    expect(placeField(addSection(enableForm(action), 'Planification', ['debut']), 'debut', null).form!.sections).toHaveLength(1);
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

describe('blocs de modules (E-3)', () => {
  // Méthode d'exemple (risques, budget et charge non validés) : les méthodes fournies n'en contiennent pas (R-06).
  const pilotage = pilotageSimpleMethod();
  const bare = (): MethodDefinition => {
    const def = clone(pilotage);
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
    // Une seule source d'exemple pour les réunions : les exemples génériques du module (CH-09), copiés.
    expect(meetings.modules?.meetings).toEqual(EXAMPLE_MEETINGS_CONFIG);
    expect(meetings.modules?.meetings).not.toBe(EXAMPLE_MEETINGS_CONFIG);
    // Bloc déjà présent : aucun changement.
    expect(startFromRecommended(risks, 'risks')).toBe(risks);
  });

  it('méthode sans type de risque : l’exemple ajoute le type et son workflow, annoncés avant', () => {
    const def = { ...bare(), objectTypes: bare().objectTypes.filter((t) => t.key !== 'risque'), workflows: bare().workflows.filter((w) => w.key !== 'risque') };
    expect(recommendedAdditions(def, 'risks')).toEqual(['type d’élément « Risque »', 'statuts « Suivi des risques »']);
    const next = startFromRecommended(def, 'risks');
    valid(next);
    expect(moduleBlockIssues(next, 'risks')).toEqual([]);
  });

  it('les autres blocs sont conservés ; le dernier retiré supprime `modules`', () => {
    const def = clone(pilotage);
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
  it('méthode fournie : aucune alerte de formulaire', () => {
    const rules = simulateMethod(simpleMethod).findings.map((f) => f.rule);
    expect(rules).not.toContain('form_section');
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
