/**
 * Ajouter une rubrique à un projet en cours (D-783) : une version de la méthode est préparée avec l'espace, publiée, et le projet y passe,
 * le tout dans une seule transaction. Le passage lui-même est celui d'un changement de version (`ProjectMigrationService`) : même
 * instantané, même historique, même retour en arrière.
 */
import type { ProjectSpacePlan, ProjectSpacesOverview, SpaceScope } from '../../../core/contracts/api/core';
import type { MigrationRecord, Project } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { MethodDefinition } from '../../../core/contracts/method';
import { withAnalysesTabOnCopy } from '../../../core/analyses/config';
import { typesNoLongerCounted } from '../../../core/domain/cockpit';
import { toFormat2 } from '../../../core/domain/method-convert';
import { ownerNote } from '../../../core/domain/project-writable';
import { bumpMinor, maxSemver } from '../../../core/domain/semver';
import { isProjectTrashed, PROJECT_TRASHED_PHRASE } from '../../../core/domain/project-trash';
import { addSpace, addSpaces, spaceAdditions } from '../../../core/spaces/add';
import { PROJECT_SPACES, type ProjectSpace } from '../../../core/spaces/catalog';
import { isLibraryKey, withoutInspiration } from '../../../core/studio/library';
import type { WorkspaceSession } from '../../workspace/session';
import { requireRev } from './errors';

const METHOD_NAME_MAX = 120;

/** « Méthode simple (Réaménagement) » : le nom du projet est raccourci s'il le faut, jamais celui de la méthode. */
export function copyNameFor(sourceName: string, projectName: string): string {
  // La mention « (inspirée de …) » d'une méthode prête à l'emploi ne passe jamais à une copie (Q-STU-1).
  const methodName = withoutInspiration(sourceName);
  const room = METHOD_NAME_MAX - methodName.length - 3;
  if (room < 8) return methodName;
  const name = projectName.trim();
  return `${methodName} (${name.length > room ? `${name.slice(0, room - 1).trimEnd()}…` : name})`;
}

interface Prepared {
  definition: MethodDefinition;
  labels: string[];
  additions: ReturnType<typeof spaceAdditions>;
}

export class ProjectSpaceService {
  constructor(private readonly s: WorkspaceSession) {}

  private otherProjects(project: Project): number {
    return Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM projects WHERE method_key = ? AND id <> ? AND deleted_at IS NULL', project.methodKey, project.id)?.n ?? 0);
  }

  /**
   * Une nouvelle version n'est offerte que pour une méthode de l'espace, depuis sa dernière version et sans brouillon en cours : publiée
   * au-dessus d'un brouillon, elle empêcherait ce brouillon d'être publié à son tour.
   */
  private scopes(project: Project, others: number): SpaceScope[] {
    const key = project.methodKey;
    if (key.startsWith('builtin.') || isLibraryKey(key)) return ['project'];
    const versions = this.s.methods.list({ includeDrafts: true }).filter((m) => m.key === key);
    if (versions.some((m) => m.status === 'draft') || maxSemver(versions.map((m) => m.version)) !== project.methodVersion) return ['project'];
    return others === 0 ? ['method'] : ['project', 'method'];
  }

  /** Même jugement que l'ajout : un espace que la publication refuserait n'est jamais offert. */
  private refusalOf(def: MethodDefinition, methodKey: string, space: ProjectSpace): string | null {
    const r = addSpace(def, methodKey, space);
    if (!r.definition) return r.refusal;
    const issue = this.s.methods.barIssues(toFormat2(r.definition))[0];
    return issue ? `La méthode ne peut pas recevoir cette rubrique : ${issue.message}` : null;
  }

  overview(projectId: string): ProjectSpacesOverview {
    const project = this.s.projects.get(projectId);
    const def = this.s.projects.methodOf(project);
    const otherProjects = this.otherProjects(project);
    return {
      spaces: PROJECT_SPACES.map((space) => {
        const present = space.isPresent(def, project.methodKey);
        return { id: space.id, label: space.label, purpose: space.purpose, present, refusal: present ? null : this.refusalOf(def, project.methodKey, space) };
      }),
      scopes: this.scopes(project, otherProjects),
      otherProjects,
    };
  }

