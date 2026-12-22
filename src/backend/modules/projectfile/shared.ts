/**
 * Dossier réservé aux fichiers du projet dans le dossier partagé (F2, UC-42 partiel) : `projets-partages`, à la racine du
 * Dossier des documents de ce poste. Le chemin est **toujours dérivé** du réglage du poste (jamais saisi, jamais construit par
 * un écran) ; le dossier réservé n'est jamais un lien ni un fichier. Aucune écriture ici pour l'état : `inspectReserved` lit,
 * et relève l'identité du dossier réservé que la liste recoupe après sa lecture (`reservedChanged`, D229-DOSSIER-RESERVE).
 */
import { chmodSync, mkdirSync, rmdirSync, type BigIntStats } from 'node:fs';
import { lstat, realpath, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { ProjectFileDeposited } from '../../../core/contracts/api/projectfile';
import type { Actor } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { LIST_MAX_ENTRIES, PROJECT_FILES_DIR, PROJECT_FILE_EXTENSION, PROJECT_FILE_PHRASES, type ProjectFileLimits } from '../../../core/contracts/project-file';
import { fsErrorMessage } from '../../../core/backup/errors';
import { isProgramFile } from '../../../core/documents/program-files';
import { isListableName, projectFileName } from '../../../core/domain/project-file';
import type { Db } from '../../db/sqlite';
import { isWithinDirectory } from '../../util/paths';
import { documentsFolderOf } from '../../workspace/integrity';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule } from '../types';
import { probeFolder } from '../documents/folder';
import { listProjectFiles } from './list';
import { readProjectFile, readProjectFileHeader } from './read';
import { makeJudge } from './judge';
import { signingFor } from './signature';
import type { SecretStore } from '../../app/secrets';
import { canResume } from '../../../core/domain/project-signature';
import { fabricateProjectFile, refusal, type Fabricated, type RelayOfferInput } from './service';
import { writeNewFile } from './write';
import { openRelayOf } from './relay';
import { newId } from '../../../core/domain/ids';
import { relayFileName } from '../../../core/domain/project-relay';
import { NODE_PLACE_READS, placeVerdict, type PlaceStat, type PlaceVerdict } from '../../util/place';
import { MOUNT_ADVICE, MOUNT_LABEL_SHARED, mountPermitted } from '../../workspace/mount-port';

export const reservedPathOf = (folder: string): string => join(folder, PROJECT_FILES_DIR);

export type ReservedState =
  /** Aucun Dossier des documents réglé sur ce poste. */
  | { kind: 'none' }
  /** Le dossier partagé ou son dossier réservé ne peut pas être lu (introuvable, pas un dossier, lien, droits). */
  | { kind: 'unreachable'; folder: string; path: string; message: string }
  /** Dossier partagé joignable, dossier réservé pas encore créé. */
  | { kind: 'absent'; folder: string; path: string }
  /** Dossier réservé ordinaire, avec son identité relevée au contrôle (recoupée par `reservedChanged` après la lecture). */
  | { kind: 'ready'; folder: string; path: string; identity: ReservedIdentity };

/**
 * Identité du dossier réservé, relevée sans suivre de lien (`lstat` en `bigint` : le numéro de fichier de Windows, sur 64
 * bits, est exact ; en nombre, il serait arrondi au-delà de 2^53). `real` : chemin réel, relevé seulement quand le volume ne
 * donne pas de numéro (`ino` à 0), `null` sinon ou s'il n'a pas pu être relevé.
 */
export interface ReservedIdentity {
  dev: bigint;
  ino: bigint;
  birthtimeNs: bigint;
  real: string | null;
}

/** Relevés du dossier réservé : ceux de Node pour le produit ; un essai les remplace (paramètre) pour jouer un volume particulier. */
export interface ReservedIo {
  lstat(path: string): Promise<BigIntStats>;
  realpath(path: string): Promise<string>;
  /** Chemin réel pour le contrôle de place (`atItsPlace`) ; absent : `realpath` de Node. */
  placeOf?(path: string): Promise<string>;
  /** Plate-forme pour la comparaison des chemins (casse) ; absente : celle du processus. */
  platform?: NodeJS.Platform;
  /**
   * Relevé du dossier partagé en suivant les liens (le volume du parent du dossier réservé, D233-DISQUE-SANS-LETTRE) ; absent :
   * `NODE_PLACE_READS.stat` de `util/place.ts` (une seule définition du relevé du volume, comparé en `bigint`).
   */
  parentStat?(path: string): PlaceStat;
}
/**
 * Relevés par défaut du dossier réservé. Exporté et modifiable pour les essais seulement (réglage d'essai, sur le modèle de
 * `COPY_PLACE` : un paramètre, jamais une variable d'environnement) : le dépôt et le chemin du dispatcher prennent cet objet.
 */
