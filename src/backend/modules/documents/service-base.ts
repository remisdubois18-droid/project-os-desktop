/**
 * Documents — socle du service : chemins de l'espace, empreintes, place des dossiers, sources choisies, lignes et historique (US-053).
 */
import { constants, copyFileSync, isMissingFact, linkSync, lstatSync, readdirSync,rmSync, statSync, unlinkSync, type BigIntStats, type Stats } from '../../util/fs';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { Binding, TemplateSlot, TemplateVersion } from '../../../core/contracts/api/documents';
import type { Item, Project } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { isMarkedField, methodWords } from '../../../core/documents/sources';
import { shownField } from '../../../core/domain/amount-fields';
import { templateServes, type Serving } from '../../../core/documents/template-serving';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { maxSemver } from '../../../core/domain/semver';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import { runInWorkDirectory } from '../../util/files';
import { readBoundedFd, readBoundedFile, refuseSymbolicLink } from '../../util/bounded-file';
import { type ChosenSourceOptions, type ChosenSourceUse, onWindows, withCheckedSource } from '../../util/checked-source';
import { COPY_PLACE, copyReads, isPlacePart, samePlace, walkPlaceSync } from '../../util/place';
import type { Citer } from '../../workspace/awaited-contents';
import { mountLabelOf, mountPermitted } from '../../workspace/mount-port';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { onShares } from '../../workspace/share-run';
import { adapterFor, adapterOf } from './adapters';
import { assertFolderWritable, missingRefusal, noteUnread, resolveDocumentPath } from './folder';
import { READ_TOOL_MAX_BYTES } from './package';
import { readerFor } from './readers';
import { documentPath, documentsFolderOf } from '../../workspace/integrity';
import { projectFoldersOf, type ProjectFilePlace } from '../../workspace/project-folders';
import { storesDocuments } from '../../workspace/document-contents';
import { editorLocksOf, nameKey } from '../../workspace/editor-locks';
import { wasShared } from '../../workspace/shared-projects';
import { keepContent } from '../../workspace/keep-content';
import { keptContentsOf } from '../../workspace/kept-contents';
import { freshTemporary } from '../../util/temp-files';
import { isMinutesTemplate } from '../../../core/documents/minutes-sources';
import type { MeetingDetail } from '../../../core/contracts/api/meetings';
import { templateZone } from './origin-mark';
import { type DetailsRow, type MountRefusal, type PlaceRefusal, type TemplateRow, type TemplateVersionRow, type VersionRow, fileSize, identityOf, isAbsent, readDigest, reusableStamp } from './service-support';
import { type FileState, fileState } from './damaged-copy';
import { type CopyOutcome, type FileCheck, type StagedFile, type TemplateGesture, atItsPlace, chosenSourceLink, copyCheckedTo, copyFdToNewFile, copyWriteFailure, folderLinkRefusal, hasOtherName, linkTookPlace, removeQuietly, removeTemp, templateLinkRefusal } from './copy-io';
import { temporaryFolder } from '../../util/private-dir';

/** Socle commun des couches du service des documents (voir `service.ts`). */
export abstract class DocumentServiceBase {
  /**
   * Empreintes resservies (chemin → identité réutilisable, empreinte des octets) à l'**affichage** : la fiche, la liste,
   * la recherche et la colonne « À examiner » ne relisent pas à chaque appel tous les fichiers d'un projet. Une empreinte
   * périmée (identité inchangée malgré une écriture : pas d'horloge NTFS, mise à jour différée des dates ou dates remises
   * à dessein ; hypothèses sous Windows) y fausse l'affichage : marque « intact » d'une version, état de la copie de
   * travail. Une seule décision s'y fie, sans que personne l'ait demandée : le relevé automatique d'un projet au retour
   * dans l'application (`syncOne`, mode `automatic`), qui ne relit pas une copie dont l'identité n'a pas bougé ; une
   * modification ainsi manquée n'est que différée.
   *
   * Toute autre décision relit les octets (`checkFile` sans réutilisation, ou `restoreWorkingCopy`) :
   * - usage d'un fichier : modèle (aperçu, génération, relecture, copie, export), version ouverte, prévisualisée ou
   *   exportée (`pathToOpen`, `versionFile`), version dont les valeurs sont comparées aux données ou y sont reportées
   *   (divergences, UC-28), dernière version recopiée pour recréer une copie de travail absente ;
   * - création d'une version demandée par la personne : « Relire » un document, « Vérifier les fichiers modifiés » d'un
   *   projet, copie OneNote relevée sur une telle demande ;
   * - conservation avant remplacement ou gel : génération, import d'une version, archivage ; une copie présente mais
   *   illisible y est refusée, jamais prise pour absente (le relevé la passe : elle reste sur le disque).
   * Le contrôle précède l'usage par chemin (adaptateur, lecteur, éditeur) : un intervalle résiduel subsiste entre les
   * deux, sauf pour la recréation de la copie de travail, qui écrit les octets contrôlés eux-mêmes. Hors de ce service,
   * la clôture du projet et le passage d'un document à un état « terminé » (validation) ne relèvent pas la copie de
   * travail : une modification non relevée reste sur le disque, hors des versions (point ouvert).
   *
   * Coût mesuré (2026-10-16, poste Linux d'essai, fichiers en mémoire (tmpfs) : calcul SHA-256 seul, sans instructions
   * dédiées, environ 340 Mo/s) : relire un fichier de 20 Mo prend 58 à 68 ms, contre 0,1 ms quand la mémoire est
   * admise ; « Relire » un document de 20 Mo, de même (0,3 ms avant) ; relevé d'un projet de 6 documents de 20 Mo relu
   * en entier, 357 à 370 ms (1,8 ms avant) — mesure faite sur l'ancien relevé au retour ; un clic sur « Vérifier les
   * fichiers modifiés » relit de même chaque copie et devrait coûter autant (déduit, non mesuré), processus principal
   * occupé ; le relevé automatique au retour ne relit que les copies dont l'identité a bougé ou trop récentes
   * pour être mémorisées ; archivage, environ 60 ms de plus ; recréation d'une copie, environ 50 ms de plus. Aucune
   * borne de taille d'un document (D-SD-5) : copies et versions sont lues et écrites en flux (`copyToNewFile`), jamais
   * chargées en mémoire ; le coût croît avec la taille du fichier. Limite, sans traitement propre aux
   * partages réseau : sur un lecteur réseau, chaque décision lit tout le fichier à distance (20 Mo à 100 Mbit/s :
   * environ 1,7 s, calcul non mesuré), et une vérification demandée lit ainsi toutes les copies de travail du projet.
   */
  protected readonly digests = new Map<string, { stamp: string; sha: string }>();
  /** État déjà lu d'un fichier (`fileState`), resservi à l'affichage tant que son identité n'a pas bougé. */
  private readonly states = new Map<string, { stamp: string; state: FileState }>();
  /** Documents dont le relevé d'un projet vient de relire la copie modifiée (voir `vouchForRelease`). */
  protected readonly vouched = new Set<string>();

  constructor(protected readonly s: WorkspaceSession) {}

  /** `files/documents/…` se résout sous le « Dossier des documents » de ce poste s'il est réglé (P4B), le reste dans l'espace. */
  protected abs(relative: string): string {
    return resolveDocumentPath(this.s.db, this.s.info.directory, relative);
  }

