/**
 * Profils d'export d'outils de gestion de projet (UC-06, CONN-S1a, D-39, D-40) : constantes livrées avec l'application,
 * qui produisent le **même** `settings.mapping` (et les mêmes `valueMappings`) que les correspondances enregistrées.
 * Aucun stockage, aucune migration, aucun contrat. Lecture de fichier uniquement : rien n'est renvoyé à l'outil.
 *
 * **Honnêteté des sources (D-40).** Aucune page de documentation n'a pu être ouverte depuis la session de
 * construction (accès web refusé, 2026-10-26) : toutes les listes de colonnes ci-dessous sont **[N] — non établies à la
 * source**, écrites de mémoire et de façon tolérante. Les noms de colonnes sont à confirmer sur un export réel lors
 * d'une recette du propriétaire. Un nom erroné dégrade en « colonne non reconnue », jamais en donnée fausse ; les
 * fichiers d'essai sont fabriqués (`tests/fixtures/imports/<outil>/`).
 *
 * Un profil ne vise que `title`, `ref`, `state`, `phase` et les champs `field:*` que la méthode du projet possède ;
 * une cible absente de la méthode n'est pas proposée. La clé de ticket de l'outil (« Issue key »…) n'est volontairement
 * **pas** rapprochée de la référence ProjectOS (risque de collision avec une référence existante) : elle alimente la
 * cible « Clé externe » (CONN-S1b, D-41), gardée dans la provenance de l'objet créé et utilisée en premier au
 * rapprochement ; seule une colonne « Référence ProjectOS » ajoutée à l'export alimente `ref`. La clé n'est comparée
 * qu'aux objets importés par le même profil. Microsoft Project : seul « Unique ID » est une clé stable (« ID » n'est que
 * le numéro de ligne, qui change quand on insère une tâche) ; il n'est donc pas pris pour clé.
 *
 * **Outils sur site (CONN-S1a2, D-39/D-40/D-43).** Les quatre derniers profils (Redmine, OpenProject, GitLab,
 * Azure DevOps Server) ont été établis sur le code de l'outil libre, lu sur `raw.githubusercontent.com` le 2026-10-26
 * (seul hôte joignable) ; ce qui suit est ce qui a **réellement été lu** :
 * - Redmine (`redmine/redmine`, branche `master`) : `lib/redmine/export/csv.rb` (séparateur et encodage pris dans la
 *   langue : `general_csv_separator`, BOM UTF-8 si UTF-8), `app/helpers/queries_helper.rb` (`query_to_csv` : en-têtes =
 *   `column.caption`), `app/models/issue_query.rb` et `app/models/query.rb` (colonnes `#` — légende littérale —, project,
 *   tracker, status, priority, subject, author, assigned_to, updated_on, start_date, due_date, done_ratio…),
 *   `config/locales/en.yml` et `fr.yml` (légendes `field_*` ; états par défaut `default_issue_status_*`). Séparateur
 *   « , » en anglais, « ; » en français. **Non lu** : le caractère « fermé » des états (pourquoi « Résolu » n'est pas
 *   rattaché) et les autres langues [N].
 * - OpenProject (`opf/openproject`, branche `dev`) : `app/models/work_package/exports/csv.rb`,
 *   `app/models/exports/concerns/csv.rb` (en-têtes = `caption`, **premier en-tête « ID » écrit en minuscules « id »**),
 *   `app/models/work_package/exports/query_exporter.rb`, `app/models/queries/work_packages/selects/work_package_select.rb`
 *   (`caption` = `WorkPackage.human_attribute_name`), `config/locales/en.yml` et `config/locales/crowdin/fr.yml`
 *   (`activerecord.attributes` : id, subject, status, assigned_to, start_date, due_date, description, type, priority,
 *   done_ratio, responsible=« Accountable »/« Responsable »). **Non lu** : les états par défaut du jeu de départ (fichier
 *   de données introuvable) : leurs noms sont [N] ; l'export Excel n'est pas lu (CSV seulement).
 * - GitLab (`gitlabhq/gitlabhq`, branche `master`) : `app/services/issues/export_csv_service.rb`
 *   (`header_to_value_hash` : Title, Description, Issue ID, URL, State, Author, Author Username, Assignee, Assignee
 *   Username, Confidential, Locked, Due Date, Created At (UTC), Updated At (UTC), Closed At (UTC), Milestone, Weight,
 *   Labels, Time Estimate, Time Spent ; État = `Open` ou `Closed` seulement ; en-têtes en anglais, non traduits).
 *   « Issue ID » est le numéro **dans le projet** (`iid`), pas un numéro unique de l'instance : deux projets importés
 *   dans un même projet ProjectOS auraient chacun un « ticket 31 » et le rapprochement mettrait à jour un mauvais
 *   élément. **CONN-S1a3 (décision d'ORCH, 2026-10-26)** : la clé externe est donc la colonne « URL » (adresse du
 *   ticket, unique sur l'instance) ; « Issue ID » reste une colonne non reconnue. Sans colonne « URL », le
 *   rapprochement retombe sur le titre. Limite : si un projet GitLab change d'adresse (renommé, déplacé), ses
 *   tickets déjà importés ne sont plus retrouvés par la clé et le rapprochement se fait par titre.
 * - Azure DevOps Server : code fermé, aucun extrait lisible → **[N]** (colonnes, états et séparateur).
 */
