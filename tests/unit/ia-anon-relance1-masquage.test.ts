/**
 * IA-ANON, relance 1 (UC-41) — fuites relevées par la relecture adverse (B1, B2) et points I1, I2, M1, M2 : masquage pur.
 */
import { describe, expect, it } from 'vitest';
import { maskText, unmaskText, type KnownData } from '../../src/core/providers/anonymize';

const NONE: KnownData = { people: [], amounts: [] };
const NBSP = ' ';
const NNBSP = ' ';

describe('B1 — une étiquette écrite dans le texte n’avale pas la donnée qui la suit', () => {
  it('« Téléphone 06 12 34 56 78 » : le téléphone est masqué en entier', () => {
    const m = maskText('Téléphone 06 12 34 56 78', NONE);
    expect(m.text).toBe('Téléphone Téléphone 1');
    expect(m.table.get('Téléphone 1')).toBe('06 12 34 56 78');
    expect(m.literals.size).toBe(0);
  });

  it('« Adresse 12 rue Victor Hugo 01234 Exempleville » : l’adresse est masquée en entier', () => {
    const m = maskText('Adresse 12 rue Victor Hugo 01234 Exempleville', NONE);
    expect(m.text).toBe('Adresse Adresse 1');
    expect(m.table.get('Adresse 1')).toBe('12 rue Victor Hugo 01234 Exempleville');
  });

  it('« Personne 12 500 € » : le montant est masqué en entier', () => {
    const m = maskText('Personne 12 500 €', NONE);
    expect(m.text).toBe('Personne Montant A');
    expect(m.table.get('Montant A')).toBe('12 500 €');
  });

  it('aucun chiffre de ces trois données ne reste, même précédées d’une vraie étiquette', () => {
    const m = maskText('Personne 2 : Téléphone 06 12 34 56 78 ; Adresse 12 rue Victor Hugo 01234 Exempleville ; Personne 12 500 €', NONE);
    for (const secret of ['06', '34 56', 'Victor', 'Hugo', '01234', 'Exempleville', '500']) expect(m.text, secret).not.toContain(secret);
    expect(m.text).toContain('Personne 2 :');
    expect(m.literals.has('Personne 2')).toBe(true);
  });

  it('une étiquette à zéro initial (« Téléphone 06 ») n’est pas une étiquette de ce poste', () => {
    const m = maskText('Téléphone 06 puis Jean Martin', { people: [['Jean Martin']], amounts: [] });
    expect(m.literals.size).toBe(0);
    expect(m.text).toBe('Téléphone 06 puis Personne 1');
  });

  it('un masquage qui chevauche une zone protégée est rogné, pas abandonné', () => {
    const m = maskText('Payé le 2026-11-18 500 € à réception', NONE);
    expect(m.text).toBe('Payé le 2026-11-18 Montant A à réception');
  });
});

describe('B2 — montants formatés masqués en entier', () => {
  const whole = (written: string) => {
    const m = maskText(`Coût : ${written} prévu`, NONE);
    expect(m.text, written).toBe('Coût : Montant A prévu');
    expect(m.table.get('Montant A')).toBe(written);
  };
  it('« 12.500,00 € »', () => whole('12.500,00 €'));
  it('« 1,234.56 $ »', () => whole('1,234.56 $'));
  it('« 12 500 Euros »', () => whole('12 500 Euros'));
  it('« 12 500 EUROS »', () => whole('12 500 EUROS'));
  it('« 12 500 eur »', () => whole('12 500 eur'));
  it('« 12\'500 CHF »', () => whole("12'500 CHF"));
  it('« 12’500 chf » (apostrophe typographique, devise en minuscules)', () => whole('12’500 chf'));
  it('espace insécable et espace fine insécable', () => {
    whole(`12${NBSP}500${NBSP}€`);
    whole(`1${NNBSP}234${NNBSP}567,89${NNBSP}€`);
  });
  it('« 12.500 € » et « 12,500 € »', () => {
    whole('12.500 €');
    whole('12,500 €');
  });
  it('« $1,234.56 », « EUR 12 500 », « 3 K€ », « 2 m€ »', () => {
    whole('$1,234.56');
    whole('EUR 12 500');
    whole('3 K€');
    whole('2 m€');
  });
  it('même valeur écrite autrement : même étiquette (une autre devise : une autre étiquette, relance 2) ; montant connu écrit avec des séparateurs : masqué sans devise', () => {
    expect(maskText('12 500 € puis 12.500,00 € puis 12’500 CHF', NONE).text).toBe('Montant A puis Montant A puis Montant B');
    expect(maskText('Budget 12.500 ou 12’500 ou 12,500.00', { people: [], amounts: [12500] }).text).toBe('Budget Montant A ou Montant A ou Montant A');
  });
});

