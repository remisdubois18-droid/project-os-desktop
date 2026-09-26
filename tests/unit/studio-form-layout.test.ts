/** Composition des formulaires (UC-08) — logique préparée en attente du contrat partagé. */
import { describe, expect, it } from 'vitest';
import type { FieldDef } from '../../src/core/contracts/method';
import { checkFormLayout, forgetField, moveFieldToSection, resolveFormLayout, type ProposedFormLayout } from '../../src/core/studio/form-layout';

const F: FieldDef[] = ['a', 'b', 'c', 'd'].map((k) => ({ key: k, label: k.toUpperCase(), type: 'text' }));
const keys = (s: { fields: FieldDef[] }) => s.fields.map((f) => f.key);

describe('résolution des sections', () => {
  it('bloc absent : une section implicite dans l’ordre des champs (comportement actuel)', () => {
    const r = resolveFormLayout(F, undefined);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ implicit: true, label: '' });
    expect(keys(r[0]!)).toEqual(['a', 'b', 'c', 'd']);
    expect(resolveFormLayout(F, { sections: [] })[0]!.implicit).toBe(true);
  });
  it('sections ordonnées ; les champs non placés ne disparaissent jamais', () => {
    const layout: ProposedFormLayout = { sections: [{ key: 'suivi', label: 'Suivi', fields: ['c', 'a'], collapsed: true }] };
    const r = resolveFormLayout(F, layout);
    expect(r.map((s) => s.label)).toEqual(['Suivi', 'Autres informations']);
    expect(keys(r[0]!)).toEqual(['c', 'a']);
    expect(r[0]!.collapsed).toBe(true);
    expect(keys(r[1]!)).toEqual(['b', 'd']);
  });
  it('tolère clés inconnues et doublons à l’affichage ; la validation les signale', () => {
    const layout: ProposedFormLayout = { sections: [{ key: 's1', label: 'S1', fields: ['a', 'x'] }, { key: 's1', label: '', fields: ['a', 'b', 'c', 'd'] }] };
    const r = resolveFormLayout(F, layout);
    expect(r.flatMap(keys)).toEqual(['a', 'b', 'c', 'd']);
    expect(checkFormLayout(F, layout, 'objectTypes[0].form').map((i) => i.message)).toEqual([
      'La section « S1 » cite un champ inconnu : x.',
      'Section en double : s1.',
      'Une section doit avoir un libellé.',
      'Le champ a est placé deux fois (sections « S1 » et « s1 »).',
    ]);
    expect(checkFormLayout(F, undefined, 'p')).toEqual([]);
  });
  it('aides d’édition : déplacer et oublier un champ', () => {
    let layout: ProposedFormLayout = { sections: [{ key: 's1', label: 'S1', fields: ['a', 'b'] }, { key: 's2', label: 'S2', fields: [] }] };
    layout = moveFieldToSection(layout, 'a', 's2');
    expect(layout.sections.map((s) => s.fields)).toEqual([['b'], ['a']]);
    layout = forgetField(layout, 'b');
    expect(layout.sections.map((s) => s.fields)).toEqual([[], ['a']]);
  });
});
