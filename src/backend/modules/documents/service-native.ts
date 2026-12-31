/**
 * Documents — édition native des documents Word, PowerPoint et Excel et leurs exports (US-053).
 */
import { lstatSync, statSync, writeFileSync } from '../../util/fs';
import { basename, extname, join } from 'node:path';
import type { ApiParams } from '../../../core/contracts/api';
import type { DocumentDetail } from '../../../core/contracts/api/documents';
import { PosError } from '../../../core/contracts/errors';
import { checkMainType, encodeLike, invalidPackage, packageBytes, parsePart as parsePackagePart, readEntries as readPackageEntries, type Entry, type InvalidPackage } from './package';
import { applyNativeEdits, nativeApiBlocks, nativeDocumentXml, NativeParts, readNativeBody, type LinkedData, type NativeBody } from '../../../core/documents/wordml';
import type { LiveWrite } from '../../../core/documents/wordml-native';
import type { LiveSource } from '../../../core/contracts/api/documents-live';
import { lockedFullText } from '../../../core/documents/wordml-native';
import { nativePrintDocument, printedBy, type PrintDocument } from '../../../core/documents/print-html';
import type { PageLogo } from '../../../core/documents/charter';
import { nativePdfObstacle, type NativePdfObstacle } from '../../../core/documents/print-html';
import { rootElement, serializeXml, type XmlDocument } from '../../../core/documents/xml';
import { parseHtml } from '../../../core/documents/page-html';
import { odtTree } from '../../../core/documents/page-odt';
import { pageFromTree } from '../../../core/documents/page-tree';
import { NATIVE_LIMITS, type NativeDocument, type NativeEditBlock, type NativePictureInput } from '../../../core/contracts/api/documents';
import { assertPageSize, offerPictures, pageLogo, pictureReader, settlePictures, shownPictures } from './native-pictures';
import { MAIN_PART_NAME as NATIVE_MAIN_PART } from '../../../core/documents/wordml-build';
import { editNativeSlides, nativePresentationEntries, readNativeSlides } from './pptx';
import { editNativeWorkbook, nativeWorkbookEntries, readNativeWorkbook } from './xlsx';
import { partHasRevision, readDocxReview, readRunningText, runningReferences } from '../../../core/documents/wordml';
import { relatedPart, relationshipsOf } from './pptx';
import { entryByPartName } from './package';
import { DOCUMENT_ENTITY, NATIVE_DOCUMENT_MAIN, NATIVE_OFFICE, type VersionPlan, missingVersion, nativeFormatRefusal, versionRead } from './service-support';
import { removeQuietly, removeTemp } from './copy-io';
import { blankPageParts } from '../../../core/documents/page-docx';
import { OPEN_FORMAT_LABELS, openFormatLosses, pageHtml, pageMarkdown, pageOdtParts, pageText, type OpenFormat } from '../../../core/documents/open-formats';
import { PAGE_FILE_EXTENSIONS, PAGE_FILE_MAX_BYTES, PAGE_PACKAGE_MAX_BYTES, pageFromMarkdown, pageFromText, pageTooLong, type ImportedPage, type Lost } from '../../../core/documents/page-import';
import { decodeBytes, detectUtf16WithoutBom, hasNulBytes } from '../../../core/imports/encoding';
import type { FieldValues } from '../../../core/contracts/entities';
import { restoreLive } from '../../../core/documents/wordml-live';
import type { VersionRow } from './service-support';
import { DocumentSync } from './service-sync';
import { DocumentShelving } from './shelves';
import { isPasswordRefusal } from '../../util/file-password';
import { removeWhatCan, temporaryFolder } from '../../util/private-dir';
import { markAiFile } from '../../workspace/ai-mark';

const PAGE_EXTENSION = '.docx';
const emptyFile = () => new PosError('VALIDATION', 'Ce fichier est vide.');
/** Octets nuls sans être de l'UTF-16 : une image ou un programme renommé, jamais du texte. */
const decodedAsBinary = (bytes: Buffer): boolean => !(bytes[0] === 0xff && bytes[1] === 0xfe) && !(bytes[0] === 0xfe && bytes[1] === 0xff) && detectUtf16WithoutBom(bytes) === null && hasNulBytes(bytes);

export interface WordPackage {
  entries: Entry[];
  main: Entry;
  doc: XmlDocument;
  body: NativeBody;
}

/** Listes et graphiques du projet que ces blocs demandent (D-717). */
export const liveSourcesIn = (blocks: readonly NativeEditBlock[]): LiveSource[] => blocks.flatMap((b) => (b.kind === 'live' ? [b.source] : []));

/** Parties d'une page vide. */
export const blankWordEntries = (): Entry[] => blankPageParts().map((x) => ({ name: x.name, data: Buffer.from(x.text, 'utf8') }));

const invalidOdt = invalidPackage('un texte OpenDocument (.odt)');

