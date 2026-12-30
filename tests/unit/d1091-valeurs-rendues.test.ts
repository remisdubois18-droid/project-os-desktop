/** D-1091 : ce que le retour rend, fonction pure. */
import { describe, expect, it } from 'vitest';
import type { FieldDef } from '../../src/core/contracts/method';
import { migrateFieldValues } from '../../src/core/domain/migration';
import { fieldsGivenBack } from '../../src/core/domain/migration-back';

const pays: FieldDef = { key: 'pays', label: 'Pays', type: 'enum', options: [{ key: 'fr', label: 'France' }, { key: 'it', label: 'Italie' }] };
const ville: FieldDef = { key: 'ville', label: 'Ville', type: 'enum', optionsFrom: 'pays', options: [{ key: 'paris', label: 'Paris', parents: ['fr'] }, { key: 'rome', label: 'Rome', parents: ['it'] }] };
const kept = { pays: 'fr', ville: 'paris' };

describe('D-1091 : valeurs rendues', () => {
  it('un choix lié revient seulement s’il va encore avec le choix d’aujourd’hui', () => {
    expect(fieldsGivenBack([pays, ville], [pays], kept, { pays: 'fr' }, 'A')).toEqual({ ville: 'paris' });
    expect(fieldsGivenBack([pays, ville], [pays], kept, { pays: 'it' }, 'A', new Set(['fields.pays']))).toEqual({});
  });
  it('une information écrite depuis n’est jamais rendue, même revenue à sa valeur du passage', () => {
    const note: FieldDef = { key: 'note', label: 'Note', type: 'text' };
    expect(fieldsGivenBack([note], [], { note: 'x' }, {}, 'A')).toEqual({ note: 'x' });
    expect(fieldsGivenBack([note], [], { note: 'x' }, {}, 'A', new Set(['fields.note']))).toEqual({});
  });

  it('une information laissée vide, que la nouvelle version calcule, redevient vide (D-1279)', () => {
    const urgent: FieldDef = { key: 'urgent', label: 'Urgent', type: 'boolean' };
    const calcule: FieldDef = { ...urgent, formula: { value: true } };
    expect(fieldsGivenBack([urgent], [calcule], {}, { urgent: true }, 'A')).toEqual({ urgent: null });
    expect(migrateFieldValues([calcule], [urgent], { urgent: true }, 'A', { urgent: null }).values).toEqual({});
    // Déjà vide, ou saisie depuis dans une information qui n'est pas calculée : rien à rendre.
    expect(fieldsGivenBack([urgent], [calcule], {}, {}, 'A')).toEqual({});
    expect(fieldsGivenBack([urgent], [urgent], {}, { urgent: true }, 'A')).toEqual({});
  });

  it('un texte passé par une date retrouve son écriture (D-1279)', () => {
    const texte: FieldDef = { key: 'jour', label: 'Jour', type: 'text' };
    const date: FieldDef = { key: 'jour', label: 'Jour', type: 'date' };
    for (const jour of ['2027-03-04', '04/03/2027']) expect(fieldsGivenBack([texte], [date], { jour }, { jour: '2027-03-04' }, 'A')).toEqual({ jour });
    expect(fieldsGivenBack([texte], [date], { jour: '2027-03-04' }, { jour: '2027-03-04' }, 'A', new Set(['fields.jour']))).toEqual({});
    expect(fieldsGivenBack([texte], [texte], { jour: '2027-03-04' }, { jour: '2027-03-04' }, 'A')).toEqual({});
  });
});
