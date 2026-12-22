/**
 * Dossier partagé simulé, sans réseau : `node:fs` rend, pour tout chemin sous `partage.racine`, ce que Windows rend d'un partage coupé
 * (`UNKNOWN`, mesuré sur un vrai partage) ou d'un fichier tenu par un autre programme (`EPERM` au remplacement).
 *
 * À poser en tête d'un essai : `vi.mock('node:fs', async (o) => (await import('../helpers/partage-coupe')).partageFs(await o()))`,
 * et de même `vi.mock('node:fs/promises', …)` avec `partagePromesses` quand l'essai passe par le contrôle « joignable ».
 */
import type * as Fs from 'node:fs';
import type * as Promesses from 'node:fs/promises';

export const partage: { racine: string; coupe: boolean; /** Coupe au n-ième appel qui touche le partage. */ coupeAu: number; /** Fichier ouvert ailleurs. */ tenu: string; appels: string[] } = {
  racine: '',
  coupe: false,
  coupeAu: 0,
  tenu: '',
  appels: [],
};

export function retablirPartage(): void {
  Object.assign(partage, { racine: '', coupe: false, coupeAu: 0, tenu: '', appels: [] });
}

const erreur = (code: string, syscall: string, path: string) => Object.assign(new Error(`${code}: ${syscall} '${path}'`), { code, syscall, path });
const PAR_CHEMIN = ['accessSync', 'chmodSync', 'copyFileSync', 'linkSync', 'lstatSync', 'mkdirSync', 'openSync', 'readdirSync', 'readFileSync', 'realpathSync', 'renameSync', 'rmSync', 'rmdirSync', 'statSync', 'unlinkSync', 'writeFileSync'] as const;
const PAR_DESCRIPTEUR = ['closeSync', 'fchmodSync', 'fstatSync', 'fsyncSync', 'readSync', 'writeSync', 'writeFileSync'] as const;

const dessous = (v: unknown): v is string => partage.racine !== '' && typeof v === 'string' && (v === partage.racine || v.startsWith(`${partage.racine}/`) || v.startsWith(`${partage.racine}\\`));

export function partagePromesses(real: typeof Promesses): typeof Promesses {
  const faux: Record<string, unknown> = { ...real };
  for (const nom of ['lstat', 'open', 'readdir', 'readFile', 'rename', 'rm', 'stat', 'writeFile'] as const) {
    const vrai = real[nom] as (...a: unknown[]) => Promise<unknown>;
    faux[nom] = async (...a: unknown[]) => {
      if (partage.coupe && dessous(a[0])) throw erreur('UNKNOWN', nom, a[0]);
      return vrai(...a);
    };
  }
  faux.default = faux;
  return faux as unknown as typeof Promesses;
}

export function partageFs(real: typeof Fs): typeof Fs {
  const faux: Record<string, unknown> = { ...real };
  const ouverts = new Set<number>();
  const passe = (nom: string, sur: string): void => {
    partage.appels.push(nom);
    if (partage.coupeAu > 0 && partage.appels.length >= partage.coupeAu) partage.coupe = true;
    if (partage.coupe) throw erreur('UNKNOWN', nom, sur);
  };
  for (const nom of new Set([...PAR_CHEMIN, ...PAR_DESCRIPTEUR])) {
    const vrai = real[nom] as (...a: unknown[]) => unknown;
    faux[nom] = Object.assign((...a: unknown[]) => {
      const chemin = [a[0], a[1]].find(dessous);
      if (chemin !== undefined) {
        passe(nom, chemin);
        if (partage.tenu !== '' && nom === 'renameSync' && a[1] === partage.tenu) throw erreur('EPERM', nom, partage.tenu);
      } else if (typeof a[0] === 'number' && ouverts.has(a[0])) {
        // Le descripteur se ferme quand même : seul le serveur ne répond plus.
        if (nom === 'closeSync') ouverts.delete(a[0]);
        else passe(nom, 'fichier ouvert');
      }
      const r = vrai(...a);
      if (nom === 'openSync' && chemin !== undefined) ouverts.add(r as number);
      return r;
    }, vrai);
  }
  // `existsSync` ne lève jamais : il dit « absent » d'un partage coupé, comme le vrai.
  faux.existsSync = (p: string) => !(dessous(p) && partage.coupe) && real.existsSync(p);
  faux.default = faux;
  return faux as unknown as typeof Fs;
}
