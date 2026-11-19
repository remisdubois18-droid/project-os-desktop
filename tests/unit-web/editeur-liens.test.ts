/** EDITEUR, étapes 4 et 5 — lecture d'un texte riche avec souligné et liens (rendu statique) : jamais un lien du navigateur. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RichText } from '../../src/renderer/features/projects/RichText';
import { DescriptionField } from '../../src/renderer/features/projects/DescriptionField';

const render = (text: string): string => renderToStaticMarkup(createElement(RichText, { text }));

describe('lecture : souligné et liens', () => {
  it('le souligné se rend par un élément de texte', () => {
    expect(render('un ++mot++ ici')).toContain('<u>mot</u>');
    expect(render('C++ et i++')).not.toContain('<u>');
  });
  it('un lien n’est jamais un lien du navigateur : ni élément « a », ni attribut d’adresse', () => {
    const html = render('voir [le site](https://exemple.fr/page) et [écrire](mailto:a@b.fr), puis [intranet](http://intranet/)');
    expect(html).not.toMatch(/<a[\s>]/);
    expect(html).not.toMatch(/\shref=|\ssrc=|\saction=|\sformaction=|\sonclick=/i);
    expect(html.match(/<button type="button" class="rich-link" data-rich-link=""/g)).toHaveLength(3);
    expect(html).toContain('>le site</button>');
  });
  it('le nom du lien dit où il mène : l’adresse réelle, normalisée', () => {
    const html = render('[https://banque.fr](https://AUTRE.fr/x)');
    expect(html).toContain('title="Ouvrir le lien : https://autre.fr/x"');
    expect(html).toContain('>https://banque.fr</button>');
  });
  it('une adresse hostile écrite à la main reste du texte, jamais un lien', () => {
    for (const t of ['[x](javascript:alert(1))', '[x](https://a.fr@b.fr)', '[x](file:///etc/passwd)', '[x](data:text/html,x)', '![x](https://exemple.fr/i.png)', 'https://exemple.fr']) {
      const html = render(t);
      expect(html, t).not.toContain('data-rich-link');
      expect(html, t).not.toMatch(/<(a|img|button)[\s>]/);
    }
    expect(render('[x](javascript:alert(1))')).toContain('[x](javascript:alert(1))');
  });
  it('carte en lecture seule : la description rend ses liens de la même façon', () => {
    const html = renderToStaticMarkup(createElement(DescriptionField, { id: 'd', name: 'd', value: '[a](https://exemple.fr/)', onChange: () => undefined, readOnly: true }));
    expect(html).toContain('data-rich-link');
    expect(html).not.toMatch(/<a[\s>]|\shref=/);
  });
});
