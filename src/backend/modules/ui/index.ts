/**
 * Module backend « ui » — responsable : Chantier U — Ergonomie (décisions R-50, R-51 ; étude `docs/ergonomie/ADR-U1.md`).
 * Migrations : identifiants `ui.NNNN_nom`. Méthodes d'API : `ui.*` (contrat : src/core/contracts/api/ui.ts).
 * Préférences d'interface rattachées au compte, stockées dans l'espace ; jamais d'écriture dans les tables ni les
 * fichiers d'un autre module. **Déclaration limitée** (MC73-UA-1, choix réversible de la coordination) : tables propres
 * au poste (`ui_station_preferences`, `ui_meta`, vidées à `sync.join`) et aucune méthode captée ; **aucune table
 * répliquée** tant que K n'a pas donné son accord écrit sur l'ADR-U1 §4.1 à §5 (MC71-UC-4) : préférences et modèles
 * d'équipe ne sont donc pas encore synchronisés entre postes.
 */
import type { UiApi } from '../../../core/contracts/api';
import type { Migration } from '../../db/migrations';
import type { BackendModule, Handlers } from '../types';
import { UiService } from './service';

export const uiMigrations: Migration[] = [
  {
    id: 'ui.0001_preferences',
    description: 'Préférences d’interface par compte, modèles d’équipe, faits du module, préférences gardées sur le poste (ADR-U1 v3 §3.3)',
    up(db) {
      db.exec(`
        CREATE TABLE ui_preferences (
          account_key TEXT NOT NULL,
          scope TEXT NOT NULL,
          data TEXT NOT NULL,
          rev INTEGER NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (account_key, scope)
        );
        CREATE TABLE ui_team_templates (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          data TEXT NOT NULL,
          rev INTEGER NOT NULL,
          published_by TEXT NOT NULL,
          published_by_name TEXT NOT NULL,
          published_at TEXT NOT NULL,
          retired_at TEXT,
          retired_reason TEXT
        );
        -- Propre au poste (MC72-U-2) : chaque poste écrit sa propre heure d'installation ; jamais répliquée.
        CREATE TABLE ui_meta (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );
        CREATE TABLE ui_station_preferences (
          account_key TEXT NOT NULL,
          scope TEXT NOT NULL,
          data TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (account_key, scope)
        );
      `);
      // Un fait, jamais une décision (MC71-UC-5) : l'heure d'installation du module ; le code en déduit le défaut.
      db.run("INSERT INTO ui_meta (key, value) VALUES ('installed_at', ?)", new Date().toISOString());
    },
  },
];

export const uiModule: BackendModule = {
  id: 'ui',
  migrations: uiMigrations,
  replication: { stationTables: ['ui_station_preferences', 'ui_meta'], uncapturedMethods: ['ui.*'] },
  // CORR-UI-PORTEE (D-114) : les préférences d'un compte ne sont servies qu'à ce compte ; la ligne `local` à personne.
  tableScopes: { ui_preferences: { kind: 'account', column: 'account_key', noAccountValues: ['local'] } },
  createHandlers: (ctx): Handlers<keyof UiApi & string> => {
    const svc = () => new UiService(ctx);
    return {
      'ui.getPreferences': () => svc().getPreferences(),
      'ui.setPreferences': (p) => svc().setPreferences(p.scope, p.data),
      'ui.resetPreferences': (p) => svc().resetPreferences(p.scope),
      'ui.adoptTemplate': (p) => svc().adoptTemplate(p.from),
      'ui.listTemplates': () => svc().listTemplates(),
      'ui.setStationPreferences': (p) => svc().setStationPreferences(p.scope, p.data),
      'ui.publishTeamTemplate': (p) => svc().publishTeamTemplate(p),
      'ui.retireTeamTemplate': (p) => svc().retireTeamTemplate(p),
    };
  },
};
