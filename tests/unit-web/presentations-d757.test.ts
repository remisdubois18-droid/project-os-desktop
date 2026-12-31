/** Présentations au choix (D-757) : départ, valeur inconnue, stockage refusé. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FORM_PAGE_LOOKS } from '../../src/core/contracts/api/forms';
import { getLook, lookStorageKey, LOOKS, parseLook, setLook, type LookKey } from '../../src/renderer/shell/looks';

afterEach(() => vi.unstubAllGlobals());

describe('présentations au choix', () => {
  it('sans choix, ou avec un choix inconnu, la présentation de départ', () => {
    expect((Object.keys(LOOKS) as LookKey[]).map((k) => parseLook(k, null))).toEqual(['groups', 'center', 'normal', 'card', 'cards', 'zones', 'side', 'sheet']);
    expect(parseLook('network', 'venue-d-ailleurs')).toBe('card');
    expect(parseLook('network', 'detail')).toBe('detail');
  });

  it('le choix est gardé sur le poste, un écran à la fois', () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
    setLook('comments', 'bubble');
    expect(kept).toEqual(new Map([[lookStorageKey('comments'), 'bubble']]));
    expect([getLook('comments'), getLook('editor')]).toEqual(['bubble', 'zones']);
  });

  it('stockage refusé : le choix vaut pour la session', () => {
    const refuse = () => {
      throw new Error('refusé');
    };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
    expect(getLook('templates')).toBe('cards');
    setLook('templates', 'gallery');
    expect(getLook('templates')).toBe('gallery');
  });

  it('les présentations d’un formulaire sont celles que le fichier sait prendre', () => {
    expect(LOOKS.form).toEqual(FORM_PAGE_LOOKS);
  });
});
