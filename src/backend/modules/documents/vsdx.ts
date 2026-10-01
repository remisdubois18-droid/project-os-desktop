/**
 * Écriture d'un graphe en `.vsdx` (mission 4 de L, réponse L-13 (2)) : parties produites par l'écrivain pur
 * `core/formats/vsdx-writer.ts`. L'action d'export du graphe des dépendances (coordination, onglet « Dépendances »)
 * passe par l'aide commune des exports (R-41) : `graphVsdxBytes` (archive en mémoire) puis `prepareExportTarget` et
 * `writeExportFile` (MC17-L-6). `writeGraphVsdx` écrit directement (essais, fichiers temporaires) et remplace sans
 * demander : jamais pour une destination choisie par la personne.
 */
import { vsdxParts, type VsdxGraph } from '../../../core/formats/vsdx-writer';
import { packageBytes, writeEntries } from './package';

const entriesOf = (graph: VsdxGraph) => vsdxParts(graph).map((p) => ({ name: p.name, data: Buffer.from(p.data, 'utf8') }));

/** Archive `.vsdx` d'un graphe, composée en mémoire. */
export function graphVsdxBytes(graph: VsdxGraph): Buffer {
  return packageBytes(entriesOf(graph), ['[Content_Types].xml']);
}

export function writeGraphVsdx(out: string, graph: VsdxGraph): void {
  writeEntries(out, entriesOf(graph), ['[Content_Types].xml']);
}