export const RESERVED_IO: ReservedIo = { lstat: (path) => lstat(path, { bigint: true }), realpath: (path) => realpath(path) };

const identityOf = async (path: string, st: BigIntStats, io: ReservedIo): Promise<ReservedIdentity> => ({
  dev: st.dev,
  ino: st.ino,
  birthtimeNs: st.birthtimeNs,
  real: st.ino === 0n ? await io.realpath(path).catch(() => null) : null,
});

/**
 * Le dossier réservé est-il resté le même entre le contrôle (`a`) et le relevé d'après la lecture (`b`) ? Règle, choisie pour
 * ne jamais dire « injoignable » un dossier sain (le contenu du dossier et ses dates de modification peuvent changer, un dépôt
 * peut arriver pendant la lecture) :
 * - même volume (`dev`), toujours ;
 * - numéro de fichier (`ino`) non nul aux deux relevés : le même numéro. Sous Windows, Node donne le numéro de fichier du
 *   volume (64 bits) : il reste celui du dossier tant qu'il existe (NTFS) ; sur FAT32 et exFAT, Windows le tire de la place
 *   de l'entrée dans le dossier parent, stable tant que le dossier n'est ni renommé ni déplacé (hypothèse non éprouvée ici) ;
 * - numéro nul à l'un des relevés (volume qui n'en donne pas, certains partages réseau) : même date de création et, si le
 *   chemin réel a pu être relevé les deux fois, même chemin réel. Un chemin réel qui ne se relève pas (refus du volume) n'est
 *   pas comparé. La date de création d'un dossier ne change pas : sous Windows, Node la prend toujours du volume ; là où un
 *   volume n'en a pas, Node montre 0 (stable) ou `ctime` (documentation de Node, « Stat time values »).
 * Limites dites, sur un volume sans numéro seulement : un dossier neuf posé à la même place avec la même date de création
 * (recopiée, ou reprise par le système quand un nom est réutilisé aussitôt après son retrait) passe ; et si ce volume n'a pas
 * non plus de date de création et que Node y montre `ctime` (aucun cas connu : sous Windows la date vient du volume, sous
 * Linux et macOS le numéro n'est en pratique jamais nul), un dépôt pendant la lecture ferait dire le dossier injoignable,
 * ce que le message dit de réessayer. Autre limite dite (revue, R4) : sur un volume dont le numéro n'est pas persistant (FAT et
 * exFAT sous Linux quand l'entrée sort du cache, certains montages FUSE comme rclone ou WinFsp), le numéro peut changer entre
 * les deux relevés : refus passager « injoignable », que le message dit de réessayer.
 */
export function sameReserved(a: ReservedIdentity, b: ReservedIdentity): boolean {
  if (a.dev !== b.dev) return false;
  if (a.ino !== 0n && b.ino !== 0n) return a.ino === b.ino;
  if (a.birthtimeNs !== b.birthtimeNs) return false;
  return a.real === null || b.real === null || a.real === b.real;
}

const down = (folder: string, why: string): string => `Le dossier partagé « ${folder} » est injoignable : ${why}`;

/**
 * Verdict de place du dossier réservé (revue de D229-DOSSIER-RESERVE, R1 ; D233-DISQUE-SANS-LETTRE) : règle à deux signes de
 * `util/place.ts` (`placeVerdict`). Sous Windows, une jonction dont la cible n'est pas de la forme « lettre de lecteur »
 * (`\\??\\Volume{…}\\…`, `\\??\\GLOBALROOT\\…`) n'est pas vue comme un lien : `lstat` de Node la suit et rend un dossier.
 * - chemin réel lisible : celui du dossier partagé suivi du nom attendu (à la casse près sous Windows et macOS) ; sinon `elsewhere`,
 *   refus dur, jamais levable ;
 * - chemin réel illisible **et** volume différent de celui du dossier partagé : `unletteredMount` (refus que la personne peut lever,
 *   sur ce poste) ; chemin illisible sur le même volume : `here` (jamais un faux « injoignable » ; le recoupement d'identité
 *   après la lecture reste). Le dossier partagé lui-même (la racine choisie par la personne) n'est jamais contrôlé.
 */
