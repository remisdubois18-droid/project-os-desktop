/**
 * Formats traités par le journal de l'espace (UC-37, module Sauvegarde, coordination), déclarés avec le type publié
 * par le chantier L (`core/formats/types.ts`, écart EC-45). Branchement dans la liste agrégée
 * (`core/formats/declarations.ts`, chantier L) : demandé au chantier L. Preuve : `tests/integration/audit.test.ts`
 * (marque `formats:csv:export` dans le titre du test).
 */
import type { FormatDeclaration } from '../formats/types';

export const AUDIT_FORMATS: readonly FormatDeclaration[] = [
  {
    format: 'csv',
    module: 'audit',
    operations: {
      export: {
        state: 'covered',
        fidelity: 2,
        proofs: ['tests/integration/audit.test.ts'],
        detail: 'Événements filtrés du journal, une ligne par événement (UTF-8 avec BOM, séparateur « ; »), libellés lisibles.',
      },
    },
  },
];
