/** Corrections de l'audit du 29/12, chantier H (D-875 à D-878) : règle « est ajouté », calculs au centime, noms en double, choix retirés. */
import { describe, expect, it } from 'vitest';
import type { FieldDef, MethodDefinition } from '../../src/core/contracts/method';
import { applyFormulas } from '../../src/core/domain/expressions';
import { displayValue } from '../../src/core/domain/fields';
import { migrateFieldValues } from '../../src/core/domain/migration';
import { withAppliesFromStart, appliesFromStart } from '../../src/core/studio/applies';
import { BUILTIN_COLUMNS } from '../../src/core/studio/method-words';
import { methodChecks } from '../../src/core/studio/milestone-editing';
import { addRule, duplicateRule, removeRule, ruleNotes, ruleSentence, rulesOf, updateRule } from '../../src/core/studio/rule-editing';
import { simulateMethod } from '../../src/core/studio/simulation';
import { buildWizardDefinition, emptyWizardAnswers, ruleTargetChoices, validateWizard } from '../../src/core/studio/wizard-model';
import { typedData, typedText } from '../../src/core/spreadsheets/typed-cells';
import { base } from '../helpers/sm24-methodes';

const method = (): MethodDefinition => base() as MethodDefinition;
const ok = <T extends object>(r: T | { refused: string }): T => {
  if ('refused' in r) throw new Error(r.refused);
  return r;
};
const DOC = 'doc_bilan';
const include = (id = DOC) => [{ do: 'include' as const, target: { kind: 'deliverable' as const, id } }];
const starts = (def: MethodDefinition) => appliesFromStart(def, 'deliverable', DOC);

describe('règle « est ajouté » (D-875)', () => {
  it('choisir « est ajouté » rend l’élément absent au départ ; changer l’effet ou retirer la règle le remet', () => {
    const added = ok(addRule(method(), 'Bilan', { when: { op: 'eq', field: 'donnees', value: 'oui' }, then: include() }));
    expect(starts(added.def)).toBe(false);
    expect(starts(ok(updateRule(added.def, added.ruleId, { then: [{ do: 'require', target: { kind: 'deliverable', id: DOC } }] })).def)).toBe(true);
    expect(starts(removeRule(added.def, added.ruleId))).toBe(true);
    const twice = ok(duplicateRule(added.def, added.ruleId));
    expect(starts(removeRule(twice.def, added.ruleId)), 'une autre règle l’ajoute encore').toBe(false);
  });

  it('le réglage choisi par la personne reste quand la règle change d’autre chose', () => {
    const added = ok(addRule(method(), 'Bilan', { when: { op: 'eq', field: 'donnees', value: 'oui' }, then: include() }));
    const mine = withAppliesFromStart(added.def, 'deliverable', DOC, true);
    expect(starts(ok(updateRule(mine, added.ruleId, { label: 'Autre nom' })).def)).toBe(true);
    // Déjà là : la règle ne change rien, et c'est dit aux deux endroits.
    expect(methodChecks(mine).map((c) => c.check)).toContain('rule_adds_present');
    expect(ruleNotes(mine, rulesOf(mine).at(-1)!).join(' ')).toMatch(/est déjà demandé dès le départ/);
    expect(methodChecks(added.def).map((c) => c.check)).not.toContain('rule_adds_present');
  });

  it('un élément qu’une autre règle vise déjà reste au départ, et c’est signalé', () => {
    const when = (value: string) => ({ op: 'eq' as const, field: 'donnees', value });
    const other = (effect: 'require' | 'exclude') => ok(addRule(method(), 'A', { when: when('oui'), then: [{ do: effect, target: { kind: 'deliverable', id: DOC } }] })).def;
    const both = (effect: 'require' | 'exclude') => ok(addRule(other(effect), 'B', { when: when('non'), then: include() })).def;
    expect(starts(both('require'))).toBe(true);
    expect(methodChecks(both('require')).map((c) => c.check)).toContain('rule_adds_present');
    expect(starts(both('exclude'))).toBe(true);
    expect(methodChecks(both('exclude')).map((c) => c.check)).not.toContain('rule_adds_present');
    expect(ruleNotes(both('exclude'), rulesOf(both('exclude')).at(-1)!)).toEqual([]);
  });

  it('une réunion ou un point que rien n’ajoute est signalé', () => {
    const d = base();
    d.expectedMeetings = [{ id: 'reu_x', label: 'Comité', phase: d.phases[0].key, obligation: 'optional', appliesByDefault: false }];
    d.phases[0].points = [{ id: 'pt_x', label: 'Revue', level: 'required', checks: [], appliesByDefault: false }, ...(d.phases[0].points ?? [])];
    const checks = methodChecks(d as MethodDefinition).map((c) => c.check);
    expect(checks).toEqual(expect.arrayContaining(['meeting_nothing_adds', 'point_nothing_adds']));
  });

  it('la phrase s’accorde avec l’élément visé', () => {
    const d = base();
    d.expectedMeetings = [{ id: 'reu_x', label: 'Réunion de chantier', phase: d.phases[0].key, obligation: 'optional' }];
    const { def, ruleId } = ok(addRule(d as MethodDefinition, 'R', { when: { op: 'eq', field: 'donnees', value: 'oui' }, then: [{ do: 'include', target: { kind: 'meeting', id: 'reu_x' } }] }));
    expect(ruleSentence(def, rulesOf(def).find((r) => r.id === ruleId)!).then).toEqual(['« Réunion de chantier » est ajoutée']);
  });
});