  /** Fichier d'une version, d'un modèle ou d'un fichier d'origine : voir `documentPath`. */
  protected contentPath(r: { id: string; relative_path: string; sha256: string }, source: Citer['source']): string {
    return documentPath(this.s.db, this.s.info.directory, { rel: r.relative_path, sha256: r.sha256, by: { source, owner: r.id } });
  }

  /**
   * Nom d'un fichier provisoire d'un geste : dans le dossier privé du poste, retiré au plus tard à la fermeture ; dans `dir`, près de sa
   * place, quand il peut devoir être publié dans le dossier commun.
   */
  protected provisional(dir: string, start: string): string {
    const contents = documentsFolderOf(this.s.db) === null ? keptContentsOf(this.s.db) : null;
    return freshTemporary(contents === null ? this.absWrite(dir) : contents.privateDir(), start);
  }

  /** Les versions neuves de ce projet (`null` : les modèles) vont dans le magasin, pas dans un fichier en clair. */
  protected stores(projectId: string | null): boolean {
    return storesDocuments(this.s.db, projectId, documentsFolderOf(this.s.db));
  }

  /** Range un contenu dans le magasin ; un échec du disque est dit comme celui d'une version. */
  protected keep(content: Buffer | StagedFile, stored: { size: number; sha256: string }): void {
    try {
      keepContent(this.s, stored, Buffer.isBuffer(content) ? { bytes: content } : { path: content.path });
    } catch (e) {
      throw copyWriteFailure(e, 'la version n’a pas été enregistrée');
    }
  }

  /** Place d'une copie de travail rangée dans le dossier de son projet (D-485) ; `null` : elle est avec les autres fichiers. */
  protected projectPlace(relative: string): ProjectFilePlace | null {
    return projectFoldersOf(this.s.db)?.placeOf(relative) ?? null;
  }

  /** Le dossier du projet ne peut pas être lu : le refus à rendre. Rien n'est relu ici (dernier contrôle connu). */
  protected folderRefusal(projectId: string): PosError | null {
    return projectFoldersOf(this.s.db)?.unreachable(projectId) ?? null;
  }

  /**
   * Chemin d'un fichier qu'on va écrire : dossier réglé injoignable = écriture refusée, jamais repliée dans l'espace. Même règle pour le
   * dossier d'un projet, qui doit en plus être encore le nôtre à cet instant.
   */
  protected absWrite(relative: string): string {
    const place = this.projectPlace(relative);
    if (place !== null) {
      projectFoldersOf(this.s.db)!.requireWritable(place.projectId);
      return place.path;
    }
    assertFolderWritable(this.s.db);
    return this.abs(relative);
  }

  /**
   * Compare un fichier à la taille et à l'empreinte enregistrées. Sans `reuse` (toute décision : usage, création d'une
   * version, conservation avant remplacement ou gel), les octets sont toujours relus : jamais la taille et la date
   * seules, qui ne distinguent pas une modification sur place dans le même pas d'horloge (NTFS). Avec `reuse` (affichage,
   * relevé automatique au retour), l'empreinte mémorisée est resservie tant que l'identité complète du fichier n'a pas
   * bougé et qu'elle avait été relevée sur un fichier inchangé depuis `DIGEST_REUSE.recentChangeMs`.
   */
  protected checkFile(path: string, expected: { size: number; sha256: string }, reuse: boolean): FileCheck {
    const known = reuse ? this.digests.get(path) : undefined;
    if (known) {
      let st: BigIntStats | null = null;
      try {
        st = statSync(path, { bigint: true });
      } catch (e) {
        // Le geste recommencera avec ce relevé : rien n'est encore à relire, et l'empreinte connue reste bonne.
        if (isMissingFact(e)) return 'unreadable';
        /* fichier disparu : relu ci-dessous, donc signalé absent */
      }
      if (st?.isFile() && identityOf(st) === known.stamp) return known.sha === expected.sha256 ? 'same' : 'different';
    }
    const read = readDigest(path, Number(expected.size), (e) => noteUnread(this.s.db, path, e));
    if (typeof read === 'object' && read.sha && read.stamp) this.digests.set(path, { stamp: read.stamp, sha: read.sha });
    else this.digests.delete(path);
    if (read === 'absent') return 'missing';
    if (read === 'unreadable') return 'unreadable';
    return read.sha === expected.sha256 ? 'same' : 'different';
  }

  /**
   * Recrée la copie de travail `target` depuis le fichier de la version `r`, copié en flux et contrôlé contre sa taille et
   * son empreinte enregistrées **avant** de publier quoi que ce soit : ce sont ces octets-là, et eux seuls, qui deviennent
   * la copie (aucun intervalle entre contrôle et écriture). Absent ou illisible : `NOT_FOUND` ; autres octets :
   * `WORKSPACE_INVALID`, et rien n'est écrit.
   */
  protected restoreWorkingCopy(r: VersionRow, target: string, purpose: string): void {
    const path = this.contentPath(r, 'document_versions');
    copyCheckedTo(path, target, { size: Number(r.size), sha256: r.sha256 }, `la copie de travail n’a pas été recréée`, {
      missing: (outcome, e) => {
        noteUnread(this.s.db, path, e);
        return missingRefusal(this.s.db, path, `Le fichier de la version ${r.version}`, outcome === 'absent' ? 'missing' : 'unreadable', ` : ${purpose}`, { sha256: r.sha256, by: { source: 'document_versions', owner: r.id } });
      },
      altered: () => new PosError('WORKSPACE_INVALID', `Le fichier de la version ${r.version} a été altéré sur le disque : il ne correspond plus à son empreinte ; ${purpose}.`, { path }),
    });
    this.setBase(r.document_id, r);
  }

  /**
   * Base de la copie de travail de ce poste (C4, §3.4) : la version dont elle vient. Table propre au poste
   * (`document_working_copies`). Avec un « Dossier des documents » réglé, la copie est commune à tous les postes qui le
   * partagent : la base n'a plus de sens par poste, la comparaison reste faite à la dernière version, comme avant. Une copie rangée
   * dans le dossier de son projet n'est servie que par cet Espace de travail : sa base compte toujours. Un projet partagé avec l'équipe aussi
   * (D-538) : une version y arrive sans que la copie change, et la comparer à cette version la dirait modifiée.
   */
  protected baseOf(documentId: string): { versionId: string; size: number; sha256: string } | null {
    if (documentsFolderOf(this.s.db) !== null) {
      const at = this.s.db.get<{ path: string; project: string }>('SELECT working_path AS path, project_id AS project FROM document_details WHERE document_id = ?', documentId);
      if (at === undefined || (this.projectPlace(at.path) === null && !wasShared(this.s.db, at.project))) return null;
    }
    const r = this.s.db.get<{ base_version_id: string; base_sha256: string; base_size: number }>('SELECT base_version_id, base_sha256, base_size FROM document_working_copies WHERE document_id = ?', documentId);
    return r ? { versionId: r.base_version_id, size: Number(r.base_size), sha256: r.base_sha256 } : null;
  }

  /** Une copie de travail a déjà été faite sur ce poste, même effacée depuis : toute version écrite ici et toute copie recréée le notent. */
  protected hadCopy(documentId: string): boolean {
    return this.s.db.get('SELECT 1 AS x FROM document_working_copies WHERE document_id = ?', documentId) !== undefined;
  }