/** Couche de l'édition native du service des documents (voir `service.ts`). */
export abstract class DocumentNative extends DocumentSync {
  /**
   * Paquet et corps lus d'une version Word (`.docx`) pour l'éditeur natif : empreinte contrôlée (`versionFile`), taille bornée
   * (`NATIVE_LIMITS.fileBytes`) avant toute lecture, type de la partie principale « document Word ». Un refus est rendu comme
   * raison (`refusal`) : la page montre pourquoi la version n'est pas modifiable ici, sans erreur.
   */
  protected nativeSource(documentId: string, versionId?: string): { file: { path: string; version: number; fileName: string; id: string }; package?: WordPackage; refusal: string | null } {
    const rows = this.versionRows(documentId);
    const row = versionId ? rows.find((r) => r.id === versionId) : rows[rows.length - 1];
    const v = this.versionFile(documentId, versionId);
    const file = { path: v.path, version: v.version, fileName: v.fileName, id: row!.id };
    if (extname(v.fileName).toLowerCase() !== '.docx') return { file, refusal: nativeFormatRefusal(v.fileName) };
    const size = statSync(v.path).size;
    if (size > NATIVE_LIMITS.fileBytes) return { file, refusal: `Ce document dépasse ${NATIVE_LIMITS.fileBytes / 1024 / 1024} Mio : il se modifie dans l’éditeur du poste (« Ouvrir pour modifier »).` };
    try {
      const found = this.wordPackage(v.path);
      this.restoreLives(documentId, rows.slice(0, rows.indexOf(row!)), found.body);
      return { file, package: found, refusal: null };
    } catch (e) {
      if (!PosError.is(e)) throw e;
      return { file, refusal: isPasswordRefusal(e) ? e.message : `Ce fichier ne peut pas être lu en blocs : ${e.message}` };
    }
  }

  /**
   * D-717 : LibreOffice garde les listes et graphiques du projet, pas leurs réglages. Ils se reprennent dans la version la plus récente,
   * parmi celles d'avant, qui les a encore.
   */
  private restoreLives(documentId: string, before: readonly VersionRow[], body: NativeBody): void {
    let lost = body.blocks.flatMap((b) => (b.parsed.kind === 'live' && !b.parsed.source ? [b.parsed] : []));
    for (const row of [...before].reverse().slice(0, 20)) {
      if (lost.length === 0) return;
      if (extname(row.file_name).toLowerCase() !== '.docx') continue;
      try {
        const { parts } = this.wordPackage(this.versionFile(documentId, row.id).path).body;
        for (const b of lost) {
          const kept = parts.liveSettings(b.id);
          if (kept) restoreLive(b, kept);
        }
      } catch (e) {
        // Version pas encore arrivée, ou abîmée : une plus ancienne les a peut-être.
        if (!PosError.is(e)) throw e;
      }
      lost = lost.filter((b) => !b.source);
    }
  }

  /** Paquet et corps d'un fichier Word sans macros ; `PosError` s'il ne se lit pas. */
  protected wordPackage(path: string): WordPackage {
    return this.wordPackageOf(readPackageEntries(path, invalidPackage('un document Word (.docx)'), ['[Content_Types].xml', NATIVE_MAIN_PART]));
  }
  protected wordPackageOf(entries: Entry[]): WordPackage {
    const invalid = invalidPackage('un document Word (.docx)');
    checkMainType(entries, NATIVE_MAIN_PART, [NATIVE_DOCUMENT_MAIN], 'un document Word (.docx)', 'document Word sans macros', invalid);
    const main = entries.find((e) => e.name === NATIVE_MAIN_PART)!;
    const doc = parsePackagePart(main, invalid);
    return { entries, main, doc, body: readNativeBody(doc, this.nativeParts(entries, invalid)) };
  }

  /** Page neuve faite des blocs donnés. */
  protected newWordPage(blocks: readonly NativeEditBlock[], live: LiveWrite | null = null, pictures: readonly NativePictureInput[] = []): Buffer {
    return packageBytes(this.wordEntries(blankWordEntries(), () => blocks, live, pictures), ['[Content_Types].xml']);
  }

  /** Paquet Word dont la page est réécrite par ces blocs, tirés de ce qu'elle porte. */
  protected wordEntries(entries: Entry[], blocksOf: (body: NativeBody) => readonly NativeEditBlock[], live: LiveWrite | null = null, pictures: readonly NativePictureInput[] = []): Entry[] {
    const invalid = invalidPackage('un document Word (.docx)');
    const main = entryByPartName(entries, NATIVE_MAIN_PART)!;
    const doc = parsePackagePart(main, invalid);
    const body = readNativeBody(doc, this.nativeParts(entries, invalid));
    const blocks = blocksOf(body);
    const offered = pictures.length > 0 ? offerPictures(body.parts, blocks, pictures, () => []) : [];
    return this.nativeEntries({ entries, main, body }, nativeDocumentXml(doc, body, applyNativeEdits(body, blocks, live)), offered);
  }

