/**
 * Module backend « hosting » — responsable : Chantier O — Hébergement du point (vague 7, UC-42, lot C6).
 * Migrations : identifiants `hosting.NNNN_nom`. Méthodes d'API : `hosting.*` (contrat : src/core/contracts/api/hosting.ts).
 * Lance et administre le point de synchronisation du chantier K sans en réécrire le protocole ni le serveur ; jamais
 * d'écriture dans les tables ni les fichiers d'un autre module.
 */
import type { HostingApi } from '../../../core/contracts/api';
import type { Migration } from '../../db/migrations';
import type { BackendModule, Handlers } from '../types';
import { HostingService } from './service';

export { stopAllLocalPoints } from './service';

export const hostingMigrations: Migration[] = [
  {
    id: 'hosting.0001_point_du_poste',
    description: 'Point de synchronisation lancé sur ce poste : dossier, adresse, certificat (table propre au poste ; jamais le jeton d’amorçage, gardé dans le coffre)',
    up(db) {
      db.exec(`
        CREATE TABLE hosting_local_point (
          id TEXT PRIMARY KEY,
          directory TEXT NOT NULL,
          host TEXT NOT NULL,
          port INTEGER,
          tls INTEGER NOT NULL CHECK (tls IN (0, 1)),
          certificate_path TEXT,
          key_path TEXT,
          certificate_sha256 TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL
        );
      `);
    },
  },
];

export const hostingModule: BackendModule = {
  id: 'hosting',
  migrations: hostingMigrations,
  // Tout est propre au poste (NOUVEAU-V7-07, V7-15) : jamais capté, jamais envoyé par `sync.join` ni chargé au point.
  replication: { stationTables: ['hosting_local_point'], uncapturedMethods: ['hosting.*'] },
  createHandlers: (ctx): Handlers<keyof HostingApi & string> => {
    const service = new HostingService(ctx);
    return {
      'hosting.localStatus': () => service.status(),
      'hosting.createLocal': (p) => service.createLocal(p),
      'hosting.startLocal': () => service.startLocal(),
      'hosting.stopLocal': () => service.stopLocal(),
      'hosting.renewBootstrapToken': () => service.renewBootstrapToken(),
      'hosting.forgetLocal': () => service.forgetLocal(),
      'hosting.backupPoint': (p) => service.backupPoint(p),
      'hosting.restorePoint': (p) => service.restorePoint(p),
    };
  },
};
