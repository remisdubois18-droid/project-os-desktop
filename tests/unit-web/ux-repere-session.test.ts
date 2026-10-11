/**
 * CH-70 tranche B.1 — UI-10 « Repères entre vues et fiche » : mémoire de navigation limitée à la session
 * (`projectNavAdapter.ts`). Vérifié sans DOM actif : sous-onglet et filtres de vue repris dans la session,
 * tri devenu incompatible remis à zéro et annoncé, repères des autres projets effacés au changement de projet,
 * tout effacé au changement de compte — aucun `localStorage`, aucune persistance au redémarrage.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_VIEW_TABLE_OPTIONS } from '../../src/core/domain/view-table';
import {
  clearNavSessionsForTests,
  navScopeChanged,
  rememberedNavTab,
  rememberNavTab,
  rememberViewOptions,
  useViewTableOptions,
  viewOptions,
  VIEW_OPTIONS_RESET_NOTE,
} from '../../src/renderer/features/projects/projectNavAdapter';

beforeEach(() => clearNavSessionsForTests());

const SORT_KEYS = ['ref', 'title', 'state', 'echeance'];

describe('UI-10 — sous-onglet repris dans la session', () => {
  it('le dernier sous-onglet ouvert est repris à la réouverture du même projet', () => {
    expect(rememberedNavTab('p1')).toBeNull();
    rememberNavTab('p1', 'view:liste');
    expect(rememberedNavTab('p1')).toBe('view:liste');
    rememberNavTab('p1', 'tab:meetings');
    expect(rememberedNavTab('p1')).toBe('tab:meetings');
  });

  it('changement de projet : les repères de l’autre projet sont hors périmètre, effacés', () => {
    rememberNavTab('p1', 'sheet');
    rememberViewOptions('p1', 'liste', { query: 'urgent', hideClosed: true, sort: { key: 'title', dir: -1 } });
    // On ouvre un autre projet : les repères de p1 disparaissent.
    rememberNavTab('p2', 'cockpit');
    expect(rememberedNavTab('p2')).toBe('cockpit');
    expect(rememberedNavTab('p1')).toBeNull();
    expect(viewOptions('p1', 'liste', SORT_KEYS).options.query).toBe('');
  });
});

describe('UI-10 — filtres de vue compatibles conservés, incompatibles expliqués', () => {
  it('recherche, masquage et tri mémorisés sont repris à la réouverture', () => {
    rememberViewOptions('p', 'liste', { query: 'urgent', hideClosed: true, sort: { key: 'echeance', dir: 1 } });
    const again = viewOptions('p', 'liste', SORT_KEYS);
    expect(again.options).toEqual({ query: 'urgent', hideClosed: true, sort: { key: 'echeance', dir: 1 } });
    expect(again.resetNote).toBeNull();
  });

  it('un tri sur une colonne retirée est remis à zéro, dit à la vue, jusqu’au prochain choix de filtre', () => {
    rememberViewOptions('p', 'liste', { query: 'urgent', hideClosed: false, sort: { key: 'module.dispo', dir: 1 } });
    const next = viewOptions('p', 'liste', SORT_KEYS);
    expect(next.options.sort).toEqual(DEFAULT_VIEW_TABLE_OPTIONS.sort);
    expect(next.resetNote).toBe(VIEW_OPTIONS_RESET_NOTE);
    // Le reste du filtre, toujours compatible, est conservé ; la note reste tant que rien n'a été retouché.
    expect(next.options.query).toBe('urgent');
    expect(viewOptions('p', 'liste', SORT_KEYS).resetNote).toBe(VIEW_OPTIONS_RESET_NOTE);
    // Dès qu'un nouveau choix est mémorisé, la remise à zéro est passée : plus de note.
    rememberViewOptions('p', 'liste', next.options);
    expect(viewOptions('p', 'liste', SORT_KEYS).resetNote).toBeNull();
  });

  it('hook : les options de la session servent d’état initial de la vue', () => {
    rememberViewOptions('p', 'liste', { query: 'abc', hideClosed: true, sort: { key: 'title', dir: -1 } });
    let seen: { query: string; hideClosed: boolean } | null = null;
    function Probe() {
      const { options } = useViewTableOptions('p', 'liste', SORT_KEYS);
      seen = options;
      return null;
    }
    renderToStaticMarkup(createElement(Probe));
    expect(seen).toMatchObject({ query: 'abc', hideClosed: true, sort: { key: 'title', dir: -1 } });
  });
});

describe('UI-10 — changement de compte', () => {
  it('première lecture du compte : aucun effacement ; changement : tout est effacé', () => {
    rememberNavTab('p1', 'sheet');
    expect(navScopeChanged(null)).toBe(false); // compte pas encore lu : aucun effet
    expect(navScopeChanged('local')).toBe(false); // première observation : repère posé, rien à effacer
    expect(navScopeChanged('local')).toBe(false);
    expect(rememberedNavTab('p1')).toBe('sheet'); // mémoire conservée pour le même compte
    expect(navScopeChanged('account:bob')).toBe(true);
    expect(rememberedNavTab('p1')).toBeNull(); // rien de l'ancien compte n'est repris
    expect(navScopeChanged('account:bob')).toBe(false);
    expect(navScopeChanged('account:alice')).toBe(true);
  });
});
