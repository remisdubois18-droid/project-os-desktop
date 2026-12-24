/**
 * Projets d'une méthode (D-598, UC-07, UC-14) : qui l'utilise, dans quelle version, et ce qui empêche un passage groupé à une version
 * plus récente. Un projet passe avec les autres seulement si le plan ne demande aucun choix ; sinon il s'examine dans le projet.
 */
import type { MethodVersionSummary, MigrationPlan, MigrationStop, Project } from '../contracts/entities';
import { TRAIT_LABELS } from '../domain/method-model';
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

/** Modèles à revoir : le service rend aussi ceux dont tout tient, que la publication compte. */
export const brokenTemplates = <T extends { issues: readonly unknown[] }>(impact: readonly T[]): T[] => impact.filter((t) => t.issues.length > 0);

/** Ce qu'il faut examiner dans le projet avant de changer de version ; vide : le projet peut passer avec les autres. */
export function moveObstacles(plan: MigrationPlan): string[] {
  const left = plan.leftBehind?.length ?? 0;
  return [
    ...plan.blocking.map(withoutDot),
    // Une nouveauté à trancher est déjà dite par `blocking` ; tranchée d'avance, elle s'examine quand même.
    ...(left > 0 && plan.blocking.length === 0 ? [`${plural(left, 'nouveauté', 'nouveautés')} de la méthode à trancher`] : []),
    ...(plan.stateMappings.length > 0 ? [`${plural(plan.stateMappings.length, 'statut', 'statuts')} à remplacer`] : []),
    ...(plan.dataLoss.length > 0 ? [`${plural(plan.dataLoss.length, 'valeur serait retirée', 'valeurs seraient retirées')}`] : []),
    ...(plan.ruleViolations.length > 0 ? [`${plural(plan.ruleViolations.length, 'élément ne respecterait pas', 'éléments ne respecteraient pas')} un contrôle`] : []),
    ...plan.lostTraits.filter((t) => t.itemCount > 0).map((t) => `« ${t.label} » perdrait l’usage « ${TRAIT_LABELS[t.trait]} » (${plural(t.itemCount, 'élément', 'éléments')})`),
    ...(plan.toVerify ?? []).map(withoutDot),
  ];
}

/** Un automatisme ou un tableau que la nouvelle version arrête, en une phrase. */
export function stopWords(s: MigrationStop): string {
  const why = `${s.why.charAt(0).toLocaleLowerCase('fr')}${s.why.slice(1)}`;
  return s.kind === 'flow' ? `L’automatisme « ${s.name} » n’agira plus : ${why}` : `Le tableau « ${s.name} » ne pourra plus servir : ${why}`;
}

/** Ce qu'un projet prêt à passer verra changer, sans rien avoir à choisir : à lire avant de le passer avec les autres. */
export function moveNotes(plan: MigrationPlan): string[] {
  return [
    ...(plan.impacts ?? []).map(withoutDot),
    ...(plan.stops ?? []).map((s) => withoutDot(stopWords(s))),
    ...plan.fields.flatMap((f) => {
      if (f.affectedItems === 0) return [];
      const where = f.typeKey === null ? 'la fiche projet' : plural(f.affectedItems, 'élément', 'éléments');
      if (f.change === 'became_required' || f.change === 'added') return [`« ${f.label} » à compléter dans ${where}`];
      if (f.change === 'became_computed' || f.change === 'formula_changed') return [`« ${f.label} » sera calculé dans ${where}`];
      return [];
    }),
  ];
}

const withoutDot = (t: string): string => t.trim().replace(/\.$/, '');

export type MoveOutcome = { ok: true } | { ok: false; reason: string };

/**
 * Passage groupé : un projet après l'autre, relu juste avant. Une modification faite entre-temps ne fait pas échouer le passage ; un
 * nouveau choix à faire l'arrête pour ce projet. Un échec n'arrête jamais les suivants.
 */
export async function moveTogether(
  ids: readonly string[],
  api: { rev: (id: string) => Promise<number>; plan: (id: string) => Promise<MigrationPlan>; migrate: (id: string, rev: number) => Promise<unknown>; reason: (e: unknown) => string },
  onOutcome: (id: string, outcome: MoveOutcome) => void,
): Promise<void> {
  for (const id of ids) {
    let outcome: MoveOutcome;
    try {
      const rev = await api.rev(id);
      const reasons = moveObstacles(await api.plan(id));
      if (reasons.length > 0) outcome = { ok: false, reason: `le projet a changé : ${reasons.join(' ; ')}` };
      else {
        await api.migrate(id, rev);
        outcome = { ok: true };
      }
    } catch (e) {
      outcome = { ok: false, reason: withoutDot(api.reason(e)) };
    }
    onOutcome(id, outcome);
  }
}
