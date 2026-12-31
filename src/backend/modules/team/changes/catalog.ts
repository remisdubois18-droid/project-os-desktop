/**
 * Ce qui voyage entre les ordinateurs d'une équipe, table par table (D-532). Une table du contenu d'un projet voyage, sauf raison écrite dans
 * `KEPT_HERE` ; une table de l'espace ne voyage que si `TEAM_TABLES` la nomme. Colonnes, clés et liens se lisent du schéma ; seules les règles que
 * le schéma ne dit pas sont écrites ici. Un essai refuse une table, une valeur unique ou une protection sans règle.
 */
import { BRIEFING_MAX, PRIVATE_NOTE_MAX } from '../../../../core/contracts/api/meetings';
import { writtenWith } from '../../../../core/team/rights/tables';
import { isSealedTable } from '../../../../core/team/sealed';
import type { Db } from '../../../db/sqlite';
import type { BackendModule, ProjectPath, ReceivedRows } from '../../types';
import { classifyTables, orderByDependencies } from '../../projectfile/select';
import { primaryKeyOf, readSchema, type ForeignKeyInfo } from '../../projectfile/schema-info';
import { isStationHistory, stationDataOf } from '../../projectfile/station-data';
import { arbitrationRef, requestRef } from '../../../../core/portfolio/shared-rows';
import { isAdminTable } from './admin-scope';
import { PEOPLE_TABLES } from './people-cards';
import { TIME_TABLES } from './time-scope';

export type Value = string | number | null;
export type Row = Record<string, Value>;

/** Tables du contenu d'un projet qui ne partent pas vers l'équipe. */
export const KEPT_HERE: Readonly<Record<string, string>> = {
  ref_counters: 'prochain numéro d’une référence : recalculé sur chaque poste d’après les références reçues',
  workcal_project_copies: 'jours de travail d’un prêt par fichier : dans une équipe, les jours de travail s’échangent eux-mêmes',
};

/** Tables de l'espace échangées avec toute l'équipe. Les autres restent sur le poste (raison dans `docs/decisions/D-532.md`). */
export const TEAM_TABLES = [
  'method_versions',
  'document_templates',
  'document_template_versions',
  'document_template_links',
  'message_templates',
  'diagram_templates',
  'document_charter',
  'project_templates',
  'work_templates',
  'portfolio_criteria',
  'suppliers_cards',
  'bookings_things',
  'bookings_slots',
  'booking_cancel_notices',
  'workcal_team',
  'workcal_team_days',
  'workcal_team_rhythms',
  'workcal_people',
  'workcal_person_days',
  'workcal_person_rhythms',
  ...PEOPLE_TABLES,
] as const;

/** Champs JSON découpés par clé : deux personnes changent deux champs de la même fiche sans se gêner. */
const SPLIT: Readonly<Record<string, readonly string[]>> = { items: ['fields'], projects: ['fields', 'role_assignments'], board_card_templates: ['fields'] };

/**
 * Textes qui s'enregistrent pendant la frappe, et leur longueur permise (D-1205) : personne n'a relu l'autre saisie en enregistrant la sienne. Écrits par
 * deux personnes à la fois, ils se réunissent donc ligne à ligne (`core/domain/shared-text.ts`), au lieu d'en écarter un.
 */
export const SHARED_TEXTS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  // Notes générales, notes d'un point et notes privées ont la même borne.
  meeting_details: { general_notes: PRIVATE_NOTE_MAX, briefing: BRIEFING_MAX },
  meeting_agenda: { notes: PRIVATE_NOTE_MAX },
};

/**
 * Colonnes qui n'ont de sens qu'ensemble : si l'une change, toutes partent, et la même saisie les donne toutes. `archived_at` et `archived_by`, et
 * les autres paires de ce modèle, se trouvent seules.
 */
