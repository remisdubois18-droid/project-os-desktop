/**
 * Formats déclarés par le module Documents (chantier L). Chaque adaptateur du module
 * (`src/backend/modules/documents/*.ts`) référence ses déclarations ; le test de la matrice vérifie la
 * correspondance dans les deux sens et l'existence des preuves.
 */
import type { FormatDeclaration } from './types';

const BENCH = 'tests/unit/formats-bench.test.ts';
const DOCX_FLOW = 'tests/integration/documents.test.ts';
const ODF_FLOW = 'tests/integration/formats-odf.test.ts';
const DOTX_FLOW = 'tests/integration/formats-dotx.test.ts';

const PREVIEW_LIMIT = 'Aperçu : texte des paragraphes du corps (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).';
const OPENING = 'Ouverture réelle dans Word et LibreOffice non vérifiée (recette Windows).';
/** Limites connues des métadonnées identifiantes (revue du moment C de la relance 3, R3-L-2 et R3-L-3 ; préexistantes). */
const METADATA_LIMITS = [
  'Métadonnées : seules les parties dont le nom finit par `.xml` sont lues (une partie XML nommée autrement, ex. `docProps/core.dat` ou `manifest.rdf`, n’est ni lue ni signalée).',
  'Métadonnées reconnues par le préfixe usuel de l’élément (`dc:`, `meta:`, `cp:`), pas par l’espace de noms : un producteur qui emploie un autre préfixe peut laisser une métadonnée dans la copie.',
];

function wordProcessing(format: string, flow: string, generated: string, limits: string[], managed = false): FormatDeclaration {
  return {
    format,
    module: 'documents',
    operations: {
      import: {
        state: 'covered',
        fidelity: 3,
        proofs: [BENCH, flow],
        detail: `modèle : copie conservée à l’identique, emplacements, contenu actif, métadonnées identifiantes, aide à la relecture${managed ? ' ; document géré (import, nouvelle version, recherche du texte)' : ''}`,
      },
      preview: { state: 'covered', fidelity: 1, proofs: [BENCH, flow], detail: 'texte des paragraphes du rendu (données d’exemple ou du projet)' },
      generate: {
        state: 'covered',
        fidelity: 3,
        proofs: [BENCH, flow],
        detail: `emplacements remplis, tout le reste repris à l’identique après normalisation XML ; produit un ${generated}`,
      },
      export: { state: 'covered', fidelity: 3, proofs: [BENCH, flow], detail: 'copie d’un modèle, métadonnées identifiantes retirées au choix (seules parties modifiées)' },
    },
    limits,
  };
}

export const DOCUMENTS_FORMATS: readonly FormatDeclaration[] = [
  wordProcessing('docx', DOCX_FLOW, 'document .docx', [PREVIEW_LIMIT, ...METADATA_LIMITS, OPENING], true),
  wordProcessing('dotx', DOTX_FLOW, 'document .docx (type du paquet converti)', [PREVIEW_LIMIT, ...METADATA_LIMITS, OPENING]),
  wordProcessing('odt', ODF_FLOW, 'document .odt', [
    PREVIEW_LIMIT,
    'Emplacements générés repérés par des signets ODF (`pos:…`) : leur conservation après modification dans LibreOffice ou Word reste à vérifier en recette.',
    ...METADATA_LIMITS,
    OPENING,
  ], true),
  wordProcessing('ott', ODF_FLOW, 'document .odt (type du paquet converti)', [PREVIEW_LIMIT, ...METADATA_LIMITS, OPENING]),
];
