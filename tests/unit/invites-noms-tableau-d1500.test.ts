/** D-1500 : une liste d'invités collée range bien ses colonnes et ne perd rien en silence ; un nom se reconnaît dans un sens ou dans l'autre. */
import { describe, expect, it } from 'vitest';
import { findsName, nameKey } from '../../src/core/domain/person-name';
import { sharePerson } from '../../src/core/domain/same-time';
import { DOOR_SCRIPT } from '../../src/backend/util/phone-pages/door-script';
import { readGuestLines } from '../../src/core/guests';

const table = (...rows: string[][]) => rows.map((r) => r.join('\t')).join('\r\n');
const claire = { name: 'Claire Martin', organisation: 'Atelier du Lac', email: 'claire@exemple.test' };
const jean = { name: 'Jean Dupont', organisation: null, email: null };

describe('tableau collé', () => {
  it.each([
    ['nom devant', [['Nom', 'Prénom', 'Organisation', 'Courriel'], ['Martin', 'Claire', 'Atelier du Lac', 'claire@exemple.test'], ['Dupont', 'Jean', '', '']]],
    ['prénom devant', [['Prénom', 'NOM', 'E-mail', 'Société'], ['Claire', 'Martin', 'claire@exemple.test', 'Atelier du Lac'], ['Jean', 'Dupont', '', '']]],
    ['nom entier', [['Organisme', 'Nom et prénom', 'Adresse e-mail'], ['Atelier du Lac', 'Claire Martin', 'claire@exemple.test'], ['', 'Jean Dupont', '']]],
    ['un titre au-dessus', [['Liste des invités', '', '', ''], ['Nom', 'Prénom', 'Structure', 'Mail'], ['Martin', 'Claire', 'Atelier du Lac', 'claire@exemple.test'], ['Dupont', 'Jean', '', '']]],
  ])('la ligne de titres range les colonnes : %s', (_, rows) => {
    const read = readGuestLines(table(...rows));
    expect(read.lines).toEqual([claire, jean]);
    expect([read.unnamed, read.secondIsFirstName]).toEqual([[], null]);
  });
  it('ce qui n’est pas repris est dit, colonne vide comprise à part', () => {
    const read = readGuestLines(table(['Civilité', 'Nom', 'Prénom', 'Fonction', 'Téléphone', 'Organisation'], ['Mme', 'Martin', 'Claire', 'Directrice', '', 'Atelier du Lac'], ['', '', '', 'Stagiaire', '', '']));
    expect(read.lines).toEqual([{ ...claire, email: null }]);
    expect(read.left).toEqual(['Civilité', 'Fonction']);
    expect(read.unnamed).toEqual(['Stagiaire']);
  });
  it('les mêmes titres avec des points-virgules, et une case de plusieurs lignes', () => {
    expect(readGuestLines('Nom;Prénom;Organisation\nMartin;Claire;Atelier du Lac').lines).toEqual([{ ...claire, email: null }]);
    expect(readGuestLines('Nom\tOrganisation\nClaire Martin\t"Atelier\ndu Lac"').lines).toEqual([{ ...claire, email: null }]);
  });
  it('deux adresses dans une ligne du tableau : une seule personne, la seconde adresse est dite', () => {
    const titled = readGuestLines(table(['Nom', 'Courriel', 'Mail'], ['Claire Martin', 'claire@exemple.test', 'perso@exemple.test']));
    expect(titled).toMatchObject({ lines: [{ ...claire, organisation: null }], left: ['Mail'] });
    expect(readGuestLines('Claire Martin\tclaire@exemple.test\tperso@exemple.test')).toMatchObject({ lines: [{ ...claire, organisation: null }], left: ['perso@exemple.test'] });
  });
  it('sans titres, « Martin | Claire | … » se lit prénom en deuxième, sauf avis contraire', () => {
    const text = table(['Martin', 'Claire', 'Atelier du Lac', 'claire@exemple.test'], ['Dupont', 'Jean', '', '']);
    expect(readGuestLines(text)).toMatchObject({ lines: [claire, jean], secondIsFirstName: true });
    expect(readGuestLines(text, false)).toMatchObject({ lines: [{ name: 'Martin', organisation: 'Claire' }, { name: 'Dupont', organisation: 'Jean' }], left: ['Atelier du Lac'], secondIsFirstName: false });
  });
  it('sans titres et sans doute possible, la question ne se pose pas', () => {
    expect(readGuestLines('Claire Martin ; Atelier du Lac ; claire@exemple.test\nJean Dupont').secondIsFirstName).toBeNull();
    expect(readGuestLines('Martin ; Atelier').secondIsFirstName).toBeNull();
    expect(readGuestLines('Martin ; Atelier\nDupont ; Accueil')).toMatchObject({ lines: [{ name: 'Martin', organisation: 'Atelier' }, { name: 'Dupont', organisation: 'Accueil' }], secondIsFirstName: false });
  });
  it('plusieurs personnes sur une seule ligne, sans adresse', () => {
    const names = (text: string) => readGuestLines(text).lines.map((l) => l.name);
    expect(names('Martin Claire; Dupont Jean; Petit Zoé')).toEqual(['Martin Claire', 'Dupont Jean', 'Petit Zoé']);
    expect(names('Claire Martin, Jean Dupont, Zoé Petit')).toEqual(['Claire Martin', 'Jean Dupont', 'Zoé Petit']);
    expect(names('Alix Noir, chargée de mission, Service Achats')).toHaveLength(1);
    expect(readGuestLines('Claire Martin ; Atelier du Lac ; directrice')).toMatchObject({ lines: [{ ...claire, email: null }], left: ['directrice'] });
  });
});

