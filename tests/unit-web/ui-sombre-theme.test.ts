/**
 * UI-SOMBRE — logique du thème : trois choix (« Clair », « Sombre », « Comme le système »), gardés par poste,
 * appliqués à la racine du document par l'attribut `data-theme` ; aucune autre conséquence sur le comportement.
 */
import { describe, expect, it } from 'vitest';
import {
  THEME_CHOICES,
  THEME_STORAGE_KEY,
  applyTheme,
  parseThemeChoice,
  readStoredThemeChoice,
  resolveTheme,
  writeStoredThemeChoice,
  type ThemeStorage,
} from '../../src/renderer/shell/theme';

const memory = (init: Record<string, string> = {}): ThemeStorage & { data: Record<string, string> } => {
  const data = { ...init };
  return { data, getItem: (k) => (k in data ? data[k]! : null), setItem: (k, v) => void (data[k] = v) };
};

describe('thème : choix et résolution', () => {
  it('propose exactement trois choix, libellés français', () => {
    expect(THEME_CHOICES.map((c) => c.value)).toEqual(['clair', 'sombre', 'systeme']);
    expect(THEME_CHOICES.map((c) => c.label)).toEqual(['Clair', 'Sombre', 'Comme le système']);
  });

  it('une valeur inconnue ou absente donne « Clair » (comportement d’avant)', () => {
    expect(parseThemeChoice(undefined)).toBe('clair');
    expect(parseThemeChoice('violet')).toBe('clair');
    expect(parseThemeChoice(42)).toBe('clair');
    expect(parseThemeChoice('sombre')).toBe('sombre');
  });

  it('« Comme le système » suit la préférence du système ; les deux autres l’ignorent', () => {
    expect(resolveTheme('systeme', true)).toBe('dark');
    expect(resolveTheme('systeme', false)).toBe('light');
    expect(resolveTheme('clair', true)).toBe('light');
    expect(resolveTheme('sombre', false)).toBe('dark');
  });
});

describe('thème : gardé par poste', () => {
  it('écrit puis relit le choix', () => {
    const s = memory();
    writeStoredThemeChoice('sombre', s);
    expect(s.data[THEME_STORAGE_KEY]).toBe('sombre');
    expect(readStoredThemeChoice(s)).toBe('sombre');
  });

  it('un stockage absent, illisible ou refusant l’écriture ne casse rien', () => {
    expect(readStoredThemeChoice(null)).toBe('clair');
    const boom: ThemeStorage = { getItem: () => { throw new Error('refusé'); }, setItem: () => { throw new Error('refusé'); } };
    expect(readStoredThemeChoice(boom)).toBe('clair');
    expect(() => writeStoredThemeChoice('sombre', boom)).not.toThrow();
    expect(() => writeStoredThemeChoice('sombre', null)).not.toThrow();
  });
});

describe('thème : application à la racine', () => {
  it('pose data-theme et color-scheme', () => {
    const attrs: Record<string, string> = {};
    const root = { setAttribute: (k: string, v: string) => void (attrs[k] = v), style: { colorScheme: '' } };
    applyTheme(root, 'sombre', false);
    expect(attrs['data-theme']).toBe('dark');
    expect(root.style.colorScheme).toBe('dark');
    applyTheme(root, 'systeme', false);
    expect(attrs['data-theme']).toBe('light');
    expect(root.style.colorScheme).toBe('light');
  });
});

// ---- État du poste : setThemeChoice, installTheme, système, valeur inconnue, seconde fenêtre ----
import { afterEach, beforeEach, vi } from 'vitest';

