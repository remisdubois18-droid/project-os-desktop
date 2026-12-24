/**
 * Projets d'une méthode (D-598, UC-07, UC-14) : qui l'utilise, dans quelle version, et ce qui empêche un passage groupé à une version
 * plus récente. Un projet passe avec les autres seulement si le plan ne demande aucun choix ; sinon il s'examine dans le projet.
 */
import type { MethodVersionSummary, MigrationPlan, Project } from '../contracts/entities';
import { compareSemver } from '../domain/semver';
import { plural } from '../domain/text';

export type ProjectRef = Pick<Project, 'id' | 'name' | 'code' | 'status' | 'methodKey' | 'methodVersion' | 'rev'>;

/** Dernière version publiée de la méthode ; `null` : aucune. */
export function latestPublished(methods: readonly Pick<MethodVersionSummary, 'key' | 'version' | 'status'>[], key: string): string | null {
  return methods.filter((m) => m.key === key && m.status === 'published').map((m) => m.version).sort(compareSemver).pop() ?? null;
}

export interface MethodUse<P extends ProjectRef = ProjectRef> {
  project: P;
  /** Version publiée plus récente que celle du projet ; `null` : à jour, ou projet clôturé ou archivé. */
  newer: string | null;
}

/** Projets de la méthode : ceux qu'une version attend d'abord, puis par nom. */
export function methodUses<P extends ProjectRef>(projects: readonly P[], key: string, latest: string | null): MethodUse<P>[] {
  return projects
    .filter((p) => p.methodKey === key)
    .map((project) => ({ project, newer: project.status === 'active' && latest && compareSemver(latest, project.methodVersion) > 0 ? latest : null }))
    .sort((a, b) => Number(b.newer !== null) - Number(a.newer !== null) || a.project.name.localeCompare(b.project.name, 'fr'));
}

/** Ce qu'il faut examiner dans le projet avant de changer de version ; vide : le projet peut passer avec les autres. */
export function moveObstacles(plan: MigrationPlan): string[] {
  const left = plan.leftBehind?.length ?? 0;
  const lines = [
    ...(left > 0 ? [`${plural(left, 'nouveauté', 'nouveautés')} de la méthode à trancher`] : []),
    ...(plan.stateMappings.length > 0 ? [`${plural(plan.stateMappings.length, 'statut', 'statuts')} à remplacer`] : []),
    ...(plan.dataLoss.length > 0 ? [`${plural(plan.dataLoss.length, 'valeur serait retirée', 'valeurs seraient retirées')}`] : []),
    ...(plan.ruleViolations.length > 0 ? [`${plural(plan.ruleViolations.length, 'élément ne respecterait pas', 'éléments ne respecteraient pas')} un contrôle`] : []),
    ...(plan.toVerify ?? []),
  ];
  // Un blocage déjà dit par une ligne ci-dessus n'est pas répété ; les autres sont dits tels quels.
  return lines.length > 0 ? lines : [...plan.blocking];
}
