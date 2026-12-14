/**
 * Module backend « timesheets » — responsable : chantier BAO-4 (temps passés : feuille de temps, prévu contre réalisé, reste à faire ;
 * UC-18). Migrations : identifiants `timesheets.NNNN_nom`. Méthodes d'API : `timesheets.*` (contrat : src/core/contracts/api/timesheets.ts).
 *
 * **Propre au poste** tant que le partage en équipe est en pause (réponse du propriétaire, D-259) : les deux tables ne sont ni
 * répliquées ni dans le fichier d'un projet, aucune méthode n'est captée ni rejouée, et les deux genres d'historique du module
 * (`timesheet`, `timesheet_remaining`) restent sur le poste. Un temps saisi sur un poste ne se voit pas sur un autre.
 */
import { PosError } from '../../../core/contracts/errors';
import type { TimesheetsApi } from '../../../core/contracts/api';
import {
  TIMESHEET_EVENT_KIND,
  TIMESHEET_REMAINING_EVENT_KIND,
  TIMESHEETS_PEOPLE_SERVICE,
  TIMESHEETS_REMAINING_SERVICE,
  TIMESHEETS_VALUED_SERVICE,
  type TimesheetsPeoplePort,
  type TimesheetsValuedSource,
  type WorkloadRemainingSource,
} from '../../../core/timesheets';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { timesheetsMigrations } from './migrations';
import { TimesheetsService, type Caller } from './service';
import { deleteRowsWhere, owned } from '../../util/purge-rows';

const SERVICE = 'timesheets';
/** R-c (m16) : réglage et visas sont propres au poste comme les temps. */
const TABLES = ['timesheets_entries', 'timesheets_remaining', 'timesheets_review_settings', 'timesheets_visas'] as const;

function createTimesheetsHandlers(ctx: ModuleContext): Handlers<keyof TimesheetsApi & string> {
  const svc = () => ctx.requireSession().service(SERVICE, (s) => new TimesheetsService(s));
  /**
   * Les lectures (`week`, `summary`, `reviewSettings`) sont toujours permises au catalogue : le dispatcher sort avant de résoudre le compte. En équipe, ce garde refait ce
   * que toute méthode ordinaire subit (comme `workcal.get`) : sans compte choisi sur ce poste, aucun droit ; le refus d'un compte protégé
   * dont le code a perdu son vérificateur vient du contrôle d'accès lui-même (`callerChecked`). Lu par `access.status`, toujours permise.
   */
  const caller = async (): Promise<Caller> => ({ team: false });
  return {
    'timesheets.week': async (p) => svc().week(p.projectId, p.weekOf, p.personId, await caller()),
    'timesheets.summary': async (p) => svc().summary(p.projectId, await caller()),
    'timesheets.set': async (p) => svc().set(p.projectId, undefined, p.entries, await caller(), p.expectedPersonId),
    'timesheets.setFor': async (p) => svc().set(p.projectId, p.personId, p.entries, await caller()),
    'timesheets.setRemaining': async (p) => svc().setRemaining(p.projectId, p.itemId, p.remaining, await caller()),
    'timesheets.erasePerson': async (p) => svc().erasePerson(p.projectId, p.personId, await caller()),
    // R-c — visa au choix par projet.
    'timesheets.reviewSettings': async (p) => svc().reviewSettings(p.projectId, await caller()),
    'timesheets.setReviewSettings': async (p) => svc().setReviewSettings(p.projectId, p.mode, p.period, await caller()),
    'timesheets.approve': async (p) => svc().decide(p.projectId, p.personId, { start: p.start, end: p.end }, 'approved', null, await caller()),
    'timesheets.refuse': async (p) => svc().decide(p.projectId, p.personId, { start: p.start, end: p.end }, 'refused', p.reason, await caller()),
    'timesheets.unapprove': async (p) => svc().decide(p.projectId, p.personId, { start: p.start, end: p.end }, null, null, await caller()),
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
    }));
    // Étape 2 — lecteur des restes à faire pour la charge du projet (`finance.workload`, recalcul en lecture partielle) : même clé, sans import.
    session.service<WorkloadRemainingSource>(TIMESHEETS_REMAINING_SERVICE, (s) => ({
      forProject: (projectId, reads) => s.service(SERVICE, (x) => new TimesheetsService(x)).remainingForWorkload(projectId, reads),
    }));
    // D-274 — source S1 du réalisé valorisé par élément, pour la valeur acquise (BAO-24 étape 2a) : interne au serveur, aucune méthode d'API.
    session.service<TimesheetsValuedSource>(TIMESHEETS_VALUED_SERVICE, (s) => ({
      forProject: (projectId, options) => s.service(SERVICE, (x) => new TimesheetsService(x)).valuedForEarnedValue(projectId, options),
    }));
  },
  replication: { stationTables: [...TABLES], uncapturedMethods: ['timesheets.*'], stationEventKinds: [TIMESHEET_EVENT_KIND, TIMESHEET_REMAINING_EVENT_KIND] },
};
