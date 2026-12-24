/**
 * Formats déclarés par l'export des vues de la méthode (chantier L, mission 3, point 4 ; UC-16, fin de FMT-2) :
 * `documents.exportView` écrit la table d'une vue, telle qu'affichée, en `.xlsx`, `.ods`, `.csv` ou `.pdf` (décision Q-23).
 */
import type { FormatDeclaration } from './types';

const FLOW = 'tests/integration/documents-export-vues.test.ts';
const E2E_NOTE = 'Parcours dans l’application : action « Exporter » de la barre des vues (e2e `documents-export-vues.spec.ts`).';
const LIMITS = [
  'Colonnes, libellés, ordre, filtre et valeurs de la table d’une vue calculée par le noyau (`core/domain/view-table.ts`, même règle que l’écran), avec les options de l’écran (recherche, éléments terminés masqués, tri) ; valeurs des colonnes calculées par les modules comprises.',
  'Toute valeur est écrite comme du texte, telle qu’affichée (dates et nombres compris) : aucune formule (une valeur qui commence par =, +, - ou @ est préfixée d’une apostrophe en CSV, sauf un nombre négatif ; écrite comme texte dans un classeur) ; un nombre n’est donc pas calculable dans un classeur.',
  'Portée : les vues de la méthode ; les registres propres des modules (risques, budget) ne sont pas exportés par cette fonction.',
  'Bornes : au plus 1 000 000 de cellules par export (lignes × colonnes, en-tête compris ; au-delà, refus expliqué).',
  'Ouverture réelle dans Excel et LibreOffice Calc non vérifiée (recette Windows).',
  E2E_NOTE,
];

/** Limites propres à chaque format (relance 2 de la mission 3, R1-L-5 : caractères de contrôle et cellules longues). */
const BY_FORMAT: Record<string, string> = {
  xlsx: 'Cellule raccourcie à 32 767 caractères (limite d’Excel), nombre de cellules raccourcies signalé ; caractères de contrôle conservés sous la forme _xHHHH_ du format (codage des primitives des connecteurs, relus à l’identique) ; une moitié isolée de paire de substitution devient le caractère de remplacement U+FFFD ; nom de la feuille sans caractère interdit par XML 1.0.',
  ods: 'Cellule raccourcie à 32 767 caractères (borne de lecture des classeurs du produit), nombre signalé ; caractères interdits par XML 1.0 retirés, saut de ligne manuel (U+000B) et saut de page (U+000C) écrits comme un saut de ligne de la cellule.',
  csv: 'Texte entier, aucune cellule raccourcie ; caractères de contrôle écrits tels quels (le CSV n’est pas du XML).',
};

const exported = (format: string, detail: string): FormatDeclaration => ({
  format,
  module: 'views',
  operations: { export: { state: 'covered', fidelity: 2, proofs: [FLOW], detail } },
  limits: [...LIMITS, BY_FORMAT[format]!],
});

/** PDF d'une vue (décision Q-23, demande L-17) : impression intégrée, sans convertisseur. */
const PDF: FormatDeclaration = {
  format: 'pdf',
  module: 'views',
  operations: {
    export: {
      state: 'covered',
      fidelity: 2,
      proofs: ['tests/integration/documents-export-pdf-print.test.ts'],
      detail: 'table d’une vue imprimée en PDF par Project OS (document imprimable de `core/documents/print-html.ts`, port d’impression du processus principal, sans convertisseur) ; plannings importés comme pièce par `documents.exportPlanningPdf`',
    },
  },
  limits: [
    LIMITS[0]!,
    LIMITS[2]!,
    'Mise en page simple : A4 paysage, en-tête de colonnes répété à chaque page, cellules de texte (couleurs et mises en forme de l’écran non reproduites).',
    'Bornes : 20 000 lignes par impression (au-delà, refus expliqué avant l’impression), 32 767 caractères par cellule (raccourcie), document de 20 Mio au plus ; sans imprimeur (essais, assistant hors ligne) : refus expliqué (« non pris en charge », `UNSUPPORTED`).',
    'Le PDF d’un planning importé comme pièce (`documents.exportPlanningPdf`, module Documents) est imprimé de la même façon, sans convertisseur ; il est déclaré sur cette ligne.',
    'Impression réelle prouvée dans l’application construite sous Linux (e2e `documents-export-pdf.spec.ts`) ; non vérifiée sous Windows.',
  ],
};

export const VIEWS_FORMATS: readonly FormatDeclaration[] = [
  exported('xlsx', 'table d’une vue en une feuille (en-tête puis lignes), texte en ligne (`inlineStr`) par les primitives des connecteurs'),
  exported('ods', 'table d’une vue en une feuille ODF (en-tête en gras puis lignes), cellules de texte'),
  exported('csv', 'table d’une vue par l’écrivain CSV commun (séparateur « ; », BOM UTF-8, formules neutralisées)'),
  PDF,
];
