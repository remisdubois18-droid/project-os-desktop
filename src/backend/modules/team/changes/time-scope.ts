/**
 * Temps et affectations d'un projet partagé (D-539). Ils voyagent dans leur propre portée, `time`, fermée avec sa propre clé : elle s'ouvre, se suit et
 * s'arrête avec celle du projet, sans jamais s'y mêler. Une ligne de temps ne se rattache à sa fiche que par son identifiant : les heures d'une fiche pas
 * encore reçue, ou d'une personne retirée de la liste, restent.
 */
import type { TeamProjectScope, TeamScope } from '../../../../core/contracts/team';
import type { ProjectPath } from '../../types';

const OF_PROJECT: readonly ProjectPath[] = [{ column: 'project_id' }];
/** Tables de cette portée. Un module les déclare propres au poste : elles n'entrent jamais dans un fichier de projet. */
export const TIME_TABLES: Readonly<Record<string, readonly ProjectPath[]>> = {
  people_cited: OF_PROJECT,
  resources_assignments: OF_PROJECT,
  sealed_keys: OF_PROJECT,
  sealed_notes: OF_PROJECT,
  sealed_rates: OF_PROJECT,
  timesheets_entries: OF_PROJECT,
  timesheets_remaining: OF_PROJECT,
  timesheets_review_settings: OF_PROJECT,
  timesheets_visas: OF_PROJECT,
};

export const timeScopeOf = ({ id, by }: TeamProjectScope): TeamScope => ({ kind: 'time', id, by });
/** Projet d'une portée, qu'elle porte son contenu ou ses temps ; `null` : la portée de l'équipe. */
export const projectOf = (scope: TeamScope): string | null => ('id' in scope ? scope.id : null);
/** Clé de la portée qui dit ce qui est effacé : celle du projet, pour ses temps aussi. */
export const erasuresOf = (scope: string): string => scope.replace(/^time\./, 'project.');
export const timeKeyOf = (scope: string): string => scope.replace(/^project\./, 'time.');
