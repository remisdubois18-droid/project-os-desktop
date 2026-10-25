/**
 * Module backend « documents » — responsable : Chantier D — Documents (UC-23 à UC-28).
 * Migrations : identifiants `documents.NNNN_nom`. Méthodes d'API : `documents.*` (contrat : src/core/contracts/api/documents.ts).
 */
import type { ApiParsedParams, DocumentsApi } from '../../../core/contracts/api';
import { extname } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import type { ModuleCell } from '../../../core/contracts/entities';
import { DOCUMENT_REVIEW_COLUMN, documentReviewCell } from '../../../core/documents/columns';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { resolveDocumentsAccessTarget } from './access';
import { documentsMigrations } from './migrations';
import { changeFolder, checkFolderAtOpen, folderState } from './folder';
import { exportView } from './export-view';
import { converterStatus } from './converter';
import { conversionNote, exportPdf, PreviewStore, previewFileText, previewPdf, withImportableSource, withPublisherText } from './conversions';
import { exportPlanningPdf, exportProjectXml } from './planning-export';
import { exportOfficeFile } from './office-export';
import { DocumentService, type ExternalChange, type ExternalSyncParams, type ExternalSyncRefusal } from './service';
import { oneBeyondReader, oneStatus, readOne, snapshotOne, type OneSourceSnapshot } from './one';
import { previewTooLarge } from './package';
import { MAX_ONE_INPUT_BYTES } from '../../../core/documents/one';

// Un refus peut contenir des pertes dérivées de la source : le contrôle s'applique aussi avant cette restitution.
const readOneOutcome = (source: OneSourceSnapshot) => readOne(source).then(
  (value) => ({ ok: true as const, value }),
  (error: unknown) => ({ ok: false as const, error }),
);

/** L'appel initial est déjà autorisé ; une lecture externe ne prolonge pas cet accord indéfiniment. */
type OneGuardMethod = 'documents.importFile' | 'documents.importVersion' | 'documents.previewFile' | 'documents.syncExternal';
function afterOneRead(ctx: ModuleContext, method: OneGuardMethod, params: ApiParsedParams<OneGuardMethod>): () => Promise<void> {
  const session = ctx.requireSession(), actor = JSON.stringify(session.actor);
  const sameCall = () => {
    if (session.isClosed || ctx.app.currentSession !== session) throw new PosError('CONFLICT', 'L’espace actif a changé pendant la lecture OneNote. Relancez l’opération.');
    if (JSON.stringify(session.actor) !== actor) throw new PosError('CONFLICT', 'Le compte actif a changé pendant la lecture OneNote. Relancez l’opération.');
  };
  return async () => {
    sameCall();
    await ctx.app.checkAccess(method, params);
    sameCall();
  };
}

/**
 * Relevé qui compte des copies OneNote (lecteur asynchrone). Même règle que `DocumentService.syncExternal` : le relevé
 * automatique au retour admet l'identité réutilisable pour toutes les copies, une demande de la personne relit chacune ;
 * un document refusé (copie OneNote que le lecteur refuse, illisible ou modifiée pendant sa lecture) n'arrête pas le
 * relevé des suivants, il est signalé à la fin avec les versions enregistrées (`externalSyncResult`). Un espace ou un
 * compte changé pendant une lecture (`recheck`) arrête tout aussitôt : rien d'autre n'est relevé ni rendu. Une copie
 * OneNote de plus de 16 Mio (taille relevée avant toute lecture) ne passe pas par le lecteur : le service la relève sans
 * texte, avec la note de la décision (T2c, D-SD-14 A).
 */
