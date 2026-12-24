/**
 * Dossier partagé simulé, sans réseau : `node:fs` rend, pour tout chemin sous `partage.racine`, ce que Windows rend d'un partage coupé
 * (`UNKNOWN`, mesuré sur un vrai partage) ou d'un fichier tenu par un autre programme (`EPERM` au remplacement).
 *
 * À poser en tête d'un essai : `vi.mock('node:fs', async (o) => (await import('../helpers/partage-coupe')).partageFs(await o()))`,
 * et de même `vi.mock('node:fs/promises', …)` avec `partagePromesses` quand l'essai passe par le contrôle « joignable ».
 */
import type * as Fs from 'node:fs';
import type * as Promesses from 'node:fs/promises';

export const partage: { racine: string; coupe: boolean; /** Coupe au n-ième appel qui touche le partage. */ coupeAu: number; /** Fichier ouvert ailleurs. */ tenu: string; /** Fichiers, où qu'ils soient, qu'un autre programme empêche de retirer. */ retenu: ((path: string) => boolean) | null; /** Le serveur ne connaît pas les liens physiques. */ sansLien: boolean; /** Les prochains renommages et retraits sur le partage sont refusés : un instant (antivirus), ou toujours (droit de créer seul). */ sansRetrait: { code: string; fois: number }; appels: string[]; /** Appels du produit venus d'ailleurs que du programme à part (`src/backend/shared`). */ directs: string[]; /** Ces appels-là échouent. */ directsRefuses: boolean } = {
  racine: '',
  coupe: false,
  coupeAu: 0,
  tenu: '',
  retenu: null,
  sansLien: false,
  sansRetrait: { code: 'EPERM', fois: 0 },
  appels: [],
  directs: [],
  directsRefuses: false,
};

export function retablirPartage(): void {
  Object.assign(partage, { racine: '', coupe: false, coupeAu: 0, tenu: '', retenu: null, sansLien: false, sansRetrait: { code: 'EPERM', fois: 0 }, appels: [], directs: [], directsRefuses: false });
}

const erreur = (code: string, syscall: string, path: string) => Object.assign(new Error(`${code}: ${syscall} '${path}'`), { code, syscall, path });
const PAR_CHEMIN = ['accessSync', 'chmodSync', 'copyFileSync', 'linkSync', 'lstatSync', 'mkdirSync', 'openSync', 'opendirSync', 'createReadStream', 'createWriteStream', 'readdirSync', 'readFileSync', 'realpathSync', 'renameSync', 'rmSync', 'rmdirSync', 'statSync', 'unlinkSync', 'utimesSync', 'writeFileSync'] as const;
const PAR_DESCRIPTEUR = ['closeSync', 'fchmodSync', 'fstatSync', 'fsyncSync', 'readSync', 'writeSync', 'writeFileSync'] as const;

const dessous = (v: unknown): v is string => partage.racine !== '' && typeof v === 'string' && (v === partage.racine || v.startsWith(`${partage.racine}/`) || v.startsWith(`${partage.racine}\\`));

/** Un appel du produit hors du programme à part ; ceux de l'essai lui-même ne comptent pas. */
const direct = (nom: string, sur: string): void => {
  const avant = Error.stackTraceLimit;
  Error.stackTraceLimit = 60;
  const lignes = (new Error().stack ?? '').split('\n').filter((l) => /[\\/]src[\\/]/.test(l) && !/node_modules/.test(l));
  Error.stackTraceLimit = avant;
  if (lignes.length === 0 || lignes.some((l) => /[\\/]src[\\/]backend[\\/]shared[\\/]/.test(l))) return;
  partage.directs.push(partage.directsRefuses ? `${nom} ${sur} ${lignes.slice(0, 5).map((l) => l.trim().replace(/^at .*[\\/](src[\\/].*?)\)?$/, '$1')).join(' < ')}` : `${nom} ${sur}`);
  if (partage.directsRefuses) throw erreur('EACCES', nom, sur);
};

