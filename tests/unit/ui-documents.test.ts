/**
 * Chantier U, lot U3 (ADR-U1 v3) : documents de disposition, modèles fournis, résolution du menu, décision « espace ou
 * poste » (§4.3 ; MC71-UC-1 garde jamais au rejeu, UC-3 condition exacte), fait « espace antérieur au module » (§6.1).
 */
import { describe, expect, it } from 'vitest';
import { writeTarget, existedBeforeModule } from '../../src/backend/modules/ui/service';
import { documentFitsScope, readDocument, uiScopeSchema } from '../../src/core/ui/layout';
import { resolveMenu, type EntryRight } from '../../src/core/ui/resolve';
import { FIXED_BOTTOM, providedHome, providedMenu, SHELL_KEYS } from '../../src/core/ui/templates';

const SECTIONS = [
  { key: SHELL_KEYS.myWork, label: 'Mon travail' },
  { key: SHELL_KEYS.projects, label: 'Projets' },
  { key: SHELL_KEYS.meetings, label: 'Réunions' },
  { key: 'portfolio', label: 'Portefeuille' },
  { key: 'studio', label: 'Méthodes' },
  { key: 'access', label: 'Membres et rôles' },
  { key: 'journal', label: 'Journal' },
  { key: 'extension.demo', label: 'Rubrique d’une extension' },
  { key: SHELL_KEYS.all, label: 'Toutes les rubriques' },
  { key: SHELL_KEYS.help, label: 'Aide' },
];
const all = (): EntryRight => 'yes';

describe('documents de disposition', () => {
  it('portée : menu, home, dashboard:<clé de méthode> seulement (MC71-UC-13)', () => {
    expect(uiScopeSchema.safeParse('menu').success).toBe(true);
    expect(uiScopeSchema.safeParse('dashboard:builtin.simple').success).toBe(true);
    expect(uiScopeSchema.safeParse('dashboard:-x').success).toBe(false);
    expect(uiScopeSchema.safeParse('dashboard:.x').success).toBe(false);
    expect(uiScopeSchema.safeParse('autre').success).toBe(false);
  });

  it('un document ne convient qu’à sa portée ; lecture tolérante d’un document inconnu', () => {
    const menu = providedMenu('complet', { team: false });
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
    const complet = providedMenu('complet', { team: false });
    const essentiel = providedMenu('essentiel', { team: false });
    expect(complet.landing).toBe(SHELL_KEYS.myWork);
    expect(complet.groups.flatMap((g) => g.entries)).toEqual(expect.arrayContaining(['portfolio', 'studio', 'access', 'journal', 'backup']));
    expect(essentiel.groups.flatMap((g) => g.entries)).not.toContain('access');
    expect(providedMenu('essentiel', { team: true }).groups.flatMap((g) => g.entries)).toContain('access');
    expect(providedHome('essentiel').encarts.map((e) => e.key)).toEqual(['overdue', 'meetings-week', 'decisions', 'proposals']);
  });
});

