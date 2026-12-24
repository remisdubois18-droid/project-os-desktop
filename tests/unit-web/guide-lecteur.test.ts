/**
 * Lecteur du guide dans l'Aide : chapitres rangés par thème, liens qui ouvrent l'autre chapitre au bon titre, listes qui gardent leurs
 * numéros autour d'une image. Le guide entier est suivi lien par lien : aucun lien vers un chapitre ne reste sans effet.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { GUIDE_CHAPTERS, GUIDE_GROUPS, guideTarget } from '../../src/renderer/features/help/guide-help';
import { Markdown, anchorOf } from '../../src/renderer/features/help/markdown';

const rendu = (source: string, linkTo?: Parameters<typeof Markdown>[0]['linkTo']) => renderToStaticMarkup(createElement(Markdown, linkTo ? { source, linkTo } : { source }));

describe('liste des chapitres', () => {
  it('commence par le départ rapide, contient l’équipe et son serveur, sans doublon ni titre manquant', () => {
    expect(GUIDE_CHAPTERS[0]!.title).toBe('Départ rapide');
    expect(GUIDE_GROUPS.map((g) => g.label)).toEqual(['Pour commencer', 'Au quotidien', 'Piloter', 'À plusieurs', 'Régler et relier', 'Les mots']);
    expect(GUIDE_GROUPS.find((g) => g.label === 'À plusieurs')!.chapters.map((c) => c.file)).toEqual(['17-equipe', 'SERVEUR-EQUIPE', '16-partage-de-projet']);
    expect(new Set(GUIDE_CHAPTERS.map((c) => c.title)).size).toBe(GUIDE_CHAPTERS.length);
    for (const c of GUIDE_CHAPTERS) expect(c.title, c.file).not.toBe('Chapitre');
  });

  it('chaque lien d’un chapitre vers un autre mène à un titre qui existe', () => {
    const titres = new Map(GUIDE_CHAPTERS.map((c) => [c.file, new Set([...rendu(c.text).matchAll(/data-anchor="([^"]+)"/g)].map((m) => m[1]!))]));
    const perdus: string[] = [];
    for (const c of GUIDE_CHAPTERS)
      for (const [, href] of c.text.matchAll(/(?<!!)\[[^\]]+\]\(([^)\s]+)\)/g)) {
        if (/^https?:|^mailto:|^studio\/|^images\/|^\.\.\//.test(href!)) continue;
        const vers = guideTarget(href!, c.file);
        if (vers === null) perdus.push(`${c.file} : ${href}`);
        else if (vers.anchor !== null && !titres.get(vers.file)!.has(vers.anchor)) perdus.push(`${c.file} : ${href}`);
      }
    expect(perdus).toEqual([]);
  });
});

describe('lecture d’un chapitre', () => {
  it('un lien connu est un bouton ; un lien inconnu se lit comme du texte', () => {
    const vus: string[] = [];
    const html = rendu('Voir [le chapitre 2](02-espace-sauvegarde.md) et **[ce site](https://exemple.fr)**.', (href) => {
      vus.push(href);
      return href.endsWith('.md') ? () => undefined : null;
    });
    expect(html).toContain('<button type="button" class="link-button">le chapitre 2</button>');
    expect(html).toContain('<strong><span>ce site</span></strong>');
    expect(vus).toEqual(['02-espace-sauvegarde.md', 'https://exemple.fr']);
    expect(rendu('Voir [le chapitre 2](02-espace-sauvegarde.md).')).not.toContain('<button');
  });

  it('les titres portent le repère de GitHub, le second de même nom « -1 »', () => {
    expect(anchorOf('Clé de secours à imprimer')).toBe('clé-de-secours-à-imprimer');
    expect(anchorOf('1. Créez votre **Espace de travail**')).toBe('1-créez-votre-espace-de-travail');
    const html = rendu('## Exporter\n\n## Exporter');
    expect(html).toContain('data-anchor="exporter"');
    expect(html).toContain('data-anchor="exporter-1"');
  });

  it('une image entre deux étapes ne recommence pas les numéros', () => {
    const html = rendu('1. Un\n2. Deux\n\n![Écran](images/x.webp)\n\n3. Trois');
    expect(html).toContain('<ol start="3"><li>Trois</li></ol>');
    expect(html).not.toContain('images/');
  });
});