  protected setBase(documentId: string, v: { id: string; size: number; sha256: string }): void {
    this.s.db.run(
      `INSERT INTO document_working_copies (document_id, base_version_id, base_sha256, base_size) VALUES (?, ?, ?, ?)
       ON CONFLICT (document_id) DO UPDATE SET base_version_id = excluded.base_version_id, base_sha256 = excluded.base_sha256, base_size = excluded.base_size`,
      documentId,
      v.id,
      v.sha256,
      Number(v.size),
    );
  }

  /** Ce à quoi la copie de travail se compare : sa base si elle en a une, sinon la dernière version (comportement d'avant). */
  protected copyReference(documentId: string, latest: VersionRow): { size: number; sha256: string } {
    const base = this.baseOf(documentId);
    return base ? { size: base.size, sha256: base.sha256 } : latest;
  }

  /**
   * La copie de travail a-t-elle changé depuis sa référence ? Projet partagé dont la copie est dans le « Dossier des documents » commun (D-538) :
   * un collègue qui a réglé le même dossier a pu la remplacer par une version arrivée depuis : ce n'est pas une modification.
   */
  protected checkCopy(details: DetailsRow, latest: VersionRow, reuse: boolean): FileCheck {
    const path = this.abs(details.working_path);
    const check = this.checkFile(path, this.copyReference(details.document_id, latest), reuse);
    if (check !== 'different' || this.versionInCommonFolder(details, reuse) === null) return check;
    return 'same';
  }

  /**
   * D-880 : ce fichier est abîmé, alors que la version dont il part se lisait. `path` : la copie de travail, ou les octets qu'un relevé vient
   * d'en copier. Une version déjà abîmée ne fait refuser aucune suite.
   */
  protected isDamagedCopy(details: DetailsRow, latest: VersionRow, path = this.abs(details.working_path)): boolean {
    if (this.stateOf(path, details.working_path) !== 'damaged') return false;
    const base = this.baseOf(details.document_id)?.versionId;
    const from = this.versionRows(details.document_id).find((r) => r.id === base) ?? latest;
    return this.stateOf(this.contentPath(from, 'document_versions'), from.file_name) !== 'damaged';
  }

  private stateOf(path: string, name: string): FileState {
    const known = this.states.get(path);
    const startedAt = Date.now();
    let st: BigIntStats;
    try {
      st = statSync(path, { bigint: true });
    } catch {
      return 'unknown';
    }
    if (known?.stamp === identityOf(st)) return known.state;
    const state = fileState(path, name);
    const stamp = reusableStamp(st, startedAt);
    if (stamp !== null && state !== 'unknown') this.states.set(path, { stamp, state });
    else this.states.delete(path);
    return state;
  }

  /**
   * Version arrivée après celle dont part la copie de travail, et dont cette copie, rangée dans le dossier commun, a le contenu. Un contenu plus
   * ancien est un retour voulu par la personne. Copie posée par un collègue, sans départ noté ici : toutes comptent. Dossier d'un projet dont le
   * partage s'est arrêté : toutes aussi, car il a pu rester tel quel pendant que le projet était ramené chez soi. `null` : aucune, ou autre rangement.
   */
  protected versionInCommonFolder(details: DetailsRow, reuse: boolean): VersionRow | null {
    const { db } = this.s;
    const inProject = this.projectPlace(details.working_path) !== null;
    if (!wasShared(db, details.project_id) || (inProject ? projectFoldersOf(db)?.together(details.project_id) != null : documentsFolderOf(db) === null)) return null;
    const rows = this.versionRows(details.document_id);
    const from = inProject ? -1 : rows.findIndex((v) => v.id === this.baseOf(details.document_id)?.versionId);
    const path = this.abs(details.working_path);
    return rows.slice(from + 1).findLast((v) => this.checkFile(path, v, reuse) === 'same') ?? null;
  }

  /**
   * Un relevé, ou une ouverture : ce qui s'écrira ensuite dans la copie part de la version qu'un collègue y a mise. Tenue ouverte par un logiciel,
   * elle garde son départ : ce logiciel montre peut-être encore la version d'avant.
   */
  protected followCommonCopy(details: DetailsRow, reuse: boolean): void {
    const known = this.s.lockLost ? null : this.versionInCommonFolder(details, reuse);
    const base = this.baseOf(details.document_id);
    if (known === null || base?.versionId === known.id || (base !== null && this.isOpenElsewhere(this.abs(details.working_path)))) return;
    this.s.tx(() => this.setBase(details.document_id, known));
  }

  /** Un éditeur a posé son fichier de verrou à côté de ce document. */
  protected isOpenElsewhere(path: string): boolean {
    const names = new Set(readdirSync(dirname(path)).map(nameKey));
    return editorLocksOf(basename(path)).some((lock) => names.has(lock));
  }

  protected record(projectId: string | null, entityKind: string, entityId: string, action: string, summary: string, data: Record<string, unknown> = {}): void {
    this.s.record({ projectId, entityKind, entityId, action: `documents.${action}`, data: { ...data, summary } });
  }

  /* ============================================================ Méthodes et types */

  /**
   * Version de référence d'une méthode : la dernière version en service ; si la méthode a été retirée du catalogue
   * (toutes ses versions dépréciées), la dernière version dépréciée — les projets qui l'utilisent gardent l'usage
   * complet de leurs modèles (import, adaptation, publication).
   */
  protected referenceMethodVersion(methodKey: string): string | null {
    const inService = this.s.methods.latestPublished(methodKey);
    if (inService) return inService;
    return maxSemver(this.s.methods.list().filter((m) => m.key === methodKey && m.status === 'deprecated').map((m) => m.version));
  }

  /**
   * Version où lire les données d'un modèle : celle de référence, ou le brouillon d'une méthode jamais publiée (D-753). Avec `typeKey`, une
   * sorte de document qui n'existe encore que dans le brouillon suivant se lit dans ce brouillon.
   */
  protected latestMethodVersion(methodKey: string, typeKey?: string): string {
    const v = this.referenceMethodVersion(methodKey);
    if (v && (typeKey === undefined || findType(this.s.methods.definition(methodKey, v), typeKey))) return v;
    const draft = this.draftMethodVersion(methodKey);
    if (draft && (!v || (typeKey !== undefined && findType(this.s.methods.definition(methodKey, draft), typeKey)))) return draft;
    if (!v) throw new PosError('VALIDATION', 'La méthode de ce modèle n’existe plus dans l’Espace de travail.', { methodKey });
    return v;
  }

  protected draftMethodVersion(methodKey: string): string | null {
    return maxSemver(this.s.methods.list({ includeDrafts: true }).filter((m) => m.key === methodKey && m.status === 'draft').map((m) => m.version));
  }

  /** Association facultative : `null` si le modèle n'est rattaché à aucune méthode. */
  protected association(t: TemplateRow): { methodKey: string; typeKey: string } | null {
    return t.method_key && t.type_key ? { methodKey: t.method_key, typeKey: t.type_key } : null;
  }

