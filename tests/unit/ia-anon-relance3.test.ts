/**
 * IA-ANON, relance 3 (UC-41) — corrections de la relecture de suivi de la relance 2. Fonctions pures (aucun réseau,
 * aucune base).
 *
 * I1. Du français ordinaire n'est pas une forme voisine d'étiquette (liste numérotée, « Montant : 1 200 », pluriel,
 *     adresse IP, « le montant 2025 ») ; les formes voisines réelles restent refusées.
 * I2. Un « _ » ne relie pas deux mots d'un nom : une clé technique « chef_projet » ne devient pas « Chef Projet ».
 * 3.  Nom de famille seul : le dernier mot du nom (ou ce qui suit le premier mot), sauf écriture marquée (capitales,
 *     virgule) ; plus « chaque mot ».
 * M3. IBAN séparé par des espaces insécables, des tirets ou des points ; IBAN en minuscules.
 * M6. Deux options d'une liste parties sous la même étiquette : refus, jamais la première option.
 * M7. Produit flottant d'un montant arrondi.
 */
import { describe, expect, it } from 'vitest';
import { amountValue, maskText, MASK_NOTICE_LIMIT, NO_KNOWN_DATA, unmaskText, writtenIn, type KnownData } from '../../src/core/providers/anonymize';
import { optionReply } from '../../src/backend/modules/providers/fill-value';

const JEAN: KnownData = { people: [['Jean Martin']], amounts: [] };
const alone = (text: string, known: KnownData = NO_KNOWN_DATA) => maskText(text, known).text;

describe('I1 — français ordinaire : jamais une forme voisine d’étiquette', () => {
  const ORDINARY = [
    'Prévoir une salle pour 3 personnes.\n2. Relancer le fournisseur.',
    'Montant : 1 200',
    'personnes : 12',
    'Le serveur répond à l’adresse 192.168.1.10 depuis hier.',
    'Reporter le montant 2025 au budget.',
  ];

  it.each(ORDINARY.map((t) => [t]))('%j : aucune étiquette inconnue dans une réponse, masquée ou non', (text) => {
    const m = maskText('Jean Martin doit 12 500 €.', JEAN);
    expect(unmaskText(text, m).unknown).toEqual([]);
    // Connexion de ce poste (rien n'est masqué) : même règle.
    expect(unmaskText(text, writtenIn('Résumer le dossier.')).unknown).toEqual([]);
    expect(unmaskText(text, m).text).toBe(text);
  });

  it.each([['personne 1'], ['PERSONNE 1'], ['Personne n°1'], ['Personne no 1'], ['Personne numéro 1'], ['Personne-1'], ['Personne #1'], ['Personne : 1'], ['Montant a'], ['Montant : A'], ['montant A']])(
    'la forme voisine réelle « %s » reste refusée',
    (written) => {
      const m = maskText('Jean Martin doit 12 500 €.', JEAN);
      expect(unmaskText(`Voir ${written}.`, m).unknown).toEqual([written]);
    },
  );

  it('un rang suivi d’un point ou d’une virgule et d’un chiffre n’est pas un rang (nombre décimal)', () => {
    expect(unmaskText('Soit par personne 1,5 jour, ou par personne 2.5 jours.', { table: new Map(), literals: new Set() }).unknown).toEqual([]);
  });
});

describe('I2 — clé technique : « _ » ne relie pas les mots d’un nom', () => {
  const CHEF: KnownData = { people: [['Chef Projet']], amounts: [] };

  it('« chef_projet » ne part pas sous l’étiquette du compte « Chef Projet » et ne revient jamais « Chef Projet »', () => {
    const question = 'À quoi sert la clé chef_projet ?';
    const m = maskText(question, CHEF);
    expect([...m.table.values()]).not.toContain('Chef Projet');
    expect(unmaskText(m.text, m).text).toBe(question);
    for (const label of m.table.keys()) expect(unmaskText(`La clé ${label} sert au pilotage.`, m).text).not.toContain('Chef Projet');
  });

  it('le nom entier reste reconnu avec ses séparateurs ordinaires, dans l’ordre ou non', () => {
    expect(alone('Chef Projet, puis Chef-Projet et Projet, Chef.', CHEF)).toBe('Personne 1, puis Personne 1 et Personne 1.');
    expect(alone('projet_chef', CHEF)).not.toBe('Personne 1');
  });
});

