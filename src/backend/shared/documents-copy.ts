/**
 * Copie des documents vers un autre dossier, quand la personne change leur dossier (D234-CHANGEMENT-DOSSIER) : liste, plan, copie vérifiée
 * par empreinte, et ce qui manque. Menée d'un seul trait par le programme à part (D-490) : l'ancien dossier, le nouveau, ou les deux sont
 * sur un partage qui peut se taire. Sans la base : ce qu'elle sait arrive en valeurs simples, et ce qui est rendu n'est que des faits ;
 * `modules/documents/folder.ts` en tire la décision et les textes.
 */
import { lstatSync, readdirSync, statSync } from '../util/fs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import type { DocumentsFolderRefusal } from '../../core/contracts/api/documents';
import { PROJECT_FILES_DIR } from '../../core/contracts/project-file';
import { UUID_PATTERN } from '../../core/domain/ids';
import { withCheckedSource, type ChosenSourceRefusal } from '../util/checked-source';
import { copyFileAtomic, removeQuietly } from '../util/files';
import { sha256Fd } from '../util/hash';
import { copyReads, isPlacePart, placeReads, walkPlaceSync, type PlaceReads, type PlaceWalkVerdict } from '../util/place';
import { isSilent, presentSync, TEMP_SUFFIX } from '../util/temp-files';
import type { Tick } from './tick';

export type Side = DocumentsFolderRefusal['side'];
export type Cause = DocumentsFolderRefusal['cause'];

/** Disque monté sans lettre de lecteur, sous l'une des deux racines : volume et numéro écrits en décimal. */
export interface MountedAt {
  /** Chemin sous la racine, avec des « / ». */
  rel: string;
  dev: string;
  ino: string;
}

export interface CopyDocuments {
  /** Dossier en usage, puis celui qui le remplace. Les mêmes : rien n'est copié. */
  from: string;
  to: string;
  /** Retour dans l'Espace de travail : `to` y est, n'est pas contrôlé, et chaque version doit y être au contenu de la base. */
  home: boolean;
  /** Le dossier en usage est un dossier commun, que la personne quitte : il peut être débranché, ou remplacé par un autre. */
  leaves: boolean;
  /** Dossiers que la base connaît : le nouveau dossier peut déjà les contenir. */
  known: readonly string[];
  /** Versions enregistrées de documents et de modèles : chemin sous la racine, empreinte de la base. */
  versions: readonly (readonly [rel: string, sha256: string | null])[];
  /** Copies de travail enregistrées : chemins sous la racine. */
  working: readonly string[];
  /** Restes d'un enregistrement coupé que la base n'a pas retenu : jamais copiés. */
  leave: readonly string[];
  /** Disques montés sans lettre que la personne a autorisés sur ce poste. */
  permits: readonly MountedAt[];
  /**
   * Fichiers que l'Espace de travail garde chiffrés (D-500) : copies en clair prêtées sous `root`, aux mêmes chemins que dans l'ancien
   * dossier, et lues là plutôt que dans celui-ci. `unread` : ceux qui n'ont pas pu être lus.
   */
  lent: { root: string; files: readonly string[]; unread: readonly string[] } | null;
}

/**
 * Élément refusé, tel que relevé : `rel`, son chemin sous sa racine avec des « / » (jamais rendu à l'écran) ; `directory` : c'est un
 * dossier ou la place d'un dossier (`false` : un fichier ; absent : un lien vu par la liste, dossier ou fichier).
 */
interface Refused {
  side: Side;
  rel: string;
  cause: Cause;
  directory: boolean | undefined;
  /**
   * La copie publiée n'a pas pu être rouverte pour sa relecture : elle est laissée en place, non vérifiée ; l'empreinte attendue
   * (celle de la copie) sert à la vérifier de nouveau à la fin de la copie (`settle`).
   */
  reread?: string | undefined;
}
/** `holds` : il contient un fichier enregistré qui n'est pas déjà, au même contenu, dans le nouveau dossier. */
export type RefusedElement = Omit<Refused, 'reread'> & { reread: boolean; holds: boolean };

export type DocumentsCopy =
  /** L'un des deux dossiers ne se lit pas. */
  | { unreadable: Side; silent: boolean }
  /** Le nouveau dossier contient autre chose que des documents. */
  | { foreign: string[] }
  /** Fichiers déjà là avec un autre contenu : rien n'a été copié. */
  | { conflicts: string[] }
  /** Écriture impossible : la copie s'est arrêtée à cet élément. */
  | { stopped: { rel: string; what: 'file' | 'folder'; code: string | null } }
  | {
      copied: number;
      alreadyThere: number;
      /** Versions qui ne sont pas dans le nouveau dossier (`absent`), ou y sont d'un autre contenu (`altered`, au retour seulement). */
      absent: number;
      altered: number;
      refused: RefusedElement[];
    };
/** `mounts` : disques montés sans lettre refusés, à noter pour que la personne puisse les autoriser. */
export type CopiedDocuments = DocumentsCopy & { mounts: (MountedAt & { side: Side })[] };

