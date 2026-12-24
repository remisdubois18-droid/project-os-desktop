/**
 * Reprendre un projet depuis son dossier (D-485) : nouvel ordinateur, second poste ou collègue. Le dossier et une preuve suffisent.
 *
 * Trois temps, sans mémoire d'un appel à l'autre : `look` dit à quel projet est le dossier, `open` l'ouvre et compare ses copies à ce qui
 * est ici, `take` refait tout le contrôle puis reprend. Ordre de `take` : tout est lu et vérifié ; la fiche du dossier passe à cet Espace de
 * travail ; si la personne a préféré la suite du dossier, celle d'ici y est gardée et relue ; enfin une seule transaction écrit le projet, son
 * dossier, sa clé et le motif. Un échec avant elle remet la fiche d'avant. Si le dossier est parti à ce moment-là, la fiche reste au nom de cet
 * Espace de travail, qui sait que cette reprise n'est pas finie : elle se refait, et le motif est de nouveau demandé.
 *
 * Aucun fichier de la personne n'est copié ni déplacé : ceux du dossier sont rattachés au projet.
 */
import { basename, dirname, join } from 'node:path';
import type { Actor } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import {
  isProjectVersionName,
  parseProjectHolder,
  PROJECT_COPY_PHRASES,
  PROJECT_HOLDER_FILE,
  PROJECT_HOLDER_MAX_BYTES,
  PROJECT_KEY_MAX_BYTES,
  projectCopyFileName,
  projectKeyFileName,
  type FolderChoice,
  type FolderContinuation,
  type FolderOpened,
  type FolderProject,
  type FolderProof,
  type FolderTaken,
} from '../../../core/contracts/project-copy';
import { PROJECT_FILE_PHRASES } from '../../../core/contracts/project-file';
import { PROJECT_FOLDER_CAUSES, type ProjectFolderCause } from '../../../core/contracts/project-folder';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { newId } from '../../../core/domain/ids';
import { displayText } from '../../../core/domain/project-file';
import { judgeMotive, summarizeAbsence, type AbsenceEvent, type AbsenceSummary } from '../../../core/domain/project-relay';
import { notCarriedText } from '../../../core/domain/sharing-text';
import { plural } from '../../../core/domain/text';
import type { SecretStore } from '../../app/secrets';
import { awayFromQueue } from '../../shared/call-place';
import { sharedFolders } from '../../shared/folders';
import { locationOf } from '../../shared/location';
import { asideEvents, comesBack, droppedEvents, forgetFileAside, leavesPlace, liveEvent, returningVersions, settleAsideFiles } from '../../workspace/aside-events';
import { keptDocument } from '../../workspace/document-contents';
import { checkFileOnDisk, documentsFolderOf, sharedDocumentPath, writeDeclaredLost } from '../../workspace/integrity';
import type { WorkspaceSession } from '../../workspace/session';
import { applyProjectFile } from '../projectfile/apply';
import type { ReadFile } from '../projectfile/read';
import { openRelayOf } from '../projectfile/relay';
import { judgeSignerLabel, recognizeSigner } from '../projectfile/signers';
import { isStationHistory, stationDataOf } from '../projectfile/station-data';
import { checkAfterUpdate, planUpdate, PREVIOUS_ACCOUNT, takeOverOf, writeUpdate } from '../projectfile/update';
import { verifyProjectFile, type Verified } from '../projectfile/verify';
import type { BoundFile } from '../projectfolder/bind';
import type { ProjectFolderService, ShownFolder } from '../projectfolder/service';
import { trackedFiles, type TrackedFile } from '../projectfolder/tracked';
import { removePendingFiles } from '../trash/pending-files';
import type { BackendModule } from '../types';
import { buildProjectCopy, copyJudge } from './copy';
import type { ProjectCopies } from './deposit';
import { parseKeyFile, type ProjectKeyFile, type ProjectKeyring } from './key-file';
import type { ProjectKeys } from './keys';
import { isUnbelievable, rereadCopy } from './reread';
import { ProjectStore, type AppDir, type Entered, type StoreTarget } from './store';
import { eventsOf, publicKeyOf, readWhole, surveyCopies, type SeenCopy, type Survey } from './survey';
import { isAmong, noteFound } from './versions';

export interface TakeOverHost {
  modules: readonly BackendModule[];
  secrets: SecretStore;
  profile(): Actor;
  account: string;
}

export interface OpenParams extends FolderProof {
  folderPath: string;
  accepted: readonly string[];
}
export interface TakeParams extends OpenParams {
  choice: FolderChoice;
  seen: readonly string[];
  motive?: string | undefined;
}

/** Clé d'un dossier montré. */
type KeyFound = { kind: 'ok'; file: ProjectKeyFile; bytes: Buffer } | { kind: 'missing' | 'damaged' | 'tooNew' | 'otherFolder' };

/** Ce qui est ici du projet. */
interface Here {
  name: string;
  events: ReadonlySet<string>;
  /** Tout l'historique du projet, même ce qui ne part pas : une copie d'avant D-543 a pu s'arrêter à un événement du portefeuille. */
  known: ReadonlySet<string>;
  head: string;
  at: string | null;
}

const UNCHANGED = 'Rien n’a changé.';
const TAKEN_SUMMARY = 'Projet repris depuis son dossier, tenu jusque-là par un autre Espace de travail';
const REFRESHED_SUMMARY = 'Projet mis à jour par la copie de son dossier';

