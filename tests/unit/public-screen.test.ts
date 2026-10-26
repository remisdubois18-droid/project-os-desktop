/**
 * SCR-E4 (UC-30) : relais de l'écran public (processus principal seul relais), choix de l'écran et garde du canal
 * d'appel. Logique pure, sans Electron (`src/main/public-screen.ts`).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { choosePublicDisplay, isMainWindowSender, parsePublicState, PUBLIC_STATE_CHANNEL, PublicScreenRelay, type PublicState } from '../../src/main/public-screen';

const state = (over: Partial<PublicState> = {}): PublicState => ({
  titre: 'Hébergement',
  minuteur: { enMarche: true, secondesDeBase: 12, horodatage: 1_000_000 },
  noir: false,
  ...over,
});

describe('état reçu de la console', () => {
  it('ne garde que le titre, le minuteur et le noir : jamais de notes, de point suivant ni de données du projet', () => {
    const parsed = parsePublicState({ ...state(), notes: 'secret', suivant: 'Point 2', projet: { nom: 'X' } });
    expect(parsed).toEqual(state());
    expect(Object.keys(parsed!).sort()).toEqual(['minuteur', 'noir', 'titre']);
    expect(Object.keys(parsed!.minuteur).sort()).toEqual(['enMarche', 'horodatage', 'secondesDeBase']);
  });

  it('refuse les formes invalides et borne le titre', () => {
    for (const bad of [null, 'x', 3, [], {}, state({ titre: 5 as unknown as string }), { ...state(), noir: 'oui' }, { ...state(), minuteur: null }, { ...state(), minuteur: { enMarche: true, secondesDeBase: -1, horodatage: 1 } }, { ...state(), minuteur: { enMarche: true, secondesDeBase: Number.NaN, horodatage: 1 } }, { ...state(), minuteur: { enMarche: 1, secondesDeBase: 1, horodatage: 1 } }]) {
      expect(parsePublicState(bad), JSON.stringify(bad)).toBeNull();
    }
    expect(parsePublicState(state({ titre: 'a'.repeat(5000) }))!.titre).toHaveLength(300);
  });
});

describe('relais du processus principal', () => {
  it('garde le dernier état, le rend à l’ouverture et prévient les écouteurs seulement d’un changement', () => {
    const relay = new PublicScreenRelay();
    const seen: PublicState[] = [];
    relay.onChange((s) => seen.push(s));
    expect(relay.last()).toBeNull();
    expect(relay.update({ junk: true })).toBe(false);
    expect(relay.update(state())).toBe(true);
    expect(relay.update(state())).toBe(false);
    expect(relay.update(state({ titre: 'Planning' }))).toBe(true);
    expect(relay.last()!.titre).toBe('Planning');
    expect(seen.map((s) => s.titre)).toEqual(['Hébergement', 'Planning']);
  });

  it('bascule l’écran noir (touches) sans toucher au reste, et le noir ne survit pas à la fermeture', () => {
    const relay = new PublicScreenRelay();
    expect(relay.toggleBlack()).toBeNull();
    relay.update(state());
    expect(relay.toggleBlack()!.noir).toBe(true);
    expect(relay.last()).toEqual(state({ noir: true }));
    expect(relay.toggleBlack()!.noir).toBe(false);
    relay.toggleBlack();
    relay.close();
    expect(relay.last()).toBeNull();
  });
});

describe('choix de l’écran', () => {
  const d = (id: number, x: number) => ({ id, bounds: { x, y: 0, width: 1920, height: 1080 } });
  it('prend un écran autre que celui de la fenêtre principale, sinon aucun (fenêtre ordinaire)', () => {
    expect(choosePublicDisplay([d(1, 0), d(2, 1920)], 1)?.id).toBe(2);
    expect(choosePublicDisplay([d(2, 1920), d(1, 0)], 2)?.id).toBe(1);
    expect(choosePublicDisplay([d(1, 0)], 1)).toBeNull();
    expect(choosePublicDisplay([], 1)).toBeNull();
  });
  it('préfère l’écran le plus proche à droite quand il y en a plusieurs', () => {
    expect(choosePublicDisplay([d(1, 0), d(3, 3840), d(2, 1920)], 1)?.id).toBe(2);
  });
});

describe('garde du canal d’appel', () => {
  it('n’admet que la fenêtre principale', () => {
    expect(isMainWindowSender(7, 7)).toBe(true);
    expect(isMainWindowSender(8, 7)).toBe(false);
    expect(isMainWindowSender(7, null)).toBe(false);
  });
});

describe('préload de l’écran public', () => {
  it('n’expose que onState, sans invoke, et sur le même canal que le relais', () => {
    const src = readFileSync('src/preload/preload-public.ts', 'utf8');
    expect(src).toContain(`'${PUBLIC_STATE_CHANNEL}'`);
    expect(src).not.toMatch(/\binvoke\b|\bsendSync\b|\.send\(/);
    expect(src).toMatch(/exposeInMainWorld\('publicScreen', \{\s*onState/);
  });
  it('la page publique n’importe ni App ni le client d’API', () => {
    const src = readFileSync('src/renderer/public.tsx', 'utf8');
    expect(src).not.toMatch(/from '\.\/App'|api\/client|projectOs/);
  });
});
