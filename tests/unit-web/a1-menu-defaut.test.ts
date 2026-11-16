/**
 * Chantier A1-MENU-SIMPLE, étape 1 : le modèle par défaut est **calculé**, jamais écrit. Individuel → « Personne
 * seule », équipe → « Complet ». Une disposition enregistrée n'est pas touchée.
 */
import { describe, expect, it } from 'vitest';
import { resolveMenu } from '../../src/core/ui/resolve';
import { OTHER_GROUP, providedHome, providedMenu } from '../../src/core/ui/templates';
import { workspaceSections } from '../../src/renderer/features/registry';
import { SHELL_ENTRIES } from '../../src/renderer/shell/menu/model';
import { DEFAULT_LANDING, defaultHomeFor, defaultMenuFor, defaultTemplateFor } from '../../src/renderer/shell/menu/usePreferences';

describe('modèle par défaut calculé', () => {
  it('individuel → personne-seule ; équipe → complet', () => {
    expect(defaultTemplateFor(false)).toBe('personne-seule');
    expect(defaultTemplateFor(true)).toBe('complet');
  });

  it('menu et « Mon travail » par défaut suivent le mode', () => {
    expect(defaultMenuFor(false)).toEqual({ ...providedMenu('personne-seule', { team: false }), landing: DEFAULT_LANDING });
    expect(defaultMenuFor(true)).toEqual({ ...providedMenu('complet', { team: true }), landing: DEFAULT_LANDING });
    expect(defaultHomeFor(false)).toEqual(providedHome('personne-seule'));
    expect(defaultHomeFor(true)).toEqual(providedHome('complet'));
  });

  it('fonctions pures : appels répétés identiques, aucun effet', () => {
    expect(defaultMenuFor(false)).toEqual(defaultMenuFor(false));
    expect(defaultMenuFor(false)).not.toBe(defaultMenuFor(false));
  });
});

describe('registre réel des rubriques', () => {
  it('« Personne seule » range les 24 rubriques réelles : aucune dans « Autres rubriques », individuel comme équipe', () => {
    const available = [...SHELL_ENTRIES.map((e) => ({ key: e.key, label: e.label })), ...workspaceSections().map((s) => ({ key: s.key, label: s.label }))];
    expect(workspaceSections()).toHaveLength(21); // F2 : + « Partage de projets » ; CAL-c : + « Mes jours de travail » ; D233 : + « Disques montés dans un dossier »
    for (const team of [false, true]) {
      const r = resolveMenu(providedMenu('personne-seule', { team }), available, () => 'yes');
      expect(r.groups.find((g) => g.key === OTHER_GROUP.key), `team=${team}`).toBeUndefined();
      expect(r.groups.flatMap((g) => g.entries)).toHaveLength(24);
    }
  });
});