async function reservedVerdict(folder: string, path: string, st: BigIntStats, io: ReservedIo): Promise<PlaceVerdict> {
  const place = io.placeOf ?? ((p: string) => realpath(p));
  let expected: string | null = null;
  let actual: string | null = null;
  try {
    expected = join(await place(folder), PROJECT_FILES_DIR);
  } catch {
    expected = null;
  }
  try {
    actual = await place(path);
  } catch {
    actual = null;
  }
  let parentDev: bigint | null = null;
  try {
    parentDev = (io.parentStat ?? NODE_PLACE_READS.stat)(folder).dev;
  } catch {
    parentDev = null;
  }
  return placeVerdict({ parentDev, dev: st.dev, expected, actual, platform: io.platform ?? process.platform, reached: path });
}

/** Texte de l'état « injoignable » pour un dossier réservé qui est un disque monté sans lettre (partage de projets, pour tous les comptes). */
const unletteredText = (folder: string): string =>
  down(folder, `« ${PROJECT_FILES_DIR} » est un disque monté sans lettre de lecteur (ou un lien vers un tel disque) ; Project OS ne peut pas vérifier où il mène et ne le lit pas. ${MOUNT_ADVICE}.`);

/**
 * Pour `app/mount-permits.ts` (autoriser) : le dossier réservé est-il un disque monté sans lettre (verdict `unletteredMount`) ?
 * Rend son volume et son numéro (`bigint`) et son libellé, sinon `null` (aucun dossier réglé, absent, lien, fichier, dossier ordinaire
 * ou qui mène ailleurs). Ne crée rien.
 */
export async function reservedMountCandidate(db: Db, io: ReservedIo = RESERVED_IO): Promise<{ dev: bigint; ino: bigint; label: string } | null> {
  const folder = documentsFolderOf(db);
  if (folder === null) return null;
  const path = reservedPathOf(folder);
  try {
    if (!(await stat(folder)).isDirectory()) return null;
    const st = await io.lstat(path);
    if (!st.isDirectory() || (await reservedVerdict(folder, path, st, io)) !== 'unletteredMount') return null;
    return { dev: st.dev, ino: st.ino, label: MOUNT_LABEL_SHARED };
  } catch {
    return null;
  }
}

/** Relève l'état du dossier partagé et du dossier réservé sans rien écrire (ni témoin, ni dossier). */
export async function inspectReserved(db: Db, io: ReservedIo = RESERVED_IO): Promise<ReservedState> {
  const folder = documentsFolderOf(db);
  if (folder === null) return { kind: 'none' };
  const path = reservedPathOf(folder);
  try {
    if (!(await stat(folder)).isDirectory()) return { kind: 'unreachable', folder, path, message: down(folder, 'ce n’est pas un dossier.') };
  } catch {
    return { kind: 'unreachable', folder, path, message: down(folder, 'il est introuvable (lecteur réseau déconnecté, dossier déplacé ou supprimé ?).') };
  }
  let st;
  try {
    st = await io.lstat(path);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { kind: 'absent', folder, path };
    return { kind: 'unreachable', folder, path, message: down(folder, `le dossier « ${PROJECT_FILES_DIR} » n’est pas lisible avec vos droits.`) };
  }
  const verdict = st.isDirectory() ? await reservedVerdict(folder, path, st, io) : 'elsewhere';
  if (verdict === 'elsewhere') {
    // Un lien (même vers un dossier, une jonction sous Windows) ou un fichier à cette place n'est jamais suivi ; une
    // jonction que Node suit est vue par le contrôle de place (`reservedVerdict`).
    return { kind: 'unreachable', folder, path, message: down(folder, `« ${PROJECT_FILES_DIR} » n’est pas un dossier ordinaire (c’est un lien ou un fichier) : il n’est pas lu.`) };
  }
  // Disque monté sans lettre (D233-DISQUE-SANS-LETTRE) : refus limité à ce dossier (état « injoignable », jamais une exception), levable
  // par la personne pour ce dossier, sur ce poste, tant que le dossier est celui qu'elle a autorisé (volume et numéro).
  if (verdict === 'unletteredMount' && !mountPermitted(db, { place: 'partage', path: PROJECT_FILES_DIR, dev: st.dev, ino: st.ino }, 'partage', MOUNT_LABEL_SHARED)) {
    return { kind: 'unreachable', folder, path, message: unletteredText(folder) };
  }
  // Le contrôle ne vaut qu'au moment où il est fait : son identité est gardée pour être recoupée après la lecture
  // (`reservedChanged`). Ce recoupement ne ferme pas un échange suivi d'une remise en place du même dossier pendant la lecture
  // (Node n'offre pas `openat`) : risque restant, ratifié par le propriétaire (D-226 point 7, option (a)).
  return { kind: 'ready', folder, path, identity: await identityOf(path, st, io) };
}

