/**
 * Documents — modèles créés et modifiés dans Project OS (D-622, D-623) : un vrai fichier Word, Excel ou PowerPoint, écrit par la même
 * porte que l'import (inspection, empreinte, magasin chiffré ou dossier commun). Un brouillon se réécrit ; une version publiée reste
 * figée et sa modification crée le brouillon suivant.
 */
import { statSync, writeFileSync } from '../../util/fs';
import { extname, join } from 'node:path';
import type { ApiParams } from '../../../core/contracts/api';
import { CREATED_HERE, NATIVE_LIMITS, templateDesignSchema, templateVersionRecordSchema, type Binding, type NativeBlock, type NativeEditBlock, type TemplateAspect, type TemplateContent, type TemplateDesign, type TemplateDetail } from '../../../core/contracts/api/documents';
import { PosError } from '../../../core/contracts/errors';
import { charterDesign, charterRunning, charterStylesXml, stylesAspect, stylesWrittenHere } from '../../../core/documents/charter';
import { slotsIn, writtenBindings } from '../../../core/documents/template-slots';
import { applyNativeEdits, nativeApiBlocks, nativeDocumentXml, type NativeBody } from '../../../core/documents/wordml';
import { dropIfUnused } from '../../workspace/keep-content';
import { sha256 } from '../../util/hash';
import { parseJson } from '../../util/json';
import { assertPageSize, designBytes, designPictures, offerPictures, runningOf, pageOf, shownPictures, withPage, withRunning } from './native-pictures';
import { noteTemplateOrigin, templateZone } from './origin-mark';
import { charterOf, type CharterLogo, type StoredCharter } from './charter';
import { encodeLike, entryByPartName, packageBytes, partText, type Entry } from './package';
import { editNativeSlides, nativePresentationEntries, readNativeSlides } from './pptx';
import { samePackage } from './same-package';
import { blankWordEntries, DocumentNative } from './service-native';
import { safeFileName, TEMPLATE_ENTITY, type TemplateRow, type TemplateVersionRow } from './service-support';
import { designFile, designOf, withoutDesign } from './template-design-file';
import { editNativeWorkbook, nativeWorkbookEntries, readNativeWorkbook } from './xlsx';

const EDITED = new Set(['.docx', '.pptx', '.xlsx']);
const IN_OFFICE = 'Exportez-le, modifiez-le dans votre logiciel, puis importez une nouvelle version.';
const NOTHING = 'Rien n’a été enregistré.';

/** Titre ou intertitre repris tel quel, pour qu'il reçoive le style de la charte ; tout autre passage est gardé à l'octet. */
const charteredBlock = (b: NativeBlock, from: number): NativeEditBlock =>
  (b.kind === 'title' || b.kind === 'heading') && !b.styled && b.links.length === 0 && b.text !== '' ? { kind: b.kind, text: b.text, from, ...(b.level ? { level: b.level } : {}), ...(b.align ? { align: b.align } : {}) } : { kind: 'keep', from };

const STYLES_PART = 'word/styles.xml';
const withCharterStyles = (entries: Entry[], c: TemplateAspect): Entry[] => {
  const styles = entryByPartName(entries, STYLES_PART);
  return entries.map((e) => (e === styles ? { name: e.name, data: encodeLike(e, charterStylesXml(partText(e) ?? '', c)) } : e));
};
/** Polices et couleurs du fichier, quand il a des styles. */
const aspectOf = (entries: Entry[]): Pick<TemplateContent, 'aspect'> => {
  const styles = entryByPartName(entries, STYLES_PART);
  const text = styles && partText(styles);
  return text ? { aspect: stylesAspect(text) } : {};
};
/** Page Word à qui la charte se donne : modèle créé ici, et pas enregistré depuis par un autre logiciel. */
const wordTakesCharter = (t: TemplateRow, entries: Entry[]): boolean => {
  const styles = entryByPartName(entries, STYLES_PART);
  return t.origin_ref === CREATED_HERE && (!styles || stylesWrittenHere(partText(styles) ?? ''));
};
const sentLogo = (logo: CharterLogo) => ({ id: sha256(logo.bytes), data: logo.picture.data });

