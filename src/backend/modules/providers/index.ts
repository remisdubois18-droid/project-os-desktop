/**
 * Module backend « providers » — responsable : session de domaine AP (UC-40, UC-41), depuis le 2026-10-20 ; restent au
 * chantier M (O-19, CH-104) `localEngine.ts`, `core/providers/{localStt,transcription}.ts` et tout le chemin
 * `providers.transcribe` (UC-31, moteurs local et externe). Une tranche à la fois (registre, ordre de passage des
 * fichiers partagés). Migrations : identifiants `providers.NNNN_nom`. Méthodes d'API : `providers.*` (contrat :
 * src/core/contracts/api/providers.ts). Secrets : vue du coffre du poste `ctx.secrets`, clés `providers/<connexion>`,
 * passée au seul `ProviderService` (essai `providers-secret-confinement`). Catalogue des fournisseurs, connexions
 * (désactivées par défaut), test de connexion, activation après accord sur les données envoyées, assistant « Réunion —
 * actions » qui ne crée que des propositions (D-08). Assistants « Projet » et « Administration » (UC-41, tranche T0 de
 * la fiche `assistants-projet-admin` v8) : trois gestionnaires branchés sur le moteur des questions (`ask-service.ts`,
 * bouchon `UNSUPPORTED` jusqu'à T1 et T2), qui passe par le registre des envois de `ProviderService` (`runLedger()`).
 */
import type { ProvidersApi } from '../../../core/contracts/api';
import type { SecretStore } from '../../app/secrets';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, Handlers } from '../types';
import { AskService } from './ask-service';
import { providersMigrations } from './migrations';
import { hasAssistantData, ProviderService } from './service';

// Le coffre (vue du module) est passé par le contexte ; la session ne le connaît pas.
const service = (s: WorkspaceSession, secrets: SecretStore, call: ConstructorParameters<typeof ProviderService>[2]) =>
  s.service('providers', (x) => new ProviderService(x, secrets, call));
/** Moteur des questions : même session, registre des envois du service des fournisseurs. */
const askService = (s: WorkspaceSession, secrets: SecretStore, call: NonNullable<ConstructorParameters<typeof ProviderService>[2]>) =>
  s.service('providers.ask', (x) => new AskService(x, service(x, secrets, call).runLedger(), call));

export const providersModule: BackendModule = {
  id: 'providers',
  migrations: providersMigrations,
  // Tables **propres au poste** (R-48, lot L0 de K ; M-19 répondue, REP-20261006-1720-M-19 ; choix réversible de M,
  // écrit dans sa fiche) : la clé de chaque connexion est dans le coffre de ce poste, l'adresse vise souvent ce poste
  // (moteur local), l'accord sur les données envoyées est donné ici, et la trace des envois dit ce qui est parti de ce
  // poste. Aucune de ces tables n'a de déclencheur « aucune suppression » (retrait générique possible). Aucune méthode
  // du module n'est captée (`providers.*`), comme avant cette déclaration.
  replication: {
    stationTables: ['provider_configs', 'provider_tests', 'provider_runs'],
    uncapturedMethods: ['providers.*'],
  },
  // Onglet de projet « Assistants » seulement si un assistant est activé, ou si le projet a déjà des envois.
  hasProjectData: (session, projectId) => hasAssistantData(session, projectId),
  createHandlers: (ctx): Handlers<keyof ProvidersApi & string> => {
    // Appels imbriqués par le dispatcher (contrôles compris) : jamais le service d'un autre module (D2-6, D2-7).
    const call: NonNullable<ConstructorParameters<typeof ProviderService>[2]> = (method, params) => (ctx.app.call as (m: string, p: unknown) => Promise<never>)(method, params);
    const svc = () => service(ctx.requireSession(), ctx.secrets, call);
    const ask = () => askService(ctx.requireSession(), ctx.secrets, call);
    return {
      'providers.catalog': () => svc().catalog(),
      'providers.list': (p) => svc().list(p ?? {}),
      'providers.get': (p) => svc().get(p.id),
      'providers.create': (p) => svc().create(p),
      'providers.update': (p) => svc().update(p),
      'providers.archive': (p) => svc().archive(p),
      'providers.setKey': (p) => svc().setKey(p),
      'providers.clearKey': (p) => svc().clearKey(p),
      'providers.test': (p) => svc().test(p.id),
      'providers.enable': (p) => svc().enable(p),
      'providers.disable': (p) => svc().disable(p),
      'providers.preview': (p) => svc().preview(p),
      'providers.run': (p) => svc().run(p),
      'providers.runs': (p) => svc().runs(p ?? {}),
      'providers.transcribe': (p) => svc().transcribe(p),
      'providers.askPreview': (p) => ask().askPreview(p),
      'providers.ask': (p) => ask().ask(p),
      'providers.askRuns': (p) => ask().askRuns(p ?? {}),
    };
  },
};