describe('3 — nom de famille seul : le dernier mot, sauf écriture marquée', () => {
  it('« Chef Projet », « Camille Test » : chaque mot de quatre lettres et plus est masqué seul, quelle que soit sa casse (D-344)', () => {
    expect(alone('Le chef valide le projet.', { people: [['Chef Projet']], amounts: [] })).toBe('Le Personne 1 valide le Personne 2.');
    expect(alone('Camille relit.', { people: [['Camille Test']], amounts: [] })).toBe('Personne 1 relit.');
  });

  it('compte « Hybride Action » : « Action » et « Hybride » masqués seuls, quelle que soit la casse (D-344, sur-masquage accepté)', () => {
    const known: KnownData = { people: [['Hybride Action']], amounts: [] };
    expect(alone('le type Action de la méthode Hybride', known)).toBe('le type Personne 1 de la méthode Personne 2');
    expect(alone('le type action de la méthode hybride', known)).toBe('le type Personne 1 de la méthode Personne 2');
  });

  it('« Jean Martin » : « Martin » et « Jean » masqués seuls (D-344) ; « de La Tour » et « Tour » masqués', () => {
    expect(alone('Jean a vu Martin.', JEAN)).toBe('Personne 1 a vu Personne 2.');
    const tour: KnownData = { people: [['Anne-Sophie de La Tour']], amounts: [] };
    expect(alone('Mme de La Tour a signé.', tour)).toBe('Mme Personne 1 a signé.');
    expect(alone('Voir Tour demain.', tour)).toBe('Voir Personne 1 demain.');
  });

  it('écriture marquée : capitales (« MARTIN Jean ») ou virgule (« Martin, Jean ») désignent le nom de famille', () => {
    // Prénom et nom de famille désignés sont masqués seuls quelle que soit leur casse (D-344).
    expect(alone('jean a vu martin.', { people: [['MARTIN Jean']], amounts: [] })).toBe('Personne 1 a vu Personne 2.');
    expect(alone('jean a vu martin.', { people: [['Martin, Jean']], amounts: [] })).toBe('Personne 1 a vu Personne 2.');
  });

  it('limite levée (D-344) : « Martin Jean » sans marque — « Martin » seul part masqué aussi', () => {
    expect(alone('Jean a vu Martin.', { people: [['Martin Jean']], amounts: [] })).toBe('Personne 1 a vu Personne 2.');
  });

  it('la mention de l’aperçu dit qu’un seul mot d’un nom est masqué et que d’autres noms partent tels quels (D-344)', () => {
    expect(MASK_NOTICE_LIMIT).toContain('un seul de leurs mots de quatre lettres et plus');
    expect(MASK_NOTICE_LIMIT).toContain('sans civilité');
  });
});

describe('M3 — IBAN : séparateurs et casse', () => {
  it.each([
    ['FR76 3000 6000 0112 3456 7890 189'],
    ['FR76 3000 6000 0112 3456 7890 189'],
    ['FR76-3000-6000-0112-3456-7890-189'],
    ['FR76.3000.6000.0112.3456.7890.189'],
    ['gb29 nwbk 6016 1331 9268 19'],
    ['GB29 NWBK 6016 1331 9268 19'],
    ['nl91 abna 0417 1643 00'],
  ])('« %s » masqué sous une seule étiquette', (iban) => {
    const m = maskText(`Virement sur ${iban} avant lundi.`, NO_KNOWN_DATA);
    expect(m.text).toBe('Virement sur IBAN 1 avant lundi.');
    expect(unmaskText('Payer sur IBAN 1', m).text).toBe(`Payer sur ${iban}`);
  });

  it('même IBAN, autre séparateur ou autre casse : même étiquette', () => {
    expect(alone('gb29 nwbk 6016 1331 9268 19 puis GB29-NWBK-6016-1331-9268-19')).toBe('IBAN 1 puis IBAN 1');
  });

  it('le mot ordinaire qui suit n’est pas avalé ; la fin de phrase non plus', () => {
    expect(alone('Compte fr76 3000 6000 0112 3456 7890 189 pour lundi.')).toBe('Compte IBAN 1 pour lundi.');
    expect(alone('Compte FR76 3000 6000 0112 3456 7890 189. Merci.')).toBe('Compte IBAN 1. Merci.');
  });
});

describe('M6 — deux options parties sous la même étiquette : refus', () => {
  const restore = (t: string) => t.replace(/Personne 1/g, 'Jean Martin').replace(/Montant A/g, '500 €');

  it('« Jean Martin » / « MARTIN Jean » : la réponse ne désigne aucune des deux', () => {
    expect(optionReply('Personne 1', ['Personne 1', 'Personne 1'], ['Jean Martin', 'MARTIN Jean'], restore)).toBeNull();
    expect(optionReply('- Basse\n- Personne 1', ['Basse', 'Personne 1', 'Personne 1'], ['Basse', 'Jean Martin', 'MARTIN Jean'], restore)).toBeNull();
  });

  it('« 500 € » / « 500,00 € » : refus aussi', () => {
    expect(optionReply('Montant A', ['Montant A', 'Montant A'], ['500 €', '500,00 €'], restore)).toBeNull();
  });

  it('une option non ambiguë de la même liste reste désignée', () => {
    expect(optionReply('Basse', ['Basse', 'Personne 1', 'Personne 1'], ['Basse', 'Jean Martin', 'MARTIN Jean'], restore)).toBe('Basse');
  });
});

describe('M7 — montant : produit arrondi', () => {
  it.each([
    ['1,2 k€', 1200],
    ['8,2 Md€', 8200000000],
    ['1,15 M€', 1150000],
    ['2,3 millions d’euros', 2300000],
  ])('« %s » vaut exactement %d', (written, value) => {
    expect(amountValue(written)).toBe(value);
  });
});