/** Couche des modèles écrits dans Project OS (voir `service.ts`). */
export abstract class DocumentTemplateEditor extends DocumentNative {
  /** `documents.createTemplate` : nouveau modèle, en brouillon. */
  async createTemplate(p: ApiParams<'documents.createTemplate'>): Promise<TemplateDetail> {
    return this.templateGesture((work) => {
      if (p.methodKey && p.typeKey) this.checkAssociation(p.methodKey, p.typeKey);
      const blocks: NativeEditBlock[] = p.blocks ?? [{ kind: 'title', text: p.name }, { kind: 'text', text: '' }];
      const charter = p.charter === false ? null : charterOf(this.s);
      const { content, bindings: wanted } = p.design ? this.designedFile(p.design, charter, p.bindings ?? []) : this.wordFile(blankWordEntries(), () => blocks, charter, p.bindings ?? []);
      const id = this.s.newEntityId();
      const versionId = this.s.newEntityId();
      const stored = this.storeWritten(work, content, id, 1, safeFileName(`${p.name}.${p.format}`, `modele.${p.format}`), true);
      const bindings = writtenBindings(wanted, stored.inspection.slots);
      this.writeNewTemplate(
        {
          templateId: id,
          name: p.name,
          description: p.description ?? '',
          methodKey: p.methodKey ?? null,
          typeKey: p.typeKey ?? null,
          format: stored.adapter.format,
          origin: 'imported',
          originRef: CREATED_HERE,
          scope: 'private',
          ...this.recordedTemplateVersion(versionId, 1, stored, bindings, null),
        },
        stored,
      );
      return this.getTemplate(id);
    });
  }

  /** Fichier Excel ou PowerPoint d'une composition, à la charte s'il y en a une. `entries` : fichier d'avant, dont les images sont gardées. */
  private designedFile(design: TemplateDesign, charter: StoredCharter | null, bindings: readonly Binding[], entries: Entry[] = []): { content: Buffer; bindings: readonly Binding[] } {
    const logo = charter?.logo ? sentLogo(charter.logo) : null;
    const made = charter ? charterDesign(design, charter.charter, logo?.id ?? null, bindings, slotsIn(JSON.stringify(design))) : { design, bindings };
    // Le logo de la charte compte parmi les images : une composition trop chargée ne se relirait plus.
    const valid = templateDesignSchema.safeParse(made.design);
    if (!valid.success) throw new PosError('VALIDATION', `Avec la charte, ce modèle dépasse une limite. ${valid.error.issues[0]?.message ?? ''} ${NOTHING}`);
    return { content: designFile(made.design, designBytes(made.design, logo ? [logo] : [], entries)), bindings: made.bindings };
  }

  /** Fichier Word fait de ces parties et de ces blocs, à la charte s'il y en a une. */
  private wordFile(from: Entry[], blocksOf: (body: NativeBody) => readonly NativeEditBlock[], charter: StoredCharter | null, bindings: readonly Binding[]): { content: Buffer; bindings: readonly Binding[] } {
    const done = (entries: Entry[], kept: readonly Binding[]) => ({ content: packageBytes(entries, ['[Content_Types].xml']), bindings: kept });
    if (!charter) return done(this.wordEntries(from, blocksOf), bindings);
    const logo = charter.logo ? sentLogo(charter.logo) : null;
    let used: ReadonlySet<string> = new Set();
    const entries = this.wordEntries(withCharterStyles(from, charter.charter), (body) => {
      const blocks = blocksOf(body);
      used = new Set([...slotsIn(JSON.stringify(nativeApiBlocks(body))), ...slotsIn(JSON.stringify(blocks))]);
      return blocks;
    });
    const { running, bindings: linked } = charterRunning(charter.charter, logo?.id ?? null, bindings, used);
    return done(withRunning(entries, running, logo ? [logo] : [], entries), linked);
  }

