/**
 * Chantier A1-MENU-SIMPLE, étape 1 : le modèle de menu « Personne seule » (D-59). Groupes et entrées exacts, aucune clé
 * deux fois, les 23 rubriques connues toutes placées (aucune dans « Autres rubriques »). V1 sans équipe (D-313).
 */
import { describe, expect, it } from 'vitest';
import { resolveMenu } from '../../src/core/ui/resolve';
import { FIXED_BOTTOM, OTHER_GROUP, PLUS_GROUP, providedHome, providedMenu, SHELL_KEYS } from '../../src/core/ui/templates';

// Les 23 rubriques connues (3 du cadre + 20 des modules ; D-317 ajoute « decisions » ; D-328 ajoute « people » (liste des personnes) dans « Travail » ; ASSISTANT-IA-CLAUDE ajoute « assistant-ia » dans « Travail » ; F2 ajoute « sharing », D233 ajoute « disques-montes », sous « Plus » ; D-313 retire les quatre rubriques d'équipe ; D-321 range les packs d'éléments dans « Méthodes » ; audit FUN-02 ajoute « requests », sous « Plus »). Le registre réel des rubriques vit côté interface : il est
// contrôlé dans `tests/unit-web/a1-menu-defaut.test.ts` (le projet TypeScript « node » n'a pas la bibliothèque DOM).
const KNOWN = [
  SHELL_KEYS.myWork, SHELL_KEYS.projects, 'assistant-ia', 'decisions', 'people', SHELL_KEYS.meetings, 'requests', 'portfolio', 'recordings', 'documents', 'documents-formats', 'documents-folder', 'disques-montes', 'sharing', 'workdays',
  'studio', 'extensions', 'connectors', 'providers', 'imports', 'backup', 'journal', 'vault', 'updates',
];
const available = () => [...KNOWN, ...FIXED_BOTTOM].map((key) => ({ key, label: key }));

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
      [SHELL_KEYS.projects, 'requests', 'portfolio', 'decisions', 'people', 'studio'],
      [SHELL_KEYS.meetings, 'recordings', 'documents'],
      ['backup', 'workdays', 'providers', 'connectors', 'imports', 'sharing', 'extensions', 'documents-folder', 'documents-formats', 'disques-montes', 'journal', 'vault', 'updates'],
    ]);
  });

  it('aucune clé deux fois', () => {
    const all = m.groups.flatMap((g) => g.entries);
    expect(new Set(all).size).toBe(all.length);
  });

  it('les 23 rubriques connues sont toutes placées, aucune dans « Autres rubriques »', () => {
    const r = resolveMenu(m, available(), () => 'yes');
    expect(r.groups.find((g) => g.key === OTHER_GROUP.key)).toBeUndefined();
    const placed = r.groups.flatMap((g) => g.entries.map((e) => e.key));
    expect(placed).toHaveLength(24);
    for (const e of available().filter((x) => !(FIXED_BOTTOM as readonly string[]).includes(x.key))) expect(placed, e.key).toContain(e.key);
    expect(r.bottom.map((e) => e.key)).toEqual([...FIXED_BOTTOM]);
    expect(r.outOfMenu).toEqual([]);
  });

  it('« Mon travail » : mêmes encarts que les autres modèles, base personne-seule', () => {
    expect(providedHome('personne-seule').base).toBe('personne-seule');
    expect(providedHome('personne-seule').encarts).toEqual(providedHome('complet').encarts);
  });

  it('« Essentiel » et « Complet » : mêmes groupes par activité (D-340) ; « Complet » range les 23 rubriques, dépliées', () => {
    const complet = providedMenu('complet');
    expect(complet.groups.flatMap((g) => g.entries)).toHaveLength(24);
    expect(complet.hidden).toEqual([]);
    expect(complet.groups.map((g) => g.label)).toEqual(['Au quotidien', 'Projets', 'Réunions et documents', 'Réglages et outils']);
    expect(complet.groups.some((g) => g.key === PLUS_GROUP.key)).toBe(false);
    expect(providedMenu('essentiel').groups.flatMap((g) => g.entries)).toEqual([SHELL_KEYS.myWork, 'assistant-ia', SHELL_KEYS.projects, SHELL_KEYS.meetings, 'documents']);
  });
});
