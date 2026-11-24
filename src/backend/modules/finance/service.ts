/**
 * Service du module Finance : calculs à la lecture (budget, charge) et capacités des ressources, seule donnée
 * propre au module. Chaque écriture est atomique et tracée dans l'historique du projet.
 */
import type { BudgetSummary, FinanceConfigState, ResourceCapacity, WorkloadPeriodKind, WorkloadSummary } from '../../../core/contracts/api/finance';
import { computeWorkload, formatAmount, resolveFinanceConfig, splitCapacities } from '../../../core/finance';
import { projectBudget } from '../../../core/finance/project-budget';
import { NO_PEOPLE_SOURCE, PEOPLE_DIRECTORY_SERVICE, type PeopleDirectorySource } from '../../../core/people';
import { NO_ASSIGNMENTS_SOURCE, RESOURCE_ASSIGNMENTS_SERVICE, type ResourceAssignmentsSource } from '../../../core/resources';
import { NO_REMAINING_SOURCE, TIMESHEETS_REMAINING_SERVICE, type WorkloadRemainingSource } from '../../../core/timesheets';
import { PosError } from '../../../core/contracts/errors';
import { noteUnrecordedWrite } from '../../../core/sync';
import type { WorkspaceSession } from '../../workspace/session';
import { readCalendars } from '../workcal/read';

interface CapacityRow {
  project_id: string;
  resource: string;
  capacity: number;
  unit: string | null;
  period: WorkloadPeriodKind | null;
  updated_at: string;
  updated_by: string;
}

/** « j par semaine », « h par mois » ; « par période » sans unité ni période connues (texte précédé d'une espace). */
const perText = (u: string | null, p: WorkloadPeriodKind | null) => (u !== null && p !== null ? ` ${u} par ${p === 'week' ? 'semaine' : 'mois'}` : ' par période');

const toCapacity = (r: CapacityRow): ResourceCapacity => ({
  projectId: r.project_id,
  resource: r.resource,
  capacity: r.capacity,
  unit: r.unit,
  period: r.period,
  updatedAt: r.updated_at,
  updatedBy: r.updated_by,
});

export class FinanceService {
  constructor(private readonly s: WorkspaceSession) {}

  private methodOf(projectId: string) {
    const project = this.s.projects.get(projectId);
    return { project, def: this.s.projects.methodOf(project) };
  }

  config(projectId: string): FinanceConfigState {
    return resolveFinanceConfig(this.methodOf(projectId).def);
  }

  budget(projectId: string): BudgetSummary {
    const { project, def } = this.methodOf(projectId);
    // Recette d'appel partagée avec le filtre d'accès (COORD-FUITES-D268, relance 4, m5).
    return projectBudget(def, this.s.items.list({ projectId }), project.fields);
  }

  workload(projectId: string): WorkloadSummary {
    const { def } = this.methodOf(projectId);
    const state = resolveFinanceConfig(def);
    // Écart EC-26 : une capacité saisie dans une autre unité ou pour une autre période n'est ni appliquée ni convertie.
    const { applied, ignored } = splitCapacities(state.config?.workload, this.capacities(projectId));
    // RES-PERS : la liste des personnes (lue par le serveur) regroupe les alias sous leur personne ; sans liste, rien ne change.
    const people = this.s.service<PeopleDirectorySource>(PEOPLE_DIRECTORY_SERVICE, () => NO_PEOPLE_SOURCE).directory();
    // BAO-5 : affectations à plusieurs personnes (lues par le serveur, par la clé du module `resources`) ; sans module ou sans affectation, rien ne change.
    // COORD-FUITES-D268, fuite 3 : seulement si le compte de l'appel lit « Budget et charge » des ressources (`resources.project`, à blanc) ; sinon aucune — ni nom ni part.
    const assignments = this.s.service<ResourceAssignmentsSource>(RESOURCE_ASSIGNMENTS_SERVICE, () => NO_ASSIGNMENTS_SOURCE).forProjectIfReadable(projectId);
    // BAO-4 : restes à faire connus (lus par le serveur, par la clé du module `timesheets`) — un élément qui a des temps ou un reste réestimé compte pour son reste ; sans module, rien ne change.
    const remaining = this.s.service<WorkloadRemainingSource>(TIMESHEETS_REMAINING_SERVICE, () => NO_REMAINING_SOURCE).forProject(projectId);
    return { ...computeWorkload(def, state, this.s.items.list({ projectId }), applied, this.workDays(projectId), people, assignments, remaining), ignoredCapacities: ignored };
  }

