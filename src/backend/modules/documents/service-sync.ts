/**
 * Documents — relevé des copies modifiées hors application et documents OneNote (US-053).
 */
import { basename, extname } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { MAX_ONE_INPUT_BYTES } from '../../../core/documents/one';
import { sha256 } from '../../util/hash';
import { ONE_TOO_LARGE_NOTE, oneBeyondReader } from './one';
import { projectWriteRefusal } from '../../../core/domain/project-trash';
import { DOCUMENT_ENTITY, type DetailsRow, type ExternalChange, type ExternalSyncParams, type ExternalSyncRefusal, type OneExternalSnapshot, type PreparedPieceContent, type ReleveStaging, type SyncMode, syncModeOf } from './service-support';
import { type StagedFile, capacityNote, copyReadRefusal, copyToNewFile, folderLinkRefusal, readOneCopy, removeQuietly, removeTemp } from './copy-io';
import { DocumentVersions, presentIn } from './service-versions';
import { statSync } from '../../util/fs';
import { awaitedState } from '../../workspace/awaited-contents';
import { projectFoldersOf } from '../../workspace/project-folders';

/** Dossier tenu à plusieurs : un fichier modifié sans Project OS est enregistré par l'ordinateur qui tient le dossier après ce repos. */
export const FOLDER_REST_MS = 15 * 60_000;
/** Dossier tenu à plusieurs : attente de la version qu'un collègue avait enregistrée dans le fichier que la personne a ouvert. */
const SEEN_WAIT_MS = 10 * 60_000;
/** Dossier tenu à plusieurs : après l'ouverture de Project OS, attente de ce que les collègues ont écrit pendant qu'il était fermé. */
export const DOCUMENT_TIMES = { backMs: 2 * 60_000 };

/** Couche du relevé des copies du service des documents (voir `service.ts`). */
export abstract class DocumentSync extends DocumentVersions {
  private readonly startedAt = Date.parse(this.s.now());