const TOGETHER: Readonly<Record<string, readonly (readonly string[])[]>> = {
  items: [['ref', 'seq']],
  projects: [['method_key', 'method_version']],
  proposals: [['status', 'decided_at', 'decided_by', 'decision_note', 'decision_mode', 'decision_ref', 'decision_operation', 'result_item_id']],
  card_comments: [['version_id', 'place_page', 'place_x', 'place_y']],
  card_comment_threads: [['settled_ids', 'updated_at', 'updated_by']],
  checklist_items: [['done', 'done_at', 'done_by']],
  links: [['dep_type', 'lag_days']],
  board_card_covers: [['color', 'file_id']],
  form_defs: [['title', 'definition'], ['sent_at', 'sent']],
  // `ended_at` à part : un déroulé terminé ici et ramené en arrière là-bas garde les deux.
  runsheets: [['started_at', 'back_at']],
  runsheet_steps: [['started_at', 'ended_at', 'skipped', 'decision', 'decided_by']],
  meeting_minutes_drafts: [['day_items', 'day_items_at']],
  meeting_details: [['start_time', 'end_time', 'time_zone']],
  doc_review_circuits: [['state', 'ended_at', 'ended_by_actor_id']],
  doc_review_reviewers: [['verdict', 'reason', 'change_cause', 'source', 'inscribed', 'given_by_actor_id', 'given_at', 'given_as', 'received_on']],
  document_template_links: [['template_id', 'linked_at', 'linked_by']],
  method_versions: [['status', 'deprecated_at', 'deprecated_by', 'deprecation_reason']],
  workcal_person_days: [['from_day', 'to_day', 'part', 'kind']],
  workcal_team_days: [['from_day', 'to_day', 'part', 'kind', 'key']],
  timesheets_entries: [['quantity', 'unit']],
  timesheets_remaining: [['remaining', 'unit']],
  people_cited: [['name', 'capacities']],
  flow_times: [['status', 'detail', 'ran_at']],
  timesheets_visas: [['state', 'reason', 'covered', 'created_at', 'created_by'], ['period_start', 'period_end']],
  timesheets_review_settings: [['mode', 'period']],
  suppliers_cards: [['name', 'other_names']],
  bookings_things: [['kind', 'count']],
  bookings_slots: [['start_at', 'end_at'], ['thing_id', 'quantity'], ['project_id', 'item_id']],
  portfolio_requests: [['status', 'project_id', 'converted_at'], ['ref', 'seq'], ['cost', 'currency']],
  portfolio_programs: [['envelope', 'currency']],
  portfolio_selections: [['budget', 'currency']],
  portfolio_goals: [['kind', 'source', 'unit', 'start_value', 'target_value'], ['gain_planned', 'gain_unit'], ['starts_on', 'due_on']],
  portfolio_goal_measures: [['value', 'note']],
  portfolio_goal_gains: [['amount', 'note']],
  portfolio_freezes: [['starts_on', 'ends_on']],
};

/** Colonnes propres au poste, en plus de `rev` et de celles que les modules déclarent. */
const STATION: Readonly<Record<string, readonly string[]>> = {
  events: ['seq'],
  // Une note accompagne un temps pour la personne et qui gère les temps (D-265) : elle part fermée pour eux seuls, à part (`sealed_notes`, D-544).
  timesheets_entries: ['note'],
  people: ['me', 'followed', 'profile'],
};

/**
 * Tables qu'un déclencheur protège : une ligne écrite ne change plus. Exception : une suppression définitive en retire ce qui cite l'objet
 * effacé. `method_versions` : le contenu est figé, l'abandon reste permis ; deux contenus sous le même numéro : le premier publié reste.
 */
export const FROZEN = new Set([
  'events',
  'document_versions',
  'document_template_versions',
  'meeting_minutes',
  'project_baselines',
  'import_rows',
  'migration_resolutions',
  'milestone_decisions',
  'trash_purges',
  'method_versions',
  'portfolio_request_decisions',
  'portfolio_arbitrations',
  'portfolio_arbitration_projects',
]);
const FROZEN_EXCEPT: Readonly<Record<string, readonly string[]>> = { method_versions: ['status', 'deprecated_at', 'deprecated_by', 'deprecation_reason'] };
/** Copies d'état : figées aussi, mais chaque poste en retire les fiches effacées pour de bon (`scrubPurgedJson`). Un fichier rangé ne change ni de place ni de contenu : le remplacer, c'est en joindre un autre. */
export const FROZEN_COLUMNS: Readonly<Record<string, readonly string[]>> = {
  project_migrations: ['snapshot'],
  document_details: ['working_path'],
  card_files: ['relative_path', 'sha256', 'size'],
  meeting_attachments: ['relative_path', 'sha256', 'size'],
};
const SCRUBBED: Readonly<Record<string, readonly string[]>> = { project_baselines: ['snapshot'], project_migrations: ['snapshot'], progress_reports: ['snapshot', 'annex', 'deck'] };

