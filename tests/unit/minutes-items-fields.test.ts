/** SCR-S1 M2 : option `fields` d'une section `items` — champs choisis affichés avec leur libellé dans la ligne du brouillon. */
import { describe, expect, it } from 'vitest';
import type { MeetingTypeConfig } from '../../src/core/contracts/api/meetings';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { validateMeetingsConfig } from '../../src/core/meetings/config';
import { buildMinutes } from '../../src/core/meetings/minutes';

const method = structuredClone(simpleMethod) as MethodDefinition;
method.objectTypes.push({
  key: 'point_suivi',
  label: 'Point de suivi',
  pluralLabel: 'Points de suivi',
  refPrefix: 'PS',
  traits: [],
  fields: [
    { key: 'acteur', label: 'Acteur', type: 'enum', options: [{ key: 'sponsor', label: 'Sponsor' }, { key: 'dsi', label: 'DSI' }] },
    { key: 'resp', label: 'Responsable', type: 'text' },
    { key: 'notes', label: 'Notes', type: 'text' },
    { key: 'tags', label: 'Étiquettes', type: 'multienum', options: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }] },
  ],
  roles: { assignee: 'resp' },
});

const item = (fields: Item['fields'], ref = 'PS-1'): Item => ({
  id: ref, projectId: 'p', typeKey: 'point_suivi', ref, title: 'Titre', state: null, fields, phase: null, origin: { kind: 'manual' },
  createdAt: '', createdBy: 'x', updatedAt: '', updatedBy: 'x', rev: 1, deletedAt: null,
});

function body(fieldsOption: string[] | undefined, items: Item[]): string {
  const meetingType: MeetingTypeConfig = {
    key: 't', label: 'T',
    sections: [{ key: 's', kind: 'items', title: 'S', items: { typeKey: 'point_suivi', ...(fieldsOption ? { fields: fieldsOption } : {}) } }],
  };
  return buildMinutes({ method, meetingType, meeting: item({}, 'R-1'), agenda: [], participants: [], generalNotes: '', proposals: [], resultItems: new Map(), sectionItems: new Map([['s', items]]) })[0]!.body;
}

describe('section items : option fields', () => {
  it('sans option, la ligne est inchangée (rôles seuls)', () => {
    expect(body(undefined, [item({ acteur: 'sponsor', resp: 'Léa' })])).toBe('- PS-1 Titre (Responsable : Léa)');
  });
  it('affiche les champs choisis avec leur libellé, dans l’ordre configuré, la valeur d’une liste étant son libellé', () => {
    expect(body(['acteur', 'notes'], [item({ acteur: 'dsi', notes: 'À revoir' })])).toBe('- PS-1 Titre (Acteur : DSI, Notes : À revoir)');
    expect(body(['notes', 'acteur'], [item({ acteur: 'dsi', notes: 'À revoir' })])).toBe('- PS-1 Titre (Notes : À revoir, Acteur : DSI)');
  });
  it('un champ vide, inconnu ou déjà donné par un rôle est ignoré (jamais deux fois)', () => {
    expect(body(['acteur', 'resp', 'inconnu', 'tags'], [item({ resp: 'Léa', tags: [] })])).toBe('- PS-1 Titre (Responsable : Léa)');
  });
  it('un champ à valeurs multiples est joint par des virgules', () => {
    expect(body(['tags'], [item({ tags: ['a', 'b'] })])).toBe('- PS-1 Titre (Étiquettes : A, B)');
  });
  it('la configuration accepte `fields` et refuse une clé invalide', () => {
    const cfg = (fields: string[]) => ({ meetingTypes: [{ key: 't', label: 'T', sections: [{ key: 's', kind: 'items', title: 'S', items: { typeKey: 'x', fields } }] }] });
    expect(validateMeetingsConfig(cfg(['acteur'])).issues).toEqual([]);
    expect(validateMeetingsConfig(cfg(['Acteur !'])).config).toBeNull();
  });
});
