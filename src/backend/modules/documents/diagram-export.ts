/**
 * Exports d'un schéma (chantier SCHEMAS) : `documents.exportDiagram` (SVG, `.vsdx`, PDF) et `documents.exportDiagramPng`.
 * Lecture seule : aucune écriture dans une table, aucun événement. Non rejoués, non captés.
 *
 * Tranche T0 : le contrat est posé ; chaque format arrive avec sa tranche (SVG : T2 ; `.vsdx` : T3 ; PNG et PDF : T4). D'ici là,
 * l'appel est refusé proprement, après le contrôle du droit de lire le document et la relecture validée du schéma.
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import type { ModuleContext } from '../types';
import { loadDiagram } from './diagram-store';
import type { DocumentService } from './service';

const notYet = (what: string) => new PosError('UNSUPPORTED', `${what} n’est pas encore disponible dans cette version de l’application.`);

export async function exportDiagram(_ctx: ModuleContext, documents: DocumentService, p: ApiParams<'documents.exportDiagram'>): Promise<ApiResult<'documents.exportDiagram'>> {
  loadDiagram(documents, p.documentId, p.versionId);
  throw notYet(p.format === 'svg' ? 'L’export d’un schéma en SVG' : p.format === 'vsdx' ? 'L’export d’un schéma en .vsdx' : 'L’export d’un schéma en PDF');
}

export async function exportDiagramPng(_ctx: ModuleContext, documents: DocumentService, p: ApiParams<'documents.exportDiagramPng'>): Promise<ApiResult<'documents.exportDiagramPng'>> {
  loadDiagram(documents, p.documentId, p.versionId);
  throw notYet('L’export d’un schéma en PNG');
}