const passe = (nom: string, sur: string): void => {
  partage.appels.push(nom);
  direct(nom, sur);
  if (partage.coupeAu > 0 && partage.appels.length >= partage.coupeAu) partage.coupe = true;
  if (partage.coupe) throw erreur('UNKNOWN', nom, sur);
};

const refuseRetrait = (nom: string, chemin: string): void => {
  if (partage.sansRetrait.fois <= 0 || !/^(rename|unlink|rm|rmdir)(Sync)?$/.test(nom)) return;
  partage.sansRetrait.fois -= 1;
  throw erreur(partage.sansRetrait.code, nom, chemin);
};

const PROMESSES = ['access', 'chmod', 'copyFile', 'link', 'lstat', 'mkdir', 'open', 'opendir', 'readdir', 'readFile', 'realpath', 'rename', 'rm', 'rmdir', 'stat', 'unlink', 'utimes', 'writeFile'] as const;

export function partagePromesses(real: typeof Promesses): typeof Promesses {
  const faux: Record<string, unknown> = { ...real };
  for (const nom of PROMESSES) {
    const vrai = real[nom] as (...a: unknown[]) => Promise<unknown>;
    faux[nom] = async (...a: unknown[]) => {
      const chemin = [a[0], a[1]].find(dessous);
      if (chemin !== undefined) passe(nom, chemin);
      if (chemin !== undefined) refuseRetrait(nom, chemin);
      if (nom === 'rename' && partage.tenu !== '' && a[1] === partage.tenu) throw erreur('EPERM', nom, partage.tenu);
      if (nom === 'link' && partage.sansLien && chemin !== undefined) throw erreur('ENOTSUP', nom, chemin);
      const r = await vrai(...a);
      return nom === 'open' && chemin !== undefined ? fichierDuPartage(r as Promesses.FileHandle) : r;
    };
  }
  faux.default = faux;
  return faux as unknown as typeof Promesses;
}

/** Fichier ouvert sur le partage : chaque lecture ou écriture passe par le réseau ; la fermeture a toujours lieu. */
const fichierDuPartage = (file: Promesses.FileHandle): Promesses.FileHandle =>
  new Proxy(file, {
    get(cible, nom) {
      const v: unknown = Reflect.get(cible, nom, cible);
      if (typeof v !== 'function') return v;
      const appel = v.bind(cible) as (...a: unknown[]) => unknown;
      return nom === 'close' ? appel : async (...a: unknown[]) => (passe(String(nom), 'fichier ouvert'), appel(...a));
    },
  });

export function partageFs(real: typeof Fs): typeof Fs {
  const faux: Record<string, unknown> = { ...real };
  const ouverts = new Set<number>();
  for (const nom of new Set([...PAR_CHEMIN, ...PAR_DESCRIPTEUR])) {
    const vrai = real[nom] as (...a: unknown[]) => unknown;
    faux[nom] = Object.assign((...a: unknown[]) => {
      if (nom === 'unlinkSync' && partage.retenu?.(String(a[0]))) throw erreur('EBUSY', nom, String(a[0]));
      const chemin = [a[0], a[1]].find(dessous);
      if (chemin !== undefined) {
        passe(nom, chemin);
        refuseRetrait(nom, chemin);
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
  const natif = (p: string) => {
    if (dessous(p)) passe('realpathSync.native', p);
    return real.realpathSync.native(p);
  };
  Object.assign(faux.realpathSync as object, { native: natif });
  // `existsSync` ne lève jamais : il dit « absent » d'un partage coupé, comme le vrai.
  faux.existsSync = (p: string) => {
    if (dessous(p)) direct('existsSync', p);
    return !(dessous(p) && partage.coupe) && real.existsSync(p);
  };
  faux.default = faux;
  return faux as unknown as typeof Fs;
}
