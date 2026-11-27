/**
 * Rapport d'un point en PDF (BAO-7, étape 2 b, résultat 11) : document imprimable de la brique commune (`PrintDocument`,
 * `core/documents/print-html.ts`), tiré **des mêmes blocs** que le fichier Word (`renderedBlocks`, `word.ts`). Aucun second
 * moteur de texte (CH-12) : un tableau d'une colonne par partie (intertitre = titre du tableau), une ligne par paragraphe,
 * puce préfixée « • », comme `toLibraryBlocks` ; mise en page du compte rendu (`core/meetings/minutes-print.ts`). Noyau pur ;
 * le texte est échappé par `printHtml`.
 */
import type { Block } from '../communications/render';
import type { PrintDocument, PrintTable } from '../documents/print-html';

/** Titre du document quand l'objet rendu est vide. */
export const REPORT_PRINT_TITLE = 'Rapport d’avancement';
const COLUMN = 'Contenu';

export function reportPrintDocument(subject: string, blocks: readonly Block[], footer: string): PrintDocument {
  const tables: PrintTable[] = [];
  let current: PrintTable | null = null;
  const table = () => (current ??= (tables.push({ columns: [COLUMN], rows: [] }), tables[tables.length - 1]!));
  for (const b of blocks) {
    if (b.type === 'heading') {
      current = { heading: b.text, columns: [COLUMN], rows: [] };
      tables.push(current);
    } else if (b.type === 'paragraph') for (const l of b.lines) table().rows.push([l]);
    else for (const i of b.items) table().rows.push([`• ${i}`]);
  }
  return { title: subject.trim() ? subject : REPORT_PRINT_TITLE, tables, footer, orientation: 'portrait' };
}
