/**
 * Export lisible de toutes les données de l'espace (UC-03, D-02 « quitter l'outil avec ses données »),
 * format JSON « project-os/export » v1, documenté dans le fichier lui-même (clé `documentation`) et dans
 * docs/chantiers/A-resilience.md. Lecture par les services du noyau ; aucune écriture dans l'espace.
 *
 * CH-100 (levée de la limite CH-85) : le document est sérialisé **au fil de l'eau** dans l'enveloppe
 * POSENC — ou, export en clair choisi après avertissement (REV-DE-2, SAV-1), directement dans le fichier —
 * chaque section est écrite élément par élément, jamais le document entier en un seul tampon
 * mémoire. La sortie produite est octet-pour-octet la forme `JSON.stringify(doc, null, 2)` de l'écriture
 * en mémoire historique (mêmes clés, même ordre, même indentation 2) : les lecteurs existants
 * (`decryptPayload`, tests, consommateurs tiers) restent compatibles.
 */
import { createHash } from 'node:crypto';
import { closeSync, fsyncSync, openSync, readSync, statSync, writeSync } from 'node:fs';
import { basename } from 'node:path';
import type { ExportResult } from '../../../core/contracts/api/backup';
import type { Change, HistoryEvent, Item, Link, LinkEnd, MethodVersionRecord, Project, Proposal } from '../../../core/contracts/entities';
import type { StateCategory } from '../../../core/contracts/method';
import { isSecretRow } from '../../workspace/recovery-file';
import type { WorkspaceSession } from '../../workspace/session';
import { quoteIdent, type Db } from '../../db/sqlite';
import { fsErrorMessage } from '../../../core/backup/errors';
import { PosError } from '../../../core/contracts/errors';
import { streamExportFile, type ExportTarget, type ExportWritten } from '../../util/export-target';
import { isDiskFull } from '../../util/errors';
import { parseJson } from '../../util/json';
import { buildExportAnonymizer, type ExportAnonymizer } from './anonymize';
import { isWhole, keptContentsOf, type KeptContents } from '../../workspace/kept-contents';
import { workspacePaths } from '../../workspace/layout';
import { listManagedFiles, storedDocuments } from './archive';
import { newStationWork, requireRoom } from './away';
import { PosencEncryptor, PosencSink, type PosencKind } from './crypto';
import { finishTemp, throwIfAborted, yieldToLoop, type RunControl } from './operation';
import { frozenCopy } from './snapshot';

export const EXPORT_FORMAT = 'project-os/export';
export const EXPORT_FORMAT_VERSION = 1;

export const DOCUMENTATION = {
  format: 'Export lisible Project OS. Toutes les dates sont en ISO 8601 UTC ; les identifiants sont des UUID v7 stables.',
  workspace: 'Identité de l’Espace de travail : identifiant, nom, date de création, modules installés.',
  methods: 'Toutes les versions de méthodes (publiées et brouillons), avec leur définition complète « project-os/method » et leur empreinte SHA-256.',
  projects: 'Projets : méthode épinglée (clé et version), statut, valeurs des champs, révision.',
  items: 'Objets de tous les projets (y compris supprimés logiquement, deletedAt renseigné) : type, référence lisible, titre, état, champs, provenance, révision.',
  links: 'Liens typés entre objets (fromId → toId, genre).',
  proposals: 'Propositions (réunion, import, IA, extension) : création, modification ou changement d’état d’un objet, et leur décision (par une personne, ou application par une politique : politique, opération et compte).',
  events: 'Historique complet en ajout seul, dans l’ordre (seq) : auteur, date, action, changements avant/après, données.',
  files: 'Inventaire des fichiers gérés (chemin relatif au dossier de l’Espace de travail, taille, SHA-256). Leur contenu figure dans la sauvegarde .posbackup (format chiffré POSENC) ou dans le dossier de l’Espace de travail.',
  tables:
    'Toutes les autres tables de l’Espace de travail, ligne à ligne, triées par nom (colonnes telles qu’enregistrées ; un texte JSON reste un texte ; un contenu binaire est donné en base64) : étapes, décisions et dates prévues des jalons, références (instantanés), migrations de méthode des projets, compteurs de références, réunions, documents et modèles, capacités, lots d’import, extensions, connecteurs, et les tables des modules à venir. Les données propres au poste ne sont jamais dans un export (la sauvegarde complète les garde) : les réponses brutes d’un sondage anonyme encore ouvert, les notes privées des réunions, les tâches personnelles et le plan du jour, les personnes reconnues par ce poste, la règle de conservation des projets (durée, projets gelés), les dossiers de projet et le registre des échanges de l’équipe. Les lignes « cle_de_secours » (clé de secours de l’Espace de travail), « cle_des_projets » (clé des dossiers de projet) et « cle_du_magasin » (clé des fichiers gardés) de la table « workspace_meta » n’y sont pas non plus.',
};

/** Tables déjà reprises ci-dessus sous une forme structurée ; toutes les autres le sont ligne à ligne (écart EC-28). */
const STRUCTURED_TABLES = new Set(['method_versions', 'projects', 'items', 'links', 'proposals', 'events']);

