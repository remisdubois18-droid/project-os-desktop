/**
 * Module backend « documents » — responsable : Chantier D — Documents (UC-23 à UC-28).
 * Migrations : identifiants `documents.NNNN_nom`. Méthodes d'API : `documents.*` (contrat : src/core/contracts/api/documents.ts).
 */
import type { ApiParsedParams, DocumentsApi } from '../../../core/contracts/api';
import { dirname, extname } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import type { ModuleCell } from '../../../core/contracts/entities';
import { DOCUMENT_REVIEW_COLUMN, documentReviewCell } from '../../../core/documents/columns';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { documentsMigrations } from './migrations';
import { changeFolder, checkFolderAtOpen, folderState } from './folder';
import { exportView } from './export-view';
import { liveData, liveWrite } from './live-data';
import { liveSourcesIn } from './service-native';
import { converterStatus } from './converter';
import { conversionNote, derivePdf, exportPdf, LEGACY_FORMATS, PreviewStore, previewFileText, previewPdf, withImportableSource, withPublisherText } from './conversions';
import { exportPlanningPdf, exportProjectPlanXml, exportProjectXml } from './planning-export';
import { exportOfficeFile, exportVersionCopy, identicalVersionCopy } from './office-export';
import { documentsMergeHandlers } from './merge-list';
import { documentsShelvesHandlers } from './shelves';
import type { DocumentsResults } from '../../../core/contracts/api/documents';
import type { DocumentsFoldersApi } from '../../../core/contracts/api/documents-folders';
import type { DocumentsMergeApi } from '../../../core/contracts/api/documents-merge';
import { DocumentService } from './service';
import { openedDocumentsOf } from './opened';
import { documentsOnShares, examineChosen, followCopies, markFile, markForOpening, type Documents } from './on-shares';
import { onShares, withShareScopes } from '../../workspace/share-run';
import type { WorkspaceSession } from '../../workspace/session';
import { validateLinkedDeliverables } from './deliverable-validation';
import { type ExternalChange, type ExternalSyncParams, type ExternalSyncRefusal } from './service-support';
import { oneBeyondReader, oneStatus, readOne, snapshotOne, type OneSourceSnapshot } from './one';
import { previewTooLarge } from './package';
import { activeContentOf, activeContentOfReceived, openingZone } from './origin-mark';
import { INTERNET_ZONE, PROTECTED_ZONE_MIN } from '../../util/zone-mark';
import { MAX_ONE_INPUT_BYTES } from '../../../core/documents/one';
import { writeFileSync } from '../../util/fs';
import { removeWorkDirectory } from '../../util/files';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { printHtml } from '../../../core/documents/print-html';
import { isOpenFormat } from '../../../core/documents/open-formats';
import { checkFileName } from './export-board';
import { MINUTES_RENDER_SERVICE, type MinutesRenderService } from '../../../core/documents/minutes-sources';
import { join } from 'node:path';
import { keptDocument, originalContents } from '../../workspace/document-contents';
import { documentPath, documentsFolderOf, placeNow, resolveDocumentPath, sharedDocumentPath } from '../../workspace/integrity';
import { realFileToOpen } from '../../workspace/kept-contents';
import { viewTemplate, viewVersion } from './view';
import { receivedDocuments } from './received';
import { isProgramFile, PROGRAM_IMPORT_REFUSAL } from '../../../core/documents/program-files';
import { exportBoard } from './export-board';
import { exportTimeline } from './timeline-pdf';
// SCHEMAS (ajout) : lecture et exports d'un schéma (fichiers `diagram-*.ts` du chantier).
import { listDiagrams, readDiagram, storedDrawing } from './diagram-store';
import { exportDiagram, exportDiagramPng } from './diagram-export';
import { withPageLogo } from '../../../core/documents/charter';
import { charterPrint, readCharter, removeCharter, saveCharter } from './charter';
import { readVisioFile } from './visio-import';
import { DiagramTemplateService } from './diagram-templates';
import { exportDashboard } from './bao16-dashboard';
import { exportGantt } from './gantt-pdf';
import { exportRegister } from './export-register';
import { exportPortfolio } from './bao16-portfolio';
import { exportMethodSheet } from './method-sheet';
import { exportSheet } from './portfolio-sheets';
import { attachFolderSources, projectFoldersOf, whenFolderReady } from '../../workspace/project-folders';
import type { Db } from '../../db/sqlite';
import { deleteRowsWhere, owned } from '../../util/purge-rows';
import { temporaryFolder } from '../../util/private-dir';

/**
 * CR-MODELE (point 7) : rendu d'un compte rendu avec un modèle de l'organisation. Ordre : modèle contrôlé (marque, format,
 * version publiée, liste fermée) **avant** toute lecture de données ; réunion lue par `readMeeting` (l'API : refus
 * propagé) ; rendu natif reproductible ; `pdf` = conversion de ce rendu par le convertisseur facultatif
 * (`derivePdf`, famille « texte ») ; absent → `UNSUPPORTED` (C-c). Rien n'est écrit dans l'espace.
 */
function minutesRenderService(session: WorkspaceSession): MinutesRenderService {
  return {
    async render(readMeeting, p) {
      const documents = documentsOnShares(session);
      const checked = await documents.minutesTemplateCheck(p.templateId, p.format);
      const meeting = await readMeeting(p.meetingId);
      const native = await documents.renderMinutesNative(checked, meeting, p.version);
      if (p.format !== 'pdf') return native;
      const dir = temporaryFolder('project-os-compte-rendu-pdf-');
      try {
        const fileName = `compte-rendu.${native.extension}`;
        const path = join(dir, fileName);
        writeFileSync(path, native.bytes);
        const pdf = await derivePdf({ path, fileName }, 'Compte rendu en PDF', 'text');
        return { ...native, bytes: pdf.pdf, extension: 'pdf' };
      } finally {
        await removeWorkDirectory(dir);
      }
    },
  };
}

