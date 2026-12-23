/**
 * Dossier réservé aux fichiers du projet dans le dossier partagé (F2, UC-42 partiel) : `projets-partages`, à la racine du
 * Dossier des documents de ce poste. Le chemin est **toujours dérivé** du réglage du poste (jamais saisi, jamais construit par
 * un écran) ; le dossier réservé n'est jamais un lien ni un fichier. Aucune écriture ici pour l'état : `inspectReserved` lit,
 * et relève l'identité du dossier réservé que la liste recoupe après sa lecture (`reservedChanged`, D229-DOSSIER-RESERVE).
 */
import { writeFileSync } from '../../util/fs';
import { join } from 'node:path';
import type { ProjectFileDeposited } from '../../../core/contracts/api/projectfile';
import type { Actor } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { LIST_MAX_ENTRIES, PROJECT_FILES_DIR, PROJECT_FILE_EXTENSION, PROJECT_FILE_PHRASES, type ProjectFileLimits } from '../../../core/contracts/project-file';
import { fsErrorMessage } from '../../../core/backup/errors';
import { isProgramFile } from '../../../core/documents/program-files';
import { isListableName, projectFileName } from '../../../core/domain/project-file';
import type { Db } from '../../db/sqlite';
import { sha256 } from '../../util/hash';
import { relationOf } from '../../util/folder-relation';
import { realPathOf } from '../../util/paths';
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
import { openRelayOf } from './relay';
import { newId } from '../../../core/domain/ids';
import { relayFileName } from '../../../core/domain/project-relay';
import { RELAY_FILE_PENDING_TEXT } from '../../../core/domain/relay-text';
import { folderIdOf } from '../../shared/inspect';
import { nameUnder } from '../../shared/view';
import { sharedFolders, wentSilent } from '../../shared/folders';
import { locationOf } from '../../shared/location';
import { RESERVED_IO, reservedPathOf, sameReserved, type ReservedIdentity, type ReservedIo } from '../../shared/reserved';
import { SHARED_FOLDER_RULES } from '../../shared/rules';
import { isSilent, temporaryFor } from '../../util/temp-files';
import { withPassage } from '../../workspace/passage';
import { pendingWritesOf, type PendingLine } from '../../workspace/pending-writes';
import { RELAY_CONTENT, RELAY_LINE, completeRelay, type RelayLineData, type RelayNote } from './relay-file';
import { readFromShare } from './from-share';
import { MOUNT_ADVICE, MOUNT_LABEL_SHARED, mountPermitted } from '../../workspace/mount-port';

export { RESERVED_IO, reservedPathOf, sameReserved, type ReservedIdentity, type ReservedIo };

export type ReservedState =
  /** Aucun Dossier des documents réglé sur ce poste. */
  | { kind: 'none' }
  /** Le dossier partagé ou son dossier réservé ne peut pas être lu (introuvable, pas un dossier, lien, droits). */
  | { kind: 'unreachable'; folder: string; path: string; message: string }
  /** Dossier partagé joignable, dossier réservé pas encore créé. */
  | { kind: 'absent'; folder: string; path: string }
  /** Dossier réservé ordinaire, avec son identité relevée au contrôle (recoupée par `reservedChanged` après la lecture). */
  | { kind: 'ready'; folder: string; path: string; identity: ReservedIdentity };

export const down = (folder: string, why: string): string => `Le dossier partagé « ${folder} » est injoignable : ${why}`;

/** Texte de l'état « injoignable » pour un dossier réservé qui est un disque monté sans lettre (partage de projets, pour tous les comptes). */
const unletteredText = (folder: string): string =>
  down(folder, `« ${PROJECT_FILES_DIR} » est un disque monté sans lettre de lecteur (ou un lien vers un tel disque) ; Project OS ne peut pas vérifier où il mène et ne le lit pas. ${MOUNT_ADVICE}.`);