const KEY_PROBLEMS: Record<Exclude<KeyFound['kind'], 'ok'>, string> = {
  missing: 'Le fichier de clé de ce dossier manque : sans lui, ses copies ne s’ouvrent pas. Les documents, eux, se lisent toujours.',
  damaged: `${PROJECT_COPY_PHRASES.keyDamaged} Ses copies ne peuvent pas être ouvertes. Les documents, eux, se lisent toujours.`,
  otherFolder: 'Le fichier de clé de ce dossier vient d’un autre dossier. Il n’a pas été utilisé.',
  tooNew: PROJECT_COPY_PHRASES.tooNew,
};

const ERASED_HERE = `Ce projet a été supprimé pour de bon de cet Espace de travail : il ne peut pas y revenir. Ouvrez-le depuis un autre Espace de travail. ${UNCHANGED}`;

const changed = () => new PosError('CONFLICT', `Le dossier ou le projet a changé depuis son ouverture. ${UNCHANGED} Ouvrez de nouveau le dossier.`, { reason: 'changed' });
const refusedBecause = (cause: ProjectFolderCause, folder: string) => new PosError('NOT_FOUND', `${PROJECT_FOLDER_CAUSES[cause].message} ${UNCHANGED}`, { reason: 'notReachable', cause, folder });

export class ProjectTakeOver {
  private readonly files: ProjectStore;

  constructor(
    private readonly s: WorkspaceSession,
    private readonly host: TakeOverHost,
    private readonly folders: ProjectFolderService,
    private readonly keys: ProjectKeys,
    private readonly copies: ProjectCopies,
  ) {
    this.files = new ProjectStore(folders.access);
  }

  /* ------------------------------------------------------------------ Lire */

  async look(folderPath: string): Promise<FolderProject> {
    const shown = await this.folders.show(folderPath);
    const { found, holder } = await this.reach(shown, async (dir) => ({ found: await this.keyIn(dir, shown), holder: await holderIn(dir) }));
    return this.describe(shown, found, holder);
  }

  async open({ folderPath, accepted, ...proof }: OpenParams): Promise<FolderOpened> {
    const shown = await this.folders.show(folderPath);
    return this.reach(shown, async (dir) => {
      const { file, project } = await this.keyOrRefuse(dir, shown);
      const ring = await this.keys.unlock(file, proof);
      const here = this.here(project.projectId);
      const survey = await this.survey(dir, project.projectId, ring, new Set(accepted), here, (read, copy) => this.weigh(read, copy, here));
      const row = this.folders.access.row(project.projectId);
      const continuations = survey.found.map((f) => f.result);
      return {
        project,
        strangers: survey.strangers,
        continuations,
        unreadable: survey.unreadable,
        otherKey: survey.otherKey,
        more: survey.more,
        hereAt: here?.at ?? null,
        settled: project.mine && !project.keyChanged && here !== null && row !== null && this.sameFolder(row, shown) && continuations.length === 0 && survey.strangers.length === 0,
        motiveRequired: !project.mine,
      };
    });
  }

  /** Travail sur un dossier montré, pas encore accepté ici ; un dossier qui ne répond pas devient un refus. */
  private async reach<T>(shown: ShownFolder, work: (dir: AppDir) => Promise<T>): Promise<T> {
    const answer: Entered<T> = await this.files.look(this.target(shown), work);
    this.folders.access.requireOpen();
    if ('waiting' in answer) throw refusedBecause(answer.waiting, shown.folder);
    return answer.value;
  }

  private target({ folder, real, marker }: ShownFolder): StoreTarget {
    return { project_id: marker.projectId, folder_id: marker.folderId, folder, real_folder: real };
  }

  /** Le dossier est déjà à cet Espace de travail : sa fiche le dit, et ce n'est pas la trace d'une reprise coupée au milieu. */
  private holds(shown: ShownFolder): boolean {
    return this.named(shown) && !this.begun(shown.marker.folderId);
  }
  /** La fiche du dossier porte déjà le nom de cet Espace de travail. */
  named({ marker }: ShownFolder): boolean {
    return marker.workspaceId === this.s.info.id;
  }

  private begun(folderId: string): boolean {
    return this.s.db.get('SELECT 1 AS x FROM project_takes_begun WHERE folder_id = ?', folderId) !== undefined;
  }
  /** Note une reprise avant que la fiche du dossier change de nom, et l'oublie quand elle est finie ou défaite. */
  noteTake(folderId: string, begun: boolean): void {
    if (begun) this.s.tx(() => this.s.db.run('INSERT OR REPLACE INTO project_takes_begun (folder_id, begun_at) VALUES (?, ?)', folderId, this.s.now()));
    else this.s.tx(() => this.s.db.run('DELETE FROM project_takes_begun WHERE folder_id = ?', folderId));
  }

  /** Projet supprimé pour de bon ici : son historique est effacé et garde ses identifiants, il ne peut pas revenir. */
  private erased(projectId: string): boolean {
    return this.s.db.get('SELECT 1 AS x FROM projects WHERE id = ?', projectId) === undefined && this.s.db.get('SELECT 1 AS x FROM events WHERE project_id = ? LIMIT 1', projectId) !== undefined;
  }

  private sameFolder(row: { folder_id: string; folder: string }, shown: ShownFolder): boolean {
    return row.folder_id === shown.marker.folderId && row.folder === shown.folder;
  }

