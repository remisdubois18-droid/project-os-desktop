/**
 * Plusieurs personnes dans une case ou sur une tâche importée (D-1525 ; UC-06, UC-18) : ce qui se découpe, ce qui reste un seul nom, et les parts.
 */
import { describe, expect, it } from 'vitest';
import { namedResources, nameKey, partsOfPeople, peopleColumn, sharesText, fullShares, taskPeople, withoutUnits } from '../../src/core/imports/several-people';

const read = (cells: string[], listed: string[] = []) => {
  const names = new Set(listed.map(nameKey));
  const cell = peopleColumn(cells, (n) => names.has(nameKey(n)));
  // « ? » : laissé entier avec un doute ; « ! » : découpé d'après la forme des noms, et dit.
  return cells.map((c) => ((r) => [...(r.doubt ? ['?'] : []), ...(r.guess ? ['!'] : []), ...r.people.map((p) => p.name)])(cell(c)));
};

describe('case qui nomme plusieurs personnes', () => {
  it('le point-virgule, la barre verticale et le retour à la ligne séparent toujours', () => {
    expect(read(['Camille Martin;Karim Haddad', 'Camille | Karim', 'Camille Martin\nKarim Haddad', ' ; '])).toEqual([['Camille Martin', 'Karim Haddad'], ['Camille', 'Karim'], ['Camille Martin', 'Karim Haddad'], []]);
  });

  it('la virgule sépare des noms complets ou connus, jamais « Nom, Prénom »', () => {
    expect(read(['Camille Martin, Karim Haddad'])).toEqual([['!', 'Camille Martin', 'Karim Haddad']]);
    expect(read(['Camille Martin, Karim Haddad', 'Camille Martin'], ['Karim Haddad'])[0]).toEqual(['Camille Martin', 'Karim Haddad']);
    expect(read(['Camille Martin/Karim Haddad', 'N/A'])).toEqual([['!', 'Camille Martin', 'Karim Haddad'], ['N/A']]);
    expect(read(['Camille / Karim', 'Camille', 'Karim'])).toEqual([['Camille', 'Karim'], ['Camille'], ['Karim']]);
    expect(read(['Martin, Camille', 'Haddad, Karim'])).toEqual([['?', 'Martin, Camille'], ['?', 'Haddad, Karim']]);
    // Un nom et un prénom composés ne trompent pas une colonne écrite « Nom, Prénom ».
    expect(read(['Martin, Camille', 'Haddad, Karim', 'De La Tour, Anne Marie'])[2]).toEqual(['?', 'De La Tour, Anne Marie']);
    // Le nom entier est déjà celui d'une personne de la liste.
    for (const name of ['Martin, Camille', 'Le Goff, Anne Marie', 'Équipe Nord / Équipe Sud', 'Achats et Marchés']) expect(read([name], [name]), name).toEqual([[name]]);
    // Personne inventée par un import d'avant : ses deux personnes, connues elles aussi, l'emportent.
    expect(read(['Camille Martin, Karim Haddad'], ['Camille Martin, Karim Haddad', 'Camille Martin', 'Karim Haddad'])).toEqual([['Camille Martin', 'Karim Haddad']]);
  });

  it('un nom en capitales suivi d’un prénom, une fonction ou une case ambiguë ne se découpent pas', () => {
    expect(read(['LE GOFF, Anne Marie'])).toEqual([['?', 'LE GOFF, Anne Marie']]);
    expect(read(['Martin, Camille', 'Le Goff, Anne Marie'])[1]).toEqual(['?', 'Le Goff, Anne Marie']);
    expect(read(['Camille Martin, Chef de projet', 'Karim Haddad, Directeur technique'])).toEqual([['?', 'Camille Martin, Chef de projet'], ['?', 'Karim Haddad, Directeur technique']]);
    expect(read(['Camille de La Tour, Inès d’Artois'])).toEqual([['!', 'Camille de La Tour', 'Inès d’Artois']]);
    // Le point-virgule sépare déjà : la virgule est dans le nom.
    expect(read(['Martin, Camille; Haddad, Karim'])).toEqual([['Martin, Camille', 'Haddad, Karim']]);
  });

  it('ce qui n’a aucune lettre n’est pas une personne à côté d’un nom', () => {
    expect(read(['Camille Martin\n06 12 34 56 78', 'Camille Martin; ?', 'Camille Martin,', '1204'])).toEqual([['Camille Martin'], ['Camille Martin'], ['Camille Martin'], ['1204']]);
  });

  it('« et » ne sépare que des personnes connues', () => {
    expect(read(['Achats et Marchés'])).toEqual([['Achats et Marchés']]);
    expect(read(['Camille Martin et Karim Haddad'])).toEqual([['?', 'Camille Martin et Karim Haddad']]);
    expect(read(['Camille Martin et Karim Haddad'], ['karim haddad'])).toEqual([['!', 'Camille Martin', 'Karim Haddad']]);
    expect(read(['Camille Martin, Karim Haddad et Inès Petit'])).toEqual([['!', 'Camille Martin', 'Karim Haddad', 'Inès Petit']]);
  });

  it('la part écrite après le nom n’en fait pas partie', () => {
    const cell = peopleColumn(['Camille[50 %],Karim'], () => false)('Camille[50 %],Karim');
    expect(cell.people).toEqual([{ name: 'Camille', weight: 50, part: true }, { name: 'Karim', weight: 100 }]);
    expect(withoutUnits('Camille[50%]; Karim [25 %]')).toBe('Camille; Karim');
    expect(withoutUnits('Camille[0,5],Béton[3 m3],Karim')).toBe('Camille; Karim');
    // Écriture française de Microsoft Project : le point-virgule sépare, la virgule est dans le nom.
    const cells = ['Martin, Camille[50%];Haddad, Karim[50%]', 'Martin, Camille[50%]'];
    const french = peopleColumn(cells, () => false);
    expect(cells.map((c) => french(c).people.map((p) => p.name))).toEqual([['Martin, Camille', 'Haddad, Karim'], ['Martin, Camille']]);
    // Parts écrites en décimal, matériel et sa quantité.
    const all = (c: string, listed = false) => peopleColumn([c], () => listed)(c);
    expect(all('Camille Martin[0,5];Karim Haddad[0,25]').people.map((p) => [p.name, p.weight])).toEqual([['Camille Martin', 50], ['Karim Haddad', 25]]);
    expect(all('Camille Martin[50%];Béton[3 m3];Sable[12]')).toMatchObject({ people: [{ name: 'Camille Martin' }], things: ['Béton', 'Sable'] });
  });

  it('le temps de lecture reste proportionné à la taille de la case', () => {
    const t0 = Date.now();
    const cells = [`Camille${' '.repeat(400_000)}Martin`, Array.from({ length: 20_000 }, (_, i) => `Camille Martin${'abcdefghij'[i % 10]!}${i}`).join(';'), '['.repeat(200_000), ', '.repeat(200_000), `${'a '.repeat(200_000)}]`];
    const cell = peopleColumn(cells, () => false);
    expect(cells.map((c) => cell(c).people.length)).toEqual([1, 20_000, 1, 0, 1]);
    expect(taskPeople(Array.from({ length: 50_000 }, (_, i) => ({ name: `P${i}`, thing: false, units: 1, work: 7 })))!.people).toHaveLength(50_000);
    cells.forEach((c) => withoutUnits(c));
    expect(Date.now() - t0).toBeLessThan(5000);
  });
});

