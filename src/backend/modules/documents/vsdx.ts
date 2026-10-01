/**
 * Écriture d'un graphe en `.vsdx` (mission 4 de L, réponse L-13 (2)) : parties produites par l'écrivain pur
 * `core/formats/vsdx-writer.ts`, archive écrite directement (essais, fichiers temporaires ; remplace sans demander, donc
 * jamais pour une destination choisie par la personne).
 *
 * L'action d'export du graphe des dépendances (coordination, `portfolio.exportDependenciesVsdx`, onglet « Dépendances »
 * d'un projet et Portefeuille) ne peut pas importer ce fichier (frontières : un module n'importe que `core` et `types`) :
 * elle compose sa propre archive à partir de `vsdxParts` et l'écrit par l'aide commune R-41. Cette composition est donc
 * dupliquée ; l'égalité des deux archives est gardée par `tests/integration/portfolio-export-vsdx.test.ts` (MC18-L-2 ;
 * choix réversible, à revoir : une composition commune dans `src/backend/util/` retirerait la copie).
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