  private async keyIn(dir: AppDir, { marker }: ShownFolder): Promise<KeyFound> {
    const bytes = await dir.small(projectKeyFileName(marker.folderId), PROJECT_KEY_MAX_BYTES);
    if (bytes === null) return { kind: 'missing' };
    if (bytes === 'unfit') return { kind: 'damaged' };
    const reading = parseKeyFile(bytes, marker);
    return reading.kind === 'ok' ? { ...reading, bytes } : reading;
  }

  private async keyOrRefuse(dir: AppDir, shown: ShownFolder): Promise<{ file: ProjectKeyFile; bytes: Buffer; project: FolderProject }> {
    const found = await this.keyIn(dir, shown);
    if (found.kind !== 'ok') throw new PosError('VALIDATION', `${KEY_PROBLEMS[found.kind]} ${UNCHANGED}`, { reason: 'key' });
    return { ...found, project: this.describe(shown, found, await holderIn(dir)) };
  }

  private describe(shown: ShownFolder, found: KeyFound, holder: { account: string; at: string } | null): FolderProject {
    const { folder, marker } = shown;
    const row = this.s.db.get<{ deleted_at: string | null }>('SELECT deleted_at FROM projects WHERE id = ?', marker.projectId);
    const opens = found.kind === 'ok' && this.opensAlone(found.file);
    const envelopes = found.kind === 'ok' ? found.file.envelopes : null;
    return {
      folder,
      projectId: marker.projectId,
      projectName: displayText(marker.projectName) || '—',
      mine: this.holds(shown),
      begun: this.named(shown) && this.begun(marker.folderId),
      holder: holder && { account: displayText(holder.account), sameAccount: holder.account === this.host.account, at: holder.at },
      here: row === undefined ? (this.erased(marker.projectId) ? 'erased' : 'absent') : row.deleted_at === null ? 'present' : 'trash',
      opens,
      opensFromBefore: opens && found.kind === 'ok' && this.keys.opensFromBefore(found.file),
      keyChanged: found.kind === 'ok' && !opens && this.holds(shown),
      proofs: { password: envelopes?.password != null, recovery: envelopes?.recovery != null },
      keyProblem: found.kind === 'ok' ? null : KEY_PROBLEMS[found.kind],
    };
  }

  /** Un sceau faux est dit à l'ouverture, avec sa phrase. */
  private opensAlone(file: ProjectKeyFile): boolean {
    try {
      return this.keys.opensAlone(file) !== null;
    } catch {
      return false;
    }
  }

  private here(projectId: string): Here | null {
    const row = this.s.db.get<{ name: string }>('SELECT name FROM projects WHERE id = ? AND deleted_at IS NULL', projectId);
    if (!row) return null;
    const events = this.localEvents(projectId);
    const known = this.s.db.all<{ id: string }>(`SELECT id FROM events WHERE project_id = ? AND ${liveEvent(this.s.db, 'events')}`, projectId);
    return { name: row.name, events: new Set(events.map((e) => e.id)), known: new Set(known.map((e) => e.id)), head: this.copies.headOf(projectId), at: events.at(-1)?.at ?? null };
  }

  /** Événements de la suite d'aujourd'hui qui vont dans une copie. */
  private localEvents(projectId: string): AbsenceEvent[] {
    const kinds = new Set(stationDataOf(this.host.modules).eventKinds);
    return this.s.db
      .all<{ id: string; at: string; actorName: string; actorId: string; entity_kind: string; action: string; changes: string | null }>(
        `SELECT id, at, COALESCE(actor_name, '') AS actorName, COALESCE(actor_id, '') AS actorId, entity_kind, action, changes FROM events WHERE project_id = ? AND ${liveEvent(this.s.db, 'events')} ORDER BY seq`,
        projectId,
      )
      .filter((e) => !isStationHistory(e, kinds))
      .map(({ entity_kind: entityKind, changes, ...e }) => ({ ...e, entityKind, ...takeOverOf(e.action, changes) }));
  }

  private survey<T>(dir: AppDir, projectId: string, ring: ProjectKeyring, accepted: ReadonlySet<string>, here: Here | null, use: (read: ReadFile, copy: SeenCopy) => Promise<T>): Promise<Survey<T>> {
    return surveyCopies({ dir, ring, judge: copyJudge(this.s, this.host.secrets, this.keys, ring.folderId), accepted, local: here?.known ?? new Set(), head: here?.head ?? null, dropped: droppedEvents(this.s.db, projectId), use });
  }

