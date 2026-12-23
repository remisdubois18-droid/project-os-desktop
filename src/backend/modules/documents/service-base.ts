/**
 * Documents — socle du service : chemins de l'espace, empreintes, place des dossiers, sources choisies, lignes et historique (US-053).
 */
import { constants, copyFileSync, fstatSync, isMissingFact, linkSync, lstatSync, mkdtempSync, rmSync, statSync, unlinkSync, type BigIntStats, type Stats } from '../../util/fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { Binding, TemplateSlot, TemplateVersion } from '../../../core/contracts/api/documents';
import type { Item, Project } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { methodWords } from '../../../core/documents/sources';
import { templateServes, type Serving } from '../../../core/documents/template-serving';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { maxSemver } from '../../../core/domain/semver';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import { runInWorkDirectory } from '../../util/files';
import { openNoFollowSync, READ_NONBLOCK, readBoundedFd, readBoundedFile, refuseSymbolicLink } from '../../util/bounded-file';
import { isPlacePart, samePlace, walkPlaceSync } from '../../util/place';
import { mountLabelOf, mountPermitted } from '../../workspace/mount-port';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { onShares } from '../../workspace/share-run';
import { adapterFor } from './adapters';
import { assertFolderWritable, missingRefusal, noteUnread, resolveDocumentPath, type FolderChangeGuard } from './folder';
import { READ_TOOL_MAX_BYTES } from './package';
import { readerFor } from './readers';
import { documentPath, documentsFolderOf } from '../../workspace/integrity';
import { projectFoldersOf, type ProjectFilePlace } from '../../workspace/project-folders';
import { storesDocuments } from '../../workspace/document-contents';
import { keepContent } from '../../workspace/keep-content';
import { keptContentsOf } from '../../workspace/kept-contents';
import { freshTemporary } from '../../util/temp-files';
import { isMinutesTemplate } from '../../../core/documents/minutes-sources';
import type { MeetingDetail } from '../../../core/contracts/api/meetings';
import { COPY_PLACE, type DetailsRow, type MountRefusal, type PlaceRefusal, type TemplateRow, type TemplateVersionRow, type VersionRow, copyReads, fileSize, identityOf, isAbsent, readDigest } from './service-support';
import { type ChosenSourceOptions, type ChosenSourceRefusal, type ChosenSourceUse, type CopyOutcome, type FileCheck, type StagedFile, type TemplateGesture, atItsPlace, chosenNodeVerdict, chosenSourceLink, closeQuietly, copyCheckedTo, copyFdToNewFile, copyWriteFailure, folderLinkRefusal, hasOtherName, linkTookPlace, onWindows, removeQuietly, removeTemp, templateLinkRefusal } from './copy-io';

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
  /** Documents dont le relevé d'un projet vient de relire la copie modifiée (voir `vouchForRelease`). */
  protected readonly vouched = new Set<string>();

  constructor(protected readonly s: WorkspaceSession) {}

  /** `files/documents/…` se résout sous le « Dossier des documents » de ce poste s'il est réglé (P4B), le reste dans l'espace. */
  protected abs(relative: string): string {
    return resolveDocumentPath(this.s.db, this.s.info.directory, relative);
  }

  /** Fichier d'une version, d'un modèle ou d'un fichier d'origine : voir `documentPath`. */
  protected contentPath(r: { relative_path: string; sha256: string }): string {
    return documentPath(this.s.db, this.s.info.directory, { rel: r.relative_path, sha256: r.sha256 });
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
    const path = this.contentPath(r);
    copyCheckedTo(path, target, { size: Number(r.size), sha256: r.sha256 }, `la copie de travail n’a pas été recréée`, {
      missing: (outcome, e) => {
        noteUnread(this.s.db, path, e);
        return missingRefusal(this.s.db, path, `Le fichier de la version ${r.version}`, outcome === 'absent' ? 'missing' : 'unreadable', ` : ${purpose}`);
      },
      altered: () => new PosError('WORKSPACE_INVALID', `Le fichier de la version ${r.version} a été altéré sur le disque : il ne correspond plus à son empreinte ; ${purpose}.`, { path }),
    });
    this.setBase(r.document_id, r);
  }

  /**
   * Base de la copie de travail de ce poste (C4, §3.4) : la version dont elle vient. Table propre au poste
   * (`document_working_copies`). Avec un « Dossier des documents » réglé, la copie est commune à tous les postes qui le
   * partagent : la base n'a plus de sens par poste, la comparaison reste faite à la dernière version, comme avant. Une copie rangée
   * dans le dossier de son projet n'est servie que par cet Espace de travail : sa base compte toujours.
   */
  protected baseOf(documentId: string): { versionId: string; size: number; sha256: string } | null {
    if (documentsFolderOf(this.s.db) !== null) {
      const rel = this.s.db.get<{ path: string }>('SELECT working_path AS path FROM document_details WHERE document_id = ?', documentId)?.path;
      if (rel === undefined || this.projectPlace(rel) === null) return null;
    }
    const r = this.s.db.get<{ base_version_id: string; base_sha256: string; base_size: number }>('SELECT base_version_id, base_sha256, base_size FROM document_working_copies WHERE document_id = ?', documentId);
    return r ? { versionId: r.base_version_id, size: Number(r.base_size), sha256: r.base_sha256 } : null;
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

  protected latestMethodVersion(methodKey: string): string {
    const v = this.referenceMethodVersion(methodKey);
    if (!v) throw new PosError('VALIDATION', 'La méthode de ce modèle n’a aucune version publiée.', { methodKey });
    return v;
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

  /** Champs du type de la réunion et libellé de son statut, lus dans la méthode du projet (aucun élément du projet). */
  protected meetingFieldDefs(meeting: MeetingDetail): { fields: FieldDef[]; stateLabel: string | null; project: Project } {
    const project = this.s.projects.get(meeting.meeting.projectId);
    const def = this.s.projects.methodOf(project);
    const fields = findType(def, meeting.meeting.typeKey)?.fields ?? [];
    const stateLabel = findState(findWorkflow(def, meeting.meeting.typeKey), meeting.meeting.state)?.label ?? meeting.meeting.state ?? null;
    return { fields, stateLabel, project };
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
    return row;
  }

  protected templateVersions(templateId: string): TemplateVersionRow[] {
    return this.s.db.all<TemplateVersionRow>('SELECT * FROM document_template_versions WHERE template_id = ? ORDER BY version', templateId);
  }

  protected toTemplateVersion(r: TemplateVersionRow): TemplateVersion {
    return {
      id: r.id,
      templateId: r.template_id,
      version: Number(r.version),
      status: r.status,
      fileName: r.file_name,
      relativePath: r.relative_path,
      absolutePath: this.contentPath(r),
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
      mkdtempSync(join(tmpdir(), work === 'import' ? 'project-os-import-document-' : 'project-os-modele-')),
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

  /**
   * **La seule suite de lecture contrôlée d'une source choisie** sous la racine des documents ou le dossier de l'espace (CH-12, ligne
   * `TECH.lecture-source-choisie` ; D-232, D234-IMPORT-DOCUMENT-SANS-LIEN) : un modèle (`readChosenSource`), un document
   * (`stageChosenSource`), le changement du dossier des documents (`D234-CHANGEMENT-DOSSIER`, étape b). `chosenPath` est le chemin
   * contrôlé (normalisé ; `chosenRootPlace`). La **première marche** reste chez l'appelant, avant toute ouverture. Dans cet ordre :
   * 1. ouverture sans suivre de lien (`openNoFollowSync`) ; un lien posé à la place du fichier : refus `tookPlace` ; autre erreur à
   *    l'ouverture ou au premier relevé : `opts.openFailure(e)` s'il est donné, sinon relancée ;
   * 2. `held`, relevé du descripteur (`fstat` en `bigint`) ; fichier à plus d'un nom : refus `names` (un second nom peut viser un
   *    fichier hors de l'espace, que ni la marche ni l'ouverture sans suivi ne voient) ;
   * 3. **avant tout usage** : marche refaite (refus `link` : un dossier du chemin devenu un lien entre la première marche et
   *    l'ouverture), puis relevé du chemin (`chosenNodeVerdict` : il désigne ce même nœud et en est le seul nom ; sinon refus `names`
   *    ou `changed`). Aucun octet du nœud ouvert n'est lu ni écrit nulle part avant ce verdict ;
   * 4. `use(fd, held, verify)` : l'usage lit **sur ce descripteur**, jamais par une seconde ouverture du chemin ; `verify()` fait les
   *    contrôles de l'étape 6 (usage qui publie lui-même, juste avant de publier). Dès qu'elle a été appelée, **qu'elle ait réussi ou
   *    levé un refus**, ces contrôles sont tenus pour faits : ils ne sont jamais refaits, ni par un second appel (sans effet), ni à
   *    la sortie. Un usage qui attrape le refus de `verify()` ne doit donc rien garder ni publier : la valeur qu'il rend est rendue
   *    telle quelle, sans second refus (décision d'ORCH, D-234 : « faits une fois, jamais refaits ») ;
   * 5. si `opts.afterUse` rend faux pour la valeur rendue, elle est rendue sans les contrôles d'après (rien n'a été gardé) ;
   * 6. sinon, si `verify()` n'a pas été appelée par l'usage : relevé du descripteur (plus d'un nom : refus `names` ; taille ou date de
   *    modification autres que `held` : refus `changed`), marche refaite, relevé du chemin (`chosenNodeVerdict`), marche refaite
   *    encore (un lien remis après la marche précédente). Seul le relevé du chemin dit que le nœud lu est celui du chemin choisi ;
   * 7. fermeture du descripteur, dans tous les cas. Si `use` rend une promesse, les étapes 5 à 7 s'enchaînent sur elle : la même
   *    suite, synchrone ou non.
   * Contrat de l'appelant : les refus et les erreurs des étapes 1 à 3, et toute erreur levée par `use` avant de rendre sa promesse,
   * sont **levés directement** par l'appel, même quand `use` rend une promesse ; seuls ceux des étapes 4 (après le premier `await`)
   * à 6 arrivent par la promesse rendue. Un appelant asynchrone écrit donc `try { await this.withChosenSource(…) } catch …`, jamais
   * `this.withChosenSource(…).catch(…)` seul. `walk` ne rend qu'un chemin (le premier élément lié) ou `null` : la cause précise d'un
   * refus de marche (lien, dossier hors de sa place, autre règle de l'appelant) reste chez l'appelant, qui peut la garder dans sa
   * propre fonction de marche ; `refusal` ne reçoit que `link` et ce chemin.
   * Hors de la règle du disque sans lettre (décision du propriétaire, section D-226, point 17 (d)) : la marche par défaut est celle
   * de la source choisie (`chosenSourceLink`, chemin réel illisible = « à sa place »), jamais `copyLink` ni `refusalOf`.
   * Sous Windows, le volume n'est pas comparé entre le relevé du chemin et celui du descripteur (deux API, risque de faux refus non
   * éprouvé) ; le numéro, si, ou à défaut (numéro 0) la taille et la date. Limites : sous une vraie course entre processus, le nombre
   * de noms peut se lire 1 pendant le retrait d'un second nom (constaté sous Linux, ext4, D-232), et un autre programme du poste peut
   * échanger très vite un dossier du chemin entre la marche d'avant l'usage et l'usage : Node n'offre ni `openat` ni lecture par
   * descripteur de dossier, ces courses sont fermées par les relevés, pas supprimées ; un échange suivi d'un retour du nœud
   * d'origine avant le relevé final ne change pas ce qui est lu (le nœud ouvert, sous la racine) ; au numéro 0, un relevé en retard
   * (cache d'un volume réseau) peut donner un refus « Réessayez », hypothèse non éprouvée. Faux refus possibles d'un cas sain : un
   * nom court 8.3 dans le chemin contrôlé (`atItsPlace` compare la forme longue à la forme courte) ; sous Windows, un fichier en
   * cours d'enregistrement, où l'ouverture émulée lève le refus `tookPlace` après deux écarts de taille ou de date. Rien de cela
   * n'est éprouvé sous Windows avant la troisième recette.
   */
  protected withChosenSource<R>(chosenPath: string, use: ChosenSourceUse<R>, opts: ChosenSourceOptions<R> = {}): R {
    const walk = opts.walk ?? ((path: string): string | null => this.chosenSourceLink(path));
    const refusal = (why: ChosenSourceRefusal, path = chosenPath): unknown => {
      if (opts.refusal) return opts.refusal(why, path);
      if (why === 'tookPlace') return linkTookPlace('Le fichier');
      if (why === 'changed') return new PosError('UNSUPPORTED', 'Le fichier a changé pendant la lecture : rien n’a été importé. Réessayez.');
      return chosenSourceLink(path, why);
    };
    let fd: number;
    try {
      fd = openNoFollowSync(chosenPath, READ_NONBLOCK);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ELOOP') throw refusal('tookPlace');
      if (opts.openFailure) return opts.openFailure(e);
      throw e;
    }
    let pending = false;
    try {
      let held: BigIntStats;
      try {
        held = fstatSync(fd, { bigint: true });
      } catch (e) {
        if (opts.openFailure) return opts.openFailure(e);
        throw e;
      }
      if (held.isFile() && held.nlink > 1n) throw refusal('names');
      // Un seul nom sur le descripteur ne prouve pas que ce nom est le chemin choisi (second nom d'un fichier hors de l'espace dont le
      // nom de l'espace est retiré juste après l'ouverture), ni que les dossiers du chemin sont restés à leur place (dossier remplacé
      // par un lien entre la marche de l'appelant et l'ouverture) : marche refaite, puis relevé du chemin.
      const placed = (): void => {
        const moved = walk(chosenPath);
        if (moved !== null) throw refusal('link', moved);
        const verdict = chosenNodeVerdict(held, lstatSync(chosenPath, { bigint: true, throwIfNoEntry: false }), onWindows());
        if (verdict !== 'same') throw refusal(verdict);
      };
      placed();
      // Contrôles d'après : tenus pour faits dès leur premier appel, qu'ils passent ou qu'ils lèvent (jamais refaits).
      let verified = false;
      const verify = (): void => {
        if (verified) return;
        verified = true;
        const now = fstatSync(fd, { bigint: true });
        if (now.nlink > 1n) throw refusal('names');
        if (now.size !== held.size || now.mtimeNs !== held.mtimeNs) throw refusal('changed');
        placed();
        const movedAfter = walk(chosenPath);
        if (movedAfter !== null) throw refusal('link', movedAfter);
      };
      const finish = (value: Awaited<R>): Awaited<R> => {
        if (!opts.afterUse || opts.afterUse(value)) verify();
        return value;
      };
      const result = use(fd, held, verify);
      if (typeof (result as { then?: unknown } | null | undefined)?.then === 'function') {
        pending = true;
        return Promise.resolve(result).then(finish).finally(() => closeQuietly(fd)) as R;
      }
      return finish(result as Awaited<R>) as R;
    } finally {
      if (!pending) closeQuietly(fd);
    }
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
    const path = this.contentPath(v);
    const check = this.checkFile(path, v, false);
    if (check === 'missing' || check === 'unreadable') throw missingRefusal(this.s.db, path, `Le fichier du modèle (version ${v.version})`, check);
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
   * Pour `changeFolder` (`folder.ts`, D234-CHANGEMENT-DOSSIER) : ce que le changement du dossier des documents appelle ici, sans
   * rien recopier. `placeInUse` : `refusalOf` réduit à la cause, au chemin et au libellé (sans volume ni numéro) ; elle juge la
   * racine **en usage au moment de l'appel** (l'ancienne pendant le plan et la copie, la nouvelle juste après le changement) et
   * note un disque monté sans lettre refusé. `withSource` : la suite commune `withChosenSource`, avec la marche de l'appelant.
   */
  folderChangeGuard(): FolderChangeGuard {
    return {
      placeInUse: (relativePath) => {
        const refusal = this.refusalOf(relativePath);
        if (refusal === null) return null;
        const path = `files/documents/${relative(this.abs('files/documents'), refusal.path).split(sep).join('/')}`;
        return { cause: refusal.cause, path: refusal.path, label: refusal.mount?.label ?? mountLabelOf(this.s.db, 'documents', path) };
      },
      withSource: (path, walk, use, options = {}) => this.withChosenSource(path, use, { ...options, walk }),
    };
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
