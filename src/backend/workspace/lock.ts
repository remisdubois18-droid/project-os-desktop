/**
 * Exclusion d'ouverture : publication atomique d'un répertoire déjà rempli, propriétaire
 * identifié par un nonce. Un retrait ne vise que ce nonce puis un rmdir NON récursif :
 * un ancien handle ne peut jamais enlever le verrou du propriétaire suivant.
 * Les anciens verrous fichiers restent lisibles mais ne sont jamais repris automatiquement :
 * un ancien binaire peut encore les remplacer sans protocole de génération. Sous Windows, le
 * renommage remplace un fichier : refus explicite et réserve dans `refuseFileReplacement`.
 */
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, constants, fstatSync, fsyncSync, linkSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { hostname, uptime } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { logTech, systemCodeOf } from '../app/tech-log';
import { syncDirectory } from '../util/files';
import { DB_FILE } from './layout';

export interface LockInfo {
  pid: number;
  /**
   * Poste qui tient le verrou. FDP-15 (audit du 21/12/2026, choix du propriétaire) : identifiant tiré au hasard et gardé sur le poste,
   * jamais montré ; un verrou d'une version antérieure y porte le nom de l'ordinateur (encore reconnu comme « ce poste »).
   */
  host: string;
  since: string;
  appVersion: string;
  user?: string;
  /** FDP-15 : `user` est le nom du compte du système (vrai), et non celui du profil (verrou d'une version antérieure). */
  account?: boolean;
  /** Présent depuis le protocole de publication atomique (audit ARCH-003). */
  nonce?: string;
  /**
   * DATA-N02 : `os.uptime()` (secondes, compte la veille sous Windows et Linux) au moment du verrou. Il ne fait que croître
   * pendant une session du système et ne dépend pas de l'heure du poste : un uptime actuel plus petit prouve un redémarrage.
   */
  uptimeAt?: number;
  /** DATA-N02, Linux : identifiant du démarrage du système (/proc/sys/kernel/random/boot_id), indépendant de l'heure. */
  bootId?: string;
  /** DATA-N02, Linux : heure de lancement du processus (champ 22 de /proc/<pid>/stat), pour ne pas confondre un numéro réattribué. */
  procStart?: string;
  /**
   * D-840 : verrou publié dont le contenu ne se lit plus (fichier vide après une coupure de courant). Jamais écrit : seulement ses
   * octets, gardés pour le remettre tel quel ; `host` vaut alors `DAMAGED_LOCK_HOST` et `since` le nom unique du verrou.
   */
  damagedContent?: Buffer;
}
/** D-840 : tient lieu de poste dans la description d'un verrou illisible, dont on ne sait pas qui l'a posé. */
export const DAMAGED_LOCK_HOST = 'verrou-illisible';
export interface LockTakeOver { host: string; since: string }

/** Linux : identifiant du démarrage en cours, sinon `null`. */
function currentBootId(): string | null {
  if (process.platform !== 'linux') return null;
  try { return readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim() || null; } catch { return null; }
}

/** Linux : heure de lancement d'un processus en tops d'horloge depuis le démarrage, sinon `null` (autre système, absent). */
function processStartOf(pid: number): string | null {
  if (process.platform !== 'linux') return null;
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
    return stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19] ?? null;
  } catch {
    return null;
  }
}

/** Linux : le processus qui a posé ce verrou tourne encore (même numéro, même heure de lancement). */
function provenAlive(info: LockInfo): boolean {
  return info.procStart !== undefined && processStartOf(info.pid) === info.procStart;
}

/**
 * Verrou du même poste dont le numéro de processus est vivant : vient-il pourtant d'une session du système finie ? Seuls
 * des repères qui ne dépendent pas de l'heure du poste comptent (une remise à l'heure ne doit jamais libérer un verrou
 * vivant) : autre identifiant de démarrage (Linux), uptime actuel plus petit que celui du verrou (redémarrage certain),
 * ou (Linux) processus de ce numéro qui n'est pas celui qui l'a posé. Un processus prouvé vivant n'est jamais concerné.
 * Sans preuve (ancien verrou, Windows démarré depuis plus longtemps que l'ancienne session), la reprise reste à confirmer.
 */
