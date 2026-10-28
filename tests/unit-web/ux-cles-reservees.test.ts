/**
 * Chantier U, lot U3 (REP-20261005-1230-U, U-2) : aucune rubrique d'un module ne prend une clé réservée au cadre de
 * l'espace (`shell:*`) ; chaque entrée du cadre a son écran ; le menu résolu garde « Toutes les rubriques » et « Aide »
 * en bas pour toute disposition, et chaque rubrique déclarée est soit dans le menu, soit dans « Toutes les rubriques ».
 */
import { describe, expect, it } from 'vitest';
import { resolveMenu } from '../../src/core/ui/resolve';
import { FIXED_BOTTOM, providedMenu, SHELL_KEYS } from '../../src/core/ui/templates';
import { workspaceSections } from '../../src/renderer/features/registry';
import { routeOf, SHELL_ENTRIES } from '../../src/renderer/shell/menu/model';

describe('clés réservées du cadre de l’espace', () => {
  it('aucune rubrique de module ne commence par « shell: »', () => {
    expect(workspaceSections().filter((s) => s.key.startsWith('shell:')).map((s) => s.key)).toEqual([]);
  });

  it('chaque entrée réservée a un libellé et un écran du cadre', () => {
    for (const key of Object.values(SHELL_KEYS)) {
      expect(SHELL_ENTRIES.find((e) => e.key === key)?.label, key).toBeTruthy();
      expect(routeOf(key).kind, key).not.toBe('section');
    }
  });

  it('avec les rubriques réelles, rien n’est perdu et le bas reste fixe, pour les trois modèles', () => {
    const available = [...SHELL_ENTRIES.map((e) => ({ key: e.key, label: e.label })), ...workspaceSections().map((s) => ({ key: s.key, label: s.label }))];
    for (const t of ['personne-seule', 'essentiel', 'complet'] as const) {
      const r = resolveMenu(providedMenu(t, { team: true }), available, () => 'yes');
      expect(r.bottom.map((e) => e.key)).toEqual([...FIXED_BOTTOM]);
      const inMenu = r.groups.flatMap((g) => g.entries.map((e) => e.key));
      const out = r.outOfMenu.map((e) => e.key);
      for (const e of available.filter((x) => !(FIXED_BOTTOM as readonly string[]).includes(x.key))) expect([...inMenu, ...out], `${t} : ${e.key}`).toContain(e.key);
    }
    // « Complet » : toutes les rubriques réelles dans le menu.
    const complet = resolveMenu(providedMenu('complet', { team: true }), available, () => 'yes');
    expect(complet.outOfMenu).toEqual([]);
  });
});
