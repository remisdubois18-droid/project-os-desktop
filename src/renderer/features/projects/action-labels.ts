/**
 * Libellés des actions de l'historique (écran « Journal », UC-37) : table unique du noyau (`core/journal/action-labels.ts`,
 * EC-59), reprise ici pour les modules d'interface qui l'importaient déjà depuis `projects` (frontières d'architecture).
 */
export { ACTION_LABELS, KIND_ACTION_LABELS, MODULE_ACTION_LABELS, UNKNOWN_ACTION_LABEL, flowNameOf, journalActionText, journalEventText } from '../../../core/journal/action-labels';