/** Révision d'une fiche citée par une autre table : chaque poste y met la sienne (`rev` ne voyage pas). */
const REVISION_OF: Readonly<Record<string, { column: string; item: string }>> = {
  proposals: { column: 'base_rev', item: 'target_item_id' },
  import_rows: { column: 'item_rev', item: 'item_id' },
};
/** Numéro d'événement cité : il voyage sous l'identifiant de l'événement. */
const EVENT_NUMBER: Readonly<Record<string, string>> = { project_migrations: 'event_seq' };

/** Références que le schéma ne déclare pas : une ligne sans sa fiche, son étiquette ou sa liste ne se montre pas ; un parent disparu se vide. */
const toItem: ForeignKeyInfo = { from: 'item_id', table: 'items', to: 'id' };
export const LOOSE_REFS: Readonly<Record<string, readonly ForeignKeyInfo[]>> = {
  items: [{ from: 'parent_id', table: 'items', to: 'id' }],
  links: [{ from: 'to_id', table: 'items', to: 'id' }],
  label_assignments: [toItem, { from: 'label_id', table: 'labels', to: 'id' }],
  board_placements: [toItem],
  board_done: [toItem],
  board_archived_cards: [toItem],
  // Un fichier de couverture disparu ne vide pas la colonne (elle exclut la couleur) : l'écran ne montre alors pas de couverture.
  board_card_covers: [toItem],
  board_column_looks: [{ from: 'column_id', table: 'board_columns', to: 'id' }],
  board_card_template_entries: [{ from: 'card_template_id', table: 'board_card_templates', to: 'id' }],
  board_card_template_labels: [{ from: 'card_template_id', table: 'board_card_templates', to: 'id' }],
  checklist_items: [{ from: 'list_id', table: 'checklist_lists', to: 'id' }],
  survey_defs: [{ from: 'meeting_id', table: 'items', to: 'id' }],
  runsheets: [toItem],
};

/** Contenus de fichiers cités par une ligne. */
const FILES: Readonly<Record<string, { sha256: string; size: string }>> = {
  card_files: { sha256: 'sha256', size: 'size' },
  meeting_attachments: { sha256: 'sha256', size: 'size' },
  document_versions: { sha256: 'sha256', size: 'size' },
  document_template_versions: { sha256: 'sha256', size: 'size' },
};

/**
 * Deux lignes reçues avec la même valeur unique. La plus ancienne garde la sienne ; pour les autres :
 * - `number` : prochain numéro libre ; `also` : colonnes qui le contiennent. `byAge` : des versions qui se suivent ; toutes se numérotent alors dans
 *   l'ordre où elles ont été écrites, pour que la plus récente reste la dernière ;
 * - `text` : même texte suivi de « (2) » ou « -2 » ;
 * - `hide` : la ligne ne se montre pas tant que l'autre est là ;
 * - `random` : la valeur contient un identifiant tiré au hasard, le cas n'arrive pas ; s'il arrivait, comme `hide` ;
 * - `apart` : deux périodes qui se chevauchent, de `columns[0]` à `columns[1]`, pour les mêmes valeurs de `per` : la plus récente ne se montre pas.
 */
export type UniqueRule =
  | { kind: 'number'; columns: readonly string[]; number: string; byAge?: true; also?: (row: Row, n: number) => Row }
  | { kind: 'text'; columns: readonly string[]; text: string; join: (text: string, n: number) => string }
  | { kind: 'hide' | 'random'; columns: readonly string[]; when?: (row: Row) => boolean }
  | { kind: 'apart'; columns: readonly [string, string]; per: readonly string[] };