  /**
   * SM-19 (STU-5 b, ARB-E-06) : le modèle sert-il ce projet ? Par sa propre méthode, ou, hérité, par une méthode dont celle du projet
   * descend (`derived_from_key`). `null` : sans filiation, le refus d'avant. Une lecture : rien n'est copié ni effacé.
   */
  protected serving(t: TemplateRow, project: { methodKey: string }): Serving | null {
    if (!t.method_key) return null;
    return templateServes({ templateMethodKey: t.method_key, projectMethodKey: project.methodKey, ancestors: t.method_key === project.methodKey ? [] : this.s.methods.ancestorsOf(project.methodKey) });
  }

  protected requireAssociation(t: TemplateRow, action: string): { methodKey: string; typeKey: string } {
    const a = this.association(t);
    if (!a) {
      throw new PosError('VALIDATION', `Le modèle « ${t.name} » n’est associé à aucune méthode : associez-le à une méthode et à un type de document pour ${action}.`);
    }
    return a;
  }

  protected documentType(def: MethodDefinition, typeKey: string): ObjectTypeDef {
    const type = findType(def, typeKey);
    if (!type) throw new PosError('VALIDATION', `Ce type de document n’existe pas dans la méthode ${methodWords(def)}.`, { typeKey });
    if (!type.traits.includes('document')) throw new PosError('VALIDATION', `Le type « ${type.label} » n’est pas un type de document (usage « document »).`);
    return type;
  }

  /** Champs du type de la réunion, tels qu'ils s'écrivent, et libellé de son statut, lus dans la méthode du projet (aucun élément du projet). */
  protected meetingFieldDefs(meeting: MeetingDetail): { fields: FieldDef[]; marked: string | undefined; stateLabel: string | null; project: Project } {
    const project = this.s.projects.get(meeting.meeting.projectId);
    const def = this.s.projects.methodOf(project);
    const type = findType(def, meeting.meeting.typeKey);
    const fields = (type?.fields ?? []).map((f) => shownField(def, meeting.meeting.typeKey, f));
    const marked = type?.fields.find((f) => isMarkedField(type, f))?.key;
    const stateLabel = findState(findWorkflow(def, meeting.meeting.typeKey), meeting.meeting.state)?.label ?? meeting.meeting.state ?? null;
    return { fields, marked, stateLabel, project };
  }

  /** Marque déduite (C-d) : correspondances de la dernière version (brouillon s'il existe, sinon publiée). */
  protected minutesMarked(t: TemplateRow, versions = this.templateVersions(t.id)): boolean {
    const latest = versions[versions.length - 1];
    return isMinutesTemplate(t.method_key, latest ? parseJson<Binding[]>(latest.bindings, []) : []);
  }

  /* ============================================================ Modèles */

  protected templateRow(id: string): TemplateRow {
    const row = this.s.db.get<TemplateRow>('SELECT * FROM document_templates WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Modèle introuvable.', { id });
    return row;
  }

  protected versionRow(id: string): TemplateVersionRow {
    const row = this.s.db.get<TemplateVersionRow>('SELECT * FROM document_template_versions WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Version de modèle introuvable.', { id });
    return this.draftReread(row);
  }

  protected templateVersions(templateId: string): TemplateVersionRow[] {
    return this.s.db.all<TemplateVersionRow>('SELECT * FROM document_template_versions WHERE template_id = ? ORDER BY version', templateId).map((v) => this.draftReread(v));
  }

  /** Brouillons déjà relus, par contenu du fichier. */
  private readonly rereadDrafts = new Map<string, Pick<TemplateVersionRow, 'slots' | 'problems'>>();

  /**
   * D-619 : brouillon importé par une version plus ancienne, qui y voyait des repères inconnus (« {{si …}} »). Son fichier est relu avec les
   * repères d'aujourd'hui ; rien n'est écrit ici, la publication enregistre cette lecture. Une version publiée ne change jamais. Fichier absent
   * ou modifié : la lecture d'avant reste, et l'usage du fichier dira pourquoi.
   */
  private draftReread(v: TemplateVersionRow): TemplateVersionRow {
    if (v.status !== 'draft' || parseJson<string[]>(v.problems, []).length === 0) return v;
    let read = this.rereadDrafts.get(v.sha256);
    if (!read) {
      try {
        const i = adapterOf(this.templateRow(v.template_id).format).inspect(this.templateFile(v));
        read = { slots: JSON.stringify(i.slots), problems: JSON.stringify(i.problems.map((p) => p.slice(0, 2000))) };
      } catch {
        return v;
      }
      this.rereadDrafts.set(v.sha256, read);
    }
    return { ...v, ...read };
  }

  /**
   * Zone du modèle dont `path` est le fichier (`absolutePath` de sa fiche), la plus grande si deux versions ont ce contenu ; `null` : ce
   * n'est pas un modèle.
   */
  templateZoneAt(path: string): number | null {
    const zones = this.s.db
      .all<{ id: string; relative_path: string; sha256: string }>('SELECT id, relative_path, sha256 FROM document_template_versions')
      // Le nom d'abord : aucun dossier n'est interrogé pour un fichier qui n'est pas un modèle.
      .filter((r) => basename(r.relative_path) === basename(path) && this.contentPath(r, 'document_template_versions') === path)
      .map((r) => templateZone(this.s.db, r.id));
    return zones.length > 0 ? Math.max(...zones) : null;
  }

  protected toTemplateVersion(r: TemplateVersionRow): TemplateVersion {
    return {
      id: r.id,
      templateId: r.template_id,
      version: Number(r.version),
      status: r.status,
      fileName: r.file_name,
      relativePath: r.relative_path,
      absolutePath: this.contentPath(r, 'document_template_versions'),
      size: Number(r.size),
      sha256: r.sha256,
      slots: parseJson<TemplateSlot[]>(r.slots, []),
      problems: parseJson<string[]>(r.problems, []),
      notices: parseJson<string[]>(r.notices, []),
      bindings: parseJson<Binding[]>(r.bindings, []),
      note: r.note,
      createdAt: r.created_at,
      createdBy: r.created_by,
      publishedAt: r.published_at,
      publishedBy: r.published_by,
      validatedMethodVersion: r.validated_method_version,
    };
  }

  /**
   * Exécute `task` dans un dossier de travail privé du système (jamais dans l'espace) : créé ici, retiré par le contrat
   * commun (`runInWorkDirectory` de `util/files.ts`, reprises bornées sur les refus passagers). Un reste après un succès est
   * tracé au journal du poste (un import n'a aucun canal vers l'écran) ; après une erreur, le contrat joint l'avertissement au message.
   * `work` : genre du travail, qui choisit le préfixe du dossier et le texte de l'avertissement ; `'import'` pour la copie contrôlée
   * d'un document importé (`withChosenSourceCopy`, D234-IMPORT-DOCUMENT-SANS-LIEN), sinon un modèle, comme avant.
   */
  protected async inPrivateDirectory<T>(task: (directory: string) => Promise<T>, work: 'modele' | 'import' = 'modele'): Promise<T> {
    const { value, leftover } = await runInWorkDirectory(
      temporaryFolder(work === 'import' ? 'project-os-import-document-' : 'project-os-modele-'),
      task,
      (directory) =>
        work === 'import'
          ? `[documents:nettoyage] Le dossier de travail temporaire de l’import n’a pas pu être supprimé : il contient une copie du fichier importé, supprimez-le (${directory}).`
          : `[documents:nettoyage] Le dossier de travail temporaire du modèle n’a pas pu être supprimé : il contient une copie du modèle, supprimez-le (${directory}).`,
    );
    if (leftover) console.warn(leftover);
    return value;
  }