function fromEndedSession(info: LockInfo): boolean {
  if (provenAlive(info)) return false;
  const bootId = currentBootId();
  if (info.bootId && bootId !== null && bootId !== info.bootId) return true;
  if (typeof info.uptimeAt === 'number' && uptime() + 1 < info.uptimeAt) return true;
  if (info.procStart) {
    const now = processStartOf(info.pid);
    if (now !== null && now !== info.procStart) return true;
  }
  return false;
}

function processAlive(pid: number): boolean {
  try { process.kill(pid, 0); }
  catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; }
  return !zombie(pid);
}
/**
 * Processus terminé mais pas encore ramassé (Linux, état « Z ») : le signal 0 le dit vivant. Depuis US-017 (D-331), le
 * verrou est tenu par le processus de la partie locale ; quand l'application est tuée, il reste un instant à l'état de
 * zombie, rattaché à un autre parent qui le ramasse plus tard : son verrou est bien périmé.
 */
function zombie(pid: number): boolean {
  if (process.platform !== 'linux') return false;
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
    return stat.slice(stat.lastIndexOf(')') + 2).startsWith('Z');
  } catch {
    return false;
  }
}
const codeOf = (e: unknown) => (e as NodeJS.ErrnoException).code;

/**
 * Écrit un fichier neuf et attend qu'il soit sur le disque (D-840) : renommé sans cette attente, il peut se retrouver vide après une
 * coupure de courant. Un système de fichiers qui ne sait pas attendre (certains partages) garde le comportement d'avant.
 */
function writeNewDurable(path: string, content: string | Buffer): void {
  const fd = openSync(path, 'wx', 0o600);
  try {
    writeFileSync(fd, content);
    try { fsyncSync(fd); } catch { /* attente refusée par ce système de fichiers : le contenu est écrit, sans cette garantie */ }
  } finally {
    closeSync(fd);
  }
}

/** FDP-15 : fichier de l'identifiant de ce poste, dans le dossier des réglages du poste (jamais dans l'espace). */
export const STATION_ID_FILE = 'station-id.json';

/** Secret du poste : 36 signes d'un identifiant tiré au hasard. */
const SECRET = /^[a-f0-9-]{36}$/;

function readSecret(file: string): { secret: string | null; damaged: boolean } {
  try {
    const id = (JSON.parse(readFileSync(file, 'utf8')) as { id?: unknown }).id;
    return typeof id === 'string' && SECRET.test(id) ? { secret: id, damaged: false } : { secret: null, damaged: true };
  } catch (e) {
    return { secret: null, damaged: codeOf(e) !== 'ENOENT' };
  }
}

/**
 * Identifiant de ce poste pour les verrous d'espace (FDP-15, choix du propriétaire du 21/12/2026), jamais montré : empreinte
 * d'un secret tiré au hasard une fois (gardé dans le dossier des réglages du poste) ET du nom de l'ordinateur. Relecture du
 * 21/12 : le dossier des réglages suit le compte (profil itinérant, dossiers redirigés) ; le secret seul donnerait le même
 * identifiant sur deux ordinateurs du même agent, et le verrou vivant de l'un serait repris sans question par l'autre.
 * L'empreinte change avec l'ordinateur ; elle ne permet pas de retrouver son nom, qui n'est écrit nulle part.
 * Création sûre : fichier temporaire publié sans remplacer (un processus concurrent qui gagne : son secret est relu). Fichier
 * abîmé : remplacé, signalé au journal technique. Impossible à écrire : un secret pour ce lancement seulement (après un arrêt
 * brutal, la reprise demandera alors une confirmation, comme pour un autre poste).
 */