describe('tableau collé : ce qui trompait la lecture', () => {
  const said = (text: string) => {
    const read = readGuestLines(text);
    return { lines: read.lines.map((l) => [l.name, l.organisation, l.email].filter(Boolean).join(' | ')), left: read.left };
  };
  it.each([
    ['Nom\nClaire Martin ; Agence ; c@x.test\nJean Dupont ; Lac', ['Claire Martin | Agence | c@x.test', 'Jean Dupont | Lac']],
    ['Nom\nClaire Martin <c@x.test>, Jean Dupont <j@x.test>; Zoé Petit <z@x.test>', ['Claire Martin | c@x.test', 'Jean Dupont | j@x.test', 'Zoé Petit | z@x.test']],
    ['Participants :\nClaire Martin ; Lac', ['Claire Martin | Lac']],
    ['Invités\nNom\tPrénom\tOrganisation\tCourriel\nMartin\tClaire\tLac\tc@x.test', ['Claire Martin | Lac | c@x.test']],
    ['Invités :\nMartin Claire; Dupont Jean; Petit Zoé', ['Martin Claire', 'Dupont Jean', 'Petit Zoé']],
  ])('un intitulé seul ne dit rien des colonnes : %j', (text, lines) => expect(said(text)).toEqual({ lines, left: [] }));
  it.each([
    ['Nom\tPrénom\tOrganisation\tInvité\nMartin\tClaire\tLac\toui', 'Claire Martin | Lac', ['Invité']],
    ['Nom\tPrénom\tContact\nMartin\tClaire\t06 00 00 00 00', 'Claire Martin', ['Contact']],
    ['Participants\tNom\tPrénom\n2\tMartin\tClaire', 'Claire Martin', ['Participants']],
    ['Nom\tEntité\nClaire Martin\tLac', 'Claire Martin | Lac', []],
    ['Nom\tFonction\tTéléphone\nClaire Martin\tDirectrice\t', 'Claire Martin', ['Fonction']],
    ['Nom;Ville\nClaire Martin;Valexemple', 'Claire Martin', ['Ville']],
    ['Invité\tFonction\nClaire Martin\tDirectrice', 'Claire Martin', ['Fonction']],
    ['Participants\tFonction\tTéléphone\nClaire Martin\tDirectrice\t01', 'Claire Martin', ['Fonction', 'Téléphone']],
    ['N°\tInvité\tOrganisation\n1\tClaire Martin\tLac', 'Claire Martin | Lac', ['N°']],
    ['Nom\tPrénom\t\nMartin\tClaire\tAgence', 'Claire Martin', ['colonne sans titre (« Agence »)']],
    ['Nom\tPrénom\nMartin\tClaire\tAgence', 'Claire Martin', ['colonne sans titre (« Agence »)']],
    ['Nom\tCourriel\nClaire Martin\tc@x.test; perso@y.test', 'Claire Martin | c@x.test', ['perso@y.test']],
    ['Nom\tCourriel\nClaire Martin\tclaire.martin@agence', 'Claire Martin', ['claire.martin@agence']],
  ])('chaque colonne à sa place, ou dite : %j', (text, line, left) => expect(said(text)).toEqual({ lines: [line], left }));
  it.each(['Claire Martin; Agence du Lac; Service Achats', 'Claire Martin ; Atelier du Lac ; Pôle Bâtiment', 'Claire Martin, Agence du Lac, Service Achats'])('une personne et ses deux services : %s', (text) => expect(readGuestLines(text).lines).toHaveLength(1));
  it('la question du prénom se pose dès qu’une ligne du tableau s’écrit ainsi', () => {
    expect(readGuestLines('Le Gall\tÉlodie\tVoirie\nDupont\tJean\tDSI')).toMatchObject({ secondIsFirstName: true, lines: [{ name: 'Élodie Le Gall', organisation: 'Voirie' }, { name: 'Jean Dupont', organisation: 'DSI' }] });
    expect(readGuestLines('Martin\tClaire\tc@x.test').secondIsFirstName).toBe(false);
    expect(readGuestLines('Martin\tAgence\tDSI')).toMatchObject({ secondIsFirstName: false, lines: [{ name: 'Martin', organisation: 'Agence' }], left: ['DSI'] });
  });
  it('une ligne de personne n’est pas prise pour des titres, un nom complet n’est pas réuni au mot suivant', () => {
    expect(said('Paul Roux\tDirection\tParticipant\nAnne Noir\tDirection\tInvité')).toEqual({ lines: ['Paul Roux | Direction', 'Anne Noir | Direction'], left: ['Participant', 'Invité'] });
    expect(readGuestLines('Claire Martin\tAgence\tDSI\nZoé\tLac\tAccueil')).toMatchObject({ secondIsFirstName: false, lines: [{ name: 'Claire Martin', organisation: 'Agence' }, { name: 'Zoé', organisation: 'Lac' }] });
  });
  it.each(['', 'Civilité\tNom\tOrganisation\n'])('deux conjoints sans prénom restent deux personnes : %j', (titles) => {
    expect(said(`${titles}M.\tDupont\tLac\nMme\tDupont\tLac`)).toEqual({ lines: ['M. Dupont | Lac', 'Mme Dupont | Lac'], left: [] });
  });
  it('sans titres, un numéro ou une civilité devant ne prend pas la place du nom', () => {
    expect(said('1\tMartin\tClaire\tLac\n2\tDupont\tJean\tDSI')).toEqual({ lines: ['Claire Martin | Lac', 'Jean Dupont | DSI'], left: [] });
    expect(said('Mme\tMartin\tClaire\tLac')).toEqual({ lines: ['Claire Martin | Lac'], left: ['Mme'] });
  });
});

