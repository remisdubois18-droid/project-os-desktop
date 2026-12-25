/** Montage des essais à plusieurs processus (D-542) : ordinateurs, dossier partagé ou petit serveur, arrêts nets, copies d'un état préparé. */
import { fork, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { buildSync } from 'esbuild';
import { expect } from 'vitest';
import type { TeamActiveView, TeamExchangeView, TeamOverview } from '../../src/core/contracts/api/team';
import type { TeamHead } from '../../src/core/contracts/team';
import { TEMP_SUFFIX } from '../../src/backend/util/temp-files';
import { preparerTemps } from '../helpers/gestes-equipe';

const assembles = new Map<string, string>();
/** Assemblé comme pour l'application : un seul fichier par programme. */
function programme(source: string, format: 'esm' | 'cjs' = 'esm'): string {
  const la = assembles.get(source);
  if (la) return la;
  const dossier = resolve('build', 'essai-equipe', String(process.pid));
  mkdirSync(dossier, { recursive: true });
  const fichier = join(dossier, `${source.replaceAll(/\W/g, '-')}.${format === 'esm' ? 'mjs' : 'cjs'}`);
  buildSync({ entryPoints: [resolve(source)], bundle: true, platform: 'node', format, target: 'node22', packages: 'external', outfile: fichier, logLevel: 'silent' });
  assembles.set(source, fichier);
  return fichier;
}
export const retirerProgrammes = (): void => rmSync(resolve('build', 'essai-equipe', String(process.pid)), { recursive: true, force: true });

/** Le processus s'est arrêté pendant l'ordre, parce que l'essai l'a voulu. */
export class Arrete extends Error {}

class Processus {
  private suivant = 1;
  private readonly attentes = new Map<number, { fait: (x: never) => void; rate: (e: Error) => void }>();
  private tue = false;
  private constructor(private readonly enfant: ChildProcess, private readonly annonce: string, readonly fini: Promise<void>, readonly dit: unknown) {}

  static async lancer(fichier: string, args: string[] = []): Promise<Processus> {
    // Le processus y écrit juste avant un arrêt à l'étape demandée (`mort.ts`).
    const annonce = join(dirname(fichier), `arret-${randomUUID()}`);
    const enfant = fork(fichier, args, { stdio: ['ignore', 'ignore', 'inherit', 'ipc'], execArgv: [], env: { ...process.env, POS_ESSAI_ARRET: annonce } });
    const fini = new Promise<void>((fait) => enfant.once('exit', () => fait()));
    const dit = await new Promise((fait, rate) => {
      enfant.once('message', (m: { valeur?: unknown }) => fait(m.valeur));
      enfant.once('exit', (code) => rate(new Error(`Processus arrêté au départ (${code}).`)));
    });
    const p = new Processus(enfant, annonce, fini, dit);
    enfant.on('message', (m: { id: number; ok: boolean; valeur: never; message: string; code: string | null }) => {
      const attente = p.attentes.get(m.id);
      p.attentes.delete(m.id);
      if (m.ok) attente?.fait(m.valeur);
      else attente?.rate(Object.assign(new Error(m.message), { code: m.code }));
    });
    void fini.then(() => {
      for (const { rate } of p.attentes.values()) rate(p.fin());
      p.attentes.clear();
    });
    return p;
  }
  /** Un arrêt que l'essai n'a pas demandé est un défaut. */
  private fin(): Error {
    const { exitCode, signalCode } = this.enfant;
    return this.tue || existsSync(this.annonce) ? new Arrete('Processus arrêté.') : new Error(`Le processus s’est arrêté de lui-même (${signalCode ?? exitCode}).`);
  }
  demander<T>(ordre: string, args: object = {}): Promise<T> {
    if (this.enfant.exitCode !== null || this.enfant.signalCode !== null) return Promise.reject(this.fin());
    const id = this.suivant++;
    return new Promise<T>((fait, rate) => {
      this.attentes.set(id, { fait, rate });
      this.enfant.send({ id, ordre, args }, () => undefined);
    });
  }
  /** Sans prévenir, comme une panne ou le gestionnaire des tâches. */
  async tuer(): Promise<void> {
    if (this.enfant.exitCode !== null || this.enfant.signalCode !== null) {
      const fin = this.fin();
      if (!(fin instanceof Arrete)) throw fin;
      return;
    }
    this.tue = true;
    this.enfant.kill('SIGKILL');
    await this.fini;
  }
}

export interface Etat {
  partage: Record<string, Record<string, string[]>>;
  /** Ce que seuls les administrateurs de l'équipe s'échangent : vide chez les autres. */
  entreAdministrateurs: Record<string, Record<string, string[]>>;
  /** Lignes à échanger que l'équipe ne connaît pas. */
  horsEquipe: string[];
  refuses: unknown[];
  attentes: unknown[];
  liens: unknown[];
  sain: { integrity_check: string }[];
  ordinateur: string | null;
}
export interface Rythme {
  /** Les échanges partent d'eux-mêmes, à ce rythme (ms). */
  seul?: number | null;
  /** Les étapes se comptent, et l'on peut arrêter le processus à l'une d'elles. Les accès au dossier partagé se font alors dans ce processus. */
  etapes?: boolean;
  graine?: number;
}

/** Un ordinateur : un processus, qu'on peut arrêter net puis relancer sur le même disque. */
export class Poste {
  private p: Processus | null = null;
  constructor(readonly equipe: Equipe, readonly nom: string) {}

  async demarre({ seul = null, etapes = false, graine = 1 }: Rythme = {}): Promise<this> {
    this.p = await Processus.lancer(programme('tests/equipe/poste.ts'));
    await this.p.demander('lancer', { racine: this.equipe.racine, nom: this.nom, seul, etapes, graine, port: this.equipe.port, programme: etapes ? null : programme('src/backend/shared/program.ts', 'cjs') });
    return this;
  }
  get enVie(): boolean {
    return this.p !== null;
  }
  private demander<T>(ordre: string, args?: object): Promise<T> {
    if (!this.p) return Promise.reject(new Arrete(`${this.nom} est arrêté.`));
    return this.p.demander<T>(ordre, args);
  }
  call = <T = any>(methode: string, params?: object): Promise<T> => this.demander<T>('appeler', { methode, params });
  passage = (): Promise<TeamExchangeView> => this.demander('echange');
  gestes = (projet: string, combien: number): Promise<void> => this.demander('gestes', { projet, combien });
  gestesCertains = (projet: string): Promise<void> => this.demander('gestesCertains', { projet });
  fichiers = (projet: string): Promise<Record<string, string>> => this.demander('fichiers', { projet });
  armer = (etape: number | null): Promise<void> => this.demander('armer', { etape });
  etapes = (): Promise<number> => this.demander('etapes');
  etat = (): Promise<Etat> => this.demander('etat');
  triche = (...sql: string[]): Promise<void> => this.demander('triche', { sql });
  lire = <T>(sql: string): Promise<T[]> => this.demander('lire', { sql });
  /** Un passage sans rien d'anormal. */
  async echange(): Promise<void> {
    const { problem } = await this.passage();
    if (problem) throw new Error(`${this.nom} : ${problem.message}`);
  }
  async equipeVue(): Promise<TeamActiveView> {
    const vue = await this.call<TeamOverview>('team.overview');
    if (vue.kind !== 'active') throw new Error(`${this.nom} : ${vue.kind}`);
    return vue;
  }
  titres = async (projectId: string): Promise<string[]> => (await this.call<{ title: string }[]>('items.list', { projectId })).map((i) => i.title).sort();
  /** Un fichier au contenu `texte`, joint à cette fiche ou importé comme document. */
  private depose(texte: string): string {
    const chemin = join(this.equipe.racine, `${texte}.txt`);
    writeFileSync(chemin, texte);
    return chemin;
  }
  joint = (itemId: string, texte: string): Promise<unknown> => this.call('cardfile.add', { itemId, sourcePath: this.depose(texte) });
  importe = (projectId: string, title: string): Promise<{ item: { id: string } }> => this.call('documents.importFile', { projectId, typeKey: 'document', title, sourcePath: this.depose(title) });
  cree = (projectId: string, title: string): Promise<{ id: string; rev: number }> => this.call('items.create', { projectId, typeKey: 'action', title });

  async tue(): Promise<void> {
    await this.p?.tuer();
    this.p = null;
  }
  async ferme(): Promise<void> {
    await this.demander('fermer');
    await this.tue();
  }
}

export type Lieu = 'dossier partagé' | 'petit serveur';
export const LIEUX: readonly Lieu[] = ['dossier partagé', 'petit serveur'];

/** Un vrai partage réseau : le dossier du serveur, et l'adresse sous laquelle chaque ordinateur le voit. */
export interface Dehors {
  reel: string;
  vu: Readonly<Record<string, string>>;
}

const ouvertes = new Set<Equipe>();
/** Après chaque essai : retire toute équipe encore là, même quand l'essai s'est arrêté pendant sa mise en place. */
export const retirerEquipes = async (): Promise<void> => void (await Promise.all([...ouvertes].map((e) => e.retire())));

/** Le contenu d'un fichier vu dans une liste ; rien s'il a disparu depuis, comme un fichier provisoire renommé entre-temps par un poste qui travaille. */
function siEncoreLa(chemin: string): Buffer {
  try {
    return readFileSync(chemin);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT' && chemin.endsWith(TEMP_SUFFIX)) return Buffer.alloc(0);
    throw e;
  }
}

/** L'endroit où l'équipe échange, et ses ordinateurs. Tout tient dans `racine`. */
export class Equipe {
  readonly racine: string;
  readonly postes: Poste[] = [];
  private serveur: Processus | null = null;
  private adresse = { port: 0, adresse: '', neuve: '' };

  constructor(readonly lieu: Lieu, racine?: string, readonly dehors: Dehors | null = null) {
    ouvertes.add(this);
    this.racine = racine ?? realpathSync.native(mkdtempSync(join(tmpdir(), 'pos-equipe-')));
    mkdirSync(this.partage, { recursive: true });
  }
  /** Dossier partagé, ou données du serveur. */
  get partage(): string {
    return this.dehors?.reel ?? join(this.racine, 'partage');
  }
  async demarreServeur(): Promise<void> {
    if (this.lieu !== 'petit serveur') return;
    this.serveur = await Processus.lancer(programme('tests/equipe/serveur.ts'), [this.partage, String(this.adresse.port)]);
    this.adresse = this.serveur.dit as typeof this.adresse;
  }
  /** Où joindre le serveur, quand cette équipe est une copie : l'adresse gardée est celle du modèle. */
  get port(): number | null {
    return this.adresse.port || null;
  }
  armeServeur = (etape: number | null): Promise<void> => this.serveur!.demander('armer', { etape });
  etapesServeur = (): Promise<number> => this.serveur!.demander('etapes');
  /** Dernier lot que le serveur dit avoir, par ordinateur et par portée. */
  lotsServeur = (): Promise<TeamHead[]> => this.serveur!.demander('lots');
  serveurFini = (): Promise<void> => this.serveur!.fini;
  async tueServeur(): Promise<void> {
    await this.serveur?.tuer();
    this.serveur = null;
  }
  private endroit = (qui: Poste, neuf = false): object => (this.lieu === 'petit serveur' ? { serverAddress: neuf ? this.adresse.neuve : this.adresse.adresse } : { folderPath: this.dehors?.vu[qui.nom] ?? this.partage });

  poste(nom: string): Poste {
    const p = new Poste(this, nom);
    this.postes.push(p);
    return p;
  }
  /** `qui` ouvre l'équipe. */
  async ouvre(qui: Poste): Promise<void> {
    await qui.call('team.create', { name: 'Équipe projets', memberName: qui.nom, personId: null, deviceLabel: `Poste ${qui.nom}`, ...this.endroit(qui, true) });
    await qui.echange();
  }
  async invite(par: Poste, qui: Poste, admin = false): Promise<string> {
    const { code } = await par.call<{ code: string }>('team.invite', { who: { kind: 'new', name: qui.nom, personId: null, admin } });
    await par.echange();
    return code;
  }
  demande = (qui: Poste, code: string): Promise<TeamOverview> => qui.call('team.join', { code, deviceLabel: `Poste ${qui.nom}`, ...this.endroit(qui) });
  async accepte(par: Poste, qui: Poste): Promise<void> {
    const demandes = async () => (await par.equipeVue()).requests;
    const vue = () => qui.call<TeamOverview>('team.overview');
    await jusqua(async () => (await demandes()).length > 0 && ((await vue()) as { controlWord?: string | null }).controlWord !== null, qui, par, qui);
    const [demande] = await demandes();
    // Le même mot des deux côtés : ce que les deux personnes comparent de vive voix.
    expect(await vue()).toMatchObject({ kind: 'joining', controlWord: demande?.controlWord });
    await par.call('team.answerRequest', { requestId: demande!.id, accept: true });
    await jusqua(async () => (await vue()).kind === 'active', par, qui, qui);
  }
  async admet(par: Poste, qui: Poste, admin = false): Promise<void> {
    await this.demande(qui, await this.invite(par, qui, admin));
    await this.accepte(par, qui);
  }

  /** Tout ce qui a été écrit à l'endroit des échanges : noms et contenus. */
  ecrits(): Buffer {
    const fichiers = readdirSync(this.partage, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));
    return Buffer.concat(fichiers.flatMap((f) => [Buffer.from(`${f.slice(this.partage.length)}\n`), siEncoreLa(f)]));
  }
  /** Copie de cet état, prête à servir ; tous les processus doivent être arrêtés. */
  copie(): Equipe {
    const racine = realpathSync.native(mkdtempSync(join(tmpdir(), 'pos-equipe-')));
    cpSync(this.racine, racine, { recursive: true });
    const autre = new Equipe(this.lieu, racine);
    for (const { nom } of this.postes) {
      autre.poste(nom);
      // Les réglages d'un poste citent des chemins entiers.
      for (const f of readdirSync(join(racine, nom), { recursive: true, withFileTypes: true })) {
        const chemin = join(f.parentPath, f.name);
        if (!f.isFile() || !f.name.endsWith('.json')) continue;
        const [de, vers] = [this.racine, racine].map((x) => JSON.stringify(x).slice(1, -1)) as [string, string];
        writeFileSync(chemin, readFileSync(chemin, 'utf8').replaceAll(de, vers));
      }
    }
    return autre;
  }
  async arrete(): Promise<void> {
    await Promise.all([...this.postes.map((p) => p.tue()), this.tueServeur()]);
  }
  async retire(): Promise<void> {
    ouvertes.delete(this);
    await this.arrete();
    rmSync(this.racine, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 });
    if (this.dehors !== null && existsSync(this.dehors.reel)) rmSync(this.dehors.reel, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 });
  }
}