  /** Copie vérifiée comme un fichier reçu, et comparée à ce qui est ici. Un refus est rendu avec elle : les autres copies restent à voir. */
  private async weigh(read: ReadFile, copy: SeenCopy, here: Here | null): Promise<FolderContinuation> {
    const { header } = read;
    const shown = { fileId: copy.fileId, bodySha256: read.bodySha256, at: header.createdAt, by: displayText(copy.signer.label ?? header.createdBy.name), setAside: asideEvents(this.s.db, header.project.id).has(header.history.head?.eventId ?? '') };
    const nothing = { brings: null, lacks: null, warnings: [], notCarried: [], staysHere: [] };
    let verified: Verified;
    try {
      verified = await this.verify(read, false);
      if (verified.inspection.relation === 'diverged') verified = await this.verify(read, true);
    } catch (e) {
      if (!PosError.is(e)) throw e;
      const theirs = eventsOf(read);
      const relation = here === null ? 'new' : [...here.events].every((id) => theirs.has(id)) ? 'next' : 'split';
      return { ...shown, ...nothing, relation, problems: [problemOf(e, read)] };
    }
    const { inspection, body, plan } = verified;
    const lacks: AbsenceSummary | null = inspection.relation === 'diverged' ? summarizeAbsence(this.localEvents(header.project.id), eventsOf(read), null) : null;
    return {
      ...shown,
      relation: here === null ? 'new' : inspection.relation === 'diverged' ? 'split' : 'next',
      brings: plan?.absence ?? null,
      lacks,
      problems: inspection.blockers.map((b) => b.message),
      warnings: [...inspection.warnings, ...erasedLines(plan?.erasedTitles ?? []), ...returningLines(plan?.returning ?? [])],
      notCarried: leftBehind(body.notCarried),
      staysHere: staysHereLines(plan?.left ?? {}),
    };
  }

  private verify(read: ReadFile, replace: boolean): Promise<Verified> {
    return verifyProjectFile({ session: this.s, modules: this.host.modules, profile: this.host.profile(), path: '', read, forUpdate: true, folder: { replace } });
  }

  /* ------------------------------------------------------------------ Reprendre */

  async take(params: TakeParams): Promise<FolderTaken> {
    const { projectId } = (await this.folders.show(params.folderPath)).marker;
    this.refuseHeld(projectId);
    return this.folders.taking(projectId, () => this.copies.paused(projectId, () => this.taking(projectId, params)));
  }

  /** Corbeille, prêt ou don en cours, copie rendue : ce que l'échange de fichiers refuse l'est aussi ici. */
  private refuseHeld(projectId: string): void {
    const refuse = (message: string) => new PosError('CONFLICT', message, { reason: 'held' });
    if (this.s.db.get('SELECT 1 AS x FROM projects WHERE id = ? AND deleted_at IS NOT NULL', projectId)) throw refuse(PROJECT_FILE_PHRASES.in_trash);
    if (this.erased(projectId)) throw refuse(ERASED_HERE);
    if (openRelayOf(this.s, projectId)?.role === 'gave') throw refuse(`Ce projet est donné ou prêté à une autre personne. Reprenez d’abord la main dessus. ${UNCHANGED}`);
    if (this.s.handedBack(projectId)) throw refuse(PROJECT_FILE_PHRASES.handed_back_update);
  }

  private async taking(projectId: string, { folderPath, accepted, choice, seen, motive, ...proof }: TakeParams): Promise<FolderTaken> {
    const shown = await this.folders.show(folderPath);
    if (shown.marker.projectId !== projectId) throw changed();
    const reason = this.holds(shown) ? null : motiveOf(motive);
    const here = this.here(projectId);
    if (here === null && choice.kind === 'here') throw changed();
    const wanted = this.keys.keyIdOf(shown.marker.folderId);

    let chosen: ReadFile | null = null;
    const { file, bytes, ring, survey, holder, versions } = await this.reach(shown, async (dir) => {
      const key = await this.keyOrRefuse(dir, shown);
      const opened = await this.keys.unlock(key.file, proof);
      const found = await this.survey(dir, projectId, opened, new Set(accepted), here, async (read, copy) => {
        if (choice.kind === 'copy' && copy.fileId === choice.fileId) chosen = read;
        return this.weigh(read, copy, here);
      });
      // Seul leur nombre est dit ici : elles sont relues et rangées en arrière-plan, après la reprise.
      const kept = await dir.versions().list().catch(() => null);
      return { ...key, ring: opened, survey: found, holder: key.project.holder, versions: kept === null || kept.more ? null : new Set(kept.names.filter(isProjectVersionName)) };
    });
    const picked = choice.kind === 'copy' ? survey.found.find((f) => f.copy.fileId === choice.fileId) : undefined;
    if (choice.kind === 'copy') {
      if (!picked || picked.result.bodySha256 !== choice.bodySha256 || picked.result.relation !== choice.relation) throw changed();
      if (picked.result.problems.length > 0) throw new PosError('CONFLICT', picked.result.problems[0]!, { reason: 'blocked' });
    } else if (survey.found.some((f) => f.result.relation === 'next' && f.result.problems.length === 0)) {
      throw new PosError('CONFLICT', `Le dossier contient la suite de ce projet. Reprenez-la plutôt que de continuer sans elle. ${UNCHANGED}`, { reason: 'next' });
    } else if (survey.strangers.some((x) => !choice.without.includes(x.fingerprint))) {
      throw new PosError('CONFLICT', `Une copie de ce dossier vient d’un ordinateur inconnu. Dites d’abord si vous la reconnaissez, ou si vous continuez sans elle. ${UNCHANGED}`, { reason: 'stranger' });
    }

    // Un fichier de clé qui ne sert qu'à lire ne ferme rien, pas même la suite d'ici gardée à part.
    const held = reason === null;
    const next = this.keys.onlyReads(file, held) ? ring.successor() : null;
    const act = new Taking(this, shown, next ?? ring, survey, new Set(seen), versions);
    const inTx = (names: readonly BoundFile[], stored: boolean) => {
      // Clé renouvelée pendant la reprise : la suite d'ici a pu être fermée avec celle d'avant.
      if (this.keys.keyIdOf(shown.marker.folderId) !== wanted || this.keys.onlyReads(file, held) !== (next !== null)) throw changed();
      act.keep.forEach((id) => act.seen.add(id));
      this.folders.register(shown, names, stored, true);
      this.noteTake(shown.marker.folderId, false);
      this.keys.inherit(file, ring, bytes, next);
      this.copies.taken(this.target(shown), survey.tags, [...act.seen]);
      noteFound(this.s.db, this.target(shown), act.ring, versions);
      // Seule la personne dont la copie est reprise est reconnue pour la suite.
      const signed = picked?.copy;
      const publicKey = signed && publicKeyOf(signed);
      if (signed?.signer.state === 'unknown' && signed.signer.fingerprint !== null && publicKey) {
        recognizeSigner({ session: this.s, fingerprint: signed.signer.fingerprint, publicKey, label: judgeSignerLabel(displayText(signed.header.createdBy.name)) ?? 'Personne sans nom' });
      }
    };
    const traceMotive = (): number | null => {
      if (reason === null) return null;
      const changes = [{ field: 'motive', before: null, after: reason }, { field: PREVIOUS_ACCOUNT, before: null, after: holder?.account ?? null }];
      return this.s.record({ projectId, entityKind: 'project_relay', entityId: newId(), action: 'relay_taken_over', data: { summary: TAKEN_SUMMARY }, changes }).seq;
    };

    let done: Written = { ...NO_VERSIONS, cleared: 0 };
    try {
      if (choice.kind === 'here') {
        await act.prepare(trackedFiles(this.s, projectId), here!.name);
        this.s.tx(() => {
          if (this.copies.headOf(projectId) !== here!.head) throw changed();
          const stored = this.folders.access.row(projectId) === null;
          traceMotive();
          inTx(act.bound, stored);
        });
      } else if (here === null) {
        done = await this.create(act, chosen!, traceMotive, () => inTx(act.bound, false));
      } else {
        done = await this.update(act, chosen!, choice.relation === 'split' ? here : null, traceMotive, inTx);
      }
    } catch (e) {
      await act.undo();
      throw e;
    }
    return { ...(await this.settle(shown, act.bound)), mode: choice.kind === 'here' ? 'here' : here === null ? 'created' : 'updated', versionsLeft: done.versionsLeft, versionsComing: done.versionsComing, versionsUnseen: done.versionsUnseen, keptApart: act.keep.length > 0, notCarried: [...(picked?.result.notCarried ?? []), ...clearedLines(done.cleared)], staysHere: picked?.result.staysHere ?? [] };
  }

