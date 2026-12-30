/** D-1091 : ce que le retour rend, fonction pure. */
import { describe, expect, it } from 'vitest';
import type { FieldDef } from '../../src/core/contracts/method';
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
});