/**
 * Relève de nouveau le dossier réservé après la lecture (D229-DOSSIER-RESERVE) : `null` s'il est resté le même dossier
 * ordinaire (`sameReserved`), sinon le message « injoignable » à montrer à la place de la liste — remplacé par un lien ou
 * une jonction, par un fichier, par un autre dossier, déplacé ou retiré, ou plus lisible.
 */
export async function reservedChanged(state: Extract<ReservedState, { kind: 'ready' }>, io: ReservedIo = RESERVED_IO): Promise<string | null> {
  try {
    const st = await io.lstat(state.path);
    if (st.isDirectory() && sameReserved(state.identity, await identityOf(state.path, st, io))) return null;
  } catch {
    /* retiré ou illisible : pas le même */
  }
  return down(
    state.folder,
    `le dossier « ${PROJECT_FILES_DIR} » a été remplacé, déplacé ou retiré pendant la lecture, la liste n’est donc pas montrée. Réessayez dans un moment ; si cela se reproduit, demandez à qui gère le dossier partagé de vérifier ce dossier.`,
  );
}

/* ------------------------------------------------------------------ Dépôt (geste 1) ------------------------- */

/** Droits du fichier déposé : propriétaire en écriture, groupe en lecture (proposé, à ratifier ; dépend du système, sans effet sous Windows). */
export const DEPOSIT_MODE = 0o640;
const DEPOSITED_SUMMARY = 'Projet enregistré dans le dossier partagé';
const NOTHING_WRITTEN = 'Rien n’a été écrit.';
const TMP_ADVICE = 'Attendez un moment, puis réessayez ; si cela persiste, demandez à qui gère le dossier partagé de retirer le fichier de même nom qui se termine par « .project-os-tmp ».';
/** Même refus pour un don ou un retour : l'opération nommée est celle de la personne, pas « un enregistrement ». */
const inProgressRelay = (kind: 'give' | 'return') =>
  `Ce projet est déjà en train d’être ${kind === 'return' ? 'rendu' : 'donné'} ou l’opération a été interrompue : rien n’a été remplacé. ${TMP_ADVICE}`;
const IN_PROGRESS = 'Un enregistrement de ce projet est déjà en cours ou a été interrompu : rien n’a été remplacé. Attendez un moment, puis réessayez ; si cela persiste, demandez à qui gère le dossier partagé de retirer le fichier de même nom qui se termine par « .project-os-tmp ».';

/**
 * Relais demandé par un don ou un retour (F3) : l'offre de l'en-tête, le suffixe du nom et trois temps que `depositProject`
 * appelle dans l'ordre « ligne, fichier, trace ». Un don n'est jamais « inchangé » (l'identifiant de l'offre est neuf).
 */
export interface DepositRelay {
  kind: 'give' | 'return';
  relayId: string;
  offer: RelayOfferInput;
  /**
   * CAL-i : appelé à la fin des contrôles passés à `fabricateProjectFile`, avant la collecte des lignes (la copie des jours est donc dans la collecte).
   * Rend le **retour arrière**, appelé sur tout échec qui suit (fabrication refusée, ligne de relais, écriture du fichier). Facultatif.
   */
  prepare?(): () => void;
  /** Après tous les contrôles et avant l'écriture du fichier : inscrit la ligne de relais. Lève pour renoncer. */
  open(f: Fabricated): void;
  /** Le fichier n'a pas été écrit : défait ce que `open` a fait. Ne lève pas. */
  abort(): void;
  /** Le fichier est écrit sous ce nom : complète la ligne, écrit la trace. Rend les avertissements ; ne lève pas. */
  written(fileName: string, f: Fabricated): string[];
}

