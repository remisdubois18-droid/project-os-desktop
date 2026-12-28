/**
 * Documents et réunions attendus créés d'office (D-767 à D-769), selon le réglage `autoCreate` de la méthode. Trois moments : une étape commence,
 * une réponse ou une décision fait apparaître un élément, ou une personne demande de reprendre ce qui manque (projet neuf compris).
 *
 * - Tout se fait dans la transaction du geste, chaque élément dans un sous-`tx` : un refus n'arrête ni le geste ni les autres, et l'écran le dit.
 * - Un élément qui a déjà existé, même à la corbeille ou annulé, n'est jamais recréé : la personne a choisi. Une fois la corbeille vidée, il n'en
 *   reste aucune trace : il redevient « manquant », mais aucun geste sans rapport ne le ramène (`appeared`).
 * - Projet partagé : l'ordinateur du geste crée, avec les droits de sa personne ; ce qui arrive d'un collègue ne crée rien.
 */
import type { AutoCreationView, PhaseOverview, Project } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { MethodDefinition } from '../../../core/contracts/method';
import { autoCreateProblem, autoFields, type AutoElement } from '../../../core/domain/auto-create';
import { itemRightNote } from '../../../core/domain/project-writable';
import { addWorkdays, isWorkday } from '../../../core/domain/workdays';
import { MEETING_TYPE_SERVICE, type MeetingTypeSetter } from '../../../core/meetings/config';
import { parseJson } from '../../util/json';
import { liveEvent } from '../../workspace/aside-events';
import type { WorkspaceSession } from '../../workspace/session';
import { readCalendarOf } from '../workcal/read';

const NO_MEETING_KIND = 'La méthode n’a pas de sorte d’élément « réunion ».';
const CREATED = 'expected_created';

export class ExpectedItems {
  /** Dernier refus inattendu d'un élément, pour le dire à l'écran jusqu'à la fermeture de l'espace. */
  private readonly failures = new Map<string, string>();

  constructor(private readonly s: WorkspaceSession) {}

  /** Ce qui est prévu d'office maintenant, créé ou non ; à lire avant un geste, pour `appeared`. */
  expected(projectId: string): ReadonlySet<string> {
    return new Set(this.s.phases.autoElements(this.s.projects.get(projectId)).map((e) => e.id));
  }

  /** Après un geste : crée ce qui n'était pas prévu avant lui. Ce qui manquait déjà ne revient pas tout seul. */
  appeared(projectId: string, before: ReadonlySet<string>): void {
    this.create(projectId, before);
  }

  /** Reprise demandée par une personne, ou projet neuf. */
  catchUp(projectId: string): PhaseOverview {
    this.s.tx(() => {
      this.s.projects.assertWritable(this.s.projects.get(projectId));
      this.create(projectId);
    });
    return this.s.phases.overview(projectId);
  }

  create(projectId: string, except: ReadonlySet<string> = new Set()): void {
    const project = this.s.projects.get(projectId);
    const todo = this.neverMade(project).filter((e) => !except.has(e.id));
    if (todo.length === 0) return;
    const def = this.s.projects.methodOf(project);
    let refused = false;
    for (const e of todo) {
      try {
        this.s.tx(() => this.make(project, def, e));
        this.failures.delete(`${projectId}/${e.id}`);
        // Avis de ce seul ordinateur : l'événement du Journal, lui, arrive aussi chez les collègues.
        this.s.notify({ entityKind: 'item', entityId: e.id, projectId, action: 'expected.created' });
      } catch (err) {
        // Le geste de la personne reste ; « Étapes et jalons » garde la ligne et sa raison.
        this.failures.set(`${projectId}/${e.id}`, err instanceof PosError ? err.message : 'La création a échoué.');
        refused = true;
      }
    }
    if (refused) this.s.notify({ entityKind: 'project', entityId: projectId, projectId, action: 'expected.refused' });
  }