  /** Projet inconnu ici : les règles d'un fichier reçu, dans la même transaction que le rattachement au dossier. */
  private async create(act: Taking, read: ReadFile, traceMotive: () => number | null, inTx: () => void): Promise<Written> {
    let files: TrackedFile[] = [];
    let versions = NO_VERSIONS;
    const { projectId } = act.shown.marker;
    const { clearedTemplateLinks: cleared } = await applyProjectFile({
      session: this.s,
      modules: this.host.modules,
      profile: this.host.profile(),
      path: act.shown.folder,
      read,
      expectedSha256: read.bodySha256,
      expectedSigner: read.signer.fingerprint ?? '',
      folder: { replace: false, onRows: (rows) => (files = trackedFiles({ db: rows }, projectId)) },
      hooks: {
        beforeWrite: ({ header }) => act.prepare(files, header.project.name),
        afterReceived: ({ receivedSeq }) => traceMotive() ?? receivedSeq,
        beforeIntegrity: () => {
          inTx();
          versions = this.leaveVersions(projectId, new Set(), act);
        },
      },
    });
    return { ...versions, cleared };
  }

  /** Projet déjà ici : ce qui manque est ajouté. `replaced` : la personne préfère la suite du dossier, celle d'ici est d'abord gardée à part. */
  private async update(act: Taking, read: ReadFile, replaced: Here | null, traceMotive: () => number | null, inTx: (names: readonly BoundFile[], stored: boolean) => void): Promise<Written> {
    const { s, host } = this;
    const { projectId } = act.shown.marker;
    let files: TrackedFile[] = [];
    const folder = { replace: replaced !== null, onRows: (rows: WorkspaceSession['db']) => void (files = trackedFiles({ db: rows }, projectId)) };
    const { inspection, header, body } = await verifyProjectFile({ session: s, modules: host.modules, profile: host.profile(), path: act.shown.folder, read, forUpdate: true, folder });
    if (inspection.blockers.length > 0) throw new PosError('CONFLICT', inspection.blockers[0]!.message, { reason: 'blocked' });
    await act.prepare(files, header.project.name);
    const kept = replaced === null ? null : await act.keepLocal(replaced);
    let versions = NO_VERSIONS;
    let cleared = 0;
    s.tx(() => {
      // Un changement fait pendant la reprise n'est pas dans la copie gardée à part.
      if (kept !== null && this.copies.headOf(projectId) !== kept) throw changed();
      const { plan, blockers } = planUpdate({ session: s, modules: host.modules, header, body, folder });
      if (plan === null) throw new PosError('CONFLICT', blockers[0]?.message ?? changed().message, { reason: 'blocked' });
      const stored = this.folders.access.row(projectId) === null;
      const before = new Set(s.db.all<Version>(VERSIONS, projectId).map(versionKey));
      if (inspection.method.status === 'to-add') s.methods.importDefinition(body.method);
      ({ cleared } = writeUpdate({
        session: s,
        modules: host.modules,
        plan,
        projectId,
        authors: inspection.authors,
        trace: () => {
          const { seq } = s.record({
            projectId,
            entityKind: 'project_file',
            entityId: projectId,
            action: 'refreshed',
            data: { summary: REFRESHED_SUMMARY, bodySha256: read.bodySha256, originWorkspaceId: header.origin.workspaceId, authorId: header.createdBy.id, events: header.history.events, newEvents: plan.newEvents.length, setAside: plan.aside.out.length, counts: plan.counts, head: header.history.head },
          });
          return traceMotive() ?? seq;
        },
      }));
      inTx(act.bound, stored);
      versions = this.leaveVersions(projectId, before, act);
      checkAfterUpdate(s);
    });
    return { ...versions, cleared };
  }

