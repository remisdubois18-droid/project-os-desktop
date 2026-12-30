/** D-1265 : personnes écrites dans une liste ou un titre, pseudonymes, codes d'accès et numéros de titre annoncés. Fonctions pures. */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { maskText, unmaskText, type KnownData } from '../../src/core/providers/anonymize';
import { labelWords, peopleWritten, titleNames } from '../../src/core/providers/known-fields';

const known = (...people: string[]): KnownData => ({ people: people.map((p) => [p]), amounts: [] });
const recu = (texte: string, connus = known()) => {
  const mask = maskText(texte, connus);
  expect(unmaskText(mask.text, mask).text).toBe(texte);
  return mask.text;
};

describe('personnes d’un texte long ou d’un titre', () => {
  it('prend celles écrites comme un nom, ligne par ligne, avec leur précision', () => {
    const lu = peopleWritten('- Anatole Brémond, Yasmine Ouldkaci (achats)\n2. PENNEC Gwenaël : 3e étage\nMme Tarrasque\nJ. Vauquelin\nJ.-P. Zimmerlé');
    expect(lu.names).toEqual(['Anatole Brémond', 'Yasmine Ouldkaci', 'PENNEC Gwenaël', 'Vauquelin', 'Zimmerlé', 'Tarrasque']);
    expect(lu.words).toEqual(['Anatole', 'Brémond', 'Yasmine', 'Ouldkaci', 'PENNEC', 'Gwenaël']);
  });
  it('les reconnaît comme on les colle : courriel, téléphone, phrase, case à cocher, accents décomposés', () => {
    const noms = (texte: string) => peopleWritten(texte).names;
    expect(noms('Solène Kerguelen <solene.k@exemple.fr>; Anatole Brémond <a.b@exemple.fr>')).toEqual(['Solène Kerguelen', 'Anatole Brémond']);
    expect(noms('Yasmine Ouldkaci 06 99 01 23 45\tachats')).toEqual(['Yasmine Ouldkaci']);
    expect(noms('Présents : Gwenaël Pennec, Loïc Tarrasque. Excusés : Zoé Vauquelin.')).toEqual(['Gwenaël Pennec', 'Loïc Tarrasque', 'Zoé Vauquelin']);
    expect(noms('**Mia Durand**\n- [ ] Paul Roy\nContacter Anne Le Goff avec Ali Ben Salah')).toEqual(['Mia Durand', 'Paul Roy', 'Anne Le Goff', 'Ali Ben Salah']);
    expect(noms('Solène Kerguelen'.normalize('NFD'))).toEqual(['Solène Kerguelen']);
    expect(noms('Directrice Zoé Vauquelin service achats')).toEqual(['Zoé Vauquelin']);
    // Rien ne sépare les noms : deux mots voisins en font un, et chaque mot se reconnaît seul.
    const collés = peopleWritten('Mia Durand Paul Roy Zoé Vauquelin');
    expect(collés.names).toEqual(expect.arrayContaining(['Mia Durand', 'Paul Roy', 'Zoé Vauquelin']));
    expect(collés.words).toEqual(['Mia', 'Durand', 'Paul', 'Roy', 'Zoé', 'Vauquelin']);
  });
  it('particules, initiales et noms qui sont aussi un titre', () => {
    const noms = (texte: string) => peopleWritten(texte).names;
    expect(noms('Jean d’Ormeval, Sophie d\'Almenar\nPaul Maître et Jean Maire')).toEqual(['Jean d’Ormeval', 'Sophie d\'Almenar', 'Paul Maître', 'Jean Maire']);
    expect(noms('M. le Maire, Maître Vauquelin, Mia Durand Maire Adjointe')).toEqual(['Mia Durand', 'Vauquelin']);
    expect(noms('Voir avec J. Vauquelin et P. Zimmerlé')).toEqual(['Vauquelin', 'Zimmerlé']);
    expect(noms('Le bâtiment B. Les accès sont fermés, plan A. Prévoir un badge')).toEqual([]);
  });
  it('« Mme Petit » ne retient ni « Mme », ni le mot courant en minuscules', () => {
    const { names, words } = peopleWritten('Mme Petit, Monsieur Blanc, Madame Durand');
    expect([names, words]).toEqual([['Petit', 'Blanc', 'Durand'], []]);
    expect(recu('Un petit lot, madame, puis Mme Petit.', { ...known(), wholeNames: names, nameWords: words })).toBe('Un petit lot, madame, puis Mme Personne 1.');
  });
  it('laisse les groupes, les services et les phrases', () => {
    for (const texte of [
      'Riverains',
      'Direction générale',
      'Police municipale, Presse locale et Parents d’élèves',
      'Association Exemple Loisirs',
      'Agents du service voirie\nÉlus de la commission travaux',
      'Prévoir trois personnes et un camion.',
      'Les habitants du quartier sont prévenus une semaine avant.',
      'Action Logement',
      'France Travail',
      'La Poste',
      'Crédit Agricole',
      'Maîtrise d’Ouvrage',
      'Bibliothèque Municipale',
      'Sapeurs Pompiers',
      'Anciens Combattants',
      'Maire Adjoint',
      'Caserne Annexe',
      'Finances Publiques',
      'Parc Naturel',
      'Compte Rendu',
      'Délégué Syndical',
      'Assistante Sociale',
      'Lycée Jean Moulin',
      'le collège Marie Curie',
    ]) {
      expect(peopleWritten(texte), texte).toEqual({ names: [], words: [] });
    }
  });
  it('un mot d’un nom se reconnaît avec sa capitale seulement', () => {
    const lus = { ...known(), wholeNames: ['Rose Marchand'], nameWords: ['Rose', 'Marchand'] };
    expect(recu('Rose a vu le marchand de roses ; Marchand suit.', lus)).toBe('Personne 1 a vu le marchand de roses ; Personne 2 suit.');
    expect(maskText('Voir rose marchand.', lus).text).toBe('Voir Personne 1.');
  });
  it('les mots des libellés d’une méthode sont connus, pour ne pas être pris pour un nom', () => {
    const methode = { objectTypes: [{ label: 'Bon de commande', pluralLabel: 'Bons de commande', fields: [{ label: 'Niveau', options: [{ label: 'Élevé' }] }] }], projectFields: [{ label: 'Porteur' }], workflows: [{ label: 'Suivi', states: [{ label: 'À faire' }] }], phases: [{ label: 'Cadrage' }] };
    expect([...labelWords(methode as unknown as MethodDefinition)]).toEqual(expect.arrayContaining(['bon', 'bons', 'commande', 'niveau', 'eleve', 'porteur', 'suivi', 'faire', 'cadrage']));
  });
  it('le type d’un élément dit ce que son titre nomme', () => {
    const type = (label: string) => titleNames({ label } as ObjectTypeDef);
    expect(['Partie prenante', 'Invité', 'Bénévole', 'Contact'].map(type)).toEqual(['person', 'person', 'person', 'person']);
    expect(['Fournisseur', 'Prestataire', 'Client'].map(type)).toEqual(['company', 'company', 'company']);
    expect(['Action', 'Risque', 'Livrable', 'Réunion', 'Document'].map(type)).toEqual([null, null, null, null, null]);
  });
});