  /** `documents.applyCharter` (D-691) : le modèle prend les couleurs, les polices, le logo, l'en-tête et le pied de la charte. Son texte ne change pas. */
  async applyCharter(p: ApiParams<'documents.applyCharter'>): Promise<TemplateContent> {
    return this.templateGesture((work) => {
      const { v, t } = this.openedVersion(p);
      const charter = charterOf(this.s);
      if (!charter) throw new PosError('CONFLICT', `Cet Espace de travail n’a pas de charte. ${NOTHING}`);
      const ext = extname(v.file_name).toLowerCase();
      const path = this.templateFile(v);
      const bindings = parseJson<Binding[]>(v.bindings, []);
      const from = ext === '.docx' ? this.wordPackage(path).entries : EDITED.has(ext) ? this.officeEntries(path, ext) : [];
      const design = ext === '.docx' ? null : designOf(from);
      if (!design && !(ext === '.docx' && wordTakesCharter(t, from))) throw new PosError('UNSUPPORTED', `Ce modèle vient d’un autre logiciel, ou y a été modifié : il garde son aspect. ${NOTHING}`);
      const made = design ? this.designedFile(design, charter, bindings, from) : this.wordFile(from, (body) => nativeApiBlocks(body).map(charteredBlock), charter, bindings);
      assertPageSize(made.content);
      // Un modèle qui porte déjà la charte n'est pas réécrit, et sa version publiée n'ouvre pas de brouillon (D-1085).
      if (samePackage(made.content, ext === '.docx' ? this.wordPackage(path).entries : from)) return this.readTemplateContent(v.id);
      return this.keepContent(work, t, v, made.content, made.bindings);
    });
  }

  /** `documents.readTemplateContent` : lecture seule ; un modèle qui ne se modifie pas ici est rendu avec sa raison. */
  readTemplateContent(versionId: string): TemplateContent {
    const v = this.versionRow(versionId);
    const t = this.templateRow(v.template_id);
    const head = { templateId: t.id, versionId: v.id, version: Number(v.version), status: v.status, name: t.name, format: t.format, sha256: v.sha256, blocks: [], bindings: parseJson<Binding[]>(v.bindings, []) };
    const refused = (refusal: string): TemplateContent => ({ ...head, editable: false, refusal });
    const ext = extname(v.file_name).toLowerCase();
    if (!EDITED.has(ext)) return refused(`Un modèle ${ext} ne se modifie pas dans Project OS. ${IN_OFFICE}`);
    if (t.archived_at) return refused('Ce modèle est archivé : désarchivez-le pour le modifier.');
    const path = this.templateFile(v);
    if (statSync(path).size > NATIVE_LIMITS.fileBytes) return refused(`Ce modèle dépasse ${NATIVE_LIMITS.fileBytes / 1024 / 1024} Mio. ${IN_OFFICE}`);
    try {
      if (ext === '.docx') {
        const pkg = this.wordPackage(path);
        const { running, pictures } = runningOf(pkg.entries);
        return { ...head, editable: true, refusal: null, takesCharter: wordTakesCharter(t, pkg.entries), blocks: nativeApiBlocks(pkg.body), page: pageOf(pkg.entries), ...aspectOf(pkg.entries), running, pictures: { ...shownPictures(pkg.entries, pkg.body).pictures, ...pictures } };
      }
      const entries = this.officeEntries(path, ext);
      const design = designOf(entries);
      if (design) return { ...head, editable: true, refusal: null, takesCharter: true, design, pictures: designPictures(entries, design) };
      if (ext === '.pptx') {
        const read = readNativeSlides(entries);
        return { ...head, editable: true, refusal: null, slides: read.slides, losses: read.losses };
      }
      const read = readNativeWorkbook(entries);
      return { ...head, editable: true, refusal: null, sheets: read.sheets, losses: read.losses };
    } catch (e) {
      if (!PosError.is(e)) throw e;
      return refused(`Ce modèle ne se modifie pas dans Project OS : ${e.message} ${IN_OFFICE}`);
    }
  }

  /** `documents.saveTemplateContent` : réécrit le brouillon, ou crée le brouillon suivant d'une version publiée. */
  async saveTemplateContent(p: ApiParams<'documents.saveTemplateContent'>): Promise<TemplateContent> {
    return this.templateGesture((work) => {
      const { v, t } = this.openedVersion(p);
      return this.keepContent(work, t, v, this.editedContent(t, v, p), p.bindings);
    });
  }

  /** Version que l'écran a lue, encore la même et modifiable. */
  private openedVersion(p: { versionId: string; baseSha256: string }): { v: TemplateVersionRow; t: TemplateRow } {
    const v = this.versionRow(p.versionId);
    const t = this.templateRow(v.template_id);
    if (t.archived_at) throw new PosError('IMMUTABLE', `Ce modèle est archivé : désarchivez-le pour le modifier. ${NOTHING}`);
    if (v.sha256 !== p.baseSha256) throw new PosError('CONFLICT', `Ce modèle a été modifié entre-temps. ${NOTHING} Rouvrez-le pour repartir de son contenu actuel.`);
    return { v, t };
  }

