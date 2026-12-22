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
import { stationIdIn } from '../../workspace/lock';
import type { BackendModule, Handlers } from '../types';
import { UiService } from './service';
import { claimUnsaved, discardUnsaved, keepUnsaved, readOtherUnsaved, unsavedCopies, unsavedWaiting } from './unsaved';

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
  {
    id: 'ui.0002_unsaved_copies',
    description: 'Constat FDP-04 (audit du 21/12/2026) : saisies pas encore enregistrées, mises à l’abri avant le verrouillage — table propre au poste',
    up(db) {
      db.exec(`
        CREATE TABLE ui_unsaved_copies (
          id TEXT PRIMARY KEY,
          project_id TEXT,
          place TEXT NOT NULL,
          route TEXT,
          fields TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 'ui.0003_unsaved_author',
    description: 'Constat V-08 (vérification de l’audit du 21/12/2026) : personne et poste d’une saisie mise à l’abri ; vides pour les saisies déjà gardées',
    up(db) {
      db.exec(`
        ALTER TABLE ui_unsaved_copies ADD COLUMN kept_by TEXT;
        ALTER TABLE ui_unsaved_copies ADD COLUMN kept_by_name TEXT;
        ALTER TABLE ui_unsaved_copies ADD COLUMN station_id TEXT;
      `);
    },
  },
  {
    id: 'ui.0004_unsaved_about',
    description: 'Constat V-13 (vérification de l’audit du 21/12/2026) : fiche où la saisie mise à l’abri était en cours ; vide pour les saisies déjà gardées',
    up(db) {
      db.exec(`
        ALTER TABLE ui_unsaved_copies ADD COLUMN about_kind TEXT;
        ALTER TABLE ui_unsaved_copies ADD COLUMN about_id TEXT;
      `);
    },
  },
];

export const uiModule: BackendModule = {
  id: 'ui',
  migrations: uiMigrations,
  replication: { stationTables: ['ui_station_preferences', 'ui_meta', 'ui_unsaved_copies'], uncapturedMethods: ['ui.*'] },
  // CORR-UI-PORTEE (D-114) : les préférences d'un compte ne sont servies qu'à ce compte ; la ligne `local` à personne.
  tableScopes: { ui_preferences: { kind: 'account', column: 'account_key', noAccountValues: ['local'] } },
  /** Effacement définitif d'un projet (D-379) : ses saisies mises à l'abri partent avec lui. */
  purgeProjectData: (session, projectId) => session.db.run('DELETE FROM ui_unsaved_copies WHERE project_id = ?', projectId).changes,
  createHandlers: (ctx): Handlers<keyof UiApi & string> => {
    const svc = () => new UiService(ctx);
    // Lu une fois : si le poste ne peut pas garder son identifiant, il reste au moins le même jusqu'à la fermeture de l'application.
    let stationId: string | null = null;
    const station = () => (stationId ??= stationIdIn(ctx.app.opts.settingsDir));
    return {
      'ui.getPreferences': () => svc().getPreferences(),
      'ui.setPreferences': (p) => svc().setPreferences(p.scope, p.data),
      'ui.resetPreferences': (p) => svc().resetPreferences(p.scope),
      'ui.adoptTemplate': (p) => svc().adoptTemplate(p.from),
      'ui.listTemplates': () => svc().listTemplates(),
      'ui.setStationPreferences': (p) => svc().setStationPreferences(p.scope, p.data),
      'ui.publishTeamTemplate': (p) => svc().publishTeamTemplate(p),
      'ui.keepUnsaved': (p) => keepUnsaved(ctx.requireSession(), station(), p),
      'ui.unsaved': () => unsavedCopies(ctx.requireSession(), station()),
      'ui.unsavedWaiting': () => unsavedWaiting(ctx.requireSession(), station()),
      'ui.claimUnsaved': (p) => claimUnsaved(ctx.requireSession(), station(), p.id),
      'ui.readOtherUnsaved': (p) => readOtherUnsaved(ctx.requireSession(), p.id),
      'ui.discardUnsaved': (p) => discardUnsaved(ctx.requireSession(), p.id, p.confirmedOther === true),
      'ui.retireTeamTemplate': (p) => svc().retireTeamTemplate(p),
    };
  },
};