  /**
   * Jours de travail de la charge (CAL-g, D-170) : **lus par le serveur** (`workcal/read.ts`), jamais envoyés par l'écran (contrat strict). Illisibles (échec de
   * lecture) : jours du calendrier (`null`), dits à l'écran. Lire n'écrit rien.
   */
  private workDays(projectId: string) {
    try {
      // CAL-i (D-177) : un projet tenu par un prêt se compte avec les jours portés (« Marie compte alors comme Paul ») ; copie illisible : l'appel lève,
      // donc `null` (jours du calendrier, dits à l'écran), jamais un repli sur les jours de l'emprunteur.
      return { calendars: readCalendars(this.s.db, { projectId }), asOf: this.s.now().slice(0, 10) };
    } catch {
      return null;
    }
  }

  capacities(projectId: string): ResourceCapacity[] {
    this.s.projects.get(projectId);
    return this.s.db
      .all<CapacityRow>('SELECT * FROM finance_capacities WHERE project_id = ? ORDER BY resource', projectId)
      .map(toCapacity);
  }

  /**
   * Capacité d'une ressource dans le projet, dans l'unité et la période de la méthode du projet (EC-26) ; `null` la
   * retire. Écriture captée telle quelle en équipe (tranche T6 de la fiche `sync-documents`).
   *
   * Unité et période (`entered`, paramètres facultatifs du contrat, quatrième tour de T6) :
   * - saisie directe, ou rejeu au point : celles de la méthode du projet, seules admises ; une autre valeur fournie est
   *   refusée (`VALIDATION`, rien n'est écrit) — jamais une capacité enregistrée dans une autre unité ni convertie ;
   * - rejeu sur un poste d'une opération **reçue du point** (`replaySource === 'received'`) : celles que le point a
   *   appliquées et figées dans l'opération qu'il distribue (relecture du troisième tour, défaut majeur, sondes Z2, Z2b
   *   et Z2c). Le poste qui avait migré la méthode du projet avant de recevoir la saisie (migration envoyée après elle)
   *   y relisait sinon la nouvelle unité : 5 « j » saisis devenus 5 « h » chez lui seul, sans conflit ni divergence
   *   présentée. Figée, la saisie reste 5 j partout, ignorée dans la charge sous la méthode migrée (écart EC-26 visible
   *   sur chaque poste, comme toute capacité saisie avant une migration) ; une nouvelle saisie l'arbitre.
   *
   * Même capacité, même unité et même période que la ligne existante (défaut R6 de la relecture du tour 2) : aucune
   * valeur n'est changée et rien n'est inscrit à l'historique (comme avant), mais la ligne est réécrite avec l'heure et
   * l'auteur **de cette saisie** (`session.now()`, `session.actor`, comme toute écriture ; au rejeu, ceux de l'opération),
   * ce qui la fait capter en équipe : une nouvelle saisie de la valeur affichée sur ce poste (restée après un refus
   * « droit retiré », par exemple) part au point, qui peut en avoir une autre. L'écriture, sans événement, est déclarée à
   * la synchronisation (`noteUnrecordedWrite` : capacité visée, valeurs, résumé neutre). Le point refuse sans conflit une
   * telle saisie quand un autre poste a écrit sur la même capacité depuis la lecture de l'auteur (relecture du troisième
   * tour, sondes Z3 et Z3b ; défaut C10) ; toute écriture appliquée pose l'heure et l'auteur de son opération, et chaque
   * poste rejoue les opérations du point dans son ordre : heure et auteur de la dernière saisie appliquée par le point,
   * partout (« le plus récent des deux », du tour précédent, ne valait que pour une suite d'écritures égales).
   *
   * Mode individuel (décision du troisième tour, option la plus prudente faisable) : l'écran garde « Enregistrer »
   * inactif sur une valeur inchangée ; une nouvelle saisie identique **par l'API** y change encore l'heure et l'auteur de
   * la dernière saisie (rien à l'historique, rien au journal). Ne rien changer en mode individuel seulement demanderait
   * à ce module de lire le mode de l'espace (table du contrôle d'accès, autre responsable) : limite écrite, non faite.
   *
   * Changements de l'événement (relecture du tour 2, défaut R7) : capacité, **unité et période** (avant, après). Une
   * méthode migrée sur un autre poste entre la saisie et son rejeu au point y donnerait une autre unité : le point compare
   * les valeurs écrites par son rejeu à celles de l'auteur (`analyzeEntityWrite`) et refuse alors par un conflit présenté.
   */
  setCapacity(projectId: string, resource: string, capacity: number | null, entered: { unit?: string | null | undefined; period?: WorkloadPeriodKind | null | undefined } = {}): ResourceCapacity[] {
    const name = resource.trim();
    this.s.tx(() => {
      const project = this.s.projects.get(projectId);
      this.s.projects.assertWritable(project);
      // Unité et période de la saisie, celles de la méthode du projet (EC-26).
      const workload = resolveFinanceConfig(this.s.projects.methodOf(project)).config?.workload;
      let unit = workload?.unit ?? null;
      let period = workload?.period ?? null;
      const info = this.s.callInfo();
      if (info.replayed && info.replaySource === 'received') {
        // Opération reçue du point : unité et période qu'il a appliquées (figées dans l'opération), jamais relues ici.
        if (entered.unit !== undefined) unit = entered.unit;
        if (entered.period !== undefined) period = entered.period;
      } else if (capacity !== null && ((entered.unit !== undefined && entered.unit !== unit) || (entered.period !== undefined && entered.period !== period))) {
        const asked = perText(entered.unit === undefined ? unit : entered.unit, entered.period === undefined ? period : entered.period);
        throw new PosError('VALIDATION', `Capacité de ${name} saisie en${asked}, mais la méthode du projet compte la charge en${perText(unit, period)} : rien n’est enregistré (une capacité n’est jamais enregistrée dans une autre unité que celle de la méthode, ni convertie).`);
      }
      const before = this.s.db.get<CapacityRow>('SELECT * FROM finance_capacities WHERE project_id = ? AND resource = ?', projectId, name);
      if (capacity === null) {
        if (!before) return;
        this.s.db.run('DELETE FROM finance_capacities WHERE project_id = ? AND resource = ?', projectId, name);
      } else if (before?.capacity === capacity && before.unit === unit && before.period === period) {
        // Même valeur : rien de changé ni d'inscrit à l'historique ; heure et auteur de cette saisie, ligne réécrite (captée).
        this.s.db.run('UPDATE finance_capacities SET updated_at = ?, updated_by = ? WHERE project_id = ? AND resource = ?', this.s.now(), this.s.actor.name, projectId, name);
        // Entité écrite sans événement, déclarée à la synchronisation : dernière instruction de la transaction, jamais
        // suivie d'une erreur qui l'annulerait. Résumé neutre : lu aussi par le point, où la saisie peut avoir changé la
        // valeur sur le poste de son auteur (sonde Z4 de la relecture du troisième tour).
        noteUnrecordedWrite(this.s, {
          entityKind: 'finance_capacity',
          entityId: `${projectId}:${name}`,
          projectId,
          changes: [
            { key: 'capacity', before: capacity, after: capacity },
            { key: 'unit', before: unit, after: unit },
            { key: 'period', before: period, after: period },
          ],
          summary: `Capacité de ${name} : ${formatAmount(capacity)}${perText(unit, period)}`,
          operationId: info.operationId,
        });
        return;
      } else {
        this.s.db.run(
          `INSERT INTO finance_capacities (project_id, resource, capacity, unit, period, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (project_id, resource) DO UPDATE SET capacity = excluded.capacity, unit = excluded.unit, period = excluded.period,
             updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
          projectId,
          name,
          capacity,
          unit,
          period,
          this.s.now(),
          this.s.actor.name,
        );
      }
      const summary =
        capacity === null
          ? `Capacité de ${name} retirée`
          : `Capacité de ${name} : ${formatAmount(capacity)}${perText(unit, period)}${before ? ` (au lieu de ${formatAmount(before.capacity)}${perText(before.unit, before.period)})` : ''}`;
      this.s.record({
        projectId,
        entityKind: 'finance_capacity',
        entityId: `${projectId}:${name}`,
        action: 'finance.capacity_set',
        // Unité et période dans les changements (R7) : le sens de la capacité, comparé au point à celui de l'auteur.
        changes: [
          { field: 'capacity', before: before?.capacity ?? null, after: capacity },
          { field: 'unit', before: before?.unit ?? null, after: capacity === null ? null : unit },
          { field: 'period', before: before?.period ?? null, after: capacity === null ? null : period },
        ],
        data: { ref: 'Capacité', title: name, summary, resource: name, unit: capacity === null ? null : unit, period: capacity === null ? null : period },
      });
    });
    return this.capacities(projectId);
  }
}
