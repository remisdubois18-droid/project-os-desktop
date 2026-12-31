/** D-1091 : ce que le retour rend, fonction pure. */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { FieldDef, MethodDefinition } from '../../src/core/contracts/method';
import { migrateFieldValues, planMethodMigration } from '../../src/core/domain/migration';
import { fieldsGivenBack, itemGivenBack } from '../../src/core/domain/migration-back';
import { simpleMethod } from '../../src/core/methods/builtin';

const pays: FieldDef = { key: 'pays', label: 'Pays', type: 'enum', options: [{ key: 'fr', label: 'France' }, { key: 'it', label: 'Italie' }] };
const ville: FieldDef = { key: 'ville', label: 'Ville', type: 'enum', optionsFrom: 'pays', options: [{ key: 'paris', label: 'Paris', parents: ['fr'] }, { key: 'rome', label: 'Rome', parents: ['it'] }] };
const kept = { pays: 'fr', ville: 'paris' };

describe('D-1091 : valeurs rendues', () => {
  it('un choix lié revient seulement s’il va encore avec le choix d’aujourd’hui', () => {
    expect(fieldsGivenBack([pays, ville], [pays], kept, { pays: 'fr' }, 'A')).toEqual({ ville: 'paris' });
    expect(fieldsGivenBack([pays, ville], [pays], kept, { pays: 'it' }, 'A', new Set(['fields.pays']))).toEqual({});
  });
  it('un choix laissé de côté est annoncé avec la raison, dans un sens comme dans l’autre (D-1424)', () => {
    const aside: FieldValues = {};
    fieldsGivenBack([pays, ville], [pays], kept, { pays: 'it' }, 'A', new Set(['fields.pays']), aside);
    expect(aside).toEqual({ ville: 'paris' });
    // Le pays d'avant reviendrait, mais la ville a changé depuis : c'est lui qui reste de côté.
    const parent: FieldValues = {};
    expect(fieldsGivenBack([pays, ville], [ville], kept, { ville: 'rome' }, 'A', new Set(['fields.ville']), parent)).toEqual({});
    expect(parent).toEqual({ pays: 'fr' });

    const method = (version: string, fields: FieldDef[]): MethodDefinition => ({ ...simpleMethod, version, objectTypes: simpleMethod.objectTypes.map((t) => (t.key === 'action' ? { ...t, fields: [...t.fields, ...fields] } : t)) });
    const [left, now] = [method('1.0.0', [pays, ville]), method('1.1.0', [pays])];
    const item = { id: 'i1', ref: 'ACT-1', typeKey: 'action', title: 'A', state: 'a_faire', phase: null, deletedAt: null, fields: { pays: 'it' } } as unknown as Item;
    const given = itemGivenBack({ left, now, item, kept: { fields: kept, state: 'a_faire' }, mappings: {}, touched: new Set(['fields.pays']) })!;
    expect(given).toEqual({ fields: {}, aside: { ville: 'paris' } });
    const plan = planMethodMigration({ projectId: 'p', projectName: 'P', projectFields: {}, from: now, to: left, items: [item], given: new Map([['i1', given]]) });
    expect(plan.givenBack).toEqual([]);
    expect(plan.leftAside).toEqual([{ ref: 'ACT-1', label: 'Ville', shown: 'Paris', why: '« Paris » ne va pas avec « Italie ».' }]);
    // Rien de côté : le plan ne le dit pas.
    expect(planMethodMigration({ projectId: 'p', projectName: 'P', projectFields: {}, from: now, to: left, items: [item], given: new Map() })).not.toHaveProperty('leftAside');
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