export async function tour(...postes: Poste[]): Promise<void> {
  for (const p of postes) await p.echange();
}
/** Des passages jusqu'à ce que `fait` soit vrai : dès le premier sur un disque ; un vrai partage montre parfois un fichier neuf un peu plus tard. */
export async function jusqua(fait: () => Promise<boolean>, ...postes: Poste[]): Promise<void> {
  const delai = postes[0]!.equipe.dehors === null ? 30_000 : 120_000;
  for (const fin = Date.now() + delai; ; ) {
    await tour(...postes);
    if (await fait()) return;
    if (Date.now() > fin) throw new Error(`Après ${delai / 1000} s de passages, ce qui était attendu n’est pas arrivé.`);
    await new Promise((r) => setTimeout(r, 500));
  }
}
export const membre = async (p: Poste): Promise<string> => (await p.equipeVue()).members.find((m) => m.me)!.id;
export const profil = async (p: Poste, nom: string): Promise<{ kind: 'profile'; profileId: string }> => ({ kind: 'profile', profileId: (await p.equipeVue()).profiles.find((x) => x.name === nom)!.id });

/** Ana ouvre l'équipe, Bo et Cléo y entrent, et un projet d'Ana leur est ouvert en Modification ; `avecTemps` : sa méthode suit aussi les temps. */
export async function troisPostes(lieu: Lieu, rythme: Rythme = {}, dehors: Dehors | null = null, avecTemps = false): Promise<{ equipe: Equipe; ana: Poste; bo: Poste; cleo: Poste; projet: string }> {
  const equipe = new Equipe(lieu, undefined, dehors);
  try {
    await equipe.demarreServeur();
    const [ana, bo, cleo] = ['Ana', 'Bo', 'Cléo'].map((n) => equipe.poste(n)) as [Poste, Poste, Poste];
    await Promise.all([ana, bo, cleo].map((p) => p.demarre(rythme)));
    await equipe.ouvre(ana);
    await equipe.admet(ana, bo);
    await equipe.admet(ana, cleo);
    const projet = avecTemps ? await preparerTemps((m, x) => ana.call(m, x as object)) : ((await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id as string);
    if (!avecTemps) await ana.cree(projet, 'Écrire le cahier des charges');
    const access = await profil(ana, 'Modification');
    await ana.call('team.shareProject', { projectId: projet, access: await Promise.all([bo, cleo].map(async (p) => ({ memberId: await membre(p), access }))) });
    await jusqua(async () => (await Promise.all([bo, cleo].map((p) => p.titres(projet).catch(() => [])))).every((t) => t.length === 1), ana, bo, cleo);
    return { equipe, ana, bo, cleo, projet };
  } catch (e) {
    await equipe.retire();
    throw e;
  }
}

/** Les postes montrent la même chose, entière, sans rien en attente ni refusé ; rend ce qu'ils montrent. */
export async function memeEtat(...postes: Poste[]): Promise<Etat> {
  const etats = await Promise.all(postes.map((p) => p.etat()));
  for (const [i, e] of etats.entries()) {
    const { nom } = postes[i]!;
    expect({ horsEquipe: e.horsEquipe, refuses: e.refuses, attentes: e.attentes, liens: e.liens, sain: e.sain }, nom).toEqual({ horsEquipe: [], refuses: [], attentes: [], liens: [], sain: [{ integrity_check: 'ok' }] });
    expect(e.partage, nom).toEqual(etats[0]!.partage);
    const premier = etats.find((x) => Object.keys(x.entreAdministrateurs).length > 0);
    if (Object.keys(e.entreAdministrateurs).length > 0) expect(e.entreAdministrateurs, nom).toEqual(premier!.entreAdministrateurs);
    expect(await postes[i]!.call('team.exchange'), nom).toMatchObject({ toSend: 0, waiting: 0, problem: null });
  }
  // Qui administre l'équipe tient le portefeuille, personne d'autre (D-543).
  for (const [i, p] of postes.entries()) expect(Object.keys(etats[i]!.entreAdministrateurs).length > 0, p.nom).toBe((await p.equipeVue()).members.some((m) => m.me && m.admin));
  return etats[0]!;
}
