/**
 * Module backend « providers » — responsable : session de domaine AP (UC-40, UC-41), depuis le 2026-10-20 ; restent au
 * chantier M (O-19, CH-104) `localEngine.ts`, `core/providers/{localStt,transcription}.ts` et tout le chemin
 * `providers.transcribe` (UC-31, moteurs local et externe). Une tranche à la fois (registre, ordre de passage des
 * fichiers partagés). Migrations : identifiants `providers.NNNN_nom`. Méthodes d'API : `providers.*` (contrat :
 * src/core/contracts/api/providers.ts). Secrets : vue du coffre du poste `ctx.secrets`, clés `providers/<connexion>`,
 * passée au seul `ProviderService` (essai `providers-secret-confinement`). Catalogue des fournisseurs, connexions
 * (désactivées par défaut), test de connexion, activation après accord sur les données envoyées, assistant « Réunion —
 * actions » qui ne crée que des propositions (D-08). Assistants « Projet » et « Administration » (UC-41, fiche
 * `assistants-projet-admin`) : trois gestionnaires branchés sur le moteur des questions (`ask-service.ts`), qui passe par
 * le registre des envois de `ProviderService` (`runLedger()`).
 */
import { totalmem } from 'node:os';
import type { AssistantFillApi, AssistantProposeApi, AssistantReadingApi, AssistantSettingsApi, ProvidersApi } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import type { SecretStore } from '../../app/secrets';
import { aiTextsOf } from '../../workspace/ai-mark';
import { filledAiTexts } from './ai-texts';
import { keptContentsOf } from '../../workspace/kept-contents';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { AskService } from './ask-service';
import { providersMigrations } from './migrations';
import { hasAssistantData } from './service-support';
import { ProviderService } from './service';
import { configureStationModels, localTranscriptionBusy } from './localEngine';
import { dictate } from './dictate';
import { cancelModelInstall, downloadModel, importModel, LocalModelError, modelInstallProgress } from './localModel';
import { providerUsage } from './usage';
import { AnswerStore } from './answers';
import { purgeItemAnswers, purgeProjectAnswers } from './answers-purge';
import { DataClassStore } from './data-classes';
import { FillService } from './fill';
import { FormulaService } from './formula';
import { ProposeService } from './propose';
import { aiRulesState, setAiRules } from './project-rules';
import { purgeProjectReading, ReadingService } from './reading/service';
import { AppProposals } from './reading/app-proposals';
import { deleteRowsWhere, owned } from '../../util/purge-rows';

// Le coffre (vue du module) est passé par le contexte ; la session ne le connaît pas.
const service = (s: WorkspaceSession, secrets: SecretStore, call: ConstructorParameters<typeof ProviderService>[2]) =>
  s.service('providers', (x) => new ProviderService(x, secrets, call));
/** Moteur des questions : même session, registre des envois du service des fournisseurs. */
const askService = (s: WorkspaceSession, secrets: SecretStore, call: NonNullable<ConstructorParameters<typeof ProviderService>[2]>) =>
  s.service('providers.ask', (x) => new AskService(x, service(x, secrets, call).runLedger(), call));
/** Réponses gardées (T6). */
const answerStore = (s: WorkspaceSession, call: NonNullable<ConstructorParameters<typeof ProviderService>[2]>) =>
  s.service('providers.answers', (x) => new AnswerStore(x, call as never));

/** Réglage des données envoyées à l'IA et accords par classe (T15) : même session que le moteur des questions. */
const dataClassStore = (s: WorkspaceSession) => s.service('providers.dataClasses', (x) => new DataClassStore(x));

/** Remplissage annulable d'un champ (IA-ANON, étape 3) : même session, **registre des envois du moteur des questions** (jamais le coffre). */
const fillService = (s: WorkspaceSession, ask: AskService, call: NonNullable<ConstructorParameters<typeof ProviderService>[2]>) =>
  s.service('providers.fill', (x) => new FillService(x, ask.ledger, call as never));

/** Formule proposée par l'assistant (IA-ANON, étape 5) : structure seulement, rien n'est écrit. */
const formulaService = (s: WorkspaceSession, ask: AskService, call: NonNullable<ConstructorParameters<typeof ProviderService>[2]>) =>
  s.service('providers.formula', (x) => new FormulaService(x, ask.ledger, call as never));

/** Plan de projet, schéma ou méthode proposés à partir d'un besoin décrit (D-719) : rien n'est écrit. */
const proposeService = (s: WorkspaceSession, ask: AskService, call: NonNullable<ConstructorParameters<typeof ProviderService>[2]>) =>
  s.service('providers.propose', (x) => new ProposeService(x, ask.ledger, call as never));

/** Propositions déposées par ces applications, gardées sur ce poste (D-1141). */
const appProposals = (s: WorkspaceSession) => s.service('providers.appProposals', (x) => new AppProposals(x));

