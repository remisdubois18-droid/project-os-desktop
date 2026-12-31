/**
 * Module backend « ui » (R-50, R-51 ; `docs/ergonomie/ADR-U1.md`) : préférences d'interface gardées dans l'espace, et saisies mises
 * à l'abri avant le verrouillage.
 */
import type { UiApi } from '../../../core/contracts/api';
import { PERSON_NAME_HOLDERS_SERVICE, PersonNameHolders } from '../../../core/people/fields';
import { planScope, projectDashboardScope } from '../../../core/ui/layout';
import type { Migration } from '../../db/migrations';
import { stationIdIn } from '../../workspace/lock';
import { deleteRowsWhere, owned } from '../../util/purge-rows';
import type { BackendModule, Handlers } from '../types';
import { forgetDrafts } from '../../workspace/drafts';
import { forgetProjectInLists } from '../../workspace/saved-lists';
import { SavedListNames, SavedSearchNames } from './person-names';
import { UiService } from './service';
import { discardDraft, keepDraft, readDraft, waitingDrafts } from './drafts';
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
  {
    id: 'ui.0005_drop_team_tables',
    description: 'Constat RCD-11 (audit du 21/12/2026) : trois tables du mode équipe que plus rien ne lit ni n’écrit',
    up(db) {
      db.exec(`
        DROP TABLE ui_team_templates;
        DROP TABLE ui_station_preferences;
        DROP TABLE ui_meta;
      `);
    },
  },
  {
    id: 'ui.0006_drafts',
    description: 'Relecture de la version 2 : brouillon d’un document ou d’une méthode gardé pendant l’écriture, repris après un arrêt brutal — table propre au poste',
    up(db) {
      db.exec(`
        CREATE TABLE ui_drafts (
          id TEXT PRIMARY KEY,
          -- 'document' (subject_id : son élément) ou 'method' (« clé@version », sans projet).
          kind TEXT NOT NULL,
          subject_id TEXT NOT NULL,
          project_id TEXT,
          kept_by TEXT NOT NULL,
          kept_by_name TEXT NOT NULL,
          base_version INTEGER NOT NULL,
          content TEXT NOT NULL,
          -- 1 : l'écran d'écriture était ouvert ; 0 : la personne l'a quitté sans enregistrer.
          open INTEGER NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX ui_drafts_subject ON ui_drafts (subject_id, kept_by);
      `);
    },
  },
  {
    id: 'ui.0007_running_copies',
    description: 'Décision D-1400 : saisie gardée pendant l’écriture, retrouvée après un arrêt brutal ; les saisies déjà gardées l’ont été par un verrouillage',
    up(db) {
      // 1 : gardée pendant l'écriture ; 0 : mise à l'abri par un verrouillage.
      db.exec('ALTER TABLE ui_unsaved_copies ADD COLUMN running INTEGER NOT NULL DEFAULT 0;');
    },
  },
];

export const uiModule: BackendModule = {
  id: 'ui',
  onSessionOpen: (session) => {
    const holders = session.service(PERSON_NAME_HOLDERS_SERVICE, () => new PersonNameHolders());
    holders.add('ui.searches', new SavedSearchNames(session));
    holders.add('ui.lists', new SavedListNames(session));
  },
  migrations: uiMigrations,
  replication: { stationTables: ['ui_unsaved_copies', 'ui_drafts'] },
  // CORR-UI-PORTEE (D-114) : les préférences n'appartiennent à aucun projet et n'entrent dans aucun fichier de projet.
  tableScopes: { ui_preferences: { kind: 'account', column: 'account_key' } },
  /** Effacement définitif d'un projet (D-379) : ses saisies mises à l'abri, l'affichage de ses listes (D-561), de son planning (D-941) et son tableau de bord (D-698) partent avec lui. */
  purgeProjectData: (session, projectId) =>
    forgetProjectInLists(session, projectId) +
    session.db.run('DELETE FROM ui_unsaved_copies WHERE project_id = ?', projectId).changes +
    session.db.run('DELETE FROM ui_drafts WHERE project_id = ?', projectId).changes +
    session.db.run('DELETE FROM ui_preferences WHERE scope IN (?, ?, ?)', `lists:${projectId}`, planScope(projectId), projectDashboardScope(projectId)).changes,
  /** Effacement définitif d'un élément, d'une réunion ou d'un document : ses brouillons et ses saisies mises à l'abri partent avec lui. */
  purgeItemData: (session, { itemIds }) => {
    deleteRowsWhere(session.db, 'ui_unsaved_copies', 'about_id', itemIds);
    return owned(forgetDrafts(session.db, itemIds));
  },
  createHandlers: (ctx): Handlers<keyof UiApi & string> => {
    const svc = () => new UiService(ctx);
    // Lu une fois : si le poste ne peut pas garder son identifiant, il reste au moins le même jusqu'à la fermeture de l'application.
    let stationId: string | null = null;
    const station = () => (stationId ??= stationIdIn(ctx.app.opts.settingsDir));
    return {
      'ui.getPreferences': () => svc().getPreferences(),
      'ui.setPreferences': (p) => svc().setPreferences(p.scope, p.data),
      'ui.resetPreferences': (p) => svc().resetPreferences(p.scope),
      'ui.keepUnsaved': (p) => keepUnsaved(ctx.requireSession(), station(), p),
      'ui.unsaved': () => unsavedCopies(ctx.requireSession(), station()),
      'ui.unsavedWaiting': () => unsavedWaiting(ctx.requireSession(), station()),
      'ui.claimUnsaved': (p) => claimUnsaved(ctx.requireSession(), station(), p.id),
      'ui.readOtherUnsaved': (p) => readOtherUnsaved(ctx.requireSession(), p.id),
      'ui.discardUnsaved': (p) => discardUnsaved(ctx.requireSession(), p.id, p.confirmedOther === true),
      'ui.keepDraft': (p) => keepDraft(ctx.requireSession(), p),
      'ui.waitingDrafts': (p) => waitingDrafts(ctx.requireSession(), p.of),
      'ui.readDraft': (p) => readDraft(ctx.requireSession(), p.id),
      'ui.discardDraft': (p) => discardDraft(ctx.requireSession(), p.id),
    };
  },
};