const isTemporary = (name: string) => name.endsWith(TEMP_SUFFIX) || name.endsWith('.gen') || name.endsWith('.anon') || /^\.(import|releve)-/.test(name);

/**
 * Réglage d'essai du changement de dossier (D234-CHANGEMENT-DOSSIER, étape b) : un point d'injection, comme `COPY_PLACE` du
 * service. Le produit ne le change jamais et ne lit aucune variable d'environnement. `reads` et `platform` : relevés de la marche
 * de la **nouvelle** racine (la racine en usage se règle par `COPY_PLACE`). Les crochets sont appelés entre un contrôle et un usage.
 */
export interface FolderChangeSettings {
  reads: PlaceReads;
  platform?: NodeJS.Platform | undefined;
  /** Après la marche de l'appelant, juste avant l'appel de la suite commune pour un fichier de l'ancien dossier. */
  beforeSource?: ((source: string) => void) | undefined;
  /** Dans l'usage du descripteur, après le premier verdict et la marche d'avant la copie, juste avant la copie. */
  beforeCopy?: ((source: string, target: string) => void) | undefined;
  /** Après la copie dans le temporaire, juste avant les contrôles d'avant la publication. */
  beforeRecheck?: ((copy: { size: number; sha256: string; temp: string }, source: string, target: string) => void) | undefined;
  /** Après la création des dossiers de la cible, juste avant l'ouverture de la source et la marche d'avant la copie. */
  afterCreate?: ((directory: string) => void) | undefined;
  /** Entre deux fichiers de la phase de copie : chemin du fichier qui suit, dans l'ancien dossier. */
  betweenFiles?: ((next: string) => void) | undefined;
}
export const FOLDER_CHANGE: FolderChangeSettings = { reads: placeReads() };

/** Premier dossier d'un chemin qui n'est pas à sa place, d'après la marche de sa racine. */
interface Misplaced {
  cause: Cause;
  rel: string;
}

/** Refus de la suite commune (réglage `refusal` de `withChosenSource`) : toujours attrapé ici, jamais rendu tel quel. */
class SourceRefused {
  constructor(
    readonly why: ChosenSourceRefusal,
    readonly path: string,
  ) {}
}
const UNREADABLE = Symbol('illisible');

type Read<T> = { value: T } | { refused: Refused };

/** Ce qui se trouve à la place d'un fichier de la nouvelle racine (relevé sans suivre de lien). */
type TargetState = 'absent' | 'file' | 'link' | 'notRegular' | 'otherName';

/** Écriture impossible : le changement s'arrête. Seul le code du système est gardé (son message cite le chemin). */
class Stopped extends Error {
  readonly code: string | null;
  constructor(
    readonly rel: string,
    readonly what: 'file' | 'folder',
    e: unknown,
  ) {
    super('Copie arrêtée.');
    const raw = PosError.is(e) ? String((e.details as { message?: unknown } | undefined)?.message ?? '') : '';
    const code = PosError.is(e) ? /^(E[A-Z0-9]+):/.exec(raw)?.[1] : (e as NodeJS.ErrnoException | null)?.code;
    this.code = typeof code === 'string' && /^E[A-Z0-9]+$/.test(code) ? code : null;
  }
}
/** L'un des deux dossiers ne se lit pas du tout. */
class Unreadable extends Error {
  readonly silent: boolean;
  constructor(
    readonly side: Side,
    e: unknown,
  ) {
    super('Dossier illisible.');
    this.silent = isSilent(e);
  }
}

