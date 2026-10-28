/**
 * Chantier A1-MENU-SIMPLE, étape 2 : le groupe « Plus » est replié (convention de clé `plus`), ouvert quand la rubrique
 * affichée en fait partie ; les autres groupes sont inchangés ; aucun groupe n'est affiché tant que les préférences
 * se chargent (sinon un espace d'équipe montrerait un instant « Personne seule »).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ResolvedGroup } from '../../src/core/ui/resolve';
import { PLUS_GROUP } from '../../src/core/ui/templates';
import { PlusGroup, groupsToShow, isPlusGroup } from '../../src/renderer/shell/menu/PlusGroup';

const plus: ResolvedGroup = { key: 'plus', label: 'Plus', entries: [{ key: 'portfolio', label: 'Portefeuille', isNew: false }, { key: 'journal', label: 'Journal', isNew: false }] };
const travail: ResolvedGroup = { key: 'principal', label: 'Travail', entries: [{ key: 'shell:my-work', label: 'Mon travail', isNew: false }] };
const button = (key: string, label: string) => createElement('button', { type: 'button', 'data-key': key }, label);

describe('groupe « Plus »', () => {
  it('seul un groupe de clé `plus` est replié', () => {
    expect(isPlusGroup(plus)).toBe(true);
    expect(isPlusGroup(travail)).toBe(false);
    expect(PLUS_GROUP.key).toBe('plus');
  });

  it('rendu : un `details` de classe sidebar-more, fermé', () => {
    const html = renderToStaticMarkup(createElement(PlusGroup, { group: plus, activeKey: 'shell:my-work', entryButton: button }));
    expect(html).toContain('<details');
    expect(html).toContain('class="sidebar-more"');
    expect(html).not.toMatch(/<details[^>]*\sopen/);
    expect(html).toContain('<summary');
    expect(html).toContain('Plus');
    expect(html).toContain('Portefeuille');
    expect(html).toContain('Journal');
    expect(html).not.toContain('(s)');
  });

  it('ouvert quand la rubrique affichée en fait partie', () => {
    const html = renderToStaticMarkup(createElement(PlusGroup, { group: plus, activeKey: 'journal', entryButton: button }));
    expect(html).toMatch(/<details[^>]*\sopen/);
  });

  it('les autres groupes sont inchangés : tous affichés tels quels', () => {
    expect(groupsToShow([travail, plus], false)).toEqual([travail, plus]);
  });

  it('aucun groupe affiché tant que les préférences se chargent', () => {
    expect(groupsToShow([travail, plus], true)).toEqual([]);
  });
});