// Un refus peut contenir des pertes dérivées de la source : le contrôle s'applique aussi avant cette restitution.
const readOneOutcome = (source: OneSourceSnapshot) => readOne(source).then(
  (value) => ({ ok: true as const, value }),
  (error: unknown) => ({ ok: false as const, error }),
);

/** Contrôle d'après lecture : l'espace fermé ou changé, ou le profil renommé pendant la lecture, arrête l'opération. */
function afterOneRead(ctx: ModuleContext): () => void {
  const session = ctx.requireSession(), actor = JSON.stringify(session.actor);
  return () => {
    if (session.isClosed || ctx.app.currentSession !== session) throw new PosError('CONFLICT', 'L’Espace de travail actif a changé pendant la lecture OneNote. Relancez l’opération.');
    if (JSON.stringify(session.actor) !== actor) throw new PosError('CONFLICT', 'Le nom de votre profil a changé pendant la lecture OneNote. Relancez l’opération.');
  };
}

/**
 * Relevé qui compte des copies OneNote (lecteur asynchrone). Même règle que `DocumentService.syncExternal` : le relevé
 * automatique au retour admet l'identité réutilisable pour toutes les copies, une demande de la personne relit chacune ;
 * un document refusé (copie OneNote que le lecteur refuse, illisible ou modifiée pendant sa lecture) n'arrête pas le
 * relevé des suivants, il est signalé à la fin avec les versions enregistrées (`externalSyncResult`). Un espace
 * ou un profil changé pendant une lecture (`recheck`) arrête tout aussitôt : rien d'autre n'est relevé ni rendu. Une copie
 * OneNote de plus de 16 Mio (taille relevée avant toute lecture) ne passe pas par le lecteur : le service la relève sans
 * texte, avec la note de la décision (T2c, D-SD-14 A).
 */
async function syncWithOne(documents: Documents, params: ExternalSyncParams, recheck: () => void, ids: readonly string[]) {
  const recorded: ExternalChange[] = [];
  const refused: ExternalSyncRefusal[] = [];
  /** Refus propre au document : retenu ; toute autre erreur arrête le relevé, comme avant. */
  const refuse = (documentId: string, e: unknown) => {
    if (!PosError.is(e)) throw e;
    refused.push({ documentId, error: e });
  };
  for (const documentId of ids) {
    if ((await documents.isOneDocument(documentId)) && !(await documents.oneCopyBeyondReader(documentId))) {
      let candidate: ReturnType<DocumentService['oneExternalSnapshot']>;
      try {
        candidate = await documents.oneExternalSnapshot(documentId, params);
      } catch (e) {
        refuse(documentId, e);
        continue;
      }
      if (!candidate) continue;
      const outcome = await readOneOutcome(candidate.source);
      recheck();
      if (!outcome.ok) {
        refuse(documentId, outcome.error);
        continue;
      }
      try {
        recorded.push(await documents.syncPreparedOne(candidate, outcome.value.content));
      } catch (e) {
        refuse(documentId, e);
      }
    } else {
      // Une lecture ONE précédente a pu céder le contrôle : toujours revérifier avant la suite du lot. Copie OneNote de
      // plus de 16 Mio comprise : relevée sans lecteur par le service (`syncOne`).
      recheck();
      try {
        const r = await documents.syncExternalDocument(documentId, params);
        if (r) recorded.push(r);
      } catch (e) {
        refuse(documentId, e);
      }
    }
  }
  return documents.externalSyncResult(params, recorded, refused);
}

/** Page Word à imprimer : son logo, et les couleurs et polices de la charte si elle les porte. */
function pagePrintHtml(session: WorkspaceSession, v: Awaited<ReturnType<Documents['nativeExport']>>): string {
  const html = printHtml(v.print!);
  const dressed = v.chartered ? charterPrint(session, html, null, { running: false }) : html;
  return v.logo ? withPageLogo(dressed, v.logo) : dressed;
}

/**
 * D-288 (Doc-A, ajout) — `documents.exportNative` : copie à l'identique (`docx`, octets relus et comparés à l'empreinte de la
 * version) ou impression par le port de l'application (`pdf`, depuis les blocs ; contrôle `%PDF-`). Destination d'abord (R-41,
 * aide commune) : rien n'est lu si elle est refusée. Aucun programme tiers n'est lancé.
 * D-288 (Doc-C, ajout) : `original`, copie à l'identique d'une version de tout format (`exportVersionCopy`) ; la copie `docx` suit
 * la même règle de copie (`identicalVersionCopy`), une seule implémentation.
 */
async function exportNative(ctx: ModuleContext, documents: Documents, p: ApiParsedParams<'documents.exportNative'>) {
  if (p.format === 'original') return exportVersionCopy(ctx, documents, p);
  const session = ctx.requireSession();
  const extension = `.${p.format}`;
  const what = p.format === 'pdf' ? 'Le PDF du document' : p.format === 'docx' ? 'La copie DOCX du document' : `Le fichier ${extension}`;
  const target = prepareExportTarget(p.targetPath, { workspaceDir: session.info.directory, overwrite: p.overwrite, what, example: `C:\\Users\\vous\\Documents\\document${extension}`, extension, refuseTypedDirectory: true });
  checkFileName(target.path);
  if (isOpenFormat(p.format)) {
    const page = await documents.openExport(p.documentId, p.versionId, p.format);
    const w = writeExportFile(target, page.bytes, `${what} n’a pas pu être écrit à cet emplacement.`);
    return { path: w.path, format: p.format, version: page.version, sha256: w.sha256, size: w.size, replaced: w.replaced, engine: 'Project OS', losses: page.losses };
  }
  const v = await documents.nativeExport(p.documentId, p.versionId, p.format);
  let bytes: Buffer;
  if (v.print) {
    bytes = Buffer.from(await ctx.print.htmlToPdf(pagePrintHtml(session, v), { orientation: 'portrait', pageSize: 'A4' }));
    if (bytes.subarray(0, 5).toString('latin1') !== '%PDF-') throw new PosError('VALIDATION', 'L’impression n’a pas produit un PDF ; rien n’a été écrit.');
  } else {
    bytes = (await identicalVersionCopy(v, 'Copie DOCX')).bytes;
  }
  const w = writeExportFile(target, bytes, `${what} n’a pas pu être écrit à cet emplacement.`);
  return { path: w.path, format: p.format, version: v.version, sha256: w.sha256, size: w.size, replaced: w.replaced, engine: 'Project OS', ...(v.print ? {} : { identical: true }) };
}

