/**
 * Droits d'un membre dans un projet partagé (D-275, D-276, D-277, repris par D-531) : la Lecture porte sur tout le projet, la Modification et la
 * Suppression se donnent rubrique par rubrique, un profil est un réglage nommé. Chaque droit comprend le précédent.
 */
export const TEAM_RIGHTS = ['read', 'edit', 'delete'] as const;
export type TeamRight = (typeof TEAM_RIGHTS)[number];

/** Ce qu'une case d'un profil peut porter ; une case absente vaut Lecture. */
export const TEAM_CELL_RIGHTS = ['edit', 'delete'] as const;
export type TeamCellRight = (typeof TEAM_CELL_RIGHTS)[number];

/** Les neuf rubriques d'un projet, dans l'ordre d'affichage. */
export const TEAM_RUBRICS = ['pilotage', 'taches', 'risques', 'decisions', 'budget', 'temps', 'reunions', 'documents', 'autres'] as const;
export type TeamRubric = (typeof TEAM_RUBRICS)[number];

export type TeamProfileCells = Readonly<Partial<Record<TeamRubric, TeamCellRight>>>;

export const TEAM_RIGHT_LABELS: Readonly<Record<TeamRight, string>> = { read: 'Lecture', edit: 'Modification', delete: 'Suppression' };

export const TEAM_RUBRIC_LABELS: Readonly<Record<TeamRubric, string>> = {
  pilotage: 'Projet et étapes',
  taches: 'Tâches',
  risques: 'Risques',
  decisions: 'Décisions',
  budget: 'Budget',
  temps: 'Temps',
  reunions: 'Réunions',
  documents: 'Documents',
  autres: 'Autres éléments',
};

export const teamRightAtLeast = (right: TeamRight, wanted: TeamRight): boolean => TEAM_RIGHTS.indexOf(right) >= TEAM_RIGHTS.indexOf(wanted);

/** Droit d'un profil sur une rubrique. */
export const teamProfileRight = (cells: TeamProfileCells, rubric: TeamRubric): TeamRight => cells[rubric] ?? 'read';

const everywhere = (right: TeamCellRight): TeamProfileCells => Object.fromEntries(TEAM_RUBRICS.map((r) => [r, right]));

/** Profils proposés à la création d'une équipe ; ils se changent et se suppriment comme les autres. */
export const TEAM_BASE_PROFILES: readonly { name: string; cells: TeamProfileCells }[] = [
  { name: 'Lecture', cells: {} },
  { name: 'Modification', cells: everywhere('edit') },
  { name: 'Suppression', cells: everywhere('delete') },
];

/** Exemples ajoutés par un geste de l'administrateur, jamais d'office (D-277). */
export const TEAM_EXAMPLE_PROFILES: readonly { name: string; cells: TeamProfileCells }[] = [
  { name: 'Contributeur', cells: { taches: 'edit', risques: 'edit' } },
  { name: 'Contrôleur de budget', cells: { budget: 'edit' } },
];