/**
 * Un changement de dossier en cours : la liste de l'ancienne racine, le plan, la copie et les éléments refusés.
 *
 * Les deux racines ne sont jamais contrôlées (dossiers choisis par la personne : lien, jonction, lecteur associé). Sous elles,
 * rien n'est lu ni écrit à travers un lien, un dossier hors de sa place, un disque monté sans lettre non autorisé ni un second nom :
 * - racine quittée (en usage) : chaque dossier est jugé par `walkPlaceSync` (règle à deux signes), avec les relevés du service ;
 * - nouvelle racine : chaque dossier est relevé, et au besoin créé un niveau à la fois, par `walkPlaceSync` ; un disque monté sans
 *   lettre n'y est admis que si une autorisation de ce poste désigne ce même dossier ;
 * - chaque fichier lu sous une racine l'est par la suite commune `withCheckedSource` : aucun octet n'est lu ni écrit avant son
 *   premier verdict ; la publication vient après ses contrôles d'après (`beforePublish` de `copyFileAtomic`).
 * Un fichier à la fois : chaque fichier est ouvert, contrôlé, utilisé et fermé avant le suivant (au plus la source et la cible).
 *
 * Limites écrites :
 * - courses entre un contrôle et l'usage pour les dossiers (Node n'offre pas `openat`) : réduites par le premier verdict, les
 *   marches refaites et le contrôle d'avant la publication, pas fermées. Dans `copyFileAtomic`, la création du dossier de la cible,
 *   le relevé de la cible et l'ouverture du temporaire suivent un dossier échangé juste avant : le temporaire (copie du nœud
 *   vérifié, jamais un fichier lu hors des racines) peut être écrit un instant ailleurs, puis retiré ;
 * - une copie publiée puis reconnue fausse est retirée par son chemin, après la marche refaite : un échange du dossier exactement
 *   entre cette marche et le retrait vise l'autre endroit ;
 * - un élément refusé dont le contenu n'a pas été lu est décrit d'après la base, pas d'après le disque ; la présence d'une copie de
 *   travail dans la nouvelle racine se juge sans empreinte ;
 * - durée : bien plus d'appels au système par fichier qu'une simple copie ; sur un partage réseau, le changement peut être lent ;
 * - un dossier dont le nom n'est pas celui d'un seul niveau (« \ » hors Windows) est refusé sans être lu ;
 * - les dossiers de la cible sont créés avant l'ouverture de la source : si la source est ensuite refusée, des dossiers vides
 *   restent dans le nouveau dossier (aucun fichier n'y est écrit) ;
 * - une copie de travail n'a pas d'empreinte propre en base, et un élément refusé n'est jamais lu : un élément refusé qui est une
 *   copie de travail, ou un dossier qui en contient une selon la base, retient donc toujours le réglage, même si le nouveau
 *   dossier en a déjà une copie (rien ne dit que c'est la même). Conséquence : après un « Changer quand même », le retour à
 *   l'ancien dossier demande de nouveau le choix si le dossier refusé du dossier quitté est celui d'un document ;
 * - rien de cela n'est éprouvé sous Windows avant la troisième recette.
 */
class FolderCopy {
  private readonly refused = new Map<string, Refused>();
  /** Versions enregistrées de documents et de modèles : chemin sous la racine → empreinte de la base. */
  private readonly versions: ReadonlyMap<string, string | null>;
  private readonly sameContent = new Map<string, boolean>();
  /** Empreintes de fichiers de la nouvelle racine lues pendant ce changement (plan, copie vérifiée) : jamais relues pour rien. */
  private readonly contents = new Map<string, string>();
  readonly mounts = new Map<string, MountedAt & { side: Side }>();
  /** Dossiers vus présents pendant ce changement, et leur numéro : un autre disque peut prendre la même place. */
  private readonly answered = new Map<Side, string>();
  private readonly from: string;
  private readonly to: string;
  private readonly lent: ReadonlySet<string>;

  constructor(
    private readonly asked: CopyDocuments,
    private readonly tick: Tick,
  ) {
    this.from = asked.from;
    this.to = asked.to;
    this.versions = new Map(asked.versions);
    this.lent = new Set(asked.lent?.files);
  }

  /** Racine où lire `rel` du côté de l'ancien dossier : la copie prêtée s'il y en a une, sinon ce dossier. */
  private sourceRoot(rel: string): string {
    return this.lent.has(rel) ? this.asked.lent!.root : this.from;
  }

  /** Entre deux éléments : le dossier répond, et ce qui attend dans ce programme (l'abandon de ce geste, un autre geste) passe. */
  private async breathe(): Promise<void> {
    this.tick.alive();
    await new Promise((next) => setImmediate(next));
  }

  /**
   * Un élément ne se lit pas. Si son dossier entier ne répond plus, ce n'est pas lui qui est en cause : le changement s'arrête, sinon
   * « Changer quand même » laisserait derrière tout ce qui restait à copier.
   */
  private stillThere(side: Side): void {
    const before = this.answered.get(side);
    if (before === undefined) return;
    const folder = side === 'old' ? this.from : this.to;
    if (!this.there(side, folder) || this.answered.get(side) !== before) throw new Unreadable(side, null);
    try {
      // Un simple relevé peut venir de la mémoire du poste, serveur déjà coupé.
      readdirSync(folder);
    } catch (e) {
      throw new Unreadable(side, e);
    }
  }

  private refuse(side: Side, rel: string, cause: Cause, directory?: boolean, reread?: string): Refused {
    if (cause === 'unreadable') this.stillThere(side);
    const key = `${side}:${rel}`;
    const known = this.refused.get(key);
    if (known) return known;
    const refusal: Refused = { side, rel, cause, directory, reread };
    this.refused.set(key, refusal);
    return refusal;
  }

  /* ---------------------------------------------------------------- Marches (jamais écrites ici : appelées) */

  /** Le premier des dossiers relevés qui n'est pas à sa place. Un disque monté sans lettre est noté, et admis si la personne l'a autorisé. */
  private judged(side: Side, walked: PlaceWalkVerdict | null): Misplaced | null {
    if (walked === null) return null;
    const { rel, dev, ino } = walked.level;
    if (walked.cause === 'unletteredMount') this.mounts.set(`${side}:${rel}`, { side, rel, dev: dev.toString(), ino: ino.toString() });
    return { cause: walked.cause === 'other' ? 'notRegular' : walked.cause, rel };
  }
  private readonly admits = (level: { rel: string; dev: bigint; ino: bigint }): boolean =>
    this.asked.permits.some((p) => p.rel === level.rel && p.dev === level.dev.toString() && p.ino === level.ino.toString());