export function stationIdIn(settingsDir: string, computer: string = hostname()): string {
  const file = join(settingsDir, STATION_ID_FILE);
  let { secret, damaged } = readSecret(file);
  if (!secret) {
    const fresh = randomUUID();
    const temp = `${file}.${fresh}.tmp`;
    try {
      mkdirSync(settingsDir, { recursive: true, mode: 0o700 });
      writeNewDurable(temp, JSON.stringify({ id: fresh }));
      if (damaged) {
        logTech({ code: 'STATION_ID_DAMAGED' });
        renameSync(temp, file);
      } else {
        try {
          linkSync(temp, file); // jamais par-dessus un secret écrit entre-temps par un autre processus
          unlinkSync(temp);
        } catch (e) {
          if (codeOf(e) === 'EEXIST') unlinkSync(temp);
          // Système de fichiers sans liens physiques (certains partages) : renommage si rien n'a été écrit entre-temps.
          else if (readSecret(file).secret === null) renameSync(temp, file);
          else unlinkSync(temp);
        }
      }
      syncDirectory(settingsDir);
      secret = readSecret(file).secret ?? fresh;
    } catch (e) {
      try { unlinkSync(temp); } catch { /* déjà parti */ }
      logTech({ code: 'STATION_ID_UNSAVED', systemCode: systemCodeOf(e) });
      secret = fresh;
    }
  }
  return `poste-${createHash('sha256').update(`${secret}\n${computer.toLowerCase()}`).digest('hex').slice(0, 32)}`;
}
const incomplete = () => new PosError('WORKSPACE_LOCKED', 'Le verrou de cet Espace de travail est incomplet ou illisible. Il peut être en cours de publication : aucune reprise automatique n’a été faite. Fermez les autres instances avant de faire examiner ce verrou.');

const TOKEN = /^[a-f0-9-]{36}\.json$/;
/** Fichiers que Windows, macOS ou Linux posent d'eux-mêmes dans un dossier affiché (D-1404) : ils ne disent rien du verrou, et se refont seuls. */
const SYSTEM_FILE = /^(desktop\.ini|(eh)?thumbs\.db|\.ds_store|\.directory|\._.*)$/i;
/** Autre fichier, posé par une personne ou un logiciel : jamais retiré d'ici, mais nommé, avec quoi faire. */
const strange = (names: readonly string[]) =>
  new PosError('WORKSPACE_LOCKED', `Le dossier « .project-os.lock » de cet Espace de travail contient ${names.length > 1 ? 'des fichiers qui ne viennent pas' : 'un fichier qui ne vient pas'} de Project OS (${names.slice(0, 3).map((n) => `« ${n} »`).join(', ')}${names.length > 3 ? '…' : ''}) et ne peut pas être refait. Fermez Project OS sur tous les ordinateurs, sortez ${names.length > 1 ? 'ces fichiers' : 'ce fichier'} de ce dossier, puis recommencez.`, { strangers: names.length });

/** Retire du dossier d'un verrou qui n'a plus de propriétaire ce que le système y a posé : un dossier non vide ne se remplace pas. */
function clearSystemFiles(path: string): void {
  try {
    for (const name of readdirSync(path)) if (SYSTEM_FILE.test(name)) unlinkSync(join(path, name));
  } catch {
    /* tenu par le système : le dossier reste, la suite le dit */
  }
}

/** Lit un fichier ordinaire, jamais à travers un lien : le fichier contrôlé est celui qui est ouvert, puis celui qui porte encore ce nom. */
function readPlainFile(file: string): Buffer {
  const fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const opened = fstatSync(fd, { bigint: true });
    const named = lstatSync(file, { bigint: true });
    if (!opened.isFile() || !named.isFile() || opened.ino !== named.ino) throw incomplete();
    return readFileSync(fd);
  } finally {
    closeSync(fd);
  }
}

