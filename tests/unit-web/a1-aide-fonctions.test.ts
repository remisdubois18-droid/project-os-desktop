/**
 * Chantier A1-MENU-SIMPLE, étape 5 : l'Aide. Onglet « Toutes les fonctions » (D-1415) : la liste entière, puis huit sujets, chacun renvoie
 * à une rubrique ou à un écran qui existe (libellé lu au registre, jamais recopié) ; « Pour commencer » ne parle plus
 * de synchronisation entre postes et cite les cinq parties (D-348). Texte de navigation sur la tête de départ : rien
 * n'est promis de ce que D1A, B1, C1 et C2 ajoutent.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { workspaceSections } from '../../src/renderer/features/registry';
import { FUNCTION_TOPICS, labelOfEntry, panelFor } from '../../src/renderer/features/help/functions-help';
import { HelpPage } from '../../src/renderer/features/help/HelpPage';
import { SHELL_ENTRIES, routeOf } from '../../src/renderer/shell/menu/model';
import { NavigationContext } from '../../src/renderer/shell/navigation';

const nav = { route: { kind: 'help' as const }, navigate: () => undefined };
const render = (props: Parameters<typeof HelpPage>[0] = {}) =>
  renderToStaticMarkup(createElement(NavigationContext.Provider, { value: nav }, createElement(HelpPage, props)));

describe('Aide : « Toutes les fonctions »', () => {
  it('huit sujets, chacun avec une rubrique du registre ou un écran du cadre', () => {
    expect(FUNCTION_TOPICS).toHaveLength(8);
    const connues = new Set([...SHELL_ENTRIES.map((e) => e.key), ...workspaceSections().map((s) => s.key)]);
    for (const t of FUNCTION_TOPICS) {
      expect(connues.has(t.entry), t.id).toBe(true);
      expect(labelOfEntry(t.entry), t.id).toBeTruthy();
      expect(routeOf(t.entry).kind, t.id).toBeTruthy();
    }
    expect(new Set(FUNCTION_TOPICS.map((t) => t.id)).size).toBe(8);
  });

  it('l’onglet existe et rend les huit sujets avec « Y aller » et le libellé lu au registre', () => {
    const html = render({ initialPanel: 'fonctions' });
    expect(html).toContain('Toutes les fonctions');
    expect(html.match(/Y aller/g)?.length).toBeGreaterThanOrEqual(8);
    for (const t of FUNCTION_TOPICS) expect(html, t.id).toContain(labelOfEntry(t.entry)!.replace(/'/g, '&#x27;'));
  });

  it('chaque sujet tient en deux ou trois phrases', () => {
    for (const t of FUNCTION_TOPICS) {
      const phrases = t.text.split(/(?<=[.!?])\s+/).filter(Boolean);
      expect(phrases.length, t.id).toBeGreaterThanOrEqual(2);
      // « Kanban » : trois phrases figées par `klibre-ecrans` (2 d'entre elles, mot pour mot) + une quatrième pour T6/T7 (AIDE-T6-T10).
      expect(phrases.length, t.id).toBeLessThanOrEqual(t.id === 'kanban' ? 4 : 3);
    }
  });

  it('aucune promesse sur les chantiers voisins', () => {
    const tout = FUNCTION_TOPICS.map((t) => t.text).join(' ');
    expect(tout).not.toMatch(/bient[ôo]t|prochainement|sera disponible|D1A|B1|C1|C2/);
  });

  it('D-359 : situe chaque rubrique dans sa partie ou dans le menu du projet ; plus d’onglet de projet ni de compte', () => {
    const PARTIES = /« (Ma journée|Portefeuille|Projet|Studio|Paramètres) »|(?:le|du) volet « (Tableau de bord|Tâches|Planning|Risques et décisions|Réunions et communication|Budget et achats|Documents|Fiche projet) »/; // S6 (D-443) : espaces du menu du projet
    // Le Kanban (texte figé par `klibre-ecrans`) se rejoint par « Y aller » ; tous les autres sujets nomment la partie.
    for (const t of FUNCTION_TOPICS.filter((x) => x.id !== 'kanban')) expect(t.text, t.id).toMatch(PARTIES);
    const tout = FUNCTION_TOPICS.map((t) => t.text).join(' ');
    expect(tout).not.toContain('onglet « Documents »');
    expect(tout).not.toMatch(/votre compte/);
  });

  it('s’ouvre d’emblée quand on vient d’une rubrique qui y correspond', () => {
    for (const t of FUNCTION_TOPICS) expect(panelFor(t.entry), t.entry).toBe('fonctions');
    expect(panelFor('journal')).toBe('start');
    expect(panelFor(null)).toBe('start');
  });
});

describe('Aide : « Pour commencer »', () => {
  const html = render();
  it('cite les cinq parties et le menu du projet, plus de synchronisation entre postes', () => {
    for (const partie of ['Ma journée', 'Portefeuille', 'Projet', 'Studio', 'Paramètres']) expect(html).toContain(`« ${partie} »`);
    expect(html).toContain('Pour un projet ouvert, il montre huit volets');
    expect(html).not.toContain('Personnaliser le menu');
    expect(html).not.toMatch(/synchronis/i);
    expect(html).not.toContain('Deux modèles');
  });
});