const itemRef = (row: Row, n: number): Row => ({ ref: `${String(row.ref).replace(/-\d+$/, '')}-${n}` });
/** `v3-Titre.docx` : le numéro est dans le chemin du fichier, et dans son nom pour un document. */
const versionFile = (row: Row, n: number): Row => ({ file_name: String(row.file_name).replace(/^v\d+-/, `v${n}-`), relative_path: String(row.relative_path).replace(/\/v\d+-([^/]*)$/, `/v${n}-$1`) });
const templateFile = (row: Row, n: number): Row => ({ relative_path: versionFile(row, n).relative_path! });

export const UNIQUE_RULES: Readonly<Record<string, readonly UniqueRule[]>> = {
  items: [{ kind: 'number', columns: ['project_id', 'ref'], number: 'seq', also: itemRef }],
  projects: [{ kind: 'text', columns: ['code'], text: 'code', join: (t, n) => `${t}-${n}` }],
  project_baselines: [{ kind: 'number', columns: ['project_id', 'number'], number: 'number', byAge: true }],
  meeting_minutes: [{ kind: 'number', columns: ['meeting_id', 'version'], number: 'version', byAge: true }],
  document_versions: [
    { kind: 'number', columns: ['document_id', 'version'], number: 'version', byAge: true, also: versionFile },
    { kind: 'random', columns: ['relative_path'] },
  ],
  document_template_versions: [
    { kind: 'number', columns: ['template_id', 'version'], number: 'version', byAge: true, also: templateFile },
    { kind: 'random', columns: ['relative_path'] },
  ],
  import_mappings: [{ kind: 'text', columns: ['project_id', 'type_key', 'name'], text: 'name', join: (t, n) => `${t} (${n})` }],
  links: [{ kind: 'hide', columns: ['from_id', 'to_id', 'kind'] }],
  mailsend_phrases: [{ kind: 'hide', columns: ['project_id'] }],
  automation_runs: [{ kind: 'hide', columns: ['source_kind', 'source_id', 'occurrence_on'] }],
  survey_responses: [{ kind: 'hide', columns: ['survey_id', 'nonce'] }],
  survey_defs: [{ kind: 'random', columns: ['form_key'] }],
  form_defs: [{ kind: 'random', columns: ['form_key'] }],
  // La clé de vue d'un tableau ajouté est tirée de son identifiant.
  board_extra: [{ kind: 'random', columns: ['project_id', 'view_key'] }],
  meeting_attachments: [{ kind: 'random', columns: ['relative_path'] }],
  // L'identifiant est tiré du nom (`n:<empreinte>`) : le même nom donne la même ligne.
  people: [
    { kind: 'text', columns: ['name'], text: 'name', join: (t, n) => `${t} (${n})` },
    { kind: 'random', columns: ['me'] },
  ],
  timesheets_visas: [{ kind: 'apart', columns: ['period_start', 'period_end'], per: ['project_id', 'person_id'] }],
  // Deux administrateurs créent chacun leur « DEM-004 » : la plus récente prend le numéro suivant.
  // Une demande cachée ne prend pas de numéro : elle passe donc d'abord.
  portfolio_requests: [
    { kind: 'hide', columns: ['project_id'] },
    { kind: 'number', columns: ['seq'], number: 'seq', also: (_, n) => ({ ref: requestRef(n) }) },
    { kind: 'hide', columns: ['ref'] },
  ],
  portfolio_arbitrations: [
    { kind: 'number', columns: ['seq'], number: 'seq', also: (_, n) => ({ ref: arbitrationRef(n) }) },
    { kind: 'hide', columns: ['ref'] },
  ],
  workcal_people: [{ kind: 'random', columns: ['account'] }, { kind: 'random', columns: ['name'], when: (r) => r.account === null }],
};

export interface Reference {
  /** Colonnes d'ici et colonnes visées. */
  from: string[];
  table: string;
  to: string[];
  /** Vrai : la ligne ne se montre pas sans son parent ; faux : la colonne se vide. */
  required: boolean;
}