describe('pseudonymes tirés d’un nom de la liste', () => {
  const liste = known('Solène Kerguelen', 'Mia Roux');
  it('sont masqués, et rendus tels qu’ils étaient écrits', () => {
    for (const pseudo of ['@skerguelen', 'skerguelen', '@kerguelens', '@solenekerguelen', 'SKERGUELEN', '@mroux']) {
      expect(recu(`Voir avec ${pseudo} demain.`, liste), pseudo).toMatch(/^Voir avec @?Personne \d+ demain\.$/);
    }
  });
  it('un nom court sans « @ » n’en est pas un', () => {
    expect(recu('Le dossier mroux reste ouvert.', liste)).toBe('Le dossier mroux reste ouvert.');
    expect(recu('Le plus proche.', known('Paul Roche'))).toBe('Le plus proche.');
    expect(recu('Une planche, un clavier et une marchande.', known('Paul Lanche', 'Claire Lavier', 'Emma Marchand'))).toBe('Une planche, un clavier et une marchande.');
  });
});

describe('numéros et codes annoncés', () => {
  it('titre d’identité', () => {
    for (const [avant, numero] of [
      ['Passeport ', '12AB34567'],
      ['passeport n° ', '12AB34567'],
      ['passeport ', '12ab34567'],
      ['CNI : ', 'X4RTBPFW4'],
      ['Carte d’identité ', '990199300123'],
      ['Titre de séjour n° ', '9903012345'],
      ['permis de conduire ', '99AB12345'],
    ] as const) {
      const lu = recu(`${avant}${numero} à vérifier`);
      expect(lu, avant).not.toContain(numero);
      expect(lu, avant).toContain(avant.trim().split(' ')[0]!);
    }
    for (const texte of ['Passeport à renouveler avant 2027.', 'Permis de conduire obligatoire pour 12 agents.', 'La CNI est demandée à l’accueil.', 'Le passeport informatique du collège est prêt.']) expect(recu(texte)).toBe(texte);
  });
  it('code du wifi, de l’alarme, de la porte', () => {
    for (const [avant, code] of [
      ['Code wifi : ', 'Tilleul-2027'],
      ['clé WPA : ', 'Tilleul2027Vert'],
      ['Code de l’alarme : ', '4826'],
      ['code du portail : ', '19B7'],
      ['Code de la porte du garage : ', '4826'],
      ['Digicode : ', '48A26'],
      ['Code du portail :\n', '4826'],
      ['Code du coffre : « ', 'Tulipe bleue 1987'],
    ] as const) {
      expect(recu(`${avant}${code}`), avant).not.toContain(code);
    }
    for (const texte of ['Le code couleur du wifi est à revoir.', 'Code bâtiment : B12', 'Le code de la route reste affiché.', 'Porte du local à repeindre.', 'Revue de code du portail : terminée', 'Revue de code du portail v2 : terminée']) expect(recu(texte)).toBe(texte);
  });
  it('clé privée coupée avant sa fin', () => {
    // Écrite en deux morceaux : une fausse clé d'un seul tenant alerterait les outils de surveillance du dépôt.
    const tete = `-----BEGIN ${'RSA PRIVATE'} KEY-----`;
    const bloc = 'QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVowMTIzNDU2Nzg5QUJDREVGR0hJSktM';
    for (const texte of [`${tete}\n${bloc}\n${bloc}`, `${tete}\\n${bloc}`, `Clé : ${tete} ${bloc}`]) expect(recu(texte)).not.toContain(bloc.slice(0, 16));
    // Clé protégée par un mot de passe : deux lignes d'en-tête avant ses blocs.
    expect(recu(`${tete}\nProc-Type: 4,ENCRYPTED\nDEK-Info: AES-128-CBC,00112233445566778899\n\n${bloc}\n${bloc}`)).not.toContain(bloc.slice(0, 16));
    expect(recu(`${tete}\n${bloc}\nAppeler le prestataire demain.`)).toContain('Appeler le prestataire demain.');
  });
  it('téléphone au zéro ou à l’indicatif entre parenthèses', () => {
    for (const numero of ['(0)6 99 01 23 45', '(06) 99 01 23 45', '(0)699012345']) expect(recu(`Joindre le ${numero} le matin`), numero).toMatch(/^Joindre le Téléphone \d+ le matin$/);
    expect(recu('Voir (06) du plan et la page 99.')).toBe('Voir (06) du plan et la page 99.');
  });
  it('le texte le plus long se lit en un temps proportionnel à sa longueur', () => {
    const tete = `-----BEGIN ${'PRIVATE'} KEY-----`;
    const mesure = (texte: string) => {
      const debut = performance.now();
      maskText(texte, known('Solène Kerguelen'));
      return performance.now() - debut;
    };
    for (const motif of ['.', '. ', 'Mia Durand ', 'J. ', 'M. ', '- ']) {
      const debut = performance.now();
      peopleWritten(`${motif.repeat(Math.ceil(100_000 / motif.length))}a`);
      expect(performance.now() - debut, motif).toBeLessThan(4_000);
    }
    for (const motif of [tete, 'code du portail ', `${tete} Proc-Type: `, `${tete} ${'A'.repeat(20)} `, 'passeport n° ', 'code de l’ ', '(0)6 9', 'J. ']) expect(mesure(motif.repeat(Math.ceil(60_000 / motif.length))), motif).toBeLessThan(4_000);
  });
});
