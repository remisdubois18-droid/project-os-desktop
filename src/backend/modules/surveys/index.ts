/**
 * Module backend « surveys » — responsable : chantier SONDAGES (D-258 ; UC-22 en partie).
 * Migrations : identifiants `surveys.NNNN_nom`. Méthodes d'API : `survey.*` (contrat : src/core/contracts/api/surveys.ts).
 *
 * Réplication :
 * - `survey_defs` et `survey_responses` (réponses **nominatives**) sont répliquées, de portée projet (colonne `project_id`) : elles
 *   suivent le projet entre les postes et dans le fichier du projet ;
 * - `survey_ballot_answers` et `survey_ballot_counts` (bulletins **anonymes** et leur compteur) sont **propres au poste de l'urne**
 *   et n'en sortent jamais : ni réplication, ni fichier du projet, ni dossier de récupération. Raison (réponse du propriétaire du
 *   2026-11-19, « Non, anonymat total ») : une écriture répliquée porte son auteur, son heure et ses paramètres dans le journal de
 *   la synchronisation et dans l'historique ; un bulletin qui voyagerait dirait donc quand, et dans quel ordre, chacun a répondu.
 *   Seule la synthèse figée à la clôture est gardée, sur le sondage, et les bulletins sont alors supprimés. `survey.castBallot` écrit hors de l'opération (voir `service.ts`).
 */
import type { SurveysApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { exportResponses, exportResults } from './export';
import { readReceivedResponse } from '../../util/form-files/read';
import { readForm, writeFormFile, writeResponseFile } from './files';
import { surveysMigrations } from './migrations';
import { dropClosedBallots, purgeProjectBallots, purgeSurveyItemData, purgeSurveys, restoreSurvey, surveysInTrash, SurveyService } from './service';

function createSurveyHandlers(ctx: ModuleContext): Handlers<keyof SurveysApi & string> {
  const svc = () => ctx.requireSession().service('surveys', (s) => new SurveyService(s));
  return {
    'survey.list': (p) => svc().list(p.projectId, p.meetingId),
    'survey.get': (p) => svc().get(p.id),
    'survey.results': (p) => svc().results(p.id),
    'survey.responses': (p) => svc().responses(p.surveyId),
    'survey.create': (p) => svc().create(p),
    'survey.update': (p) => svc().update(p),
    'survey.copy': (p) => svc().copy(p.id),
    'survey.open': (p) => svc().open(p),
    'survey.close': (p) => svc().close(p),
    'survey.remove': (p) => svc().remove(p),
    'survey.answer': (p) => svc().answer(p),
    'survey.removeResponse': (p) => svc().removeResponse(p.id),
    'survey.castBallot': (p) => svc().castBallot(p),
    'survey.exportResults': (p) => exportResults(ctx.requireSession(), svc(), p),
    'survey.exportResponses': (p) => exportResponses(ctx.requireSession(), svc(), p),
    'survey.exportForm': (p) => writeFormFile(ctx.requireSession().info.directory, svc().formFile(p.id), p),
    'survey.readForm': (p) => readForm(p),
    'survey.writeResponseFile': (p) => writeResponseFile(ctx.app.currentSession?.info.directory ?? null, p),
    'survey.importResponse': (p) => svc().importResponse(p, readReceivedResponse(p.filePath)),
    'survey.checkUrn': (p) => svc().checkUrn(p.id),
  };
}

export const surveysModule: BackendModule = {
  id: 'surveys',
  migrations: surveysMigrations,
  createHandlers: createSurveyHandlers,
  // Sondage de cette urne clos par un autre poste : la clôture arrive par l'échange de l'équipe ou par le fichier du projet.
  onSessionOpen: (session) => {
    dropClosedBallots(session);
    session.onChange(() => dropClosedBallots(session));
  },
  // Corbeille commune (DATA-03, D-326) : sondages retirés, restaurés ou supprimés définitivement par le module `trash`.
  trashSources: [{ kind: 'survey', list: surveysInTrash, restore: restoreSurvey, purge: purgeSurveys }],
  purgeItemData: (session, scope) => purgeSurveyItemData(session, scope.projectId, scope.itemIds),
  purgeProjectData: purgeProjectBallots,
  replication: {
    replicatedTables: ['survey_defs', 'survey_responses'],
    stationTables: ['survey_ballot_answers', 'survey_ballot_counts'],
  },
  tableScopes: {
    survey_defs: { kind: 'project', project: { column: 'project_id' } },
    survey_responses: { kind: 'project', project: { column: 'project_id' } },
  },
};