/**
 * Tables propres à ce poste, jamais exportées (F1B, D-88) : `project_signers` garde les personnes que CET ordinateur a reconnues (nom confirmé,
 * empreinte de leur ordinateur) ; la confiance ne se transporte pas avec un export, et l'anonymisation ne saurait en couvrir les noms.
 *
 * Intégration D-260 (réponses du propriétaire : « Garder et prévenir », « Garder et le dire ») — jamais dans un export, complet ou
 * anonymisé ; la **sauvegarde complète** les garde, et l'écran de sauvegarde le dit :
 * - `survey_ballot_answers`, `survey_ballot_counts` (SONDAGES D2) : réponses brutes et nombre de bulletins d'un sondage anonyme encore
 *   ouvert, propres au poste de l'urne ;
 * - `meeting_private_notes` (r3-avant, D-299) : notes privées de l'animateur, propres au poste.
 * - `meeting_unsaved_copies` (SAP-01, audit du 21/12/2026) : copies de secours des saisies non enregistrées, propres au poste.
 * - `ui_unsaved_copies` (FDP-04, même audit) : saisies mises à l'abri avant le verrouillage de l'espace, propres au poste.
 * - `ui_drafts` : brouillons d'un document ou d'un commentaire gardés pendant l'écriture, propres au poste.
 *
 * `trash_files` (D-1031) : pièces jointes retirées sur ce poste, encore dans sa corbeille.
 *
 * `trash_pending_files`, `retention_*` (D-469) : fichiers encore à retirer d'un projet effacé ; règle de conservation de ce poste, projets
 * annoncés, gelés (motif libre) et comptes rendus d'effacement. Une règle d'effacement ne se transporte pas avec des données.
 *
 * `project_folders` et `project_folder_*` (D-485) : chemin du dossier de chaque projet, valable sur ce poste seulement et qui peut porter un nom de compte.
 *
 * `project_copy_*` et `project_copies` (D-485) : clés enfermées des dossiers de projet, empreintes des postes qui y ont signé, copies posées et chemin des dossiers ; sans la base, elles ne servent à rien.
 *
 * `stored_contents` (D-500) : empreintes des contenus gardés par l'application ; elles confirmeraient un contenu deviné.
 * `project_*_aside` et `project_takes_begun` (D-485) : ce qu'une reprise a mis de côté, dont un brouillon tiré d'un enregistrement, et reprises pas finies sur ce poste.
 *
 * `team_*` (D-532) : registre des changements échangés avec l'équipe, copie des mêmes lignes ; il ne sert qu'à l'ordinateur qui l'a écrit.
 *
 * `template_versions` (D-738) : états précédents des modèles, propres au poste.
 *
 * `search_scans` (D-1084) : texte reconnu sur les scans, propre au poste ; il porte les noms écrits sur le papier et se relit dans les fichiers.
 *
 * `provider_reading_proposals` (D-1141) : propositions de Claude ou de ChatGPT que la personne n'a pas acceptées, propres au poste.
 *
 * `event_chain` (D-397) : empreintes du Journal. Celle du contenu d'une ligne effacée définitivement (D-326) permettrait de confirmer
 * un contenu deviné, celles des lignes renommées par l'anonymisation de retrouver les noms : jamais dans un export.
 */
export const STATION_ONLY_TABLES: ReadonlySet<string> = new Set(['project_signers', 'team_self', 'team_acts', 'team_invitations', 'team_sheets', 'team_kept', 'team_given', 'survey_ballot_answers', 'survey_ballot_counts', 'meeting_private_notes', 'meeting_unsaved_copies', 'ui_unsaved_copies', 'myday_tasks', 'myday_plan', 'myday_timer', 'myday_follows', 'document_origin_marks', 'template_origin_marks', 'event_chain', 'stored_contents', 'trash_pending_files', 'trash_files', 'retention_rule', 'retention_announcements', 'retention_holds', 'retention_reports', 'project_folders', 'project_folder_asides', 'project_folder_drawings', 'project_folder_files', 'project_folder_minutes', 'project_folder_move_files', 'project_folder_moves', 'project_folder_removals', 'project_folder_traces', 'project_copy_keys', 'project_copy_own_signatures', 'project_copies', 'project_copy_folders', 'project_copy_versions', 'project_events_aside', 'project_rows_aside', 'project_files_aside', 'project_takes_begun', 'team_scopes', 'team_writer', 'team_seens', 'team_ops', 'team_rows', 'team_heads', 'team_texts', 'team_aside', 'team_conflicts', 'team_purged', 'team_book', 'team_sent', 'team_looked', 'team_links', 'team_kept', 'team_given', 'team_unsent', 'team_files_sent', 'team_files_known', 'team_files_doubted', 'team_files_posed', 'team_review_kept', 'team_review_read', 'team_review_redone', 'team_notices_seen', 'team_shown_notes', 'team_drawn_keys', 'ui_drafts', 'connector_secrets_to_forget', 'connector_checks', 'connector_channel_autos', 'connector_channel_waiting', 'template_versions', 'search_scans', 'provider_reading_proposals']);

type TableDump = { name: string; columns: string[]; rows: Record<string, unknown>[] };

/**
 * Section « tables ligne à ligne » du document : `rows` est un itérable — paresseux (pages SQL)
 * pour l'export complet, matérialisé pour l'export anonymisé dont l'annuaire balaie tout.
 */
interface TableSection {
  name: string;
  columns: string[];
  rows: Iterable<Record<string, unknown>>;
}

/** Noms des tables de l'espace hors sections structurées (tables virtuelles et shadow exclues plus bas). */
function listOtherTableMeta(s: WorkspaceSession): { name: string; sql: string | null }[] {
  return s.db.all<{ name: string; sql: string | null }>("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY name");
}

const isShadow = (all: { name: string; sql: string | null }[], name: string): boolean => {
  const virtual = all.filter((t) => /^\s*CREATE\s+VIRTUAL\s+TABLE/i.test(t.sql ?? '')).map((t) => t.name);
  return virtual.some((v) => name === v || name.startsWith(`${v}_`));
};

/** Une ligne de table exportée : contenu binaire en `{ base64 }`, autres valeurs telles qu'enregistrées. */
const toDumpRow = (columns: string[], row: Record<string, unknown>): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const c of columns) {
    const v = row[c];
    out[c] = v instanceof Uint8Array ? { base64: Buffer.from(v).toString('base64') } : v;
  }
  return out;
};

