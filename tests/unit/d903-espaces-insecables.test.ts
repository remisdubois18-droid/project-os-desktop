/** D-903 (UXI-19) : à la construction, une ponctuation double ou un guillemet ne passe plus seul à la ligne ; les données ne changent pas. */
import { parseSync } from 'vite';
import { describe, expect, it } from 'vitest';
import { tieJsx, tieText } from '../../scripts/french-spaces.mjs';

const N = '\u00a0';
const tie = (code: string) => tieJsx(code, parseSync('essai.tsx', code, { lang: 'tsx' }).program);

describe('texte écrit dans un écran', () => {
  it('ponctuation double, guillemets, pourcentage et montant tiennent au mot', () => {
    expect(tieText('Choisissez « Ajouter » : 40 % ou 12 € ?')).toBe(`Choisissez «${N}Ajouter${N}»${N}: 40${N}% ou 12${N}€${N}?`);
  });
  it('ni l’heure, ni une adresse, ni un retrait de ligne', () => {
    for (const t of ['à 14:30', 'https://exemple.test', '\n        Texte', 'a ::b']) expect(tieText(t)).toBe(t);
  });
});

describe('code d’un écran', () => {
  it('seul le texte entre les balises change, à longueur égale', () => {
    const code = "const A = 'Titre : a'; export const X = () => <p title=\"Nom : b\">Titre : {A} » <b>Quoi ?</b></p>;";
    const out = tie(code)!;
    expect(out).toHaveLength(code.length);
    expect(out).toContain("'Titre : a'");
    expect(out).toContain('title="Nom : b"');
    expect(out).toContain(`>Titre${N}: {A}${N}» <b>Quoi${N}?</b>`);
  });
  it('un exemple exact et une valeur de liste ne changent pas', () => {
    expect(tie('export const X = () => <><code>a : b</code><option>Oui ?</option></>;')).toBeNull();
  });
});