  /**
   * Racine quittée : premier dossier de `rel` qui n'est pas à sa place. Autre chose qu'un dossier n'est pas un refus de place : l'usage du
   * chemin le dira. Un nom qui n'est pas celui d'un seul niveau (« \ » hors Windows) arrête la marche au-dessus de lui.
   */
  private inUse(rel: string): Misplaced | null {
    const parts = rel.split('/');
    const unwalkable = parts.findIndex((part) => !isPlacePart(part));
    const walked = walkPlaceSync(this.sourceRoot(rel), unwalkable === -1 ? parts : parts.slice(0, unwalkable), { reads: copyReads(), admits: this.admits });
    return walked?.cause === 'other' ? null : this.judged('old', walked);
  }

  /**
   * Nouvelle racine : premier des dossiers `parts` qui n'est pas un dossier ordinaire à sa place (`walkPlaceSync`), `null` sinon.
   * `create` : le premier niveau absent est créé seul, puis tous sont relevés de nouveau. Autre chose qu'un dossier (`other`) est
   * ici un refus (`notRegular`).
   */
  private inTarget(parts: readonly string[], create = false): Misplaced | null {
    const reads = FOLDER_CHANGE.platform === undefined ? FOLDER_CHANGE.reads : { ...FOLDER_CHANGE.reads, platform: FOLDER_CHANGE.platform };
    return this.judged('new', walkPlaceSync(this.to, parts, { reads, admits: this.admits, create }));
  }

  /** Ce qui se trouve à la place du fichier `rel` de la nouvelle racine : relevé sans suivre de lien, jamais par `existsSync`. */
  private targetState(rel: string): TargetState {
    let st;
    try {
      st = lstatSync(join(this.to, ...rel.split('/')), { bigint: true, throwIfNoEntry: false });
    } catch {
      this.stillThere('new');
      return 'absent'; // relevé impossible : la copie dira si l'écriture l'est aussi
    }
    if (st === undefined) return 'absent';
    if (st.isSymbolicLink()) return 'link';
    if (!st.isFile()) return 'notRegular';
    return st.nlink > 1n ? 'otherName' : 'file';
  }

  /* ---------------------------------------------------------------- Lecture contrôlée (suite commune) */

  /**
   * Lit le fichier `rel` de l'ancienne racine (`old`) ou de la nouvelle (`new`) par la suite commune : première marche ici, puis
   * ouverture sans suivre de lien, nombre de noms, premier verdict, `use`, contrôles d'après (`verify`, que `use` peut appeler
   * avant de publier), fermeture. Rend la valeur de `use`, ou l'élément à refuser (jamais inscrit ici).
   */
  private async read<T>(side: Side, rel: string, use: (fd: number, verify: () => void) => Promise<T>, kept: (value: T) => boolean = () => true): Promise<Read<T>> {
    const root = side === 'old' ? this.sourceRoot(rel) : this.to;
    const path = join(root, ...rel.split('/'));
    const directories = rel.split('/').slice(0, -1);
    // La cause précise d'un refus de marche reste ici : la suite ne rend que le chemin de l'élément en cause.
    const seen: { last: Misplaced | null } = { last: null };
    const walk = (): string | null => {
      seen.last = side === 'old' ? this.inUse(rel) : this.inTarget(directories);
      return seen.last === null ? null : join(root, ...seen.last.rel.split('/'));
    };
    const misplaced = (m: Misplaced): Read<T> => ({ refused: { side, rel: m.rel, cause: m.cause, directory: m.rel !== rel } });
    try {
      if (walk() !== null) return misplaced(seen.last!);
      if (side === 'old') FOLDER_CHANGE.beforeSource?.(path);
      const value = await withCheckedSource<Promise<T | typeof UNREADABLE>>(path, (fd, _held, verify) => use(fd, verify), {
        walk,
        openFailure: () => Promise.resolve(UNREADABLE),
        refusal: (why, at) => new SourceRefused(why, at),
        afterUse: (v) => v !== UNREADABLE && kept(v),
      });
      if (value === UNREADABLE) return { refused: { side, rel, cause: 'unreadable', directory: false } };
      return { value };
    } catch (e) {
      if (!(e instanceof SourceRefused)) throw e;
      if (e.why === 'link' && seen.last !== null) return misplaced(seen.last);
      return { refused: { side, rel, cause: e.why === 'names' ? 'otherName' : e.why === 'changed' ? 'changed' : 'link', directory: false } };
    }
  }

  /**
   * Empreinte du fichier `rel`, lue sur le descripteur contrôlé (`sha256Fd`). Une lecture qui échoue en route (support, partage
   * coupé) rend l'élément « illisible », comme une ouverture impossible : ce n'est pas une écriture impossible, rien ne s'arrête.
   */
  private async hashed(side: Side, rel: string): Promise<Read<string>> {
    const read = await this.read(
      side,
      rel,
      (fd) =>
        sha256Fd(fd, this.tick.alive).then(
          (sha256): string | null => sha256,
          () => null,
        ),
      (sha256) => sha256 !== null,
    );
    if ('refused' in read) return read;
    return read.value === null ? { refused: { side, rel, cause: 'unreadable', directory: false } } : { value: read.value };
  }

