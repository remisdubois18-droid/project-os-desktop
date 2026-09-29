/**
 * Formats déclarés par l'export des vues de la méthode (chantier L, mission 3, point 4 ; UC-16, fin de FMT-2) :
 * `documents.exportView` écrit la table d'une vue, telle qu'affichée, en `.xlsx`, `.ods` ou `.csv`.
 */
import type { FormatDeclaration } from './types';

const FLOW = 'tests/integration/documents-export-vues.test.ts';
const E2E_NOTE = 'Parcours dans l’application : action « Exporter » de la barre des vues (e2e `documents-export-vues.spec.ts`).';
const LIMITS = [
  'Colonnes, libellés, ordre, filtre et valeurs de la table d’une vue calculée par le noyau (`core/domain/view-table.ts`, même règle que l’écran), avec les options de l’écran (recherche, éléments terminés masqués, tri) ; valeurs des colonnes calculées par les modules comprises.',
  'Toute valeur est écrite comme du texte, telle qu’affichée (dates et nombres compris) : aucune formule (une valeur qui commence par =, +, - ou @ est préfixée d’une apostrophe en CSV, écrite comme texte dans un classeur) ; un nombre n’est donc pas calculable dans le tableur.',
  'Portée : les vues de la méthode ; les registres propres des modules (risques, budget) ne sont pas exportés par cette fonction.',
  'Bornes : au plus 1 000 000 de cellules par export (lignes × colonnes, en-tête compris ; au-delà, refus expliqué) ; une cellule de classeur (.xlsx, .ods) est raccourcie à 32 767 caractères et le nombre de cellules raccourcies est signalé ; le CSV garde le texte entier. Caractères interdits par XML 1.0 retirés, saut de ligne manuel (U+000B) écrit comme un saut de ligne.',
  'Ouverture réelle dans Excel et LibreOffice Calc non vérifiée (recette Windows).',
  E2E_NOTE,
];

const exported = (format: string, detail: string): FormatDeclaration => ({
  format,
  module: 'views',
  operations: { export: { state: 'covered', fidelity: 2, proofs: [FLOW], detail } },
  limits: LIMITS,
});

export const VIEWS_FORMATS: readonly FormatDeclaration[] = [
  exported('xlsx', 'table d’une vue en une feuille (en-tête puis lignes), texte en ligne (`inlineStr`) par les primitives des connecteurs'),
  exported('ods', 'table d’une vue en une feuille ODF (en-tête en gras puis lignes), cellules de texte'),
  exported('csv', 'table d’une vue par l’écrivain CSV commun (séparateur « ; », BOM UTF-8, formules neutralisées)'),
];