  /** D-590 : styles, listes et liens du paquet. Une partie est lue par le lecteur borné du module ; illisible, elle est nommée. */
  protected nativeParts(entries: Entry[], invalid: InvalidPackage): NativeParts {
    return new NativeParts((name) => {
      const entry = entryByPartName(entries, name);
      return entry ? serializeXml(parsePackagePart(entry, invalid)) : null;
    }, pictureReader(entries));
  }

  /** D-590 : paquet dont la partie principale est réécrite, complété des listes et liens nouveaux. D-608 : ses images ajoutées (`offered`) ou retirées. */
  protected nativePackage(pkg: { entries: Entry[]; main: Entry; body: NativeBody }, xml: string, offered: readonly Entry[] = []): Buffer {
    return packageBytes(this.nativeEntries(pkg, xml, offered), ['[Content_Types].xml']);
  }

  protected nativeEntries(pkg: { entries: Entry[]; main: Entry; body: NativeBody }, xml: string, offered: readonly Entry[]): Entry[] {
    const dropped = pkg.body.parts.dropPictures(xml);
    const changes = new Map(pkg.body.parts.changes().map((c) => [c.name, c.text]));
    const entries = pkg.entries.map((e) => {
      const changed = [...changes.keys()].find((name) => entryByPartName(pkg.entries, name) === e);
      if (changed === undefined) return e === pkg.main ? { name: e.name, data: encodeLike(e, xml) } : e;
      const text = changes.get(changed)!;
      changes.delete(changed);
      return { name: e.name, data: encodeLike(e, text) };
    });
    const written = [...entries, ...[...changes].map(([name, text]) => ({ name, data: Buffer.from(text, 'utf8') }))];
    return settlePictures(written, pkg.body.parts, offered, dropped);
  }

  /**
   * D-288 (Doc-G) : paquet d'une version `.pptx` ou `.xlsx` pour la modification ciblée : empreinte contrôlée (`versionFile`),
   * taille bornée (`NATIVE_LIMITS.fileBytes`) avant toute lecture, type principal « sans macros » exigé par l'adaptateur. Un
   * refus est rendu comme raison (`refusal`), comme pour `nativeSource` (réservée au DOCX).
   */
  protected nativeOffice(documentId: string, versionId?: string): { file: { path: string; version: number; fileName: string; id: string }; kind: 'pptx' | 'xlsx'; entries?: Entry[]; refusal: string | null } {
    const rows = this.versionRows(documentId);
    const row = versionId ? rows.find((r) => r.id === versionId) : rows[rows.length - 1];
    const v = this.versionFile(documentId, versionId);
    const file = { path: v.path, version: v.version, fileName: v.fileName, id: row!.id };
    const kind = extname(v.fileName).toLowerCase() === '.pptx' ? 'pptx' : 'xlsx';
    const what = kind === 'pptx' ? 'Cette présentation' : 'Ce classeur';
    if (statSync(v.path).size > NATIVE_LIMITS.fileBytes) return { file, kind, refusal: `${what} dépasse ${NATIVE_LIMITS.fileBytes / 1024 / 1024} Mio : utilisez « Ouvrir pour modifier » (éditeur du poste).` };
    try {
      return { file, kind, entries: kind === 'pptx' ? nativePresentationEntries(v.path) : nativeWorkbookEntries(v.path), refusal: null };
    } catch (e) {
      if (!PosError.is(e)) throw e;
      return { file, kind, refusal: isPasswordRefusal(e) ? e.message : `Ce fichier ne peut pas être modifié dans Project OS : ${e.message} Utilisez « Ouvrir pour modifier ».` };
    }
  }

  /** `documents.readNative` : blocs d'une version (dernière par défaut) ; lecture seule. */
  readNative(p: { documentId: string; versionId?: string | undefined; commonWith?: string | undefined }): NativeDocument {
    if (p.commonWith !== undefined) return this.readNative({ documentId: p.documentId, versionId: this.commonVersion(p.documentId, p.versionId ?? this.versionRows(p.documentId).at(-1)?.id ?? '', p.commonWith) });
    const c = this.docContext(p.documentId);
    // D-288 (Doc-G) : présentation ou classeur reçus ; `blocks` vide, diapositives ou feuilles, pertes dites.
    // Extension lue sur la ligne de version (relance 1) : le fichier n'est contrôlé (haché) qu'une fois, par la lecture qui suit.
    const rows = this.versionRows(p.documentId);
    const last = rows.at(-1);
    const latest = { latestVersion: Number(last?.version ?? 0), latestVersionId: last?.id ?? '' };
    const row = p.versionId ? rows.find((r) => r.id === p.versionId) : last;
    if (row && NATIVE_OFFICE.has(extname(row.file_name).toLowerCase())) {
      const src = this.nativeOffice(p.documentId, p.versionId);
      const head = { documentId: p.documentId, versionId: src.file.id, version: src.file.version, ...latest, fileName: src.file.fileName, title: c.item.title };
      if (!src.entries) return { ...head, editable: false, refusal: src.refusal, blocks: [] };
      try {
        const read = src.kind === 'pptx' ? readNativeSlides(src.entries) : readNativeWorkbook(src.entries);
        return { ...head, editable: true, refusal: null, blocks: [], ...('slides' in read ? { slides: read.slides } : { sheets: read.sheets }), losses: read.losses };
      } catch (e) {
        if (!PosError.is(e)) throw e;
        return { ...head, editable: false, refusal: `Ce fichier ne peut pas être modifié dans Project OS : ${e.message} Utilisez « Ouvrir pour modifier ».`, blocks: [] };
      }
    }
    const src = this.nativeSource(p.documentId, p.versionId);
    const head = { documentId: p.documentId, versionId: src.file.id, version: src.file.version, ...latest, fileName: src.file.fileName, title: c.item.title };
    if (!src.package) return { ...head, editable: false, refusal: src.refusal, blocks: [] };
    // D-288 (Doc-I) : commentaires, révisions, en-tête et pied, présents seulement si le fichier en porte ; partie illisible : motif dit.
    let extras: ReturnType<DocumentNative['nativeWordExtras']>;
    try {
      extras = this.nativeWordExtras(src.package);
    } catch (e) {
      if (!PosError.is(e)) throw e;
      return { ...head, editable: false, refusal: `Ce fichier ne peut pas être lu en blocs : ${e.message}`, blocks: [] };
    }
    const { runningRevision: _revised, ...shown } = extras as typeof extras & { runningRevision?: true };
    return { ...head, editable: true, refusal: null, blocks: nativeApiBlocks(src.package.body, c.item.projectId), ...shownPictures(src.package.entries, src.package.body), ...shown };
  }

