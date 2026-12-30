/** Gestionnaires `connectors.google*` et `connectors.storage*` (D-587), inscrits par `connectors/index.ts`. */
import type { ConnectorsGoogleResults } from '../../../../core/contracts/api/connectors-google';
import type { Handlers, ModuleContext } from '../../types';
import { ports } from '../microsoft/handlers';
import { recordConnectorById } from '../places';
import { STORAGE_ENTITY, StorageService } from '../storage/service';
import { GOOGLE_ENTITY, googleAccounts } from './account';
import { googleAgenda, googleCalendars } from './agenda';

/** Vie des comptes : ne quitte pas le poste (`replication.stationEventKinds`). Un dépôt reste dans l'historique du projet. */
export const GOOGLE_STATION_EVENT_KINDS: readonly string[] = [GOOGLE_ENTITY, STORAGE_ENTITY];

export function googleHandlers(ctx: ModuleContext): Handlers<keyof ConnectorsGoogleResults> {
  const { document, browser } = ports(ctx);
  const google = () => googleAccounts(ctx.requireSession(), ctx.secrets);
  const storage = () => ctx.requireSession().service('connectors.storage', (s) => new StorageService(s, ctx.secrets));
  return {
    'connectors.googleAccounts': (p) => google().list(p ?? {}),
    'connectors.googleCreate': (p) => google().create(p),
    'connectors.googleSetSecret': (p) => google().setSecret(p),
    'connectors.googleArchive': (p) => google().archive(p),
    'connectors.googleConnect': (p) => google().connect(p, browser ?? null),
    'connectors.googleDisconnect': (p) => google().disconnect(p),
    'connectors.googleTest': (p) => google().test(p.id),
    'connectors.googleCalendars': (p) => googleCalendars(ctx.requireSession(), ctx.secrets, p.id),
    'connectors.googleAgenda': async (p) => {
      const r = await googleAgenda(ctx.requireSession(), ctx.secrets, p);
      recordConnectorById(ctx.app.settings, ctx.requireSession(), r.connectionId);
      return r;
    },
    'connectors.storageAccounts': (p) => storage().accounts(p ?? {}),
    'connectors.storageCreate': (p) => storage().create(p),
    'connectors.storageSetSecret': (p) => storage().setSecret(p),
    'connectors.storageArchive': (p) => storage().archive(p),
    'connectors.storageTest': (p) => storage().test(p.id),
    'connectors.storagePlaces': (p) => storage().places(p),
    'connectors.storageBrowse': (p) => storage().browse(p),
    'connectors.storageDepositPreview': (p) => storage().depositPreview(p, document),
    'connectors.storageDepositSend': (p) => storage().depositSend(p, document),
    'connectors.storageFetch': (p) => storage().fetchFile(p),
  };
}
