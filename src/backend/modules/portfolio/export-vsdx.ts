/**
 * Export du graphe des dépendances en diagramme Visio `.vsdx` (L-13 (2)) : dépendances lues comme l'onglet
 * (`PortfolioService.dependencies`, lecture seule), graphe construit par `core/portfolio/dependency-graph.ts`, parties
 * écrites par l'écrivain pur de L (`core/formats/vsdx-writer.ts`), archive composée en mémoire puis écrite par le
 * mécanisme commun des exports (R-41 : jamais dans le dossier de l'espace ; remplacement seulement confirmé, atomique).
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { vsdxParts } from '../../../core/formats/vsdx-writer';
import { dependencyGraph } from '../../../core/portfolio/dependency-graph';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { ZipWriter } from '../../util/zip';
import type { ModuleContext } from '../types';
import type { PortfolioService } from './service';

/** Partie qu'un lecteur de paquet OPC attend en tête de l'archive (comme `documents/vsdx.ts`). */
const FIRST_PART = '[Content_Types].xml';

export function exportDependenciesVsdx(ctx: ModuleContext, svc: PortfolioService, p: ApiParams<'portfolio.exportDependenciesVsdx'>): ApiResult<'portfolio.exportDependenciesVsdx'> {
  const session = ctx.requireSession();
  const target = prepareExportTarget(p.targetPath, {
    workspaceDir: session.info.directory,
    overwrite: p.overwrite,
    what: 'Le graphe des dépendances exporté',
    example: 'C:\\Users\\vous\\Documents\\Dépendances.vsdx',
  });
  const overview = svc.dependencies(p.today, p.projectId, p.includeClosed ?? false);
  if (overview.edges.length === 0) throw new PosError('VALIDATION', 'Aucune dépendance à exporter : rien n’a été écrit.');
  const projectName = p.projectId ? overview.edges.flatMap((e) => [e.downstream, e.upstream]).find((end) => end.projectId === p.projectId)?.projectName : undefined;
  // Le nom de la page dit le sens des flèches (MC18-VSDX-6) : l'onglet se lit « A dépend de B », le diagramme de B vers A.
  const graph = dependencyGraph(overview, `${projectName ? `Dépendances — ${projectName}` : 'Dépendances du portefeuille'} (flèches : amont → aval)`);
  const parts = vsdxParts(graph);
  const zip = ZipWriter.inMemory();
  for (const part of [...parts.filter((x) => x.name === FIRST_PART), ...parts.filter((x) => x.name !== FIRST_PART)]) zip.add(part.name, Buffer.from(part.data, 'utf8'));
  zip.finish();
  const written = writeExportFile(target, zip.bytes(), 'Le diagramme n’a pas pu être écrit à cet emplacement.');
  return { ...written, nodes: graph.nodes.length, edges: graph.edges.length };
}