/** `strangers` : fichiers à côté de la marque, qui empêcheraient de refaire le dossier. */
function readOwner(path: string): { info: LockInfo; token: string | null; strangers: string[] } | null {
  try {
    const st = lstatSync(path);
    if (st.isSymbolicLink()) throw incomplete();
    const names = st.isDirectory() ? readdirSync(path).filter((n) => !SYSTEM_FILE.test(n)) : null;
    // Un dossier vide ne provient que d'une libération interrompue ; ne jamais le
    // supprimer ici : la publication atomique peut le remplacer sans course de retrait.
    if (names?.length === 0) return null;
    const tokens = names?.filter((n) => TOKEN.test(n)) ?? [];
    const strangers = names?.filter((n) => !TOKEN.test(n)) ?? [];
    if (names && tokens.length !== 1) throw tokens.length === 0 ? strange(strangers) : incomplete();
    const token = tokens[0] ?? null;
    const content = readPlainFile(token ? join(path, token) : path);
    let info: LockInfo;
    try {
      info = JSON.parse(content.toString('utf8')) as LockInfo;
    } catch {
      // Un verrou est publié d'un seul geste, déjà rempli : un contenu qui n'est pas du JSON a été abîmé après coup. Son nom unique
      // permet de ne retirer que lui, après confirmation. Un ancien verrou (fichier seul) n'a pas ce nom : refus, comme avant.
      if (!token) throw incomplete();
      return { info: { pid: 0, host: DAMAGED_LOCK_HOST, since: token, appVersion: '', nonce: token.slice(0, -'.json'.length), damagedContent: content }, token, strangers };
    }
    if (info === null || typeof info !== 'object' || !Number.isSafeInteger(info.pid) || info.pid <= 0 || typeof info.host !== 'string' || !info.host ||
        typeof info.since !== 'string' || !info.since || typeof info.appVersion !== 'string' ||
        (info.user !== undefined && typeof info.user !== 'string') || (info.account !== undefined && typeof info.account !== 'boolean') || (token && `${info.nonce}.json` !== token) ||
        (info.uptimeAt !== undefined && !Number.isFinite(info.uptimeAt)) || (info.bootId !== undefined && typeof info.bootId !== 'string') || (info.procStart !== undefined && typeof info.procStart !== 'string')) throw incomplete();
    return { info, token, strangers };
  } catch (e) {
    if (codeOf(e) === 'ENOENT') return null;
    if (PosError.is(e)) throw e;
    throw incomplete();
  }
}

/**
 * Windows : libuv renomme par `MoveFileExW(MOVEFILE_REPLACE_EXISTING)`, qui REMPLACE un fichier ordinaire par un
 * répertoire là où `rename(2)` répond ENOTDIR. Déduit du code de libuv 1.52.1 (`fs__rename`, Node 24.21) et des échecs
 * observés sur windows-2022 (2026-10-15 : `acquire` rendait un verrou au lieu de refuser un verrou fichier ancien ou
 * illisible, ce qui suppose un renommage réussi par-dessus le fichier) ; le remplacement lui-même n'a pas été observé
 * directement. Le refus d'écraser un verrou fichier — ancienne version, verrou illisible — ne vient donc plus du
 * système : il est contrôlé ici, juste avant chaque renommage, et rendu sous la forme ENOTDIR que la suite traite déjà
 * (lecture du propriétaire, refus). Contrôle gardé sur toutes les plates-formes (un seul chemin de code ; redondant sous
 * POSIX, où le noyau reste l'arbitre atomique). Limite connue : sous Windows, un ancien binaire qui créerait son
 * fichier (`wx`) entre ce contrôle et le renommage serait encore écrasé (Node n'offre pas de renommage de répertoire
 * sans remplacement) ; seule la cohabitation avec un ancien binaire en marche y est exposée, et l'exclusion face aux
 * anciennes versions n'y est garantie qu'au mieux (docs/chantiers/CORR-DATA.md, ARCH-003).
 */
function refuseFileReplacement(path: string): void {
  try {
    if (lstatSync(path).isDirectory()) return;
  } catch (e) {
    if (codeOf(e) === 'ENOENT') return;
    throw e;
  }
  throw Object.assign(new Error(`ENOTDIR: un fichier occupe déjà le chemin du verrou, ${path}`), { code: 'ENOTDIR' });
}

/** Retire seulement la génération nommée. Un successeur contient un AUTRE fichier. */
function retire(path: string, token: string): void {
  try { unlinkSync(join(path, token)); }
  catch (e) {
    if (!['ENOENT', 'ENOTDIR'].includes(codeOf(e) ?? '')) throw e;
  }
  clearSystemFiles(path);
  try { rmdirSync(path); }
  catch (e) { if (!['ENOENT', 'ENOTEMPTY', 'EEXIST', 'ENOTDIR'].includes(codeOf(e) ?? '')) throw e; }
}

/**
 * Jetons de verrou réellement tenus par CE processus (relecture FSE-01, point 2). Un verrou du même poste qui porte notre numéro de
 * processus mais un jeton absent d'ici n'est plus à nous (libéré, puis remis par une reprise échouée ailleurs) : il est périmé.
 */
const heldTokens = new Set<string>();
const sleepSync = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const transient = (e: unknown) => ['EPERM', 'EBUSY', 'EACCES'].includes(codeOf(e) ?? '');

