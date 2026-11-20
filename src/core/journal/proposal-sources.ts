/**
 * Origine d'une proposition (`sourceKind`), telle qu'affichée (fiche d'un objet, tableau de bord, onglet des propositions)
 * et écrite dans l'export du tableau de bord (BAO-16, Demande BAO-16-R5). Table unique, déplacée telle quelle de
 * `src/renderer/features/projects/history-text.ts`, qui la réexporte pour ses appelants. Une origine absente de la table
 * est écrite telle quelle (règle de l'écran).
 */
export const PROPOSAL_SOURCE_LABELS: Record<string, string> = {
  meeting: 'réunion',
  import: 'import',
  ai: 'assistant',
  connector: 'connecteur',
  extension: 'extension',
};
