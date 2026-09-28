/**
 * Module backend « sync » — responsable : Chantier K — Collaboration (UC-42).
 * Migrations : identifiants `sync.NNNN_nom`. Méthodes d'API : `sync.*` (contrat : src/core/contracts/api/sync.ts).
 * Jeton du poste : coffre du poste `ctx.secrets` (clés `sync/<nom>`), lié à son adresse par `bindSecret`
 * (`src/core/providers/secret-binding.ts`, M) ; jamais dans l'espace. Client HTTP : `boundedFetch` (M).
 */
import type { SyncApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import type { Migration } from '../../db/migrations';
import { HOSTING_PROFILES, SyncService } from './service';

export const syncMigrations: Migration[] = [
  {
    id: 'sync.0001_point',
    description: 'Point de synchronisation de l’équipe : adresse et profil d’hébergement (jamais le jeton, gardé dans le coffre du poste)',
    up(db) {
      db.exec(`
        CREATE TABLE sync_point (
          id TEXT PRIMARY KEY CHECK (id = 'point'),
          url TEXT NOT NULL,
          profile TEXT NOT NULL CHECK (profile IN ('poste', 'serveur-local', 'cloud')),
          allow_insecure INTEGER NOT NULL DEFAULT 0 CHECK (allow_insecure IN (0, 1)),
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
      `);
    },
  },
];

function createSyncHandlers(ctx: ModuleContext): Handlers<keyof SyncApi & string> {
  const svc = () => ctx.requireSession().service('sync', (s) => new SyncService(s, ctx.secrets));
  return {
    'sync.status': () => svc().status(),
    'sync.profiles': () => HOSTING_PROFILES.map((p) => ({ ...p })),
    'sync.configure': (p) => svc().configure(p.url, p.profile, p.allowInsecure ?? false),
    'sync.forget': () => svc().forget(),
    'sync.setToken': (p) => svc().setToken(p.token),
    'sync.clearToken': () => svc().clearToken(),
    'sync.test': () => svc().test(),
  };
}

export const syncModule: BackendModule = {
  id: 'sync',
  migrations: syncMigrations,
  createHandlers: createSyncHandlers,
};