/** Le dossier partagé s'est tu : jamais « vide », jamais « introuvable ». */
export const silentText = (folder: string, ms: number): string => `Le dossier partagé « ${folder} » ne répond pas (plus de ${Math.round(ms / 1000)} secondes) : réessayez dans un moment.`;

const lookAt = (folder: string, io?: ReservedIo) => sharedFolders.run(locationOf(folder), folder, 'reserved', { folder, io }, { silenceMs: SHARED_FOLDER_RULES.probeMs });

/**
 * Pour `app/mount-permits.ts` (autoriser) : le dossier réservé est-il un disque monté sans lettre (verdict `unletteredMount`) ?
 * Rend son volume et son numéro (`bigint`) et son libellé, sinon `null` (aucun dossier réglé, absent, lien, fichier, dossier ordinaire
 * ou qui mène ailleurs). Ne crée rien.
 */
export async function reservedMountCandidate(db: Db): Promise<{ dev: bigint; ino: bigint; label: string } | null> {
  const folder = documentsFolderOf(db);
  if (folder === null) return null;
  const seen = await lookAt(folder);
  if ('silent' in seen || seen.value.kind !== 'ready' || !seen.value.unlettered) return null;
  const { dev, ino } = seen.value.identity;
  return { dev, ino, label: MOUNT_LABEL_SHARED };
}

/** Relève l'état du dossier partagé et du dossier réservé sans rien écrire (ni témoin, ni dossier). `io` : essais seulement. */
export async function inspectReserved(db: Db, io?: ReservedIo): Promise<ReservedState> {
  const folder = documentsFolderOf(db);
  if (folder === null) return { kind: 'none' };
  const path = reservedPathOf(folder);
  const seen = await lookAt(folder, io);
  if ('silent' in seen) return { kind: 'unreachable', folder, path, message: silentText(folder, SHARED_FOLDER_RULES.probeMs) };
  const found = seen.value;
  if (found.kind === 'unreachable') return { kind: 'unreachable', folder, path, message: down(folder, found.why) };
  if (found.kind === 'absent') return { kind: 'absent', folder, path };
  // Disque monté sans lettre (D233-DISQUE-SANS-LETTRE) : refus limité à ce dossier (état « injoignable », jamais une exception), levable
  // par la personne pour ce dossier, sur ce poste, tant que le dossier est celui qu'elle a autorisé (volume et numéro).
  const { identity } = found;
  if (found.unlettered && !mountPermitted(db, { place: 'partage', path: PROJECT_FILES_DIR, dev: identity.dev, ino: identity.ino }, 'partage', MOUNT_LABEL_SHARED)) {
    return { kind: 'unreachable', folder, path, message: unletteredText(folder) };
  }
  return { kind: 'ready', folder, path, identity };
}

/* ------------------------------------------------------------------ Dépôt (geste 1) ------------------------- */

/** Droits du fichier déposé : propriétaire en écriture, groupe en lecture (proposé, à ratifier ; dépend du système, sans effet sous Windows). */
export const DEPOSIT_MODE = 0o640;
const DEPOSITED_SUMMARY = 'Projet enregistré dans le dossier partagé';
const NOTHING_WRITTEN = 'Rien n’a été écrit.';
const NAME_TAKEN = 'un autre fichier porte déjà ce nom dans le dossier partagé : il n’a pas été remplacé. Renommez-le ou retirez-le, puis réessayez.';
/** Même refus pour un don ou un retour : l'opération nommée est celle de la personne, pas « un enregistrement ». */
const nameTakenRelay = (kind: 'give' | 'return') => `Ce projet n’a pas été ${kind === 'return' ? 'rendu' : 'donné'} : ${NAME_TAKEN}`;
const nameTaken = `Ce projet n’a pas été enregistré : ${NAME_TAKEN}`;

const isSilence = (e: unknown): boolean => PosError.is(e) && (e.details as { reason?: unknown } | undefined)?.reason === 'notReachable';