/** Tables de l'espace hors sections structurées : tables virtuelles et tables internes de SQLite exclues. */
function otherTables(s: WorkspaceSession): TableDump[] {
  const all = listOtherTableMeta(s);
  return all
    .filter((t) => !STRUCTURED_TABLES.has(t.name) && !STATION_ONLY_TABLES.has(t.name) && !isShadow(all, t.name))
    .map((t) => {
      const quoted = quoteIdent(t.name);
      const columns = s.db.all<{ name: string }>(`PRAGMA table_info(${quoted})`).map((c) => c.name);
      const rows = s.db
        .all<Record<string, unknown>>(`SELECT * FROM ${quoted} ORDER BY rowid`)
        .filter((row) => !isSecretRow(t.name, row))
        .map((row) => toDumpRow(columns, row));
      return { name: t.name, columns, rows };
    });
}

/** Taille d'une page de lignes lues par table (export en flux : mémoire bornée à une page). */
const TABLE_ROW_PAGE = 500;
/** Place d'une ligne dans sa table, lue avec elle ; jamais écrite dans l'export (`toDumpRow` ne prend que les colonnes de la table). */
const ROW_AT = 'project-os:rowid';

/**
 * Variante en flux de `otherTables` : même ordre (nom de table, `rowid`), mêmes lignes transformées,
 * mais chaque table rend ses lignes par pages de `TABLE_ROW_PAGE` — jamais une table entière en mémoire.
 */
function* otherTablesStreaming(s: WorkspaceSession): Generator<TableSection> {
  const all = listOtherTableMeta(s);
  for (const t of all) {
    if (STRUCTURED_TABLES.has(t.name) || STATION_ONLY_TABLES.has(t.name) || isShadow(all, t.name)) continue;
    const quoted = quoteIdent(t.name);
    const columns = s.db.all<{ name: string }>(`PRAGMA table_info(${quoted})`).map((c) => c.name);
    const rows = function* (): Generator<Record<string, unknown>> {
      // Reprise après la dernière ligne lue, jamais au rang suivant : une ligne n'est ni sautée ni relue, et la fin ne se paie pas plus cher.
      for (let after: unknown = null; ; ) {
        const [where, from] = after === null ? ['', []] : ['WHERE rowid > ?', [after]];
        const page = s.db.all<Record<string, unknown>>(`SELECT rowid AS ${quoteIdent(ROW_AT)}, * FROM ${quoted} ${where} ORDER BY rowid LIMIT ?`, ...from, TABLE_ROW_PAGE);
        for (const row of page) if (!isSecretRow(t.name, row)) yield toDumpRow(columns, row);
        if (page.length < TABLE_ROW_PAGE) return;
        after = page[page.length - 1]![ROW_AT];
      }
    };
    yield { name: t.name, columns, rows: rows() };
  }
}

/* ------------------------------------------------------------------ événements en flux (ordre seq) */

/**
 * Miroir de `toEvent`/`withEnd` (`modules/core/history.ts`) appliqué à une lecture **ascendante**
 * paginée : `history.list` ne sert que `seq` décroissant alors que le document exige l'ordre `seq`
 * croissant — la pagination directe borne la mémoire à une page au lieu de tout matérialiser.
 * Toute évolution de la forme d'un événement doit être répercutée des deux côtés (verrouillée par
 * l'essai qui compare chaque événement du flux à `history.list`).
 */
interface EventRow {
  seq: number;
  id: string;
  at: string;
  actor_id: string | null;
  actor_name: string | null;
  project_id: string | null;
  entity_kind: string;
  entity_id: string;
  action: string;
  changes: string;
  data: string | null;
  correlation_id: string | null;
}

interface LinkEndRow {
  item_id: string;
  project_id: string;
  ref: string | null;
  title: string | null;
  state_label: string | null;
  category: string | null;
  deleted: number | null;
  computed_at: string | null;
}

const toLinkEnd = (r: LinkEndRow): LinkEnd => ({
  itemId: r.item_id,
  projectId: r.project_id,
  ref: r.ref ?? '',
  title: r.title ?? '',
  stateLabel: r.state_label,
  category: (r.category ?? null) as StateCategory | null,
  deleted: r.deleted === 1,
  computedAt: r.computed_at ?? '',
});

/** `HistoryService.withEnd`, à l'identique : extrémité `link_ends` jointe au détail d'un lien. */
function withLinkEnd(s: WorkspaceSession, ev: HistoryEvent): HistoryEvent {
  if (ev.entityKind !== 'link' || !ev.data || typeof ev.data !== 'object') return ev;
  const data = ev.data as Record<string, unknown> & { toId?: unknown; toEnd?: unknown };
  if (typeof data.toId !== 'string' || data.toEnd !== undefined) return ev;
  const r = s.db.get<LinkEndRow>(
    `SELECT e.item_id, e.project_id, e.ref, e.title, e.state_label, e.category, e.deleted, e.computed_at
     FROM link_ends e
     WHERE e.link_id = ? AND e.item_id = ? AND NOT EXISTS (SELECT 1 FROM items i WHERE i.id = e.item_id)
     LIMIT 1`,
    ev.entityId,
    data.toId,
  );
  return r ? { ...ev, data: { ...data, toEnd: toLinkEnd(r) } } : ev;
}

/** Événements dans l'ordre `seq` croissant, par pages — mêmes valeurs que `history.list` renversé. */
function* eventsAsc(s: WorkspaceSession, pageSize = 1000): Generator<HistoryEvent> {
  for (let after = 0; ; ) {
    const page = s.db.all<EventRow>('SELECT * FROM events WHERE seq > ? ORDER BY seq LIMIT ?', after, pageSize);
    for (const r of page) {
      yield withLinkEnd(s, {
        seq: Number(r.seq),
        id: r.id,
        at: r.at,
        actorId: r.actor_id,
        actorName: r.actor_name,
        projectId: r.project_id,
        entityKind: r.entity_kind,
        entityId: r.entity_id,
        action: r.action,
        changes: parseJson<Change[]>(r.changes, []),
        data: parseJson<unknown>(r.data, null),
        correlationId: r.correlation_id,
      });
    }
    if (page.length < pageSize) return;
    after = page[page.length - 1]!.seq;
  }
}