  /**
   * Anciennes versions de documents absentes d'ici : notées comme telles, pour que la sauvegarde ne les réclame pas. Celles que le dossier
   * porte (`versions`) seront rangées ici peu après, et la note partira. À leur place peut se trouver encore celle de l'autre suite, de même
   * numéro. Avec un dossier de documents commun (D-33), c'est lui qui les porte.
   */
  private leaveVersions(projectId: string, before: ReadonlySet<string>, { ring, versions: names }: Pick<Taking, 'ring' | 'versions'>): typeof NO_VERSIONS {
    const { db, info } = this.s;
    if (documentsFolderOf(db) !== null) return NO_VERSIONS;
    const missing = db
      .all<Version>(VERSIONS, projectId)
      .filter((v) => !before.has(versionKey(v)))
      .map((v) => ({ table: 'document_versions', path: v.path, sha256: v.sha256, size: Number(v.size) }))
      .filter((f) => {
        // Un fichier abîmé, lui, reste signalé.
        const found = checkFileOnDisk(db, info.directory, f);
        return (found === 'missing' || (found === 'altered' && leavesPlace(db, info.directory, f.path))) && !comesBack(db, info.directory, f);
      });
    writeDeclaredLost(this.s.db, ...missing.map((f) => ({ ...f, declaredAt: this.s.now() })));
    if (names === null) return { ...NO_VERSIONS, versionsUnseen: missing.length };
    const coming = missing.filter((f) => isAmong(ring, names, f.sha256)).length;
    return { versionsLeft: missing.length - coming, versionsComing: coming, versionsUnseen: 0 };
  }

  /** Après la transaction, le projet est repris. Ce qui suit se rattrape tout seul : un dossier parti entre-temps ne le défait pas. */
  private async settle(shown: ShownFolder, bound: readonly BoundFile[]): Promise<Pick<FolderTaken, 'projectId' | 'projectName' | 'missing' | 'unsettled'>> {
    const { projectId } = shown.marker;
    settleAsideFiles(this.s.db, this.s.info.directory, () => this.s.requireLockOwned());
    removePendingFiles(this.s);
    let unsettled = await this.returnToShared(projectId);
    try {
      await this.folders.settleIn(projectId);
    } catch (e) {
      if (this.s.isClosed) throw e;
      unsettled = PosError.is(e) ? e.message : 'Le rangement des fichiers n’a pas pu finir. Reprenez-le depuis la Fiche projet.';
    }
    await this.keys.ensure(projectId).catch(() => undefined);
    await this.copies.mark(this.target(shown));
    this.folders.access.requireOpen();
    return { projectId, projectName: this.s.projects.get(projectId).name, missing: bound.filter((f) => !f.found).map((f) => f.label), unsettled };
  }

  /** Dossier de documents commun réglé depuis la mise de côté (D-33) : une version qui revient y est déposée, sans rien y remplacer. */
  private async returnToShared(projectId: string): Promise<string | null> {
    const { db, info } = this.s;
    const folder = documentsFolderOf(db);
    if (folder === null) return null;
    let left = 0;
    for (const { path, origin, sha256 } of returningVersions(db, projectId)) {
      // Dans le magasin (D-500) : le projet a son dossier, ses versions n'ont rien à faire dans le dossier commun.
      if (keptDocument(db, { rel: origin, sha256, by: null }) !== null) {
        forgetFileAside(db, path);
        continue;
      }
      const target = sharedDocumentPath(db, info.directory, origin);
      const args = { source: join(info.directory, ...path.split('/')), dir: dirname(target), name: basename(target), create: true };
      const placed = await awayFromQueue(() => sharedFolders.ask(locationOf(folder), folder, 'depositNew', args)).catch(() => null);
      this.folders.access.requireOpen();
      if (placed === 'written') forgetFileAside(db, path);
      // « taken » : un fichier y est déjà, peut-être celui d'un dépôt dont la réponse s'est perdue. La note reste, rien n'est remplacé.
      else if (placed !== 'taken') left += 1;
    }
    return left === 0 ? null : `${plural(left, 'version de document n’a pas pu être remise', 'versions de documents n’ont pas pu être remises')} dans le dossier des documents. Rien n’est perdu : rebranchez ce dossier, puis reprenez de nouveau ce projet.`;
  }

  /* ------------------------------------------------------------------ Dossier, pour une reprise en cours */

