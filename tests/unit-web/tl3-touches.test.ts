/**
 * TL3, étape 4a (UC-16) — touches `f` (ouvrir le filtre) et `x` (l'effacer) : décision pure `shortcutAction`, sans DOM ni import
 * `.tsx`. Une touche n'agit que dans une vue, hors champ de saisie, hors menu, sans Ctrl / Alt / Cmd, sans répétition, sans
 * composition, sans fenêtre ouverte, interrupteur lu et actif. Maj est acceptée (`F` = `f`).
 */
import { describe, expect, it } from 'vitest';
import { shortcutAction, type KeyEventLike, type KeyTargetLike } from '../../src/renderer/features/projects/views/kanban-filter';

const el = (tagName: string, extra: Partial<KeyTargetLike> = {}): KeyTargetLike => ({ tagName, isContentEditable: false, closest: () => null, ...extra });
const ev = (key: string, extra: Partial<KeyEventLike> = {}): KeyEventLike => ({ key, ctrlKey: false, altKey: false, metaKey: false, repeat: false, isComposing: false, target: el('BUTTON'), ...extra });

describe('shortcutAction : ce que fait chaque touche', () => {
  it('f et F ouvrent, x et X effacent', () => {
    expect(shortcutAction(ev('f'), true, false)).toBe('open');
    expect(shortcutAction(ev('F'), true, false)).toBe('open');
    expect(shortcutAction(ev('x'), true, false)).toBe('clear');
    expect(shortcutAction(ev('X'), true, false)).toBe('clear');
  });
  it('une autre touche ne fait rien (Alt + flèches comprises)', () => {
    for (const k of ['g', 'Escape', 'ArrowLeft', 'ArrowRight', 'Enter', ' ', 'Tab']) expect(shortcutAction(ev(k), true, false)).toBeNull();
    expect(shortcutAction(ev('ArrowLeft', { altKey: true }), true, false)).toBeNull();
  });
});

describe('shortcutAction : ce qui l’empêche', () => {
  it('interrupteur coupé ou non lu : rien', () => {
    expect(shortcutAction(ev('f'), false, false)).toBeNull();
    expect(shortcutAction(ev('x'), false, false)).toBeNull();
  });
  it('fenêtre ouverte : rien', () => {
    expect(shortcutAction(ev('f'), true, true)).toBeNull();
    expect(shortcutAction(ev('x'), true, true)).toBeNull();
  });
  it('Ctrl, Alt ou Cmd : rien', () => {
    for (const m of ['ctrlKey', 'altKey', 'metaKey'] as const) {
      expect(shortcutAction(ev('f', { [m]: true }), true, false)).toBeNull();
      expect(shortcutAction(ev('x', { [m]: true }), true, false)).toBeNull();
    }
  });
  it('répétition et composition (dictée, méthode de saisie) : rien', () => {
    expect(shortcutAction(ev('f', { repeat: true }), true, false)).toBeNull();
    expect(shortcutAction(ev('x', { isComposing: true }), true, false)).toBeNull();
  });
  it('champ de saisie, zone de texte, liste déroulante, élément éditable : rien', () => {
    for (const t of ['INPUT', 'TEXTAREA', 'SELECT', 'input']) {
      expect(shortcutAction(ev('f', { target: el(t) }), true, false)).toBeNull();
      expect(shortcutAction(ev('x', { target: el(t) }), true, false)).toBeNull();
    }
    expect(shortcutAction(ev('f', { target: el('DIV', { isContentEditable: true }) }), true, false)).toBeNull();
  });
  it('dans un menu ou un élément de menu (menus de TL2) : rien', () => {
    const inMenu = el('BUTTON', { closest: (sel: string) => (sel.includes('[role="menu"]') && sel.includes('[role="menuitem"]') ? {} : null) });
    expect(shortcutAction(ev('f', { target: inMenu }), true, false)).toBeNull();
    expect(shortcutAction(ev('x', { target: inMenu }), true, false)).toBeNull();
  });
  it('cible absente ou sans méthode closest : la touche agit (cadre focalisé)', () => {
    expect(shortcutAction(ev('f', { target: null }), true, false)).toBe('open');
    expect(shortcutAction(ev('f', { target: { tagName: 'DIV' } }), true, false)).toBe('open');
  });
});

/** Essai statique de balayage (déclaré) : la lecture du réglage est un simple appel, rien n'écoute `window`, les quatre vues portent le cadre. */
describe('branchement (lecture des sources)', () => {
  const SRC = import.meta.glob('../../src/renderer/features/projects/views/{use-shared-filter.ts,filter-shortcut-setting.ts,KanbanFilterBar.tsx,KanbanView.tsx,ListView.tsx,CalendarView.tsx,TimelineView.tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  const src = (name: string) => Object.entries(SRC).find(([k]) => k.endsWith(`/${name}`))![1];
  it('le réglage est lu et écrit par un simple appel (V1 locale sans droits, D-428)', () => {
    // Appels mis à part dans `filter-shortcut-setting.ts` : le filtre commun n'appelle lui-même aucune méthode (tl3-sans-effet).
    const setting = src('filter-shortcut-setting.ts');
    expect(setting).toMatch(/\bcall\('shell\.getShortcutSettings'/);
    expect(setting).toMatch(/\bcall\('shell\.setShortcutSettings'/);
    expect(src('use-shared-filter.ts')).toMatch(/readFilterShortcutSetting\(\)[\s\S]*writeFilterShortcutSetting\(enabled\)/);
  });
  it('aucun écouteur sur window ni document pour les touches', () => {
    for (const n of ['use-shared-filter.ts', 'KanbanFilterBar.tsx']) expect(src(n), n).not.toMatch(/(window|document)\.addEventListener/);
  });
  it('les quatre vues posent le cadre focalisable', () => {
    for (const n of ['KanbanView.tsx', 'ListView.tsx', 'CalendarView.tsx', 'TimelineView.tsx']) expect(src(n), n).toMatch(/frameProps/);
  });
  it('les touches restent coupées tant que le réglage n’est pas lu', () => {
    expect(src('use-shared-filter.ts')).toMatch(/useState<\{ enabled: boolean; readable: boolean \}>\(\{ enabled: false, readable: false \}\)/);
  });
  it('le cadre dit quand les touches agissent (`data-filter-keys`, attendu par les parcours d’écran, ESS-02)', () => {
    expect(src('use-shared-filter.ts')).toMatch(/'data-filter-keys': setting\.enabled \? 'on' : 'off'/);
  });
});

describe('annonces', () => {
  it('le pluriel s’accorde avec ce qui est filtré', async () => {
    const m = await import('../../src/renderer/features/projects/views/kanban-filter-messages');
    expect(m.keysCleared('cartes')).toBe('Filtre effacé : toutes les cartes sont affichées.');
    expect(m.keysCleared('éléments')).toBe('Filtre effacé : tous les éléments sont affichés.');
    expect(m.KEYS_NOTHING).toBe('Aucun filtre à effacer.');
  });
});
