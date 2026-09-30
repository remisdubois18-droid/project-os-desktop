/**
 * Formats traités par l'import d'un projet déjà commencé (UC-06, module Imports, coordination), déclarés avec le type
 * publié par le chantier L (`core/formats/types.ts`, écart EC-45). Branché dans la liste agrégée
 * (`core/formats/declarations.ts`, chantier L ; relance 2 de sa mission 1).
 *
 * « Importer » = créer ou mettre à jour des objets du projet à partir des lignes, après aperçu confirmé ; « Prévisualiser »
 * = aperçu des lignes converties, des correspondances proposées et des erreurs, sans écriture. Chaque case couverte est
 * prouvée par `tests/integration/imports.test.ts` (marque `formats:<format>:<opération>` dans le titre du test).
 * Les autres formats de l'inventaire attendus de ce module (planification de projet, bases de données, contacts) ne
 * sont pas pris en charge : ils restent « à faire » dans la matrice.
 */
import type { FormatDeclaration } from '../formats/types';

const PROOF = 'tests/integration/imports.test.ts';

export const IMPORTS_FORMATS: readonly FormatDeclaration[] = [
  {
    format: 'csv',
    module: 'imports',
    operations: {
      import: { state: 'covered', fidelity: 2, proofs: [PROOF], detail: 'Une ligne = un objet : champs associés aux colonnes, provenance tracée, lignes en erreur jamais importées, lot annulable.' },
      preview: { state: 'covered', fidelity: 1, proofs: [PROOF], detail: 'Aperçu sans écriture : encodage et séparateur détectés, correspondances proposées, erreurs par ligne.' },
    },
    limits: ['Une seule table par fichier ; UTF-16 lu avec marque d’ordre des octets (« Texte Unicode ») ou sans marque quand le motif est net ; octets nuls ambigus : fichier refusé (enregistrer en CSV UTF-8).'],
  },
  {
    format: 'xlsx',
    module: 'imports',
    operations: {
      import: { state: 'covered', fidelity: 2, proofs: [PROOF], detail: 'Feuille choisie ; dates, nombres et booléens convertis ; erreurs de formule signalées.' },
      preview: { state: 'covered', fidelity: 1, proofs: [PROOF], detail: 'Aperçu sans écriture de la feuille choisie, avec les mêmes contrôles que le CSV.' },
    },
    limits: ['Valeurs enregistrées seulement (formules jamais recalculées) ; cellules fusionnées : valeur de la première cellule ; un tableau par feuille.'],
  },
];