import type { ImportSettings, ImportTargetOption } from '../contracts/api/imports';
import { normalizeLabel } from '../domain/text';

type StatusCategory = 'todo' | 'active' | 'blocked' | 'done' | 'cancelled';

export interface ToolProfile {
  key: 'jira' | 'microsoft-project' | 'smartsheet' | 'asana' | 'monday' | 'redmine' | 'openproject' | 'gitlab' | 'azure-devops';
  /** Nom descriptif de l'outil (aucun logo). */
  label: string;
  /** Sources : `[N]` = liste de colonnes non établie à la source ; `lu dans le code` = établie, citée dans `read`. */
  sources: '[N]' | 'lu dans le code';
  /** Ce qui a été lu (« dépôt @ branche : chemin (lu le AAAA-MM-JJ) »), obligatoire si `sources` vaut `lu dans le code`. */
  read?: string[];
  /** Colonnes connues : en-têtes (comparés sans accents ni casse) → cible (`title`, `ref`, `state`, `phase`, `field:<clé>`). */
  columns: { headers: string[]; target: string }[];
  /** Valeurs de statut de l'outil (telles qu'écrites dans le fichier) par catégorie. */
  statuses: Partial<Record<StatusCategory, string[]>>;
}

/** Libellés (sans accents ni casse) d'un état de la méthode, par catégorie : génériques, sans règle d'organisation. */
const STATE_LABELS: Record<StatusCategory, string[]> = {
  todo: ['a faire', 'a demarrer', 'non demarre', 'nouveau', 'ouvert', 'planifie', 'planifiee', 'todo'],
  active: ['en cours', 'in progress'],
  blocked: ['bloque', 'bloquee', 'en attente', 'blocked'],
  done: ['termine', 'terminee', 'fait', 'faite', 'clos', 'close', 'resolu', 'done'],
  cancelled: ['annule', 'annulee', 'abandonne', 'abandonnee', 'cancelled'],
};

const READ_DATE = '(lu le 2026-10-26)';
const readFrom = (repo: string, branch: string, paths: string[]): string[] => paths.map((p) => `${repo} @ ${branch} : ${p} ${READ_DATE}`);

const REF_PROJECTOS = ['reference projectos', 'ref projectos', 'projectos ref', 'projectos reference'];

