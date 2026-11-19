/**
 * Exports d'un schéma (chantier SCHEMAS) : `documents.exportDiagram` (SVG, `.vsdx`, PDF) et `documents.exportDiagramPng`.
 * Lecture seule : aucune écriture dans une table, aucun événement. Non rejoués, non captés.
 *
 * Le fichier est produit **par le service depuis la version rangée**, relue et validée par `loadDiagram` : rien de ce que
 * l'écran affiche n'est envoyé. SVG : écrivain du noyau (`diagramSvg`). Destination : aide commune R-41
 * (`prepareExportTarget`, `writeExportFile`) ; le nom est contrôlé d'abord (ni « : », ni nom réservé de Windows, ni nom de
 * programme), rien n'est lu ni écrit si la destination est refusée.
 *
 * `.vsdx` : conversion du modèle vers le graphe de l'écrivain existant (`diagramToVsdxGraph`), puis `vsdxParts` **inchangé** ;
 * l'archive est composée en mémoire (`packageBytes`, comme `documents/vsdx.ts`) et écrite par l'aide R-41. L'écrivain recalcule la
 * disposition et ne dessine que des rectangles : positions, losanges, couleurs et couloirs dessinés sont perdus (dit à l'écran et au guide).
 *
 * Tranches : SVG (T2), `.vsdx` (T3). PNG et PDF (T4) répondent `UNSUPPORTED` jusqu'à leur tranche.
 */
import { existsSync, statSync } from 'node:fs';
import { basename, extname } from 'node:path';
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { diagramSvg, diagramToVsdxGraph, type DiagramExportFormat } from '../../../core/diagrams';
import { vsdxParts } from '../../../core/formats/vsdx-writer';
import { isWindowsReservedName } from '../../../core/domain/archive-paths';
import { isProgramFile } from '../../../core/documents/program-files';
import { prepareExportTarget, writeExportFile, type ExportTarget, type ExportWritten } from '../../util/export-target';
import type { ModuleContext } from '../types';
import { loadDiagram } from './diagram-store';
import { packageBytes } from './package';
import type { DocumentService } from './service';

/** Partie qu'un lecteur de paquet OPC attend en tête de l'archive (comme `documents/vsdx.ts`). */
const FIRST_PART = '[Content_Types].xml';

const notYet = (what: string) => new PosError('UNSUPPORTED', `${what} n’est pas encore disponible dans cette version de l’application.`);

const WHAT: Readonly<Record<DiagramExportFormat | 'png', { extension: string; subject: string; example: string }>> = {
  svg: { extension: '.svg', subject: 'Le schéma exporté en SVG', example: 'C:\\Users\\vous\\Documents\\schema.svg' },
  vsdx: { extension: '.vsdx', subject: 'Le schéma exporté en .vsdx', example: 'C:\\Users\\vous\\Documents\\schema.vsdx' },
  pdf: { extension: '.pdf', subject: 'Le PDF du schéma', example: 'C:\\Users\\vous\\Documents\\schema.pdf' },
  png: { extension: '.png', subject: 'L’image PNG du schéma', example: 'C:\\Users\\vous\\Documents\\schema.png' },
};

/** Nom de fichier utilisable : ni « : » (flux), ni nom réservé de Windows, ni nom de programme, avec ou sans l'extension attendue. */
function checkExportName(path: string, extension: string): void {
  const name = basename(path);
  const stem = extname(name).toLowerCase() === extension ? name.slice(0, -extension.length) : name;
  if (/:/.test(name) || isWindowsReservedName(name) || isWindowsReservedName(stem) || isProgramFile(stem) || isProgramFile(name)) {
    throw new PosError('VALIDATION', 'Ce nom de fichier n’est pas utilisable : évitez les « : », les noms réservés de Windows et les noms de programmes.');
  }
}

/** Destination contrôlée avant toute lecture du schéma. */
export function exportTargetOf(ctx: ModuleContext, format: DiagramExportFormat | 'png', targetPath: string, overwrite: boolean | undefined): ExportTarget {
  const session = ctx.requireSession();
  const { extension, subject, example } = WHAT[format];
  checkExportName(targetPath, extension);
  // Un dossier n'est jamais complété en « dossier.svg » à côté de lui.
  if (existsSync(targetPath) && statSync(targetPath).isDirectory()) throw new PosError('VALIDATION', 'Le chemin indiqué est un dossier : ajoutez un nom de fichier.', { path: targetPath });
  const target = prepareExportTarget(targetPath, { workspaceDir: session.info.directory, overwrite, what: subject, example, extension });
  checkExportName(target.path, extension);
  return target;
}

export function writeExport(target: ExportTarget, content: Uint8Array | string, subject: string): ExportWritten {
  const failure = `${subject} n’a pas pu être écrit à cet emplacement.`;
  try {
    return writeExportFile(target, content, failure);
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('INTERNAL', failure, { message: e instanceof Error ? e.message : String(e) });
  }
}

export async function exportDiagram(ctx: ModuleContext, documents: DocumentService, p: ApiParams<'documents.exportDiagram'>): Promise<ApiResult<'documents.exportDiagram'>> {
  const target = exportTargetOf(ctx, p.format, p.targetPath, p.overwrite);
  const stored = loadDiagram(documents, p.documentId, p.versionId);
  let content: Uint8Array | string;
  if (p.format === 'svg') content = diagramSvg(stored.model, { title: stored.title }).svg;
  else if (p.format === 'vsdx') {
    const parts = vsdxParts(diagramToVsdxGraph(stored.model, stored.title));
    content = packageBytes(parts.map((part) => ({ name: part.name, data: Buffer.from(part.data, 'utf8') })), [FIRST_PART]);
  } else throw notYet('L’export d’un schéma en PDF');
  const written = writeExport(target, content, WHAT[p.format].subject);
  return { path: written.path, format: p.format, version: stored.version, sha256: written.sha256, size: written.size, replaced: written.replaced };
}

export async function exportDiagramPng(_ctx: ModuleContext, documents: DocumentService, p: ApiParams<'documents.exportDiagramPng'>): Promise<ApiResult<'documents.exportDiagramPng'>> {
  loadDiagram(documents, p.documentId, p.versionId);
  throw notYet('L’export d’un schéma en PNG');
}