  /**
   * *Préparer* le relevé de la copie de travail modifiée hors application (premier des trois temps, C3) : décision prise
   * sur les octets relus, copie en flux à côté des versions, empreinte et texte calculés ; **aucune écriture** dans la base
   * ni sur les versions. `null` si inchangée ou absente. Le temporaire (`staged.path`) est à retirer par l'appelant.
   * La copie se compare à **sa base** (de quelle version elle vient), plus à la dernière version (C4) : une version arrivée
   * d'un autre poste ne fait pas passer une copie intacte pour une modification. Copie OneNote : relue par le lecteur
   * asynchrone (gestionnaire du module) jusqu'à 16 Mio ; au-delà, relevée ici sans lecteur, sans texte, avec la note de la
   * décision (T2c, D-SD-14 A).
   */
  protected prepareReleve(documentId: string, mode: SyncMode): ReleveStaging | null {
    const details = this.details(documentId);
    if (!details) return null;
    const rows = this.versionRows(documentId);
    const latest = rows[rows.length - 1];
    if (!latest) return null;
    // Dossier du projet injoignable (D-485) : passé au retour dans l'application, refusé sur demande ou avant un remplacement.
    const unreachable = this.projectPlace(details.working_path) === null ? null : this.folderRefusal(details.project_id);
    if (unreachable) {
      if (mode === 'automatic') return null;
      throw unreachable;
    }
    const workingPath = this.abs(details.working_path);
    // Décision déjà prise à l'instant par le relevé d'un projet (octets relus, `needsRelease`) : la copie à côté, validée
    // par son empreinte ci-dessous, tranche — la copie n'est pas relue une seconde fois.
    const vouched = this.vouched.delete(documentId);
    const isOne = extname(workingPath).toLowerCase() === '.one';
    // Lien à la place de la copie ou d'un dossier au-dessus d'elle (D229-COPIES-SANS-LIEN, décisions (A) et (C)) : jamais
    // lu. Relevé automatique : passé, comme une copie verrouillée ; relevé demandé ou conservation : refusé ; l'ouverture
    // recrée une copie remplacée par un lien (`pathToOpen`).
    const workingLink = this.copyLink(details.working_path);
    if (workingLink) {
      if (mode === 'automatic') return null;
      // Cause « disque monté sans lettre » : le texte de la règle (quoi faire, où) ; sinon le refus d'origine (`copyReadRefusal` inchangée).
      const mount = this.placeRefusalOf(workingLink);
      if (mount) throw folderLinkRefusal(workingLink, this.abs(`files/documents/${details.document_id}`), false, mount);
      throw copyReadRefusal(isOne, 'ELOOP');
    }
    // Dossier où le relevé écrit (`versions/`) remplacé par un lien (décision (4)) : rien n'y est écrit, avant même de
    // relire la copie ; relevé automatique : passé.
    const folderLink = this.stores(details.project_id) ? null : this.copyLink(`files/documents/${details.document_id}/versions`);
    if (folderLink) {
      if (mode === 'automatic') return null;
      throw folderLinkRefusal(folderLink, this.abs(`files/documents/${details.document_id}`), false, this.placeRefusalOf(folderLink));
    }
    this.followCommonCopy(details, mode === 'automatic');
    let check = vouched ? 'different' : this.checkCopy(details, latest, mode === 'automatic');
    if (check === 'different' && this.isSettledTogether(details, mode)) check = 'same';
    if (check === 'different' && mode !== 'automatic') this.refuseOngoing(details);
    if (check === 'unreadable' && mode === 'refuse') {
      throw new PosError('INTERNAL', 'La copie de travail est présente mais n’a pas pu être relue (fichier verrouillé par l’éditeur, droits ?) : rien n’a été remplacé ni figé. Fermez-la ou rétablissez sa lecture, puis réessayez.', { path: workingPath });
    }
    if (check !== 'different') return null;
    const oneRefusal = () => new PosError('UNSUPPORTED', 'Cette copie OneNote a changé. Actualisez les documents pour la relire avant de créer une version ; la copie modifiée est conservée.');
    if (isOne && !oneBeyondReader(workingPath)) throw oneRefusal();
    // Copie en flux, à côté des versions quand elle y est ensuite publiée.
    const temp = this.provisional(`files/documents/${details.document_id}/versions`, '.releve-');
    // Lien jamais suivi, quel que soit le format (D229-COPIES-SANS-LIEN).
    const copied = copyToNewFile(workingPath, temp, 'la modification n’a pas été enregistrée comme version et reste sur le disque', { noFollow: true });
    if (typeof copied !== 'object') {
      // Verrou posé entre le contrôle et la lecture (éditeur qui enregistre), copie disparue ou changée pendant la
      // lecture, lien posé dans l'intervalle : le relevé passe la copie, relevée une fois lisible (un lien y est alors
      // refusé, ci-dessus).
      if (mode !== 'refuse') return null;
      throw new PosError('INTERNAL', 'La copie de travail modifiée n’a pas pu être lue (fichier encore verrouillé par l’éditeur ?). Réessayez après l’avoir fermée.', { path: workingPath });
    }
    const staged: StagedFile = { path: temp, ...copied };
    try {
      // Décision validée par les octets lus : une copie revenue au contenu de la dernière version ne crée pas de version.
      if (staged.sha256 === latest.sha256) {
        this.digests.delete(workingPath);
        removeTemp(temp);
        return null;
      }
      // Copie OneNote revenue à 16 Mio au plus entre le relevé de sa taille et sa copie : elle relève du lecteur.
      if (isOne && staged.size <= MAX_ONE_INPUT_BYTES) throw oneRefusal();
      // Texte lu sur les octets copiés, jamais sur la copie (un lien posé pendant la copie, D229-COPIES-SANS-LIEN (D)).
      const text = isOne ? '' : this.textOf(staged.path, workingPath);
      const note = isOne ? ONE_TOO_LARGE_NOTE : capacityNote(workingPath, staged.size);
      return { documentId, staged, text, note };
    } catch (e) {
      removeTemp(temp);
      throw e;
    }
  }