describe('thème : état du poste (module chargé à neuf à chaque essai)', () => {
  const attrs: Record<string, string> = {};
  const root = { setAttribute: (k: string, v: string) => void (attrs[k] = v), style: { colorScheme: '' } };
  let store: Record<string, string>;
  let systemDark: boolean;
  let onSystem: (() => void) | null;
  let onStorage: ((e: { key: string | null }) => void) | null;

  const charge = async (init: Record<string, string> = {}, opts: { storage?: boolean } = {}) => {
    store = { ...init };
    onSystem = null;
    onStorage = null;
    for (const k of Object.keys(attrs)) delete attrs[k];
    root.style.colorScheme = '';
    vi.resetModules();
    if (opts.storage !== false) vi.stubGlobal('localStorage', { getItem: (k: string) => (k in store ? store[k]! : null), setItem: (k: string, v: string) => void (store[k] = v) });
    else vi.stubGlobal('localStorage', undefined);
    vi.stubGlobal('document', { documentElement: root });
    vi.stubGlobal('matchMedia', () => ({ get matches() { return systemDark; }, addEventListener: (_: string, f: () => void) => void (onSystem = f) }));
    vi.stubGlobal('window', { addEventListener: (n: string, f: (e: { key: string | null }) => void) => void (n === 'storage' && (onStorage = f)) });
    return import('../../src/renderer/shell/theme');
  };
  beforeEach(() => { systemDark = false; });
  afterEach(() => void vi.unstubAllGlobals());

  it('installTheme sans choix enregistré : « Clair »', async () => {
    const t = await charge();
    t.installTheme();
    expect(t.getThemeChoice()).toBe('clair');
    expect(attrs['data-theme']).toBe('light');
  });

  it('installTheme relit le choix du poste et l’applique', async () => {
    const t = await charge({ [THEME_STORAGE_KEY]: 'sombre' });
    t.installTheme();
    expect(t.getThemeChoice()).toBe('sombre');
    expect(attrs['data-theme']).toBe('dark');
    expect(root.style.colorScheme).toBe('dark');
  });

  it('une valeur inconnue en stockage retombe sur « Clair » et ne casse rien', async () => {
    const t = await charge({ [THEME_STORAGE_KEY]: 'violet' });
    t.installTheme();
    expect(t.getThemeChoice()).toBe('clair');
    expect(attrs['data-theme']).toBe('light');
  });

  it('setThemeChoice applique tout de suite, garde le choix et prévient les abonnés', async () => {
    const t = await charge();
    t.installTheme();
    const vu = vi.fn();
    const off = t.subscribeTheme(vu);
    t.setThemeChoice('sombre');
    expect(attrs['data-theme']).toBe('dark');
    expect(store[THEME_STORAGE_KEY]).toBe('sombre');
    expect(t.getThemeChoice()).toBe('sombre');
    expect(vu).toHaveBeenCalledTimes(1);
    off();
    t.setThemeChoice('clair');
    expect(vu).toHaveBeenCalledTimes(1);
    expect(attrs['data-theme']).toBe('light');
  });

  it('« Comme le système » : suit le système au démarrage et quand il change ; « Sombre » ne le suit pas', async () => {
    const t = await charge({ [THEME_STORAGE_KEY]: 'systeme' });
    systemDark = true;
    t.installTheme();
    expect(attrs['data-theme']).toBe('dark');
    systemDark = false;
    onSystem!();
    expect(attrs['data-theme']).toBe('light');
    t.setThemeChoice('sombre');
    systemDark = false;
    onSystem!();
    expect(attrs['data-theme']).toBe('dark');
  });

  it('une seconde fenêtre qui change le choix est suivie (événement storage) ; une autre clé est ignorée', async () => {
    const t = await charge();
    t.installTheme();
    store[THEME_STORAGE_KEY] = 'sombre';
    onStorage!({ key: 'autre.cle' });
    expect(attrs['data-theme']).toBe('light');
    onStorage!({ key: THEME_STORAGE_KEY });
    expect(t.getThemeChoice()).toBe('sombre');
    expect(attrs['data-theme']).toBe('dark');
    delete store[THEME_STORAGE_KEY];
    onStorage!({ key: null });
    expect(t.getThemeChoice()).toBe('clair');
    expect(attrs['data-theme']).toBe('light');
  });

  it('sans stockage disponible, le choix vaut pour la session', async () => {
    const t = await charge({}, { storage: false });
    t.installTheme();
    t.setThemeChoice('sombre');
    expect(attrs['data-theme']).toBe('dark');
  });
});