  /** Empreinte du fichier `rel` ; `null` s'il est refusé (élément alors inscrit). */
  private async digest(side: Side, rel: string): Promise<string | null> {
    const read = await this.hashed(side, rel);
    if ('value' in read) return read.value;
    this.refuse(read.refused.side, read.refused.rel, read.refused.cause, read.refused.directory);
    return null;
  }

  /* ---------------------------------------------------------------- Liste de l'ancienne racine */

  /**
   * Fichiers ordinaires sous l'ancienne racine (chemins relatifs en `/`), hors temporaires. Elle ne descend que dans un dossier
   * jugé à sa place ; un dossier refusé, illisible ou disparu pendant la liste, un lien et un élément spécial sont inscrits comme
   * refusés, jamais ignorés en silence ni lus. Le dossier réservé aux fichiers du projet reste sauté (ni copié ni jugé ici).
   * Le genre de chaque élément est relevé sans suivre de lien, par `lstat` comme avant : c'est le relevé de la marche du service
   * (`inUse`), alors que la liste d'un dossier donnerait pour un lien, sous Windows, tout point de reprise, disque monté sans
   * lettre compris (lu dans libuv, non éprouvé). La place d'un dossier n'est jamais jugée ici : elle l'est par `inUse`.
   */
  async list(): Promise<string[]> {
    const out: string[] = [];
    if (!this.there('old', this.from)) return out;
    const visit = async (dir: string, rel: string): Promise<void> => {
      await this.breathe();
      let names: string[];
      try {
        names = readdirSync(dir).sort();
      } catch (e) {
        if (rel === '') throw new Unreadable('old', e);
        this.refuse('old', rel, 'unreadable', true);
        return;
      }
      for (const name of names) {
        if (isTemporary(name)) continue;
        // Dossier réservé aux fichiers du projet (F2) : propre au dossier partagé, il ne se copie ni vers un autre dossier ni dans l'espace.
        if (rel === '' && name === PROJECT_FILES_DIR) continue;
        const at = rel ? `${rel}/${name}` : name;
        if (this.asked.leave.includes(at)) continue;
        let entry;
        try {
          entry = lstatSync(join(dir, name));
        } catch {
          this.refuse('old', at, 'unreadable'); // disparu ou illisible depuis la liste de son dossier
          continue;
        }
        if (entry.isSymbolicLink()) this.refuse('old', at, 'link');
        else if (entry.isDirectory()) {
          const misplaced = isPlacePart(name) ? this.inUse(at) : { cause: 'notRegular' as const, rel: at };
          if (misplaced) this.refuse('old', misplaced.rel, misplaced.cause, true);
          else await visit(join(dir, name), at);
        } else if (entry.isFile()) out.push(at);
        else this.refuse('old', at, 'notRegular', false);
      }
    };
    await visit(this.from, '');
    return out;
  }

  /**
   * Lecteur débranché avant le changement : le dossier quitté est absent, ou vide, et rien ne serait refusé. S'il ne montre aucune des
   * versions enregistrées, lue ou refusée, c'est lui l'élément refusé (`rel` vide). Une version gardée par l'Espace de travail n'a pas à s'y
   * trouver : si elles le sont toutes, ce sont les copies de travail qu'un dossier commun doit montrer.
   */
  private answersForAll(files: readonly string[]): void {
    const refused = [...this.refused.values()];
    const shown = (rel: string): boolean => refused.some((r) => rel === r.rel || rel.startsWith(`${r.rel}/`));
    const { lent } = this.asked;
    const kept = new Set([...this.lent, ...(lent?.unread ?? [])]);
    let expected = new Set([...this.versions.keys()].filter((rel) => !kept.has(rel)));
    if (expected.size === 0 && this.asked.leaves) expected = new Set(this.asked.working);
    if (expected.size === 0 || files.some((rel) => expected.has(rel)) || [...expected].some(shown)) return;
    this.refused.set('old:', { side: 'old', rel: '', cause: 'unreadable', directory: true });
  }

  /* ---------------------------------------------------------------- Plan, puis copie */

  /**
   * Plan avant toute copie, sans rien créer : un fichier déjà présent à l'identique est laissé, un fichier différent est un
   * conflit, un lien, un élément spécial ou un second nom à sa place est refusé (jamais compté « déjà présent »).
   */
  async plan(files: readonly string[]): Promise<{ todo: string[]; conflicts: string[]; alreadyThere: number }> {
    const todo: string[] = [];
    const conflicts: string[] = [];
    let alreadyThere = 0;
    for (const rel of files) {
      await this.breathe();
      const blocked = this.inTarget(rel.split('/').slice(0, -1));
      if (blocked) {
        this.refuse('new', blocked.rel, blocked.cause, true);
        continue;
      }
      const state = this.targetState(rel);
      if (state === 'absent') todo.push(rel);
      else if (state !== 'file') this.refuse('new', rel, state, false);
      else {
        const source = await this.digest('old', rel);
        const there = source === null ? null : await this.digest('new', rel);
        if (source === null || there === null) continue;
        this.contents.set(rel, there);
        if (source === there) alreadyThere += 1;
        else conflicts.push(rel);
      }
    }
    return { todo, conflicts, alreadyThere };
  }

