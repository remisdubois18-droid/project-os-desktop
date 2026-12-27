/**
 * Lecture d'un schéma rangé (chantier SCHEMAS, UC-16 et UC-21) : `documents.readDiagram` et la relecture commune aux exports.
 *
 * Un fichier de schéma est une **entrée non fiable** : il a pu venir d'un autre poste, ou être une copie de travail modifiée
 * hors de l'application puis relevée comme version. Avant de rendre quoi que ce soit :
 * 1. le fichier de la version est contrôlé par son empreinte (`DocumentService.versionFile`, octets relus) ;
 * 2. le document doit être un schéma (extension `.posschema`) ;
 * 3. la taille est bornée **avant** toute lecture et toute analyse ;
 * 4. le contenu est validé en entier par le noyau (`parseDiagramBytes`) ; un contenu non valide est refusé avec un message
 *    en français, jamais rendu « au mieux », et l'écran ne reçoit alors aucun contenu.
 * Lecture seule : aucune écriture, aucun événement.
 */
import { readFileSync, statSync } from '../../util/fs';
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { DIAGRAM_FILE_EXTENSION, DIAGRAM_LIMITS, diagramOutline, diagramSvg, isDiagramFileName, parseDiagramBytes, type AnyDiagramModel } from '../../../core/diagrams';
import type { ModuleContext } from '../types';
import { onShares } from '../../workspace/share-run';
import type { WorkspaceSession } from '../../workspace/session';
import { documentServiceOf, type DocumentService } from './service';

export interface StoredDiagram {
  documentId: string;
  versionId: string;
  version: number;
  latestVersion: number;
  latestVersionId: string;
  title: string;
  ref: string;
  projectId: string;
  model: AnyDiagramModel;
}

const NOT_A_DIAGRAM = 'Ce document n’est pas un schéma.';

/** Relit et valide une version d'un schéma (la dernière par défaut). Tout appelant passe par ici : aucun export ne lit le fichier lui-même. */
export function loadDiagram(session: WorkspaceSession, documentId: string, versionId?: string): StoredDiagram | Promise<StoredDiagram> {
  return onShares(session, () => loadFrom(documentServiceOf(session), documentId, versionId));
}

function loadFrom(documents: DocumentService, documentId: string, versionId?: string): StoredDiagram {
  const detail = documents.get(documentId);
  const row = versionId ? detail.versions.find((v) => v.id === versionId) : detail.versions[detail.versions.length - 1];
  if (!row) throw new PosError(versionId ? 'NOT_FOUND' : 'VALIDATION', versionId ? 'Version introuvable.' : NOT_A_DIAGRAM, { versionId });
  if (!isDiagramFileName(row.fileName)) throw new PosError('VALIDATION', NOT_A_DIAGRAM);
  // Empreinte contrôlée sur les octets relus : un fichier altéré sur le disque n'est jamais analysé.
  const file = documents.versionFile(documentId, row.id);
  let size: number;
  try {
    size = statSync(file.path).size;
  } catch {
    throw new PosError('NOT_FOUND', `Le fichier de la version ${row.version} du schéma est introuvable.`);
  }
  // Borne avant toute lecture en mémoire et toute analyse (reprise par `parseDiagramBytes` sur les octets lus).
  if (size > DIAGRAM_LIMITS.maxBytes) throw new PosError('VALIDATION', `Schéma refusé : le fichier dépasse ${DIAGRAM_LIMITS.maxBytes / 1024 / 1024} Mio.`);
  const model = parseDiagramBytes(readFileSync(file.path));
  return {
    documentId,
    versionId: row.id,
    version: row.version,
    latestVersion: detail.versions[detail.versions.length - 1]!.version,
    latestVersionId: detail.versions[detail.versions.length - 1]!.id,
    title: detail.item.title,
    ref: detail.item.ref,
    projectId: detail.item.projectId,
    model,
  };
}

/** Dessin d'une version, à déposer dans le dossier du projet (D-658). */
export function storedDrawing(session: WorkspaceSession, documentId: string, versionId: string): Uint8Array | null {
  const stored = loadFrom(documentServiceOf(session), documentId, versionId);
  return new TextEncoder().encode(diagramSvg(stored.model, { title: stored.title }).svg);
}

export async function readDiagram(session: WorkspaceSession, p: ApiParams<'documents.readDiagram'>): Promise<ApiResult<'documents.readDiagram'>> {
  const stored = await loadDiagram(session, p.documentId, p.versionId);
  return {
    documentId: stored.documentId,
    versionId: stored.versionId,
    version: stored.version,
    latestVersion: stored.latestVersion,
    latestVersionId: stored.latestVersionId,
    title: stored.title,
    content: stored.model,
    outline: diagramOutline(stored.model),
  };
}

/**
 * `documents.listDiagrams` : les schémas du projet. La liste vient de `documents.list` **par le répartiteur** (`ctx.app.call` : même
 * contrôle d'accès, même filtrage du résultat qu'un appel de l'écran) ; on n'en garde que les documents dont le fichier est un schéma.
 * Aucune lecture de fichier : la sorte (carte, procédure) n'est connue qu'à l'ouverture.
 */
export async function listDiagrams(ctx: ModuleContext, p: ApiParams<'documents.listDiagrams'>): Promise<ApiResult<'documents.listDiagrams'>> {
  const session = ctx.requireSession();
  const listed = await ctx.app.call('documents.list', { projectId: p.projectId, ...(p.includeArchived !== undefined ? { includeArchived: p.includeArchived } : {}) });
  const rows = session.db.all<{ document_id: string }>('SELECT document_id FROM document_details WHERE project_id = ? AND lower(working_path) LIKE ?', p.projectId, `%${DIAGRAM_FILE_EXTENSION}`);
  const ids = new Set(rows.map((r) => r.document_id));
  return listed.filter((d) => ids.has(d.item.id));
}
