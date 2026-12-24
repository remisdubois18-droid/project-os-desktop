/**
 * Export du graphe des dépendances en diagramme Visio `.vsdx` (L-13 (2)) : dépendances lues **par l'API**, comme l'onglet
 * (`portfolio.dependencies` en appel imbriqué), graphe construit par `core/portfolio/dependency-graph.ts`, parties
 * écrites par l'écrivain pur de L (`core/formats/vsdx-writer.ts`), archive composée en mémoire puis écrite par le
 * mécanisme commun des exports (R-41 : jamais dans le dossier de l'espace ; remplacement seulement confirmé, atomique).
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { uncountedSentence } from '../../../core/domain/unreadable-items';
import { vsdxParts } from '../../../core/formats/vsdx-writer';
import { dependencyGraph } from '../../../core/portfolio/dependency-graph';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { ZipWriter } from '../../util/zip';
import type { ModuleContext } from '../types';

/** Partie qu'un lecteur de paquet OPC attend en tête de l'archive (comme `documents/vsdx.ts`). */
const FIRST_PART = '[Content_Types].xml';

export async function exportDependenciesVsdx(ctx: ModuleContext, p: ApiParams<'portfolio.exportDependenciesVsdx'>): Promise<ApiResult<'portfolio.exportDependenciesVsdx'>> {
  const session = ctx.requireSession();
  const target = prepareExportTarget(p.targetPath, {
    workspaceDir: session.info.directory,
    overwrite: p.overwrite,
    what: 'Le graphe des dépendances exporté',
    example: 'C:\\Users\\vous\\Documents\\Dépendances.vsdx',
  });
  // Appel imbriqué : le fichier contient ce que montre l'onglet.
  const overview = await ctx.app.call('portfolio.dependencies', {
    today: p.today,
    ...(p.projectId !== undefined ? { projectId: p.projectId } : {}),
    ...(p.includeClosed !== undefined ? { includeClosed: p.includeClosed } : {}),
  });
  const notes = overview.unreadable ?? [];
  if (overview.edges.length === 0) throw new PosError('VALIDATION', ['Aucune dépendance à exporter : rien n’a été écrit.', ...notes.map(uncountedSentence)].join(' '));
  const projectName = p.projectId ? overview.edges.flatMap((e) => [e.downstream, e.upstream]).find((end) => end.projectId === p.projectId)?.projectName : undefined;
  // Le nom de la page dit le sens des flèches (MC18-VSDX-6) : l'onglet se lit « A dépend de B », le diagramme de B vers A.
  const graph = dependencyGraph(overview, `${projectName ? `Dépendances — ${projectName}` : 'Dépendances du portefeuille'} (flèches : élément attendu → élément qui attend)`);
  const parts = vsdxParts(graph);
  const zip = ZipWriter.inMemory();
  for (const part of [...parts.filter((x) => x.name === FIRST_PART), ...parts.filter((x) => x.name !== FIRST_PART)]) zip.add(part.name, Buffer.from(part.data, 'utf8'));
  zip.finish();
  const written = writeExportFile(target, zip.bytes(), 'Le diagramme n’a pas pu être écrit à cet emplacement.');
  return { ...written, nodes: graph.nodes.length - notes.length, edges: graph.edges.length };
}