  bind(shown: ShownFolder, files: readonly TrackedFile[]): Promise<BoundFile[]> {
    return this.folders.bind(shown, files);
  }
  claim(shown: ShownFolder, name: string): Promise<() => Promise<void>> {
    return this.folders.claim(shown, name);
  }

  /** Garde dans le dossier l'état d'ici, relu et déchiffré avant qu'il soit remplacé. Rend son dernier événement. */
  async keepHere(shown: ShownFolder, ring: ProjectKeyring, current: readonly SeenCopy[]): Promise<{ head: string; fileId: string; drop: (() => Promise<unknown>) | null }> {
    const target = this.target(shown);
    const within = async <T>(work: (dir: AppDir) => Promise<T>): Promise<T> => {
      const answer = await this.files.enter(target, true, work);
      if ('waiting' in answer) throw refusedBecause(answer.waiting, shown.folder);
      return answer.value;
    };
    return within(async (dir) => {
      const judge = copyJudge(this.s, this.host.secrets, this.keys, ring.folderId);
      // Copie déjà faite ici : celle d'un autre pourrait s'arrêter au même événement sans dire la même chose.
      for (const copy of current.filter((c) => c.signer.state === 'mine')) if ((await readWhole(dir, ring, judge, copy)) !== null) return { head: copy.header.history.head?.eventId ?? '', fileId: copy.fileId, drop: null };
      const made = await buildProjectCopy({ session: this.s, modules: this.host.modules, profile: this.host.profile(), secrets: this.host.secrets, keys: this.keys, projectId: target.project_id, ring });
      const { id } = made.sealed;
      const name = projectCopyFileName(this.copies.tag(target.folder_id), id);
      const drop = () => within((again) => again.remove(name, null));
      const written = await dir.write(name, made.parts, () => !this.s.isClosed);
      const reread = written && (await rereadCopy(dir, name, ring, true).catch((e: unknown) => (isUnbelievable(e) ? null : Promise.reject(e as Error))));
      if (!written || reread?.sha256 !== written.sha256 || reread.header.body.sha256 !== made.header.body.sha256) {
        await drop().catch(() => undefined);
        throw new PosError('CONFLICT', `Votre suite du projet n’a pas pu être gardée dans le dossier : la copie écrite ne se relit pas. ${UNCHANGED}`, { reason: 'notReadBack' });
      }
      return { head: made.header.history.head?.eventId ?? '', fileId: id, drop };
    });
  }
}

/** Ce qu'une écriture n'a pas pu reprendre, ou pas encore : anciennes versions de documents, liens vers un modèle absent d'ici. */
interface Written {
  versionsLeft: number;
  versionsComing: number;
  versionsUnseen: number;
  cleared: number;
}
const NO_VERSIONS = { versionsLeft: 0, versionsComing: 0, versionsUnseen: 0 };

interface Version {
  path: string;
  sha256: string;
  size: number;
}
const versionKey = (v: Version): string => `${v.path}\n${v.sha256}`;
const VERSIONS = 'SELECT v.relative_path AS path, v.sha256, v.size FROM document_versions v JOIN items i ON i.id = v.document_id WHERE i.project_id = ?';

/** Ce qu'une reprise a déjà fait dans le dossier, et comment le défaire. */
class Taking {
  bound: BoundFile[] = [];
  /** Copie qui garde la suite d'ici. */
  keep: string[] = [];
  private readonly back: (() => Promise<unknown>)[] = [];

  constructor(
    private readonly by: ProjectTakeOver,
    readonly shown: ShownFolder,
    /** Trousseau du dossier : il ouvre ce qui s'y trouve, et ferme la suite d'ici gardée à part. */
    readonly ring: ProjectKeyring,
    private readonly survey: Survey<FolderContinuation>,
    readonly seen: Set<string>,
    /** Anciennes versions que le dossier contient, par leur nom ; `null` : leur sous-dossier n'a pas pu être relevé en entier. */
    readonly versions: ReadonlySet<string> | null,
  ) {}

  /** Tout est vérifié : fichiers retrouvés dans le dossier, puis fiche au nom de cet Espace de travail. */
  async prepare(files: readonly TrackedFile[], name: string): Promise<void> {
    this.bound = await this.by.bind(this.shown, files);
    const { folderId } = this.shown.marker;
    // Fiche déjà à ce nom : rien ne commence, et une reprise coupée avant celle-ci reste notée tant qu'aucune n'est allée au bout.
    const starts = !this.by.named(this.shown);
    if (starts) this.by.noteTake(folderId, true);
    const putBack = await this.by.claim(this.shown, name).catch((e: unknown) => {
      // Un autre vient de poser sa fiche : la nôtre n'a jamais été écrite. Tout autre échec laisse un doute, et la note.
      if (starts && PosError.is(e) && (e.details as { reason?: unknown } | undefined)?.reason === 'markerPresent') this.by.noteTake(folderId, false);
      throw e;
    });
    this.back.push(async () => {
      await putBack();
      if (starts) this.by.noteTake(folderId, false);
    });
  }

  async keepLocal(here: Here): Promise<string> {
    const { head, fileId, drop } = await this.by.keepHere(this.shown, this.ring, this.survey.current);
    if (drop) this.back.push(drop);
    if (head !== here.head) throw changed();
    this.keep.push(fileId);
    return head;
  }

  /** Du plus récent au plus ancien ; un dossier parti garde ce qui y est écrit, et une nouvelle reprise repart de là. */
  async undo(): Promise<void> {
    for (const step of this.back.reverse()) await step().catch(() => undefined);
  }
}