  /**
   * D-288 (Doc-I, ajout) — annotations et en-tête et pied d'un document Word lu en blocs : commentaires (`word/comments.xml`, par la
   * relation de la partie principale), révisions suivies du corps, en-tête et pied « par défaut » de la dernière section. Champs
   * absents s'il n'y a rien ; partie reliée illisible : refus `VALIDATION` (l'appelant le rend comme motif). Lecture seule.
   */
  protected nativeWordExtras(pkg: { entries: Entry[]; body: NativeBody }, only: 'all' | 'running' = 'all'): Partial<NativeDocument> & { runningRevision?: true } {
    const invalid = invalidPackage('un document Word (.docx)');
    // Relance 1 (m3, m5) : toute erreur de lecture d'une partie (y compris une référence de caractère invalide, `RangeError`) devient un
    // refus `VALIDATION` qui nomme la partie ; jamais une erreur interne.
    const named = <T>(label: string, f: () => T): T => {
      try {
        return f();
      } catch (e) {
        const why = e instanceof Error ? e.message : String(e);
        throw new PosError('VALIDATION', `${label} illisible : ${why}`);
      }
    };
    const rels = named('relations du document (word/_rels/document.xml.rels)', () => relationshipsOf(pkg.entries, NATIVE_MAIN_PART, false, invalid));
    const part = (rel: { target: string } | undefined) => {
      if (!rel) return null;
      const name = relatedPart(NATIVE_MAIN_PART, rel.target);
      const entry = entryByPartName(pkg.entries, name);
      return entry ? { name, entry } : null;
    };
    const out: Partial<NativeDocument> & { runningRevision?: true } = {};
    if (only === 'all') {
      const comments = part(rels.find((r) => /\/comments$/.test(r.type)));
      const doc = comments ? named(`partie des commentaires (${comments.name})`, () => parsePackagePart(comments.entry, invalid)) : null;
      const review = named(comments ? `partie des commentaires (${comments.name}) ou repères du corps` : 'repères de révision du corps', () => readDocxReview(pkg.body, doc));
      if (review.comments.length > 0) out.comments = review.comments;
      if (review.revisions.length > 0) out.revisions = review.revisions;
      if (review.omitted.comments > 0 || review.omitted.revisions > 0) out.reviewOmitted = review.omitted;
    }
    const refs = runningReferences(pkg.body);
    for (const [key, id, label] of [['header', refs.header, 'en-tête'], ['footer', refs.footer, 'pied de page']] as const) {
      const found = id === null ? null : part(rels.find((r) => r.id === id && new RegExp(`/${key}$`).test(r.type)));
      if (!found) continue;
      const read = named(`${label} (${found.name})`, () => {
        const doc = parsePackagePart(found.entry, invalid);
        return { revised: partHasRevision(doc), lines: readRunningText(doc) };
      });
      // Une révision dans l'en-tête ou le pied ferait imprimer un état non accepté : l'export refuse, l'écran le dit d'avance.
      if (read.revised) out.runningRevision = true;
      // Relance 3 (R4) : une partie qui porte une révision est rendue même sans texte imprimable (texte supprimé seulement) : l'écran dit
      // alors le refus de l'export par la même règle (`nativePdfObstacle`).
      if (read.lines.length > 0 || read.revised) out[key] = { part: found.name, lines: read.lines, ...(read.revised ? { revised: true as const } : {}) };
    }
    return out;
  }

