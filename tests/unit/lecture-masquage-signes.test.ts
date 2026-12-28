/** D-741 : signes particuliers, invisibles ou décomposés. Aucun ne doit décaler ni contourner le masquage. */
import { describe, expect, it } from 'vitest';
import { plainText, StableMask } from '../../src/core/providers/reading/stable-mask';

const KNOWN = { people: [['Mia Durand']], amounts: [] };
const HIDDEN = { people: false, amounts: false };

describe('signes d’un texte lu par une application', () => {
  it('des accents séparés de leur lettre par un signe invisible ne décalent pas la valeur suivante', () => {
    const piege = 'e\u200B\u0301'.repeat(40);
    const [premiere, suivante] = new StableMask().apply([piege, 'Appeler Mia Durand au 06 12 34 56 78'], KNOWN, HIDDEN);
    expect(premiere).toBe('é'.repeat(40));
    expect(suivante).toBe('Appeler Personne 1 au Téléphone 1');
  });
  it('chaque signe d’Unicode donne un texte composé, que le masquage lit sans décalage', () => {
    for (let c = 0; c <= 0x10ffff; c += 1) {
      if (c >= 0xd800 && c <= 0xdfff) continue;
      const t = plainText(`e${String.fromCodePoint(c)}\u0301`);
      if (t !== t.normalize('NFC')) throw new Error(`U+${c.toString(16)}`);
    }
  });
  it('puissances et fractions gardent leur sens', () => {
    expect(plainText('10² m³ ; 2½ ; H₂O')).toBe('10^2 m^3 ; 2 1/2 ; H2O');
  });
});