  /** Réécrit le brouillon, ou crée celui qui suit une version publiée. */
  private keepContent(work: string, t: TemplateRow, v: TemplateVersionRow, content: Buffer, bindings: readonly Binding[]): TemplateContent {
    if (v.status !== 'draft') return this.readTemplateContent(this.draftAfter(work, t, v, content, bindings));
    this.rewriteDraft(work, t, v, content, bindings);
    return this.readTemplateContent(v.id);
  }

  private officeEntries(path: string, ext: string): Entry[] {
    return ext === '.pptx' ? nativePresentationEntries(path) : nativeWorkbookEntries(path);
  }

  /** Octets du modèle modifié. */
  private editedContent(t: TemplateRow, v: TemplateVersionRow, p: ApiParams<'documents.saveTemplateContent'>): Buffer {
    const ext = extname(v.file_name).toLowerCase();
    const forms = { blocks: p.blocks !== undefined, design: p.design !== undefined, slides: p.slides !== undefined || p.slideOrder !== undefined, cells: p.cells !== undefined };
    const fits = ext === '.docx' ? forms.blocks : ext === '.pptx' ? forms.slides || p.design?.kind === 'pptx' : ext === '.xlsx' ? forms.cells || p.design?.kind === 'xlsx' : false;
    if (!fits || Object.values(forms).filter(Boolean).length !== 1 || ((p.running !== undefined || p.page !== undefined || p.aspect !== undefined) && ext !== '.docx') || (p.pictures !== undefined && ext !== '.docx' && !p.design)) throw new PosError('VALIDATION', `Le contenu envoyé ne correspond pas à ce modèle. ${NOTHING}`);
    if (p.design) {
      // Un fichier retouché dans Excel ou PowerPoint n'est jamais remplacé par une composition.
      const entries = this.officeEntries(this.templateFile(v), ext);
      if (!designOf(entries)) throw new PosError('CONFLICT', `Le fichier de ce modèle a été retouché hors de Project OS. ${NOTHING} Rouvrez-le.`);
      const content = designFile(p.design, designBytes(p.design, p.pictures ?? [], entries));
      assertPageSize(content);
      return content;
    }
    const path = this.templateFile(v);
    if (statSync(path).size > NATIVE_LIMITS.fileBytes) throw new PosError('VALIDATION', `Ce modèle est trop gros pour être modifié ici. ${NOTHING}`);
    if (ext === '.docx') {
      const read = this.wordPackage(path);
      if (p.aspect && !wordTakesCharter(t, read.entries)) throw new PosError('UNSUPPORTED', `Ce modèle vient d’un autre logiciel, ou y a été modifié : ses couleurs et ses polices s’y changent. ${NOTHING}`);
      const pkg = p.aspect ? this.wordPackageOf(withCharterStyles(read.entries, p.aspect)) : read;
      let blocks = p.blocks!;
      if (p.aspect) {
        // Un titre gardé tel quel prend le style qui porte la couleur ; un titre réécrit le prend de lui-même.
        const known = nativeApiBlocks(pkg.body);
        blocks = blocks.map((b) => (b.kind === 'keep' && known[b.from] ? charteredBlock(known[b.from]!, b.from) : b));
      }
      const offered = offerPictures(pkg.body.parts, blocks, p.pictures ?? [], () => []);
      const written = this.nativeEntries(pkg, nativeDocumentXml(pkg.doc, pkg.body, applyNativeEdits(pkg.body, blocks)), offered);
      const entries = p.page ? withPage(written, p.page) : written;
      const content = packageBytes(p.running ? withRunning(entries, p.running, p.pictures ?? [], pkg.entries) : entries, ['[Content_Types].xml']);
      if (p.pictures?.length) assertPageSize(content);
      return content;
    }
    const entries = this.officeEntries(path, ext);
    const edited = ext === '.pptx' ? editNativeSlides(entries, p.slides ?? [], p.slideOrder) : editNativeWorkbook(entries, p.cells ?? []);
    return packageBytes(withoutDesign(edited), ['[Content_Types].xml']);
  }

