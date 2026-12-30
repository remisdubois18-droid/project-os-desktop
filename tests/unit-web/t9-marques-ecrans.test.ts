/**
 * T9a — rendu statique des écrans des favoris, des récents et de la recherche d'un projet. Accessibilité vérifiée au rendu
 * statique (le lecteur d'écran n'est pas essayé) : nom accessible entier de l'étoile, état dans `aria-pressed`, étoile
 * sœur du bouton (jamais un bouton dans un bouton), blocs absents quand ils sont vides, statut visible, région `status`
 * présente avant le message, raison dite quand l'étoile est inactive.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ProjectSummary } from '../../src/core/contracts/entities';
import { FavoriteStar, MarksReason, ProjectMarksBlocks } from '../../src/renderer/features/projects/ProjectMarks';
import { ProjectSearchField } from '../../src/renderer/features/projects/ProjectSearchField';

const noop = () => undefined;
const html = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(el);
function summary(over: Partial<ProjectSummary> & { id: string; name: string }): ProjectSummary {
  return {
    code: null,
    description: '',
    methodKey: 'builtin.simple',
    methodVersion: '1.3.0',
    status: 'active',
    fields: {},
    currentPhase: null,
    createdAt: '2026-10-01T08:00:00.000Z',
    createdBy: 'Alex',
    updatedAt: '2026-10-01T08:00:00.000Z',
    updatedBy: 'Camille',
    rev: 2,
    methodName: 'Méthode simple',
    counts: { total: 3, todo: 1, active: 1, done: 1, cancelled: 0, none: 0 },
    ...over,
  };
}
const alpha = summary({ id: 'p1', name: 'Alpha — déménagement', code: 'ALP' });
const beta = summary({ id: 'p2', name: 'Bêta', status: 'closed' });
const blocks = (over: Partial<Parameters<typeof ProjectMarksBlocks>[0]> = {}) =>
  html(createElement(ProjectMarksBlocks, { favorites: [], recent: [], blockedOf: () => 0, lateOf: () => 0, canSave: true, onOpen: noop, onRemoveFavorite: noop, onClearRecent: noop, ...over }));

describe('étoile', () => {
  it('nom accessible entier avec le nom du projet, aria-pressed, texte en toutes lettres', () => {
    const off = html(createElement(FavoriteStar, { project: alpha, pressed: false, enabled: true, onToggle: noop }));
    expect(off).toContain('aria-pressed="false"');
    expect(off).toContain('aria-label="Mettre en favori : Alpha — déménagement"');
    expect(off).toContain('Mettre en favori');
    const on = html(createElement(FavoriteStar, { project: alpha, pressed: true, enabled: true, onToggle: noop }));
    expect(on).toContain('aria-pressed="true"');
    expect(on).toContain('aria-label="Retirer des favoris : Alpha — déménagement"');
    expect(on).toContain('Retirer des favoris');
    expect(on).toMatch(/<svg[^>]*aria-hidden="true"[^>]*sign-starred|<svg[^>]*sign-starred[^>]*aria-hidden="true"/); // le signe est décoratif, jamais seul
  });

  it('inactive : bouton désactivé relié à sa raison', () => {
    const out = html(createElement(FavoriteStar, { project: alpha, pressed: false, enabled: false, onToggle: noop }));
    expect(out).toContain('disabled=""');
    expect(out).toContain('aria-describedby="project-marks-reason"');
    expect(html(createElement(MarksReason, { reason: 'Choisissez votre compte pour garder des favoris.' }))).toContain('id="project-marks-reason"');
    expect(html(createElement(MarksReason, { reason: null }))).toBe('');
  });
});

describe('blocs « Favoris » et « Récents »', () => {
  it('absents quand ils sont vides', () => {
    expect(blocks()).toBe('');
  });

  it('favoris seuls : un titre, pas de bloc des récents, l’étoile vient après le bouton de la carte (sœur, jamais dedans)', () => {
    const out = blocks({ favorites: [alpha] });
    expect(out).toContain('>Favoris<');
    expect(out).not.toContain('>Récents<');
    const li = out.slice(out.indexOf('<li'), out.indexOf('</li>'));
    expect(li.indexOf('class="mark-card"')).toBeLessThan(li.indexOf('class="mark-star"'));
    const card = li.slice(li.indexOf('<button'), li.indexOf('</button>'));
    expect(card).not.toContain('mark-star');
    expect(card.match(/<button/g)).toHaveLength(1);
  });

  it('récents : bouton « Vider les récents » nommé en entier ; pas d’étoile dans ce bloc', () => {
    const out = blocks({ recent: [alpha] });
    expect(out).toContain('>Récents<');
    expect(out).toContain('aria-label="Vider les récents (liste des projets récents)"');
    expect(out).toContain('Vider les récents');
    expect(out).not.toContain('mark-star');
  });

  it('un projet clôturé ou archivé se montre avec son statut ; un projet actif n’en porte pas', () => {
    const out = blocks({ favorites: [beta, alpha, summary({ id: 'p3', name: 'Gamma', status: 'archived' })] });
    expect(out).toContain('Clôturé');
    expect(out).toContain('Archivé');
    expect(out.match(/Actif/g)).toBeNull();
  });

  it('nombres : ceux de la liste, jamais un de plus ; retard seulement quand la lecture le donne', () => {
    const without = blocks({ favorites: [alpha] });
    expect(without).toContain('2 en cours ou à faire · 1 terminé');
    expect(without).not.toContain('en retard');
    const withLate = blocks({ favorites: [alpha], lateOf: () => 2 });
    expect(withLate).toContain('2 éléments en retard');
    expect(withLate).not.toContain('bloqué');
  });

  it('un blocage se lit avant un retard, avec son signe et ses mots', () => {
    const out = blocks({ favorites: [alpha], blockedOf: () => 1, lateOf: () => 2 });
    expect(out).toContain('data-blocked="true"');
    expect(out).toContain('1 élément bloqué');
    expect(out.indexOf('1 élément bloqué')).toBeLessThan(out.indexOf('2 éléments en retard'));
    expect(out.indexOf('2 éléments en retard')).toBeLessThan(out.indexOf('2 en cours ou à faire'));
  });

  it('étoiles inactives (compte sans clé) : désactivées, « Vider » aussi', () => {
    const out = blocks({ favorites: [alpha], recent: [beta], canSave: false });
    expect(out.match(/disabled=""/g)).toHaveLength(2);
  });

  it('dit à qui sont les raccourcis et qu’ils ne changent rien aux projets', () => {
    expect(blocks({ favorites: [alpha] })).toContain('Vos favoris et vos récents ne sont vus que par vous. Ils ne changent rien aux projets.');
  });
});

describe('champ de recherche', () => {
  it('étiquette, aide, région status présente avant le message (vide sans texte)', () => {
    const out = html(createElement(ProjectSearchField, { value: '', found: 9, onChange: noop }));
    expect(out).toContain('>Rechercher un projet<');
    expect(out).toContain('Cherche dans le nom et dans le code du projet.');
    expect(out).toContain('role="search"');
    expect(out).toMatch(/role="status"[^>]*><\/p>/);
    expect(out).toContain('maxLength="100"');
  });

  it('annonce le nombre de projets trouvés, au singulier et au pluriel, et l’absence de résultat', () => {
    const say = (found: number) => html(createElement(ProjectSearchField, { value: 'ges', found, onChange: noop }));
    expect(say(1)).toContain('1 projet trouvé');
    expect(say(3)).toContain('3 projets trouvés');
    expect(say(0)).toContain('Aucun projet trouvé.');
  });
});
