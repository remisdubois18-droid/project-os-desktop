/**
 * Composition des formulaires (UC-08) — aides d'édition du Studio sur le bloc du contrat ; rendu et validation
 * par le noyau (une seule implémentation, voir aussi tests/unit/forms.test.ts).
 */
import { describe, expect, it } from 'vitest';
import { FormLayoutSchema, type FieldDef, type FormLayoutDef, type ObjectTypeDef } from '../../src/core/contracts/method';
import { formSections } from '../../src/core/domain/method-model';
import { forgetField, moveFieldToSection } from '../../src/core/studio/form-layout';

const F: FieldDef[] = ['a', 'b', 'c', 'd'].map((k) => ({ key: k, label: k.toUpperCase(), type: 'text' }));
const type = (form?: FormLayoutDef): ObjectTypeDef => ({ key: 't', label: 'T', pluralLabel: 'T', refPrefix: 'T', traits: [], fields: F, ...(form ? { form } : {}) });

describe('aides d’édition des sections', () => {
  it('déplacer puis oublier un champ', () => {
    let layout: FormLayoutDef = { sections: [{ key: 's1', label: 'S1', fields: ['a', 'b'] }, { key: 's2', label: 'S2', fields: ['c'] }] };
    layout = moveFieldToSection(layout, 'a', 's2');
    expect(layout.sections.map((s) => s.fields)).toEqual([['b'], ['c', 'a']]);
    layout = forgetField(layout, 'b');
    // Section vidée retirée : le résultat reste conforme au contrat (au moins un champ par section).
    expect(layout.sections.map((s) => [s.key, s.fields])).toEqual([['s2', ['c', 'a']]]);
    expect(FormLayoutSchema.safeParse(layout).success).toBe(true);
    // Dernier champ retiré : plus aucune section ; l'appelant retire alors le bloc `form`.
    expect(forgetField(forgetField(layout, 'c'), 'a').sections).toEqual([]);
  });

  it('le rendu est celui du noyau : un champ retiré des sections reste affiché dans « Autres informations »', () => {
    const layout = forgetField({ sections: [{ key: 'suivi', label: 'Suivi', fields: ['c', 'a'], collapsed: true }] }, 'a');
    const sections = formSections(type(layout));
    expect(sections.map((s) => [s.label, s.fields.map((f) => f.key)])).toEqual([
      ['Suivi', ['c']],
      ['Autres informations', ['a', 'b', 'd']],
    ]);
  });
});