export const TOOL_PROFILES: ToolProfile[] = [
  {
    key: 'jira',
    label: 'Jira (Cloud ou Data Center : même export)',
    sources: '[N]',
    columns: [
      { headers: ['Summary', 'Résumé'], target: 'title' },
      { headers: ['Issue key', 'Key', 'Clé de ticket', 'Clé'], target: 'externalKey' },
      { headers: REF_PROJECTOS, target: 'ref' },
      { headers: ['Status', 'Statut'], target: 'state' },
      { headers: ['Assignee', 'Responsable', 'Personne assignée'], target: 'field:responsable' },
      { headers: ['Due date', 'Date d’échéance', 'Échéance'], target: 'field:echeance' },
      { headers: ['Start date', 'Date de début'], target: 'field:debut' },
      { headers: ['Description'], target: 'field:description' },
    ],
    statuses: {
      todo: ['To Do', 'Open', 'Backlog', 'Reopened', 'Selected for Development', 'À faire', 'Ouvert'],
      active: ['In Progress', 'In Review', 'En cours'],
      blocked: ['Blocked', 'Bloqué'],
      done: ['Done', 'Closed', 'Resolved', 'Terminé', 'Fermé', 'Résolu'],
      cancelled: ['Won’t Do', 'Won\'t Do', 'Cancelled', 'Annulé'],
    },
  },
  {
    key: 'microsoft-project',
    label: 'Microsoft Project (export CSV ou Excel de la liste des tâches)',
    sources: '[N]',
    columns: [
      { headers: ['Name', 'Task Name', 'Nom', 'Nom de la tâche'], target: 'title' },
      { headers: ['Unique ID', 'Identifiant unique'], target: 'externalKey' },
      { headers: REF_PROJECTOS, target: 'ref' },
      { headers: ['Start', 'Début'], target: 'field:debut' },
      { headers: ['Finish', 'Fin'], target: 'field:echeance' },
      { headers: ['Resource Names', 'Noms des ressources'], target: 'field:responsable' },
      { headers: ['Notes'], target: 'field:description' },
    ],
    statuses: {},
  },
  {
    key: 'smartsheet',
    label: 'Smartsheet (export CSV ou Excel d’une feuille)',
    sources: '[N]',
    columns: [
      { headers: ['Task Name', 'Primary', 'Nom de la tâche'], target: 'title' },
      { headers: ['Row ID', 'RowId', 'ID de ligne'], target: 'externalKey' },
      { headers: REF_PROJECTOS, target: 'ref' },
      { headers: ['Status', 'Statut'], target: 'state' },
      { headers: ['Assigned To', 'Assigné à'], target: 'field:responsable' },
      { headers: ['Start Date', 'Start', 'Date de début'], target: 'field:debut' },
      { headers: ['End Date', 'Finish', 'Due Date', 'Date de fin'], target: 'field:echeance' },
      { headers: ['Comments', 'Notes', 'Commentaires'], target: 'field:description' },
    ],
    statuses: {
      todo: ['Not Started', 'Non démarré'],
      active: ['In Progress', 'En cours'],
      blocked: ['On Hold', 'En attente'],
      done: ['Complete', 'Completed', 'Terminé'],
      cancelled: ['Cancelled', 'Annulé'],
    },
  },
  {
    key: 'asana',
    label: 'Asana (export CSV d’un projet)',
    sources: '[N]',
    columns: [
      { headers: ['Name', 'Nom'], target: 'title' },
      { headers: ['Task ID', 'ID de la tâche'], target: 'externalKey' },
      { headers: REF_PROJECTOS, target: 'ref' },
      // La section (ou colonne de tableau) tient lieu de statut : valeurs libres, à vérifier dans l'assistant.
      { headers: ['Section/Column', 'Section', 'Column'], target: 'state' },
      { headers: ['Assignee', 'Assigné à'], target: 'field:responsable' },
      { headers: ['Start Date', 'Date de début'], target: 'field:debut' },
      { headers: ['Due Date', 'Date d’échéance'], target: 'field:echeance' },
      { headers: ['Notes', 'Description'], target: 'field:description' },
    ],
    statuses: {
      todo: ['To do', 'To Do', 'Backlog', 'À faire'],
      active: ['Doing', 'In progress', 'In Progress', 'En cours'],
      done: ['Done', 'Complete', 'Completed', 'Terminé'],
    },
  },
  {
    key: 'monday',
    label: 'monday.com (export Excel d’un tableau)',
    sources: '[N]',
    columns: [
      { headers: ['Name', 'Item', 'Nom'], target: 'title' },
      { headers: ['ID', 'Item ID', 'Pulse ID'], target: 'externalKey' },
      { headers: REF_PROJECTOS, target: 'ref' },
      { headers: ['Status', 'Statut'], target: 'state' },
      { headers: ['Person', 'People', 'Owner', 'Personne'], target: 'field:responsable' },
      { headers: ['Date', 'Due date', 'Échéance'], target: 'field:echeance' },
      { headers: ['Timeline - Start', 'Start'], target: 'field:debut' },
      { headers: ['Notes', 'Text', 'Description'], target: 'field:description' },
    ],
    statuses: {
      todo: ['Not started', 'Pas commencé'],
      active: ['Working on it', 'En cours'],
      blocked: ['Stuck', 'Bloqué'],
      done: ['Done', 'Terminé'],
    },
  },
  {
    key: 'redmine',
    label: 'Redmine (liste des demandes exportée en CSV, français ou anglais)',
    sources: 'lu dans le code',
    read: readFrom('redmine/redmine', 'master', ['lib/redmine/export/csv.rb', 'app/helpers/queries_helper.rb', 'app/models/issue_query.rb', 'app/models/query.rb', 'config/locales/en.yml', 'config/locales/fr.yml']),
    columns: [
      { headers: ['#'], target: 'externalKey' },
      { headers: ['Subject', 'Sujet'], target: 'title' },
      { headers: REF_PROJECTOS, target: 'ref' },
      { headers: ['Status', 'Statut'], target: 'state' },
      { headers: ['Assignee', 'Assigné à'], target: 'field:responsable' },
      { headers: ['Start date', 'Début'], target: 'field:debut' },
      { headers: ['Due date', 'Echéance'], target: 'field:echeance' },
      { headers: ['Description'], target: 'field:description' },
    ],
    // États par défaut lus dans en.yml / fr.yml ; « Resolved/Résolu » et « Feedback/Commentaire » : sens non établi, laissés à la main.
    statuses: {
      todo: ['New', 'Nouveau'],
      active: ['In Progress', 'En cours'],
      done: ['Closed', 'Fermé'],
      cancelled: ['Rejected', 'Rejeté'],
    },
  },
  {
    key: 'openproject',
    label: 'OpenProject (export CSV d’une liste de lots de travaux, français ou anglais)',
    sources: 'lu dans le code',
    read: readFrom('opf/openproject', 'dev', [
      'app/models/work_package/exports/csv.rb',
      'app/models/exports/concerns/csv.rb',
      'app/models/work_package/exports/query_exporter.rb',
      'app/models/queries/work_packages/selects/work_package_select.rb',
      'config/locales/en.yml',
      'config/locales/crowdin/fr.yml',
    ]),
    columns: [
      { headers: ['ID'], target: 'externalKey' },
      { headers: ['Subject', 'Sujet'], target: 'title' },
      { headers: REF_PROJECTOS, target: 'ref' },
      { headers: ['Status', 'Statut'], target: 'state' },
      // « Accountable » / « Responsable » (champ `responsible`) n'est pas la personne assignée : non rapproché.
      { headers: ['Assignee', 'Assigné à'], target: 'field:responsable' },
      { headers: ['Start date', 'Date de début'], target: 'field:debut' },
      { headers: ['Finish date', 'Date de fin'], target: 'field:echeance' },
      { headers: ['Description'], target: 'field:description' },
    ],
    // [N] : les états du jeu de départ n'ont pas été lus ; seuls des noms usuels, tolérants, sont rattachés.
    statuses: {
      todo: ['New', 'Nouveau'],
      active: ['In progress', 'En cours'],
      blocked: ['On hold', 'En attente'],
      done: ['Closed', 'Fermé', 'Clos'],
      cancelled: ['Rejected', 'Rejeté'],
    },
  },
  {
    key: 'gitlab',
    label: 'GitLab auto-hébergé (export CSV des tickets d’un projet, en-têtes en anglais)',
    sources: 'lu dans le code',
    read: readFrom('gitlabhq/gitlabhq', 'master', ['app/services/issues/export_csv_service.rb']),
    columns: [
      { headers: ['Title'], target: 'title' },
      // Clé = l'adresse du ticket (« URL », unique sur l'instance), pas « Issue ID » (CONN-S1a3) : voir l'en-tête.
      { headers: ['URL'], target: 'externalKey' },
      { headers: REF_PROJECTOS, target: 'ref' },
      { headers: ['State'], target: 'state' },
      // Plusieurs assignés : le fichier les joint par « , » (valeur reprise telle quelle).
      { headers: ['Assignee'], target: 'field:responsable' },
      { headers: ['Due Date'], target: 'field:echeance' },
      { headers: ['Description'], target: 'field:description' },
    ],
    statuses: {
      todo: ['Open'],
      done: ['Closed'],
    },
  },
  {
    key: 'azure-devops',
    label: 'Azure DevOps Server (export CSV d’une requête de work items)',
    sources: '[N]',
    columns: [
      { headers: ['ID'], target: 'externalKey' },
      { headers: ['Title', 'Titre'], target: 'title' },
      { headers: REF_PROJECTOS, target: 'ref' },
      { headers: ['State', 'État'], target: 'state' },
      { headers: ['Assigned To', 'Assigné à'], target: 'field:responsable' },
      { headers: ['Start Date', 'Date de début'], target: 'field:debut' },
      { headers: ['Target Date', 'Due Date', 'Date d’échéance'], target: 'field:echeance' },
      { headers: ['Description'], target: 'field:description' },
    ],
    // [N] : états des modèles de processus non lus (code fermé) ; noms usuels seulement.
    statuses: {
      todo: ['New', 'To Do', 'Nouveau'],
      active: ['Active', 'In Progress', 'Doing', 'Actif'],
      done: ['Done', 'Closed', 'Terminé', 'Fermé'],
      cancelled: ['Removed', 'Supprimé'],
    },
  },
];

