/**
 * Chantier U, lot U3 (ADR-U1 v3) : documents de disposition, modèles fournis, résolution du menu, décision « espace ou
 * poste » (§4.3 ; MC71-UC-1 garde jamais au rejeu, UC-3 condition exacte), fait « espace antérieur au module » (§6.1).
 */
import { describe, expect, it } from 'vitest';
import { existedBeforeModule } from '../../src/backend/modules/ui/service';
import { documentFitsScope, readDocument, uiScopeSchema } from '../../src/core/ui/layout';
import { providedHome, providedMenu, SHELL_KEYS } from '../../src/core/ui/templates';


describe('documents de disposition', () => {
  it('portée : menu, home, dashboard:<clé de méthode> seulement (MC71-UC-13)', () => {
    expect(uiScopeSchema.safeParse('menu').success).toBe(true);
    expect(uiScopeSchema.safeParse('dashboard:builtin.simple').success).toBe(true);
    expect(uiScopeSchema.safeParse('dashboard:-x').success).toBe(false);
    expect(uiScopeSchema.safeParse('dashboard:.x').success).toBe(false);
    expect(uiScopeSchema.safeParse('autre').success).toBe(false);
  });

  it('un document ne convient qu’à sa portée ; lecture tolérante d’un document inconnu', () => {
    const menu = providedMenu('complet');
    expect(documentFitsScope('menu', menu)).toBe(true);
    expect(documentFitsScope('home', menu)).toBe(false);
    const overlay = { format: 'project-os/ui-dashboard' as const, version: 1 as const, methodKey: 'builtin.simple', seenMethodVersion: '1.3.0', order: [] as string[], hidden: [] as string[], known: [] as string[] };
    expect(documentFitsScope('dashboard:builtin.simple', overlay)).toBe(true);
    expect(documentFitsScope('dashboard:builtin.phases', overlay)).toBe(false);
    expect(readDocument('menu', '{"format":"project-os/ui-menu","version":2}')).toBeNull();
    expect(readDocument('menu', 'pas du JSON')).toBeNull();
    expect(readDocument('menu', JSON.stringify(menu))).toEqual(menu);
  });

  it('modèles fournis : « Complet » range toutes les rubriques connues, « Essentiel » peu ; « Mon travail » d’abord', () => {
    const complet = providedMenu('complet');
    const essentiel = providedMenu('essentiel');
    expect(complet.landing).toBe(SHELL_KEYS.myWork);
    expect(complet.groups.flatMap((g) => g.entries)).toEqual(expect.arrayContaining(['portfolio', 'studio', 'workdays', 'journal', 'backup']));
    expect(essentiel.groups.flatMap((g) => g.entries)).not.toContain('workdays');
    expect(providedHome('essentiel').encarts.map((e) => e.key)).toEqual(['overdue', 'meetings-week', 'decisions', 'proposals']);
  });
});

describe('fait « espace antérieur au module » (§6.1)', () => {
  it('compare la création de l’espace à l’installation du module', () => {
    expect(existedBeforeModule('2026-10-01T08:00:00.000Z', '2026-10-05T08:00:00.000Z')).toBe(true);
    expect(existedBeforeModule('2026-10-05T08:00:00.000Z', '2026-10-05T08:00:01.000Z')).toBe(false);
  });
});

describe('surcouche des tableaux de bord (§7)', async () => {
  const { applyOverlay, composedCardIds } = await import('../../src/core/ui/dashboard');
  const overlay = (o: Partial<{ order: string[]; hidden: string[]; known: string[]; seenMethodVersion: string }>) => ({
    format: 'project-os/ui-dashboard' as const,
    version: 1 as const,
    methodKey: 'm',
    seenMethodVersion: o.seenMethodVersion ?? '1.0.0',
    order: o.order ?? [],
    hidden: o.hidden ?? [],
    known: o.known ?? [],
  });

  it('identifiant unique d’un encart de vue cité deux fois (MC69-UA-4)', () => {
    expect(
      composedCardIds([
        { kind: 'builtin', key: 'avancement' },
        { kind: 'view', view: 'actions' },
        { kind: 'view', view: 'actions', categories: ['done'] },
        { kind: 'module', key: 'risks' },
      ]),
    ).toEqual(['builtin:avancement', 'view:actions#1', 'view:actions#2', 'module:risks']);
  });

  it('sans surcouche : ordre de la méthode', () => {
    expect(applyOverlay(['a', 'b'], null, '1.0.0')).toMatchObject({ shown: ['a', 'b'], methodChanged: false });
  });

  it('ordre et masquage personnels ; encart nouveau à sa place ; encart retiré compté ; méthode changée signalée', () => {
    const r = applyOverlay(['a', 'b', 'n', 'c'], overlay({ order: ['c', 'a', 'old'], hidden: ['b'], known: ['a', 'b', 'c', 'old'] }), '2.0.0');
    expect(r.shown).toEqual(['c', 'a', 'n']);
    expect(r.hidden).toEqual(['b']);
    expect(r.added).toEqual(['n']);
    expect(r.removed).toBe(1);
    expect(r.methodChanged).toBe(true);
  });
});