describe('ressources d’une tâche', () => {
  const a = (name: string, units: number | null, work: number | null, thing = false) => ({ name, units, work, thing });

  it('les heures pèsent d’abord, sinon la part de temps ; un matériel n’est pas une personne', () => {
    expect(taskPeople([a('Camille', 1, 30), a('Karim', 1, 10), a('Béton', 4, 0, true)])).toEqual({ people: [{ name: 'Camille', weight: 30 }, { name: 'Karim', weight: 10 }], things: ['Béton'] });
    expect(taskPeople([a('Camille', 1, 0), a('Karim', 0.5, 0)])!.people).toEqual([{ name: 'Camille', weight: 1 }, { name: 'Karim', weight: 0.5, part: true }]);
    expect(taskPeople([a('Camille', null, null), a('Camille', null, null)])!.people).toEqual([{ name: 'Camille', weight: null }]);
    expect(taskPeople([])).toBeNull();
  });

  it('un nom de ressource qui contient une virgule reste entier', () => {
    const names = new Set(['Martin, Camille', 'Karim Haddad'].map(nameKey));
    expect(namedResources('Martin, Camille[50%],Karim Haddad', names).map((r) => [r.name, r.units])).toEqual([['Martin, Camille', 0.5], ['Karim Haddad', 1]]);
    expect(namedResources('Camille[0,5],Béton[3 m3],Sable[4]', names).map((r) => [r.name, r.units, r.thing])).toEqual([['Camille', 0.5, false], ['Béton', 1, true], ['Sable', 4, true]]);
  });

  it('le reste revient à la première personne ; le total ne dépasse jamais 100 %', () => {
    const shares = (...weights: (number | null)[]) => partsOfPeople(weights.map((weight, i) => ({ name: `P${i}`, weight })));
    expect(shares(1, 0.5).parts).toEqual([{ name: 'P1', percent: 33.33 }]);
    expect(shares(null, null, null).parts.map((p) => p.percent)).toEqual([33.33, 33.33]);
    expect(shares(0, 1, 2).parts).toEqual([{ name: 'P1', percent: 33.34 }, { name: 'P2', percent: 66.66 }]);
    expect(shares(1, 0, 1)).toMatchObject({ parts: [{ name: 'P2', percent: 50 }], left: ['P1'] });
    expect(shares(...Array.from({ length: 23 }, () => 1))).toMatchObject({ left: [], over: ['P21', 'P22'] });
    // Une part écrite dans le fichier est un choix ; des noms seuls ou à plein temps n'en sont pas un.
    expect(partsOfPeople([{ name: 'A', weight: 50, part: true }, { name: 'B', weight: 50, part: true }]).even).toBe(false);
    expect(shares(1, 1).even).toBe(true);
    expect(sharesText(fullShares('P0', shares(1, 0.5).parts))).toBe('P0 66,67 %, P1 33,33 %');
  });
});