export interface AppliedToolProfile {
  /** Clé du profil, gardée avec la clé externe pour ne pas confondre les numéros de deux outils. */
  source: ToolProfile['key'];
  /** Cible de chaque colonne du fichier, par index (`''` : non importée). */
  mapping: string[];
  /** Correspondances de valeurs de statut proposées (`{ state: { valeur de l'outil: clé d'état } }`), sinon vide. */
  valueMappings: NonNullable<ImportSettings['valueMappings']>;
  /** En-têtes non reconnus par le profil (ou dont la cible n'existe pas pour ce type) : non importés. */
  unrecognized: string[];
}

/** Clé de l'état unique de la méthode dont le libellé ou la clé figure parmi `labels`, sinon `null` (jamais deviné). */
function stateFor(values: { key: string; label: string }[], labels: string[]): string | null {
  const wanted = new Set(labels);
  const hits = values.filter((v) => wanted.has(normalizeLabel(v.label)) || wanted.has(normalizeLabel(v.key)));
  return hits.length === 1 ? hits[0]!.key : null;
}

/** Clé de comparaison d'un en-tête : sans accents ni casse ; un en-tête fait de symboles seuls (« # » de Redmine) reste tel quel. */
function headerKey(header: string): string {
  return normalizeLabel(header) || header.trim();
}

