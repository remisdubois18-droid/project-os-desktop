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
import type { AssistantFillApi, AssistantSettingsApi, ProvidersApi } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import type { SecretStore } from '../../app/secrets';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, Handlers } from '../types';
import { AskService } from './ask-service';
import { providersMigrations } from './migrations';
import { hasAssistantData } from './service-support';
import { ProviderService } from './service';
import { configureStationModels, localTranscriptionBusy } from './localEngine';
import { cancelModelInstall, downloadModel, importModel, LocalModelError, modelInstallProgress } from './localModel';
import { AnswerStore } from './answers';
import { DataClassStore } from './data-classes';
import { FillService } from './fill';
import { FormulaService } from './formula';
import { deleteRowsWhere, owned } from '../../util/purge-rows';

// Le coffre (vue du module) est passé par le contexte ; la session ne le connaît pas.
const service = (s: WorkspaceSession, secrets: SecretStore, call: ConstructorParameters<typeof ProviderService>[2]) =>
  s.service('providers', (x) => new ProviderService(x, secrets, call));
/** Moteur des questions : même session, registre des envois du service des fournisseurs. */
const askService = (s: WorkspaceSession, secrets: SecretStore, call: NonNullable<ConstructorParameters<typeof ProviderService>[2]>) =>
  s.service('providers.ask', (x) => new AskService(x, service(x, secrets, call).runLedger(), call));
/** Réponses gardées (T6) : relues par le contrôle d'accès à chaque lecture, jamais le service d'un autre module. */
const answerStore = (s: WorkspaceSession, call: NonNullable<ConstructorParameters<typeof ProviderService>[2]>, check: (method: string, params: unknown) => Promise<void>) =>
  s.service('providers.answers', (x) => new AnswerStore(x, call as never, check));

/** Réglage des données envoyées à l'IA et accords par classe (T15) : même session que le moteur des questions. */
const dataClassStore = (s: WorkspaceSession) => s.service('providers.dataClasses', (x) => new DataClassStore(x));

/** Remplissage annulable d'un champ (IA-ANON, étape 3) : même session, **registre des envois du moteur des questions** (jamais le coffre). */
const fillService = (s: WorkspaceSession, ask: AskService, call: NonNullable<ConstructorParameters<typeof ProviderService>[2]>) =>
  s.service('providers.fill', (x) => new FillService(x, ask.ledger, call as never));

/** Formule proposée par l'assistant (IA-ANON, étape 5) : structure seulement, rien n'est écrit. */
const formulaService = (s: WorkspaceSession, ask: AskService, call: NonNullable<ConstructorParameters<typeof ProviderService>[2]>) =>
  s.service('providers.formula', (x) => new FormulaService(x, ask.ledger, call as never));