/** Lecture par l'application Claude ou ChatGPT du poste (D-740) : `dispose()` ferme son adresse avec la session. */
const readingService = (s: WorkspaceSession, ctx: ModuleContext) =>
  s.service('providers.reading', (x) => new ReadingService(x, ctx.app, appProposals(x), (method, params) => (ctx.app.call as (m: string, p: unknown) => Promise<unknown>)(method, params)));

export const providersModule: BackendModule = {
  id: 'providers',
  /** Suppression définitive (D-326, D-655) : traces des remplissages d'un élément effacé, et réponses gardées qui le citent. */
  purgeItemData: (session, { projectId, itemIds }) => {
    purgeItemAnswers(session, projectId, itemIds);
    // Une demande de lien part aussi avec l'élément à relier (D-1355).
    for (const id of itemIds) session.db.run("DELETE FROM provider_reading_proposals WHERE json_extract(proposal, '$.payload.link.toId') = ?", id);
    return owned(deleteRowsWhere(session.db, 'provider_fills', 'item_id', itemIds), deleteRowsWhere(session.db, 'provider_reading_proposals', 'item_id', itemIds));
  },
  purgeProjectData: (session, projectId) => purgeProjectAnswers(session, projectId) + purgeProjectReading(session, projectId),
  onSessionOpen: (session) => aiTextsOf(session).add('providers.fills', () => filledAiTexts(session)),
  onWorkspaceReady: (session, ctx) => {
    session.proposals.waiting = appProposals(session);
    // Une adresse prise par un autre programme ne gêne pas l'ouverture : l'écran le dit.
    void readingService(session, ctx).settle().catch(() => undefined);
  },
  migrations: providersMigrations,
  // Tables propres au poste : la clé d'une connexion est dans le coffre de ce poste, son adresse vise souvent ce poste, et
  // les accords comme les traces disent ce qui part d'ici. Elles n'entrent donc jamais dans le fichier d'un projet.
  replication: {
    stationTables: ['provider_configs', 'provider_tests', 'provider_verifications', 'provider_runs', 'provider_answers', 'provider_data_settings', 'provider_data_consents', 'provider_fills', 'provider_formula_runs', 'provider_reading_access', 'provider_reading_log', 'provider_reading_proposals'],
    // Les règles de l'IA d'un projet le suivent : l'interdiction vaut chez chaque membre de l'équipe (D-1010).
    replicatedTables: ['provider_project_rules'],
  },
  tableScopes: { provider_project_rules: { kind: 'project', project: { column: 'project_id' } } },
  // Onglet de projet « Assistants » seulement si un assistant est activé, ou si le projet a déjà des envois.
  hasProjectData: (session, projectId) => hasAssistantData(session, projectId),
  createHandlers: (ctx): Handlers<(keyof ProvidersApi | keyof AssistantSettingsApi | keyof AssistantFillApi | keyof AssistantProposeApi | keyof AssistantReadingApi) & string> => {
    // Appels imbriqués par le dispatcher (contrôles compris) : jamais le service d'un autre module (D2-6, D2-7).
    const call: NonNullable<ConstructorParameters<typeof ProviderService>[2]> = (method, params) => (ctx.app.call as (m: string, p: unknown) => Promise<never>)(method, params);
    const svc = () => service(ctx.requireSession(), ctx.secrets, call);
    // Modèle de transcription rangé sur le poste (D-334) : dossier des réglages du poste, jamais l'espace.
    // (Lu à l'appel : un contexte d'essai sans options d'application crée aussi ses gestionnaires.)
    const settingsDir = (): string => {
      const dir = ctx.app.opts.settingsDir;
      configureStationModels(dir);
      return dir;
    };
    if (ctx.app.opts?.settingsDir) configureStationModels(ctx.app.opts.settingsDir);
    /** Erreur lisible de l'installation du modèle (annulation : `CANCELLED`). */
    const notWhileTranscribing = (): void => {
      if (localTranscriptionBusy()) throw new PosError('CONFLICT', 'Une transcription est en cours sur ce poste : le modèle s’installe une fois qu’elle est finie.', { kind: 'busy' });
    };
    const modelError = (e: unknown): never => {
      if (e instanceof LocalModelError) throw new PosError(e.kind === 'cancelled' ? 'CANCELLED' : 'CONFLICT', e.message, { kind: e.kind });
      throw e;
    };
    const answers = () => answerStore(ctx.requireSession(), call);
    const ask = () => askService(ctx.requireSession(), ctx.secrets, call);
    const dataClasses = () => dataClassStore(ctx.requireSession());
    const fills = () => fillService(ctx.requireSession(), ask(), call);
    const formulas = () => formulaService(ctx.requireSession(), ask(), call);
    const proposals = () => proposeService(ctx.requireSession(), ask(), call);
    const reading = () => readingService(ctx.requireSession(), ctx);
    const dataClassesState = () => dataClasses().state(svc().list({}));
    return {
      'assistantSettings.dataClasses': () => dataClassesState(),
      'assistantSettings.setDataClasses': (p) => {
        dataClasses().set(p.classes);
        return dataClassesState();
      },
      'assistantSettings.acceptDataClasses': (p) => {
        if (p.consent !== true) throw new PosError('VALIDATION', 'L’accord explicite sur les données envoyées est obligatoire.');
        dataClasses().accept(svc().get(p.configId), p.classes);
        return dataClassesState();
      },
      'assistantSettings.projectRules': (p) => aiRulesState(ctx.requireSession(), p.projectId),
      'assistantSettings.setProjectRules': (p) => setAiRules(ctx.requireSession(), p),
      'assistantFill.formulaPreview': (p) => formulas().preview(p),
      'assistantFill.formula': (p) => formulas().propose(p),
      'assistantFill.formulaRuns': (p) => formulas().runs(p ?? {}),
      'assistantPropose.preview': (p) => proposals().preview(p),
      'assistantPropose.propose': (p) => proposals().propose(p),
      'assistantPropose.cancel': (p) => proposals().cancel(p),
      'assistantPropose.runs': () => proposals().runs(),
      'assistantReading.state': () => reading().state(),
      'assistantReading.open': (p) => reading().open(p),
      'assistantReading.change': (p) => reading().change(p),
      'assistantReading.newCode': () => reading().newCode(),
      'assistantReading.saveClaudeFile': (p) => reading().saveClaudeFile(p),
      'assistantReading.connectChatGpt': () => reading().connectChatGpt(),
      'assistantReading.chatGptText': () => reading().chatGptText(),
      'assistantReading.close': (p) => reading().close(p.app),
      'assistantReading.reads': () => reading().reads(),
      'assistantFill.preview': (p) => fills().preview(p),
      'assistantFill.fill': (p) => fills().fill(p),
      'assistantFill.marks': (p) => fills().marks(p),
      'assistantFill.undo': (p) => fills().undo(p),
      'providers.catalog': () => svc().catalog(),
      'providers.list': (p) => svc().list(p ?? {}),
      'providers.localEngine': () => svc().localEngine(),
      'providers.localModelDownload': async () => {
        ctx.requireSession();
        notWhileTranscribing();
        await downloadModel(settingsDir()).catch(modelError);
        return svc().localEngine();
      },
      'providers.localModelImport': async (p) => {
        ctx.requireSession();
        notWhileTranscribing();
        await importModel(settingsDir(), p.directory).catch(modelError);
        return svc().localEngine();
      },
      'providers.localModelProgress': () => modelInstallProgress(),
      'providers.localModelCancel': () => ({ cancelled: cancelModelInstall() }),
      'providers.get': (p) => svc().get(p.id),
      'providers.create': (p) => svc().create(p),
      'providers.update': (p) => svc().update(p),
      'providers.archive': (p) => svc().archive(p),
      'providers.setKey': (p) => svc().setKey(p),
      'providers.connectKey': (p) => svc().connectKey(p),
      'providers.chooseModel': (p) => svc().chooseModel(p),
      'providers.connectChatGpt': () => svc().connectChatGpt(),
      'providers.cancelChatGpt': (p) => svc().cancelChatGpt(p),
      'providers.connectClaudeCode': (p) => svc().connectClaudeCode(p),
      'providers.clearKey': (p) => svc().clearKey(p),
      'providers.test': (p) => svc().test(p.id),
      'providers.verify': (p) => svc().verify(p.id),
      'providers.enable': (p) => svc().enable(p),
      'providers.disable': (p) => svc().disable(p),
      'providers.preview': (p) => svc().preview(p),
      'providers.run': (p) => svc().run(p),
      'providers.runs': (p) => svc().runs(p ?? {}),
      'providers.transcribe': (p) => svc().transcribe(p),
      'providers.dictate': (p) => dictate(p.wav, keptContentsOf(ctx.requireSession().db)!.privateDir()),
      'providers.askPreview': (p) => ask().askPreview(p),
      'providers.ask': (p) => ask().ask(p),
      'providers.askPartial': (p) => ask().askPartial(p),
      'providers.cancelAsk': (p) => ask().cancelAsk(p),
      'providers.measure': (p) => ask().measure(p),
      'providers.stationMemory': () => ({ gigabytes: Math.round(totalmem() / 1024 ** 3) }),
      'providers.usage': () => providerUsage(ctx.requireSession()),
      'providers.askRuns': (p) => ask().askRuns(p ?? {}),
      'providers.answers': (p) => answers().list(p ?? {}),
      'providers.deleteAnswer': (p) => answers().erase(p.id),
    };
  },
};