/**
 * Applique un profil aux en-têtes d'un fichier : suggestion seulement, modifiable dans l'assistant. Une cible n'est
 * alimentée que par une colonne (la première) ; un en-tête inconnu reste non importé.
 */
export function applyToolProfile(profile: ToolProfile, headers: readonly string[], targets: readonly ImportTargetOption[]): AppliedToolProfile {
  const valid = new Set(targets.map((t) => t.key));
  const byHeader = new Map<string, string>();
  for (const c of profile.columns) for (const h of c.headers) byHeader.set(headerKey(h), c.target);
  const used = new Set<string>();
  const unrecognized: string[] = [];
  const mapping = headers.map((h) => {
    const key = headerKey(h);
    const target = key ? byHeader.get(key) : undefined;
    if (!target || !valid.has(target) || used.has(target)) {
      if (key) unrecognized.push(h);
      return '';
    }
    used.add(target);
    return target;
  });
  const valueMappings: AppliedToolProfile['valueMappings'] = {};
  const stateValues = targets.find((t) => t.key === 'state')?.values ?? [];
  if (used.has('state')) {
    const state: Record<string, string> = {};
    for (const category of Object.keys(profile.statuses) as StatusCategory[]) {
      const key = stateFor(stateValues, STATE_LABELS[category]);
      if (key) for (const raw of profile.statuses[category]!) state[raw] = key;
    }
    if (Object.keys(state).length) valueMappings.state = state;
  }
  return { source: profile.key, mapping, valueMappings, unrecognized };
}
