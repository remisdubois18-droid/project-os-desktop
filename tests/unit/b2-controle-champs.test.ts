/**
 * B2 (UC-24) — `describeField` : le contrôle d'un champ (type, obligatoire, valeurs permises, bornes) dit en mots simples,
 * lu de la méthode. Les dix libellés de type sont ceux de Méthodes (`FIELD_TYPE_LABELS`), copie acceptée comparée dix à dix.
 */
import { describe, expect, it } from 'vitest';
import { FIELD_TYPES, type FieldDef } from '../../src/core/contracts/method';
import { controlSummary, describeField, FIELD_TYPE_WORDS, needsCopyToChange } from '../../src/core/documents/field-controls';
import { FIELD_TYPE_LABELS } from '../../src/renderer/features/studio/labels';

const base = (type: FieldDef['type'], extra: Partial<FieldDef> = {}): FieldDef => ({ key: 'k', label: 'Champ', type, ...extra }) as FieldDef;

describe('libellés de type', () => {
  it('les dix libellés égalent ceux de Méthodes, dix à dix', () => {
    expect(FIELD_TYPES).toHaveLength(10);
    for (const t of FIELD_TYPES) expect(FIELD_TYPE_WORDS[t], t).toBe(FIELD_TYPE_LABELS[t]);
    expect(Object.keys(FIELD_TYPE_WORDS).sort()).toEqual([...FIELD_TYPES].sort());
  });
});

describe('describeField', () => {
  it.each(FIELD_TYPES)('type %s : type en mots simples, facultatif par défaut, rien d’autre', (t) => {
    const d = describeField(base(t));
    expect(d).toMatchObject({ key: 'k', label: 'Champ', typeLabel: FIELD_TYPE_LABELS[t], required: false, computed: false, allowed: [], bounds: null, defaultText: null });
  });

  it('obligatoire', () => {
    expect(describeField(base('text', { required: true })).required).toBe(true);
  });

  it('valeurs permises lues des options (libellés, pas les clés)', () => {
    const options = [{ key: 'a', label: 'Information' }, { key: 'b', label: 'Décision' }];
    expect(describeField(base('enum', { options })).allowed).toEqual(['Information', 'Décision']);
    expect(describeField(base('multienum', { options })).allowed).toEqual(['Information', 'Décision']);
  });

  it('bornes d’un nombre', () => {
    expect(describeField(base('number', { min: 0, max: 1000 })).bounds).toBe('de 0 à 1000');
    expect(describeField(base('number', { min: 5 })).bounds).toBe('au moins 5');
    expect(describeField(base('number', { max: 9 })).bounds).toBe('au plus 9');
    expect(describeField(base('number')).bounds).toBeNull();
  });

  it('champ calculé : non saisissable', () => {
    const d = describeField(base('number', { formula: { op: 'add', args: [{ value: 1 }, { value: 1 }] } }));
    expect(d.computed).toBe(true);
  });

  it('valeur par défaut lisible (liste → libellé, oui/non → Oui/Non, date → jj/mm/aaaa)', () => {
    expect(describeField(base('enum', { options: [{ key: 'a', label: 'Information' }], defaultValue: 'a' })).defaultText).toBe('Information');
    expect(describeField(base('boolean', { defaultValue: false })).defaultText).toBe('Non');
    expect(describeField(base('date', { defaultValue: '2026-12-01' })).defaultText).toBe('01/12/2026');
  });
});

describe('marche à suivre selon l’origine de la méthode', () => {
  it('une méthode fournie ou prête à l’emploi se copie ; une méthode de l’espace reçoit une nouvelle version', () => {
    expect(needsCopyToChange('builtin.simple')).toBe(true);
    expect(needsCopyToChange('pret.etapes')).toBe(true);
    expect(needsCopyToChange('user.ma_methode')).toBe(false);
    expect(needsCopyToChange('test.documents')).toBe(false);
  });
});

describe('ligne de contrôle sous un champ relié', () => {
  it('type, obligatoire ou non, valeurs permises ou bornes, calculé', () => {
    const options = [{ key: 'a', label: 'Information' }, { key: 'b', label: 'Décision' }];
    expect(controlSummary(describeField(base('enum', { label: 'Nature', required: true, options })))).toBe('Nature : Liste (un choix), obligatoire — valeurs permises : Information, Décision.');
    expect(controlSummary(describeField(base('number', { label: 'Montant', min: 0, max: 1000 })))).toBe('Montant : Nombre, facultatif — de 0 à 1000.');
    expect(controlSummary(describeField(base('number', { label: 'Total', formula: { op: 'add', args: [{ value: 1 }, { value: 1 }] } })))).toBe('Total : Nombre, calculé (non saisissable).');
  });
});
