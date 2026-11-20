/**
 * ONGLETS-PLUS, étape 2 (D-260) — rendu statique de la barre du projet (`tab-bar/ProjectTabBar.tsx`) et rangement de
 * « Schémas » dans la famille Documents (D-260, correction D-262 : par sa clé, dans `moduleTabGroupKey`).
 * Sans mesure (rendu en chaîne) : tous les onglets dans la liste, aucun « Plus ». Le clavier s'essaie en e2e
 * (`tests/e2e/onglets-plus.spec.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { blankMethod } from '../../src/core/methods/builtin/blank';
import type { ProjectTab } from '../../src/renderer/features/types';
import { projectNavGroups } from '../../src/renderer/features/projects/projectNavAdapter';
import { ProjectTabBar, plusAriaLabel, plusLabel } from '../../src/renderer/features/projects/tab-bar/ProjectTabBar';

const moduleTab = (key: string, label: string, group?: ProjectTab['group']): ProjectTab => ({ key, label, order: 0, ...(group ? { group } : {}), isAvailable: () => true, render: () => null });

const GROUPES = [
  { key: 'synthese', label: 'Synthèse', tabs: [{ key: 'cockpit', label: 'Tableau de bord' }] },
  { key: 'travail', label: 'Travail', tabs: [{ key: 'view:liste', label: 'Liste' }, { key: 'view:kanban', label: 'Kanban' }] },
  { key: 'vide', label: 'Vide', tabs: [] },
  { key: 'projet', label: 'Projet', tabs: [{ key: 'sheet', label: 'Fiche projet' }, { key: 'history', label: 'Historique' }] },
];

const rendre = (active = 'view:kanban') =>
  renderToStaticMarkup(
    createElement(ProjectTabBar<string>, { label: 'Rubriques du projet', groups: GROUPES, active, onChange: () => {}, panelClassName: 'tab-panel' }, createElement('p', null, 'contenu')),
  );

/** Partie de la chaîne qui est la liste d'onglets (jusqu'à sa fermeture, avant le bouton et les copies). */
const liste = (html: string) => html.slice(html.indexOf('role="tablist"'), html.indexOf('tab-bar-measure'));
const copies = (html: string) => /<div class="tabs tab-groups tab-bar-measure"[^>]*>.*?<\/div>/.exec(html)![0];

describe('ONGLETS-PLUS — barre du projet, rendu statique', () => {
  it('une seule liste nommée, tous les onglets, dans l’ordre des familles, intitulés décoratifs, aucun « Plus »', () => {
    const html = rendre();
    expect(html.match(/role="tablist"/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Rubriques du projet"');
    const l = liste(html);
    expect([...l.matchAll(/role="tab"[^>]*>([^<]+)</g)].map((m) => m[1])).toEqual(['Tableau de bord', 'Liste', 'Kanban', 'Fiche projet', 'Historique']);
    expect([...l.matchAll(/class="tab-group-label[^"]*"[^>]*aria-hidden="true">([^<]+)</g)].map((m) => m[1])).toEqual(['Synthèse', 'Travail', 'Projet']);
    // Famille vide : ni intitulé, ni trait.
    expect(html).not.toContain('Vide');
    expect(html).not.toContain('aria-haspopup');
    expect(liste(html)).not.toContain('Plus (');
    expect(html).not.toContain('tab-bar-more');
  });

  it('chaque onglet porte sa famille et son rang (aide d’essai) ; l’ouvert est sélectionné et seul dans la séquence Tab', () => {
    const l = liste(rendre());
    expect([...l.matchAll(/data-famille="([^"]+)" data-rang="(\d+)"/g)].map((m) => `${m[1]}:${m[2]}`)).toEqual(['Synthèse:0', 'Travail:1', 'Travail:2', 'Projet:3', 'Projet:4']);
    expect(l.match(/aria-selected="true"/g)).toHaveLength(1);
    expect(l).toMatch(/data-tab="view:kanban"[^>]*tabindex="0"[^>]*aria-selected="true"/i);
    expect(l.match(/tabindex="0"/gi)).toHaveLength(1);
  });

  it('panneau relié à l’onglet ouvert', () => {
    const html = rendre('history');
    const id = /id="([^"]+)" data-tab="history"/.exec(html)![1]!;
    expect(html).toContain(`role="tabpanel"`);
    expect(html).toMatch(new RegExp(`role="tabpanel"[^>]*aria-labelledby="${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`));
    expect(html).toContain('contenu');
  });

  it('copies de mesure : cachées, inertes, sans rôle, sans identifiant, sans data-tab, sans texte', () => {
    const c = copies(rendre());
    expect(c).toMatch(/^<div class="tabs tab-groups tab-bar-measure" aria-hidden="true" inert="">/);
    expect(c).not.toMatch(/role=|\sid=|data-tab=/);
    // Aucun texte entre balises : les libellés ne sont que dans `data-libelle` (posés par CSS).
    expect(c.replace(/<[^>]*>/g, '')).toBe('');
    expect(c).toContain('data-libelle="Fiche projet"');
    expect(c).toContain(`data-libelle="${plusLabel(10)}"`);
  });

  it('nom lu du bouton « Plus » : contient le texte visible', () => {
    expect(plusLabel(3)).toBe('Plus (3) ▾');
    expect(plusAriaLabel(3)).toBe('Plus (3) : onglets rangés');
    expect(plusAriaLabel(3).startsWith(plusLabel(3).replace(' ▾', ''))).toBe(true);
  });
});

describe('ONGLETS-PLUS — « Schémas » rangé dans la famille Documents (D-260)', () => {
  it('par sa clé `diagrams`, quel que soit son groupe déclaré ; « Communications » reste dans Suivi', () => {
    const groups = projectNavGroups({
      def: blankMethod,
      items: [],
      moduleTabs: [moduleTab('documents', 'Documents'), moduleTab('diagrams', 'Schémas'), moduleTab('communications', 'Communications')],
      baselines: false,
      proposals: false,
      copy: false,
    });
    expect(groups.find((g) => g.key === 'documents')!.tabs.map((t) => t.key)).toEqual(['tab:documents', 'tab:diagrams']);
    expect(groups.find((g) => g.key === 'groupe:suivi')!.tabs.map((t) => t.key)).toEqual(['tab:communications']);
  });
});
