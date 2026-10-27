/** CORR-RESTES-V36 (UC-07) : un champ « Référence à un élément » ne peut pas être obligatoire sur la fiche projet. */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { simpleMethod_1_2_0 } from '../../src/core/methods/builtin';

const MESSAGE = 'Un champ « Référence à un élément » ne peut pas être obligatoire sur la fiche projet : aucun élément n’existe encore à la création du projet. Rendez-le facultatif.';

function withProjectReference(required: boolean): MethodDefinition {
  const def: MethodDefinition = structuredClone(simpleMethod_1_2_0);
  def.projectFields.push({ key: 'action_origine', label: 'Action d’origine', type: 'reference', refType: 'action', required });
  return def;
}

describe('UC-07 : champ de référence obligatoire sur la fiche projet', () => {
  it('refuse la publication : message clair, chemin du champ', () => {
    const r = validateMethodDefinition(withProjectReference(true));
    expect(r.ok).toBe(false);
    const issue = r.issues.find((i) => i.message === MESSAGE);
    expect(issue?.path).toBe(`projectFields[${simpleMethod_1_2_0.projectFields.length}]`);
  });
  it('accepte le même champ facultatif', () => {
    expect(validateMethodDefinition(withProjectReference(false)).issues).toEqual([]);
  });
  it('un champ obligatoire d’un autre type reste accepté ; une référence obligatoire sur un type d’objet aussi', () => {
    const def: MethodDefinition = structuredClone(simpleMethod_1_2_0);
    def.projectFields.push({ key: 'code', label: 'Code', type: 'text', required: true });
    def.objectTypes.find((t) => t.key === 'action')!.fields.push({ key: 'reunion_liee', label: 'Réunion liée', type: 'reference', refType: 'reunion', required: true });
    expect(validateMethodDefinition(def).issues).toEqual([]);
  });
});