  /** Range des octets écrits ici : même contrôle qu'un fichier importé, contenu actif déjà accepté à son arrivée. */
  private storeWritten(work: string, content: Buffer, templateId: string, version: number, fileName: string, chosenHere: boolean, mark?: string) {
    const built = join(work, `ecrit${extname(fileName)}`);
    writeFileSync(built, content);
    const stored = this.storeTemplateFile(work, built, templateId, version, { fileName, privateSource: true, acceptActiveContent: true, ...(mark ? { mark } : {}) });
    if (!chosenHere) return stored;
    // Modèle créé ici : la personne a choisi elle-même ses images, rien n'est à vérifier.
    const known = new Set(stored.inspection.remarks.filter((r) => r.code === 'images').map((r) => r.message));
    return { ...stored, inspection: { ...stored.inspection, notices: stored.inspection.notices.filter((n) => !known.has(n)) } };
  }

  private rewriteDraft(work: string, t: TemplateRow, v: TemplateVersionRow, content: Buffer, bindings: readonly Binding[]): void {
    if (sha256(content) === v.sha256) {
      const kept = JSON.stringify(writtenBindings(bindings, parseJson(v.slots, [])));
      if (kept !== v.bindings) this.setBindings(v.id, JSON.parse(kept) as Binding[]);
      return;
    }
    const wasKept = this.onlyKept(v);
    const stored = this.storeWritten(work, content, t.id, Number(v.version), v.file_name, t.origin_ref === CREATED_HERE, sha256(content).slice(0, 8));
    const { version: made } = this.recordedTemplateVersion(v.id, Number(v.version), stored, writtenBindings(bindings, stored.inspection.slots), v.note);
    try {
      this.inOneInstant(() => {
        const done = this.s.db.run(
          `UPDATE document_template_versions SET relative_path = ?, size = ?, sha256 = ?, slots = ?, problems = ?, notices = ?, bindings = ? WHERE id = ? AND status = 'draft' AND sha256 = ?`,
          stored.relativePath,
          stored.size,
          stored.sha,
          JSON.stringify(made.slots),
          JSON.stringify(made.problems),
          JSON.stringify(made.notices ?? []),
          JSON.stringify(made.bindings),
          v.id,
          v.sha256,
        );
        if (Number(done.changes) !== 1) throw new PosError('CONFLICT', `Ce modèle a été modifié entre-temps. ${NOTHING}`);
        this.touchTemplate(t.id);
        this.record(null, TEMPLATE_ENTITY, t.id, 'template_content_saved', `Modèle « ${t.name} » v${v.version} : contenu modifié dans Project OS`, { version: Number(v.version) });
      });
    } catch (e) {
      if (!stored.kept && stored.relativePath !== v.relative_path) this.removeTemplateFile(stored.relativePath);
      throw e;
    }
    // L'ancien fichier part après l'inscription : un arrêt entre les deux laisse un fichier que rien ne cite, jamais une ligne sans fichier.
    dropIfUnused(this.s, v.sha256);
    if (!wasKept && stored.relativePath !== v.relative_path) this.removeTemplateFile(v.relative_path);
  }

  private draftAfter(work: string, t: TemplateRow, v: TemplateVersionRow, content: Buffer, bindings: readonly Binding[]): string {
    const versions = this.templateVersions(t.id);
    if (versions.some((x) => x.status === 'draft')) throw new PosError('CONFLICT', `Ce modèle a déjà un brouillon : ouvrez-le pour continuer. ${NOTHING}`);
    const next = Number(versions.at(-1)!.version) + 1;
    const versionId = this.s.newEntityId();
    const stored = this.storeWritten(work, content, t.id, next, v.file_name, t.origin_ref === CREATED_HERE);
    const params = templateVersionRecordSchema.parse({ templateId: t.id, ...this.recordedTemplateVersion(versionId, next, stored, writtenBindings(bindings, stored.inspection.slots), null) });
    try {
      this.inOneInstant(() => {
        this.applyTemplateVersionRecord(params, true);
        // Un modèle reçu garde son origine quand il est modifié ici.
        noteTemplateOrigin(this.s.db, versionId, templateZone(this.s.db, v.id), this.s.now());
      });
    } catch (e) {
      if (!stored.kept) this.removeTemplateFile(stored.relativePath);
      throw e;
    }
    return versionId;
  }
}
