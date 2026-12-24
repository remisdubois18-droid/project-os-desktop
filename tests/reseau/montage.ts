/** Montage de l'essai du dossier partagé : adresses, postes simulés (`poste.ts`), relais, relevé des résultats. */
import { fork, spawn, type ChildProcess } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { buildSync } from 'esbuild';

function exige(nom: string): string {
  const v = process.env[nom];
  if (!v) throw new Error(`${nom} absente : cet essai se lance par le flux « Essai dossier partagé » (voir docs/DEVELOPMENT.md).`);
  return v;
}

/** Dossiers préparés par `preparer-windows.ps1` ou `preparer-linux.sh`. */
export const LIEUX = {
  /** Même partage, vu par deux connexions distinctes (deux « postes »). */
  posteA: exige('POS_RESEAU_A'),
  posteB: exige('POS_RESEAU_B'),
  /** Partage associé à une lettre de lecteur, à travers le relais (coupures) ; sous Linux, montage à travers le relais. */
  relaye: exige('POS_RESEAU_RELAYE'),
  /** Dossier du serveur derrière ces trois adresses, sur le disque local : ce que le serveur a vraiment reçu. */
  serveur: exige('POS_RESEAU_SERVEUR'),
  lecture: exige('POS_RESEAU_LECTURE'),
  petit: exige('POS_RESEAU_PETIT'),
};
export const WINDOWS = process.platform === 'win32';
const RELAIS = exige('POS_RESEAU_COMMANDE');
const RESULTATS = process.env.POS_RESEAU_RESULTATS;

export type Etat = 'conforme' | 'ÉCART' | 'mesure';
/** Inscrit un résultat ; un écart ne fait pas échouer l'essai (il est décrit), une perte de données si (par `expect`). */
export function noter(geste: string, attendu: string, constate: string, etat: Etat | boolean): void {
  const e: Etat = etat === true ? 'conforme' : etat === false ? 'ÉCART' : etat;
  const propre = (t: string) => t.replace(/[|\r\n]+/g, ' ');
  const ligne = `| ${propre(geste)} | ${propre(attendu)} | ${propre(constate)} | ${e} |\n`;
  process.stdout.write(`[résultat] ${ligne}`);
  if (!RESULTATS) return;
  mkdirSync(dirname(RESULTATS), { recursive: true });
  appendFileSync(RESULTATS, ligne);
}

export type Reponse = { ok: boolean; valeur?: any; code?: string; message?: string; cause?: string; details?: any; ms: number; fin: number };
export const dire = (r: Reponse): string => (r.ok ? `réussi en ${r.ms} ms` : `${r.code} en ${r.ms} ms : ${r.message}${r.cause ? ` (${r.cause})` : ''}`);

let programme: string | null = null;
function assembler(): string {
  if (programme) return programme;
  const dossier = resolve('build', 'essai-reseau');
  mkdirSync(dossier, { recursive: true });
  programme = join(dossier, `poste-${process.pid}.mjs`);
  buildSync({ entryPoints: [join(__dirname, 'poste.ts')], bundle: true, platform: 'node', format: 'esm', packages: 'external', outfile: programme, logLevel: 'silent' });
  return programme;
}
/** Le programme des dossiers partagés, assemblé comme pour l'application. */
export function programmePartage(): string {
  const outfile = resolve('build', 'essai-reseau', 'shared-program.cjs');
  buildSync({ entryPoints: ['src/backend/shared/program.ts'], bundle: true, platform: 'node', format: 'cjs', outfile, logLevel: 'silent' });
  return outfile;
}

