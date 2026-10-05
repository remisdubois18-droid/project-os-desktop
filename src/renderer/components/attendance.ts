/**
 * Libellés de présence d'un participant de réunion, source unique de l'interface : écran de la réunion (module
 * Réunions) et fiche de la réunion (écran du projet, R3 du chantier U), qui ne peuvent pas s'importer l'un l'autre.
 */
export const ATTENDANCE_LABELS = {
  unknown: 'Non renseignée',
  present: 'Présent',
  excused: 'Excusé',
  absent: 'Absent',
} as const;