async function syncWithOne(documents: DocumentService, params: ExternalSyncParams, recheck: () => Promise<void>, ids = documents.externalSyncIds(params)) {
  const recorded: ExternalChange[] = [];
  const refused: ExternalSyncRefusal[] = [];
  /** Refus propre au document : retenu ; toute autre erreur arrête le relevé, comme avant. */
  const refuse = (documentId: string, e: unknown) => {
    if (!PosError.is(e)) throw e;
    refused.push({ documentId, error: e });
  };
  for (const documentId of ids) {
    if (documents.isOneDocument(documentId) && !documents.oneCopyBeyondReader(documentId)) {
      let candidate: ReturnType<DocumentService['oneExternalSnapshot']>;
      try {
        candidate = documents.oneExternalSnapshot(documentId, params);
      } catch (e) {
        refuse(documentId, e);
        continue;
      }
      if (!candidate) continue;
      const outcome = await readOneOutcome(candidate.source);
      await recheck();
      if (!outcome.ok) {
        refuse(documentId, outcome.error);
        continue;
      }
      try {
        recorded.push(documents.syncPreparedOne(candidate, outcome.value.content));
      } catch (e) {
        refuse(documentId, e);
      }
    } else {
      // Une lecture ONE précédente a pu céder le contrôle : toujours revérifier avant la suite du lot. Copie OneNote de
      // plus de 16 Mio comprise : relevée sans lecteur par le service (`syncOne`).
      await recheck();
      try {
        const r = documents.syncExternalDocument(documentId, params);
        if (r) recorded.push(r);
      } catch (e) {
        refuse(documentId, e);
      }
    }
  }
  return documents.externalSyncResult(params, recorded, refused);
}