describe('résolution du menu', () => {
  it('rubrique inconnue des modèles : « Autres rubriques » ; Toutes les rubriques et Aide toujours en bas', () => {
    const r = resolveMenu(providedMenu('complet', { team: false }), SECTIONS, all);
    expect(r.groups.at(-1)).toMatchObject({ key: 'autres', entries: [{ key: 'extension.demo' }] });
    expect(r.bottom.map((e) => e.key)).toEqual([...FIXED_BOTTOM]);
    expect(r.groups.flatMap((g) => g.entries.map((e) => e.key))).not.toContain(SHELL_KEYS.help);
  });

  it('« Essentiel » : rubrique connue non rangée hors du menu mais dans « Toutes les rubriques » ; inconnue dans « Autres »', () => {
    const r = resolveMenu(providedMenu('essentiel', { team: false }), SECTIONS, all);
    const keys = r.groups.flatMap((g) => g.entries.map((e) => e.key));
    expect(keys).toEqual(expect.arrayContaining([SHELL_KEYS.myWork, SHELL_KEYS.projects, SHELL_KEYS.meetings, 'extension.demo']));
    expect(keys).not.toContain('studio');
    expect(r.outOfMenu).toEqual(expect.arrayContaining([{ key: 'studio', label: 'Méthodes', reason: 'hidden' }, { key: 'journal', label: 'Journal', reason: 'hidden' }]));
    // Rien n'est perdu : chaque rubrique est soit dans le menu, soit dans « Toutes les rubriques ».
    const out = r.outOfMenu.map((e) => e.key);
    for (const s of SECTIONS.filter((x) => !(FIXED_BOTTOM as readonly string[]).includes(x.key))) expect([...keys, ...out]).toContain(s.key);
  });

  it('les clés réservées « Toutes les rubriques » et « Aide » ne peuvent pas être masquées ni déplacées', () => {
    const layout = { ...providedMenu('complet', { team: false }), hidden: [SHELL_KEYS.all, SHELL_KEYS.help], groups: [{ key: 'x', label: 'X', entries: [SHELL_KEYS.help] }] };
    const r = resolveMenu(layout, SECTIONS, all);
    expect(r.bottom.map((e) => e.key)).toEqual([...FIXED_BOTTOM]);
    expect(r.outOfMenu.map((e) => e.key)).not.toContain(SHELL_KEYS.help);
  });

  it('masquée par la personne : hors du menu, raison « hidden » ; clé disparue de l’application : ignorée', () => {
    const layout = { ...providedMenu('complet', { team: false }), hidden: ['journal'], groups: [{ key: 'g', label: 'G', entries: ['ancienne.rubrique', 'studio'] }] };
    const r = resolveMenu(layout, SECTIONS, all);
    expect(r.outOfMenu).toContainEqual({ key: 'journal', label: 'Journal', reason: 'hidden' });
    expect(r.groups[0]!.entries.map((e) => e.key)).toEqual(['studio']);
  });

  it('droits : refusée → hors du menu (raison « denied ») sauf « afficher quand même » ; partielle → affichée', () => {
    const rights = (k: string): EntryRight => (k === 'access' ? 'no' : k === 'portfolio' ? 'partial' : 'yes');
    const r = resolveMenu(providedMenu('complet', { team: true }), SECTIONS, rights);
    const keys = r.groups.flatMap((g) => g.entries.map((e) => e.key));
    expect(keys).toContain('portfolio');
    expect(keys).not.toContain('access');
    expect(r.outOfMenu).toContainEqual({ key: 'access', label: 'Membres et rôles', reason: 'denied' });
    const forced = resolveMenu({ ...providedMenu('complet', { team: true }), shownDespiteDenied: ['access'] }, SECTIONS, rights);
    expect(forced.groups.flatMap((g) => g.entries.map((e) => e.key))).toContain('access');
  });

  it('rubrique nouvelle (absente de `known`) marquée « nouvelle »', () => {
    const layout = { ...providedMenu('complet', { team: false }), known: SECTIONS.filter((s) => s.key !== 'extension.demo').map((s) => s.key) };
    const r = resolveMenu(layout, SECTIONS, all);
    const entries = r.groups.flatMap((g) => g.entries);
    expect(entries.find((e) => e.key === 'extension.demo')?.isNew).toBe(true);
    expect(entries.find((e) => e.key === 'studio')?.isNew).toBe(false);
  });
});

describe('espace ou poste (§4.3)', () => {
  const reg = (tokenAccountId: string | null) => ({ state: 'registered' as const, tokenAccountId });
  it('appel direct : espace si individuel, non inscrit, ou jeton de ce compte ; poste sinon', () => {
    expect(writeTarget({ team: false, replayed: false, key: 'local', node: null })).toBe('workspace');
    expect(writeTarget({ team: true, replayed: false, key: 'A', node: { state: 'not-registered', tokenAccountId: null } })).toBe('workspace');
    expect(writeTarget({ team: true, replayed: false, key: 'A', node: reg('A') })).toBe('workspace');
    expect(writeTarget({ team: true, replayed: false, key: 'A', node: reg('B') })).toBe('station');
    expect(writeTarget({ team: true, replayed: false, key: 'A', node: reg(null) })).toBe('station');
    expect(writeTarget({ team: true, replayed: false, key: 'A', node: { state: 'unavailable', tokenAccountId: null } })).toBe('station');
  });

  it('au rejeu, jamais de garde de poste (MC71-UC-1) : l’opération de X s’applique sur le poste de Y', () => {
    expect(writeTarget({ team: true, replayed: true, key: 'X', node: reg('Y') })).toBe('workspace');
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