  /**
   * Copie les fichiers du plan, un à la fois ; rend le nombre de copies publiées et vérifiées. Un élément refusé est inscrit et
   * n'arrête pas les autres ; une écriture impossible (création d'un dossier, échec de `copyFileAtomic`) arrête tout.
   */
  async copy(todo: readonly string[]): Promise<number> {
    let copied = 0;
    for (const rel of todo) {
      await this.breathe();
      FOLDER_CHANGE.betweenFiles?.(join(this.sourceRoot(rel), ...rel.split('/')));
      if (await this.copyOne(rel)) copied += 1;
    }
    return copied;
  }

  private async copyOne(rel: string): Promise<boolean> {
    const src = join(this.sourceRoot(rel), ...rel.split('/'));
    const dst = join(this.to, ...rel.split('/'));
    const directories = rel.split('/').slice(0, -1);
    const blockedBy = (m: Misplaced | null): boolean => {
      if (m) this.refuse('new', m.rel, m.cause, true);
      return m !== null;
    };
    // Dossiers de la cible : créés un niveau à la fois, tous relevés de nouveau après chaque création (jamais `recursive`).
    let created: Misplaced | null;
    try {
      created = this.inTarget(directories, true);
    } catch (e) {
      throw new Stopped(rel, 'folder', e);
    }
    if (blockedBy(created)) return false;
    FOLDER_CHANGE.afterCreate?.(join(dst, '..'));
    // Ce que le contrôle d'avant la publication laisse : le refus des contrôles d'après, le nom du temporaire publié.
    const after: { refused: SourceRefused | null; temp: string | null } = { refused: null, temp: null };
    const read = await this.read(
      'old',
      rel,
      async (fd, verify) => {
        // Marche d'avant la copie, après le premier verdict de la source : rien n'est écrit sous un dossier échangé depuis sa création.
        if (blockedBy(this.inTarget(directories))) return null;
        FOLDER_CHANGE.beforeCopy?.(src, dst);
        let done;
        try {
          done = await copyFileAtomic(src, dst, {
            failure: 'La copie s’est arrêtée.',
            sourceFd: fd,
            progress: this.tick.alive,
            // Avant de publier : contrôles d'après de la source (faits une fois, jamais refaits), puis marche de la cible refaite.
            beforePublish: async (copy) => {
              FOLDER_CHANGE.beforeRecheck?.(copy, src, dst);
              try {
                verify();
              } catch (e) {
                if (!(e instanceof SourceRefused)) throw e;
                after.refused = e; // rendu faux : `copyFileAtomic` ferait d'une exception une erreur d'écriture
                return false;
              }
              if (blockedBy(this.inTarget(directories))) return false;
              after.temp = copy.temp;
              return true;
            },
          });
        } catch (e) {
          // Un fichier a pris la place de la cible depuis le plan : rien n'est remplacé, l'élément est signalé.
          if (PosError.is(e) && e.code === 'CONFLICT') {
            this.refuse('new', rel, 'changed', false);
            return null;
          }
          throw new Stopped(rel, 'file', e); // tout autre échec de `copyFileAtomic` arrête le changement
        }
        if (after.refused !== null) throw after.refused;
        return done;
      },
      (done) => done !== null,
    );
    if ('refused' in read) {
      this.refuse(read.refused.side, read.refused.rel, read.refused.cause, read.refused.directory);
      return false;
    }
    if (read.value === null) return false;
    return this.published(rel, read.value.sha256, after.temp);
  }

  /**
   * Après la publication : la cible est relue par la suite commune (un seul nom, même empreinte que la copie). Un second nom qui
   * est le temporaire de cette copie, resté parce que son retrait a échoué (hypothèse Windows, partage réseau), est retiré de
   * nouveau et la copie est bonne. Une copie qui ne se rouvre pas ou ne se relit pas (fichier occupé : antivirus, indexation) est
   * laissée en place et signalée « n'a pas pu être relue », jamais « a changé » : rien ne dit qu'elle est fausse ; elle est
   * vérifiée de nouveau à la fin de la copie (`settle`), et un nouvel essai la comparera. Tout autre écart : la copie publiée est
   * retirée après la marche refaite, l'élément est signalé (`discard`).
   */
  private async published(rel: string, sha256: string, temp: string | null): Promise<boolean> {
    const dst = join(this.to, ...rel.split('/'));
    const digest = (): Promise<Read<string>> => this.hashed('new', rel);
    let read = await digest();
    if ('refused' in read && read.refused.cause === 'otherName' && temp !== null && sameNode(temp, dst)) {
      removeQuietly(temp);
      read = await digest();
    }
    if ('value' in read && read.value === sha256) {
      this.contents.set(rel, sha256);
      return true;
    }
    if ('refused' in read && read.refused.cause === 'unreadable') {
      this.refuse('new', rel, 'unreadable', false, sha256);
      return false;
    }
    if ('refused' in read && read.refused.directory) {
      // Un dossier de la cible n'est plus à sa place : rien n'est retiré à travers lui.
      this.refuse('new', read.refused.rel, read.refused.cause, true);
      return false;
    }
    this.discard(rel);
    return false;
  }

