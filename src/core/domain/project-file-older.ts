/**
 * Fichier du projet, copie de dossier ou prêt fait par une version plus ancienne de Project OS (D-619).
 *
 * Depuis la version 0.9.1, chaque évolution de la base ajoute seulement des tables et des colonnes vides aux données d'un projet.
 * Un fichier plus ancien se complète donc sans rien deviner : tables neuves vides, colonnes neuves à leur valeur par défaut. L'état
 * noté au moment d'un prêt se compare de même, sans ces ajouts tant qu'ils sont restés vides.
 *
 * ÉVOLUTION NOUVELLE qui ajoute une table ou une colonne aux données d'un projet : l'inscrire dans `ADDED_SINCE`. Si elle change
 * des valeurs déjà enregistrées, elle n'a pas sa place ici : il faut écrire comment la refaire sur un fichier ancien.
 */

/** Dernière évolution de chaque module dans la version 0.9.1, la plus ancienne dont un fichier se complète. */
const LAST_OF_0_9_1: Readonly<Record<string, number>> = {
  core: 24, meetings: 13, documents: 8, finance: 3, portfolio: 4, imports: 5, extensions: 8, connectors: 14, providers: 11, recordings: 15, packs: 2, ui: 5,
  communications: 1, checklists: 3, boards: 9, labels: 1, comments: 1, cardfiles: 2, automations: 4, projectfile: 2, boardmodels: 1, rules: 3, workcal: 6,
  people: 6, surveys: 3, reports: 4, activity: 1, analyses: 1, docreviews: 2, timesheets: 5, resources: 2, mailsend: 1, trash: 2, retention: 1,
  projectfolder: 3, projectcopy: 6,
};

/** Ce que chaque évolution ajoute aux tables portées par un fichier : colonnes par table, ou `table` pour une table entière. */
export const ADDED_SINCE: Readonly<Record<string, Readonly<Record<string, readonly string[] | 'table'>>>> = {
  'core.0025_item_scheduling': { items: ['constraint_type', 'constraint_date', 'deadline'] },
  'core.0027_item_plan_rank': { items: ['plan_rank'] },
  'core.0028_item_halves': { items: ['start_half', 'end_half'] },
  'core.0029_item_pauses': { items: ['pauses'] },
  'meetings.0014_agenda_plan': {
    meeting_agenda: ['duration_min', 'presenter', 'purpose', 'outcome', 'carried_from'],
    meeting_details: ['series_id', 'series_unit', 'series_interval', 'series_origin'],
  },
  'meetings.0015_briefing': { meeting_details: ['briefing'] },
  'documents.0009_dossiers': { document_folders: 'table', document_shelves: 'table' },
  'documents.0010_depart': { document_versions: ['made_from'] },
  'documents.0015_pages_communes': { document_details: ['common_at'] },
  'boards.0010_look': { board_card_covers: 'table', board_column_looks: 'table', board_views: 'table' },
  'boards.0011_extra_boards': { board_extra: 'table' },
  'comments.0002_place': { card_comments: ['version_id', 'place_page', 'place_x', 'place_y'] },
  'comments.0003_fils': { card_comments: ['parent_id'], card_comment_threads: 'table' },
  'docreviews.0003_un_par_un': { doc_review_circuits: ['in_turn'] },
  'flows.0001_init': { flow_due: 'table', flow_runs: 'table', flows: 'table' },
  'flows.0002_device': { flows: ['device'] },
  'forms.0001_init': { form_defs: 'table', form_receipts: 'table' },
  'flows.0003_times': { flow_times: 'table' },
  'runsheets.0001_init': { runsheets: 'table', runsheet_steps: 'table' },
  'providers.0015_regles_ia_du_projet': { provider_project_rules: 'table' },
  'whatif.0001_etudes': { plan_studies: 'table' },
  'workcal.0007_project_days': { workcal_project_days: 'table' },
};

const ID = /^([a-z]+)\.(\d{4})_/;
/** Vrai si l'évolution est postérieure à la version 0.9.1. */
export function isSince091(id: string): boolean {
  const m = ID.exec(id);
  return m !== null && Number(m[2]) > (LAST_OF_0_9_1[m[1]!] ?? 0);
}

/**
 * Évolutions qui manquent à un fichier plus ancien et qu'on sait compléter. `null` : le fichier est à jour, plus récent, ou antérieur à la
 * version 0.9.1.
 */
export function missingAdditions(mine: readonly string[], theirs: readonly string[]): string[] | null {
  const known = new Set(mine);
  const has = new Set(theirs);
  if (theirs.some((id) => !known.has(id))) return null;
  const missing = mine.filter((id) => !has.has(id));
  return missing.length > 0 && missing.every(isSince091) ? missing : null;
}

/** Tables entières et colonnes ajoutées par ces évolutions. */
export function additionsOf(ids: readonly string[]): { tables: Set<string>; columns: Map<string, Set<string>> } {
  const tables = new Set<string>();
  const columns = new Map<string, Set<string>>();
  for (const id of ids) {
    for (const [table, added] of Object.entries(ADDED_SINCE[id] ?? {})) {
      if (added === 'table') tables.add(table);
      else columns.set(table, new Set([...(columns.get(table) ?? []), ...added]));
    }
  }
  return { tables, columns };
}

export type Scalar = string | number | null;
export interface OlderTable {
  name: string;
  columns: readonly string[];
  rows: readonly (readonly Scalar[])[];
}

/**
 * Même état, sans les ajouts restés vides de ces évolutions : la forme qu'en notait la version d'avant elles, la 0.9.1 si `ids` manque. Un ajout
 * rempli reste, et fait donc différer l'état.
 */
export function withoutEmptyAdditions<T extends OlderTable>(tables: readonly T[], defaultOf: (table: string, column: string) => Scalar, ids: readonly string[] = Object.keys(ADDED_SINCE)): OlderTable[] {
  const added = additionsOf(ids);
  return tables
    .filter((t) => !added.tables.has(t.name) || t.rows.length > 0)
    .map((t) => {
      const drop = new Set(t.columns.flatMap((c, i) => (added.columns.get(t.name)?.has(c) && t.rows.every((r) => r[i] === defaultOf(t.name, c)) ? [i] : [])));
      if (drop.size === 0) return t;
      const keep = <V>(row: readonly V[]): V[] => row.filter((_, i) => !drop.has(i));
      return { name: t.name, columns: keep(t.columns), rows: t.rows.map(keep) };
    });
}