  /**
   * Enregistre la copie de travail modifiée hors application comme nouvelle version ; `null` si inchangée ou absente.
   * Ce relevé crée une version (« Relire », « Vérifier les fichiers modifiés », retour dans l'application) ; `mode` dit
   * lequel (`SyncMode`). Décision prise sur les octets relus, jamais sur une empreinte mémorisée, sauf en mode
   * `automatic` (relevé d'un projet au retour dans l'application, que personne n'a demandé) : une copie dont l'identité
   * complète n'a pas bougé depuis une lecture faite plus de `DIGEST_REUSE.recentChangeMs` après ses deux dates n'est pas
   * relue (`reusableStamp`). Une modification manquée ainsi (dates remises à dessein) n'est que différée. Copie présente
   * mais illisible (droits, verrou d'un éditeur) : passée par le relevé, refus en mode `refuse`. Aucune borne de taille
   * (D-SD-5) : la copie est copiée en flux (`copyToNewFile`), jamais chargée en mémoire. Une version conservée par copie, une
   * seule transaction.
   */
  protected syncOne(documentId: string, mode: SyncMode): ExternalChange | null {
    const prep = this.prepareReleve(documentId, mode);
    if (!prep) return null;
    const written: string[] = [];
    try {
      return this.inOneInstant(() => {
        const c = this.docContext(documentId);
        // Un document archivé, supprimé ou d'un projet clôturé n'accepte pas de nouvelle version : signalé tel quel.
        if (c.item.deletedAt || !c.details || c.details.archived_at || projectWriteRefusal(c.project) !== null || this.s.handedBack(c.project.id)) return null; // F3D : une copie rendue se traite comme un projet clos
        const plan = this.planFileVersion(c.item, c.details, prep.staged, 'external', prep.text, prep.note, this.nextVersion(documentId));
        this.writeVersion(plan, c.details, written);
        this.settleOpening(c.details, prep.staged.sha256);
        this.digests.delete(this.abs(c.details.working_path));
        this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, 'external_change', `Modification hors application enregistrée comme version ${plan.number}`, { ref: c.item.ref, version: plan.number });
        return { documentId, ref: c.item.ref, version: plan.number };
      });
    } catch (e) {
      for (const f of written) removeQuietly(f);
      throw e;
    } finally {
      removeTemp(prep.staged.path);
    }
  }

  /**
   * Vrai si le relevé de ce projet doit créer une version pour ce document (même décision que `prepareReleve`, sans rien
   * copier ni écrire) : le relevé d'un projet n'ouvre une opération que pour les documents modifiés (une opération par
   * document, chacune rejouée sur les autres postes).
   */
  /**
   * Le relevé d'un projet garantit l'avis de `needsRelease` pour l'opération « un document » qu'il lance aussitôt
   * (`vouch`), puis le retire (`false`) : l'avis ne survit jamais à cette opération.
   */
  vouchForRelease(documentId: string, vouch: boolean): void {
    if (vouch) this.vouched.add(documentId);
    else this.vouched.delete(documentId);
  }

  needsRelease(documentId: string, mode: SyncMode): boolean {
    const details = this.details(documentId);
    const rows = this.versionRows(documentId);
    const latest = rows[rows.length - 1];
    if (!details || !latest || details.archived_at) return false;
    if (this.projectPlace(details.working_path) !== null && this.folderRefusal(details.project_id) !== null) return mode !== 'automatic';
    // Copie-lien, ou dossier des versions remplacé par un lien : relevé demandé, le document est relevé pour que son refus
    // soit dit (`prepareReleve`) ; automatique, passé.
    if (this.copyLink(details.working_path) || (!this.stores(details.project_id) && this.copyLink(`files/documents/${documentId}/versions`))) return mode !== 'automatic';
    this.followCommonCopy(details, mode === 'automatic');
    const different = this.checkCopy(details, latest, mode === 'automatic') === 'different';
    if (!different && this.isLockToCheck(documentId)) this.isOpenInProgram(documentId);
    return different && !this.isSettledTogether(details, mode);
  }

  /**
   * Dossier tenu à plusieurs (D-538) : ce contenu, différent de la copie connue, n'est pas à enregistrer ici. C'est une version déjà connue, ou bien,
   * au retour dans l'application, un document que quelqu'un d'autre a ouvert : son ordinateur l'enregistrera. Fait sans Project OS, il ne le serait
   * jamais : l'ordinateur qui tient le dossier s'en charge quand le fichier ne bouge plus. Une demande de la personne l'enregistre toujours.
   */
  private isSettledTogether(details: DetailsRow, mode: SyncMode): boolean {
    const together = projectFoldersOf(this.s.db)?.together(details.project_id) ?? null;
    if (together === null || this.projectPlace(details.working_path) === null) return false;
    const id = details.document_id;
    const path = this.abs(details.working_path);
    const open = this.lookAtLock(id, path);
    if (this.followFolder(details) !== null) {
      if (!open) this.closeIfDone(id);
      return true;
    }
    // Demandé, ou avant un remplacement : ce qui est là est gardé (`refuseOngoing` pour le texte en cours d'un collègue).
    if (mode !== 'automatic') return false;
    // Tenu par un logiciel, ici ou ailleurs : ce texte n'est peut-être pas fini, ni de la personne d'ici.
    if (open) return true;
    const opening = this.openingOf(id);
    // Le texte était déjà là quand la personne a ouvert le document : il n'est pas d'elle.
    const now = this.digestNow(path);
    if (opening === null || now === opening.seen) return !together.keeper || Date.now() - statSync(path).mtimeMs < FOLDER_REST_MS;
    // Son logiciel, vu ouvert avant la fermeture de Project OS, ne l'est plus : un collègue a pu écrire depuis, et sa version est peut-être en chemin.
    if (opening.locked && opening.at < this.startedAt && Date.parse(this.s.now()) - this.startedAt < DOCUMENT_TIMES.backMs) return true;
    // La version que la personne avait sous les yeux est d'un collègue et n'est pas encore arrivée : enregistrée tout de suite, la sienne paraîtrait faite à part.
    const waits = !this.versionRows(id).some((v) => v.sha256 === opening.seen) && Date.parse(this.s.now()) - opening.at < SEEN_WAIT_MS;
    if (waits && opening.written !== now) this.noteOpened('UPDATE document_openings SET written = ? WHERE document_id = ?', now, id);
    return waits;
  }

  /** Dossier tenu à plusieurs : un relevé demandé, un archivage ou un remplacement laisse le texte en cours dans le logiciel d'un collègue, et le dit. */
  private refuseOngoing(details: DetailsRow): void {
    const path = this.abs(details.working_path);
    if (projectFoldersOf(this.s.db)?.together(details.project_id) == null || this.openingOf(details.document_id) !== null || !this.isOpenElsewhere(path)) return;
    throw new PosError('CONFLICT', `« ${basename(path)} » est ouvert dans un autre logiciel, ici ou chez un collègue. Attendez qu’il soit fermé, puis réessayez. Rien n’a été enregistré.`, { projectFolder: true, documentOpen: true, documentId: details.document_id });
  }

  /** Documents du dossier dont la copie ne part pas, ici, de la dernière version. */
  lateCopies(projectId: string): string[] {
    return this.s.db
      .all<{ id: string; path: string }>(
        `SELECT d.document_id AS id, d.working_path AS path FROM document_details d JOIN items i ON i.id = d.document_id LEFT JOIN document_working_copies w ON w.document_id = d.document_id
         WHERE d.project_id = ? AND d.archived_at IS NULL AND i.deleted_at IS NULL
           AND w.base_version_id IS NOT (SELECT v.id FROM document_versions v WHERE v.document_id = d.document_id ORDER BY v.version DESC LIMIT 1)`,
        projectId,
      )
      .filter((d) => this.projectPlace(d.path) !== null)
      .map((d) => d.id);
  }

  /** Documents du projet dont la copie est dans son dossier. */
  folderCopies(projectId: string): string[] {
    return this.s.db.all<{ id: string; path: string }>('SELECT document_id AS id, working_path AS path FROM document_details WHERE project_id = ?', projectId).filter((d) => this.projectPlace(d.path) !== null).map((d) => d.id);
  }

  /** Dossier choisi de nouveau, resté tel quel entre-temps : sa copie part de la version dont elle a le contenu, et l'ouvrir la remettra à jour. */
  rebindCopy(documentId: string): void {
    const details = this.details(documentId);
    if (!details || this.copyLink(details.working_path) !== null) return;
    const path = this.abs(details.working_path);
    const found = this.versionRows(documentId).findLast((v) => this.checkFile(path, v, false) === 'same');
    if (found !== undefined && this.baseOf(documentId)?.versionId !== found.id) this.s.tx(() => this.setBase(documentId, found));
  }

  /**
   * Note de quelle version part la copie du dossier ; `refresh` : la remplace par la dernière, si son contenu est une version gardée. Un document
   * ouvert dans un autre logiciel est laissé : ce qui y sera enregistré part de la version ouverte.
   */
  followCopy(documentId: string, refresh: boolean): void {
    const details = this.details(documentId);
    const latest = this.versionRows(documentId).at(-1);
    if (!details || !latest || this.folderRefusal(details.project_id) !== null || this.copyLink(details.working_path) !== null) return;
    const path = this.abs(details.working_path);
    if (!presentIn(path) || this.lookAtLock(documentId, path)) return;
    const found = this.followFolder(details);
    if (found === null || !refresh || found.id === latest.id) return;
    if (awaitedState(this.s.db, latest.sha256, { source: 'document_versions', owner: latest.id }) !== null) return;
    this.restoreWorkingCopy(latest, this.absWrite(details.working_path), 'la copie du dossier n’est pas remise à jour');
    this.digests.delete(path);
  }

  /**
   * Relevé des modifications hors application (copies OneNote : gestionnaire du module, lecteur asynchrone). « Relire »
   * un document et « Vérifier les fichiers modifiés » relisent chaque copie en entier ; le relevé automatique au retour
   * dans l'application (`automatic`) ne relit que les copies dont l'identité a bougé ou est trop récente (`syncOne`). Une
   * copie illisible, ou verrouillée pendant sa lecture, est passée sans erreur : le relevé d'un projet ne s'arrête pas
   * sur un document ouvert dans un éditeur qui le verrouille ; un document refusé (copie trop volumineuse, sur demande)
   * ne l'arrête pas non plus, il est signalé à la fin (`externalSyncResult`). `ids` : documents déjà énumérés par
   * l'appelant (`externalSyncIds`), pour ne pas parcourir le projet deux fois.
   */
  syncExternal(p: ExternalSyncParams, ids = this.externalSyncIds(p)): ExternalChange[] {
    const mode = syncModeOf(p);
    const recorded: ExternalChange[] = [];
    const refused: ExternalSyncRefusal[] = [];
    for (const id of ids) {
      try {
        const r = this.syncOne(id, mode);
        if (r) recorded.push(r);
      } catch (e) {
        if (!PosError.is(e)) throw e;
        refused.push({ documentId: id, error: e });
      }
    }
    return this.externalSyncResult(p, recorded, refused);
  }

  /** Relevé d'un document ordinaire dans un relevé qui compte des copies OneNote (gestionnaire) : règle de `syncExternal`. */
  syncExternalDocument(documentId: string, p: ExternalSyncParams): ExternalChange | null {
    return this.syncOne(documentId, syncModeOf(p));
  }

  /**
   * Issue du relevé : les versions enregistrées, ou le refus. « Relire » un document rend le refus de ce document tel
   * quel. Le relevé d'un projet a continué après un document refusé (copie OneNote que le lecteur refuse, copie trop
   * volumineuse sur demande) : il rend alors un seul refus, qui nomme chaque document en cause avec son motif, puis les
   * versions enregistrées pour les autres — rien n'est tu, et ces versions restent (la liste les montre aussi).
   */
  externalSyncResult(p: ExternalSyncParams, recorded: ExternalChange[], refused: ExternalSyncRefusal[]): ExternalChange[] {
    const first = refused[0];
    if (!first) return recorded;
    if ('documentId' in p) throw first.error;
    const label = (id: string) => {
      const item = this.s.items.get(id);
      return `${item.ref} « ${item.title} »`;
    };
    const head = refused.length === 1 ? 'Un document n’a pas été relevé' : `${refused.length} documents n’ont pas été relevés`;
    const reasons = refused.map((r) => `${label(r.documentId)} : ${r.error.message}`).join(' ');
    const kept = recorded.length ? ` Modifications enregistrées pour les autres documents : ${recorded.map((r) => `${r.ref} (version ${r.version})`).join(', ')}.` : '';
    throw new PosError(first.error.code, `${head} — ${reasons}${kept}`, { recorded, refused: refused.map((r) => ({ documentId: r.documentId, code: r.error.code })) });
  }

  /**
   * Documents d'un projet que le relevé parcourt : ceux de `list` qui ont une copie de travail (non archivés ni
   * supprimés), dans le même ordre (le plus récent d'abord), sans calculer leur résumé — `list` contrôlait chaque copie,
   * que le relevé contrôle ensuite lui-même (une copie tout juste enregistrée était ainsi relue trois fois par retour).
   */
  externalSyncIds(p: ExternalSyncParams): string[] {
    if ('documentId' in p) return [p.documentId];
    const rows = this.s.db.all<{ id: string; latest: string | null }>(
      'SELECT d.document_id AS id, (SELECT MAX(v.created_at) FROM document_versions v WHERE v.document_id = d.document_id) AS latest FROM document_details d WHERE d.project_id = ? AND d.archived_at IS NULL',
      p.projectId,
    );
    const latest = new Map(rows.map((r) => [r.id, r.latest]));
    return this.s.items
      .listReadable({ projectId: p.projectId, ids: [...latest.keys()] })
      .map((item) => {
        const at = latest.get(item.id);
        return { id: item.id, updatedAt: at && at > item.updatedAt ? at : item.updatedAt };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((d) => d.id);
  }

  isOneDocument(documentId: string): boolean {
    const details = this.details(documentId);
    return !!details && extname(details.working_path).toLowerCase() === '.one';
  }

  /**
   * Copie de travail OneNote au-delà de la capacité du lecteur (taille relevée sans suivre les liens, avant toute
   * lecture ; T2c, D-SD-14 A) : le relevé la prend par le chemin « trop gros pour le lecteur » (`syncOne`), sans lecteur.
   */
  oneCopyBeyondReader(documentId: string): boolean {
    const details = this.details(documentId);
    if (!details || extname(details.working_path).toLowerCase() !== '.one') return false;
    // Dossier du projet injoignable : rien à lire, le relevé ordinaire dit le refus.
    if (this.projectPlace(details.working_path) !== null && this.folderRefusal(details.project_id) !== null) return true;
    return oneBeyondReader(this.abs(details.working_path));
  }

  /**
   * Capture une copie ONE ; aucun traitement externe ni écriture ici. `p` : relevé qui la demande (« Relire » par défaut) ;
   * seul le relevé automatique au retour admet l'identité réutilisable, comme pour les autres copies (`syncOne`).
   */
  oneExternalSnapshot(documentId: string, p: ExternalSyncParams = { documentId }): OneExternalSnapshot | null {
    const c = this.docContext(documentId);
    if (!c.details || extname(c.details.working_path).toLowerCase() !== '.one') return null;
    if (c.item.deletedAt || c.details.archived_at || projectWriteRefusal(c.project) !== null || this.s.handedBack(c.project.id)) return null; // F3D : se tait, ne lève pas
    const rows = this.versionRows(documentId), latest = rows[rows.length - 1];
    // Relevé qui décide de créer une version : octets relus (hors relevé automatique, sur une identité qui n'a pas bougé) ;
    // les octets capturés sont comparés à la dernière version ci-dessous, puis dans la transaction.
    // Copie-lien (D229-COPIES-SANS-LIEN) : passée au relevé automatique ; sur demande, refus d'origine du lecteur borné
    // (`readOneCopy`, lien jamais suivi : ELOOP), ou le même texte pour un lien de dossier, que l'ouverture suivrait.
    const link = latest ? this.copyLink(c.details.working_path) : null;
    if (link && syncModeOf(p) === 'automatic') return null;
    if (!latest || (!link && this.workingStatus(c.details, latest, syncModeOf(p) === 'automatic') !== 'modified')) return null;
    // Dossier tenu à plusieurs : mêmes règles que pour les autres formats (`prepareReleve`).
    if (!link && this.isSettledTogether(c.details, syncModeOf(p))) return null;
    this.assertDocWritable(c);
    if (!link && syncModeOf(p) === 'explicit') this.refuseOngoing(c.details);
    const path = this.abs(c.details.working_path);
    if (link && link !== path) throw copyReadRefusal(true, 'ELOOP');
    const bytes = readOneCopy(path);
    const sha = sha256(bytes);
    // Décision validée par les octets lus : une copie revenue au contenu de la dernière version n'est pas relue.
    if (sha === latest.sha256) {
      this.digests.delete(path);
      return null;
    }
    return { documentId, relativePath: c.details.working_path, previousVersionId: latest.id, source: { bytes, sha256: sha, sourceName: basename(path) } };
  }

  /** Le handler a revalidé la session et le profil après lecture ; la transaction revalide la copie/version. */
  syncPreparedOne(snapshot: OneExternalSnapshot, read: PreparedPieceContent): ExternalChange {
    const written: string[] = [];
    try {
      return this.inOneInstant(() => {
        const c = this.docContext(snapshot.documentId);
        this.assertDocWritable(c);
        const rows = this.versionRows(snapshot.documentId), latest = rows[rows.length - 1];
        if (!c.details || c.details.working_path !== snapshot.relativePath || latest?.id !== snapshot.previousVersionId) throw new PosError('CONFLICT', 'La version du document a changé pendant la lecture OneNote. Actualisez les documents.');
        const path = this.abs(c.details.working_path);
        const current = readOneCopy(path);
        if (sha256(current) !== snapshot.source.sha256 || read.sha256 !== snapshot.source.sha256) throw new PosError('CONFLICT', 'La copie OneNote a changé pendant sa lecture. Aucune version n’a été créée ; actualisez les documents.');
        const { content, text } = this.importedContent(path, read);
        const plan = this.planFileVersion(c.item, c.details, content, 'external', text, read.note, this.nextVersion(c.item.id));
        this.writeVersion(plan, c.details, written);
        this.settleOpening(c.details, read.sha256);
        this.digests.delete(path);
        this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, 'external_change', `Modification hors application enregistrée comme version ${plan.number}`, { ref: c.item.ref, version: plan.number });
        return { documentId: c.item.id, ref: c.item.ref, version: plan.number };
      });
    } catch (e) {
      for (const path of written) removeQuietly(path);
      throw e;
    }
  }
}
