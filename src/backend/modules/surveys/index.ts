/**
 * Module backend « surveys » — responsable : chantier SONDAGES (D-258 ; UC-22 en partie).
 * Migrations : identifiants `surveys.NNNN_nom`. Méthodes d'API : `survey.*` (contrat : src/core/contracts/api/surveys.ts).
 *
 * Réplication :
 * - `survey_defs` et `survey_responses` (réponses **nominatives**) sont répliquées, de portée projet (colonne `project_id`) : elles
 *   suivent le projet entre les postes et dans le fichier du projet ;
 * - `survey_ballot_answers` et `survey_ballot_counts` (bulletins **anonymes** et leur compteur) sont **propres au poste de l'urne**
 *   et n'en sortent jamais : ni réplication, ni fichier du projet, ni dossier de récupération. Raison (réponse du propriétaire du
 *   2026-11-19, « Non, anonymat total ») : une écriture répliquée porte son compte, son heure et ses paramètres dans le journal de
 *   la synchronisation et dans l'historique ; un bulletin qui voyagerait dirait donc quand, et dans quel ordre, chacun a répondu.
 *   Seule la synthèse figée à la clôture quitte le poste, sur le sondage (`survey.recordClosing`), et les bulletins sont alors
 *   supprimés. `survey.castBallot` est déclarée non captée et écrit hors de l'opération (voir `service.ts`).
 */
import type { SurveysApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { resolveSurveyAccessTarget } from './access';
import { exportResponses, exportResults } from './export';
import { readForm, readSurveyFile, writeFormFile, writeResponseFile } from './files';
import { surveysMigrations } from './migrations';
import { purgeSurveyItemData, purgeSurveys, restoreSurvey, surveysInTrash, SurveyService } from './service';

function createSurveyHandlers(ctx: ModuleContext): Handlers<keyof SurveysApi & string> {
  const svc = () => ctx.requireSession().service('surveys', (s) => new SurveyService(s));
  /**
   * Identifiant de ce poste (nœud inscrit au point ; `null` hors d'une équipe inscrite), lu par la méthode du module `sync`
   * **hors de l'opération en cours** : un appel imbriqué à une méthode du poste rendrait l'opération entière non répliquée
   * (règle du dispatcher). Jamais lu pendant un rejeu : le poste de l'urne vient alors des paramètres de l'opération.
   */
  // V1 sans synchronisation (D-312) : aucun nœud de poste.
  const station = async (): Promise<string | null> => null;
  /**
   * Identifiant de ce poste pendant le rejeu d'une clôture (`survey.recordClosing` n'est jamais appelée autrement) : il sert
   * seulement à reconnaître la clôture que ce poste a lui-même faite (poste de l'urne restauré puis rattrapé). Lecture hors de
   * l'opération ; illisible : `null`, et le compteur local est gardé (choix prudent : rien n'est effacé sans certitude).
   */
  const stationAtReplay = async (): Promise<string | null> => null;
  return {
    'survey.list': (p) => svc().list(p.projectId, p.meetingId),
    'survey.get': async (p) => svc().get(p.id, await station()),
    'survey.results': (p) => svc().results(p.id),
    'survey.responses': (p) => svc().responses(p.surveyId),
    'survey.create': async (p) => svc().create(p, await station()),
    'survey.update': async (p) => svc().update(p, await station()),
    'survey.copy': async (p) => svc().copy(p.id, await station()),
    'survey.open': async (p) => svc().open(p, await station()),
    'survey.close': async (p) => svc().close(p, await station()),
    'survey.remove': (p) => svc().remove(p),
    'survey.answer': (p) => svc().answer(p),
    'survey.removeResponse': (p) => svc().removeResponse(p.id),
    'survey.castBallot': async (p) => svc().castBallot(p, await station()),
    'survey.exportResults': (p) => exportResults(ctx.requireSession(), svc(), p),
    'survey.exportResponses': (p) => exportResponses(ctx.requireSession(), svc(), p),
    'survey.exportForm': (p) => writeFormFile(ctx.requireSession().info.directory, svc().formFile(p.id).text, p),
    'survey.readForm': (p) => readForm(p),
    'survey.writeResponseFile': (p) => writeResponseFile(ctx.app.currentSession?.info.directory ?? null, p),
    'survey.importResponse': (p) => svc().importResponse(p, readSurveyFile(p.filePath)),
    'survey.checkUrn': async (p) => svc().checkUrn(p.id, await station()),
    'survey.recordClosing': async (p) => svc().recordClosing(p, await stationAtReplay()),
  };
}

export const surveysModule: BackendModule = {
  id: 'surveys',
  migrations: surveysMigrations,
  createHandlers: createSurveyHandlers,
  resolveAccessTarget: resolveSurveyAccessTarget,
  // Corbeille commune (DATA-03, D-326) : sondages retirés, restaurés ou supprimés définitivement par le module `trash`.
  trashSources: [{ kind: 'survey', list: surveysInTrash, restore: restoreSurvey, purge: purgeSurveys }],
  purgeItemData: (session, scope) => purgeSurveyItemData(session, scope.projectId, scope.itemIds),
  replication: {
    replicatedTables: ['survey_defs', 'survey_responses'],
    stationTables: ['survey_ballot_answers', 'survey_ballot_counts'],
    uncapturedMethods: ['survey.castBallot', 'survey.checkUrn'],
  },
  tableScopes: {
    survey_defs: { kind: 'project', project: { column: 'project_id' } },
    survey_responses: { kind: 'project', project: { column: 'project_id' } },
  },
};