/* ------------------------------------------------------------------ écriture en flux */

/** Émetteur de fragments texte du document (JSON ou CSV). */
export type TextEmit = (chunk: string) => void;

/**
 * Tampon de sortie texte → blocs d'écriture : borne la mémoire à ~256 Kio et évite un appel
 * système par élément — les fragments arrivent par ligne ou par objet, parfois très petits.
 */
const EMIT_FLUSH_BYTES = 256 * 1024;

class BufferedEmit {
  private chunks: string[] = [];
  private size = 0;

  constructor(private readonly out: (b: Buffer) => void) {}

  write(s: string): void {
    this.chunks.push(s);
    this.size += s.length;
    if (this.size >= EMIT_FLUSH_BYTES) this.flush();
  }

  flush(): void {
    if (this.size === 0) return;
    const b = Buffer.from(this.chunks.join(''), 'utf8');
    this.chunks = [];
    this.size = 0;
    this.out(b);
  }
}

/**
 * Une erreur du système de fichiers connue (disque plein, quota, support en lecture seule, accès refusé…) pendant l'écriture
 * d'un export est dite telle quelle, à la suite du message de l'échec (les sauvegardes font de même) ; autre erreur : inchangée.
 */
export function explainWriteFailure(e: unknown, failure: string): unknown {
  if (PosError.is(e)) return e;
  const code = (e as NodeJS.ErrnoException | undefined)?.code;
  const known = fsErrorMessage(code);
  return known ? new PosError('VALIDATION', `${failure} ${known}`, { code, message: e instanceof Error ? e.message : String(e) }) : e;
}

/**
 * Écrit un export texte chiffré **en flux** (enveloppe POSENC `kind`, jamais de clair sur disque) :
 * puits `PosencSink` sur le temporaire de `streamExportFile`, `produce` émet le contenu par
 * fragments, puis le bloc authentifié terminal et la synchronisation disque concluent. Interrompu
 * (annulation, erreur) : le temporaire est supprimé par `streamExportFile`, rien de partiel ne
 * subsiste à la destination.
 */
export async function writePosencExport(
  target: ExportTarget,
  kind: PosencKind,
  password: string,
  failure: string,
  produce: (emit: TextEmit) => void | Promise<void>,
): Promise<ExportWritten> {
  return streamExportFile(target, failure, async (temp) => {
    const sink = new PosencSink(temp, new PosencEncryptor({ kind, password }));
    const out = new BufferedEmit((b) => sink.write(b));
    try {
      await produce((s) => out.write(s));
      out.flush();
      sink.finish();
      sink.fsync();
    } catch (e) {
      throw explainWriteFailure(e, failure);
    } finally {
      sink.close();
    }
  });
}

/**
 * Écrit un export texte **en clair** en flux (REV-DE-2, chantier SAV) : seulement quand la personne l'a choisi
 * après un avertissement (`backup.exportData` avec `plain: true`). Même aide commune que l'export chiffré
 * (`streamExportFile`, R-41 : temporaire exclusif propre à l'appel, publication sans remplacement non
 * confirmé) ; le producteur n'écrit que dans le temporaire fourni. Interrompu : temporaire supprimé, rien à
 * la destination. Limite écrite (demande D-9) : après un arrêt brutal du processus, le temporaire en clair
 * peut rester dans le dossier de destination.
 */
export async function writePlainExport(
  target: ExportTarget,
  failure: string,
  produce: (emit: TextEmit) => void | Promise<void>,
): Promise<ExportWritten> {
  return streamExportFile(target, failure, async (temp) => {
    const fd = openSync(temp, 'wx', 0o600);
    try {
      const out = new BufferedEmit((b) => {
        let done = 0;
        while (done < b.length) done += writeSync(fd, b, done, b.length - done);
      });
      await produce((s) => out.write(s));
      out.flush();
      fsyncSync(fd);
    } catch (e) {
      throw explainWriteFailure(e, failure);
    } finally {
      closeSync(fd);
    }
  });
}

/* ------------------------------------------------------------------ sérialiseur JSON en flux */

/** `JSON.stringify(v, null, 2)` dont les lignes après la première portent `prefix` (indentation courante). */
const jsonAt = (v: unknown, prefix: string): string => (JSON.stringify(v, null, 2) ?? 'null').split('\n').join(`\n${prefix}`);

/** `"name": valeur` à l'indentation courante ; `trailingComma` ajoute la virgule de séparation. */
function emitProp(emit: TextEmit, indent: string, name: string, v: unknown, trailingComma: boolean): void {
  emit(`${indent}${JSON.stringify(name)}: ${jsonAt(v, indent)}`);
  if (trailingComma) emit(',');
}

/**
 * `[ … ]` avec éléments sérialisés un à un, dans l'ordre de l'itérable — forme identique à
 * `JSON.stringify` (virgule et retour à la ligne par élément, `[]` quand vide). `tick` rend la
 * main et vérifie l'annulation tous les 64 éléments. Rend le nombre d'éléments écrits.
 */
async function emitArray<T>(
  emit: TextEmit,
  indent: string,
  elements: Iterable<T>,
  transform: (e: T) => unknown,
  tick: () => Promise<void>,
): Promise<number> {
  const inner = `${indent}  `;
  emit('[');
  let n = 0;
  for (const e of elements) {
    emit(n === 0 ? '\n' : ',\n');
    emit(inner + jsonAt(transform(e), inner));
    n++;
    if ((n & 63) === 0) await tick();
  }
  emit(n === 0 ? ']' : `\n${indent}]`);
  return n;
}

/**
 * Section `tables` : chaque objet `{name, columns, rows}` est écrit champ par champ et ses lignes
 * une à une — une grosse table ne matérialise jamais sa forme JSON complète.
 */
