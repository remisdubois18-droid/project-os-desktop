/**
 * Module backend « hosting » — responsable : Chantier O — Hébergement du point (vague 7, UC-42, lot C6).
 * Migrations : identifiants `hosting.NNNN_nom`. Méthodes d'API : `hosting.*` (contrat : src/core/contracts/api/hosting.ts).
 * Lance et administre le point de synchronisation du chantier K sans en réécrire le protocole ni le serveur ; jamais
 * d'écriture dans les tables ni les fichiers d'un autre module.
 */
import type { HostingApi } from '../../../core/contracts/api';
import type { Migration } from '../../db/migrations';
import type { BackendModule, Handlers } from '../types';
import { attachHostingBackupScheduler } from './backup-schedule';
import { HostingService } from './service';

export { hostingBackupTick, stopAllLocalPoints } from './service';
export { attachHostingBackupScheduler, runHostingBackupTick } from './backup-schedule';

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
  {
    // Lot L6-c (arbitrage REP-20261008-1700-O-L6.md) : additive seulement ; hosting.0001 reste figée.
    id: 'hosting.0002_sauvegarde_planifiee',
    description: 'Sauvegarde planifiée du point (tick interne du module, jamais de tâche planifiée du système) : échéance, dernière tentative, dernière archive et dernier échec ; propre au poste',
    up(db) {
      db.exec(`
        ALTER TABLE hosting_local_point ADD COLUMN backup_due_at TEXT;
        ALTER TABLE hosting_local_point ADD COLUMN backup_attempt_at TEXT;
        ALTER TABLE hosting_local_point ADD COLUMN backup_last_at TEXT;
        ALTER TABLE hosting_local_point ADD COLUMN backup_last_path TEXT;
        ALTER TABLE hosting_local_point ADD COLUMN backup_last_sha256 TEXT;
        ALTER TABLE hosting_local_point ADD COLUMN backup_last_error TEXT;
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
    // Sauvegarde planifiée du point (L6-c) : échéances vérifiées pendant que l'application est ouverte.
    attachHostingBackupScheduler(ctx.app);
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