export interface DepositInput {
  session: WorkspaceSession;
  modules: readonly BackendModule[];
  /** Profil de l'installation : auteur du fichier et de la trace. */
  profile: Actor;
  projectId: string;
  plain?: boolean | undefined;
  relay?: DepositRelay | undefined;
  /** Coffre du poste (vue du module) : le fichier déposé est signé avec le sceau de ce poste, et le doublon est jugé avec la même signature. */
  secrets: SecretStore;
}

/** Aides internes des essais : bornes injectées et échecs simulés, jamais lus d'une variable d'environnement. */
export interface DepositInternals {
  limits?: Partial<ProjectFileLimits>;
  /** Plafond d'entrées examinées pour chercher un fichier identique. */
  maxEntries?: number;
  /** Appelé avec le chemin cible, juste avant l'écriture du temporaire (le dossier réservé existe alors). */
  beforeWrite?: (target: string) => void;
  /** Appelé avec le chemin cible, temporaire écrit, avant la publication. */
  beforePublish?: (target: string) => void;
}

const removeEmptyDir = (dir: string): void => {
  try {
    rmdirSync(dir); // refuse un dossier non vide : un fichier d'une autre personne n'est jamais retiré
  } catch {
    /* rien à retirer */
  }
};

/**
 * Dépose le fichier d'un projet dans le dossier réservé du dossier partagé : **rien n'est écrit tant que tous les contrôles ne
 * sont pas passés** (équipe, projet connu, dossier réglé, joignable et inscriptible, dossier réservé ordinaire, bornes, méthode,
 * nom). Jamais d'écrasement ; un projet déjà enregistré tel quel (relecture entière et recoupement du corps) n'écrit rien.
 */
export async function depositProject(input: DepositInput, internals: DepositInternals = {}): Promise<ProjectFileDeposited> {
  // CAL-i : ce que `prepare` a écrit (copie des jours) est rétabli sur tout échec qui suit, jamais sur un succès.
  const undo: { run: (() => void) | null } = { run: null };
  try {
    return await depositProjectInner(input, internals, undo);
  } catch (e) {
    undo.run?.();
    undo.run = null;
    throw e;
  }
}

