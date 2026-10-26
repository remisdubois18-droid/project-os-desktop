/**
 * Préparation du binaire d'Electron avant les essais (`scripts/ensure-electron.mjs`, chantier E2E-ELEC) : binaire présent →
 * rien n'est lancé ; absent → `install.js` est exécuté puis le binaire est contrôlé ; installation en échec ou binaire
 * toujours absent → code non nul et message en français. Système de fichiers et lancement injectés, aucun réseau.
 */
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error script JavaScript de la coordination, sans déclaration de types
import { preparerElectron } from '../../scripts/ensure-electron.mjs';

const RACINE = resolve('/depot');
const ELECTRON = join(RACINE, 'node_modules', 'electron');
const PATH_TXT = join(ELECTRON, 'path.txt');
const BINAIRE = join(ELECTRON, 'dist', 'electron');

interface Resultat { code: number; message: string }

/** Système de fichiers témoin : `fichiers` = chemins existants, `contenus` = contenu des fichiers lisibles. */
function monde(fichiers: string[], lancement: (fichiers: Set<string>) => { status: number | null; error?: Error }) {
  const presents = new Set([join(ELECTRON, 'install.js'), ...fichiers]);
  const appels: string[][] = [];
  const dependances = {
    racine: RACINE,
    env: {} as Record<string, string | undefined>,
    attendre: (_ms: number) => undefined,
    existe: (p: string) => presents.has(p),
    lire: (p: string) => {
      if (p === PATH_TXT && presents.has(p)) return 'electron';
      throw new Error(`lecture inattendue : ${p}`);
    },
    lancer: (programme: string, args: string[]) => {
      appels.push([programme, ...args]);
      return lancement(presents);
    },
  };
  return { presents, appels, dependances };
}

const installe = (f: Set<string>) => {
  f.add(PATH_TXT);
  f.add(BINAIRE);
  return { status: 0 };
};

describe('préparation du binaire d’Electron', () => {
  it('binaire présent : rien n’est lancé, une ligne le dit', () => {
    const m = monde([PATH_TXT, BINAIRE], installe);
    const r: Resultat = preparerElectron(m.dependances);
    expect(r.code).toBe(0);
    expect(m.appels).toEqual([]);
    expect(r.message).toMatch(/déjà/);
    expect(r.message.split('\n')).toHaveLength(1);
  });

  it('binaire absent : install.js est exécuté (node), puis le binaire est contrôlé', () => {
    const m = monde([], installe);
    const r: Resultat = preparerElectron(m.dependances);
    expect(m.appels).toHaveLength(1);
    expect(m.appels[0]).toEqual([process.execPath, join(ELECTRON, 'install.js')]);
    expect(r.code).toBe(0);
    expect(r.message).toMatch(/prêt|installé/);
  });

  it('path.txt présent mais exécutable absent : l’installation est relancée', () => {
    const m = monde([PATH_TXT], installe);
    expect(preparerElectron(m.dependances).code).toBe(0);
    expect(m.appels).toHaveLength(1);
  });

  it('installateur d’Electron introuvable : échec explicite, rien n’est lancé', () => {
    const m = monde([], installe);
    m.presents.delete(join(ELECTRON, 'install.js'));
    const r: Resultat = preparerElectron(m.dependances);
    expect(r.code).not.toBe(0);
    expect(r.message).toMatch(/introuvable/);
    expect(m.appels).toEqual([]);
  });

  it('installation en échec : code non nul et message clair, sans contournement', () => {
    const m = monde([], () => ({ status: 1 }));
    const r: Resultat = preparerElectron(m.dependances);
    expect(r.code).not.toBe(0);
    expect(r.message).toMatch(/Electron/);
    expect(r.message).toMatch(/échec|impossible/i);
    expect(r.message).toMatch(/install\.js/);
    expect(r.message).toMatch(/3 tentatives/);
    expect(m.appels).toHaveLength(3);
  });

  it('lancement impossible : code non nul et cause rapportée', () => {
    const m = monde([], () => ({ status: null, error: new Error('spawn boom') }));
    const r: Resultat = preparerElectron(m.dependances);
    expect(r.code).not.toBe(0);
    expect(r.message).toContain('spawn boom');
  });

  it('installation « réussie » mais binaire toujours absent : échec, jamais muet', () => {
    const m = monde([], () => ({ status: 0 }));
    const r: Resultat = preparerElectron(m.dependances);
    expect(r.code).not.toBe(0);
    expect(r.message).toMatch(/absent|introuvable/);
    expect(m.appels).toHaveLength(3);
  });

  it('téléchargement coupé une fois puis réussi : une nouvelle tentative suffit, la pause est demandée', () => {
    let n = 0;
    const m = monde([], (f) => (++n === 1 ? { status: 1 } : installe(f)));
    const pauses: number[] = [];
    m.dependances.attendre = (ms: number) => void pauses.push(ms);
    const r: Resultat = preparerElectron(m.dependances);
    expect(r.code).toBe(0);
    expect(m.appels).toHaveLength(2);
    expect(pauses).toEqual([2000]);
    expect(r.message).toMatch(/après 2 tentatives/);
  });

  it('ELECTRON_ENSURE_ATTEMPTS=1 : une seule tentative, comme avant', () => {
    const m = monde([], () => ({ status: 1 }));
    (m.dependances as unknown as { tentatives: number }).tentatives = 1;
    const r: Resultat = preparerElectron(m.dependances);
    expect(r.code).not.toBe(0);
    expect(m.appels).toHaveLength(1);
    expect(r.message).toMatch(/1 tentative faite/);
  });

  it('ELECTRON_OVERRIDE_DIST_PATH : le binaire est cherché là, comme le fait electron/index.js', () => {
    const autre = resolve('/ailleurs');
    const m = monde([PATH_TXT, join(autre, 'electron')], installe);
    m.dependances.env.ELECTRON_OVERRIDE_DIST_PATH = autre;
    const r: Resultat = preparerElectron(m.dependances);
    expect(r.code).toBe(0);
    expect(m.appels).toEqual([]);
  });
});