describe('calculs (D-876)', () => {
  const n = (key: string, more: Partial<FieldDef> = {}): FieldDef => ({ key, label: key, type: 'number', ...more });
  const ttc = n('ttc', { formula: { op: 'round', digits: 2, arg: { op: 'mul', args: [{ field: 'ht' }, { op: 'add', args: [{ value: 1 }, { op: 'div', args: [{ field: 'taux' }, { value: 100 }] }] }] } } });

  it('au centime près, comme un calcul exact, sur 40 000 montants', () => {
    const fields = [n('ht'), n('taux'), ttc];
    expect(applyFormulas(fields, { ht: 9, taux: 5.5 }).ttc).toBe(9.5);
    for (const thousandths of [55, 100, 21, 200]) {
      for (let cents = 1; cents <= 10_000; cents++) {
        const exact = Number((BigInt(cents) * BigInt(1000 + thousandths) + 500n) / 1000n) / 100;
        const got = applyFormulas(fields, { ht: cents / 100, taux: thousandths / 10 }).ttc;
        if (got !== exact) throw new Error(`${cents} centimes à ${thousandths / 10} % : ${String(got)} au lieu de ${exact}`);
      }
    }
  });

  it('la moitié s’éloigne de zéro, et un reste infime vaut zéro', () => {
    const f = (formula: FieldDef['formula']) => applyFormulas([n('x', { formula })], {}).x;
    expect(f({ op: 'round', arg: { value: -2.5 } })).toBe(-3);
    expect(f({ op: 'sub', args: [{ value: 0.3 }, { value: 0.2 }, { value: 0.1 }] })).toBe(0);
    expect(f({ op: 'div', args: [{ value: 0.7 }, { value: 0.1 }] })).toBe(7);
  });

  it('un résultat se lit avec deux décimales ; une valeur saisie garde les siennes', () => {
    const third = n('x', { formula: { op: 'div', args: [{ field: 'a' }, { value: 3 }] } });
    expect(displayValue(third, 100 / 3)).toBe('33,33');
    expect(displayValue(third, 0.01 / 3)).toBe('0,0033');
    expect(displayValue(n('x', { formula: { op: 'round', digits: 4, arg: { field: 'a' } } }), 1.2346)).toBe('1,2346');
    expect(displayValue({ ...third, decimals: 3 }, 100 / 3)).toBe('33,333');
    expect(displayValue({ ...third, unit: 'jours' }, 100 / 3)).toBe('33,33\u00a0jours');
    expect(displayValue(n('x'), 1.23456)).toBe('1,23456');
    const round4 = { op: 'round' as const, digits: 4, arg: { field: 'a' } };
    expect(displayValue(n('x', { formula: { op: 'coalesce', args: [round4, { value: 0 }] } }), 1.2346)).toBe('1,2346');
    expect(displayValue(n('x', { formula: { op: 'lookup', field: 'a', table: { b: 1.055 } } }), 1.055)).toBe('1,055');
  });

  it('un très grand nombre du projet reste un nombre dans le classeur ; un long code tapé reste un texte (D-878)', () => {
    expect(typedData(1234567890123456, '1 234 567 890 123 456 €')).toMatchObject({ kind: 'number', value: 1234567890123456 });
    expect(typedText('1234567890123456')).toBeNull();
  });
});