async function emitTables(
  emit: TextEmit,
  indent: string,
  tables: Iterable<TableSection>,
  transform: (e: any) => any,
  tick: () => Promise<void>,
): Promise<number> {
  const inner = `${indent}  `;
  const propIndent = `${inner}  `;
  emit('[');
  let n = 0;
  for (const t of tables) {
    emit(n === 0 ? '\n' : ',\n');
    emit(`${inner}{`);
    emit(`\n${propIndent}"name": ${JSON.stringify(transform(t.name))},`);
    emit(`\n${propIndent}"columns": ${jsonAt(transform(t.columns), propIndent)},`);
    emit(`\n${propIndent}"rows": `);
    await emitArray(emit, propIndent, t.rows, transform, tick);
    emit(`\n${inner}}`);
    n++;
    if ((n & 63) === 0) await tick();
  }
  emit(n === 0 ? ']' : `\n${indent}]`);
  return n;
}

/** Sections ordonnées du document `project-os/export` (ordre fixe du format, documenté). */
interface ExportSections {
  methods: Iterable<MethodVersionRecord>;
  projects: Iterable<Project>;
  items: Iterable<Item>;
  links: Iterable<Link>;
  proposals: Iterable<Proposal>;
  events: Iterable<HistoryEvent>;
  files: { path: string; size: number; sha256: string }[];
  tables: Iterable<TableSection>;
}

/**
 * Écrit le document `project-os/export` v1 dans `emit`, octet-pour-octet à la forme
 * `JSON.stringify(doc, null, 2)` : en-tête scalaire, `documentation`, `workspace`, puis les
 * sections ordonnées — `methods`, `projects`, `items`, `links`, `proposals`, `events`, `files`,
 * `tables` — et `anonymized` en dernier quand l'export est anonymisé (EC-61 bis). `transform`
 * applique le pseudonymage par élément ; identité sinon.
 */
async function writeExportDocument(
  emit: TextEmit,
  s: WorkspaceSession,
  doc: {
    exportedAt: string;
    documentation: Record<string, unknown>;
    anonymized: boolean;
    sections: ExportSections;
  },
  transform: (e: any) => any,
  ctl: RunControl | undefined,
): Promise<ExportResult['counts']> {
  const i1 = '  ';
  const tick = async () => {
    await yieldToLoop();
    throwIfAborted(ctl);
  };
  const counts: ExportResult['counts'] = { methods: 0, projects: 0, items: 0, links: 0, proposals: 0, events: 0, files: 0, tables: 0 };
  emit('{\n');
  emitProp(emit, i1, 'format', EXPORT_FORMAT, true);
  emit('\n');
  emitProp(emit, i1, 'formatVersion', EXPORT_FORMAT_VERSION, true);
  emit('\n');
  emitProp(emit, i1, 'exportedAt', doc.exportedAt, true);
  emit('\n');
  emitProp(emit, i1, 'exportedBy', transform(s.actor), true);
  emit('\n');
  emitProp(emit, i1, 'appVersion', s.appVersion, true);
  emit('\n');
  emitProp(emit, i1, 'documentation', transform(doc.documentation), true);
  emit('\n');
  emitProp(emit, i1, 'workspace', transform({
    id: s.info.id,
    name: s.info.name,
    createdAt: s.info.createdAt,
    formatVersion: s.info.formatVersion,
    modules: s.info.modules,
  }), true);
  emit('\n');
  emit(`${i1}"methods": `);
  counts.methods = await emitArray(emit, i1, doc.sections.methods, transform, tick);
  emit(',\n');
  emit(`${i1}"projects": `);
  counts.projects = await emitArray(emit, i1, doc.sections.projects, transform, tick);
  emit(',\n');
  emit(`${i1}"items": `);
  counts.items = await emitArray(emit, i1, doc.sections.items, transform, tick);
  emit(',\n');
  emit(`${i1}"links": `);
  counts.links = await emitArray(emit, i1, doc.sections.links, transform, tick);
  emit(',\n');
  emit(`${i1}"proposals": `);
  counts.proposals = await emitArray(emit, i1, doc.sections.proposals, transform, tick);
  emit(',\n');
  emit(`${i1}"events": `);
  counts.events = await emitArray(emit, i1, doc.sections.events, transform, tick);
  emit(',\n');
  emit(`${i1}"files": `);
  counts.files = await emitArray(emit, i1, doc.sections.files, transform, tick);
  emit(',\n');
  emit(`${i1}"tables": `);
  counts.tables = await emitTables(emit, i1, doc.sections.tables, transform, tick);
  if (doc.anonymized) {
    emit(',\n');
    emit(`${i1}"anonymized": true`);
  }
  emit('\n}');
  return counts;
}

/**
 * Phrase de `documentation` quand l'export est anonymisé (EC-61 bis) : le fichier le déclare lui-même
 * (`anonymized: true` à la racine + cette explication).
 */
