/** D-1390 : adresses reconnues dans un commentaire. Ce qui est refusé à l'ouverture (`safeRichLink`) n'est jamais montré comme un lien. */
import { describe, expect, it } from 'vitest';
import { textParts } from '../../src/core/domain/text-links';
import { itemLink } from '../../src/core/ui/launch-request';

const liens = (t: string) => textParts(t).flatMap((p) => (p.link ? [[p.text, p.link.kind === 'web' ? p.link.href : 'fiche']] : []));
const P = '01990000-0000-7000-8000-000000000001';
const F = '01990000-0000-7000-8000-000000000002';

describe('adresses d’un texte', () => {
  it('la ponctuation de la phrase n’en fait pas partie ; une parenthèse ouverte par l’adresse lui reste', () => {
    expect(liens('Voir https://exemple.fr/a?b=1#c.')).toEqual([['https://exemple.fr/a?b=1#c', 'https://exemple.fr/a?b=1#c']]);
    expect(liens('(https://exemple.fr/page), puis « https://exemple.org »')).toEqual([['https://exemple.fr/page', 'https://exemple.fr/page'], ['https://exemple.org', 'https://exemple.org/']]);
    expect(liens('https://exemple.fr/Page_(suite)')).toEqual([['https://exemple.fr/Page_(suite)', 'https://exemple.fr/Page_%28suite%29']]);
    expect(liens('**https://exemple.fr**…')).toEqual([['https://exemple.fr', 'https://exemple.fr/']]);
  });
  it('l’adresse montrée avant d’ouvrir est la vraie : lettres sosies écrites en clair', () => {
    expect(liens('https://exаmple.fr')[0]![1]).toMatch(/^https:\/\/xn--/);
  });
  it('reste du texte : autre schéma, identifiant devant l’hôte, courriel, adresse sans schéma ou collée à un mot', () => {
    for (const t of ['javascript:alert(1)', 'file:///c:/x', 'ftp://exemple.fr', 'https://nom:mot@exemple.fr', 'https://exemple.fr@autre.fr', 'mailto:a@exemple.fr', 'a@exemple.fr', 'www.exemple.fr', 'xhttps://exemple.fr', 'https://', 'https://exemple.fr\\autre', 'data:text/html,x', `project-os://autre/${P}/${F}`, 'project-os://fiche/a/b'])
      expect(liens(t), t).toEqual([]);
  });
  it('http est reconnu, comme dans les textes riches', () => {
    expect(liens('http://intranet/page')).toEqual([['http://intranet/page', 'http://intranet/page']]);
  });
  it('lien d’une fiche, suivi de ponctuation', () => {
    expect(textParts(`Voir ${itemLink(P, F)}.`)).toEqual([{ text: 'Voir ', link: null }, { text: itemLink(P, F), link: { kind: 'item', projectId: P, itemId: F } }, { text: '.', link: null }]);
  });
  it('aucun signe perdu ; un long texte hostile se découpe vite', () => {
    for (const t of ['', 'sans lien', ' https://a.fr  https://b.fr\n(https://c.fr))) !', `${'https://a.fr/'.repeat(150)}`]) expect(textParts(t).map((p) => p.text).join('')).toBe(t);
    const debut = performance.now();
    for (const t of [`https://a.fr/${')'.repeat(100_000)}`.slice(0, 2_000), 'https://'.repeat(250), `https://a.fr/${'('.repeat(1_000)}${')'.repeat(980)}`]) textParts(t);
    expect(performance.now() - debut).toBeLessThan(500);
  });
});