  /** Vue de l'écran ; `null` quand la méthode ne prévoit rien d'office. */
  view(project: Project): AutoCreationView | null {
    const model = this.s.methods.model(project.methodKey, project.methodVersion);
    if (![...model.deliverables, ...model.expectedMeetings].some((e) => e.autoCreate)) return null;
    const def = model.definition;
    return {
      missing: this.neverMade(project).map((e) => {
        const refusal = this.refusal(project, def, e);
        return { kind: e.kind, id: e.id, label: e.label, why: refusal ?? this.failures.get(`${project.id}/${e.id}`) ?? null, blocked: refusal !== null };
      }),
      proposedDates: model.expectedMeetings.some((m) => m.autoCreate) ? this.proposedDates(project.id) : [],
    };
  }

  /** La corbeille compte : un élément supprimé a été écarté par une personne. */
  private neverMade(project: Project): AutoElement[] {
    const auto = this.s.phases.autoElements(project);
    if (auto.length === 0) return [];
    const made = new Set(this.s.db.all<{ id: string }>('SELECT DISTINCT method_element AS id FROM items WHERE project_id = ? AND method_element IS NOT NULL', project.id).map((r) => r.id));
    return auto.filter((e) => !made.has(e.id));
  }

  private refusal(project: Project, def: MethodDefinition, e: AutoElement): string | null {
    if (e.typeKey === null) return NO_MEETING_KIND;
    const teamRights = this.s.teamRightsOf?.(this.s, project.id);
    return (teamRights ? itemRightNote({ teamRights }, def, e.typeKey) : null) ?? autoCreateProblem(def, e.typeKey, { title: e.label, date: this.dateOf(project.id, e) });
  }

  private make(project: Project, def: MethodDefinition, e: AutoElement): void {
    const why = this.refusal(project, def, e);
    if (why !== null || e.typeKey === null) throw new PosError('VALIDATION', why ?? NO_MEETING_KIND);
    const fields = autoFields(def, e.typeKey, this.dateOf(project.id, e));
    const item = this.s.items.create({ projectId: project.id, typeKey: e.typeKey, title: e.label, methodElement: e.id, fields });
    if (e.meetingType) this.s.service<MeetingTypeSetter>(MEETING_TYPE_SERVICE, () => () => undefined)(item.id, e.meetingType);
    const proposedDate = Object.values(fields)[0];
    this.s.record({
      projectId: project.id,
      entityKind: 'item',
      entityId: item.id,
      action: CREATED,
      data: { summary: e.kind === 'meeting' ? 'Réunion planifiée d’office par la méthode' : 'Document créé d’office par la méthode', ref: item.ref, ...(typeof proposedDate === 'string' ? { proposedDate } : {}) },
    });
  }

  private dateOf(projectId: string, e: AutoElement): string | null {
    return e.after === undefined ? null : this.workday(projectId, e.after);
  }

  /** Jour de travail de l'équipe, `after` jours après aujourd'hui ; `null` : calendrier illisible, aucune date n'est inventée. */
  private workday(projectId: string, after: number): string | null {
    try {
      const { calendar } = readCalendarOf(this.s.db, null, { projectId });
      const today = this.s.today();
      return after === 0 && !isWorkday(calendar, today) ? addWorkdays(calendar, today, 1) : addWorkdays(calendar, today, after);
    } catch {
      return null;
    }
  }

  private proposedDates(projectId: string): AutoCreationView['proposedDates'] {
    return this.s.db
      .all<{ entity_id: string; data: string }>(`SELECT entity_id, data FROM events WHERE project_id = ? AND entity_kind = 'item' AND action = '${CREATED}' AND ${liveEvent(this.s.db, 'events')} ORDER BY seq`, projectId)
      .flatMap((r) => {
        const { proposedDate: date } = parseJson<{ proposedDate?: unknown }>(r.data, {});
        return typeof date === 'string' ? [{ itemId: r.entity_id, date }] : [];
      });
  }
}
