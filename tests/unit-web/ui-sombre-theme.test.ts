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