  /** Copie publiée reconnue fausse : retirée par son chemin après la marche refaite (jamais à travers un dossier déplacé), et signalée. */
  private discard(rel: string): void {
    const moved = this.inTarget(rel.split('/').slice(0, -1));
    if (moved) this.refuse('new', moved.rel, moved.cause, true);
    else {
      removeQuietly(join(this.to, ...rel.split('/')));
      this.refuse('new', rel, 'changed', false);
    }
  }

  /**
   * Fin de la copie : chaque copie publiée dont la relecture avait échoué (fichier occupé un instant) est relue une fois de plus.
   * Relue au contenu de la copie : elle est vérifiée, comptée, et l'élément n'est plus signalé. Relue d'un autre contenu : c'est un
   * écart (`discard`). Toujours pas relue : l'élément reste signalé « n'a pas pu être relue ». Rend le nombre de copies vérifiées.
   */
  async settle(): Promise<number> {
    let verified = 0;
    for (const [key, r] of [...this.refused]) {
      if (r.reread === undefined) continue;
      const read = await this.hashed('new', r.rel);
      if ('refused' in read) continue;
      this.refused.delete(key);
      if (read.value === r.reread) {
        this.contents.set(r.rel, read.value);
        verified += 1;
      } else this.discard(r.rel);
    }
    return verified;
  }

  /* ---------------------------------------------------------------- Présence dans la nouvelle racine, réglage */

  /** Le fichier `rel` est présent dans la nouvelle racine : ses dossiers sont à leur place, et c'est un fichier ordinaire à un seul nom. */
  private present(rel: string): boolean {
    const parts = rel.split('/');
    if (!parts.every(isPlacePart)) return false;
    return this.inTarget(parts.slice(0, -1)) === null && this.targetState(rel) === 'file';
  }

  /** Versions enregistrées qui manquent encore dans la nouvelle racine. */
  async missing(): Promise<number> {
    let missing = 0;
    for (const rel of this.versions.keys()) {
      await this.breathe();
      if (!this.present(rel)) missing += 1;
    }
    return missing;
  }

  /** La version `rel` est présente dans la nouvelle racine au contenu de la base (empreinte lue par la suite commune). */
  private async versionThere(rel: string): Promise<boolean> {
    const known = this.sameContent.get(rel);
    if (known !== undefined) return known;
    let same = this.present(rel);
    const sha256 = this.versions.get(rel) ?? null;
    if (same && sha256 !== null) same = (await this.contentOf(rel)) === sha256;
    this.sameContent.set(rel, same);
    return same;
  }

  /** Empreinte du fichier `rel` de la nouvelle racine : celle lue pendant ce changement, sinon lue par la suite commune ; `null` s'il est refusé. */
  private async contentOf(rel: string): Promise<string | null> {
    const known = this.contents.get(rel);
    if (known !== undefined) return known;
    const read = await this.hashed('new', rel);
    if ('refused' in read) return null;
    this.contents.set(rel, read.value);
    return read.value;
  }

  /**
   * Retour dans l'espace : versions enregistrées qui n'y sont pas (`absent`) ou qui y sont d'un autre contenu que celui de la base
   * (`altered`, par empreinte). L'une comme l'autre empêche le retour : l'espace ne s'ouvrirait plus.
   */
  async lacking(): Promise<{ absent: number; altered: number }> {
    let absent = 0;
    let altered = 0;
    for (const rel of this.versions.keys()) {
      await this.breathe();
      if (!this.present(rel)) absent += 1;
      else if (!(await this.versionThere(rel))) altered += 1;
    }
    return { absent, altered };
  }

  /**
   * L'élément refusé retient-il le réglage ? Oui s'il contient, selon la base :
   * - une version qui n'est pas déjà présente à sa place dans la nouvelle racine au contenu de la base (`versionThere`) ;
   * - ou une copie de travail (décisions d'ORCH, D-235) : qu'il soit cette copie ou un dossier, refusé ou illisible, qui la
   *   contient, son contenu n'a pas pu être lu et la base n'en garde pas d'empreinte ; même si la nouvelle racine en a une copie,
   *   rien ne dit que c'est la même. Refus levable par « Changer quand même », au retour dans l'espace aussi.
   * Le dossier quitté entier (`rel` vide) les contient toutes : déplacé à la main, il demande donc aussi ce choix.
   */
  private async holds(r: Refused): Promise<boolean> {
    const under = (rel: string): boolean => r.rel === '' || rel === r.rel || rel.startsWith(`${r.rel}/`);
    for (const rel of this.asked.working) if (under(rel)) return true;
    for (const rel of this.versions.keys()) if (under(rel) && !(await this.versionThere(rel))) return true;
    return false;
  }