describe('noms en double et assistant (D-877)', () => {
  const answers = () => ({ ...emptyWizardAnswers(), name: 'Essai', stepsText: 'Étude\nTravaux', validations: { 0: 'Validation : Étude' }, levelsText: 'Faible\nMoyen\nFort' });

  it('deux champs du même nom sont signalés', () => {
    const d = method();
    const type = d.objectTypes[0]!;
    const twice = { ...d, objectTypes: [{ ...type, fields: [...type.fields, { key: 'ht1', label: 'Montant HT', type: 'number' as const }, { key: 'ht2', label: 'montant ht ', type: 'number' as const }] }, ...d.objectTypes.slice(1)] };
    const said = (x: MethodDefinition) => simulateMethod(x).findings.filter((f) => /Deux champs portent le même nom/.test(f.message));
    expect(said(d)).toHaveLength(0);
    expect(said(twice)).toHaveLength(1);
  });

  it('deux documents du même nom : refusés dans la même étape, distingués par leur étape sinon', () => {
    const doc = (step: number) => ({ label: 'Compte rendu', step, required: false });
    expect(validateWizard({ ...answers(), documents: [doc(0), doc(0)] }).map((i) => i.path)).toEqual(['documents']);
    const apart = { ...answers(), documents: [doc(0), doc(1)] };
    expect(validateWizard(apart)).toEqual([]);
    expect(ruleTargetChoices(apart).map((t) => t.label)).toEqual(['Document : Compte rendu (Étude)', 'Document : Compte rendu (Travaux)']);
  });

  it('règle de criticité : le niveau se choisit et la question devient obligatoire', () => {
    const a = { ...answers(), documents: [{ label: 'Dossier', step: 0, required: false }], rules: [{ template: 'criticite' as const, target: 'deliverable:0', effect: 'include' as const, level: 'Fort' }] };
    const def = buildWizardDefinition(a);
    const field = def.projectFields.find((f) => f.key === def.projectCriticality!.field)!;
    expect(field.required).toBe(true);
    expect(def.conditionalRules![0]!.when).toMatchObject({ op: 'at_least', value: field.options![2]!.key });
    expect(def.deliverables![0]!.appliesByDefault).toBe(false);
    expect(methodChecks(def).filter((c) => c.path.startsWith('conditionalRules'))).toEqual([]);
    expect(buildWizardDefinition({ ...a, rules: [] }).projectFields.find((f) => f.label === 'Criticité')!.required).toBeUndefined();
  });

  it('la colonne « Étape » a son nom', () => expect(BUILTIN_COLUMNS.phase).toBe('Étape'));
});

it('un choix retiré de la méthode ne fait perdre que lui (D-877)', () => {
  const field = (...keys: string[]): FieldDef => ({ key: 'eq', label: 'Équipes', type: 'multienum', options: keys.map((key) => ({ key, label: `Équipe ${key}` })) });
  expect(migrateFieldValues([field('a', 'b')], [field('a')], { eq: ['a', 'b'] })).toEqual({ values: { eq: ['a'] }, dropped: [{ field: 'eq', value: ['b'] }] });
  expect(migrateFieldValues([field('a', 'b')], [field('a')], { eq: ['b'] })).toEqual({ values: {}, dropped: [{ field: 'eq', value: ['b'] }] });
});
