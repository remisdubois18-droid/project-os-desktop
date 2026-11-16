/**
 * Chantier A1-MENU-SIMPLE, étape 1 : le modèle de menu « Personne seule » (D-59). Groupes et entrées exacts, aucune clé
 * deux fois, les 24 rubriques connues toutes placées (aucune dans « Autres rubriques »), groupe « Équipe » ajouté en équipe.
 */
import { describe, expect, it } from 'vitest';
import { resolveMenu } from '../../src/core/ui/resolve';
import { FIXED_BOTTOM, OTHER_GROUP, PLUS_GROUP, providedHome, providedMenu, SHELL_KEYS } from '../../src/core/ui/templates';

// Les 24 rubriques connues (3 du cadre + 21 des modules ; F2 ajoute « sharing », D233 ajoute « disques-montes », sous « Plus »). Le registre réel des rubriques vit côté interface : il est
// contrôlé dans `tests/unit-web/a1-menu-defaut.test.ts` (le projet TypeScript « node » n'a pas la bibliothèque DOM).
const KNOWN = [
  SHELL_KEYS.myWork, SHELL_KEYS.projects, SHELL_KEYS.meetings, 'portfolio', 'recordings', 'documents', 'documents-formats', 'documents-folder', 'disques-montes', 'sharing', 'workdays',
  'team-setup', 'access', 'sync', 'hosting', 'studio', 'packs', 'extensions', 'connectors', 'providers', 'imports', 'backup', 'journal', 'vault',
];
const available = () => [...KNOWN, ...FIXED_BOTTOM].map((key) => ({ key, label: key }));

describe('modèle « Personne seule »', () => {
  const m = providedMenu('personne-seule', { team: false });

  it('groupes et entrées exacts', () => {
    expect(m.base).toBe('personne-seule');
    expect(m.landing).toBe(SHELL_KEYS.myWork);
    expect(m.hidden).toEqual([]);
    expect(PLUS_GROUP).toEqual({ key: 'plus', label: 'Plus' });
    expect(m.groups.map((g) => [g.key, g.label])).toEqual([
      ['principal', 'Travail'],
      ['reunions', 'Réunions'],
      ['documents', 'Documents'],
      ['reglages', 'Réglages'],
      ['plus', 'Plus'],
    ]);
    expect(m.groups.map((g) => g.entries)).toEqual([
      [SHELL_KEYS.myWork, SHELL_KEYS.projects],
      [SHELL_KEYS.meetings, 'recordings'],
      ['documents'],
      ['studio', 'backup'],
      ['portfolio', 'documents-formats', 'documents-folder', 'disques-montes', 'sharing', 'workdays', 'team-setup', 'access', 'sync', 'hosting', 'packs', 'extensions', 'connectors', 'providers', 'imports', 'journal', 'vault'],
    ]);
  });

  it('aucune clé deux fois', () => {
    const all = m.groups.flatMap((g) => g.entries);
    expect(new Set(all).size).toBe(all.length);
  });

  it('les 24 rubriques connues sont toutes placées, aucune dans « Autres rubriques »', () => {
    const r = resolveMenu(m, available(), () => 'yes');
    expect(r.groups.find((g) => g.key === OTHER_GROUP.key)).toBeUndefined();
    const placed = r.groups.flatMap((g) => g.entries.map((e) => e.key));
    expect(placed).toHaveLength(24);
    for (const e of available().filter((x) => !(FIXED_BOTTOM as readonly string[]).includes(x.key))) expect(placed, e.key).toContain(e.key);
    expect(r.bottom.map((e) => e.key)).toEqual([...FIXED_BOTTOM]);
    expect(r.outOfMenu).toEqual([]);
  });

  it('équipe : groupe « Équipe » ajouté, « Membres et rôles » ne reste pas sous « Plus »', () => {
    const t = providedMenu('personne-seule', { team: true });
    const eq = t.groups.find((g) => g.key === 'equipe');
    expect(eq?.entries).toContain('access');
    const plus = t.groups.find((g) => g.key === 'plus')!;
    expect(plus.entries).not.toContain('access');
    const all = t.groups.flatMap((g) => g.entries);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(24);
  });

  it('« Mon travail » : mêmes encarts que les autres modèles, base personne-seule', () => {
    expect(providedHome('personne-seule').base).toBe('personne-seule');
    expect(providedHome('personne-seule').encarts).toEqual(providedHome('complet').encarts);
  });

  it('« Essentiel » et « Complet » inchangés', () => {
    expect(providedMenu('complet', { team: false }).groups.flatMap((g) => g.entries)).toHaveLength(20);
    expect(providedMenu('essentiel', { team: false }).groups.flatMap((g) => g.entries)).toEqual([SHELL_KEYS.myWork, SHELL_KEYS.projects, SHELL_KEYS.meetings, 'documents']);
  });
});
