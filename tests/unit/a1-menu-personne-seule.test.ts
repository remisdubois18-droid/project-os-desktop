/**
 * Chantier A1-MENU-SIMPLE, étape 1 : le modèle de menu « Personne seule » (D-59). Groupes et entrées exacts, aucune clé
 * deux fois. V1 sans équipe (D-313). Depuis D-348 (cinq parties), l'écran ne lit plus la disposition de menu : ces modèles
 * ne servent plus qu'au module `ui` (documents enregistrés), en attendant son nettoyage.
 */
import { describe, expect, it } from 'vitest';
import { PLUS_GROUP, providedHome, providedMenu, SHELL_KEYS } from '../../src/core/ui/templates';

describe('modèle « Personne seule »', () => {
  const m = providedMenu('personne-seule');

  it('groupes et entrées exacts', () => {
    expect(m.base).toBe('personne-seule');
    expect(m.landing).toBe(SHELL_KEYS.myWork);
    expect(m.hidden).toEqual([]);
    expect(PLUS_GROUP).toEqual({ key: 'plus', label: 'Réglages et outils' });
    // D-340 (audit UX-01) : menu par activité ; les réglages et outils rares repliés en dernier.
    expect(m.groups.map((g) => [g.key, g.label])).toEqual([
      ['principal', 'Au quotidien'],
      ['projets', 'Projets'],
      ['reunions', 'Réunions et documents'],
      ['plus', 'Réglages et outils'],
    ]);
    expect(m.groups.map((g) => g.entries)).toEqual([
      [SHELL_KEYS.myWork, 'assistant-ia'],
      [SHELL_KEYS.projects, 'requests', 'portfolio', 'reports', 'decisions', 'people', 'studio'],
      [SHELL_KEYS.meetings, 'recordings', 'documents'],
      ['backup', 'workdays', 'providers', 'connectors', 'imports', 'sharing', 'extensions', 'documents-folder', 'documents-formats', 'disques-montes', 'journal', 'vault', 'updates'],
    ]);
  });

  it('aucune clé deux fois', () => {
    const all = m.groups.flatMap((g) => g.entries);
    expect(new Set(all).size).toBe(all.length);
  });

  it('« Mon travail » : mêmes encarts que les autres modèles, base personne-seule', () => {
    expect(providedHome('personne-seule').base).toBe('personne-seule');
    expect(providedHome('personne-seule').encarts).toEqual(providedHome('complet').encarts);
  });

  it('« Essentiel » et « Complet » : mêmes groupes par activité (D-340) ; « Complet » range les 24 rubriques, dépliées', () => {
    const complet = providedMenu('complet');
    expect(complet.groups.flatMap((g) => g.entries)).toHaveLength(25);
    expect(complet.hidden).toEqual([]);
    expect(complet.groups.map((g) => g.label)).toEqual(['Au quotidien', 'Projets', 'Réunions et documents', 'Réglages et outils']);
    expect(complet.groups.some((g) => g.key === PLUS_GROUP.key)).toBe(false);
    expect(providedMenu('essentiel').groups.flatMap((g) => g.entries)).toEqual([SHELL_KEYS.myWork, 'assistant-ia', SHELL_KEYS.projects, SHELL_KEYS.meetings, 'documents']);
  });
});
