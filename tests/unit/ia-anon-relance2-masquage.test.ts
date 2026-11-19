/**
 * IA-ANON, relance 2 (UC-41) — corrections de la relecture de suivi, masquage pur (aucun réseau, aucune base).
 *
 * 1. Un nom seul reçoit sa propre étiquette, retraduite par le mot tel qu'il était écrit, jamais par le nom entier.
 * 2. Adresses : quantième ou date dans la voie, voie sans numéro suivie d'un code postal, code postal après un saut de
 *    ligne ou un tiret, voie en minuscules.
 * 4. Forme voisine d'une étiquette dans une réponse : rendue comme inconnue, jamais retraduite ni laissée passer.
 * 6. Téléphones et montants d'autres formes, IBAN, lecture d'un montant en nombre, nom écrit sans marque (règle revue
 *    à la relance 3 : le dernier mot seulement).
 */
import { describe, expect, it } from 'vitest';
import { amountValue, maskNotices, maskText, MASK_NOTICE_LIMIT, NO_KNOWN_DATA, sourcePartsOf, unmaskText, type KnownData } from '../../src/core/providers/anonymize';

const JEAN: KnownData = { people: [['Jean Martin']], amounts: [] };
const alone = (text: string, known: KnownData = NO_KNOWN_DATA) => maskText(text, known).text;

describe('1 — nom seul : sa propre étiquette, retraduite par le mot écrit', () => {
  it('« Mme Martin (Sophie, RH) » avec « Jean Martin » connu revient « Mme Martin », jamais « Mme Jean Martin »', () => {
    const m = maskText('Appeler Mme Martin (Sophie, RH).', JEAN);
    expect(m.text).toBe('Appeler Mme Personne 1 (Sophie, RH).');
    expect(m.table.get('Personne 1')).toBe('Martin');
    expect(unmaskText('Rappeler Mme Personne 1 demain.', m).text).toBe('Rappeler Mme Martin demain.');
    expect(unmaskText(m.text, m).text).toBe('Appeler Mme Martin (Sophie, RH).');
  });

  it('le nom entier et le nom seul ont deux étiquettes : le nom seul ne désigne jamais la personne entière', () => {
    const m = maskText('Jean Martin écrit ; Martin relit.', JEAN);
    expect(m.text).toBe('Personne 1 écrit ; Personne 2 relit.');
    expect(m.table.get('Personne 1')).toBe('Jean Martin');
    expect(m.table.get('Personne 2')).toBe('Martin');
  });

  it('un compte « Service Technique » n’altère pas « étude technique » au retour', () => {
    const known: KnownData = { people: [['Service Technique']], amounts: [] };
    const text = 'Lancer l’étude technique avant la fin du mois.';
    const m = maskText(text, known);
    expect(m.text).not.toContain('technique');
    expect(unmaskText(m.text, m).text).toBe(text);
    expect(unmaskText('Personne 1 : à planifier.', m).text).toBe('technique : à planifier.');
  });
});

describe('6 — nom écrit sans marque (ni capitales, ni virgule)', () => {
  it('« Martin Jean » : le dernier mot est pris pour le nom de famille (relance 3 ; limite écrite au guide)', () => {
    // La relance 2 masquait chaque mot de quatre lettres ou plus ; décision de l'orchestrateur à la relance 3 : le dernier
    // mot seulement, sauf écriture marquée (« MARTIN Jean », « Martin, Jean »).
    const known: KnownData = { people: [['Martin Jean']], amounts: [] };
    const m = maskText('Jean a vu Martin.', known);
    expect(m.text).toBe('Personne 1 a vu Martin.');
    expect(unmaskText(m.text, m).text).toBe('Jean a vu Martin.');
  });

  it('ordre connu (« MARTIN Jean », « Martin, Jean ») : le prénom seul reste ; un mot de moins de quatre lettres reste', () => {
    expect(alone('Jean a vu Martin.', { people: [['MARTIN Jean']], amounts: [] })).toBe('Jean a vu Personne 1.');
    expect(alone('Jean a vu Martin.', { people: [['Martin, Jean']], amounts: [] })).toBe('Jean a vu Personne 1.');
    expect(alone('Luc et Roy.', { people: [['Luc Roy']], amounts: [] })).toBe('Luc et Roy.');
  });
});