/**
 * D-288 (Doc-F, ajout) — `documents.exportOriginal` : copie à l'identique du fichier d'origine gardé d'une version importée par
 * conversion. Destination d'abord (R-41, aide commune : jamais dans l'espace, remplacement seulement confirmé) ; elle doit porter
 * l'extension de l'original ; octets relus et comparés à l'empreinte gardée à l'import (`identicalVersionCopy`, une seule règle de
 * copie). Aucun programme tiers.
 */
async function exportOriginal(ctx: ModuleContext, documents: Documents, p: ApiParsedParams<'documents.exportOriginal'>) {
  const session = ctx.requireSession();
  const what = 'Le fichier d’origine';
  const target = prepareExportTarget(p.targetPath, { workspaceDir: session.info.directory, overwrite: p.overwrite, what, example: 'C:\\Users\\vous\\Documents\\document.doc', refuseTypedDirectory: true });
  checkFileName(target.path);
  const v = await documents.originalFile(p.documentId, p.versionId);
  const extension = extname(v.fileName).toLowerCase();
  if (extname(target.path).toLowerCase() !== extension) {
    throw new PosError('VALIDATION', `Le fichier de destination doit porter l’extension ${extension || '(aucune)'}, celle du fichier d’origine « ${v.fileName} » : rien n’a été écrit.`);
  }
  const copy = await identicalVersionCopy(v, 'Fichier d’origine');
  const w = writeExportFile(target, copy.bytes, `${what} n’a pas pu être écrit à cet emplacement.`);
  return { path: w.path, version: v.version, fileName: v.fileName, sha256: w.sha256, size: w.size, replaced: w.replaced, identical: true as const };
}


/** Projet d'un appel sur les documents : désigné, ou celui du document. */
const projectOfCall = (db: Db, { projectId, documentId }: Record<string, unknown>): string | undefined => {
  if (typeof documentId === 'string') return db.get<{ id: string }>('SELECT project_id AS id FROM document_details WHERE document_id = ?', documentId)?.id;
  return typeof projectId === 'string' ? projectId : undefined;
};

