/**
 * Lecteur du guide dans l'Aide : chapitres rangés par thème, liens qui ouvrent l'autre chapitre au bon titre, listes qui gardent leurs
 * numéros autour d'une image, images montrées à leur place. Le guide entier est suivi lien par lien : aucun lien ne reste sans effet.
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
    expect(GUIDE_GROUPS.map((g) => g.label)).toEqual(['Pour commencer', 'Au quotidien', 'Piloter', 'À plusieurs', 'Régler et relier', 'Le Studio pas à pas', 'Pour le service informatique', 'Les mots']);
    expect(GUIDE_GROUPS.find((g) => g.label === 'À plusieurs')!.chapters.map((c) => c.file)).toEqual(['17-equipe', '16-partage-de-projet']);
    expect(GUIDE_GROUPS.find((g) => g.label === 'Pour le service informatique')!.chapters.map((c) => c.file)).toEqual(['SERVEUR-EQUIPE', 'MODELES-RGPD', 'exploitation/microsoft-365-dsi', 'exploitation/google-administrateur']);
    expect(new Set(GUIDE_CHAPTERS.map((c) => c.title)).size).toBe(GUIDE_CHAPTERS.length);
    for (const c of GUIDE_CHAPTERS) expect(c.title, c.file).not.toBe('Chapitre');
  });

  it('chaque lien d’un chapitre vers un autre mène à un titre qui existe', () => {
    const titres = new Map(GUIDE_CHAPTERS.map((c) => [c.file, new Set([...rendu(c.text).matchAll(/data-anchor="([^"]+)"/g)].map((m) => m[1]!))]));
    const perdus: string[] = [];
    for (const c of GUIDE_CHAPTERS)
      for (const [, href] of c.text.matchAll(/(?<!!)\[[^\]]+\]\(([^)\s]+)\)/g)) {
        if (/^https?:|^mailto:/.test(href!)) continue;
        const vers = guideTarget(href!, c.file);
        if (vers === null) perdus.push(`${c.file} : ${href}`);
        else if (vers.anchor !== null && !titres.get(vers.file)!.has(vers.anchor)) perdus.push(`${c.file} : ${href}`);
      }
    expect(perdus).toEqual([]);
  });

  it('un lien est relatif à sa page : du Studio vers un chapitre, d’un chapitre vers le Studio, dans la même page', () => {
    expect(guideTarget('../03-methodes-studio.md', 'studio/06-publier')).toEqual({ file: '03-methodes-studio', anchor: null });
    expect(guideTarget('07-creer-une-nouvelle-version.md', 'studio/06-publier')).toEqual({ file: 'studio/07-creer-une-nouvelle-version', anchor: null });
    expect(guideTarget('studio/README.md', '03-methodes-studio')).toEqual({ file: 'studio/README', anchor: null });
    expect(guideTarget('#créer-un-projet', '04-projets-vues')).toEqual({ file: '04-projets-vues', anchor: 'créer-un-projet' });
    expect(guideTarget('../exploitation/microsoft-365-dsi.md', '12-connecteurs-assistants')).toEqual({ file: 'exploitation/microsoft-365-dsi', anchor: null });
    expect(guideTarget('https://exemple.fr/04-projets-vues.md', '03-methodes-studio')).toBeNull();
    expect(guideTarget('etats.md', '03-methodes-studio')).toBeNull();
    for (const abimee of ['https://', '#%E0%A4%A']) expect(guideTarget(abimee, '03-methodes-studio')).toBeNull();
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

  it('un bloc de code garde ses lignes, sans rien y interpréter', () => {
    expect(rendu('Lancez :\n```\ninstaller.ps1 **x**\n- Port 8743\n```\nFin')).toBe(
      '<div class="markdown"><p>Lancez :</p><pre class="markdown-code" tabindex="0"><code>installer.ps1 **x**\n- Port 8743</code></pre><p>Fin</p></div>',
    );
  });

  it('une image se montre à sa place, avec sa description, si la page a son fichier ; sinon elle est omise', () => {
    const imageOf = (href: string) => (href === 'images/x.webp' ? '/assets/x-1a2b.webp' : null);
    const html = renderToStaticMarkup(createElement(Markdown, { source: '1. Un\n   ![Écran](images/x.webp)\nSuite\n![Perdue](images/y.webp)\nFin', imageOf }));
    expect(html).toContain('</ol><img class="markdown-image" src="/assets/x-1a2b.webp" alt="Écran" loading="lazy"/><p>Suite</p>');
    expect(html).not.toContain('Perdue');
    expect(html).toContain('<p>Fin</p>');
    expect(rendu('Avant ![Écran](images/x.webp) après.')).toBe('<div class="markdown"><p>Avant  après.</p></div>');
  });

  it('une ligne qui ressemble à un tableau sans en être un se lit comme du texte', () => {
    expect(rendu('| seule\nSuite')).toBe('<div class="markdown"><p>| seule Suite</p></div>');
  });
});