const ANONYMIZATION_DOC =
  'Export anonymisé (EC-61 bis) : les identifiants et les noms des comptes autres que celui de l’exportateur sont remplacés par des pseudonymes stables — « Personne 1 », « Personne 2 »… — identiques dans tout le document (sections structurées et tables ligne à ligne, textes libres compris). Les adresses électroniques (destinataires des courriels envoyés, adresses des comptes, identifiants de connexion, adresses citées dans un texte) sont remplacées par des adresses fictives « personne-N » du domaine réservé anonyme.invalid : la même adresse reçoit partout la même adresse fictive, avec le numéro de sa personne quand elle est connue. Le libellé d’un compte de courriel ou d’une connexion reçoit lui aussi un pseudonyme. Sont retirés (valeur vide) : le montant du taux d’une personne, l’empreinte de son nom, et les paramètres des opérations du journal du poste restées sur ce poste (propres au poste, interrompues ou en attente d’envoi). Toute chaîne du document est traitée, quelle que soit sa clé : une valeur de structure (nom d’une table ou d’une colonne, clé d’un type, état) égale à un nom relevé est remplacée elle aussi, de même qu’un segment d’un identifiant technique égal à ce nom (avec le titre « people », « people_aliases » devient « Personne N_aliases »). Les clés des objets suivent la même règle : une clé qui porte un nom relevé est remplacée ; si deux clés d’un même objet tombent sur le même texte, la deuxième reçoit le suffixe « (2) », la suivante « (3) » (dans un JSON rangé en texte, elles portent le même texte, sans suffixe). Un nom relevé est remplacé entre bornes de mot. Un nom de plusieurs mots (nom, titre ou libellé) l’est quelle que soit sa casse et quel que soit le blanc entre ses mots : espace, espace insécable, tabulation, retour à la ligne réel ou échappé (« \\n ») — quarante au plus ; un nom d’un seul mot, un nombre et un identifiant le sont dans leur écriture exacte (même casse, mêmes blancs : un numéro de téléphone relevé « 04 65 71 55 55 » reste s’il est écrit avec d’autres espaces) ; l’identifiant technique d’un compte est aussi remplacé écrit tout en majuscules. Un titre ou un libellé fait de mots courants fait remplacer ces mots partout où ils se suivent, quelle que soit leur casse. Une autre casse du nom d’un compte, écrite là où l’on désigne une personne ou dans le titre d’une partie prenante, reçoit le numéro de ce compte ; rangée à part dans la liste des personnes ou dans les jours de travail, elle garde son propre numéro. Un nom est remplacé aussi : juste après une élision — l’, d’, j’, m’, n’, s’, t’, c’, qu’, jusqu’, lorsqu’, puisqu’, quoiqu’, presqu’, quelqu’, toutes casses, apostrophe droite, courbe ou U+02BC, l’élision restant écrite (« d’Personne 2 ») ; entre apostrophes, quand l’apostrophe ouvrante suit un non-mot (« ‘Personne 2’ ») ; suivi d’une apostrophe puis d’un non-mot ou de « s » en fin de mot (« Personne 2’s ») ; collé derrière ou devant « _ » ou « - » (« CR_Personne 2.docx », « Personne 2-v2.docx ») ; juste après un échappement d’un JSON rangé en texte (« \\n », « \\t »…), élision ou apostrophe ouvrante comprises. Suivi d’une apostrophe puis d’un autre mot, il reste. Un nom relevé qui commence à l’intérieur d’un autre est remplacé lui aussi, le blanc entre les deux gardé. Un nombre relevé est remplacé collé à « _ », jamais collé à « - », devant ou derrière. Un nombre servant d’identifiant ou de libellé n’est jamais remplacé comme valeur nue d’un JSON (JSON entier, ou objet JSON écrit dans un texte, dans la limite de 200 lectures par texte, lectures qui n’aboutissent pas comprises), ni dans le port d’une adresse (« ://hôte:port », « hôte.à.point:port », « localhost:port »), ni dans un montant (un ou deux chiffres après la virgule ou le point — limite : dans une liste de matricules, « 104233,12 » est lu comme un montant et le matricule reste ; €, k€, M€, EUR, euro, euros, $, £, CHF, USD, GBP, HT, TTC ou % derrière ; €, $, £, CHF, USD, GBP ou EUR devant), ni — pour un nombre de quatre chiffres — dans une date de l’une de ces formes : jj/mm/aaaa, aaaa/mm/jj (aussi avec des points), mois en toutes lettres ou abrégé avec ou sans point devant l’année (« 19 novembre 2026 », « 19 nov. 2026 », « Sept. 2026 »), mm/aaaa (« 11/2026 »), aaaa/aaaa (« 2025/2026 »), trimestre « T1 » à « T4 » devant l’année (« T4 2026 »), avec une à trois espaces, aaaa/mm (« 2026/11 », année 19xx ou 20xx), aaaa–aaaa avec un tiret demi-cadratin sans espace (« 2026–2027 »), aaaa_mm_jj et jj_mm_aaaa (« export_2026_11_19.json », année 19xx ou 20xx, mois de 1 à 12, jour de 1 à 31 ; aaaa_mm seul n’est pas reconnu) ; mm/aaaa, aaaa/aaaa, aaaa/mm et aaaa–aaaa ne sont pas reconnus dans un chemin. Une chaîne d’un JSON exactement égale à ce nombre est remplacée. Le titre d’une partie prenante est remplacé partout où il est écrit, quelle que soit sa forme (nom d’une personne ou d’un groupe), sous le même pseudonyme ; un titre fait d’un seul signe, d’un nombre d’un à trois chiffres, d’un mot réservé (« true », « false », « null ») ou d’un petit mot courant n’est remplacé que là où il sert de titre ; un titre qui est « Project OS », un identifiant technique (UUID) ou le nom de l’exportateur n’est pas relevé comme un nom. Le compte exportateur garde son nom : ce nom reste entier même si l’un de ses mots est par ailleurs un nom ou un titre relevé — quelle que soit sa casse et quel que soit le blanc entre ses mots s’il en a plusieurs, dans son écriture exacte s’il n’en a qu’un. Ne sont pas protégés : ce mot écrit seul, le nom collé à « - » (devant ou derrière), ses mots écrits dans un autre ordre, et le nom à cheval sur un nom relevé qui commence plus à gauche. La correspondance n’est pas réversible depuis ce seul fichier.';

/* ------------------------------------------------------------------ un seul instant (D-1280) */

interface ManagedFile {
  rel: string;
  abs: string;
  size: number;
  mtimeMs: number;
}

/** Ce que l'export lit : la base figée, et la liste des fichiers relevée dans le même pas. */
interface Frozen {
  s: WorkspaceSession;
  managed: ManagedFile[];
  /** Documents gardés chiffrés (D-500), sous le nom que la base leur donne ; `there` : leur contenu était présent. */
  kept: { rel: string; sha256: string; there: boolean }[];
  close(): void;
}

