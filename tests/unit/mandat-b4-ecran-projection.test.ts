/**
 * Mandat D-288, tranche B-4 (L2bis-D2) — choix de l'écran de projection avant la séance (logique pure du principal,
 * `src/main/public-screen.ts`) : l'écran choisi prime s'il est branché et n'est pas celui de la console ; sinon le choix
 * automatique d'avant ; liste des écrans pour la console ; paramètre `ecran` contrôlé ; écran choisi rebranché.
 */
import { describe, expect, it } from 'vitest';
import { choosePublicDisplay, describeDisplays, parseDisplayRequest, planDisplayChange, PUBLIC_SCREEN_METHODS } from '../../src/main/public-screen';

const d = (id: number, x: number, label?: string) => ({ id, bounds: { x, y: 0, width: 1920, height: 1080 }, ...(label !== undefined ? { label } : {}) });
const console1 = d(1, 0, 'Écran intégré');
const proche = d(2, 1920, 'Moniteur');
const projecteur = d(3, 3840, 'EPSON PJ');

describe('L2bis-D2 : écran de projection choisi', () => {
  it('écran choisi branché : il prime sur le plus proche ; choisi = console, absent ou aucun : choix automatique inchangé', () => {
    const all = [console1, proche, projecteur];
    expect(choosePublicDisplay(all, 1, 3)?.id).toBe(3);
    expect(choosePublicDisplay(all, 1)?.id).toBe(2);
    expect(choosePublicDisplay(all, 1, null)?.id).toBe(2);
    expect(choosePublicDisplay(all, 1, 1)?.id).toBe(2);
    expect(choosePublicDisplay(all, 1, 99)?.id).toBe(2);
    expect(choosePublicDisplay([console1], 1, 3)).toBeNull();
  });

  it('écran choisi rebranché pendant une projection en fenêtre ordinaire : la projection y va, pas sur le plus proche', () => {
    expect(planDisplayChange([console1, proche, projecteur], 1, { ecran: null, replie: true }, 3)).toEqual({ action: 'placer', display: projecteur });
    expect(planDisplayChange([console1, proche], 1, { ecran: null, replie: true }, 3)).toEqual({ action: 'placer', display: proche });
    expect(planDisplayChange([console1, proche, projecteur], 1, { ecran: 3, replie: false }, 3)).toEqual({ action: 'aucune' });
  });

  it('liste pour la console : nom du système (borné) ou « Écran n », console marquée, écran de projection désigné', () => {
    const long = 'X'.repeat(200);
    expect(describeDisplays([console1, d(2, 1920, ''), d(3, 3840, long)], 1, 3)).toEqual([
      { id: 1, libelle: 'Écran intégré', largeur: 1920, hauteur: 1080, console: true, projection: false },
      { id: 2, libelle: 'Écran 2', largeur: 1920, hauteur: 1080, console: false, projection: false },
      { id: 3, libelle: 'X'.repeat(60), largeur: 1920, hauteur: 1080, console: false, projection: true },
    ]);
    expect(describeDisplays([console1], 1, null).map((x) => x.projection)).toEqual([false]);
  });

  it('paramètre « ecran » : entier, null (automatique) ou absent ; autre forme refusée', () => {
    expect(parseDisplayRequest({ titre: 't', ecran: 3 })).toBe(3);
    expect(parseDisplayRequest({ titre: 't', ecran: null })).toBeNull();
    expect(parseDisplayRequest({ titre: 't' })).toBeUndefined();
    expect(parseDisplayRequest(null)).toBeUndefined();
    for (const bad of ['3', 1.5, Number.NaN, {}, true]) expect(parseDisplayRequest({ ecran: bad })).toBe('invalide');
    expect(PUBLIC_SCREEN_METHODS).toContain('publicScreen.displays');
  });
});