  /**
   * Relit un fichier de l'import, par défaut sans suivre de lien : un lien posé à sa place est refusé (CONFLICT), jamais lu
   * (`noFollow` faux : source choisie hors des racines de l'espace, le chemin choisi est suivi). Un fichier qui change
   * pendant la lecture est dit comme tel, dans les termes de l'import (le message de `readBoundedFile` parle d'aperçu).
   */
  protected readNoFollow(path: string, max: number, subject: string, noFollow = true): Buffer {
    try {
      return readBoundedFile(path, max, subject, noFollow ? { noFollow: true } : {});
    } catch (e) {
      if (noFollow && (e as NodeJS.ErrnoException).code === 'ELOOP') throw linkTookPlace(subject);
      if (PosError.is(e) && e.code === 'UNSUPPORTED' && e.message.includes('a changé pendant la lecture')) {
        throw new PosError('UNSUPPORTED', `${subject} a changé pendant la lecture : rien n’a été importé. Réessayez.`);
      }
      throw e;
    }
  }

  /**
   * Lit la source choisie d'un modèle sous la racine des documents ou de l'espace (chemin contrôlé, `chosenRootPlace`), dans la limite
   * de `max` octets : toute la suite de contrôles est celle de `withChosenSource` (ouverture sans suivre de lien, nombre de noms,
   * marche et relevé avant la lecture, puis après) ; les octets sont lus **sur le descripteur contrôlé** (`readBoundedFd`), jamais
   * par une seconde ouverture du chemin (D-232). Mêmes refus et mêmes textes qu'avant ; depuis D234-IMPORT-DOCUMENT-SANS-LIEN,
   * certains arrivent avant la lecture au lieu d'après. Une erreur d'ouverture autre qu'un lien reste relancée telle quelle.
   */
  protected readChosenSource(chosenPath: string, max: number): Buffer {
    return this.withChosenSource(chosenPath, (fd) => {
      try {
        return readBoundedFd(fd, max, 'Le fichier');
      } catch (e) {
        if (PosError.is(e) && e.code === 'UNSUPPORTED' && e.message.includes('a changé pendant la lecture')) {
          throw new PosError('UNSUPPORTED', 'Le fichier a changé pendant la lecture : rien n’a été importé. Réessayez.');
        }
        throw e;
      }
    });
  }

  /** Lecture contrôlée d'une source choisie (`withCheckedSource`), avec la marche et les textes des modèles et des documents. */
  protected withChosenSource<R>(chosenPath: string, use: ChosenSourceUse<R>, opts: ChosenSourceOptions<R> = {}): R {
    return withCheckedSource(chosenPath, use, {
      walk: (path) => this.chosenSourceLink(path),
      refusal: (why, path) => {
        if (why === 'tookPlace') return linkTookPlace('Le fichier');
        if (why === 'changed') return new PosError('UNSUPPORTED', 'Le fichier a changé pendant la lecture : rien n’a été importé. Réessayez.');
        return chosenSourceLink(path, why);
      },
      ...opts,
    });
  }

  /**
   * Copie contrôlée d'un document choisi sous une racine (ligne `UC26.import-document-sans-lien`) : `withChosenSource` sur le chemin
   * contrôlé, puis copie **en flux sur le descripteur contrôlé** vers le fichier neuf `temp` (`copyFdToNewFile`, sans borne, D-SD-5 ;
   * temporaire créé en exclusif, droits 0o600 là où la plate-forme les applique). Aucun octet n'est écrit avant le verdict d'avant
   * l'usage. Ouverture impossible (absent, droits, verrou) : `absent` ou `unreadable`, comme `copyToNewFile`, jamais une erreur
   * brute. Un refus d'après la copie (second nom, fichier changé, dossier devenu un lien) retire le temporaire avant d'être levé.
   */
  protected stageChosenSource(controlled: string, temp: string, what: string): CopyOutcome {
    let staged = false;
    try {
      return this.withChosenSource<CopyOutcome>(
        controlled,
        (fd) => {
          const copied = copyFdToNewFile(fd, temp, what, { mode: 0o600 });
          staged = typeof copied === 'object';
          return copied;
        },
        { openFailure: (e) => (isAbsent(e) ? 'absent' : 'unreadable'), afterUse: (copied) => typeof copied === 'object' },
      );
    } catch (e) {
      if (staged) removeTemp(temp);
      throw e;
    }
  }

  /**
   * **La seule suite de l'import d'un document choisi sous une racine** (`importedContent`, `withChosenSourceCopy`) : chemin normalisé
   * une fois ; hors des racines (`chosenRootPlace`), `null` : l'appelant garde le chemin d'avant, rien ne change ; sinon marche du
   * chemin contrôlé (un lien : refus avant toute ouverture), taille relevée si `sized` (`fileSize` : absent ou autre chose qu'un
   * fichier), puis copie contrôlée vers `temp()` (`stageChosenSource`). `temp` n'est calculé que sous une racine. Copie qui n'aboutit
   * pas (absent, ouverture impossible, taille changée pendant la copie) : `NOT_FOUND` « Fichier introuvable ou illisible. ».
   */
  protected stageChosenImport(sourcePath: string, temp: () => string, sized: boolean): StagedFile | null {
    const place = this.chosenRootPlace(resolve(sourcePath));
    if (place === null) return null;
    const link = this.chosenSourceLink(place.controlled);
    if (link !== null) throw chosenSourceLink(link);
    if (sized) fileSize(place.controlled);
    const path = temp();
    const copied = this.stageChosenSource(place.controlled, path, 'le document n’a pas été importé');
    if (typeof copied !== 'object') throw new PosError('NOT_FOUND', 'Fichier introuvable ou illisible.', { path: sourcePath });
    return { path, ...copied };
  }

  /**
   * Chaînes qui lisent la source d'un document **avant** le service (ancien format converti, publication, OneNote de 16 Mio au
   * plus ; gestionnaires `documents.importFile` et `documents.importVersion`) : hors des racines, `task(sourcePath)`, comme avant ;
   * sous une racine, la source est d'abord copiée, contrôlée (`stageChosenImport`), dans un dossier de travail privé du système, sous
   * le même nom, et `task` ne reçoit que cette copie, retirée ensuite avec son dossier. Un refus ou une copie qui n'aboutit pas ne
   * sont jamais suivis d'un second essai par le chemin choisi : le convertisseur et le lecteur ne sont pas lancés. Limites : sous
   * une racine, une copie de plus, synchrone, dans le processus principal ; une publication plus grosse que la capacité de sa
   * lecture (`READ_TOOL_MAX_BYTES`) est copiée deux fois (copie privée, puis temporaire du service). Les modèles importés dans un
   * ancien format passent aussi par ici (`documents.importTemplate`, `documents.importTemplateVersion`), ainsi que l'inspection d'un
   * fichier avant l'import d'un modèle (`documents.inspectFile`, tous formats) : D235-MODELE-ANCIEN-FORMAT.
   */
  async withChosenSourceCopy<T>(sourcePath: string, task: (path: string) => T | Promise<T>): Promise<T> {
    if (!(await onShares(this.s, () => this.isUnderWorkspaceRoots(sourcePath)))) return task(sourcePath);
    return this.inPrivateDirectory(async (directory) => {
      const copy = join(directory, basename(sourcePath));
      // La source n'est plus sous une racine (dossier déplacé entre les deux relevés) : rien n'a été copié, rien n'est lu.
      const staged = await onShares(this.s, () => {
        rmSync(copy, { force: true });
        return this.stageChosenImport(sourcePath, () => copy, true);
      });
      if (staged === null) throw new PosError('NOT_FOUND', 'Fichier introuvable ou illisible.', { path: sourcePath });
      return task(copy);
    }, 'import');
  }