async function depositProjectInner(input: DepositInput, internals: DepositInternals, undo: { run: (() => void) | null }): Promise<ProjectFileDeposited> {
  const { session } = input;
  let folder = '';
  const found: { state: ReservedState } = { state: { kind: 'none' } };
  // Un enregistrement ordinaire fait par un poste qui a un relais ouvert porte une offre `copy` : elle dit, à qui lira le dossier,
  // que ce poste tient le projet (et s'il le tient par une reprise sans accord). Elle ne change ni le corps ni le code de contrôle.
  const open = input.relay ? null : openRelayOf(session, input.projectId);
  const offer: RelayOfferInput | undefined = input.relay
    ? input.relay.offer
    : open
      ? { kind: 'copy', relayId: newId(), from: { id: input.profile.id, name: input.profile.name }, to: null, until: null, inReplyTo: null, takeover: open.kind === 'takeover' }
      : undefined;
  const f = await fabricateProjectFile(
    { session, modules: input.modules, profile: input.profile, projectId: input.projectId, plain: input.plain, relay: offer, signing: signingFor(input.secrets, () => session.now()) },
    internals.limits ? { limits: internals.limits } : {},
    async () => {
      const set = documentsFolderOf(session.db);
      if (set === null) throw refusal('VALIDATION', 'folder_not_set', PROJECT_FILE_PHRASES.folder_not_set);
      folder = set;
      const reason = await probeFolder(folder);
      if (reason !== null) throw refusal('VALIDATION', 'folder_unreachable', `${reason} ${NOTHING_WRITTEN}`);
      found.state = await inspectReserved(session.db);
      if (found.state.kind === 'unreachable') throw refusal('VALIDATION', 'folder_unreachable', `${found.state.message} ${NOTHING_WRITTEN}`);
      // Dernier des contrôles : la copie des jours est écrite (ou retirée) ici, avant la collecte ; son retour arrière est gardé.
      if (input.relay?.prepare) undo.run = input.relay.prepare();
    },
  );
  const state = found.state;
  const dir = reservedPathOf(folder);
  // Don et retour ont leur nom (identifiant de l'offre neuf : jamais « inchangé ») ; une copie aussi, pour ne pas se confondre avec un
  // enregistrement ordinaire du même jour. Un enregistrement sans relais ouvert garde le nom de F2.
  let name = input.relay
    ? relayFileName(input.relay.kind, f.project.name, f.header.createdAt, f.bodySha256, input.relay.relayId)
    : f.relay
      ? relayFileName('copy', f.project.name, f.header.createdAt, f.bodySha256, f.relay.relayId)
      : projectFileName(f.project.name, f.header.createdAt, f.bodySha256);
  let target = join(dir, name);
  if (!isListableName(name) || isProgramFile(name.slice(0, -'.posprojet'.length)) || isWithinDirectory(session.info.directory, target))
    throw refusal('VALIDATION', null, 'Ce nom de fichier n’est pas utilisable : le projet n’a pas été enregistré. Rien n’a été écrit.');

  const deposited = (fileName: string, size: number, unchanged: boolean, extra: string[] = []): ProjectFileDeposited => ({
    fileName,
    folderPath: dir,
    size,
    bodySha256: f.bodySha256,
    counts: f.counts,
    events: f.events,
    head: f.head,
    warnings: [...f.warnings, ...extra],
    notCarried: f.notCarried,
    unchanged,
  });

  /** Le fichier est-il de ce projet et de même corps ? Relu entier : le corps est recoupé (longueur et code de contrôle). */
  const sameAs = async (path: string): Promise<{ size: number } | null> => {
    try {
      // Un fichier qui n'est pas de ce poste ou d'une personne reconnue n'est jamais « le même » : son corps n'est même pas relu.
      const read = await readProjectFile(path, makeJudge(session, input.secrets));
      return read.header.project.id === f.project.id && read.bodySha256 === f.bodySha256 && read.header.body.bytes === f.bodyBytes.length ? { size: read.size } : null;
    } catch {
      return null;
    }
  };

  // Pas de doublon silencieux : un fichier déjà là, du même projet, de même code de contrôle et recoupé.
  if (state.kind === 'ready' && !input.relay) {
    const maxEntries = internals.maxEntries ?? LIST_MAX_ENTRIES;
    const listed = await listProjectFiles(session, { maxEntries, maxFiles: maxEntries, secrets: input.secrets });
    if (listed.folder.state === 'ready' && !listed.tooManyEntries) {
      for (const e of listed.entries) {
        if (e.status !== 'ok' || !e.signature || !canResume(e.signature.state) || e.summary?.projectId !== f.project.id || e.summary.bodySha256 !== f.bodySha256) continue;
        // Un fichier qui porte l'offre d'un don ou d'un retour n'est jamais « le même enregistrement » : l'offre dit autre chose.
        const kind = e.summary.relay?.kind ?? null;
        if (f.relay ? !(kind === 'copy' && e.summary.relay?.takeover === f.relay.takeover) : kind !== null) continue;
        const same = await sameAs(e.path);
        if (same) return deposited(e.fileName, same.size, true);
      }
    }
  }

  // Le dossier réservé n'est créé qu'au dernier moment, et retiré s'il a été créé par ce dépôt et que l'écriture échoue.
  let created = false;
  // La ligne de relais d'abord : si elle ne s'écrit pas, rien d'autre n'est écrit.
  input.relay?.open(f);
  try {
    if (state.kind === 'absent') {
      try {
        mkdirSync(dir);
        created = true;
        if (process.platform !== 'win32') chmodSync(dir, 0o750);
      } catch (e) {
        // Un autre dépôt vient de le créer : il est à lui, jamais retiré par celui-ci ; il doit être un vrai dossier.
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
        if (!(await lstat(dir)).isDirectory()) throw refusal('VALIDATION', 'folder_unreachable', `${PROJECT_FILE_PHRASES.folder_unreachable}`);
      }
    }
    internals.beforeWrite?.(target);
    writeNewFile(target, f.data, internals.beforePublish ? { beforePublish: () => internals.beforePublish!(target) } : {}, DEPOSIT_MODE);
  } catch (e) {
    if (input.relay) {
      // Compensation : la ligne neuve est retirée et l'ancienne rouverte, dans la même transaction.
      input.relay.abort();
      if (created) removeEmptyDir(dir);
      if (PosError.is(e) && e.code === 'CONFLICT') throw new PosError('CONFLICT', inProgressRelay(input.relay.kind));
      if (PosError.is(e)) throw e;
      const why = fsErrorMessage((e as NodeJS.ErrnoException).code) ?? 'Le dossier partagé n’a pas accepté l’écriture.';
      throw new PosError('INTERNAL', `Le projet n’a pas pu être ${input.relay.kind === 'return' ? 'rendu' : 'donné'} : ${why} ${NOTHING_WRITTEN}`);
    }
    if (PosError.is(e) && e.code === 'CONFLICT') {
      // Un autre dépôt, du même contenu, a publié ce nom entre-temps : relecture. Sinon refus clair, rien n'est écrasé.
      const same = await sameAs(target);
      if (same) return deposited(name, same.size, true);
      // Le nom est pris par un fichier qui n'est pas « le même » (ancien fichier sans signature, d'une personne non reconnue, abîmé) :
      // jamais écrasé, jamais « déjà enregistré » à tort — le nouveau fichier prend un nom suffixé. Un temporaire déjà là (dépôt en
      // cours) n'est pas ce cas : le refus « en cours » reste.
      // Seul un fichier que la lecture refuse pour sa signature (sans signature, signature fausse, personne inconnue ou retirée) laisse
      // la place à un nom suffixé. Un fichier de ce poste ou d'une personne reconnue, de contenu différent ou abîmé, garde le refus
      // de F2 : jamais remplacé, jamais doublé.
      let blockedBySignature = false;
      try {
        blockedBySignature = !canResume(makeJudge(session, input.secrets)((await readProjectFileHeader(target)).header).state);
      } catch {
        blockedBySignature = false; // absent, illisible ou en-tête abîmé : refus de F2
      }
      let alt: { name: string; target: string } | null = null;
      for (let k = 2; blockedBySignature && k <= 9 && alt === null; k++) {
        const candidate = name.replace(new RegExp(`${PROJECT_FILE_EXTENSION.replace('.', '\\.')}$`), `-${k}${PROJECT_FILE_EXTENSION}`);
        if (!isListableName(candidate)) break;
        const path = join(dir, candidate);
        try {
          writeNewFile(path, f.data, internals.beforePublish ? { beforePublish: () => internals.beforePublish!(path) } : {}, DEPOSIT_MODE);
          alt = { name: candidate, target: path };
        } catch (e2) {
          if (!(PosError.is(e2) && e2.code === 'CONFLICT')) {
            if (PosError.is(e2)) throw e2;
            const why = fsErrorMessage((e2 as NodeJS.ErrnoException).code) ?? 'Le dossier partagé n’a pas accepté l’écriture.';
            throw new PosError('INTERNAL', `Le projet n’a pas pu être enregistré dans le dossier partagé : ${why} ${NOTHING_WRITTEN}`);
          }
          const again = await sameAs(path);
          if (again) return deposited(candidate, again.size, true);
        }
      }
      if (alt === null) throw new PosError('CONFLICT', IN_PROGRESS);
      name = alt.name;
      target = alt.target;
    } else {
      if (created) removeEmptyDir(dir);
      if (PosError.is(e)) throw e;
      const why = fsErrorMessage((e as NodeJS.ErrnoException).code) ?? 'Le dossier partagé n’a pas accepté l’écriture.';
      throw new PosError('INTERNAL', `Le projet n’a pas pu être enregistré dans le dossier partagé : ${why} ${NOTHING_WRITTEN}`);
    }
  }

  // Don ou retour : la ligne est complétée et la trace écrite par le relais (texte fixe, jamais un nom dans le résumé).
  if (input.relay) return deposited(name, f.size, false, input.relay.written(name, f));
  // Trace propre au poste, écrite après l'écriture réussie : texte fixe et nombres, jamais un nom. Son échec ne défait pas le fichier.
  const extra: string[] = [];
  try {
    session.tx(() =>
      session.record({
        projectId: f.project.id,
        entityKind: 'project_file_out',
        entityId: f.project.id,
        action: 'deposited',
        data: { summary: DEPOSITED_SUMMARY, bodySha256: f.bodySha256, events: f.events, counts: f.counts },
      }),
    );
  } catch {
    extra.push('Le projet est enregistré, mais la trace de cet enregistrement n’a pas pu être écrite dans l’historique.');
  }
  return deposited(name, f.size, false, extra);
}