describe('I1 — « NOM Prénom » et « Martin, Jean »', () => {
  const known: KnownData = { people: [['Jean Martin'], ['Anne-Sophie de La Tour']], amounts: [] };
  it('la permutation des mots d’un nom connu est masquée, avec ou sans virgule', () => {
    const m = maskText('MARTIN Jean signe ; Martin, Jean relit ; Jean Martin valide.', known);
    expect(m.text).toBe('Personne 1 signe ; Personne 1 relit ; Personne 1 valide.');
    expect(m.table.get('Personne 1')).toBe('Jean Martin');
  });
  it('nom à particule placé avant le prénom', () => {
    expect(maskText('DE LA TOUR Anne-Sophie', known).text).toBe('Personne 1');
  });
  it('deux personnes aux noms permutés : chacune garde son étiquette', () => {
    const m = maskText('Paul Henri et Henri Paul', { people: [['Paul Henri'], ['Henri Paul']], amounts: [] });
    expect(m.text).toBe('Personne 1 et Personne 2');
  });
  it('deux mots séparés par une fin de ligne ne se recollent pas ; le nom de famille seul de 4 lettres et plus est masqué sous sa propre étiquette', () => {
    // Réponse du propriétaire du 2026-11-19 (« Oui, 4 lettres et + ») et relance 3 (le nom de famille seul est le dernier
    // mot du nom : « Jean » seul reste) : voir `ia-anon-relance1-nom-seul.test.ts` et `ia-anon-relance3.test.ts`.
    // D-344 : le prénom seul est masqué aussi, sous sa propre étiquette.
    const m = maskText('Martin\nJean et Martin seul', known);
    expect(m.text).toBe('Personne 1\nPersonne 2 et Personne 1 seul');
    expect(m.table.get('Personne 1')).toBe('Martin');
  });
});

describe('I2 — texte en accents décomposés (NFD)', () => {
  const known: KnownData = { people: [['Hélène Béranger']], amounts: [] };
  it('le texte est mis en forme composée avant le masquage : nom, étiquette écrite et courriel reconnus', () => {
    const m = maskText('Hélène Béranger, Téléphone 3, hélène@structure.example'.normalize('NFD'), known);
    expect(m.text).toBe('Personne 1, Téléphone 3, Courriel 1');
    expect(m.literals.has('Téléphone 3')).toBe(true);
    expect(m.text).toBe(m.text.normalize('NFC'));
  });
  it('une réponse en accents décomposés est retraduite', () => {
    const m = maskText('Appeler le 06 12 34 56 78', NONE);
    expect(unmaskText('Rappeler Téléphone 1'.normalize('NFD'), m).text).toBe('Rappeler 06 12 34 56 78');
  });
});

describe('M1 — chevauchements, courriel accentué, téléphone à espaces insécables', () => {
  it('« Marie Paul » et « Paul Durand » connus : « Marie Paul Durand » est entièrement masqué et retraduit à l’identique', () => {
    const m = maskText('Avec Marie Paul Durand demain', { people: [['Marie Paul'], ['Paul Durand']], amounts: [] });
    for (const secret of ['Marie', 'Paul', 'Durand']) expect(m.text, secret).not.toContain(secret);
    expect(unmaskText(m.text, m).text).toBe('Avec Marie Paul Durand demain');
  });
  it('courriel accentué', () => {
    const m = maskText('Écrire à hélène.béranger@structure-exempleville.example vite', NONE);
    expect(m.text).toBe('Écrire à Courriel 1 vite');
  });
  it('téléphone à espaces insécables', () => {
    expect(maskText(`Tél 06${NBSP}12${NBSP}34${NBSP}56${NBSP}78 et +33${NNBSP}6${NNBSP}12${NNBSP}34${NNBSP}56${NNBSP}78`, NONE).text).toBe('Tél Téléphone 1 et Téléphone 1');
  });
});

describe('M2 — « Montant HT » et « Montant TTC » ne sont pas des étiquettes', () => {
  it('ni protégées, ni comptées, ni signalées dans une réponse', () => {
    const m = maskText('Montant HT 12 500 €, Montant TTC 15 000 €', NONE);
    expect(m.text).toBe('Montant HT Montant A, Montant TTC Montant B');
    expect(m.literals.size).toBe(0);
    const back = unmaskText('Le Montant HT est Montant A, le Montant TVA manque.', m);
    expect(back.text).toBe('Le Montant HT est 12 500 €, le Montant TVA manque.');
    expect(back.unknown).toEqual([]);
  });
});

describe('garde-fous de la relance 1', () => {
  const known: KnownData = { people: [['Jean Martin']], amounts: [] };
  it('« …Martin. Jean… » : deux phrases, pas un nom permuté ; « Jean Martin, Jean Martin » : une seule étiquette', () => {
    expect(maskText('Vu Jean Martin. Jean Martin répond. Jean Martin, Jean Martin.', known).text).toBe('Vu Personne 1. Personne 1 répond. Personne 1, Personne 1.');
  });
  it('un montant collé à une référence est masqué pour sa partie sûre (« A12 500 € »)', () => {
    expect(maskText('Lot A12 500 € payé', NONE).text).toBe('Lot A12 Montant A payé');
  });
  it('plus de deux cents montants : aucune étiquette neuve ne s’écrit « Montant HT »', () => {
    const text = Array.from({ length: 240 }, (_, i) => `${i + 1} €`).join(' ; ');
    const m = maskText(text, NONE);
    expect(m.counts.amount).toBe(240);
    expect(m.table.has('Montant HT')).toBe(false);
    expect(unmaskText(m.text, m).text).toBe(text);
  });
});