export class Poste {
  private suivant = 1;
  private readonly attentes = new Map<number, (r: Reponse) => void>();
  private constructor(private readonly enfant: ChildProcess) {}
  static async ouvrir(): Promise<Poste> {
    const enfant = fork(assembler(), [], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'], execArgv: [] });
    const poste = new Poste(enfant);
    await new Promise<void>((pret, echec) => {
      enfant.once('message', () => pret());
      enfant.once('exit', (code) => echec(new Error(`poste arrêté au départ (${code})`)));
    });
    enfant.on('message', (m: Reponse & { id: number }) => {
      poste.attentes.get(m.id)?.(m);
      poste.attentes.delete(m.id);
    });
    enfant.on('exit', () => {
      for (const rendre of poste.attentes.values()) rendre({ ok: false, code: 'POSTE_ARRETE', message: 'processus arrêté', ms: -1, fin: Date.now() });
      poste.attentes.clear();
    });
    return poste;
  }
  /** Ordre au poste ; au-delà de `plafond`, rend `SANS_REPONSE` (l'appel reste bloqué dans le poste). */
  demander(ordre: string, args: Record<string, unknown> = {}, plafond = 300_000): Promise<Reponse> {
    const id = this.suivant++;
    return new Promise((rendre) => {
      const minuterie = setTimeout(() => {
        this.attentes.delete(id);
        rendre({ ok: false, code: 'SANS_REPONSE', message: `toujours bloqué après ${plafond / 1000} s`, ms: plafond, fin: Date.now() });
      }, plafond);
      this.attentes.set(id, (r) => {
        clearTimeout(minuterie);
        rendre(r);
      });
      this.enfant.send({ id, ordre, args });
    });
  }
  /** Ordre qui doit réussir. */
  async faire<T = any>(ordre: string, args: Record<string, unknown> = {}): Promise<T> {
    const r = await this.demander(ordre, args);
    if (!r.ok) throw new Error(`${ordre} : ${dire(r)}${r.details ? ` ${JSON.stringify(r.details).slice(0, 400)}` : ''}`);
    return r.valeur as T;
  }
  appeler<T = any>(methode: string, params: Record<string, unknown> = {}): Promise<T> {
    return this.faire<T>('appeler', { methode, params });
  }
  arreter(): void {
    this.enfant.kill('SIGKILL');
  }
  /** Arrête le poste et rend la durée jusqu'à sa fin, `null` s'il est encore là après `plafond`. */
  tuer(plafond: number): Promise<number | null> {
    const debut = Date.now();
    return new Promise((rendre) => {
      const minuterie = setTimeout(() => rendre(null), plafond);
      this.enfant.once('exit', () => {
        clearTimeout(minuterie);
        rendre(Date.now() - debut);
      });
      this.arreter();
    });
  }
}

export const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Rend l'état où se trouve alors le relais. */
export async function relais(commande: 'ouvert' | 'ferme' | 'muet' | `retard?ms=${number}`): Promise<string> {
  return ((await (await fetch(`${RELAIS}/${commande}`)).json()) as { mode: string }).mode;
}

/** Rétablit le partage et attend qu'un nouveau poste l'atteigne ; rend la durée en ms. */
export async function retablir(delai = 180_000): Promise<number> {
  await relais('ouvert');
  const debut = Date.now();
  while (Date.now() - debut < delai) {
    const p = await Poste.ouvrir();
    const r = await p.demander('sonder', { dossier: LIEUX.relaye }, 60_000);
    p.arreter();
    if (r.ok && r.valeur === null) return Date.now() - debut;
    await attendre(500);
  }
  throw new Error('Le partage ne répond plus après la coupure : montage de l’essai à revoir.');
}

/** Dossier d'essai neuf, donné sous chacune de ses adresses. */
export function dossierEssai(nom: string): { a: string; b: string; relaye: string; serveur: string } {
  const court = `${nom}-${Math.random().toString(36).slice(2, 7)}`;
  mkdirSync(join(LIEUX.serveur, court));
  return { a: join(LIEUX.posteA, court), b: join(LIEUX.posteB, court), relaye: join(LIEUX.relaye, court), serveur: join(LIEUX.serveur, court) };
}

/** Dossier du disque local, retiré par `retirer`. */
export function dossierLocal(): { chemin: string; retirer: () => void } {
  const chemin = mkdtempSync(join(tmpdir(), 'pos-reseau-'));
  return { chemin, retirer: () => rmSync(chemin, { recursive: true, force: true, maxRetries: 5 }) };
}

/** Fichier tenu ouvert par un **autre programme** Windows (PowerShell, .NET), avec le mode de partage demandé. */
export async function tenirOuvert(chemin: string, partage: 'None' | 'Read' | 'ReadWriteDelete'): Promise<() => Promise<void>> {
  const p = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(__dirname, 'tenir-ouvert.ps1'), '-Chemin', chemin, '-Partage', partage], { stdio: ['pipe', 'pipe', 'inherit'] });
  await new Promise<void>((pret, echec) => {
    p.stdout.once('data', () => pret());
    p.once('exit', (code) => echec(new Error(`le programme témoin n’a pas pu ouvrir le fichier (${code})`)));
  });
  return () =>
    new Promise((fini) => {
      p.once('exit', () => fini());
      p.stdin.end();
    });
}

export function semer(dossier: string, nombre: number, taille: number): string[] {
  mkdirSync(dossier, { recursive: true });
  return Array.from({ length: nombre }, (_, i) => {
    const nom = `piece-${String(i + 1).padStart(3, '0')}.bin`;
    writeFileSync(join(dossier, nom), Buffer.alloc(taille, 'A'));
    return nom;
  });
}
export const mediane = (v: number[]): number => [...v].sort((x, y) => x - y)[Math.floor(v.length / 2)]!;