export interface ExchangedTable {
  name: string;
  scope: 'project' | 'time' | 'team' | 'admins';
  /** Chemins vers le projet ; vide pour une table de l'équipe ou des administrateurs. Une ligne ne part que si tous mènent au même projet. */
  paths: ProjectPath[];
  /** Clé d'échange. */
  key: string[];
  /** Colonnes échangées. */
  columns: string[];
  notNull: ReadonlySet<string>;
  /** Colonnes de nombres ; les autres sont du texte. */
  numeric: ReadonlySet<string>;
  split: ReadonlySet<string>;
  /** Textes réunis ligne à ligne, et leur longueur permise. */
  shared: Readonly<Record<string, number>>;
  /** Colonnes qui partent ensemble, par colonne. */
  together: ReadonlyMap<string, readonly string[]>;
  /** Colonnes qui ne font jamais un conflit : dates et auteurs d'une saisie, rang, numéro. */
  quiet: ReadonlySet<string>;
  /** Valeurs fermées (D-544) : la dernière l'emporte, et personne n'a à choisir entre deux textes illisibles. */
  silent: boolean;
  frozen: ReadonlySet<string>;
  scrubbed: readonly string[];
  /** Colonne de mise à la corbeille. */
  trash: string | null;
  hasRev: boolean;
  references: Reference[];
  unique: readonly UniqueRule[];
  file: { sha256: string; size: string } | null;
  revisionOf: { column: string; item: string } | null;
  eventNumber: string | null;
  /** Ce que ce poste ajoute aux lignes reçues, et fait de celles qui viennent d'être écrites. */
  received: ReceivedRows | null;
  /** La ligne part-elle ? Selon ses seules valeurs. */
  travels(row: Row): boolean;
}

export interface Catalog {
  /** Parents d'abord. */
  tables: ExchangedTable[];
  byName: ReadonlyMap<string, ExchangedTable>;
  /** Références vers une table, pour retrouver les enfants d'une ligne retirée. */
  childrenOf: ReadonlyMap<string, readonly { table: ExchangedTable; reference: Reference }[]>;
}

/** Ordre stable où chaque table vient après celles qu'elle cite, y compris le Journal pour un numéro d'événement. */
function parentsFirst(tables: readonly ExchangedTable[]): ExchangedTable[] {
  const byName = new Map(tables.map((t) => [t.name, t]));
  const out = new Set<ExchangedTable>();
  const visiting = new Set<ExchangedTable>();
  const visit = (t: ExchangedTable): void => {
    if (out.has(t)) return;
    if (visiting.has(t)) throw new Error(`Références en boucle entre tables échangées : ${t.name}.`);
    visiting.add(t);
    for (const name of [...t.references.map((r) => r.table), ...(t.eventNumber === null ? [] : ['events'])]) if (name !== t.name) visit(byName.get(name)!);
    out.add(t);
  };
  tables.forEach(visit);
  return [...out];
}

const QUIET = /_(at|by)$|_account_id$|_actor_id$/;
/**
 * `device` : l'ordinateur chargé d'un automatisme (D-603) ; le dernier réglage l'emporte, et personne n'a à choisir entre deux identifiants.
 * `settled_ids` : de même pour un fil de commentaires réglé (D-1390).
 */
const QUIET_NAMES = new Set(['rank', 'plan_rank', 'position', 'ref', 'seq', 'updated_at', 'updated_by', 'device', 'settled_ids']);