async function freeze(s: WorkspaceSession, ctl: RunControl | undefined): Promise<Frozen> {
  const directory = s.info.directory;
  ctl?.onProgress?.({ phase: 'Instantané de la base', doneBytes: 0, totalBytes: 0, currentEntry: null });
  requireRoom(statSync(workspacePaths(directory).db).size, 'préparer l’export');
  const work = newStationWork('export des données');
  let db: Db | null = null;
  const close = () => {
    db?.close();
    finishTemp(work);
  };
  try {
    const contents = keptContentsOf(s.db);
    const copy = await frozenCopy(
      { db: s.db, directory, isClosed: () => s.isClosed },
      work,
      (frozen) => ({
        s: s.onFrozenCopy(frozen),
        managed: listManagedFiles(directory).flatMap((f): ManagedFile[] => {
          const at = statSync(f.abs, { throwIfNoEntry: false });
          return at ? [{ ...f, size: at.size, mtimeMs: at.mtimeMs }] : [];
        }),
        kept: contents === null ? [] : storedDocuments(s.db).map(({ rel, sha256 }) => ({ rel, sha256, there: contents.find(sha256) !== null })),
      }),
      ctl,
    );
    db = copy.db;
    return { ...copy.seen, close };
  } catch (e) {
    close();
    // La copie est sur ce poste : ni le disque de l'Espace de travail ni celui de la destination n'y est pour quelque chose.
    if (isDiskFull(e)) throw new PosError('VALIDATION', 'Il manque de la place sur ce poste pour préparer l’export. Rien n’a été écrit. Libérez de la place, puis réessayez.', { code: 'ENOSPC', stationFull: true });
    throw explainWriteFailure(e, 'L’export n’a pas pu être préparé sur ce poste.');
  }
}

/** Le fichier n'est plus celui du relevé : modifié, remplacé ou retiré depuis. */
class FileMoved extends Error {
  constructor(readonly rel: string) {
    super(rel);
  }
}

const HASH_CHUNK = 256 * 1024;

/** Empreinte d'un fichier du relevé, lu en entier. */
async function hashOf(f: ManagedFile, step: (bytes: number) => Promise<void>): Promise<string> {
  const h = createHash('sha256');
  try {
    const fd = openSync(f.abs, 'r');
    try {
      const block = Buffer.allocUnsafe(HASH_CHUNK);
      for (let read = 0; ; ) {
        const n = readSync(fd, block, 0, block.length, null);
        read += n;
        if (read > f.size || (n === 0 && read < f.size)) throw new FileMoved(f.rel);
        if (n === 0) break;
        h.update(block.subarray(0, n));
        await step(n);
      }
    } finally {
      closeSync(fd);
    }
    const now = statSync(f.abs, { throwIfNoEntry: false });
    if (now?.size !== f.size || now.mtimeMs !== f.mtimeMs) throw new FileMoved(f.rel);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') throw new FileMoved(f.rel);
    throw e instanceof FileMoved ? e : explainWriteFailure(e, `Le fichier « ${basename(f.rel)} » n’a pas pu être lu.`);
  }
  return h.digest('hex');
}

/** Inventaire des fichiers du relevé. `known` : empreintes déjà calculées, gardées d'un essai à l'autre. */
async function inventory(frozen: Frozen, contents: KeptContents | null, known: Map<string, string>, ctl: RunControl | undefined): Promise<ExportSections['files']> {
  const files: ExportSections['files'] = [];
  const total = frozen.managed.reduce((n, f) => n + f.size, 0);
  let done = 0;
  for (const f of frozen.managed) {
    const mark = JSON.stringify([f.rel, f.size, f.mtimeMs]);
    let sha256 = known.get(mark);
    if (sha256 === undefined) {
      const before = done;
      sha256 = await hashOf(f, async (bytes) => {
        done += bytes;
        ctl?.onProgress?.({ phase: 'Inventaire des fichiers', doneBytes: done, totalBytes: total, currentEntry: f.rel });
        await yieldToLoop();
        throwIfAborted(ctl);
      });
      done = before;
      known.set(mark, sha256);
    }
    done += f.size;
    files.push({ path: f.rel, size: f.size, sha256 });
  }
  if (contents === null) return files;
  // Abîmé, ou déjà absent au moment du relevé, un document gardé n'y est pas.
  for (const d of frozen.kept) {
    throwIfAborted(ctl);
    if (!d.there) continue;
    if (!known.has(d.sha256) && (await isWhole(contents, d.sha256))) known.set(d.sha256, d.sha256);
    const now = contents.find(d.sha256);
    if (now === null) throw new FileMoved(d.rel);
    if (known.has(d.sha256)) files.push({ path: d.rel, size: now.size, sha256: d.sha256 });
  }
  return files;
}

/** Un fichier enregistré ou effacé pendant l'inventaire fait reprendre un instantané ; au-delà, la personne recommence plus tard. */
const FREEZE_TRIES = 3;

async function freezeWithFiles(s: WorkspaceSession, ctl: RunControl | undefined): Promise<Frozen & { files: ExportSections['files'] }> {
  const known = new Map<string, string>();
  const contents = keptContentsOf(s.db);
  for (let n = 1; ; n++) {
    const frozen = await freeze(s, ctl);
    try {
      return { ...frozen, files: await inventory(frozen, contents, known, ctl) };
    } catch (e) {
      frozen.close();
      if (!(e instanceof FileMoved)) throw e;
      if (n === FREEZE_TRIES) {
        throw new PosError('CONFLICT', `Le fichier « ${basename(e.rel)} » a changé pendant l’export. Rien n’a été écrit. Fermez-le s’il est ouvert, puis recommencez.`, { path: e.rel });
      }
    }
  }
}