  private prepare(project: Project, ids: readonly string[], scope: SpaceScope): Prepared {
    const unknown = ids.filter((id) => !PROJECT_SPACES.some((x) => x.id === id));
    if (unknown.length) throw new PosError('VALIDATION', 'Cette rubrique n’existe pas dans cette version de Project OS.', unknown.map((id) => ({ path: 'spaces', message: `Rubrique inconnue : ${id}.` })));
    if (!this.scopes(project, this.otherProjects(project)).includes(scope)) {
      throw new PosError('VALIDATION', 'La méthode a changé depuis : fermez cette fenêtre et rouvrez-la pour voir les choix possibles.');
    }
    const base = this.s.projects.methodOf(project);
    const wanted = PROJECT_SPACES.filter((x) => ids.includes(x.id) && !x.isPresent(base, project.methodKey));
    if (wanted.length === 0) throw new PosError('VALIDATION', 'Le projet a déjà cette rubrique.');
    const added = addSpaces(base, project.methodKey, ids);
    if (!added.definition) throw new PosError('VALIDATION', added.refusal);
    const copy = scope === 'project';
    // Une copie d'une méthode prête à l'emploi garde sa rubrique « Analyses », comme toute copie (BAO-22).
    const kept = copy ? withAnalysesTabOnCopy(added.definition, project.methodKey) : added.definition;
    const definition = toFormat2({ ...kept, name: copy ? copyNameFor(base.name, project.name) : base.name });
    const issues = this.s.methods.barIssues(definition);
    if (issues.length) throw new PosError('VALIDATION', `La méthode ne peut pas recevoir cette rubrique : ${issues[0]!.message}`, issues);
    return { definition, labels: wanted.map((x) => x.label), additions: spaceAdditions(base, added.definition) };
  }

  /** Aperçu : la méthode préparée n'est pas enregistrée. */
  plan(projectId: string, ids: readonly string[], scope: SpaceScope): ProjectSpacePlan {
    const project = this.s.projects.get(projectId);
    const { definition, labels, additions } = this.prepare(project, ids, scope);
    const methodVersion = scope === 'project' ? '1.0.0' : bumpMinor(project.methodVersion);
    const target = { ...definition, version: methodVersion };
    const plan = this.s.projectMigrations.planAgainst(project, target);
    const uncounted = typesNoLongerCounted(this.s.projects.methodOf(project), target).map((t) => `« ${t.pluralLabel} »`);
    if (uncounted.length) {
      plan.impacts = [...(plan.impacts ?? []), `L’avancement du projet ne comptera plus : ${uncounted.join(', ')}. Pour les garder, cochez-leur un usage dans Méthodes.`];
    }
    return { methodName: definition.name, methodVersion, spaces: labels, ...additions, plan };
  }

  add(params: { id: string; rev: number; spaces: readonly string[]; scope: SpaceScope }): { project: Project; migration: MigrationRecord } {
    return this.s.tx(() => {
      const project = this.s.projects.get(params.id);
      requireRev(project.rev, params.rev);
      if (isProjectTrashed(project)) throw new PosError('FORBIDDEN', PROJECT_TRASHED_PHRASE);
      const teamRights = this.s.teamRightsOf?.(this.s, project.id) ?? undefined;
      const note = ownerNote({ teamRights });
      if (note) throw new PosError('FORBIDDEN', note);
      const { definition, labels } = this.prepare(project, params.spaces, params.scope);
      const from = { key: project.methodKey, version: project.methodVersion };
      const draft = this.s.methods.createDraft(params.scope === 'project' ? { from, key: this.s.methods.freeUserKey(definition.name), definition } : { from, definition });
      const published = this.s.methods.publish(draft.key, draft.version, `${labels.length > 1 ? 'Rubriques ajoutées' : 'Rubrique ajoutée'} : ${labels.join(', ')}.`);
      return this.s.projectMigrations.migrate({ id: project.id, rev: params.rev, toVersion: published.version, toKey: published.key });
    });
  }
}