export const providersModule: BackendModule = {
  id: 'providers',
  /** Suppression définitive (D-326) : traces des remplissages par l'assistant d'un élément effacé. */
  purgeItemData: (session, { itemIds }) => owned(deleteRowsWhere(session.db, 'provider_fills', 'item_id', itemIds)),
  migrations: providersMigrations,
  // Tables **propres au poste** (R-48, lot L0 de K ; M-19 répondue, REP-20261006-1720-M-19 ; choix réversible de M,
  // écrit dans sa fiche) : la clé de chaque connexion est dans le coffre de ce poste, l'adresse vise souvent ce poste
  // (moteur local), l'accord sur les données envoyées est donné ici, et la trace des envois dit ce qui est parti de ce
  // poste. Les réponses gardées (`provider_answers`, T6) sont aussi propres au poste : sans `project_id` ni clé étrangère,
  // reportées entières au réalignement (masquées tant que le projet est absent). Aucune de ces tables n'a de déclencheur « aucune suppression » (retrait générique possible). Aucune méthode
  // du module n'est captée (`providers.*`), comme avant cette déclaration.
  // Tranche T15 : le réglage des données envoyées à l'IA (`provider_data_settings`) et les accords par classe
  // (`provider_data_consents`) sont **propres au poste tant que le réglage n'est pas répliqué** (zone « équipe complète »
  // en pause) ; `assistantSettings.*` n'est donc pas captée. Un poste qui rejoint l'équipe n'a aucune ligne : aucune des
  // trois classes n'y est envoyée (le plus strict). La réplication (table de portée espace, méthode captée) est une
  // demande écrite dans la fiche du chantier AP-T15.
  replication: {
    // IA-ANON : `provider_fills` (marques « rempli par l'assistant », sans valeur) est propre au poste ; `assistantFill.*` n'est pas
    // captée — le remplissage est refusé en espace d'équipe dans cette version (voir `fill.ts`).
    stationTables: ['provider_configs', 'provider_tests', 'provider_verifications', 'provider_runs', 'provider_answers', 'provider_data_settings', 'provider_data_consents', 'provider_fills', 'provider_formula_runs'],
    uncapturedMethods: ['providers.*', 'assistantSettings.*', 'assistantFill.*'],
  },
  // Onglet de projet « Assistants » seulement si un assistant est activé, ou si le projet a déjà des envois.
  hasProjectData: (session, projectId) => hasAssistantData(session, projectId),
  createHandlers: (ctx): Handlers<(keyof ProvidersApi | keyof AssistantSettingsApi | keyof AssistantFillApi) & string> => {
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
    const check = (method: string, params: unknown) => (ctx.app.checkAccess as (m: string, p: unknown) => Promise<void>)(method, params);
    const answers = () => answerStore(ctx.requireSession(), call, check);
    const ask = () => askService(ctx.requireSession(), ctx.secrets, call);
    const dataClasses = () => dataClassStore(ctx.requireSession());
    const fills = () => fillService(ctx.requireSession(), ask(), call);
    const formulas = () => formulaService(ctx.requireSession(), ask(), call);
    /** Compte qui règle et état de l'équipe : poste seul en V1 (D-312). */
    const accessStatus = async () => ({ team: false, accountId: null });
    /** État montré : les connexions ne sont lues que si le compte y a droit (sinon aucun accord n'est listé). */
    const dataClassesState = async () => {
      const { team } = await accessStatus();
      let configs: Awaited<ReturnType<ProviderService['list']>> = [];
      try {
        await check('providers.list', undefined);
        configs = svc().list({});
      } catch (e) {
        // Seul le refus de droit vaut « aucune connexion à montrer » ; toute autre erreur remonte (jamais avalée).
        if (!(e instanceof PosError && e.code === 'FORBIDDEN')) throw e;
        configs = [];
      }
      return dataClasses().state(configs, team);
    };
    return {
      'assistantSettings.dataClasses': () => dataClassesState(),
      'assistantSettings.setDataClasses': async (p) => {
        dataClasses().set(p.classes, (await accessStatus()).accountId);
        return dataClassesState();
      },
      'assistantSettings.acceptDataClasses': async (p) => {
        if (p.consent !== true) throw new PosError('VALIDATION', 'L’accord explicite sur les données envoyées est obligatoire.');
        dataClasses().accept(svc().get(p.configId), p.classes, (await accessStatus()).accountId);
        return dataClassesState();
      },
      'assistantFill.formulaPreview': (p) => formulas().preview(p),
      'assistantFill.formula': (p) => formulas().propose(p),
      'assistantFill.formulaRuns': (p) => formulas().runs(p ?? {}),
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
      'providers.connectClaude': (p) => svc().connectClaude(p),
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
      'providers.askPreview': (p) => ask().askPreview(p),
      'providers.ask': (p) => ask().ask(p),
      'providers.askRuns': (p) => ask().askRuns(p ?? {}),
      'providers.answers': (p) => answers().list(p ?? {}),
      'providers.deleteAnswer': (p) => answers().erase(p.id),
    };
  },
};