/**
 * Écrit l'export à la destination contrôlée par l'appelant (`prepareExportTarget`, décision R-41 : jamais dans
 * l'espace ; remplacement atomique seulement s'il a été confirmé, `CONFLICT` sinon).
 * `privacy.anonymizeOthers` (EC-61 bis) : anonymise les données personnelles des autres comptes dans le
 * document seul — jamais d'écriture dans l'espace.
 *
 * Écriture en flux (CH-100) : le JSON est produit élément par élément dans l'enveloppe POSENC du
 * temporaire — le document entier n'existe jamais en mémoire ni en clair sur disque — ou, export en clair
 * choisi (`encryption` nul, REV-DE-2), directement dans le temporaire en clair. Deux sources
 * selon l'option :
 * - export complet : itérateurs paresseux (pages SQL `seq`/`rowid`, listes par projet) — mémoire
 *   bornée à une page et à un élément sérialisé ;
 * - export anonymisé : l'annuaire des pseudonymes balaie par construction toutes les données —
 *   les sections sont donc lues entièrement (volume des données de l'espace), mais jamais la
 *   chaîne du document ni son double chiffré ne sont matérialisés.
 */
export async function exportData(
  s: WorkspaceSession,
  target: ExportTarget,
  ctl: RunControl | undefined,
  privacy: { anonymizeOthers?: boolean } | undefined,
  /**
   * Chiffrement POSENC (CH-85 / SEC-01) par défaut ; `null` : export **en clair** choisi après avertissement
   * (REV-DE-2), écrit par `writePlainExport`.
   */
  encryption: { password: string } | null,
): Promise<ExportResult> {
  // Tout se lit au même instant : ce que la personne change pendant l'export y est en entier ou pas du tout (D-1280).
  // L'Espace de travail fermé en chemin arrête l'export : le Journal ne pourrait plus dire qu'il a eu lieu.
  const run: RunControl = { ...ctl, isClosed: () => s.isClosed };
  const frozen = await freezeWithFiles(s, run);
  try {
    return await writeFrozen(frozen.s, frozen.files, target, run, privacy, encryption);
  } finally {
    frozen.close();
  }
}

async function writeFrozen(
  s: WorkspaceSession,
  files: ExportSections['files'],
  target: ExportTarget,
  ctl: RunControl | undefined,
  privacy: { anonymizeOthers?: boolean } | undefined,
  encryption: { password: string } | null,
): Promise<ExportResult> {
  const methods = s.methods.list({ includeDrafts: true }).map((m) => s.methods.get(m.key, m.version));
  // Les projets supprimés y sont aussi (A5) : supprimer n'efface rien, l'export complet garde tout.
  const projects = s.projects.list({ deleted: 'include' }).map(({ counts: _c, methodName: _m, ...p }) => p);
  // EC-61 bis : l'annuaire des pseudonymes exige le balayage complet des données lues — les sections
  // sont alors matérialisées (volume des données, jamais le document sérialisé).
  const anonymize = privacy?.anonymizeOthers === true;
  let anonymizer: ExportAnonymizer | null = null;
  let sections: ExportSections;
  if (anonymize) {
    const items = projects.flatMap((p) => s.items.whole({ projectId: p.id, includeDeleted: true }));
    const links = projects.flatMap((p) => s.links.list({ projectId: p.id }));
    const proposals = projects.flatMap((p) => s.proposals.list({ projectId: p.id }));
    const events: HistoryEvent[] = [];
    for (let before: number | undefined; ; ) {
      const page = s.history.list({ limit: 1000, beforeSeq: before });
      events.push(...page);
      if (page.length < 1000) break;
      before = page[page.length - 1]!.seq;
    }
    events.reverse();
    const tables = otherTables(s);
    const built = buildExportAnonymizer(s, { methods, projects, items, links, proposals, events, tables });
    anonymizer = built;
    // Colonnes retirées de l'export anonymisé (montant d'un taux, empreinte d'un nom, paramètres d'une opération locale) : rendues
    // vides ligne par ligne, avant le passage général (`transform`).
    sections = { methods, projects, items, links, proposals, events, files, tables: tables.map((t) => ({ ...t, rows: t.rows.map((row) => built.row(t.name, row)) })) };
  } else {
    sections = {
      methods,
      projects,
      items: (function* () {
        for (const p of projects) yield* s.items.whole({ projectId: p.id, includeDeleted: true });
      })(),
      links: (function* () {
        for (const p of projects) yield* s.links.list({ projectId: p.id });
      })(),
      proposals: (function* () {
        for (const p of projects) yield* s.proposals.list({ projectId: p.id });
      })(),
      events: eventsAsc(s),
      files,
      tables: otherTablesStreaming(s),
    };
  }
  const transform = anonymizer ? (anonymizer.deep as (e: any) => any) : ((e: unknown) => e as any);
  // Comptes par section : éléments effectivement émis pendant l'écriture en flux.
  let counts: ExportResult['counts'] = { methods: 0, projects: 0, items: 0, links: 0, proposals: 0, events: 0, files: 0, tables: 0 };
  const produce = async (emit: TextEmit) => {
    counts = await writeExportDocument(
      emit,
      s,
      {
        exportedAt: s.now(),
        documentation: anonymize ? { ...DOCUMENTATION, anonymization: ANONYMIZATION_DOC } : DOCUMENTATION,
        anonymized: anonymizer !== null,
        sections,
      },
      transform,
      ctl,
    );
    throwIfAborted(ctl);
  };
  const failure = 'Impossible d’écrire l’export à l’emplacement choisi.';
  const written = encryption !== null ? await writePosencExport(target, 'export', encryption.password, failure, produce) : await writePlainExport(target, failure, produce);
  return {
    path: written.path,
    size: written.size,
    encrypted: encryption !== null,
    replaced: written.replaced,
    anonymized: anonymizer !== null,
    counts,
  };
}