export function buildCatalog(db: Pick<Db, 'all'>, modules: readonly BackendModule[]): Catalog {
  const schema = readSchema(db);
  const { classes } = classifyTables(modules, schema);
  const eventKinds = new Set(stationDataOf(modules).eventKinds);
  const received = new Map(modules.flatMap((m) => Object.entries(m.replication?.received ?? {})));
  const declaredStation = modules.flatMap((m) => m.replication?.stationColumns ?? []);
  const names = [...schema.keys()].filter((n) => (classes.get(n)?.kind === 'carried' && !(n in KEPT_HERE)) || (TEAM_TABLES as readonly string[]).includes(n) || n in TIME_TABLES || isAdminTable(n));
  const exchanged = new Set(names);

  const travels = (name: string): ((row: Row) => boolean) => {
    if (name === 'events') return (r) => r.project_id !== null && !isStationHistory({ action: String(r.action), entity_kind: String(r.entity_kind) }, eventKinds);
    // Un brouillon reste chez son auteur jusqu'à sa publication.
    if (name === 'method_versions') return (r) => r.status !== 'draft';
    if (name === 'document_template_versions') return (r) => r.status === 'published';
    return () => true;
  };

  const tables = parentsFirst(orderByDependencies(names, schema).map((name): ExchangedTable => {
    const info = schema.get(name)!;
    const cls = classes.get(name)!;
    const scope = cls.kind === 'carried' ? cls.scope : null;
    const station = new Set([...(STATION[name] ?? []), ...Object.keys(received.get(name)?.own ?? {}), ...declaredStation.filter((c) => c.table === name).map((c) => c.column)]);
    const all = info.columns.map((c) => c.name);
    const revision = REVISION_OF[name] ?? null;
    const columns = all.filter((c) => c !== 'rev' && !station.has(c) && c !== revision?.column);
    const together = new Map<string, readonly string[]>();
    for (const c of columns) if (c.endsWith('_at') && columns.includes(`${c.slice(0, -3)}_by`)) for (const x of [c, `${c.slice(0, -3)}_by`]) together.set(x, [c, `${c.slice(0, -3)}_by`]);
    for (const group of TOGETHER[name] ?? []) for (const c of group) together.set(c, group);
    // Un automatisme s'écrit avec tout son réglage (D-535).
    for (const c of columns) if (writtenWith(name, c).length > 0) together.set(c, [...new Set([...(together.get(c) ?? []), ...writtenWith(name, c)])]);
    const quiet = new Set(columns.filter((c) => QUIET.test(c) || QUIET_NAMES.has(c)));
    const trash = columns.includes('deleted_at') ? 'deleted_at' : null;
    const notNull = new Set(info.columns.filter((c) => c.notNull || c.pk > 0).map((c) => c.name));
    // Clés étrangères sur plusieurs colonnes (`method_key`, `method_version`) : une par table visée dans ce schéma.
    const grouped = new Map<string, ForeignKeyInfo[]>();
    for (const fk of info.foreignKeys) {
      const composite = primaryKeyOf(schema.get(fk.table)!).length > 1;
      const id = composite ? fk.table : `${fk.table} ${fk.from}`;
      grouped.set(id, [...(grouped.get(id) ?? []), fk]);
    }
    const references = [...grouped.values(), ...(LOOSE_REFS[name] ?? []).map((r) => [r])]
      .filter((list) => exchanged.has(list[0]!.table))
      .map((list) => ({ from: list.map((f) => f.from), table: list[0]!.table, to: list.map((f) => f.to ?? primaryKeyOf(schema.get(f.table)!)[0]!), required: list.some((f) => notNull.has(f.from)) }));
    const free = FROZEN_EXCEPT[name] ?? [];
    return {
      name,
      scope: name in TIME_TABLES ? 'time' : isAdminTable(name) ? 'admins' : scope ? 'project' : 'team',
      paths: name in TIME_TABLES ? [...TIME_TABLES[name]!] : scope?.kind === 'project' ? [scope.project] : scope?.kind === 'link' ? [...scope.ends] : [],
      key: name === 'events' ? ['id'] : primaryKeyOf(info),
      columns,
      notNull,
      numeric: new Set(info.columns.filter((c) => /INT|REAL|NUM/i.test(c.type)).map((c) => c.name)),
      split: new Set(SPLIT[name] ?? []),
      shared: SHARED_TEXTS[name] ?? {},
      together,
      quiet,
      silent: isSealedTable(name),
      frozen: new Set(FROZEN.has(name) ? columns.filter((c) => !free.includes(c)) : (FROZEN_COLUMNS[name] ?? [])),
      scrubbed: SCRUBBED[name] ?? [],
      trash,
      hasRev: all.includes('rev'),
      references,
      unique: UNIQUE_RULES[name] ?? [],
      file: FILES[name] ?? null,
      revisionOf: revision,
      eventNumber: EVENT_NUMBER[name] ?? null,
      received: received.get(name) ?? null,
      travels: travels(name),
    };
  }));

  const childrenOf = new Map<string, { table: ExchangedTable; reference: Reference }[]>();
  for (const table of tables) for (const reference of table.references) childrenOf.set(reference.table, [...(childrenOf.get(reference.table) ?? []), { table, reference }]);
  return { tables, byName: new Map(tables.map((t) => [t.name, t])), childrenOf };
}
