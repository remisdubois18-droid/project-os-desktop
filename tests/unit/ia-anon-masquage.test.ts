/**
 * IA-ANON, étape 1 (UC-41) — masquage pur : étiquettes stables, table en mémoire, retraduction. Aucun réseau, aucune base.
 */
import { describe, expect, it } from 'vitest';
import { maskNotices, maskText, unmaskReply, unmaskText, UNKNOWN_LABEL_NOTE, type KnownData } from '../../src/core/providers/anonymize';

const NONE: KnownData = { people: [], amounts: [] };
const KNOWN: KnownData = { people: [['Jean Martin', 'J. Martin'], ['Mia Durand'], ['Anne-Sophie de La Tour']], amounts: [918273, 50] };

describe('noms connus', () => {
  it('un nom connu devient « Personne N », dans l’ordre de première apparition ; la même personne garde son étiquette', () => {
    const m = maskText('Mia Durand relance Jean Martin. Jean Martin répond à Mia Durand.', KNOWN);
    expect(m.text).toBe('Personne 1 relance Personne 2. Personne 2 répond à Personne 1.');
    expect(m.table.get('Personne 1')).toBe('Mia Durand');
    expect(m.table.get('Personne 2')).toBe('Jean Martin');
    expect(m.counts.person).toBe(2);
  });

  it('un alias de la liste des personnes reçoit l’étiquette de sa personne, retraduite par le nom de la personne', () => {
    const m = maskText('J. Martin puis Jean Martin', KNOWN);
    expect(m.text).toBe('Personne 1 puis Personne 1');
    expect(unmaskText('Personne 1 valide.', m).text).toBe('Jean Martin valide.');
  });

  it('variante de casse, d’accents ou de ponctuation : masquée aussi (jamais un nom connu en clair)', () => {
    const m = maskText('MIA DURAND et mia durand, puis Anne Sophie de la tour.', KNOWN);
    expect(m.text).toBe('Personne 1 et Personne 1, puis Personne 2.');
  });

  it('mots entiers seulement, nom le plus long d’abord', () => {
    const known: KnownData = { people: [['Jean Martin'], ['Jean Martin-Dupont'], ['Martine']], amounts: [] };
    const m = maskText('Jean Martin-Dupont, Jean Martin, Martinez et Jean Martinet.', known);
    // D-344 : le prénom seul d'un nom connu, écrit avec une capitale, est masqué aussi (« Jean » devant un nom inconnu).
    expect(m.text).toBe('Personne 1, Personne 2, Martinez et Personne 3 Martinet.');
    expect(m.table.get('Personne 1')).toBe('Jean Martin-Dupont');
  });

  it('un nom ne se recolle pas par-dessus un séparateur de données ou une fin de ligne', () => {
    // Relance 1 (réponse du propriétaire : « Oui, 4 lettres et + »), relance 2 (étiquette propre au nom seul, retraduite
    // par le mot écrit) puis relance 3 (le nom de famille seul est le dernier mot : « Jean » seul reste) ; le nom entier
    // ne se recolle toujours pas par-dessus le séparateur ou la fin de ligne.
    // D-344 : le prénom seul (« Jean ») est masqué aussi, sous sa propre étiquette.
    const m = maskText('Jean | Martin\nJean\nMartin', KNOWN);
    expect(m.text).toBe('Personne 1 | Personne 2\nPersonne 1\nPersonne 2');
    expect([...m.table.values()]).toEqual(['Jean', 'Martin']);
  });

  it('un nom trop court (une ou deux lettres) n’est pas cherché', () => {
    expect(maskText('Li et A sont là', { people: [['Li'], ['A']], amounts: [] }).text).toBe('Li et A sont là');
  });
});

describe('courriels, téléphones, montants, adresses', () => {
  it('adresses de courriel', () => {
    const m = maskText('Écrire à jean.martin@structure.example ou JEAN.MARTIN@structure.example, sinon a@b.fr.', KNOWN);
    expect(m.text).toBe('Écrire à Courriel 1 ou Courriel 1, sinon Courriel 2.');
  });

  it('téléphones français et internationaux ; une date ou une référence n’en est pas un', () => {
    const m = maskText('Tél 04 65 71 55 00, 0465715500, +33 4 65 71 55 00, +44 20 7946 0958. Le 2026-11-18, voir [A-12].', NONE, { protect: ['[A-12]'] });
    expect(m.text).toBe('Tél Téléphone 1, Téléphone 1, Téléphone 1, Téléphone 2. Le 2026-11-18, voir [A-12].');
  });

  it('montants avec devise, et montants connus du projet sans devise ; même valeur, même étiquette', () => {
    const m = maskText('Prévu : 918273 | engagé 918 273 € | reste 12 000,50 € | 50 | 3 jours | 1 200 k€', KNOWN);
    expect(m.text).toBe('Prévu : Montant A | engagé Montant A | reste Montant B | Montant C | 3 jours | Montant D');
    expect(m.counts.amount).toBe(4);
  });

  it('un montant connu n’est pas cherché dans une date, une référence ni un nombre plus long', () => {
    const m = maskText('Le 2026-11-50 [A-50] 1500 et 50', KNOWN, { protect: ['[A-50]'] });
    expect(m.text).toBe('Le 2026-11-50 [A-50] 1500 et Montant A');
  });

  it('adresse postale reconnue', () => {
    const m = maskText('Rendez-vous au 12 rue de la Paix, 01234 Exempleville demain.', NONE);
    expect(m.text).toBe('Rendez-vous au Adresse 1 demain.');
    expect(m.table.get('Adresse 1')).toBe('12 rue de la Paix, 01234 Exempleville');
  });
});