  /**
   * Relecture R1 : la copie de travail modifiée hors de Project OS (éditeur du poste) pendant la saisie a été relevée comme version
   * `recorded` (opération « Relire » à part, lancée par le gestionnaire avant l'enregistrement) : c'est une version concurrente.
   * Le brouillon n'est pas enregistré par-dessus (il repartirait de la version de départ et la version courante perdrait la
   * modification) : refus `CONFLICT` avec `latestVersion`, qui ouvre la reprise de l'écran (voir la version, enregistrer le
   * brouillon après elle, ou l'abandonner).
   */
  nativeExternalConflict(documentId: string, baseVersion: number, recorded: number): PosError {
    return new PosError(
      'CONFLICT',
      `La copie de travail de ce document a été modifiée hors de Project OS (éditeur du poste) : cette modification vient d’être enregistrée comme version ${recorded}. Votre brouillon n’a pas été enregistré : il est gardé à l’écran ; comparez avec la version ${recorded}, puis enregistrez-le comme version suivante ou abandonnez-le.`,
      { baseVersion, latestVersion: recorded, latestVersionId: versionRead(this.versionRows(documentId), recorded, undefined)?.id, external: true },
    );
  }

  /**
   * `documents.saveNativeVersion` : modèle de `saveDiagramVersion` (refus `CONFLICT` sur `baseVersion`, une transaction, opération
   * « enregistrer une version »). Une copie de travail modifiée hors application est relevée d'abord par le gestionnaire, comme
   * version à part (`nativeExternalConflict`) ; si elle change encore entre ce relevé et l'enregistrement, rien n'est écrit (refus
   * `CONFLICT`, à réessayer). Le fichier est le paquet de la version de départ dont seule la partie principale est réécrite
   * (`applyNativeEdits`) ; texte de recherche lu par l'adaptateur DOCX.
   */
  saveNativeVersion(p: ApiParams<'documents.saveNativeVersion'>, live: LiveWrite | null = null): DocumentDetail {
    const written: string[] = [];
    try {
      // Copie de travail relue (refus si elle est illisible, verrouillée par un éditeur) : elle sera remplacée par la version.
      const releve = this.prepareReleve(p.documentId, 'refuse');
      if (releve) removeTemp(releve.staged.path);
      this.inOneInstant(() => {
        const c = this.docContext(p.documentId);
        this.assertDocWritable(c);
        const ext = c.details ? extname(c.details.working_path).toLowerCase() : '';
        if (!c.details || (ext !== '.docx' && !NATIVE_OFFICE.has(ext))) {
          throw new PosError('VALIDATION', 'Ce document n’est ni un document Word (.docx), ni une présentation PowerPoint (.pptx), ni un classeur Excel (.xlsx) : il ne se modifie pas dans Project OS.');
        }
        // D-288 (Doc-G) : une seule forme de demande par format ; rien n'est écrit sinon.
        if (ext === '.docx' ? p.slides !== undefined || p.slideOrder !== undefined || p.cells !== undefined : p.blocks.length > 0 || p.pictures !== undefined || (ext === '.pptx' ? p.cells !== undefined : p.slides !== undefined || p.slideOrder !== undefined)) {
          throw new PosError('VALIDATION', `Demande incohérente pour ce ${ext === '.docx' ? 'document Word' : ext === '.pptx' ? 'fichier de présentation' : 'classeur'} : rien n’a été enregistré.`);
        }
        if (releve) {
          throw new PosError('CONFLICT', 'La copie de travail de ce document vient d’être modifiée hors de Project OS (éditeur du poste) : rien n’a été enregistré. Votre brouillon est gardé à l’écran : enregistrez-le de nouveau ; la modification faite hors de Project OS sera d’abord enregistrée comme version à part.', { baseVersion: p.baseVersion });
        }
        const rows = this.versionRows(c.item.id);
        const next = this.nextVersion(c.item.id);
        const latestRow = rows.at(-1);
        const latest = next - 1;
        const baseRow = versionRead(rows, p.baseVersion, p.baseVersionId);
        if (!latestRow || baseRow?.id !== latestRow.id) {
          const by = latestRow?.created_by;
          const base = Number(baseRow?.version ?? p.baseVersion);
          throw new PosError(
            'CONFLICT',
            baseRow || base < latest
              ? `La version ${latest}${by ? ` (ajoutée par ${by})` : ''} est plus récente que la version ${base} que vous modifiez : rien n’a été enregistré. Votre brouillon est gardé à l’écran : comparez avec la version ${latest}, puis enregistrez-le comme version suivante ou abandonnez-le.`
              : `La version ${base} de ce document n’existe pas (dernière version : ${latest}) : rien n’a été enregistré.`,
            { baseVersion: base, latestVersion: latest, latestVersionId: latestRow?.id },
          );
        }
        if (p.sourceVersionId === undefined && p.sourceVersion !== undefined && p.sourceVersion > latest) throw new PosError('VALIDATION', `La version de départ ${p.sourceVersion} n’existe pas : rien n’a été enregistré.`);
        const sourceRow = p.sourceVersionId === undefined && p.sourceVersion === undefined ? latestRow : versionRead(rows, p.sourceVersion ?? p.baseVersion, p.sourceVersionId);
        if (!sourceRow) throw missingVersion(p.sourceVersion ?? p.baseVersion);
        const sourceNumber = Number(sourceRow.version);
        const draftRow = rows.find((r) => r.id === p.draftVersionId);
        // D-288 (doc-h2) : provenance d'une fusion de deux versions enregistrées, contrôlée avant toute écriture.
        const merged = p.merge ? this.mergeProvenance(rows, ext, sourceRow, p.merge) : null;
        let content: Buffer;
        if (ext === '.docx') {
          const src = this.nativeSource(c.item.id, sourceRow.id);
          if (!src.package) throw new PosError('VALIDATION', `${src.refusal ?? 'Cette version ne se modifie pas dans Project OS.'} Rien n’a été enregistré.`);
          const { doc, body } = src.package;
          const offered = offerPictures(body.parts, p.blocks, p.pictures ?? [], () => this.otherPackages(c.item.id, sourceRow.id));
          content = markAiFile(this.s, this.nativePackage(src.package, nativeDocumentXml(doc, body, applyNativeEdits(body, p.blocks, live, this.linkedData(p.documentId, sourceRow.id))), offered));
          if (offered.length > 0) assertPageSize(content);
        } else {
          // D-288 (Doc-G) : paquet de la version de départ dont seules les parties touchées sont réécrites (adaptateur).
          if (extname(sourceRow.file_name).toLowerCase() !== ext) throw new PosError('VALIDATION', `La version ${sourceNumber} n’est pas un fichier ${ext} : rien n’a été enregistré.`);
          const src = this.nativeOffice(c.item.id, sourceRow.id);
          if (!src.entries) throw new PosError('VALIDATION', `${src.refusal ?? 'Cette version ne se modifie pas dans Project OS.'} Rien n’a été enregistré.`);
          const edited = ext === '.pptx' ? editNativeSlides(src.entries, p.slides ?? [], p.slideOrder) : editNativeWorkbook(src.entries, p.cells ?? []);
          content = markAiFile(this.s, packageBytes(edited, ['[Content_Types].xml']));
        }
        const text = this.nativeText(content, ext);
        const origin = merged
          ? `Fusion dans Project OS des versions ${merged.versions[0]} et ${merged.versions[1]} (version commune ${merged.common})`
          : sourceNumber === latest
            ? 'Modifiée dans Project OS'
            : `Modifiée dans Project OS à partir de la version ${sourceNumber}`;
        const plan: VersionPlan = { ...this.planFileVersion(c.item, c.details, content, 'imported', text, [origin, p.note].filter(Boolean).join(' — '), next), madeFrom: sourceRow.id };
        this.writeVersion(plan, c.details, written);
        // Action d'historique existante (comme `saveDiagramVersion`) : connue du filtrage des lecteurs partiels (relecture R6).
        // doc-h2 : la provenance d'une fusion est portée par cet événement (ajout seul, aucune migration), relue par `mergeField`.
        this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, 'version_imported', merged ? `Version ${next} : ${origin.charAt(0).toLowerCase()}${origin.slice(1)}` : `Version ${next} modifiée dans Project OS`, {
          ref: c.item.ref,
          version: next,
          from: sourceNumber,
          ...(merged ? { merge: { versionId: plan.id, ...merged } } : draftRow ? { merge: { versionId: plan.id, ids: [draftRow.id] } } : {}),
        });
      });
      return this.get(p.documentId);
    } catch (e) {
      for (const f of written) removeQuietly(f);
      throw e;
    }
  }

  /** Valeurs que les données du projet écriraient aujourd'hui dans une version, lues à la première demande (`DocumentReuse`). */
  protected abstract linkedData(documentId: string, versionId: string): LinkedData;

  /** D-717 : ce que la page enregistrée tiendra à jour, blocs gardés de la version de départ compris. */
  liveSources(p: ApiParams<'documents.saveNativeVersion'>): { projectId: string; sources: LiveSource[] } {
    const { projectId } = this.docContext(p.documentId).item;
    const rows = this.versionRows(p.documentId);
    const row = p.sourceVersionId === undefined && p.sourceVersion === undefined ? rows.at(-1) : versionRead(rows, p.sourceVersion ?? p.baseVersion, p.sourceVersionId);
    const kept = row && p.blocks.length && extname(row.file_name).toLowerCase() === '.docx' ? (this.nativeSource(p.documentId, row.id).package?.body.blocks ?? []) : [];
    const own = p.blocks.flatMap((b) => {
      const parsed = b.kind === 'keep' ? kept[b.from]?.parsed : undefined;
      return parsed?.kind === 'live' && parsed.source && parsed.projectId === projectId ? [parsed.source] : [];
    });
    return { projectId, sources: [...own, ...liveSourcesIn(p.blocks)] };
  }

  /** D-608 : paquets des autres versions Word du document, la plus récente d'abord. */
  private *otherPackages(documentId: string, except: string): Iterable<Entry[]> {
    const rows = this.versionRows(documentId).filter((r) => r.id !== except && extname(r.file_name).toLowerCase() === '.docx').reverse().slice(0, 20);
    for (const r of rows) {
      const found = this.nativeSource(documentId, r.id).package;
      if (found) yield found.entries;
    }
  }

  /** `documents.createPage` (D-590) : page écrite dans Project OS, document Word d'une version. */
  createPage(p: { projectId: string; typeKey: string; title: string; fields?: FieldValues | undefined; blocks?: NativeEditBlock[] | undefined; pictures?: NativePictureInput[] | undefined; folderId?: string | undefined }, live: LiveWrite | null = null): DocumentDetail {
    const written: string[] = [];
    try {
      const content = markAiFile(this.s, this.newWordPage([{ kind: 'title', text: p.title }, ...(p.blocks ?? [{ kind: 'text' as const, text: '' }])], live, p.pictures));
      if (p.pictures?.length) assertPageSize(content);
      const text = this.nativeText(content, PAGE_EXTENSION);
      const id = this.inOneInstant(() => {
        const project = this.s.projects.get(p.projectId);
        this.s.projects.assertWritable(project);
        const type = this.documentType(this.s.projects.methodOf(project), p.typeKey);
        const item = this.createDocumentItem(project, type, p.title, p.fields, null, PAGE_EXTENSION);
        const details = this.details(item.id)!;
        this.writeVersion(this.planFileVersion(item, details, content, 'imported', text, 'Page créée dans Project OS', 1), details, written);
        this.record(project.id, DOCUMENT_ENTITY, item.id, 'imported', 'Page créée', { ref: item.ref });
        if (p.folderId) new DocumentShelving(this.s).shelve(item.id, p.folderId);
        return item.id;
      });
      return this.get(id);
    } catch (e) {
      for (const f of written) removeQuietly(f);
      throw e;
    }
  }

  /**
   * Texte de recherche d'un paquet écrit par l'éditeur natif : lu par l'adaptateur de son format (règle de `textOf`), depuis une
   * copie temporaire qui porte l'extension de la version (D-288, Doc-G : `.docx`, `.pptx` ou `.xlsx`).
   */
  protected nativeText(content: Buffer, ext: string): string {
    const dir = temporaryFolder('pos-natif-');
    try {
      const file = join(dir, `version${ext}`);
      writeFileSync(file, content);
      return this.textOf(file);
    } finally {
      removeWhatCan(dir);
    }
  }

  /** Page à écrire dans un format ouvert (`documents.exportNative`, D-593) : octets du fichier et ce qui n'y est pas repris. */
  openExport(documentId: string, versionId: string | undefined, format: OpenFormat): { version: number; bytes: Buffer; losses: string[] } {
    const doc = this.readNative({ documentId, versionId });
    if (extname(doc.fileName).toLowerCase() !== '.docx' || !doc.editable) throw new PosError('UNSUPPORTED', `Export en ${OPEN_FORMAT_LABELS[format]} : ${doc.refusal ?? 'seul un document Word (.docx) s’exporte dans ce format.'}`);
    // L'écran n'a que le début d'un passage verrouillé ; le fichier en reçoit tout le texte.
    const body = this.nativeSource(documentId, doc.versionId).package?.body.blocks ?? [];
    const blocks = doc.blocks.map((b, i) => (b.kind === 'locked' && body[i] ? { ...b, preview: lockedFullText(body[i]) } : b));
    const bytes = format === 'odt'
      ? markAiFile(this.s, packageBytes(pageOdtParts(doc.title, blocks, doc.pictures).map((p) => ({ name: p.name, data: p.base64 === undefined ? Buffer.from(p.text, 'utf8') : Buffer.from(p.base64, 'base64') })), ['mimetype'], ['mimetype']))
      : Buffer.from((format === 'html' ? pageHtml : format === 'md' ? pageMarkdown : pageText)(doc.title, blocks, doc.pictures), 'utf8');
    return { version: doc.version, bytes, losses: openFormatLosses(doc, format) };
  }

  /** `documents.readPageFile` (D-593, D-609) : page tirée d'un fichier Markdown, texte, page web ou OpenDocument. Lecture seule. */
  readPageFile(sourcePath: string): ImportedPage & { fileName: string } {
    const extension = extname(sourcePath).slice(1).toLowerCase();
    if (!(PAGE_FILE_EXTENSIONS as readonly string[]).includes(extension)) throw new PosError('VALIDATION', 'Choisissez un fichier Markdown (.md), texte (.txt), page web (.html) ou OpenDocument (.odt).');
    let page: ImportedPage;
    if (extension === 'odt') page = this.pageFromOdt(sourcePath);
    else {
      const bytes = this.pageBytes(sourcePath, PAGE_FILE_MAX_BYTES);
      if (decodedAsBinary(bytes)) throw new PosError('VALIDATION', 'Ce fichier ne contient pas de texte lisible.');
      const { text } = decodeBytes(bytes);
      if (!text.trim()) throw emptyFile();
      if (extension === 'txt') page = pageFromText(text);
      else if (extension === 'html' || extension === 'htm') {
        const { root, title } = parseHtml(text);
        page = pageFromTree(root, title);
      } else page = pageFromMarkdown(text);
    }
    if (page.blocks.length === 0 && page.title === null) throw new PosError('VALIDATION', 'Ce fichier ne contient aucun texte à reprendre.');
    const refusal = pageTooLong(page.blocks);
    if (refusal) throw new PosError('VALIDATION', refusal);
    return { ...page, fileName: basename(sourcePath) };
  }

  /** Octets du fichier choisi. Sa taille est jugée d'abord, pour dire la limite ; la lecture la contrôle de nouveau. */
  private pageBytes(sourcePath: string, max: number): Buffer {
    const found = lstatSync(sourcePath, { throwIfNoEntry: false });
    if (found?.isFile() && found.size > max) throw new PosError('VALIDATION', `Ce fichier dépasse ${max / 1024 / 1024} Mio. Partagez-le en plusieurs fichiers, puis recommencez.`);
    const bytes = this.readNoFollow(sourcePath, max, 'Le fichier choisi');
    if (bytes.length === 0) throw emptyFile();
    return bytes;
  }

  private pageFromOdt(sourcePath: string): ImportedPage {
    this.pageBytes(sourcePath, PAGE_PACKAGE_MAX_BYTES);
    const entries = readPackageEntries(sourcePath, invalidOdt, ['content.xml']);
    const root = (name: string) => {
      const entry = entries.find((e) => e.name === name);
      if (!entry) return null;
      if (entry.data.length > 5 * PAGE_FILE_MAX_BYTES) throw new PosError('VALIDATION', 'Ce fichier contient trop de texte pour une page. Partagez-le, puis recommencez.');
      return rootElement(parsePackagePart(entry, invalidOdt));
    };
    try {
      const lost: Lost = new Set();
      return pageFromTree(odtTree(root('content.xml')!, root('styles.xml'), lost), null, lost);
    } catch (e) {
      // Un numéro de caractère hors de la norme, par exemple.
      if (e instanceof RangeError) throw invalidOdt(e.message);
      throw e;
    }
  }

  /**
   * Version à exporter sans programme tiers (`documents.exportNative`) : fichier contrôlé ; pour le PDF, document imprimable
   * construit depuis ses blocs (refus si un bloc est verrouillé : il ne serait pas imprimé fidèlement).
   */
  nativeExport(documentId: string, versionId: string | undefined, format: 'docx' | 'pdf'): { path: string; version: number; fileName: string; sha256: string; print?: PrintDocument; /** La page est à la charte de l'espace. */ chartered?: boolean; logo?: PageLogo } {
    const c = this.docContext(documentId);
    if (format === 'docx') {
      const v = this.versionFile(documentId, versionId);
      if (extname(v.fileName).toLowerCase() !== '.docx') throw new PosError('UNSUPPORTED', `Export en DOCX : la version ${v.version} n’est pas un document Word (.docx).`);
      return { path: v.path, version: v.version, fileName: v.fileName, sha256: v.sha256 };
    }
    const src = this.nativeSource(documentId, versionId);
    if (!src.package) throw new PosError('UNSUPPORTED', `Export en PDF sans convertisseur : ${src.refusal ?? 'version illisible.'}`);
    // D-288 (Doc-I, relance 2) : règle unique `nativePdfObstacle`, partagée avec l'écran qui dit le refus d'avance.
    const blocks = nativeApiBlocks(src.package.body);
    const refuse = (o: NativePdfObstacle | null) => {
      if (o) throw new PosError('UNSUPPORTED', `Export en PDF sans convertisseur : la version ${src.file.version} ${o.why}. Utilisez « Exporter en PDF… », ou ouvrez le document dans l’éditeur du poste.`);
    };
    refuse(nativePdfObstacle(blocks, false));
    // D-288 (Doc-I) : en-tête et pied du document répétés sur chaque page du PDF ; partie reliée illisible : refus dit.
    let running: ReturnType<DocumentNative['nativeWordExtras']>;
    try {
      running = this.nativeWordExtras(src.package, 'running');
    } catch (e) {
      if (!PosError.is(e)) throw e;
      throw new PosError('UNSUPPORTED', `Export en PDF sans convertisseur : la version ${src.file.version} a une partie illisible (${e.message}).`);
    }
    refuse(nativePdfObstacle(blocks, !!running.runningRevision));
    const repeated = running.header || running.footer ? { ...(running.header ? { header: running.header.lines } : {}), ...(running.footer ? { footer: running.footer.lines } : {}) } : undefined;
    const logo = pageLogo(src.package.entries);
    return { path: src.file.path, version: src.file.version, fileName: src.file.fileName, sha256: '', chartered: src.package.body.parts.chartered, ...(logo ? { logo } : {}), print: nativePrintDocument(c.item.title, blocks, printedBy(new Date()), repeated, shownPictures(src.package.entries, src.package.body).pictures) };
  }
}
