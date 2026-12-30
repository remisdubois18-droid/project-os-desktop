/**
 * Module backend « timesheets » — responsable : chantier BAO-4 (temps passés : feuille de temps, prévu contre réalisé, reste à faire ;
 * UC-18). Migrations : identifiants `timesheets.NNNN_nom`. Méthodes d'API : `timesheets.*` (contrat : src/core/contracts/api/timesheets.ts).
 *
 * **Hors du fichier d'un projet** (D-259) ; les deux genres d'historique du module (`timesheet`, `timesheet_remaining`) restent sur le poste.
 * Dans une équipe (D-539), temps, reste à faire, réglage et visas d'un projet partagé s'échangent ; la note d'une case jamais.
 */
import { resolveFinanceConfig } from '../../../core/finance/config';
import type { TimesheetsApi } from '../../../core/contracts/api';
import {
  TIMESHEET_EVENT_KIND,
  TIMESHEET_REMAINING_EVENT_KIND,
  TIMESHEETS_NOTE_SERVICE,
  TIMESHEETS_PEOPLE_SERVICE,
  type TimesheetsNotePort,
  TIMESHEETS_REMAINING_SERVICE,
  TIMESHEETS_SPENT_SERVICE,
  TIMESHEETS_VALUED_SERVICE,
  type TimesheetsPeoplePort,
  type TimesheetsSpentSource,
  type TimesheetsValuedSource,
  type WorkloadRemainingSource,
} from '../../../core/timesheets';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { timesheetsMigrations } from './migrations';
import { TimesheetsService } from './service';
import { deleteRowsWhere, owned } from '../../util/purge-rows';

const SERVICE = 'timesheets';
/** R-c (m16) : réglage et visas sont propres au poste comme les temps. */
const TABLES = ['timesheets_entries', 'timesheets_remaining', 'timesheets_review_settings', 'timesheets_visas'] as const;

function createTimesheetsHandlers(ctx: ModuleContext): Handlers<keyof TimesheetsApi & string> {
  const svc = () => ctx.requireSession().service(SERVICE, (s) => new TimesheetsService(s));
  return {
    'timesheets.week': async (p) => svc().week(p.projectId, p.weekOf, p.personId),
    'timesheets.summary': async (p) => svc().summary(p.projectId),
    'timesheets.set': async (p) => svc().set(p.projectId, undefined, p.entries, p.expectedPersonId),
    'timesheets.setFor': async (p) => svc().set(p.projectId, p.personId, p.entries),
    'timesheets.setRemaining': async (p) => svc().setRemaining(p.projectId, p.itemId, p.remaining),
    'timesheets.erasePerson': async (p) => svc().erasePerson(p.projectId, p.personId),
    // R-c — visa au choix par projet.
    'timesheets.reviewSettings': async (p) => svc().reviewSettings(p.projectId),
    'timesheets.setReviewSettings': async (p) => svc().setReviewSettings(p.projectId, p.mode, p.period),
    'timesheets.approve': async (p) => svc().decide(p.projectId, p.personId, { start: p.start, end: p.end }, 'approved', null),
    'timesheets.refuse': async (p) => svc().decide(p.projectId, p.personId, { start: p.start, end: p.end }, 'refused', p.reason),
    'timesheets.unapprove': async (p) => svc().decide(p.projectId, p.personId, { start: p.start, end: p.end }, null, null),
  };
}

export const timesheetsModule: BackendModule = {
  id: 'timesheets',
  /** Suppression définitive (D-326) : temps passés et reste à faire saisis sur un élément effacé. */
  purgeItemData: (session, { itemIds }) => owned(deleteRowsWhere(session.db, 'timesheets_entries', 'item_id', itemIds), deleteRowsWhere(session.db, 'timesheets_remaining', 'item_id', itemIds)),
  migrations: timesheetsMigrations,
  createHandlers: createTimesheetsHandlers,
  /** Port de la liste des personnes : après une fusion confirmée, les temps suivent la personne gardée (clé de service, sans import). */
  onSessionOpen(session) {
    session.service<TimesheetsPeoplePort>(TIMESHEETS_PEOPLE_SERVICE, (s) => ({
      personMerged: (absorbedId, keepId) => s.service(SERVICE, (x) => new TimesheetsService(x)).personMerged(absorbedId, keepId),
      hasTimes: (personId) => s.db.get('SELECT 1 AS x FROM timesheets_entries WHERE person_id = ?', personId) !== undefined,
    }));
    session.service<TimesheetsNotePort>(TIMESHEETS_NOTE_SERVICE, (s) => ({
      unitOf: (projectId) => resolveFinanceConfig(s.projects.methodOf(s.projects.get(projectId))).config?.workload?.unit ?? null,
      look: (projectId, personId, cells) => s.service(SERVICE, (x) => new TimesheetsService(x)).look(projectId, personId, cells),
      note: (projectId, personId, entries) => void s.service(SERVICE, (x) => new TimesheetsService(x)).set(projectId, personId, entries),
    }));
    session.service<TimesheetsSpentSource>(TIMESHEETS_SPENT_SERVICE, (s) => ({
      forProject: (projectId) => {
        const workload = resolveFinanceConfig(s.projects.methodOf(s.projects.get(projectId))).config?.workload;
        if (!workload) return null;
        const byItem = new Map<string, number>();
        let otherUnitEntries = 0;
        // Un élément supprimé, ou d'un type que la méthode ne suit plus, ne compte pas : comme dans l'onglet « Temps ».
        const typeKeys = new Set(workload.types.map((t) => t.typeKey));
        for (const r of s.db.all<{ item_id: string; type_key: string; unit: string; q: number; n: number }>(
          'SELECT t.item_id, i.type_key, t.unit, SUM(t.quantity) AS q, COUNT(*) AS n FROM timesheets_entries t JOIN items i ON i.id = t.item_id WHERE t.project_id = ? AND i.deleted_at IS NULL GROUP BY t.item_id, i.type_key, t.unit',
          projectId,
        )) {
          if (!typeKeys.has(r.type_key)) continue;
          if (r.unit === workload.unit) byItem.set(r.item_id, Number(r.q));
          else otherUnitEntries += Number(r.n);
        }
        return { unit: workload.unit, typeKeys, byItem, otherUnitEntries };
      },
    }));
    // Étape 2 — lecteur des restes à faire pour la charge du projet (`finance.workload`, recalcul en lecture partielle) : même clé, sans import.
    session.service<WorkloadRemainingSource>(TIMESHEETS_REMAINING_SERVICE, (s) => ({
      forProject: (projectId) => s.service(SERVICE, (x) => new TimesheetsService(x)).remainingForWorkload(projectId),
    }));
    // D-274 — source S1 du réalisé valorisé par élément, pour la valeur acquise (BAO-24 étape 2a) : interne au serveur, aucune méthode d'API.
    session.service<TimesheetsValuedSource>(TIMESHEETS_VALUED_SERVICE, (s) => ({
      forProject: (projectId, options) => s.service(SERVICE, (x) => new TimesheetsService(x)).valuedForEarnedValue(projectId, options),
    }));
  },
  replication: { stationTables: [...TABLES], stationEventKinds: [TIMESHEET_EVENT_KIND, TIMESHEET_REMAINING_EVENT_KIND] },
};