/** Écriture refusée par le système, dite simplement ; un dossier qui ne répond plus est dit injoignable. */
function writeRefused(e: unknown, folder: string, done: 'rendu' | 'donné' | 'enregistré dans le dossier partagé'): PosError {
  if (PosError.is(e) && !isSilence(e)) return e;
  if (isSilent(e) || isSilence(e)) return refusal('VALIDATION', 'folder_unreachable', `${down(folder, 'il ne répond plus (serveur ou lecteur réseau coupé ?).')} Le projet n’a pas été ${done}. Rétablissez l’accès, puis réessayez.`);
  const why = fsErrorMessage((e as NodeJS.ErrnoException).code) ?? 'Le dossier partagé n’a pas accepté l’écriture.';
  return new PosError('INTERNAL', `Le projet n’a pas pu être ${done} : ${why} ${NOTHING_WRITTEN}`);
}

/**
 * Relais demandé par un don ou un retour (F3) : l'offre de l'en-tête, le suffixe du nom, et ce que `depositProject`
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
  /** Pour compléter la ligne et écrire la trace une fois le fichier écrit, tout de suite ou au retour du dossier. */
  note: RelayNote;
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

/**
 * Dépose le fichier d'un projet dans le dossier réservé du dossier partagé : **rien n'est écrit tant que tous les contrôles ne
 * sont pas passés** (projet connu, dossier réglé, joignable et inscriptible, dossier réservé ordinaire, bornes, méthode,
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
      // Sur les chemins réels, relevés par le programme : un lien du partage pourrait mener dans l'Espace de travail.
      const [real] = await sharedFolders.ask(locationOf(folder), folder, 'realPaths', { paths: [folder] });
      if (relationOf(real!, realPathOf(session.info.directory)) !== 'apart') throw refusal('VALIDATION', null, `Le dossier partagé est dans l’Espace de travail : le projet n’a pas été enregistré. ${NOTHING_WRITTEN}`);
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
  if (!isListableName(name) || isProgramFile(name.slice(0, -'.posprojet'.length)))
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
      const read = await readFromShare(session, path, (local) => readProjectFile(local, makeJudge(session, input.secrets)));
      return read.header.project.id === f.project.id && read.bodySha256 === f.bodySha256 && read.header.body.bytes === f.bodyBytes.length ? { size: read.size } : null;
    } catch (e) {
      if (isSilence(e)) throw writeRefused(e, folder, 'enregistré dans le dossier partagé');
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

  const writes = pendingWritesOf(session);
  /** Pose le fichier. Le dossier réservé n'est créé qu'à ce moment, et retiré si l'écriture échoue. */
  const put = (fileName: string, line?: PendingLine): Promise<void> =>
    withPassage(session.info.directory, async (source) => {
      writeFileSync(source, f.data, { mode: 0o600 });
      if (line) {
        // Noté avec son contenu avant la ligne de relais : un arrêt du programme ne laisse jamais un don sans fichier.
        try {
          await writes.keep(line, RELAY_CONTENT, source);
          input.relay!.open(f);
        } catch (e) {
          writes.forget(line);
          throw e;
        }
      }
      const seams = { beforeWrite: internals.beforeWrite, beforePublish: internals.beforePublish };
      const done = await sharedFolders.ask(locationOf(folder), folder, 'depositNew', { source, dir, name: fileName, mode: DEPOSIT_MODE, temp: line?.files[0]!.temp, create: state.kind === 'absent', seams });
      if (done === 'notAFolder') throw refusal('VALIDATION', 'folder_unreachable', PROJECT_FILE_PHRASES.folder_unreachable);
      if (done === 'taken') throw new PosError('CONFLICT', nameTaken);
    });

  if (input.relay) {
    const { note, abort } = input.relay;
    // Ce qui fera reconnaître le dossier si le dépôt est coupé.
    const levels = await sharedFolders.ask(locationOf(folder), folder, 'lookAtLevels', { root: folder, names: [nameUnder(folder, dir)] }).catch((e: unknown) => {
      throw writeRefused(e, folder, input.relay!.kind === 'return' ? 'rendu' : 'donné');
    });
    const top = levels['']!;
    if ('code' in top) throw refusal('VALIDATION', 'folder_unreachable', PROJECT_FILE_PHRASES.folder_unreachable);
    const line = writes.begin({
      kind: RELAY_LINE,
      location: locationOf(folder),
      folder,
      root: folderIdOf(top.stat),
      files: [{ op: 'put', path: target, temp: temporaryFor(target), sha256: sha256(f.data), mark: 'name', old: null, made: null, dirs: 'stat' in levels[nameUnder(folder, dir)]! ? [dir] : [] }],
      about: { projects: [note.projectId], items: [] },
      data: { ...note, fileName: name, bodySha256: f.bodySha256, events: f.events } satisfies RelayLineData,
    });
    try {
      await put(name, line);
    } catch (e) {
      if (!writes.holds(line)) throw e;
      // Le dossier s'est tu : le fichier peut encore y apparaître. Le don reste donné, et son fichier est déposé au retour.
      if (!session.inBatch && wentSilent(e)) {
        await writes.release(line, { later: true });
        return { ...deposited(name, f.size, false, [RELAY_FILE_PENDING_TEXT]), filePending: true };
      }
      // Compensation : la ligne neuve est retirée et l'ancienne rouverte, dans la même transaction ; puis le fichier, s'il a été posé.
      abort();
      await writes.release(line);
      if (PosError.is(e) && e.code === 'CONFLICT') throw new PosError('CONFLICT', nameTakenRelay(input.relay.kind));
      throw writeRefused(e, folder, input.relay.kind === 'return' ? 'rendu' : 'donné');
    }
    const warnings = completeRelay(session, note, { fileName: name, bodySha256: f.bodySha256, events: f.events });
    await writes.release(line);
    return deposited(name, f.size, false, warnings);
  }
  try {
    await put(name);
  } catch (e) {
    if (PosError.is(e) && e.code === 'CONFLICT') {
      // Un autre dépôt, du même contenu, a publié ce nom entre-temps : relecture. Sinon refus clair, rien n'est écrasé.
      const same = await sameAs(target);
      if (same) return deposited(name, same.size, true);
      // Le nom est pris par un fichier qui n'est pas « le même » (ancien fichier sans signature, d'une personne non reconnue, abîmé) :
      // jamais écrasé, jamais « déjà enregistré » à tort — le nouveau fichier prend un nom suffixé.
      // Seul un fichier que la lecture refuse pour sa signature (sans signature, signature fausse, personne inconnue ou retirée) laisse
      // la place à un nom suffixé. Un fichier de ce poste ou d'une personne reconnue, de contenu différent ou abîmé, garde le refus
      // de F2 : jamais remplacé, jamais doublé.
      let blockedBySignature = false;
      try {
        blockedBySignature = !canResume(makeJudge(session, input.secrets)((await readFromShare(session, target, (local) => readProjectFileHeader(local))).header).state);
      } catch {
        blockedBySignature = false; // absent, illisible ou en-tête abîmé : refus de F2
      }
      let alt: { name: string; target: string } | null = null;
      for (let k = 2; blockedBySignature && k <= 9 && alt === null; k++) {
        const candidate = name.replace(new RegExp(`${PROJECT_FILE_EXTENSION.replace('.', '\\.')}$`), `-${k}${PROJECT_FILE_EXTENSION}`);
        if (!isListableName(candidate)) break;
        const path = join(dir, candidate);
        try {
          await put(candidate);
          alt = { name: candidate, target: path };
        } catch (e2) {
          if (!(PosError.is(e2) && e2.code === 'CONFLICT')) throw writeRefused(e2, folder, 'enregistré dans le dossier partagé');
          const again = await sameAs(path);
          if (again) return deposited(candidate, again.size, true);
        }
      }
      if (alt === null) throw new PosError('CONFLICT', nameTaken);
      name = alt.name;
      target = alt.target;
    } else {
      throw writeRefused(e, folder, 'enregistré dans le dossier partagé');
    }
  }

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