  async refusals(): Promise<RefusedElement[]> {
    const all: RefusedElement[] = [];
    for (const r of this.refused.values()) {
      await this.breathe();
      all.push({ side: r.side, rel: r.rel, cause: r.cause, directory: r.directory, reread: r.reread !== undefined, holds: await this.holds(r) });
    }
    return all;
  }

  /* ---------------------------------------------------------------- Le nouveau dossier, puis l'ensemble */

  /** Le dossier est-il là ? Un partage qui ne répond plus arrête le changement : « absent » le ferait passer pour vide. */
  private there(side: Side, folder: string): boolean {
    try {
      if (!presentSync(folder)) return false;
      const { dev, ino } = statSync(folder, { bigint: true });
      this.answered.set(side, `${dev}:${ino}`);
      return true;
    } catch (e) {
      throw new Unreadable(side, e);
    }
  }

  /**
   * Un dossier partagé ne reçoit que les documents de l'Espace de travail : il est vide, ou ne contient que des éléments connus (dossiers
   * des documents et des modèles, dossier réservé aux fichiers du projet), comme celui qu'un autre poste a déjà rempli. Un nom de forme
   * identifiant ne peut être que celui d'un document, si c'est un vrai dossier (jamais un fichier ni un lien) : le dossier d'un document
   * d'un autre poste est connu sans que cet Espace le connaisse (F2).
   */
  private foreign(): string[] {
    if (!this.there('new', this.to)) return [];
    const known = new Set(['modeles', PROJECT_FILES_DIR, ...this.asked.known]);
    try {
      return readdirSync(this.to).filter((name) => !isTemporary(name) && !known.has(name) && !(UUID_PATTERN.test(name) && lstatSync(join(this.to, name)).isDirectory()));
    } catch (e) {
      throw new Unreadable('new', e);
    }
  }

  async run(): Promise<DocumentsCopy> {
    try {
      return await this.change();
    } catch (e) {
      if (e instanceof Stopped || isSilent(e)) {
        this.stillThere('old');
        this.stillThere('new');
      }
      throw e;
    }
  }

  private async change(): Promise<DocumentsCopy> {
    const { home } = this.asked;
    const same = this.from === this.to;
    let copied = 0;
    let alreadyThere = 0;
    if (!same) {
      const foreign = home ? [] : this.foreign();
      if (foreign.length > 0) return { foreign };
      const there = await this.list();
      this.answersForAll(there);
      const files = new Set([...there, ...this.lent]);
      for (const rel of this.asked.lent?.unread ?? []) if (!files.has(rel)) this.refuse('old', rel, 'unreadable', false);
      const plan = await this.plan([...files]);
      if (plan.conflicts.length > 0) return { conflicts: plan.conflicts };
      alreadyThere = plan.alreadyThere;
      // Retour dans l'Espace : la racine seule est créée si elle manque, sans contrôle ; rien d'autre n'est créé en bloc.
      if (home && plan.todo.length > 0) await mkdir(this.to, { recursive: true });
      // Déjà vu : c'est toujours lui, sinon le plan ne vaut plus. Sinon il vient d'être créé, ou le sera.
      if (this.answered.has('new')) this.stillThere('new');
      else this.there('new', this.to);
      copied = (await this.copy(plan.todo)) + (await this.settle());
    }
    const lacking = home && !same ? await this.lacking() : { absent: await this.missing(), altered: 0 };
    const refused = await this.refusals();
    // Un lecteur retiré rend « absent » pour chaque fichier : ce relevé ne vaut que si les deux dossiers sont encore là.
    this.stillThere('old');
    this.stillThere('new');
    return { copied, alreadyThere, ...lacking, refused };
  }
}

export async function copyDocuments(asked: CopyDocuments, tick: Tick): Promise<CopiedDocuments> {
  const copy = new FolderCopy(asked, tick);
  const outcome = await copy.run().catch((e: unknown): DocumentsCopy => {
    if (e instanceof Unreadable) return { unreadable: e.side, silent: e.silent };
    if (e instanceof Stopped) return { stopped: { rel: e.rel, what: e.what, code: e.code } };
    throw e;
  });
  return { ...outcome, mounts: [...copy.mounts.values()] };
}

/** Les deux chemins désignent le même fichier ordinaire (même volume, même numéro non nul), relevés sans suivre de lien. */
function sameNode(a: string, b: string): boolean {
  try {
    const sa = lstatSync(a, { bigint: true, throwIfNoEntry: false });
    const sb = lstatSync(b, { bigint: true, throwIfNoEntry: false });
    return sa !== undefined && sb !== undefined && sa.isFile() && sb.isFile() && sa.ino !== 0n && sa.ino === sb.ino && sa.dev === sb.dev;
  } catch {
    return false;
  }
}