describe('2 — adresses postales', () => {
  it.each([
    ['12 rue du 8 Mai 1945, 01234 Exempleville'],
    ['3 rue du 14 Juillet'],
    ['5 avenue du 11 Novembre'],
    ['7 place du 1er Mai'],
    ['2 rue du 19 mars 1962, 01234 Exempleville'],
  ])('quantième ou date dans la voie : « %s » part en entier sous une étiquette', (address) => {
    expect(alone(`Rendez-vous au ${address}.`)).toBe('Rendez-vous au Adresse 1.');
  });

  it('adresse sans numéro, suivie de son code postal', () => {
    expect(alone('Siège : rue Victor Hugo, 01234 Exempleville.')).toBe('Siège : Adresse 1.');
    expect(alone('La rue est barrée ; en cours de validation ; place de la Structure.')).toBe('La rue est barrée ; en cours de validation ; place de la Structure.');
  });

  it.each([
    ['12 rue Victor Hugo\n01234 Exempleville'],
    ['12 rue Victor Hugo\r\n01234 Exempleville'],
    ['12 rue Victor Hugo - 01234 Exempleville'],
    ['12 rue Victor Hugo – 01234 Exempleville'],
    ['12 rue Victor Hugo,\n01234 Exempleville'],
  ])('code postal et ville après un saut de ligne ou un tiret : %j', (address) => {
    expect(alone(`${address} (livraison)`)).toBe('Adresse 1 (livraison)');
  });

  it('voie en minuscules sur plusieurs mots', () => {
    expect(alone('12 rue victor hugo 01234 exempleville')).toBe('Adresse 1');
    expect(alone('habite 12 rue des trois frères lumière.')).toBe('habite Adresse 1.');
    for (const word of ['victor', 'hugo']) expect(alone('au 12 rue victor hugo, demain')).not.toContain(word);
  });
});

describe('resserrements après examen des cas limites', () => {
  it('une date après « le » n’appartient pas à l’adresse ; elle reste lisible', () => {
    expect(alone('Rendez-vous au 3 rue de la Paix le 3 mars, salle B.')).toBe('Rendez-vous au Adresse 1 le 3 mars, salle B.');
  });

  it('« francs suisses » et « francs CFA » partent entiers', () => {
    expect(alone('Soit 300 francs suisses ou 5 000 francs CFA.')).toBe('Soit Montant A ou Montant B.');
  });

  it('une suite de nombres qui commence par « 0 » n’est pas un téléphone ; « 0 800 123 456 » en reste un', () => {
    expect(alone('Paliers : 0 5 10 15 20 25 points.')).toBe('Paliers : 0 5 10 15 20 25 points.');
    expect(alone('Numéro vert 0 800 123 456.')).toBe('Numéro vert Téléphone 1.');
  });
});

describe('6 — téléphones, montants, IBAN', () => {
  it.each([['+32 4 123 45 67'], ['+44 (0)20 7946 0958'], ['+1 (555) 123-4567'], ['0612 345 678'], ['0 800 123 456']])('téléphone « %s »', (phone) => {
    expect(alone(`Appeler le ${phone}, merci.`)).toBe('Appeler le Téléphone 1, merci.');
  });

  it.each([['1,2 million d’euros'], ["1,2 million d'euros"], ['12 Md€'], ['12 Mds €'], ['3 milliards de dollars'], ['500 dollars'], ['300 francs']])('montant « %s »', (amount) => {
    expect(alone(`Budget : ${amount} au total.`)).toBe('Budget : Montant A au total.');
  });

  it('deux devises du même nombre ne partagent pas une étiquette (la retraduction rendrait la mauvaise devise)', () => {
    const m = maskText('500 dollars puis 500 €', NO_KNOWN_DATA);
    expect(m.text).toBe('Montant A puis Montant B');
    expect(unmaskText(m.text, m).text).toBe('500 dollars puis 500 €');
  });

  it.each([['FR76 3000 6000 0112 3456 7890 189'], ['FR7630006000011234567890189'], ['fr76 3000 6000 0112 3456 7890 189'], ['BE68 5390 0754 7034']])('IBAN « %s » masqué sous sa propre étiquette', (iban) => {
    const m = maskText(`Virement sur ${iban}.`, NO_KNOWN_DATA);
    expect(m.text).toBe('Virement sur IBAN 1.');
    expect(m.counts.iban).toBe(1);
    expect(unmaskText('Payer sur IBAN 1', m).text).toBe(`Payer sur ${iban}`);
    expect(maskNotices(m)[0]).toContain('1 IBAN');
  });

  it('la mention de l’aperçu dit que les IBAN sont reconnus', () => {
    expect(MASK_NOTICE_LIMIT).toContain('IBAN');
  });

  it('un montant retraduit se lit en nombre ; une écriture ambiguë ou autre chose : non', () => {
    expect(amountValue('12 500 euros')).toBe(12500);
    expect(amountValue('12 k€')).toBe(12000);
    expect(amountValue('1,2 million d’euros')).toBe(1200000);
    expect(amountValue('12 500,50 € HT')).toBe(12500.5);
    expect(amountValue('12.500 €')).toBeNull();
    expect(amountValue('environ 12 €')).toBeNull();
    expect(amountValue('12 jours')).toBeNull();
  });
});