function createDocumentsHandlers(ctx: ModuleContext): Handlers<(keyof DocumentsApi | keyof DocumentsMergeApi | keyof DocumentsFoldersApi) & string> {
  const d = () => documentsOnShares(ctx.requireSession());
  const diagramTemplates = () => ctx.requireSession().service('diagram-templates', (s) => new DiagramTemplateService(s));
  /**
   * Relevé d'une copie OneNote avant un import de version : une opération à part (« enregistrer une version », rejouée
   * sur les autres postes), puis l'import en est une autre — jamais deux écritures dans une même opération (C3).
   */
  const releveFirst = (documentId: string) => ctx.requireSession().outsideOperation(() => ctx.app.call('documents.syncExternal', { documentId }));
  return {
    // CR-MODELE (point 3) : la réunion désignée est lue par l'API (refus propagé), jamais en base.
    'documents.sources': async (p) => {
      if (!('usage' in p)) return d().sources(p.methodKey, p.methodVersion, p.typeKey);
      const documents = d();
      return documents.minutesSources(p.meetingId ? await ctx.app.call('meetings.get', { meetingId: p.meetingId }) : null);
    },
    'documents.listTemplates': (p) => d().listTemplates(p ?? {}),
    'documents.getTemplate': (p) => d().getTemplate(p.templateId),
    // FMT-5 : un format binaire ancien est d'abord converti (convertisseur facultatif), puis suit le chemin ordinaire.
    'documents.importTemplate': async (p) => {
      const session = ctx.requireSession(), documents = d(); // Conserver la session de l’appel pendant la conversion asynchrone.
      await documents.refuseLinkElsewhere(p.sourcePath); // SEC-N11 (D-425) : un lien choisi hors de l'espace n'est jamais suivi.
      const { sourceZone } = await examineChosen(session, p.sourcePath);
      const chain = (source: string) => withImportableSource(source, (sourcePath, c) => documents.importTemplate({ ...p, sourcePath, sourceZone, ...(c ? { description: [p.description, conversionNote(c)].filter(Boolean).join('\n') } : {}) }));
      // D235-MODELE-ANCIEN-FORMAT : un ancien format est lu par son chemin avant le service (conversion) ; sous le dossier des documents
      // ou celui de l'espace, toute la chaîne part de la copie contrôlée de `withChosenSourceCopy` (jamais lue à travers un lien, une
      // jonction hors de sa place ni un second nom ; jamais une seconde copie), comme pour `documents.importFile`. Ailleurs, et pour les
      // autres formats (contrôle au service, `storeTemplateFile`), rien ne change. Limites : celles de `withChosenSourceCopy` ; sans
      // convertisseur, la copie est faite avant le message « faute de convertisseur », inchangé.
      return LEGACY_FORMATS[extname(p.sourcePath).toLowerCase()] !== undefined ? documents.withChosenSourceCopy(p.sourcePath, chain) : chain(p.sourcePath);
    },
    // D235-MODELE-ANCIEN-FORMAT (choix d'ORCH, réversible) : sous le dossier des documents ou celui de l'espace, l'inspection et la
    // conversion qui la précède ne lisent que la copie contrôlée, pour tous les formats ; un lien, un dossier lié ou un second nom sont
    // refusés avant toute inspection, avec les textes de l'import. Ailleurs, le fichier choisi, comme avant. Limites : sous une racine,
    // une copie par inspection (l'écran inspecte puis importe : une copie par geste) ; un fichier trop gros ou d'un format inconnu est
    // copié en entier avant son refus, qui garde le même texte ; un reste du dossier de travail est dit « copie du fichier importé ».
    'documents.inspectFile': async (p) => {
      const documents = d();
      await documents.refuseLinkElsewhere(p.sourcePath); // SEC-N11 (D-425).
      return documents.withChosenSourceCopy(p.sourcePath, (path) => withImportableSource(path, async (sourcePath, c) => (c ? { ...(await documents.inspectFile(sourcePath)), convertedFrom: conversionNote(c) } : documents.inspectFile(sourcePath))));
    },
    'documents.readPageFile': async (p) => {
      const documents = d();
      await documents.refuseLinkElsewhere(p.sourcePath);
      return documents.withChosenSourceCopy(p.sourcePath, (path) => documents.readPageFile(path));
    },
    'documents.readVisioFile': async (p) => {
      const documents = d();
      await documents.refuseLinkElsewhere(p.sourcePath);
      return documents.withChosenSourceCopy(p.sourcePath, (path) => readVisioFile(path, p.page));
    },
    'documents.reviewTemplate': (p) => d().reviewTemplate(p),
    'documents.library': () => d().library(),
    'documents.addFromLibrary': (p) => d().addFromLibrary(p),
    'documents.copyTemplate': (p) => d().copyTemplate(p),
    'documents.exportTemplateFile': (p) => d().exportTemplateFile(p),
    'documents.exportView': (p) => exportView(ctx, p),
    'documents.exportBoardPdf': (p) => exportBoard(ctx, p),
    'documents.exportTimelinePdf': (p) => exportTimeline(ctx, p),
    // SCHEMAS (ajout) : créer, enregistrer une version, lire et exporter un schéma.
    'documents.createDiagram': (p) => d().createDiagram(p),
    'documents.createPage': (p) => {
      const documents = d();
      const sources = liveSourcesIn(p.blocks ?? []);
      return sources.length ? liveWrite(ctx, p.projectId, sources).then((live) => documents.createPage(p, live)) : documents.createPage(p);
    },
    'documents.saveDiagramVersion': (p) => d().saveDiagramVersion(p),
    'documents.readDiagram': (p) => readDiagram(ctx.requireSession(), p),
    // D-288 (Doc-A, ajout) : édition en blocs d'un document Word, export sans programme tiers.
    'documents.readNative': (p) => d().readNative(p),
    // Relecture R1 : une copie de travail modifiée hors application est d'abord relevée (opération « Relire » à part, comme
    // `releveFirst` ci-dessus) ; si une version en est née, elle est concurrente du brouillon : refus, reprise par l'écran.
    'documents.saveNativeVersion': (p) => {
      const documents = d();
      return (async () => {
        const recorded = await releveFirst(p.documentId);
        const last = recorded[recorded.length - 1];
        if (last) throw await documents.nativeExternalConflict(p.documentId, p.baseVersion, last.version);
        // D-717 : les données du projet se lisent d'abord ; l'enregistrement, lui, ne s'interrompt pas.
        const { projectId, sources } = await documents.liveSources(p);
        return documents.saveNativeVersion(p, sources.length ? await liveWrite(ctx, projectId, sources) : null);
      })();
    },
    'documents.liveData': (p) => liveData(ctx, p),
    'documents.exportNative': (p) => exportNative(ctx, d(), p),
    // D-288 (Doc-F, ajout) : relevé de préservation (lecture seule) et export à l'identique du fichier d'origine gardé.
    'documents.versionChanges': (p) => d().versionChanges(p),
    'documents.exportOriginal': (p) => exportOriginal(ctx, d(), p),
    'documents.getCharter': () => readCharter(ctx.requireSession()),
    'documents.saveCharter': (p) => saveCharter(ctx.requireSession(), p),
    'documents.removeCharter': (p) => removeCharter(ctx.requireSession(), p.rev),
    'documents.applyCharter': (p) => d().applyCharter(p),
    'documents.listDiagramTemplates': (p) => diagramTemplates().list(p.includeArchived ?? false),
    'documents.createDiagramTemplate': (p) => diagramTemplates().create(p.title, p.content),
    'documents.readDiagramTemplate': (p) => diagramTemplates().read(p.id),
    'documents.updateDiagramTemplate': (p) => diagramTemplates().update(p.id, p, p.rev),
    'documents.archiveDiagramTemplate': (p) => diagramTemplates().archive(p.id, p.archived),
    'documents.shareDiagramTemplate': (p) => diagramTemplates().share(p.id),
    'documents.listDiagrams': (p) => listDiagrams(ctx, p),
    'documents.exportDiagram': (p) => exportDiagram(ctx, p),
    'documents.exportDiagramPng': (p) => exportDiagramPng(ctx, p),
    'documents.exportDashboard': (p) => exportDashboard(ctx, p),
    'documents.exportPortfolio': (p) => exportPortfolio(ctx, p),
    'documents.exportMethod': (p) => exportMethodSheet(ctx, p),
    'documents.exportRegister': (p) => exportRegister(ctx, p),
    'documents.exportSheet': (p) => exportSheet(ctx, p),
    'documents.exportGanttPdf': (p) => exportGantt(ctx, p),
    'documents.converterStatus': (p) => converterStatus(p?.refresh ?? false),
    'documents.oneStatus': (p) => oneStatus(p?.refresh ?? false),
    'documents.exportOfficeFile': (p) => exportOfficeFile(ctx, d(), p),
    'documents.exportPdf': (p) => exportPdf(ctx, d(), p),
    'documents.exportProjectXml': (p) => exportProjectXml(ctx, d(), p),
    'documents.exportProjectPlanXml': (p) => exportProjectPlanXml(ctx, p),
    'documents.exportPlanningPdf': (p) => exportPlanningPdf(ctx, d(), p),
    'documents.viewVersion': (p) => viewVersion(d(), p),
    'documents.previewPdf': (p) => previewPdf(d(), ctx.requireSession().service('documents.previews', () => new PreviewStore()), p),
    'documents.associateTemplate': (p) => d().associateTemplate(p),
    'documents.dissociateTemplate': (p) => d().dissociateTemplate(p.templateId),
    'documents.setDeliverableTemplate': (p) => d().setDeliverableTemplate(p),
    'documents.importTemplateVersion': async (p) => {
      const session = ctx.requireSession(), documents = d();
      await documents.refuseLinkElsewhere(p.sourcePath); // SEC-N11 (D-425).
      const { sourceZone } = await examineChosen(session, p.sourcePath);
      const chain = (source: string) => withImportableSource(source, (sourcePath, c) => documents.importTemplateVersion({ ...p, sourcePath, sourceZone, ...(c ? { note: [p.note, conversionNote(c)].filter(Boolean).join('\n') } : {}) }));
      // D235-MODELE-ANCIEN-FORMAT : ancien format sous une racine, copie contrôlée d'abord, comme pour `documents.importTemplate`.
      return LEGACY_FORMATS[extname(p.sourcePath).toLowerCase()] !== undefined ? documents.withChosenSourceCopy(p.sourcePath, chain) : chain(p.sourcePath);
    },
    'documents.updateTemplate': (p) => d().updateTemplate(p),
    'documents.createTemplate': (p) => d().createTemplate(p),
    'documents.readTemplateContent': (p) => d().readTemplateContent(p.versionId),
    'documents.saveTemplateContent': (p) => d().saveTemplateContent(p),
    'documents.setBindings': (p) => d().setBindings(p.versionId, p.bindings),
    'documents.validateBindings': (p) => d().validateBindingsOf(p.versionId, p.methodVersion),
    'documents.checkMethodVersion': (p) => d().checkMethodVersion(p.methodKey, p.version),
    'documents.publishTemplateVersion': (p) => d().publishTemplateVersion(p.versionId, p.methodVersion),
    'documents.discardTemplateDraft': (p) => d().discardTemplateDraft(p.versionId),
    // CR-MODELE (point 5) : aperçu sur une réunion lue par l'API.
    'documents.previewTemplate': async (p) => {
      if (p.meetingId === undefined) return d().previewTemplate(p.versionId, p.projectId);
      const documents = d();
      return documents.previewMinutes(p.versionId, await ctx.app.call('meetings.get', { meetingId: p.meetingId }), p.minutesVersion);
    },
    'documents.viewTemplate': async (p) => viewTemplate(d(), p, p.meetingId === undefined ? undefined : await ctx.app.call('meetings.get', { meetingId: p.meetingId })),
    'documents.list': (p) => d().list(p.projectId, p.includeArchived),
    'documents.get': (p) => d().get(p.documentId),
    'documents.generate': (p) => d().generate(p),
    'documents.fillExpected': async ({ projectId, elements }) => {
      const documents = d();
      const out: DocumentsResults['documents.fillExpected'] = { made: [], failed: [] };
      for (const { templateId, ...doc } of await documents.expectedWithoutFile(projectId, elements)) {
        try {
          await documents.generate({ projectId, templateId, documentId: doc.documentId });
          out.made.push(doc);
        } catch (e) {
          out.failed.push({ ...doc, why: PosError.is(e) ? e.message : 'Le fichier n’a pas pu être écrit.' });
        }
      }
      return out;
    },
    // D-345 (US-052) : génération par lots depuis une liste, contrat propre (`documents-merge.ts`).
    ...documentsMergeHandlers(d),
    // D-591 : classement en dossiers, contrat propre (`documents-folders.ts`).
    ...documentsShelvesHandlers(() => ctx.requireSession()),
    'documents.importFile': async (p) => {
      const session = ctx.requireSession(), documents = d(); // Conserver la session de l’appel pendant la conversion asynchrone.
      if (isProgramFile(p.sourcePath)) throw new PosError('VALIDATION', PROGRAM_IMPORT_REFUSAL); // Avant toute lecture ou conversion.
      await documents.refuseLinkElsewhere(p.sourcePath); // SEC-N11 (D-425) : un lien choisi hors de l'espace n'est jamais suivi.
      const { sourceZone } = await examineChosen(session, p.sourcePath);
      const ext = extname(p.sourcePath).toLowerCase();
      if (ext === '.one') {
        // T2c (D-SD-14 A) : taille relevée d'abord, sans suivre les liens ni lire ; au-delà de 16 Mio, chemin « trop gros
        // pour le lecteur » (copie en flux, sans texte, avec la note de la décision), le lecteur n'est pas lancé. Ce relevé de la
        // taille précède toute marche du chemin (limite écrite de D234-IMPORT-DOCUMENT-SANS-LIEN) : un relevé, jamais une lecture du
        // contenu ; la copie contrôlée, au service ou ci-dessous, refait tous les contrôles.
        if (await onShares(session, () => oneBeyondReader(p.sourcePath))) return documents.importFile({ ...p, sourceZone });
        // D234-IMPORT-DOCUMENT-SANS-LIEN : sous le dossier des documents ou celui de l'espace, le lecteur ne reçoit que les octets
        // d'une copie contrôlée (jamais lue à travers un lien ni un second nom) ; ailleurs, le fichier choisi, comme avant.
        const recheck = afterOneRead(ctx), source = documents.withChosenSourceCopy(p.sourcePath, (path) => snapshotOne(path));
        return (async () => {
          const outcome = await readOneOutcome(await source);
          recheck();
          if (!outcome.ok) throw outcome.error;
          const read = outcome.value;
          return documents.importFile({ ...p, sourceZone }, read.content);
        })();
      }
      // D-288 (Doc-F, ajout) : un ancien format converti garde son fichier d'origine (`original`, la source avant conversion).
      const chain = (source: string) => withImportableSource(source, (sourcePath, c) => withPublisherText(sourcePath, (snapshot, read) => documents.importFile({ ...p, sourceZone, sourcePath: snapshot, ...(c ? { conversionNote: conversionNote(c), original: source } : {}) }, read)));
      // D234-IMPORT-DOCUMENT-SANS-LIEN : un ancien format, une publication et un PDF (texte lu par pdf.js, audit FUN-09) sont lus par
      // leur chemin avant le service ; sous le dossier des documents ou celui de l'espace, toute la chaîne part d'une copie
      // contrôlée. Les autres formats : contrôle au service.
      return LEGACY_FORMATS[ext] !== undefined || ext === '.pub' || ext === '.pdf' ? documents.withChosenSourceCopy(p.sourcePath, chain) : chain(p.sourcePath);
    },
    'documents.importVersion': async (p) => {
      const session = ctx.requireSession(), documents = d();
      if (isProgramFile(p.sourcePath)) throw new PosError('VALIDATION', PROGRAM_IMPORT_REFUSAL);
      await documents.refuseLinkElsewhere(p.sourcePath); // SEC-N11 (D-425), comme pour `documents.importFile`.
      const { sourceZone } = await examineChosen(session, p.sourcePath);
      const ext = extname(p.sourcePath).toLowerCase();
      if (ext === '.one') {
        if (await onShares(session, () => oneBeyondReader(p.sourcePath))) {
          // Chemin « trop gros pour le lecteur » (T2c) : la copie de travail modifiée est d'abord conservée, comme ci-dessous.
          const recheck = afterOneRead(ctx);
          return (async () => {
            await releveFirst(p.documentId);
            recheck();
            return documents.importVersion({ ...p, sourceZone });
          })();
        }
        // D234-IMPORT-DOCUMENT-SANS-LIEN : copie contrôlée d'abord, comme pour `documents.importFile`.
        const recheck = afterOneRead(ctx), source = documents.withChosenSourceCopy(p.sourcePath, (path) => snapshotOne(path));
        return (async () => {
          const outcome = await readOneOutcome(await source);
          recheck();
          if (!outcome.ok) throw outcome.error;
          const read = outcome.value;
          await releveFirst(p.documentId);
          recheck();
          return documents.importVersion({ ...p, sourceZone }, read.content);
        })();
      }
      // D-288 (Doc-F, ajout) : même chose pour une nouvelle version (original gardé avec elle).
      const chain = (source: string) => withImportableSource(source, (sourcePath, c) => withPublisherText(sourcePath, (snapshot, read) => documents.importVersion({ ...p, sourceZone, sourcePath: snapshot, ...(c ? { note: [p.note, conversionNote(c)].filter(Boolean).join('\n'), original: source } : {}) }, read)));
      // D234-IMPORT-DOCUMENT-SANS-LIEN : ancien format, publication ou PDF sous une racine, la chaîne part d'une copie contrôlée.
      return LEGACY_FORMATS[ext] !== undefined || ext === '.pub' || ext === '.pdf' ? documents.withChosenSourceCopy(p.sourcePath, chain) : chain(p.sourcePath);
    },
    'documents.syncExternal': async (p) => {
      const documents = d();
      if ('projectId' in p) {
        // Relevé d'un projet : une opération « enregistrer une version » par document modifié (chacune rejouée sur les
        // autres postes) ; cette opération-ci n'écrit rien. Seuls les documents modifiés ouvrent une opération.
        const recheck = afterOneRead(ctx);
        const mode = p.automatic === true ? 'automatic' : 'explicit';
        const session = ctx.requireSession();
        return (async () => {
          const recorded: ExternalChange[] = [];
          const refused: ExternalSyncRefusal[] = [];
          for (const documentId of await documents.externalSyncIds(p)) {
            if (!(await documents.needsRelease(documentId, mode))) continue;
            recheck();
            await documents.vouchForRelease(documentId, true);
            try {
              recorded.push(...(await session.outsideOperation(() => ctx.app.call('documents.syncExternal', { documentId }))));
            } catch (e) {
              if (!PosError.is(e)) throw e;
              // Projet prêté, rendu ou clos (`FORBIDDEN`) : document passé, comme un document inchangé (le relevé continue).
              if (e.code !== 'FORBIDDEN') refused.push({ documentId, error: e });
            } finally {
              await documents.vouchForRelease(documentId, false);
            }
          }
          return documents.externalSyncResult(p, recorded, refused);
        })();
      }
      if (!(await documents.isOneDocument(p.documentId))) return documents.syncExternal(p, [p.documentId]);
      return syncWithOne(documents, p, afterOneRead(ctx), [p.documentId]);
    },
    // SEC-N17 (D-377) : marque « venu d'Internet » reposée sur le fichier confié au système (Windows), et contenu actif
    // (macros, liaisons) rendu pour que l'écran prévienne avant l'ouverture.
    'documents.pathToOpen': async (p) => {
      const session = ctx.requireSession(), projectId = projectOfCall(session.db, { documentId: p.documentId });
      const target = await d().pathToOpen(p.documentId, p.versionId);
      if (!target.readOnly && projectId !== undefined) await openedDocumentsOf(session).opening(projectId, p.documentId);
      const activeContent = await onShares(session, () => activeContentOf(target.path));
      const path = await realFileToOpen(session.db, target.path);
      return { ...target, path, protectedView: await markForOpening(session, p.documentId, path), activeContent };
    },
    'documents.opened': (p) => openedDocumentsOf(ctx.requireSession()).list(p.projectId),
    'documents.recreateWorkingCopy': (p) => d().recreateWorkingCopy(p.documentId),
    'documents.prepareFileOpen': async (p) => {
      const s = ctx.requireSession();
      const place = placeNow(s.db, s.info.directory, p.path);
      const path = await realFileToOpen(s.db, place);
      // Un modèle importé ici vient de la personne : ni marque ni avis. Reçu d'un collègue ou d'Internet, il est ouvert comme une pièce.
      const template = await d().templateZoneAt(place);
      if (template !== null) {
        if (template < PROTECTED_ZONE_MIN) return { path, protectedView: false, activeContent: [] };
        return { path, protectedView: await markFile(s, path, template), activeContent: await onShares(s, () => activeContentOf(path)) };
      }
      if (path !== p.path) return { path, protectedView: await markFile(s, path, INTERNET_ZONE), activeContent: activeContentOfReceived(dirname(path), path) };
      const folders = projectFoldersOf(s.db);
      const own = folders?.containing(p.path) ?? null;
      if (own !== null) {
        // Le seul dossier de ce fichier, contrôlé d'abord : celui d'un autre projet peut être sur un serveur coupé.
        await folders!.ready(own.projectId);
        const refused = folders!.unreachable(own.projectId);
        if (refused) throw refused;
      }
      const activeContent = await onShares(s, () => activeContentOfReceived(own?.folder ?? s.info.directory, p.path));
      return { path, protectedView: await markFile(s, path, INTERNET_ZONE), activeContent };
    },
    'documents.previewFile': async (p) => {
      const documents = d(), version = await documents.versionFile(p.documentId, p.versionId);
      if (extname(version.fileName).toLowerCase() !== '.one') return previewFileText(documents, p, version);
      // Version de plus de 16 Mio (empreinte déjà contrôlée par `versionFile`) : aperçu indisponible, lecteur non lancé.
      if (oneBeyondReader(version.path)) throw previewTooLarge(version.fileName, MAX_ONE_INPUT_BYTES);
      const recheck = afterOneRead(ctx), source = snapshotOne(version.path, version.sha256);
      return (async () => {
        const outcome = await readOneOutcome(source);
        recheck();
        if (!outcome.ok) throw outcome.error;
        const read = outcome.value;
        return { version: version.version, fileName: version.fileName, paragraphs: read.paragraphs, one: read.one };
      })();
    },
    'documents.citing': (p) => d().citing(p.projectId, p.itemId),
    'documents.search': (p) => d().search(p.projectId, p.query, p.includeArchived),
    'documents.setCommon': (p) => d().setCommon(p.documentId, p.common),
    'documents.commons': () => d().commons(),
    'documents.setArchived': (p) => d().setArchived(p.documentId, p.archived),
    'documents.keepCurrentVersion': (p) => d().keepCurrentVersion(p),
    'documents.resumeVersion': (p) => d().resumeVersion(p),
    'documents.divergences': (p) => d().divergences(p.documentId, p.versionId),
    'documents.reusePlan': (p) => d().reusePlan(p),
    'documents.reuseSources': (p) => d().reuseSources(p),
    'documents.applyDivergence': (p) => d().applyDivergence(p.documentId, p.versionId, p.key),
    // « Dossier des documents » de ce poste (P4B) : réglage hors espace (`app/settings.ts`), clé = identifiant d'espace.
    'documents.getFolder': () => folderState(ctx.requireSession().db),
    'documents.checkFolder': (p) => folderState(ctx.requireSession().db, p.folderPath),
    'documents.setFolder': async (p) => {
      const s = ctx.requireSession();
      const change = await changeFolder({
        session: s,
        folder: p.folderPath,
        acceptRefused: p.acceptRefused === true,
        store: (folder) =>
          ctx.app.settings.update((draft) => {
            if (folder === null) delete draft.documentsFolders[s.info.id];
            else draft.documentsFolders[s.info.id] = folder;
          }),
      });
      // Le chemin est propre au poste : la trace n'en porte pas (le journal de l'espace peut être partagé). Elle dit qui et quand
      // (portés par la trace elle-même), le nombre d'éléments refusés, et si le réglage a été changé malgré des éléments qui
      // retiennent un document (« Changer quand même » ; ceux-là sont rendus en tête de liste) : des nombres, jamais un titre, un
      // identifiant ni un chemin. Limite : si cette trace échoue, le réglage et le rattachement restent faits sans trace.
      const accepted = p.acceptRefused === true && (change.refused ?? []).some((r) => r.holdsRecorded);
      s.tx(() =>
        s.record({
          projectId: null,
          entityKind: 'workspace',
          entityId: s.info.id,
          action: 'documents.folder.changed',
          data: { summary: p.folderPath === null ? 'Dossier des documents retiré sur un poste : les documents sont dans l’Espace de travail' : 'Dossier des documents réglé sur un poste : les documents sont rangés hors de l’Espace de travail', outside: p.folderPath !== null, copied: change.copied, refused: change.refusedCount ?? 0, accepted },
        }),
      );
      return change;
    },
  };
}

