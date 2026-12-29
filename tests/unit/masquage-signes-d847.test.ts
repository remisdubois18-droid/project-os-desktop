/** D-845 à D-847 : ce que le masquage reconnaît, et ce qu'il laisse, sur les écritures voisines. */
import { describe, expect, it } from 'vitest';
import { maskText, unmaskText, withoutCutLabel, type KnownData } from '../../src/core/providers/anonymize';
import type { SaidValue } from '../../src/core/providers/anonymize-shapes';
import { historyLines, neutralize } from '../../src/backend/modules/providers/context-pack';
import { namesOf } from '../../src/core/providers/known-fields';
import { StableMask } from '../../src/core/providers/reading/stable-mask';

const Z = '\u200B';
const LISTE: KnownData = { people: [['Mia Durand']], amounts: [], wholeNames: ['Zoé Quimper'] };
const dit = (...said: SaidValue[]): KnownData => ({ ...LISTE, said });

describe('signe sans largeur, dans un mot ou entre deux', () => {
  it.each([
    [`avec${Z}Mia Durand`, 'Durand'],
    [`Du${Z}rand signe`, 'rand'],
    [`avec${Z}Zoé Quimper`, 'Quimper'],
    [`tel${Z}06 12 34 56 78`, '34'],
    [`plaque${Z}AB-123-CD`, '123'],
    [`IBAN${Z}FR76 3000 6000 0112 3456 7890 189`, '6000'],
    [`Total${Z}1500 €`, '1500'],
    [`NIR${Z}1 85 03 75 116 001 22`, '85'],
  ])('%j', (texte, valeur) => {
    const m = maskText(texte, LISTE);
    expect(m.text).not.toContain(valeur);
    expect(unmaskText(m.text, m).unknown).toEqual([]);
    const [lu] = new StableMask().apply([texte], LISTE, { people: false, amounts: false });
    expect(lu).not.toContain(valeur);
    expect(lu).not.toContain(Z);
  });
});

describe('valeur déjà connue', () => {
  it('reconnue aussi quand ses signes réservés ont été remplacés', () => {
    const texte = neutralize('Garder Pa|ss[2026]x', 'jeton', 200);
    expect(maskText(texte, dit({ kind: 'secret', text: 'Pa|ss[2026]x' })).text).toBe('Garder Secret 1');
    expect(maskText('Au 555 0199 77', dit({ kind: 'phone', text: '555  0199  77' })).text).toBe('Au Téléphone 1');
  });
  it('une longue réponse rappelée n’est jamais coupée au milieu d’une donnée', () => {
    for (const fin of ['Soleil2026! et la suite', '06 12 34 56 78 et la suite']) {
      for (let n = 0; n < 30; n += 1) {
        const answer = `${'Le lot avance bien. '.repeat(98)}${'x'.repeat(n + 20)}. Garder ${fin} ${'y '.repeat(400)}`;
        const [, reponse] = historyLines([{ question: 'q', answer }], (v, max) => neutralize(v, 'jeton', max));
        const m = maskText(reponse!, dit({ kind: 'secret', text: 'Soleil2026!' })).text;
        expect(m, String(n)).not.toMatch(/Sol|2026|06 1|34/);
      }
    }
  });
  it('durée bornée quand beaucoup de valeurs commencent par le même mot', () => {
    const valeurs = Array.from({ length: 400 }, (_, i) => `mdp : a-${'1'.repeat(i + 2)}`).join('\n');
    const debut = performance.now();
    maskText(`${valeurs}\n${'a '.repeat(50_000)}`, LISTE);
    expect(performance.now() - debut).toBeLessThan(3_000);
  });
});

it.each([
  'Accès SharePoint / OneDrive',
  'users 200 / 250',
  'accès VPN / Wi-Fi',
  'SIRET 44306184100047',
  'Installer KeePass',
])('texte ordinaire gardé : %s', (texte) => {
  expect(maskText(texte, dit({ kind: 'secret', text: 'KeePass' })).text).toBe(texte);
});

it('une organisation n’est pas une personne', () => {
  for (const n of ['Commune d’Exempleville', 'Banque Populaire', 'Imprimerie Martin', 'Tous', 'Direction']) expect(namesOf(n), n).toEqual({ people: [], whole: [] });
  expect(namesOf('Service achats et Mia Durand').people).toEqual(['Mia Durand']);
  expect(namesOf('Responsable Kerguelen').whole).toContain('Responsable Kerguelen');
});

it('une réponse coupée ne finit pas sur une étiquette incomplète', () => {
  expect(withoutCutLabel('Voir Personne 1')).toBe('Voir ');
  expect(withoutCutLabel('Voir Personne 1.')).toBe('Voir Personne 1.');
});