describe('4 — forme voisine d’une étiquette dans une réponse', () => {
  const m = maskText('Jean Martin doit 12 500 € ; écrire à jean@structure.example.', JEAN);

  it.each([['personne 1'], ['PERSONNE 1'], ['Personne n°1'], ['Personne n° 1'], ['Personne  1'], ['Personne-1'], ['Personne #1'], ['Montant a'], ['montant A'], ['MONTANT A'], ['Montant : A'], ['courriel 1'], ['Telephone 3'], ['iban 2']])(
    '« %s » : ni retraduite, ni passée sous silence — rendue comme inconnue',
    (written) => {
      const r = unmaskText(`Voir ${written}.`, m);
      expect(r.unknown).toEqual([written]);
      expect(r.text).toBe(`Voir ${written}.`);
    },
  );

  it('du français ordinaire n’est pas une étiquette', () => {
    // Relance 3 (I1) : liste numérotée après un pluriel, « Montant : 1 200 » sans devise, pluriel suivi d'un nombre,
    // adresse IP, « le montant 2025 » ; le pluriel « Personnes 1 » n'est plus une forme voisine.
    const ordinary = [
      'Le montant a été validé.',
      'Montant HT à revoir, montant TTC aussi.',
      'Aucune personne ne vient ; 1 personne suffit.',
      'Un montant de 12 jours.',
      'L’adresse du siège.',
      'Prévoir une salle pour 3 personnes.\n2. Relancer le fournisseur.',
      'Montant : 1 200',
      'personnes : 12',
      'Le serveur répond à l’adresse 192.168.1.10 depuis hier.',
      'Reporter le montant 2025 au budget.',
      'Personnes 1 à 3 du groupe.',
    ];
    for (const text of ordinary) {
      expect(unmaskText(text, m).unknown, text).toEqual([]);
    }
  });

  it('les étiquettes exactes gardent leur règle : posée, retraduite ; non posée, inconnue', () => {
    const r = unmaskText('Personne 1 paie Montant A, pas Montant Q.', m);
    expect(r.text).toBe('Jean Martin paie 12 500 €, pas Montant Q.');
    expect(r.unknown).toEqual(['Montant Q']);
  });

  it('une forme voisine déjà écrite dans le texte envoyé n’est pas inconnue', () => {
    const literal = maskText('La personne 1 du groupe et Jean Martin.', JEAN);
    expect(unmaskText('La personne 1 du groupe.', literal).unknown).toEqual([]);
    expect(unmaskText('La personne 2 du groupe.', literal).unknown).toEqual(['personne 2']);
  });

  it('une donnée qui déborde d’une forme voisine n’en fait pas une étiquette (« Adresse : 12 rue… »)', () => {
    expect(unmaskText('Adresse : 12 rue Victor Hugo 01234 Exempleville', { table: new Map(), literals: new Set() }).unknown).toEqual([]);
  });
});

describe('1 — parties d’un texte de réunion : texte d’origine exact et positions', () => {
  const known: KnownData = { people: [['Jean Martin', 'J. Martin']], amounts: [] };
  const original = 'J. Martin a dit oui. MARTIN Jean relira le devis de 12 500 €.';
  const m = maskText(original, known);

  it('le texte d’origine de la partie est rendu à l’identique (alias, ordre et casse compris)', () => {
    expect(m.text).toBe('Personne 1 a dit oui. Personne 1 relira le devis de Montant A.');
    const [part] = sourcePartsOf(m, [m.text]);
    expect(part!.original).toBe(original);
    expect(part!.restored).toBe('Jean Martin a dit oui. Jean Martin relira le devis de 12 500 €.');
  });

  it('une position dans le texte retraduit est ramenée sur le texte d’origine, étendue à la donnée entière', () => {
    const [part] = sourcePartsOf(m, [m.text]);
    const cited = 'Jean Martin relira le devis';
    const start = part!.restored.indexOf(cited);
    const [from, to] = part!.toOriginal(start, start + cited.length);
    expect(original.slice(from, to)).toBe('MARTIN Jean relira le devis');
    // Une citation qui commence au milieu d'un nom retraduit couvre le nom d'origine en entier.
    const inside = part!.restored.indexOf('Martin a dit');
    const [a, b] = part!.toOriginal(inside, inside + 'Martin a dit'.length);
    expect(original.slice(a, b)).toBe('J. Martin a dit');
  });

  it('plusieurs parties : chaque étiquette retrouve son écriture, dans l’ordre du texte', () => {
    const parts = sourcePartsOf(m, ['Personne 1 a dit oui.', 'Personne 1 relira le devis de Montant A.']);
    expect(parts.map((p) => p.original)).toEqual(['J. Martin a dit oui.', 'MARTIN Jean relira le devis de 12 500 €.']);
  });
});

describe('1 — masquer seulement la fin d’un texte (question de l’assistant « Administration »)', () => {
  it('rien n’est masqué avant la borne ; les étiquettes déjà écrites avant elle sont respectées', () => {
    const head = 'chef_projet ; Personne 1 ; Jean Martin\nQuestion : ';
    const m = maskText(`${head}Jean Martin et jean@structure.example ?`, JEAN, { from: head.length });
    expect(m.text).toBe(`${head}Personne 2 et Courriel 1 ?`);
    expect(unmaskText('Personne 2 ; Personne 1', m)).toEqual({ text: 'Jean Martin ; Personne 1', unknown: [] });
  });
});
