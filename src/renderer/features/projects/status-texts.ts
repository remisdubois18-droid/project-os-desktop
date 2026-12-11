/**
 * Libellés du changement de statut communs à la fiche (`ItemEditor.tsx`, volet « Statut ») et au tableau Kanban (`KanbanTransitionDialog.tsx`,
 * tranche l3-6, D-293 Q28) : une seule source pour le commentaire exigé et l'exception justifiée (N5 de la relance 1). Les deux
 * enchaînements (fiche et tableau) restent distincts ; seuls les mots sont partagés.
 */

export const DEROGATE_BUTTON = 'Exception justifiée…';
export const commentLabel = (optionLabel: string): string => `Commentaire pour « ${optionLabel} »`;
export const derogationLabel = (optionLabel: string): string => `Motif de l’exception justifiée (« ${optionLabel} »)`;
export const DEROGATION_HINT = 'L’exception justifiée et les conditions non remplies seront tracées dans l’historique.';
export const SUBMIT_COMMENT = 'Confirmer';
export const SUBMIT_DEROGATION = 'Passer avec une exception justifiée';