function createDocumentsHandlers(ctx: ModuleContext): Handlers<keyof DocumentsApi & string> {
  const d = () => ctx.requireSession().service('documents', (s) => new DocumentService(s));
  return {
    'documents.sources': (p) => d().sources(p.methodKey, p.methodVersion, p.typeKey),
    'documents.listTemplates': (p) => d().listTemplates(p ?? {}),
    'documents.getTemplate': (p) => d().getTemplate(p.templateId),
    // FMT-5 : un format binaire ancien est d'abord converti (convertisseur facultatif), puis suit le chemin ordinaire.
    'documents.importTemplate': (p) =>
      withImportableSource(p.sourcePath, (sourcePath, c) => d().importTemplate({ ...p, sourcePath, ...(c ? { description: [p.description, conversionNote(c)].filter(Boolean).join('\n') } : {}) })),
    'documents.inspectFile': (p) => withImportableSource(p.sourcePath, (sourcePath, c) => (c ? { ...d().inspectFile(sourcePath), convertedFrom: conversionNote(c) } : d().inspectFile(sourcePath))),
    'documents.reviewTemplate': (p) => d().reviewTemplate(p),
    'documents.library': () => d().library(),
    'documents.addFromLibrary': (p) => d().addFromLibrary(p),
    'documents.copyTemplate': (p) => d().copyTemplate(p),
    'documents.exportTemplateFile': (p) => d().exportTemplateFile(p),
    'documents.exportView': (p) => exportView(ctx, p),
    'documents.converterStatus': (p) => converterStatus(p?.refresh ?? false),
    'documents.oneStatus': (p) => oneStatus(p?.refresh ?? false),
    'documents.exportOfficeFile': (p) => exportOfficeFile(ctx, d(), p),
    'documents.exportPdf': (p) => exportPdf(ctx, d(), p),
    'documents.exportProjectXml': (p) => exportProjectXml(ctx, d(), p),
    'documents.exportPlanningPdf': (p) => exportPlanningPdf(ctx, d(), p),
    'documents.previewPdf': (p) => previewPdf(d(), ctx.requireSession().service('documents.previews', () => new PreviewStore()), p),
    'documents.associateTemplate': (p) => d().associateTemplate(p),
    'documents.dissociateTemplate': (p) => d().dissociateTemplate(p.templateId),
    'documents.importTemplateVersion': (p) => withImportableSource(p.sourcePath, (sourcePath, c) => d().importTemplateVersion({ ...p, sourcePath, ...(c ? { note: [p.note, conversionNote(c)].filter(Boolean).join('\n') } : {}) })),
    'documents.updateTemplate': (p) => d().updateTemplate(p),
    'documents.setBindings': (p) => d().setBindings(p.versionId, p.bindings),
    'documents.validateBindings': (p) => d().validateBindingsOf(p.versionId, p.methodVersion),
    'documents.checkMethodVersion': (p) => d().checkMethodVersion(p.methodKey, p.version),
    'documents.publishTemplateVersion': (p) => d().publishTemplateVersion(p.versionId, p.methodVersion),
    'documents.discardTemplateDraft': (p) => d().discardTemplateDraft(p.versionId),
    'documents.previewTemplate': (p) => d().previewTemplate(p.versionId, p.projectId),
    'documents.list': (p) => d().list(p.projectId, p.includeArchived),
    'documents.get': (p) => d().get(p.documentId),
    'documents.generate': (p) => d().generate(p),
    'documents.importFile': (p) => {
      const documents = d(); // Conserver la session de l’appel pendant la conversion asynchrone.
      if (extname(p.sourcePath).toLowerCase() === '.one') {
        // T2c (D-SD-14 A) : taille relevée d'abord, sans suivre les liens ni lire ; au-delà de 16 Mio, chemin « trop gros
        // pour le lecteur » (copie en flux, sans texte, avec la note de la décision), le lecteur n'est pas lancé.
        if (oneBeyondReader(p.sourcePath)) return documents.importFile(p);
        const recheck = afterOneRead(ctx, 'documents.importFile', p), source = snapshotOne(p.sourcePath);
        return (async () => {
          const outcome = await readOneOutcome(source);
          await recheck();
          if (!outcome.ok) throw outcome.error;
          const read = outcome.value;
          return documents.importFile(p, read.content);
        })();
      }
      return withImportableSource(p.sourcePath, (sourcePath) => withPublisherText(sourcePath, (snapshot, read) => documents.importFile({ ...p, sourcePath: snapshot }, read)));
    },
    'documents.importVersion': (p) => {
      const documents = d();
      if (extname(p.sourcePath).toLowerCase() === '.one') {
        if (oneBeyondReader(p.sourcePath)) {
          // Chemin « trop gros pour le lecteur » (T2c) : la copie de travail modifiée est d'abord conservée, comme ci-dessous.
          const recheck = afterOneRead(ctx, 'documents.importVersion', p);
          return (async () => {
            await syncWithOne(documents, { documentId: p.documentId }, recheck);
            await recheck();
            return documents.importVersion(p);
          })();
        }
        const recheck = afterOneRead(ctx, 'documents.importVersion', p), source = snapshotOne(p.sourcePath);
        return (async () => {
          const outcome = await readOneOutcome(source);
          await recheck();
          if (!outcome.ok) throw outcome.error;
          const read = outcome.value;
          await syncWithOne(documents, { documentId: p.documentId }, recheck);
          await recheck();
          return documents.importVersion(p, read.content);
        })();
      }
      return withImportableSource(p.sourcePath, (sourcePath, c) => withPublisherText(sourcePath, (snapshot, read) => documents.importVersion({ ...p, sourcePath: snapshot, ...(c ? { note: [p.note, conversionNote(c)].filter(Boolean).join('\n') } : {}) }, read)));
    },
    'documents.syncExternal': (p) => {
      const documents = d(), ids = documents.externalSyncIds(p); // projet parcouru une seule fois
      if (!ids.some((id) => documents.isOneDocument(id))) return documents.syncExternal(p, ids);
      return syncWithOne(documents, p, afterOneRead(ctx, 'documents.syncExternal', p), ids);
    },
    'documents.pathToOpen': (p) => d().pathToOpen(p.documentId, p.versionId),
    'documents.previewFile': (p) => {
      const documents = d(), version = documents.versionFile(p.documentId, p.versionId);
      if (extname(version.fileName).toLowerCase() !== '.one') return previewFileText(documents, p, version);
      // Version de plus de 16 Mio (empreinte déjà contrôlée par `versionFile`) : aperçu indisponible, lecteur non lancé.
      if (oneBeyondReader(version.path)) throw previewTooLarge(version.fileName, MAX_ONE_INPUT_BYTES);
      const recheck = afterOneRead(ctx, 'documents.previewFile', p), source = snapshotOne(version.path, version.sha256);
      return (async () => {
        const outcome = await readOneOutcome(source);
        await recheck();
        if (!outcome.ok) throw outcome.error;
        const read = outcome.value;
        return { version: version.version, fileName: version.fileName, paragraphs: read.paragraphs, one: read.one };
      })();
    },
    'documents.search': (p) => d().search(p.projectId, p.query, p.includeArchived),
    'documents.setArchived': (p) => d().setArchived(p.documentId, p.archived),
    'documents.divergences': (p) => d().divergences(p.documentId, p.versionId),
    'documents.applyDivergence': (p) => d().applyDivergence(p.documentId, p.versionId, p.key),
    // « Dossier des documents » de ce poste (P4B) : réglage hors espace (`app/settings.ts`), clé = identifiant d'espace.
    'documents.getFolder': () => folderState(ctx.requireSession().db),
    'documents.checkFolder': (p) => folderState(ctx.requireSession().db, p.folderPath),
    'documents.setFolder': async (p) => {
      const s = ctx.requireSession();
      const change = await changeFolder({
        db: s.db,
        workspaceDir: s.info.directory,
        folder: p.folderPath,
        store: (folder) =>
          ctx.app.settings.update((draft) => {
            if (folder === null) delete draft.documentsFolders[s.info.id];
            else draft.documentsFolders[s.info.id] = folder;
          }),
      });
      // Le chemin est propre au poste : la trace n'en porte pas (le journal de l'espace peut être partagé).
      s.tx(() =>
        s.record({
          projectId: null,
          entityKind: 'workspace',
          entityId: s.info.id,
          action: 'documents.folder.changed',
          data: { summary: p.folderPath === null ? 'Dossier des documents retiré sur un poste : les documents sont dans l’espace' : 'Dossier des documents réglé sur un poste : les documents sont rangés hors de l’espace', copied: change.copied },
        }),
      );
      return change;
    },
  };
}