describe('zones protégées', () => {
  it('une référence citée et les balises du délimiteur ne sont jamais masquées, même si elles contiennent des chiffres', () => {
    const tag = '<donnees-0465715500aabbccddee>';
    const m = maskText(`${tag}\n[A-12] Action | Jean Martin\n</donnees-0465715500aabbccddee>`, KNOWN, { protect: ['[A-12]', tag, '</donnees-0465715500aabbccddee>'] });
    expect(m.text).toBe(`${tag}\n[A-12] Action | Personne 1\n</donnees-0465715500aabbccddee>`);
  });

  it('une référence qui porte un nom connu, un montant connu ou un courriel reste entière', () => {
    const m = maskText('Voir [LOT 50], [Mia Durand-3] et [a@b.fr] ; 50 pour Mia Durand.', KNOWN, { protect: ['[LOT 50]', '[Mia Durand-3]', '[a@b.fr]'] });
    expect(m.text).toBe('Voir [LOT 50], [Mia Durand-3] et [a@b.fr] ; Montant A pour Personne 1.');
  });

  it('un nom entre crochets écrit par la personne n’est pas protégé', () => {
    expect(maskText('Que fait [Jean Martin] ?', KNOWN, { protect: ['[A-12]'] }).text).toBe('Que fait [Personne 1] ?');
  });
});

describe('étiquettes déjà présentes dans le texte', () => {
  it('les étiquettes neuves commencent après celles du texte ; celles du texte ne sont ni retraduites ni signalées', () => {
    const m = maskText('La fiche « Personne 3 » et le Montant B. Jean Martin doit 50 €.', KNOWN);
    expect(m.text).toBe('La fiche « Personne 3 » et le Montant B. Personne 4 doit Montant C.');
    const back = unmaskText('Personne 3 reste, Personne 4 paie Montant C, pas Montant B.', m);
    expect(back.text).toBe('Personne 3 reste, Jean Martin paie 50 €, pas Montant B.');
    expect(back.unknown).toEqual([]);
  });
});

describe('déterminisme et table', () => {
  it('même texte et mêmes noms connus : même texte masqué et même table', () => {
    const text = 'Mia Durand, 04 65 71 55 00, 918273, jean.martin@structure.example, Jean Martin';
    const a = maskText(text, KNOWN);
    const b = maskText(text, KNOWN);
    expect(a.text).toBe(b.text);
    expect([...a.table]).toEqual([...b.table]);
  });

  it('aucune donnée masquée ne reste dans le texte', () => {
    const m = maskText('Mia Durand, 04 65 71 55 00, 918273, jean.martin@structure.example, J. Martin', KNOWN);
    for (const secret of ['Mia', 'Durand', '0470', '04 70', '918273', '@', 'Martin']) expect(m.text, secret).not.toContain(secret);
  });
});

describe('retraduction', () => {
  const m = maskText('Mia Durand et Jean Martin, 918273, a@b.fr', KNOWN);

  it('« Personne 12 » n’est pas lu comme « Personne 1 » ; une étiquette inconnue reste telle quelle et est signalée', () => {
    const back = unmaskText('Personne 1, Personne 12 et Montant Z.', m);
    expect(back.text).toBe('Mia Durand, Personne 12 et Montant Z.');
    expect(back.unknown).toEqual(['Personne 12', 'Montant Z']);
  });

  it('« le montant a été payé » n’est pas une étiquette', () => {
    expect(unmaskText('Le montant a été payé, Montant A aussi.', m).text).toBe('Le montant a été payé, 918273 aussi.');
  });

  it('réponse JSON : retraduite dans ses valeurs, sans casser le JSON quand un nom porte un guillemet', () => {
    const quoted = maskText('Jean "Jo" Martin arrive', { people: [['Jean "Jo" Martin']], amounts: [] });
    const out = unmaskReply(JSON.stringify({ answer: 'Voir Personne 1.', sources: ['A-1'] }), quoted);
    expect(JSON.parse(out)).toEqual({ answer: 'Voir Jean "Jo" Martin.', sources: ['A-1'] });
  });

  it('réponse JSON avec étiquette inconnue : mention ajoutée au texte de la réponse', () => {
    const out = JSON.parse(unmaskReply(JSON.stringify({ answer: 'Voir Personne 9.', sources: [] }), m)) as { answer: string };
    expect(out.answer).toContain('Voir Personne 9.');
    expect(out.answer).toContain(UNKNOWN_LABEL_NOTE(['Personne 9']));
  });

  it('réponse en texte simple : retraduite telle quelle', () => {
    expect(unmaskReply('Ce qui a été dit\nPersonne 2 écrit à Courriel 1.', m)).toBe('Ce qui a été dit\nJean Martin écrit à a@b.fr.');
  });
});

describe('mentions de l’aperçu', () => {
  it('dit ce qui a été remplacé, avec les nombres, sans aucune valeur ; rien à dire sans remplacement', () => {
    const m = maskText('Mia Durand et Jean Martin, 918273, a@b.fr', KNOWN);
    const notices = maskNotices(m).join(' ');
    expect(notices).toContain('2 personnes');
    expect(notices).toContain('1 montant');
    expect(notices).toContain('1 adresse de courriel');
    for (const secret of ['Mia', 'Martin', '918273', 'a@b.fr']) expect(notices).not.toContain(secret);
    expect(maskNotices(maskText('Rien à masquer ici.', KNOWN)).join(' ')).toContain('aucun nom connu');
  });
});