  /**
   * Source choisie hors des racines de l'espace dont le dernier élément est un lien symbolique : refusée avant toute lecture,
   * conversion ou inspection (SEC-N11, D-425 ; remplace, pour le fichier lui-même, la règle « hors des racines, le chemin choisi
   * est suivi » du point 17 (d) de D-234). Sous une racine, rien ne change : la marche contrôlée la refuse avec ses propres textes.
   */
  refuseLinkElsewhere(sourcePath: string): void {
    if (!this.isUnderWorkspaceRoots(sourcePath)) refuseSymbolicLink(sourcePath);
  }

  /** Racines de l'espace : celle des documents (dossier réglé ou `files/documents`) et le dossier de l'espace lui-même. */
  protected workspaceRoots(): string[] {
    return [this.abs('files/documents'), this.s.info.directory];
  }

  /** Le chemin choisi est sous l'une des racines de l'espace, par le texte ou par le chemin réel (`chosenRootPlace`). */
  protected isUnderWorkspaceRoots(path: string): boolean {
    return this.chosenRootPlace(path) !== null;
  }

  /**
   * Place d'un fichier choisi sous une racine de l'espace (ligne `TECH.lecture-source-choisie`, D234-IMPORT-DOCUMENT-SANS-LIEN) :
   * la racine, et le chemin **contrôlé**, celui que l'appelant marche, ouvre et relève ; `null` hors des racines.
   * - Par le texte d'abord (chemins normalisés, sans toucher au disque) : le chemin contrôlé est le chemin choisi.
   * - Sinon par le chemin réel (`COPY_PLACE.realpath`) du dossier parent, comparé au chemin réel de chaque racine, à la casse près
   *   sous Windows, à la casse et à la forme Unicode près sous macOS (`samePlace`) : le même dossier atteint par une autre écriture
   *   (dossier réglé par un lien et fichier choisi par le chemin réel, lien hors de la racine qui mène sous elle, nom court) est
   *   tenu pour « sous la racine ». Le chemin contrôlé est alors la racine suivie du chemin relatif réel et du nom du fichier.
   * - Si le dossier parent ne se relève pas sous une racine, la même comparaison est refaite pour chaque dossier au-dessus de lui :
   *   le premier dont le chemin réel est sous une racine donne le chemin contrôlé, suivi des éléments restants du chemin choisi,
   *   tels qu'écrits. Un dossier lié vers l'extérieur, sous une racine atteinte par son chemin réel, reste ainsi dans le chemin
   *   contrôlé, où la marche le refuse.
   * Le dernier élément (le fichier lui-même) n'est jamais résolu : un lien final reste refusé par la marche. Chemin réel illisible :
   * seul le texte compte pour ce dossier. Les liens situés hors des racines restent hors de la règle (le choix de la personne).
   * Limite : ce que le chemin réel n'unifie pas reste « hors de la racine » (sous Windows, peut-être une lettre de lecteur contre
   * un chemin de partage `\\serveur\partage`, ou un lien DFS : non éprouvé).
   */
  protected chosenRootPlace(path: string): { root: string; controlled: string } | null {
    const chosen = resolve(path);
    const roots = this.workspaceRoots().map((root) => resolve(root));
    for (const root of roots) {
      const rel = relative(root, chosen);
      if (rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)) return { root, controlled: chosen };
    }
    const platform = COPY_PLACE.platform ?? process.platform;
    /** Éléments du chemin réel de `dir`, ou `null` s'il ne se relève pas. */
    const realParts = (dir: string): string[] | null => {
      try {
        const real = COPY_PLACE.realpath(dir);
        return (real.length > 1 && real.endsWith(sep) ? real.slice(0, -1) : real).split(sep);
      } catch {
        return null;
      }
    };
    const realRoots = roots.map((root) => ({ root, parts: realParts(root) }));
    const rest = [basename(chosen)];
    for (let dir = dirname(chosen); ; ) {
      const parts = realParts(dir);
      if (parts) {
        for (const { root, parts: base } of realRoots) {
          if (base && base.length <= parts.length && base.every((part, i) => samePlace(parts[i]!, part, platform))) {
            return { root, controlled: join(root, ...parts.slice(base.length), ...rest) };
          }
        }
      }
      const above = dirname(dir);
      if (above === dir) return null;
      rest.unshift(basename(dir));
      dir = above;
    }
  }

  /**
   * Premier lien sur le chemin choisi, du fichier lui-même aux dossiers sous chaque racine de l'espace où il se trouve
   * (`lstat` de chaque élément, comme `copyLink`, qui ne couvre que la racine des documents ; chaque dossier doit en plus
   * être à sa place, `atItsPlace`, jonction que Node ne voit pas comme un lien) ; `null` sinon. La racine elle-même n'est pas
   * relevée (un dossier réglé peut être un lien ou une jonction, choix de la personne).
   */
  protected chosenSourceLink(path: string): string | null {
    for (const root of this.workspaceRoots().map((r) => resolve(r))) {
      const rel = relative(root, resolve(path));
      if (rel === '' || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) continue;
      let cur = root;
      for (const part of rel.split(sep)) {
        cur = join(cur, part);
        let st: Stats;
        try {
          st = lstatSync(cur);
        } catch {
          break; // absent ou illisible : la lecture le dira
        }
        if (st.isSymbolicLink() || (st.isDirectory() && !atItsPlace(root, cur))) return cur;
        if (!st.isDirectory()) break;
      }
    }
    return null;
  }

  protected touchTemplate(id: string): void {
    this.s.db.run('UPDATE document_templates SET updated_at = ?, updated_by = ? WHERE id = ?', this.s.now(), this.s.actor.name, id);
  }

  /** Fichier d'une version de modèle, contrôlé avant tout usage par l'empreinte de ses octets relus. */
  protected templateFile(v: TemplateVersionRow): string {
    const path = this.contentPath(v, 'document_template_versions');
    const check = this.checkFile(path, v, false);
    if (check === 'missing' || check === 'unreadable') throw missingRefusal(this.s.db, path, `Le fichier du modèle (version ${v.version})`, check, '', { sha256: v.sha256, by: { source: 'document_template_versions', owner: v.id } });
    if (check !== 'same') throw new PosError('WORKSPACE_INVALID', `Le fichier du modèle (version ${v.version}) a été modifié sur le disque : il ne correspond plus à la version enregistrée.`, { path });
    return path;
  }

  protected details(documentId: string): DetailsRow | undefined {
    return this.s.db.get<DetailsRow>('SELECT * FROM document_details WHERE document_id = ?', documentId);
  }

  protected versionRows(documentId: string): VersionRow[] {
    return this.s.db.all<VersionRow>('SELECT * FROM document_versions WHERE document_id = ? ORDER BY version', documentId);
  }

  protected docContext(documentId: string): { item: Item; project: Project; def: MethodDefinition; type: ObjectTypeDef; details: DetailsRow | undefined } {
    const item = this.s.items.get(documentId);
    const project = this.s.projects.get(item.projectId);
    const def = this.s.projects.methodOf(project);
    const type = findType(def, item.typeKey);
    const details = this.details(item.id);
    // Un document déjà géré reste accessible (versions, consultation, archivage) même si la méthode a évolué.
    if (!type || (!type.traits.includes('document') && !details)) throw new PosError('VALIDATION', 'Cet élément n’est pas un document géré.');
    return { item, project, def, type, details };
  }

  protected assertDocWritable(c: { item: Item; project: Project; details: DetailsRow | undefined }): void {
    this.s.projects.assertWritable(c.project);
    if (c.item.deletedAt) throw new PosError('IMMUTABLE', 'Ce document a été supprimé : restaurez-le avant de le modifier.');
    if (c.details?.archived_at) throw new PosError('IMMUTABLE', 'Ce document est archivé : désarchivez-le avant de le modifier.');
  }

  /**
   * Lien (symbolique, ou jonction sous Windows) à la place de la copie de travail ou du dossier `relativePath`, ou de l'un
   * des dossiers entre la racine des documents (`files/documents` de l'espace, ou le dossier des documents réglé) et lui :
   * chemin de ce lien, `null` sinon (D229-COPIES-SANS-LIEN, décisions (A), (C) et, relance 2, (4) : dossiers où le relevé,
   * une version ou la réception écrivent). Marche de `requireConfinedPath` (`util/files.ts`) : `lstat` de chaque élément
   * sous la racine, arrêt au premier absent, sans la règle POSIX sur les dossiers au-dessus ; chaque dossier doit en plus
   * être à sa place (`atItsPlace`, décision (5) : jonction que Node ne voit pas comme un lien). La racine elle-même n'est
   * pas relevée (un dossier des documents réglé peut être une jonction ou un lecteur associé). Aucun fichier de l'espace
   * n'est légitimement un lien. Limite : un lien posé entre ce relevé et l'usage du chemin est encore traversé pour les
   * dossiers (Node n'offre pas `openat`) ; au dernier élément, les ouvertures refusent le lien d'elles-mêmes
   * (`openNoFollowSync`).
   */
  protected copyLink(relativePath: string): string | null {
    const refusal = this.refusalOf(relativePath);
    this.lastRefusal = refusal;
    return refusal?.path ?? null;
  }

  /** Dernier refus rendu par `copyLink` : les gestes qui refusent lisent sa cause (`placeRefusalOf`) juste après l'appel. */
  protected lastRefusal: PlaceRefusal | null = null;

  /**
   * Le dossier `link`, que `copyLink` vient de rendre, est-il refusé parce que c'est un disque monté sans lettre non autorisé ?
   * Rend de quoi dire le refus et lever le choix (`details.mount`, libellé tiré de la base, sans identifiant), sinon `null`
   * (lien ou dossier qui mène ailleurs : refus d'origine, jamais levable).
   */
  protected placeRefusalOf(link: string | null): MountRefusal | null {
    return link !== null && this.lastRefusal?.path === link ? this.lastRefusal.mount : null;
  }

  /**
   * Marche de `copyLink`, avec la cause (D233-DISQUE-SANS-LETTRE) : le premier dossier du chemin qui n'est pas à sa place,
   * jugé par la marche commune `walkPlaceSync` (`util/place.ts` : relevés et règle de place, une seule définition ; ici sans
   * création) : lien, dossier qui mène ailleurs (refus dur, jamais levable) ou disque monté sans lettre de lecteur
   * (`unletteredMount`, refus que la personne peut lever pour ce dossier, sur ce poste : `mountPermitted`, consulté par la marche
   * pour ce seul verdict). Un dossier refusé est noté dans la mémoire des refus récents, avec son libellé tiré de la base (titre
   * du document, sans identifiant). `candidate` : le chemin (dans l'espace) du dossier dont on demande l'autorisation : il n'est
   * ni consulté ni noté (`mountCandidate`) ; chaque niveau au-dessus doit être à sa place ou déjà autorisé.
   * C'est cet appelant qui décide du verdict `other` (autre chose qu'un dossier à la place d'un niveau) : ce n'est pas un refus de
   * place, `null` comme avant ; l'usage du chemin le dira.
   * Racine des documents au chemin réel illisible (dossier choisi par la personne : lecteur associé, jonction) : depuis le correctif c2
   * de la session 1c (`readPlaceSync`), un dossier **plus bas** dont le chemin réel n'est pas celui du dossier au-dessus suivi de son
   * nom est refusé (`elsewhere`, refus dur) ; avant, rien n'était comparé sous une telle racine. Ce refus est donc plus fort dans ce
   * seul cas ; le premier niveau (dossier d'un document, « modeles ») y reste sans attente, et rien ne change sous une racine lisible.
   * La marche refuse (erreur `EINVAL`) une partie qui n'est pas le nom d'un seul niveau (`isPlacePart`). Les chemins que ce service
   * bâtit n'en ont pas (identifiants, noms fixes, `safeFileName`) ; pour un chemin enregistré qui en aurait une (caractère nul, « \ »),
   * seuls les niveaux au-dessus sont jugés, sans jamais lever. Pour le caractère nul, c'est le relevé d'avant, qui s'arrêtait à ce
   * niveau illisible. Limite, hors Windows seulement : un niveau dont le nom porte « \ » n'est plus jugé, ni ceux du dessous (le
   * service n'écrit jamais un tel nom) ; l'usage du chemin le dira.
   */
  protected refusalOf(relativePath: string, candidate?: string): PlaceRefusal | null {
    const place = this.projectPlace(relativePath);
    if (place !== null) return this.projectRefusalOf(place);
    const root = this.abs('files/documents');
    const rel = relative(root, this.abs(relativePath));
    if (rel === '' || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) return null;
    // Libellé d'un disque monté sans lettre : lu une fois dans la base par niveau, pour la consultation puis pour le refus rendu.
    const mounts = new Map<string, MountRefusal>();
    const mountOf = (level: { rel: string }): MountRefusal => {
      const path = `files/documents/${level.rel}`;
      const known = mounts.get(path);
      if (known) return known;
      const mount: MountRefusal = { place: 'documents', path, label: mountLabelOf(this.s.db, 'documents', path) };
      mounts.set(path, mount);
      return mount;
    };
    const parts = rel.split(sep);
    const unwalkable = parts.findIndex((part) => !isPlacePart(part));
    const found = walkPlaceSync(root, unwalkable === -1 ? parts : parts.slice(0, unwalkable), {
      reads: copyReads(),
      admits: (level) => {
        const mount = mountOf(level);
        if (mount.path === candidate) return false; // niveau demandé à l'autorisation : rendu sans consultation ni note
        return mountPermitted(this.s.db, { place: 'documents', path: mount.path, dev: level.dev, ino: level.ino }, 'documents', mount.label);
      },
    });
    if (found === null || found.cause === 'other') return null;
    const { level } = found;
    if (found.cause !== 'unletteredMount') return { path: level.path, cause: found.cause, mount: null, dev: level.dev, ino: level.ino };
    return { path: level.path, cause: 'unletteredMount', mount: mountOf(level), dev: level.dev, ino: level.ino };
  }

  /**
   * Même marche dans le dossier d'un projet : son sous-dossier compris (l'application l'a créé, il n'est jamais un lien), et sans
   * disque monté à autoriser. Dossier injoignable : rien n'est touché, l'usage du fichier le dira.
   */
  private projectRefusalOf(place: ProjectFilePlace): PlaceRefusal | null {
    if (this.folderRefusal(place.projectId) !== null) return null;
    const root = lstatSync(place.root, { bigint: true, throwIfNoEntry: false });
    if (root?.isSymbolicLink()) return { path: place.root, cause: 'link', mount: null, dev: root.dev, ino: root.ino };
    const found = walkPlaceSync(place.root, relative(place.root, place.path).split(sep), { reads: copyReads(), admits: () => false });
    if (found === null || found.cause === 'other') return null;
    const { path, dev, ino } = found.level;
    return { path, cause: found.cause === 'unletteredMount' ? 'elsewhere' : found.cause, mount: null, dev, ino };
  }

  /**
   * Pour `app/mount-permits.ts` (autoriser un disque monté sans lettre) : le dossier `path` (dans l'espace, `files/documents/…`) est-il
   * un disque monté sans lettre (verdict `unletteredMount`), sans lien ni dossier qui mène ailleurs à aucun niveau, chaque niveau au-dessus
   * étant à sa place ou déjà autorisé ? Rend son volume et son numéro (`bigint`) et son libellé, sinon `null`. Ne crée rien.
   */
  mountCandidate(path: string): { dev: bigint; ino: bigint; label: string } | null {
    const refusal = this.refusalOf(path, path);
    if (!refusal || refusal.cause !== 'unletteredMount' || refusal.mount?.path !== path) return null;
    return { dev: refusal.dev, ino: refusal.ino, label: refusal.mount.label };
  }

  /**
   * Chemin `relativePath` d'un modèle (`files/documents/modeles/<id>/…`) : aucun de ses éléments sous la racine des documents
   * n'est un lien ni un dossier hors de sa place (`copyLink`, D231-MODELES-SANS-LIEN) ; sinon refus CONFLICT, rien écrit.
   */
  protected assertTemplatePathInPlace(relativePath: string, gesture: TemplateGesture = 'write'): void {
    const link = this.copyLink(relativePath);
    if (link) throw templateLinkRefusal(link, this.abs('files/documents'), gesture, this.placeRefusalOf(link));
  }

  /**
   * Retire le fichier d'une version de modèle (échec d'une inscription, abandon) : jamais à travers un dossier du chemin
   * remplacé par un lien ou une jonction (`removeQuietly` ne relève que le dernier élément : il rendrait inscriptible puis
   * supprimerait le fichier visé, hors de l'espace). Un lien à la place du fichier lui-même est retiré lui-même. Hors Windows,
   * le nom est toujours retiré par `unlink` seul, sans remise en écriture (D-232 : retirer un nom n'en demande pas le droit ; un
   * second nom posé entre un relevé et une remise en écriture par chemin changerait le mode de l'autre nom, hors de l'espace).
   * Sous Windows, où retirer un fichier en lecture seule en retire l'attribut, commun à tous ses noms, un fichier qui a plus d'un
   * nom (`lstat` bigint) n'est pas retiré (course entre ce relevé et le retrait : limite écrite). Rend `folder-link` quand un
   * dossier du chemin est un lien (rien retiré), `other-name` quand rien n'a été retiré à cause d'un autre nom, `removed` sinon.
   */
  protected removeTemplateFile(relativePath: string): 'removed' | 'folder-link' | 'other-name' {
    if (this.copyLink(dirname(relativePath)) !== null) return 'folder-link';
    const path = this.abs(relativePath);
    if (!onWindows()) {
      // D-232 (ORCH, cinquième revue) : hors Windows, retirer un nom ne demande jamais le droit d'écriture sur le fichier : jamais
      // de remise en écriture par chemin (un second nom posé juste avant changerait le mode de l'autre nom, hors de l'espace).
      try {
        unlinkSync(path);
      } catch {
        /* absent, ou fichier orphelin : sans conséquence sur les données */
      }
      return 'removed';
    }
    if (hasOtherName(path)) return 'other-name';
    removeQuietly(path);
    return 'removed';
  }

  /** Dossier `relativeDir` du document (ou l'un de ceux au-dessus) remplacé par un lien : refus (`folderLinkRefusal`). */
  protected assertFolderInPlace(documentId: string, relativeDir: string, opening = false): void {
    const link = this.copyLink(relativeDir);
    if (link) throw folderLinkRefusal(link, this.abs(`files/documents/${documentId}`), opening, this.placeRefusalOf(link));
  }

  /**
   * Texte d'un fichier pour la recherche (formats connus) ; vide sinon, y compris au-delà de la capacité de l'outil de
   * lecture (`READ_TOOL_MAX_BYTES`) : le document est accepté sans texte (D-SD-5), la note de version le dit
   * (`capacityNote`). `name` : nom qui choisit le lecteur, quand `path` est une copie sous un nom temporaire (relevé,
   * D229-COPIES-SANS-LIEN (D)) ; la copie est alors lue sous un double de cette extension (lien physique, sinon copie),
   * retiré aussitôt : certains lecteurs choisissent leur lecture d'après l'extension du fichier lu (courriel `.msg`,
   * ODF à plat). Double seulement pour un format qu'un lecteur ou un adaptateur connaît, dans la capacité de lecture
   * (relance 2, décision (6)) ; sinon, ou double impossible : texte vide, comme avant.
   */
  protected textOf(path: string, name = path): string {
    if (extname(name).toLowerCase() === '.one') throw new PosError('UNSUPPORTED', 'Le texte OneNote nécessite le lecteur asynchrone. Aucune version sans texte vérifié n’a été créée.');
    let read = path;
    try {
      if (extname(path).toLowerCase() !== extname(name).toLowerCase()) {
        if (!readerFor(name)) adapterFor(name); // format inconnu : refusé ici, texte vide
        if (statSync(path).size > READ_TOOL_MAX_BYTES) return '';
        const double = `${path}${extname(name)}`;
        try {
          linkSync(path, double);
        } catch {
          copyFileSync(path, double, constants.COPYFILE_EXCL);
        }
        read = double;
      }
      // Mission 4 de L (FMT-6) : formats importés comme pièce, lus par un lecteur en lecture seule.
      const reader = readerFor(name);
      if (reader) return reader.paragraphs(read).filter((t) => t.trim() !== '').join('\n');
      return adapterFor(name).read(read).text;
    } catch {
      return '';
    } finally {
      if (read !== path) removeTemp(read);
    }
  }

  /**
   * Une seule transaction, à un seul instant (celui de l'opération : lignes identiques à l'octet sur tous les postes,
   * C9) : tout ce qu'écrit un geste de document l'est ici, relevé éventuel de la copie de travail compris (C3).
   */
  protected inOneInstant<T>(fn: () => T): T {
    return this.s.atInstant(this.s.now(), () => this.s.tx(fn));
  }
}