function motiveOf(motive: string | undefined): string {
  const judged = judgeMotive(motive);
  if (judged.ok) return judged.value;
  throw new PosError('VALIDATION', judged.reason === 'motive_required' ? `Ce dossier sert à un autre Espace de travail : écrivez pourquoi vous le reprenez. ${UNCHANGED}` : PROJECT_FILE_PHRASES.motive_invalid, { reason: judged.reason });
}

/** Rangement du dossier et de ses copies, propre à l'autre poste : il se refait ici, rien n'y manque à la personne. */
const REBUILT_HERE = /^station:(project_(folder|cop(y|ies)|relays)|retention_announcements)/;

/** Ce qui ne suit pas la copie, en phrases : ce qui a un nom est nommé, le reste est compté ensemble. */
function leftBehind(notCarried: Readonly<Record<string, number>>): string[] {
  const counts = new Map<string, number>();
  for (const [key, n] of Object.entries(notCarried)) {
    if (REBUILT_HERE.test(key)) continue;
    const kind = notCarriedText(key, 1) === notCarriedText(OTHERS, 1) ? OTHERS : key;
    counts.set(kind, (counts.get(kind) ?? 0) + n);
  }
  return [...counts].map(([key, n]) => notCarriedText(key, n));
}
const OTHERS = 'others';

/** Ce qui est attaché à un élément retiré et que la copie ne porte pas. Rien n'est effacé : tout revient avec cette suite. */
const STAYS_HERE: Record<string, [one: string, many: string]> = {
  timesheets_entries: ['temps passé', 'temps passés'],
  timesheets_remaining: ['reste à faire en heures', 'restes à faire en heures'],
  resources_assignments: ['affectation de personne', 'affectations de personnes'],
  personal_reminders: ['rappel que vous avez posé', 'rappels que vous avez posés'],
  meeting_private_notes: ['note privée', 'notes privées'],
  recordings: ['enregistrement sonore', 'enregistrements sonores'],
  recording_transcripts: ['transcription', 'transcriptions'],
  links: ['lien avec un autre projet', 'liens avec d’autres projets'],
  meeting_minutes_drafts: ['brouillon de compte rendu tiré d’un enregistrement', 'brouillons de compte rendu tirés d’un enregistrement'],
  document_versions: ['version enregistrée d’un document', 'versions enregistrées de documents'],
  files: ['document ou pièce jointe, dont le fichier reste où il est', 'documents ou pièces jointes, dont les fichiers restent où ils sont'],
};
const staysHereLines = (left: Readonly<Record<string, number>>): string[] => Object.entries(left).map(([table, n]) => plural(n, ...STAYS_HERE[table]!));

const clearedLines = (n: number): string[] =>
  n === 0 ? [] : [`${plural(n, 'document n’est plus relié à son modèle, qui n’existe', 'documents ne sont plus reliés à leur modèle, qui n’existe')} pas dans cet Espace de travail.`];

/** Trois titres au plus, puis le nombre des autres. */
const named = (titles: readonly string[]): string =>
  titles.slice(0, 3).map((t) => `« ${displayText(t)} »`).join(', ') + (titles.length > 3 ? ` et ${plural(titles.length - 3, 'autre', 'autres')}` : '');

/** Supprimé pour de bon ici, et encore dans la copie : dit avant le choix. */
function returningLines(titles: readonly string[]): string[] {
  if (titles.length === 0) return [];
  return [`Vous avez supprimé pour de bon ${named(titles)}. ${titles.length === 1 ? 'Cette copie le contient encore : il reviendra.' : 'Cette copie les contient encore : ils reviendront.'}`];
}

/** Supprimé pour de bon dans l'autre suite, et encore ici : dit avant le choix. */
function erasedLines(titles: readonly string[]): string[] {
  if (titles.length === 0) return [];
  return [`Supprimé pour de bon dans cette copie : ${named(titles)}. ${titles.length === 1 ? 'Il disparaîtra aussi d’ici.' : 'Ils disparaîtront aussi d’ici.'}`];
}

async function holderIn(dir: AppDir): Promise<{ account: string; at: string } | null> {
  const bytes = await dir.small(PROJECT_HOLDER_FILE, PROJECT_HOLDER_MAX_BYTES);
  return bytes instanceof Buffer ? parseProjectHolder(bytes) : null;
}

/** Les deux postes n'ont pas la même version : dit quoi installer, et sur lequel. */
function problemOf(e: PosError, read: ReadFile): string {
  const { reason, side } = (e.details ?? {}) as { reason?: unknown; side?: unknown };
  if (reason !== 'schema_differs') return e.message;
  const { appVersion, createdAt } = read.header;
  const made = `Cette copie du ${formatDateFr(toIsoDate(new Date(createdAt)))} a été faite avec la version ${displayText(appVersion)} de Project OS`;
  if (side === 'file-newer') return `${made}, plus récente que la vôtre. Mettez Project OS à jour sur cet ordinateur, puis recommencez. ${UNCHANGED}`;
  return `${made}, qui n’est pas la vôtre. Mettez à jour l’autre ordinateur, ouvrez-y le projet, puis recommencez. S’il est perdu, installez ici cette version, reprenez le projet, puis mettez à jour. ${UNCHANGED}`;
}