describe('nom d’une personne', () => {
  it.each([
    ['Jean Dupont', 'DUPONT Jean'],
    ['Élodie Le Gall', 'le gall elodie'],
    ['Jean-Pierre Roux', 'M. Roux Jean Pierre'],
    ['Sean O’Connor', "O'Connor Sean"],
    ['Mme Élodie Le Gall', 'Le Gall Elodie'],
    ['M.Paul Roux', 'Roux Paul'],
  ])('%s et %s : la même personne', (a, b) => expect(nameKey(a)).toBe(nameKey(b)));
  it.each([
    ['M. Roux', 'Mme Roux'],
    ['M. Le Gall', 'Mme Le Gall'],
    ['M. Da Silva', 'Mme Da Silva'],
    ['M. Roux-Martin', 'Mme Roux-Martin'],
    ['M. D’Arc', 'Mme D’Arc'],
    ['M. & Mme Roux', 'Mme Roux'],
    ['Jean Dupont', 'Jeanne Dupont'],
    ['★', '☆'],
  ])('%s et %s : deux personnes', (a, b) => expect(nameKey(a)).not.toBe(nameKey(b)));
  it.each(['Dupont Jean', 'DUPONT J', 'dupont', 'pont', 'M. Dupont', 'agence dupont', '', ' '])('« %s » trouve Jean Dupont, Agence', (text) => expect(findsName('Jean Dupont Agence', text)).toBe(true));
  it.each(['Durand Jean', 'Dupont K', '★', 'antma'])('« %s » ne le trouve pas', (text) => expect(findsName('Jean Dupont Agence', text)).toBe(false));
  it('une apostrophe droite, courbe ou oubliée', () => {
    for (const text of ["o'connor", 'O’Connor', 'oconnor', 'connor sean']) expect(findsName('Sean O’Connor', text)).toBe(true);
  });
  it('dans le programme, la même personne écrite dans l’autre sens, avec « M. » ou une virgule', () => {
    for (const other of ['Roux Paul', 'M. Paul Roux', 'Roux, Paul', 'Alix Noir et Paul ROUX']) expect(sharePerson('Paul Roux', other)).toBe(true);
    for (const [a, b] of [['Roux, Paul', 'Roux, Anne'], ['M. Roux', 'Mme Roux'], ['Paul Roux', 'Paul Petit'], ['Dupont-Martin, Alix', 'Dupont-Martin, Bruno'], ['M. Le Gall', 'Mme Le Gall']] as const) expect(sharePerson(a, b)).toBe(false);
  });
  it('la page d’accueil du téléphone cherche avec la même règle', () => {
    const own = DOOR_SCRIPT.slice(DOOR_SCRIPT.indexOf('  var CIVILITIES'), DOOR_SCRIPT.indexOf('  function whole('));
    const finds = new Function(`${own} return function (text, wanted) { return finds(wordsOf(text), soughtIn(wanted)); };`)() as typeof findsName;
    for (const text of ['Jean Dupont Agence', 'Élodie Le Gall', 'Sean O’Connor', 'M. Paul Roux', 'Œuvre Læticia'])
      for (const wanted of ['Dupont Jean', 'DUPONT J', 'pont', 'M. Dupont', 'le gall elodie', "o'connor", 'oconnor', 'roux p', 'oeuvre', 'laeticia', 'me', 'Durand', 'agence dupont', 'antma', 'du pont']) expect([text, wanted, finds(text, wanted)]).toEqual([text, wanted, findsName(text, wanted)]);
  });
});
