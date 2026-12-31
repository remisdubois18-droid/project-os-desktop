/**
 * Plusieurs personnes dans une case ou sur une tâche importée (D-1525 ; UC-06, UC-18) : ce qui se découpe, ce qui reste un seul nom, et les parts.
 */
import { describe, expect, it } from 'vitest';
import { namedResources, nameKey, partsOfPeople, peopleColumn, sharesText, fullShares, taskPeople, withoutUnits } from '../../src/core/imports/several-people';

const read = (cells: string[], listed: string[] = []) => {
  const names = new Set(listed.map(nameKey));
  const cell = peopleColumn(cells, (n) => names.has(nameKey(n)));
  return cells.map((c) => ((r) => (r.doubt ? ['?', ...r.people.map((p) => p.name)] : r.people.map((p) => p.name)))(cell(c)));
};

describe('case qui nomme plusieurs personnes', () => {
  it('le point-virgule, la barre verticale et le retour à la ligne séparent toujours', () => {
    expect(read(['Camille Martin;Karim Haddad', 'Camille | Karim', 'Camille Martin\nKarim Haddad', ' ; '])).toEqual([['Camille Martin', 'Karim Haddad'], ['Camille', 'Karim'], ['Camille Martin', 'Karim Haddad'], []]);
  });

  it('la virgule sépare des noms complets ou connus, jamais « Nom, Prénom »', () => {
    expect(read(['Camille Martin, Karim Haddad'])).toEqual([['Camille Martin', 'Karim Haddad']]);
    expect(read(['Camille / Karim', 'Camille', 'Karim'])).toEqual([['Camille', 'Karim'], ['Camille'], ['Karim']]);
    expect(read(['Martin, Camille', 'Haddad, Karim'])).toEqual([['?', 'Martin, Camille'], ['?', 'Haddad, Karim']]);
    // Un nom et un prénom composés ne trompent pas une colonne écrite « Nom, Prénom ».
    expect(read(['Martin, Camille', 'Haddad, Karim', 'De La Tour, Anne Marie'])[2]).toEqual(['?', 'De La Tour, Anne Marie']);
    // Le nom entier est déjà celui d'une personne de la liste.
    expect(read(['Martin, Camille'], ['Martin, Camille'])).toEqual([['Martin, Camille']]);
  });

  it('« et » ne sépare que des personnes connues', () => {
    expect(read(['Achats et Marchés'])).toEqual([['Achats et Marchés']]);
    expect(read(['Camille Martin et Karim Haddad'])).toEqual([['?', 'Camille Martin et Karim Haddad']]);
    expect(read(['Camille Martin et Karim Haddad'], ['karim haddad'])).toEqual([['Camille Martin', 'Karim Haddad']]);
    expect(read(['Camille Martin, Karim Haddad et Inès Petit'])).toEqual([['Camille Martin', 'Karim Haddad', 'Inès Petit']]);
  });

  it('la part écrite après le nom n’en fait pas partie', () => {
    const cell = peopleColumn(['Camille[50 %],Karim'], () => false)('Camille[50 %],Karim');
    expect(cell.people).toEqual([{ name: 'Camille', weight: 50 }, { name: 'Karim', weight: 100 }]);
    expect(withoutUnits('Camille[50%]; Karim [25 %]')).toBe('Camille; Karim');
  });
});

describe('ressources d’une tâche', () => {
  const a = (name: string, units: number | null, work: number | null, thing = false) => ({ name, units, work, thing });

  it('les heures pèsent d’abord, sinon la part de temps ; un matériel n’est pas une personne', () => {
    expect(taskPeople([a('Camille', 1, 30), a('Karim', 1, 10), a('Béton', 4, 0, true)])).toEqual({ people: [{ name: 'Camille', weight: 30 }, { name: 'Karim', weight: 10 }], things: ['Béton'] });
    expect(taskPeople([a('Camille', 1, 0), a('Karim', 0.5, 0)])!.people).toEqual([{ name: 'Camille', weight: 1 }, { name: 'Karim', weight: 0.5 }]);
    expect(taskPeople([a('Camille', null, null), a('Camille', null, null)])!.people).toEqual([{ name: 'Camille', weight: null }]);
    expect(taskPeople([])).toBeNull();
  });

  it('un nom de ressource qui contient une virgule reste entier', () => {
    const names = new Set(['Martin, Camille', 'Karim Haddad'].map(nameKey));
    expect(namedResources('Martin, Camille[50%],Karim Haddad', names).map((r) => [r.name, r.units])).toEqual([['Martin, Camille', 0.5], ['Karim Haddad', 1]]);
  });

  it('le reste revient à la première personne ; le total ne dépasse jamais 100 %', () => {
    const shares = (...weights: (number | null)[]) => partsOfPeople(weights.map((weight, i) => ({ name: `P${i}`, weight })));
    expect(shares(1, 0.5).parts).toEqual([{ name: 'P1', percent: 33.33 }]);
    expect(shares(null, null, null).parts.map((p) => p.percent)).toEqual([33.33, 33.33]);
    expect(shares(0, 1, 2).parts).toEqual([{ name: 'P1', percent: 33.34 }, { name: 'P2', percent: 66.66 }]);
    expect(shares(1, 0, 1)).toMatchObject({ parts: [{ name: 'P2', percent: 50 }], left: ['P1'] });
    expect(shares(...Array.from({ length: 23 }, () => 1))).toMatchObject({ left: ['P21', 'P22'] });
    expect(sharesText(fullShares('P0', shares(1, 0.5).parts))).toBe('P0 66,67 %, P1 33,33 %');
  });
});
