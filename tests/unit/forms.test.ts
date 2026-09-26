/** UC-08 — sections de formulaire : ordre, champs non cités conservés, validation, conservation par le Studio. */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { formSections, OTHER_FIELDS_SECTION } from '../../src/core/domain/method-model';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin';
import { removeTypeField } from '../../src/core/studio/editing';

const action = (form?: ObjectTypeDef['form']): ObjectTypeDef => {
  const t = structuredClone(simpleMethod_1_3_0.objectTypes.find((x) => x.key === 'action')!);
  if (form) t.form = form;
  return t;
};
const withAction = (t: ObjectTypeDef): MethodDefinition => ({
  ...structuredClone(simpleMethod_1_3_0),
  key: 'test.forms',
  objectTypes: simpleMethod_1_3_0.objectTypes.map((x) => (x.key === 'action' ? t : x)),
});

describe('sections de formulaire (UC-08)', () => {
  it('sans mise en page : une section sans titre, champs dans l’ordre du type', () => {
    const t = action();
    const s = formSections(t);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ key: OTHER_FIELDS_SECTION, label: null, collapsed: false });
    expect(s[0]!.fields.map((f) => f.key)).toEqual(t.fields.map((f) => f.key));
  });

  it('sections dans l’ordre déclaré ; champs non cités dans « Autres informations » ; rien n’est masqué', () => {
    const t = action({
      sections: [
        { key: 'pilotage', label: 'Pilotage', fields: ['echeance', 'responsable', 'priorite'] },
        { key: 'details', label: 'Détails', fields: ['description'], collapsed: true, description: 'Contexte et précisions.' },
      ],
    });
    const s = formSections(t);
    expect(s.map((x) => [x.key, x.label, x.collapsed])).toEqual([
      ['pilotage', 'Pilotage', false],
      ['details', 'Détails', true],
      [OTHER_FIELDS_SECTION, 'Autres informations', false],
    ]);
    expect(s[0]!.fields.map((f) => f.key)).toEqual(['echeance', 'responsable', 'priorite']);
    expect(s.flatMap((x) => x.fields.map((f) => f.key)).sort()).toEqual(t.fields.map((f) => f.key).sort());
    expect(validateMethodDefinition(withAction(t)).ok).toBe(true);
  });

  it('refuse une section en double, un champ absent ou cité deux fois', () => {
    const t = action({
      sections: [
        { key: 'a', label: 'A', fields: ['echeance', 'inconnu'] },
        { key: 'a', label: 'A bis', fields: ['echeance'] },
      ],
    });
    const messages = validateMethodDefinition(withAction(t)).issues.map((i) => i.message);
    expect(messages).toEqual(
      expect.arrayContaining([
        'Section de formulaire en double : a.',
        'La section « A » cite un champ absent : inconnu.',
        'Le champ « echeance » figure dans plusieurs sections du formulaire.',
      ]),
    );
    // Robustesse à l'affichage : un champ inconnu ou répété n'est jamais dupliqué ni perdu.
    expect(formSections(t).flatMap((x) => x.fields.map((f) => f.key)).filter((k) => k === 'echeance')).toHaveLength(1);
  });

  it('le Studio retire un champ supprimé des sections, puis la section vidée, puis la mise en page vide', () => {
    let def = withAction(action({ sections: [{ key: 'pilotage', label: 'Pilotage', fields: ['echeance', 'responsable'] }, { key: 'details', label: 'Détails', fields: ['description'] }] }));
    def = removeTypeField(def, 'action', 'description');
    expect(def.objectTypes.find((t) => t.key === 'action')!.form).toEqual({ sections: [{ key: 'pilotage', label: 'Pilotage', fields: ['echeance', 'responsable'] }] });
    def = removeTypeField(removeTypeField(def, 'action', 'echeance'), 'action', 'responsable');
    expect(def.objectTypes.find((t) => t.key === 'action')!.form).toBeUndefined();
    expect(validateMethodDefinition(def).issues.filter((i) => /\.form(\.|$)/.test(i.path ?? '')).map((i) => i.message)).toEqual([]);
  });
});