export class WorkspaceLock {
  private released = false;
  /** `takenOverSameStation` : reprise confirmée d'un verrou de ce même poste (arrêt brutal, autre fenêtre), et non d'un autre poste. */
  private constructor(private readonly path: string, private readonly token: string, readonly takenOver: LockInfo | null, readonly takenOverSameStation = false) {}

  /**
   * `station` (FDP-15) : identifiant du poste écrit dans le verrou à la place du nom de l'ordinateur ; absent (essais) : le nom de
   * l'ordinateur, comme avant. `user` : nom du compte du système qui tient l'espace, montré dans le panneau de reprise.
   */
  static acquire(path: string, appVersion: string, now: string, opts: { user?: string; account?: boolean; takeOver?: LockTakeOver; station?: string } = {}): WorkspaceLock {
    const nonce = randomUUID();
    const token = `${nonce}.json`;
    const procStart = processStartOf(process.pid);
    const bootId = currentBootId();
    const info: LockInfo = {
      pid: process.pid, host: opts.station ?? hostname(), since: now, appVersion, nonce, ...(opts.user ? { user: opts.user, ...(opts.account ? { account: true } : {}) } : {}),
      uptimeAt: uptime(), ...(bootId ? { bootId } : {}), ...(procStart ? { procStart } : {}),
    };
    const prepared = `${path}.${nonce}.pending`;
    mkdirSync(prepared, { mode: 0o700 });
    let published = false;
    let takenOver: LockInfo | null = null;
    let takenOverSame = false;
    try {
      writeNewDurable(join(prepared, token), JSON.stringify(info));
      syncDirectory(prepared);
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          // POSIX et Windows refusent le remplacement d'un répertoire non vide.
          // Il n'existe donc jamais de verrou publié vide ou partiellement écrit.
          // Windows remplace en revanche un fichier : refus explicite d'abord (voir refuseFileReplacement).
          refuseFileReplacement(path);
          renameSync(prepared, path);
          published = true;
          heldTokens.add(token);
          syncDirectory(dirname(path));
          return new WorkspaceLock(path, token, takenOver, takenOverSame);
        } catch (e) {
          if (!['EEXIST', 'ENOTEMPTY', 'ENOTDIR', 'EISDIR', 'EPERM', 'EACCES'].includes(codeOf(e) ?? '')) throw e;
          const owner = readOwner(path);
          if (!owner) {
            // Windows peut refuser de remplacer un répertoire vide : rmdir est
            // sûr même si un successeur vient d'être publié (il n'est jamais vide).
            clearSystemFiles(path);
            try { rmdirSync(path); } catch (error) { if (!['ENOENT', 'ENOTEMPTY', 'EEXIST', 'ENOTDIR'].includes(codeOf(error) ?? '')) throw error; }
            continue;
          }
          const current = owner.info;
          if (owner.token === null) {
            // Aucun unlink conditionnel portable ne permet de reprendre un fichier
            // qu'un ancien binaire pourrait remplacer entre lecture et retrait.
            // Revalider son contenu juste avant unlink laisserait la même course.
            throw new PosError('WORKSPACE_LOCKED',
              'Cet Espace de travail porte un verrou d’une ancienne version. Sa reprise automatique est refusée, même après confirmation, pour éviter une ouverture simultanée. Vérifiez l’arrêt de toutes les anciennes instances sur tous les postes, conservez une copie du dossier de l’Espace de travail, puis faites retirer uniquement le fichier « .project-os.lock » avant de rouvrir.',
              { legacyLock: true, host: current.host, since: current.since, user: current.user ?? null });
          }
          if (current.damagedContent) {
            // D-840 : on ne sait pas qui l'a posé. Jamais repris d'office : la personne confirme, et la confirmation cite ce verrou-là.
            if (opts.takeOver?.host !== current.host || opts.takeOver.since !== current.since) {
              throw new PosError('WORKSPACE_LOCKED',
                opts.takeOver
                  ? 'Le verrou de l’Espace de travail a changé depuis son affichage. Rien n’a été repris.'
                  : 'La marque qui dit qui utilise cet Espace de travail est illisible, sans doute après une coupure de courant. Vérifiez que personne ne l’utilise avant de le reprendre.',
                { host: current.host, since: current.since, user: null, account: false, otherHost: false, canTakeOver: true, damaged: true, ...(opts.takeOver ? { changed: true } : {}) });
            }
            if (owner.strangers.length > 0) throw strange(owner.strangers);
            takenOver = current;
            takenOverSame = false;
            retire(path, owner.token);
            continue;
          }
          // Ce poste : son identifiant, ou (verrou d'une version antérieure) le nom de l'ordinateur (D-379 reste juste après la mise à jour).
          const otherHost = current.host !== info.host && current.host !== hostname();
          // DATA-N02 : un numéro vivant ne suffit plus, il a pu être réattribué après un redémarrage.
          // Relecture FSE-01 (point 2) : verrou à notre numéro de processus dont nous ne tenons plus le jeton (rendu par une reprise
          // échouée ailleurs après notre fermeture) : périmé, jamais « déjà ouvert par une autre fenêtre ».
          const notOursAnyMore = current.pid === process.pid && !heldTokens.has(owner.token);
          const stale = !otherHost && (!processAlive(current.pid) || fromEndedSession(current) || notOursAnyMore);
          // Même poste, doute : reprise permise après confirmation, sauf si le verrou est celui de ce processus même ou si
          // (Linux) le processus qui l'a posé tourne encore, reconnu par son heure de lancement.
          const canTakeOver = otherHost || (current.pid !== process.pid && !provenAlive(current));
          const confirmed = canTakeOver && opts.takeOver?.host === current.host && opts.takeOver.since === current.since;
          if (!stale && !confirmed) {
            // FDP-15 : le poste n'est jamais nommé (identifiant interne) ; le compte qui tient l'espace l'est.
            const by = current.user ? (current.account ? ` par le compte « ${current.user} »` : ` par « ${current.user} »`) : '';
            throw new PosError('WORKSPACE_LOCKED', opts.takeOver && canTakeOver
              ? otherHost
                ? `Le verrou de l’Espace de travail a changé depuis son affichage : il est maintenant posé sur un autre poste,${by}. Rien n’a été repris.`
                : 'Le verrou de l’Espace de travail a changé depuis son affichage. Rien n’a été repris.'
              : !otherHost
                ? 'Cet Espace de travail est déjà ouvert par une autre fenêtre ou instance du logiciel.'
                : `Cet Espace de travail est ouvert sur un autre poste${by}.`,
            { host: current.host, since: current.since, user: current.user ?? null, account: current.account === true, otherHost, canTakeOver, ...(opts.takeOver && canTakeOver ? { changed: true } : {}) });
          }
          if (owner.strangers.length > 0) throw strange(owner.strangers);
          if (confirmed) {
            takenOver = current;
            takenOverSame = !otherHost;
          }
          retire(path, owner.token);
        }
      }
      let left: string[] = [];
      try { left = readdirSync(path); } catch { /* la raison reste inconnue */ }
      if (left.length > 0 && !left.some((n) => TOKEN.test(n))) throw strange(left);
      throw new PosError('WORKSPACE_LOCKED', 'Impossible de verrouiller l’Espace de travail.');
    } finally {
      // Sans publication, une erreur est déjà en cours : le rangement du dossier préparé (nom unique) se fait au mieux et
      // ne la remplace jamais (ARCH-N01, règle no-unsafe-finally : l'ancien « throw » ici masquait le refus d'origine).
      if (!published) {
        try { unlinkSync(join(prepared, token)); } catch { /* déjà absent ou illisible : rmdir dira la suite */ }
        try { rmdirSync(prepared); } catch (e) {
          // Dossier préparé laissé en place : sans effet sur le verrou publié, mais signalé au journal technique du poste
          // (code système seulement : ni chemin ni nom). Ne lève jamais, l'erreur d'origine reste celle de l'appelant.
          logTech({ code: 'LOCK_PENDING_LEFT', systemCode: systemCodeOf(e) });
        }
      }
    }
  }

  /** V-09 : reprise constatée. Reste vrai jusqu'à la fermeture, sauf si notre jeton est remis (reprise échouée ailleurs). */
  private evicted = false;

  /**
   * RCD-02 et FSE-01 (audit du 21/12/2026) : ce processus tient-il encore le verrou ? Son jeton (nom unique) doit être
   * toujours présent dans le dossier du verrou ; une reprise confirmée sur un autre poste l'a retiré. Coût : un `lstat`.
   *
   * V-09 : l'autre poste a pu reprendre, travailler puis fermer entre deux écritures d'ici. Il ne reste alors aucun verrou à
   * lire, et ce poste est pourtant évincé : ce qu'il tient en mémoire a vieilli, et il écrirait sans verrou. Deux preuves
   * valent donc éviction : un autre jeton, ou plus aucun verrou dans un espace qui, lui, répond (`lockRemoved`). Tout le reste
   * (lecteur réseau coupé, qui répond ENOENT sous Windows, partage lent, erreur passagère) ne change pas la conclusion
   * d'avant : personne n'est évincé par une coupure, et un poste évincé ne redevient pas propriétaire par une coupure.
   */
  stillOwned(): boolean {
    if (this.released) return false;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        lstatSync(join(this.path, this.token));
        this.evicted = false;
        return true;
      } catch (e) {
        if (!['ENOENT', 'ENOTDIR'].includes(codeOf(e) ?? '')) break;
      }
      const removed = this.lockRemoved();
      if (removed === 'relire') continue;
      if (removed) this.evicted = true;
      break;
    }
    return !this.evicted;
  }

  /**
   * Jeton absent : le verrou a-t-il été retiré à coup sûr ? `false` : rien de certain (espace injoignable). `relire` : le
   * verrou est de nouveau visible, la réponse précédente datait d'une coupure ou d'un échange en cours.
   */
  private lockRemoved(): boolean | 'relire' {
    try {
      const names = readdirSync(this.path);
      return names.includes(this.token) ? 'relire' : true;
    } catch (e) {
      if (codeOf(e) !== 'ENOENT') return false;
    }
    // Plus de dossier de verrou : certain seulement si le dossier de l'espace se lit et montre sa base. Un lecteur coupé ne se lit
    // pas ; un point de montage vide ne montre pas la base.
    try {
      const names = readdirSync(dirname(this.path));
      if (names.includes(basename(this.path))) return 'relire';
      return names.includes(DB_FILE);
    } catch {
      return false;
    }
  }

  /**
   * FSE-01 : l'ouverture qui a repris le verrou d'un autre poste échoue ensuite (mot de passe, base, mise à jour annulée).
   * Au lieu de libérer (ce qui laissait l'espace sans verrou alors que l'autre poste l'utilise peut-être encore), le
   * verrou de l'autre poste est remis tel qu'il était : même jeton, même contenu. Son propriétaire le retrouve et pourra
   * le libérer normalement. Le dossier du verrou n'est jamais vide pendant l'échange : le jeton d'origine est écrit à côté
   * du nôtre, puis le nôtre est retiré (pendant cet instant, une autre ouverture lit un verrou « incomplet » et refuse).
   * Sans reprise, ou si la remise est impossible : libération ordinaire. Rend vrai si le verrou d'origine est remis.
   */
  restoreTakenOver(): boolean {
    if (this.released) return false;
    const previous = this.takenOver;
    if (!previous?.nonce || `${previous.nonce}.json` === this.token) {
      this.release();
      return false;
    }
    // Erreur passagère (antivirus sous Windows) : jusqu'à 8 nouveaux essais, comme les renommages (RCD-07).
    for (let attempt = 0; ; attempt++) {
      try {
        writeNewDurable(join(this.path, `${previous.nonce}.json`), previous.damagedContent ?? JSON.stringify(previous));
        break;
      } catch (e) {
        if (attempt < 8 && transient(e)) {
          sleepSync(50 * (attempt + 1));
          continue;
        }
        logTech({ code: 'LOCK_RESTORE_FAILED', systemCode: systemCodeOf(e) });
        this.release();
        return false;
      }
    }
    try {
      unlinkSync(join(this.path, this.token));
    } catch (e) {
      if (!['ENOENT', 'ENOTDIR'].includes(codeOf(e) ?? '')) {
        // Notre jeton ne part pas : le verrou reste « incomplet » (deux jetons), aucune ouverture ne passera sans examen.
        logTech({ code: 'LOCK_RESTORE_FAILED', systemCode: systemCodeOf(e) });
      }
    }
    this.released = true;
    heldTokens.delete(this.token);
    return true;
  }

  release(): void {
    if (this.released) return;
    retire(this.path, this.token);
    this.released = true;
    heldTokens.delete(this.token);
  }
}
