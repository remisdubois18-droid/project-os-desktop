/**
 * Écriture d'un graphe en `.vsdx` (mission 4 de L, réponse L-13 (2)) : parties produites par l'écrivain pur
 * `core/formats/vsdx-writer.ts`, archive écrite par l'écriture commune des paquets (`writeEntries`, écriture atomique).
 * L'action d'export du graphe des dépendances appelle cette fonction (coordination, onglet « Dépendances »).
 */
import { vsdxParts, type VsdxGraph } from '../../../core/formats/vsdx-writer';
import { writeEntries } from './package';

export function writeGraphVsdx(out: string, graph: VsdxGraph): void {
  writeEntries(
    out,
    vsdxParts(graph).map((p) => ({ name: p.name, data: Buffer.from(p.data, 'utf8') })),
    ['[Content_Types].xml'],
  );
}
