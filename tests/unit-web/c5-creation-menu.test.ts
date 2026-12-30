/**
 * Création d'un élément (UX-N07, lot C5, D-392) : bouton principal propre à la rubrique, menu « Autre élément… » rangé par famille.
 */
import { describe, expect, it } from 'vitest';
import { familyOf, groupedCreateTypes, primaryCreateType } from '../../src/renderer/features/projects/create-menu';

const types = [
  { key: 'risque', traits: ['risk'] },
  { key: 'note', traits: [] },
  { key: 'action', traits: ['action'] },
  { key: 'ligne', traits: ['cost'] },
  { key: 'reunion', traits: ['meeting'] },
  { key: 'livrable', traits: ['deliverable'] },
  { key: 'changement', traits: ['change'] },
];

describe('bouton principal', () => {
  it('suit les types affichés (vue ou rubrique), dans leur ordre', () => {
    expect(primaryCreateType(types, ['changement', 'risque'])?.key).toBe('changement');
    expect(primaryCreateType(types, ['inconnu', 'risque'])?.key).toBe('risque');
  });
  it('D-1289 : rubrique dont aucun type ne peut être créé par la personne : aucun bouton, jamais une action à la place', () => {
    expect(primaryCreateType(types, ['campagne', 'cas_test'])).toBeUndefined();
  });
  it('liste vide (tous les types, tableau de bord) : une action, sinon le premier type', () => {
    expect(primaryCreateType(types, [])?.key).toBe('action');
    expect(primaryCreateType([{ key: 'a' }, { key: 'b' }], [])?.key).toBe('a');
  });
  it('S2 : rubrique qui ne déclare rien, aucun bouton (jamais un « + Action » hors sujet)', () => {
    expect(primaryCreateType(types, undefined)).toBeUndefined();
  });
});

describe('menu « Autre élément… »', () => {
  it('range par famille, garde l’ordre de la méthode dans une famille, sépare les familles', () => {
    const g = groupedCreateTypes(types);
    expect(g.map((x) => x.type.key)).toEqual(['action', 'livrable', 'reunion', 'risque', 'changement', 'ligne', 'note']);
    expect(g.map((x) => x.separatorBefore)).toEqual([false, false, true, true, false, true, true]);
  });
  it('D-1289 : ce que la rubrique montre vient en tête, dans son ordre ; le reste suit par famille', () => {
    const g = groupedCreateTypes(types, ['note', 'inconnu', 'risque']);
    expect(g.map((x) => x.type.key)).toEqual(['note', 'risque', 'action', 'livrable', 'reunion', 'changement', 'ligne']);
    expect(g.map((x) => x.separatorBefore)).toEqual([false, false, true, false, true, true, true]);
  });
  it('un type sans trait connu va dans la dernière famille', () => {
    expect(familyOf({ key: 'x' })).toBe(familyOf({ key: 'y', traits: ['autre'] }));
    expect(familyOf({ key: 'x' })).toBeGreaterThan(familyOf({ key: 'z', traits: ['cost'] }));
  });
});