export const documentsModule: BackendModule = {
  id: 'documents',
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
  resolveAccessTarget: resolveDocumentsAccessTarget,
  migrations: documentsMigrations,
  // Portées des tables (R-48, proposées par K au lot L0, transmises par LIV-20261006-1610-L) : n'active jamais la capture
  // des méthodes du module (aucune `replication`). Modèles : tout l'espace ; documents et versions : leur projet.
  tableScopes: {
    document_templates: { kind: 'workspace' },
    document_template_versions: { kind: 'workspace' },
    document_details: { kind: 'project', project: { column: 'project_id' } },
    document_versions: { kind: 'project', project: { column: 'document_id', via: [{ table: 'items', key: 'id', column: 'project_id' }] } },
  },
  // Dossiers de fichiers qui suivent leurs lignes (R-48 b, tranche T1 de `sync-documents`) : portée des fichiers
  // seulement, aucune réplication. Copie de travail et versions sous `files/documents/<document_id>/` (`service.ts`,
  // `workingPath` et `versionPath`) ; versions de modèles sous `files/documents/modeles/<template_id>/`.
  objectFileDirs: [
    { table: 'document_details', idColumn: 'document_id', dir: 'documents' },
    { table: 'document_templates', idColumn: 'id', dir: 'documents/modeles' },
  ],
  createHandlers: createDocumentsHandlers,
  // Contrôle du « Dossier des documents » à l'ouverture (P4B) : informatif, l'espace s'ouvre même si le dossier est injoignable.
  onSessionOpen: (session) => void checkFolderAtOpen(session.db),
};