/** Fichier d'une version sur ce poste ; `null` : le magasin le garde (D-500), sans fichier à montrer. */
const documentPlace =
  (source: 'document_versions' | 'document_template_versions') =>
  (session: WorkspaceSession, rel: string, sha256: string, owner: string): string | null => {
    const content = { rel, sha256, by: { source, owner } };
    return keptDocument(session.db, content) === null ? documentPath(session.db, session.info.directory, content) : null;
  };

/** Place dans le dossier commun de l'entreprise ; `null` : aucun dossier commun, ou projet rangé dans son propre dossier. */
const documentSharedPlace = (session: WorkspaceSession, rel: string): string | null => {
  if (documentsFolderOf(session.db) === null) return null;
  const place = resolveDocumentPath(session.db, session.info.directory, rel);
  return place === sharedDocumentPath(session.db, session.info.directory, rel) ? place : null;
};

export const documentsModule: BackendModule = {
  id: 'documents',
  /** Suppression définitive (D-326) : fiche, versions (fichiers et contenus rangés) et copie de travail d'un document effacé. */
  purgeItemData: (session, { projectId, itemIds }) => {
    const db = session.db;
    projectFoldersOf(db)?.versionsLeaving(projectId, itemIds);
    // Les fichiers d'origine ne sont cités que par la table des contenus : relevés avant que l'effacement des versions les en retire.
    const originals = itemIds.flatMap((id) => db.all<{ id: string }>('SELECT id FROM document_versions WHERE document_id = ?', id)).flatMap((v) => originalContents(db, v.id));
    return owned(
      { ids: [], files: originals.map((o) => o.rel), contents: originals.map((o) => o.sha256) },
      deleteRowsWhere(db, 'document_working_copies', 'document_id', itemIds),
      deleteRowsWhere(db, 'document_openings', 'document_id', itemIds),
      deleteRowsWhere(db, 'document_origin_marks', 'document_id', itemIds),
      deleteRowsWhere(db, 'document_shelves', 'document_id', itemIds),
      deleteRowsWhere(db, 'document_versions', 'document_id', itemIds, { fileColumns: ['relative_path'], sha256Columns: ['sha256'] }),
      deleteRowsWhere(db, 'document_details', 'document_id', itemIds, { fileColumns: ['working_path'] }),
    );
  },
  /**
   * Validation d'un document = validation de son livrable (audit du 16/12/2026, FUN-N15, D-366) : dans la transaction de la transition,
   * les livrables reliés dont tous les documents sont terminés passent à « terminé ». Un refus (règle du cycle) laisse le livrable tel quel.
   */
  itemTransitionFacts: (session, item) => session.service('documents', (s) => new DocumentService(s)).versionInView(item.id),
  afterItemTransition: (session, e) => validateLinkedDeliverables(session, e.item, e.from),
  // Documents gérés du projet, même si le type a perdu le trait `document` (EC-21).
  hasProjectData: (session, projectId) => !!session.db.get('SELECT 1 FROM document_details WHERE project_id = ? LIMIT 1', projectId),
  // Colonne « À examiner » des vues génériques (EC-16) : même signal que l'encart du tableau de bord.
  viewColumnValues: (session, project, _definition, column) => {
    if (column !== DOCUMENT_REVIEW_COLUMN) return {};
    const out: Record<string, ModuleCell> = {};
    for (const d of session.service('documents', (s) => new DocumentService(s)).list(project.id)) {
      const cell = documentReviewCell(d);
      if (cell) out[d.item.id] = cell;
    }
    return out;
  },
  // Contrôle d'accès (réponse K-3) : projet et objet d'un appel à partir des identifiants du module.
  migrations: documentsMigrations,
  /**
   * Déclarations de tables et de fichiers gérés des documents (DOC-1a, DOC-2), lues par le fichier de projet et la
   * corbeille. Capture et rejeu sont retirés (D-313, D-428) : `generate`, `importFile`, `importVersion`, `syncExternal`,
   * `setArchived` et les gestes de modèles écrivent directement ; les anciennes méthodes internes `documents.record*` sont
   * retirées (D-460). Les versions sont des fichiers gérés ;
   * `locate` dit où est le fichier sur ce poste (« Dossier des documents » réglé, P4B).
   */
  replication: {
    replicatedTables: ['document_folders', 'document_shelves', 'document_details', 'document_versions', 'document_templates', 'document_template_versions', 'diagram_templates', 'document_charter'],
    // `document_template_links` (SM-19) : hors du fichier d'un projet ; une équipe l'échange (D-618, `team/changes/catalog.ts`).
    stationTables: ['document_working_copies', 'document_openings', 'document_template_links', 'document_origin_marks', 'template_origin_marks'],
    managedFiles: [
      {
        table: 'document_versions',
        pathColumn: 'relative_path',
        sha256Column: 'sha256',
        sizeColumn: 'size',
        projectColumn: 'project_id',
        locate: documentPlace('document_versions'),
        sharedPlace: documentSharedPlace,
      },
      // DOC-2 : fichiers des versions de modèles — de portée **espace** (aucune colonne de projet : contenu d'espace au point,
      // clé = empreinte seule) ; même `locate` (le « Dossier des documents » range aussi `files/documents/modeles/`).
      {
        table: 'document_template_versions',
        pathColumn: 'relative_path',
        sha256Column: 'sha256',
        sizeColumn: 'size',
        locate: documentPlace('document_template_versions'),
        sharedPlace: documentSharedPlace,
      },
    ],
    received: receivedDocuments,
  },
  // Portées des tables (R-48, proposées par K au lot L0, transmises par LIV-20261006-1610-L). Modèles : tout l'espace ;
  // documents et versions : leur projet.
  tableScopes: {
    document_templates: { kind: 'workspace' },
    document_template_versions: { kind: 'workspace' },
    diagram_templates: { kind: 'workspace' },
    document_charter: { kind: 'workspace' },
    document_details: { kind: 'project', project: { column: 'project_id' } },
    document_folders: { kind: 'project', project: { column: 'project_id' } },
    document_shelves: { kind: 'project', project: { column: 'project_id' } },
    document_versions: { kind: 'project', project: { column: 'document_id', via: [{ table: 'items', key: 'id', column: 'project_id' }] } },
  },
  // Dossiers de fichiers qui suivent leurs lignes (R-48 b, tranche T1 de `sync-documents`) : portée des fichiers
  // seulement. Copie de travail et versions sous `files/documents/<document_id>/` (`service.ts`, `workingPath` et
  // `versionPath`). Versions de modèles sous `files/documents/modeles/<template_id>/`.
  objectFileDirs: [
    { table: 'document_details', idColumn: 'document_id', dir: 'documents' },
    { table: 'document_templates', idColumn: 'id', dir: 'documents/modeles' },
  ],
  createHandlers: (ctx) => whenFolderReady(() => ctx.app.currentSession, projectOfCall, withShareScopes(() => ctx.app.currentSession, createDocumentsHandlers(ctx))),
  // Contrôle du « Dossier des documents » à l'ouverture (P4B) : informatif, l'espace s'ouvre même si le dossier est injoignable.
  onSessionOpen: (session) => {
    void checkFolderAtOpen(session.db);
    attachFolderSources(session.db, { documentZone: (documentId) => openingZone(session.db, documentId), followCopies: (projectId, refresh) => followCopies(session, projectId, refresh), drawing: (documentId, versionId) => storedDrawing(session, documentId, versionId) });
    // CR-MODELE (point 7) : service interne de rendu d'un compte rendu avec un modèle, retrouvé par sa clé (aucune méthode d'API).
    session.service<MinutesRenderService>(MINUTES_RENDER_SERVICE, (s) => minutesRenderService(s));
  },
};
