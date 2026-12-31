/**
 * Service de la recherche globale (T10) : **lecture seule, par projet et par pages**, restreinte aux candidats de l'index plein
 * texte en mémoire quand il sert (`text-index.ts`, audit FUN-09 ; sinon lecture directe de tout). Aucune écriture dans l'espace,
 * aucun résultat gardé entre deux appels, aucune trace de la requête. Rend un résultat **brut non coupé** que le gestionnaire met en forme
 * et coupe avant toute sortie (`shapeSearch`, `rank.ts`).
 *
 * Ce que l'on cherche : projet (nom, code, description) ; carte (titre, référence, description et responsable, **par les rôles
 * de la méthode** — jamais en parcourant toutes les valeurs) ; réunion (titre, référence, type, notes générales et points de
 * l'ordre du jour) ; commentaire (texte non supprimé) ; case d'une liste à cocher (texte de la case, aidé du titre de sa liste) ;
 * version d'un document (texte de **chaque** version, aidé du titre du document ; mandat D-288, X-S ; jamais en espace d'équipe) ;
 * fournisseur, salle ou matériel, déroulé et ses étapes (D-830, `shared-rows.ts`) ; ce qui s'est dit en réunion (D-1074, `spoken-rows.ts`) ; motif d'une
 * réservation, formulaire, rappel de la personne, modèle de projet (D-1380, `placed-rows.ts`), sondage (D-1499). Un élément est carte ou réunion, jamais les deux. Cède la main entre deux pages et deux projets (`setImmediate`) : le moteur SQLite
 * est synchrone.
 */
import { withProjectCode } from '../../../core/domain/qualified-ref';
import { PosError } from '../../../core/contracts/errors';
import type { ProjectStatus } from '../../../core/contracts/entities';
import type { SearchKind, SearchRawResult, SearchRawRow, SearchRawField, SearchState } from '../../../core/contracts/api/search';
import { circuitSummary, type CircuitState, type VisaVerdict } from '../../../core/doc-reviews';
import type { MethodDefinition } from '../../../core/contracts/method';
import { findType, roleValue } from '../../../core/domain/method-model';
import { renderPlain } from '../../../core/domain/rich-text';
import { resolveMeetingsConfig, meetingTypeOf } from '../../../core/meetings/config';
import { SEARCH_RAW_MAX, type SearchField } from '../../../core/domain/search-rank';
import { projectPrefix, splitQualified } from '../../../core/domain/qualified-ref';
import { excludedWords, factsMatch, hasCriteria, searchFacts, typeMatches, type SearchCriteria } from '../../../core/domain/search-filters';
import { matchText, parseQuery, searchFold, trimPunctuation, SEARCH_FIELD_TEXT_MAX, SEARCH_TOO_SHORT } from '../../../core/domain/search-text';
import { keptContentsOf } from '../../workspace/kept-contents';
import { HIDDEN_CARDS_SERVICE, type HiddenCards } from '../../../core/domain/board-archive';
import type { WorkspaceSession } from '../../workspace/session';
import { DOCUMENT_PAGE_SIZE, PAGE_SIZE, SQL, SQL_CANDIDATES } from './sources';
import { NO_PROJECT_ID, SearchTextIndex, type Candidates, type IndexKind } from './text-index';
import { localDay, localTime } from '../../../core/reminders/personal';
import type { SheetRow, StepRow } from '../../../core/runsheets/rows';
import { NO_PROJECT, sheetHit, supplierHit, thingHit, type SupplierRow, type ThingRow } from './shared-rows';
import { bookingHits, formHit, modelHit, reminderHit, surveyHit, type BookingRow, type FormRow, type ModelRow, type ReminderRow, type SurveyRow } from './placed-rows';
import { spokenHit, type SpokenRow } from './spoken-rows';
import { AttachmentTexts, type AttachmentSpace } from './attachment-text';
import { ScanTexts } from './scan-texts';
import { fieldTexts, itemSkip, parseFields } from './field-text';

export interface SearchRunParams {
  query: string;
  kinds?: readonly SearchKind[];
  projectId?: string;
  includeTrash: boolean;
  includeArchived?: boolean;
  /** « due » : au-delà du plafond de lignes, les plus proches échéances sont gardées. */
  sort?: string | undefined;
  /** Critères (D-600) : seuls les éléments et les réunions sont alors cherchés. */
  criteria?: SearchCriteria | undefined;
}

interface ProjectRow {
  id: string;
  name: string;
  code: string | null;
  description: string;
  fields: string;
  method_key: string;
  method_version: string;
  status: ProjectStatus;
  updated_at: string;
  deleted_at: string | null;
}

interface ItemRow {
  id: string;
  type_key: string;
  ref: string;
  title: string;
  state: string | null;
  fields: string;
  updated_at: string;
  deleted_at: string | null;
}

interface CommentRow {
  id: string;
  item_id: string;
  text: string;
  created_at: string;
  edited_at: string | null;
  type_key: string;
  ref: string;
  title: string;
  item_deleted_at: string | null;
}

interface CaseRow {
  id: string;
  item_id: string;
  text: string;
  updated_at: string;
  list_title: string | null;
  type_key: string;
  ref: string;
  title: string;
  item_deleted_at: string | null;
}

interface FileRow {
  id: string;
  item_id: string;
  file_name: string;
  relative_path: string;
  sha256: string;
  added_at: string;
  type_key: string;
  ref: string;
  title: string;
  item_deleted_at: string | null;
}

interface DocumentVersionRow {
  id: string;
  document_id: string;
  version: number;
  content_text: string;
  created_at: string;
  type_key: string;
  ref: string;
  title: string;
  item_deleted_at: string | null;
  archived_at: string | null;
  /** Fiche de document (`document_details`) présente : non nul ; règle « document géré » du module Documents. */
  details_id: string | null;
}

/** Circuit de visa retenu pour une version : le plus récent ouvert sur elle (ordre des identifiants, triables dans le temps). */
interface VersionCircuit {
  documentId: string;
  state: CircuitState;
  verdicts: { verdict: VisaVerdict | null }[];
}

/**
 * Texte d'une version découpé en morceaux de `SEARCH_FIELD_TEXT_MAX` signes qui se chevauchent de `CONTENT_OVERLAP` signes : la règle
 * de mots (`matchText`) ne lit que les 20 000 premiers signes d'un champ ; un document plus long est ainsi lu en entier, et un mot
 * (200 signes au plus, borne de la requête) n'est jamais coupé entre deux morceaux sans figurer entier dans l'un d'eux.
 */
const CONTENT_OVERLAP = 200;
export function contentChunks(text: string): string[] {
  if (text.length <= SEARCH_FIELD_TEXT_MAX) return [text];
  const out: string[] = [];
  const step = SEARCH_FIELD_TEXT_MAX - CONTENT_OVERLAP;
  for (let at = 0; at < text.length; at += step) {
    out.push(text.slice(at, at + SEARCH_FIELD_TEXT_MAX));
    if (at + SEARCH_FIELD_TEXT_MAX >= text.length) break;
  }
  return out;
}

/** « Version 2 · 1 visa sur 1 » : le décompte du noyau (`circuitSummary`), jamais une décision ; sans circuit, il est dit. */
export function versionLabel(version: number, circuit: Pick<VersionCircuit, 'state' | 'verdicts'> | null): string {
  return `Version ${version} · ${circuit ? circuitSummary(circuit.state, circuit.verdicts).text : 'aucun circuit de visa'}`;
}

/** Échéance en nombre pour l'ordre (AAAAMMJJ) ; sans échéance : en dernier. */
const byDue = (row: SearchRawRow): number => (row.facts?.due ? Number(row.facts.due.replaceAll('-', '')) : 99_999_999);

const yieldTurn = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** Textes des champs d'une fiche, les longs d'abord (`description`), puis les champs courts (`field`) : même poids, même lecture. */
function textsByLength(fields: Parameters<typeof fieldTexts>[0], values: Parameters<typeof fieldTexts>[1], skip?: ReadonlySet<string>): [SearchField, string][] {
  const of = (type: 'longtext' | 'text', field: SearchField) => fieldTexts(fields.filter((f) => f.type === type), values, skip).map((t): [SearchField, string] => [field, t]);
  return [...of('longtext', 'description'), ...of('text', 'field')];
}

/** Texte d'un champ de rôle : une chaîne, ou une liste de chaînes jointes ; tout le reste n'est pas un texte à chercher. */
function textOf(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string').join(' ');
  return '';
}

/** Identifiants candidats d'une famille dans un projet : `null` = pas d'index (tout est lu) ; liste vide = rien à lire. */
type Ids = readonly string[] | null;

export class SearchService {
  private readonly index: SearchTextIndex | null;
  /** Textes des pièces jointes lus en tâche de fond (mémoire de la session seulement). */
  readonly files: AttachmentTexts;
  /** Texte des scans (D-1084). */
  readonly scans: ScanTexts;

  /**
   * `index: false` : lecture directe seulement (essais d'équivalence entre les deux chemins) ; `files` : textes des pièces jointes
   * déjà lus, partagés avec un autre service de la même session (essais).
   */
  constructor(private readonly s: WorkspaceSession, options: { index?: boolean; files?: AttachmentTexts } = {}) {
    const space = (): AttachmentSpace => ({ directory: s.info.directory, contents: keptContentsOf(s.db) });
    this.files = options.files ?? new AttachmentTexts(space, () => s.isClosed);
    this.scans = new ScanTexts(s, this.files, space);
    this.index = options.index === false ? null : new SearchTextIndex(s.db, (key, version) => s.methods.definition(key, version), this.files);
  }

  /** Construit (ou met à jour) l'index sans chercher ; jamais d'erreur rendue (index indisponible : lecture directe ensuite). */
  async warm(): Promise<void> {
    try {
      await this.index?.prepare();
    } catch {
      // session fermée pendant la construction : rien à faire
    }
  }

  /** Candidats de l'index pour ces mots, ou `null` (index indisponible, ou aucun mot de trois signes) : lecture directe. */
  private async candidates(words: readonly string[], projectId: string | undefined): Promise<Candidates | null> {
    try {
      if (!this.index || !(await this.index.prepare())) return null;
      return this.index.candidates(words, projectId);
    } catch {
      return null; // requête refusée par l'index : lecture directe, jamais une erreur montrée
    }
  }

  async run(p: SearchRunParams): Promise<SearchRawResult> {
    // RCD-19 : « SIRH · A-3 », recopié d'un écran (même entre guillemets), cherche « A-3 » dans les projets dont c'est le préfixe.
    const all = p.projectId === undefined ? this.s.db.all<ProjectRow>(SQL.projects) : this.s.db.all<ProjectRow>(SQL.project, p.projectId);
    const split = splitQualified(p.query);
    const key = (prefix: string): string => trimPunctuation(searchFold(prefix));
    const named = split ? all.filter((r) => key(projectPrefix(r)) === key(split.prefix)).filter((r) => !split.loose || this.s.db.get('SELECT 1 AS x FROM items WHERE project_id = ? AND ref = ?', r.id, split.rest.toUpperCase())) : [];
    const projects = named.length > 0 ? named : all;
    const filtered = hasCriteria(p.criteria);
    const parsed = parseQuery(split && named.length > 0 ? split.rest : p.query);
    // Refus sans rien citer de ce qui a été tapé (la phrase est fixe).
    if (parsed.problem === 'short') throw new PosError('VALIDATION', SEARCH_TOO_SHORT);
    if (parsed.problem === 'empty' && !filtered) throw new PosError('VALIDATION', 'Tapez ce que vous cherchez.');
    const words = parsed.words;
    // Un statut ou une échéance demande ce qui reste à suivre : un projet clôturé ou archivé n'est lu que si on le demande.
    const activeOnly = (p.criteria?.status !== undefined || p.criteria?.due !== undefined) && !p.includeArchived && p.projectId === undefined;
    const statusOf = new Map(projects.map((r) => [r.id, r.status]));
    const types = new Set<string>();
    const wants = (kind: SearchKind): boolean => (!filtered || kind === 'card' || kind === 'meeting') && (p.kinds === undefined || p.kinds.includes(kind));
    const rows: SearchRawRow[] = [];
    let capped = false;
    // « Par échéance » (D-600) : au-delà du plafond, tout est lu et les échéances les plus proches sont gardées ; un autre ordre s'arrête là.
    let full = false;
    const keepSoonest = (): void => {
      rows.sort((a, b) => byDue(a) - byDue(b));
      rows.length = SEARCH_RAW_MAX;
    };
    const add = (row: SearchRawRow): boolean => {
      // Une ligne archivée qui ne sera pas montrée ne prend pas la place d'une autre.
      if (row.state === 'archived' && !p.includeArchived) return true;
      if (rows.length >= SEARCH_RAW_MAX) {
        capped = true;
        if (p.sort !== 'due') {
          full = true;
          return false;
        }
        if (rows.length >= 2 * SEARCH_RAW_MAX) keepSoonest();
      }
      const status = row.projectId === null ? undefined : statusOf.get(row.projectId);
      rows.push(status === undefined || status === 'active' ? row : { ...row, projectState: status });
      return true;
    };

    // Versions des documents (X-S).
    const documents = wants('document');
    // Sans aucun mot (critères seuls), l'index ne désigne rien : tout est lu.
    const candidates = words.length === 0 ? null : await this.candidates(words, p.projectId);
    const ids = (projectId: string, kind: IndexKind): Ids => (candidates === null ? null : (candidates.get(projectId)?.get(kind) ?? []));
    // À aucun projet (D-830) : pas cherchés dans un projet choisi, ni sous le préfixe d'un projet.
    if (p.projectId === undefined && named.length === 0) {
      if (wants('supplier')) this.sharedRows<SupplierRow>('suppliers', ids(NO_PROJECT_ID, 'supplier'), (r) => supplierHit(r, words), add);
      if (wants('thing')) this.sharedRows<ThingRow>('things', ids(NO_PROJECT_ID, 'thing'), (r) => thingHit(r, words), add);
      if (wants('model')) {
        this.sharedRows<ModelRow>('models', ids(NO_PROJECT_ID, 'model'), (r) => {
          const hit = modelHit(r, words);
          return hit && { ...NO_PROJECT, ...hit };
        }, add);
      }
      this.placedRows(null, false, words, wants, add, (kind) => ids(NO_PROJECT_ID, kind));
    }
    for (const row of projects) {
      if (full) break;
      // Index : un projet sans aucun candidat n'est pas lu (ni lui, ni ses éléments).
      if (candidates !== null && !candidates.has(row.id)) continue;
      const projectDeleted = row.deleted_at !== null;
      // Un projet supprimé n'est cherché qu'avec la case « corbeille » ; ses éléments suivent.
      if (projectDeleted && !p.includeTrash) continue;
      if (activeOnly && row.status !== 'active') continue;
      if (wants('project') && ids(row.id, 'project')?.length !== 0) this.projectRow(row, projectDeleted, words, add, this.definitionOf(row));
      this.placedRows(row, projectDeleted, words, wants, add, (kind) => ids(row.id, kind));
      if (wants('card') || wants('meeting') || wants('comment') || wants('case') || documents || wants('file') || wants('runsheet') || wants('spoken')) {
        let def: MethodDefinition | null = null;
        try {
          def = this.s.methods.definition(row.method_key, row.method_version);
        } catch {
          def = null; // méthode introuvable : le projet n'a pas d'éléments cherchables, jamais une exception
        }
        if (def) {
          const archived = this.s.service<HiddenCards>(HIDDEN_CARDS_SERVICE, () => () => new Set())(row.id);
          if (wants('card') || wants('meeting')) await this.itemRows(row, def, projectDeleted, words, p, wants, add, () => full, archived, ids(row.id, 'item'), types);
          if (wants('comment') && !full) await this.commentRows(row, def, projectDeleted, words, p, add, () => full, archived, ids(row.id, 'comment'));
          if (wants('case') && !full) await this.caseRows(row, def, projectDeleted, words, p, add, () => full, archived, ids(row.id, 'case'));
          if (wants('runsheet') && !full) this.runsheetRows(row, projectDeleted, words, add, ids(row.id, 'runsheet'));
          if (wants('spoken') && !full) await this.spokenRows(row, def, projectDeleted, words, p, add, () => full, ids(row.id, 'spoken'));
          if (documents && !full) await this.documentRows(row, def, projectDeleted, words, p, add, () => full, ids(row.id, 'version'));
          if (wants('file') && !full) await this.fileRows(row, def, projectDeleted, words, p, add, () => full, archived, 'card', ids(row.id, 'cardfile'));
          if (wants('file') && !full) await this.fileRows(row, def, projectDeleted, words, p, add, () => full, archived, 'meeting', ids(row.id, 'meetingfile'));
        }
      }
      await yieldTurn();
    }
    if (rows.length > SEARCH_RAW_MAX) keepSoonest();
    return { rows, wordCount: words.length, capped, types: [...types].sort((a, b) => a.localeCompare(b, 'fr')) };
  }

  /** Fournisseurs, ou salles et matériel : une table courte, lue d'un coup. */
  private sharedRows<T>(table: 'suppliers' | 'things' | 'models', only: Ids, hit: (row: T) => SearchRawRow | null, add: (r: SearchRawRow) => boolean): void {
    if (only?.length === 0) return;
    for (const r of only === null ? this.s.db.all<T>(SQL[table]) : this.s.db.all<T>(SQL_CANDIDATES[table], JSON.stringify(only))) {
      const row = hit(r);
      if (row && !add(row)) return;
    }
  }

  /** Réservations, formulaires, sondages et rappels d'un projet, ou de l'Espace de travail (`null`) ; l'état suit celui du projet (D-1380). */
  private placedRows(project: ProjectRow | null, projectDeleted: boolean, words: readonly string[], wants: (k: SearchKind) => boolean, add: (r: SearchRawRow) => boolean, only: (kind: IndexKind) => Ids): void {
    const read = <T>(table: 'bookings' | 'forms' | 'surveys' | 'reminders', kind: 'booking' | 'form' | 'survey' | 'reminder'): T[] => {
      const ids = wants(kind) ? only(kind) : [];
      if (ids?.length === 0) return [];
      return ids === null ? this.s.db.all<T>(SQL[table], project?.id ?? NO_PROJECT_ID) : this.s.db.all<T>(SQL_CANDIDATES[table], project?.id ?? NO_PROJECT_ID, JSON.stringify(ids));
    };
    const at = new Date(this.s.now());
    const now = `${localDay(at)}T${localTime(at)}`;
    const hits = [
      ...bookingHits(read<BookingRow>('bookings', 'booking'), words, now),
      ...read<FormRow>('forms', 'form').map((r) => formHit(r, words)),
      ...read<SurveyRow>('surveys', 'survey').map((r) => surveyHit(r, words)),
      ...read<ReminderRow>('reminders', 'reminder').map((r) => reminderHit(r, words)),
    ];
    const place = project === null ? NO_PROJECT : { projectId: project.id, projectName: project.name, ...withProjectCode(project), projectDeleted };
    for (const hit of hits) if (hit && !add({ ...place, state: projectDeleted ? 'trash' : null, ...hit })) return;
  }

  /** Déroulés d'un projet (200 au plus) ; l'état suit celui du projet : un déroulé n'a pas de corbeille. */
  private runsheetRows(project: ProjectRow, projectDeleted: boolean, words: readonly string[], add: (r: SearchRawRow) => boolean, only: Ids): void {
    if (only?.length === 0) return;
    for (const r of only === null ? this.s.db.all<SheetRow>(SQL.runsheets, project.id) : this.s.db.all<SheetRow>(SQL_CANDIDATES.runsheets, project.id, JSON.stringify(only))) {
      const hit = sheetHit(r, this.s.db.all<StepRow>(SQL.runsheetSteps, r.id), words);
      if (hit && !add({ ...hit, projectId: project.id, projectName: project.name, ...withProjectCode(project), state: projectDeleted ? 'trash' : null, projectDeleted })) return;
    }
  }

  /** Ce qui s'est dit (D-1074) : une ligne par enregistrement ; l'état suit celui de la réunion. */
  private async spokenRows(project: ProjectRow, def: MethodDefinition, projectDeleted: boolean, words: readonly string[], p: SearchRunParams, add: (r: SearchRawRow) => boolean, isCapped: () => boolean, only: Ids): Promise<void> {
    if (only?.length === 0) return;
    const onlyJson = JSON.stringify(only);
    let after = '';
    for (;;) {
      const page = only === null ? this.s.db.all<SpokenRow>(SQL.spokenPage, project.id, after, DOCUMENT_PAGE_SIZE) : this.s.db.all<SpokenRow>(SQL_CANDIDATES.spokenPage, project.id, after, onlyJson, DOCUMENT_PAGE_SIZE);
      if (page.length === 0) return;
      after = page[page.length - 1]!.id;
      for (const t of page) {
        const trashed = projectDeleted || t.item_deleted_at !== null;
        if (trashed && !p.includeTrash) continue;
        if (!findType(def, t.type_key)?.traits.includes('meeting')) continue;
        const hit = spokenHit(t, words, contentChunks);
        if (hit && !add({ kind: 'spoken', id: t.id, projectId: project.id, itemId: t.meeting_id, projectName: project.name, ...withProjectCode(project), title: t.title, ref: t.ref, state: trashed ? 'trash' : null, projectDeleted, updatedAt: t.created_at, ...hit })) return;
      }
      if (isCapped()) return;
      await yieldTurn();
    }
  }

  /** Méthode d'un projet, ou `null` si elle est introuvable (jamais une exception). */
  private definitionOf(row: ProjectRow): MethodDefinition | null {
    try {
      return this.s.methods.definition(row.method_key, row.method_version);
    } catch {
      return null;
    }
  }

  private projectRow(row: ProjectRow, deleted: boolean, words: readonly string[], add: (r: SearchRawRow) => boolean, def: MethodDefinition | null): void {
    const fields: SearchRawField[] = [];
    // FUN-N22 : textes de la fiche du projet (objectifs, contexte, besoin…) lus comme sa description.
    const sheet = def ? textsByLength(def.projectFields, parseFields(row.fields) ?? {}) : [];
    for (const [field, text] of [['name', row.name], ['code', row.code ?? ''], ['description', row.description], ...sheet] as [SearchField, string][]) {
      const m = matchText(text, words);
      if (m.hits.length > 0) fields.push({ field, hits: m.hits, snippet: m.snippet });
    }
    if (!covers(fields, words.length)) return;
    add({
      kind: 'project',
      id: row.id,
      projectId: row.id,
      itemId: null,
      projectName: row.name,
      title: row.name,
      ref: row.code ?? '',
      typeLabel: '',
      state: deleted ? 'trash' : null,
      projectDeleted: deleted,
      updatedAt: row.updated_at,
      fields,
    });
  }

  private async itemRows(
    project: ProjectRow,
    def: MethodDefinition,
    projectDeleted: boolean,
    words: readonly string[],
    p: SearchRunParams,
    wants: (k: SearchKind) => boolean,
    add: (r: SearchRawRow) => boolean,
    isCapped: () => boolean,
    archivedSet: ReadonlySet<string>,
    only: Ids,
    typesSeen: Set<string>,
  ): Promise<void> {
    if (only?.length === 0) return;
    const meetingConfig = resolveMeetingsConfig(def).config;
    const details = new Map(this.s.db.all<{ meeting_id: string; meeting_type: string; general_notes: string }>(SQL.meetingTypes, project.id).map((r) => [r.meeting_id, r]));
    const meetingTypes = new Map([...details].map(([id, r]) => [id, r.meeting_type]));
    // Notes et points de l'ordre du jour, lus seulement si une réunion peut être trouvée (kinds) ; le filtre de droits décide qui les lit.
    const agenda = new Map<string, { title: string; notes: string }[]>();
    if (wants('meeting')) for (const a of this.s.db.all<{ meeting_id: string; title: string; notes: string }>(SQL.agendaPoints, project.id)) (agenda.get(a.meeting_id) ?? agenda.set(a.meeting_id, []).get(a.meeting_id)!).push(a);
    // FUN-N22 : noms des participants (liste de la réunion).
    const participants = new Map<string, string[]>();
    if (wants('meeting')) {
      for (const r of this.s.db.all<{ meeting_id: string; name: string }>(SQL.meetingParticipants, project.id)) (participants.get(r.meeting_id) ?? participants.set(r.meeting_id, []).get(r.meeting_id)!).push(r.name);
    }
    const archived = archivedSet;
    const marked = new Set(this.s.db.all<{ item_id: string }>(SQL.doneCards, project.id).map((r) => r.item_id));
    const today = this.s.today();
    const criteria = p.criteria ?? {};
    const excluded = excludedWords(criteria);
    const onlyJson = only === null ? null : JSON.stringify(only);
    let after = '';
    for (;;) {
      const page = only === null ? this.s.db.all<ItemRow>(SQL.itemsPage, project.id, after, PAGE_SIZE) : this.s.db.all<ItemRow>(SQL_CANDIDATES.itemsPage, project.id, after, onlyJson, PAGE_SIZE);
      if (page.length === 0) return;
      after = page[page.length - 1]!.id;
      for (const item of page) {
        const trashed = projectDeleted || item.deleted_at !== null;
        if (trashed && !p.includeTrash) continue;
        const type = findType(def, item.type_key);
        if (!type) continue; // type inconnu de la méthode : ignoré
        const isMeeting = type.traits.includes('meeting');
        const kind: SearchKind = isMeeting ? 'meeting' : 'card';
        if (!wants(kind)) continue;
        const values = parseFields(item.fields || '{}');
        if (!values && !isMeeting) continue; // fiche illisible : la ligne est ignorée, jamais une exception
        const facts = searchFacts(def, { typeKey: item.type_key, state: item.state, fields: values ?? {} }, today, marked.has(item.id));
        if (!factsMatch(criteria, facts, today)) continue;
        // « Sans responsable » : seulement ce qui peut en avoir un (une réunion n'en a pas).
        if (criteria.people?.length === 0 && !type.roles?.assignee) continue;
        const fields: SearchRawField[] = [];
        let unwanted = false;
        const push = (field: SearchField, text: string): void => {
          unwanted ||= excluded.length > 0 && matchText(text, excluded).hits.length > 0;
          const m = matchText(text, words);
          if (m.hits.length > 0) fields.push({ field, hits: m.hits, snippet: m.snippet });
        };
        push('title', item.title);
        push('ref', item.ref);
        if (isMeeting) {
          push('type', meetingTypeOf(meetingConfig ?? { meetingTypes: [] } as never, meetingTypes.get(item.id)).label);
          // Notes générales et points de l'ordre du jour : un champ « note » par morceau ; le filtre de droits les retire pour qui ne lit pas la réunion.
          push('note', details.get(item.id)?.general_notes ?? '');
          for (const a of agenda.get(item.id) ?? []) {
            push('agenda', a.title);
            push('note', a.notes);
          }
          for (const n of participants.get(item.id) ?? []) push('assignee', n);
        } else {
          if (values) {
            // Description d'une carte : texte sans marques ; d'un lien, son texte sans son adresse (FINITIONS-D280 F3, EDITEUR-D4).
            // Nom, code et description d'un projet : lus comme avant.
            // Une méthode peut décrire un élément par un champ court : ce n'est alors pas un texte long.
            push(type.fields.find((f) => f.key === type.roles?.description)?.type === 'text' ? 'field' : 'description', renderPlain(textOf(roleValue(type, 'description', values))));
            push('assignee', textOf(roleValue(type, 'assignee', values)));
            // FUN-N22 : autres champs texte de la fiche (« Ce qui est mis en production », justification…).
            for (const [field, t] of textsByLength(type.fields, values, itemSkip(type.roles))) push(field, t);
          }
        }
        if (unwanted || !covers(fields, words.length)) continue;
        if (!archived.has(item.id) || p.includeArchived) typesSeen.add(type.label);
        if (!typeMatches(criteria, type.label)) continue;
        const state: SearchState = trashed ? 'trash' : archived.has(item.id) ? 'archived' : null;
        if (!add({
          kind,
          id: item.id,
          projectId: project.id,
          itemId: item.id,
          projectName: project.name,
          ...withProjectCode(project),
          title: item.title,
          ref: item.ref,
          typeLabel: type.label,
          state,
          projectDeleted,
          updatedAt: item.updated_at,
          fields,
          facts,
        })) return;
      }
      if (isCapped()) return;
      await yieldTurn();
    }
  }

  /**
   * Commentaires (T10b) : texte d'un commentaire non supprimé (le texte d'un commentaire supprimé est vidé : jamais trouvé) ; le nom
   * de l'auteur n'est pas un champ cherché et n'est pas rendu. Une ligne par commentaire ; l'état suit celui de sa carte.
   */
  private async commentRows(
    project: ProjectRow,
    def: MethodDefinition,
    projectDeleted: boolean,
    words: readonly string[],
    p: SearchRunParams,
    add: (r: SearchRawRow) => boolean,
    isCapped: () => boolean,
    archived: ReadonlySet<string>,
    only: Ids,
  ): Promise<void> {
    if (only?.length === 0) return;
    const onlyJson = only === null ? null : JSON.stringify(only);
    let after = '';
    for (;;) {
      const page = only === null ? this.s.db.all<CommentRow>(SQL.commentsPage, project.id, after, PAGE_SIZE) : this.s.db.all<CommentRow>(SQL_CANDIDATES.commentsPage, project.id, after, onlyJson, PAGE_SIZE);
      if (page.length === 0) return;
      after = page[page.length - 1]!.id;
      for (const c of page) {
        const trashed = projectDeleted || c.item_deleted_at !== null;
        if (trashed && !p.includeTrash) continue;
        const type = findType(def, c.type_key);
        if (!type) continue;
        const m = matchText(c.text, words);
        if (m.hits.length === 0 || new Set(m.hits.map((h) => h.word)).size < words.length) continue;
        const state: SearchState = trashed ? 'trash' : archived.has(c.item_id) ? 'archived' : null;
        if (!add({
          kind: 'comment',
          id: c.id,
          projectId: project.id,
          itemId: c.item_id,
          projectName: project.name,
          ...withProjectCode(project),
          title: c.title,
          ref: c.ref,
          typeLabel: type.label,
          state,
          projectDeleted,
          updatedAt: c.edited_at ?? c.created_at,
          fields: [{ field: 'comment', hits: m.hits, snippet: m.snippet }],
        })) return;
      }
      if (isCapped()) return;
      await yieldTurn();
    }
  }

  /**
   * Cases des listes à cocher (T10c) : une ligne par case dont le texte contient au moins un mot de la requête ; le titre de la liste
   * de la case aide à couvrir les autres mots mais ne fait jamais trouver une case seul (sinon une liste « Courses » de 50 cases
   * rendrait 50 lignes). L'état coché n'est ni cherché ni rendu. L'état de la ligne suit celui de sa carte (supprimée, archivée).
   * Une case dont la carte est un type inconnu ou une réunion est ignorée (une réunion n'a pas de liste à cocher).
   */
  private async caseRows(
    project: ProjectRow,
    def: MethodDefinition,
    projectDeleted: boolean,
    words: readonly string[],
    p: SearchRunParams,
    add: (r: SearchRawRow) => boolean,
    isCapped: () => boolean,
    archived: ReadonlySet<string>,
    only: Ids,
  ): Promise<void> {
    if (only?.length === 0) return;
    const onlyJson = only === null ? null : JSON.stringify(only);
    let after = '';
    for (;;) {
      const page = only === null ? this.s.db.all<CaseRow>(SQL.casesPage, project.id, after, PAGE_SIZE) : this.s.db.all<CaseRow>(SQL_CANDIDATES.casesPage, project.id, after, onlyJson, PAGE_SIZE);
      if (page.length === 0) return;
      after = page[page.length - 1]!.id;
      for (const c of page) {
        const trashed = projectDeleted || c.item_deleted_at !== null;
        if (trashed && !p.includeTrash) continue;
        const type = findType(def, c.type_key);
        if (!type || type.traits.includes('meeting')) continue;
        const m = matchText(c.text, words);
        if (m.hits.length === 0) continue;
        const fields: SearchRawField[] = [{ field: 'case', hits: m.hits, snippet: m.snippet }];
        const list = c.list_title ? matchText(c.list_title, words) : null;
        // Le titre de la liste complète les mots ; l'extrait reste celui de la case.
        if (list && list.hits.length > 0) fields.push({ field: 'case', hits: list.hits, snippet: m.snippet });
        if (!covers(fields, words.length)) continue;
        const state: SearchState = trashed ? 'trash' : archived.has(c.item_id) ? 'archived' : null;
        if (!add({
          kind: 'case',
          id: c.id,
          projectId: project.id,
          itemId: c.item_id,
          projectName: project.name,
          ...withProjectCode(project),
          title: c.title,
          ref: c.ref,
          typeLabel: type.label,
          state,
          projectDeleted,
          updatedAt: c.updated_at,
          fields,
        })) return;
      }
      if (isCapped()) return;
      await yieldTurn();
    }
  }

  /**
   * Versions des documents (mandat D-288, X-S, S32-a) : une ligne par **version** dont le texte porte au moins un mot de la requête
   * (toutes les versions, pas seulement la dernière : une phrase de la version 1 changée en version 2 est retrouvée sur la version 1).
   * Le titre du document aide à couvrir les autres mots mais **ne fait jamais trouver une version seul** (sinon un document de
   * 30 versions rendrait 30 lignes pour un mot de son titre) ; l'extrait reste celui du texte. Document supprimé ou projet à la
   * corbeille : seulement avec la case « corbeille » ; document archivé : état `archived`, que le filtre de droits ne montre qu'avec
   * la case « archivées ». L'état des visas est celui du circuit le plus récent ouvert sur **cette** version.
   *
   * « Document géré » : même règle que le module Documents (`docContext`, `documents/service.ts`) — un type de la méthode, portant
   * le trait « document » ou doté d'une fiche de document (conservation d'un document dont le type a perdu le trait). Lecture par
   * document puis par numéro de version : une version dont le texte est identique à celui de la version précédente du même document
   * n'est pas relue (son résultat est repris) ; elle garde sa ligne, puisqu'elle a son propre état de visas.
   */
  private async documentRows(
    project: ProjectRow,
    def: MethodDefinition,
    projectDeleted: boolean,
    words: readonly string[],
    p: SearchRunParams,
    add: (r: SearchRawRow) => boolean,
    isCapped: () => boolean,
    only: Ids,
  ): Promise<void> {
    if (only?.length === 0) return;
    const onlyJson = only === null ? null : JSON.stringify(only);
    let circuits: Map<string, VersionCircuit> | null = null;
    let afterDocument = '';
    let afterVersion = 0;
    let previous: { documentId: string; text: string; fields: SearchRawField[] | null } | null = null;
    for (;;) {
      const page = onlyJson === null
        ? this.s.db.all<DocumentVersionRow>(SQL.documentVersionsPage, project.id, afterDocument, afterVersion, DOCUMENT_PAGE_SIZE)
        : this.s.db.all<DocumentVersionRow>(SQL_CANDIDATES.documentVersionsPage, project.id, afterDocument, afterVersion, DOCUMENT_PAGE_SIZE, onlyJson);
      if (page.length === 0) return;
      afterDocument = page[page.length - 1]!.document_id;
      afterVersion = Number(page[page.length - 1]!.version);
      for (const v of page) {
        const trashed = projectDeleted || v.item_deleted_at !== null;
        if (trashed && !p.includeTrash) continue;
        const type = findType(def, v.type_key);
        if (!type || (!type.traits.includes('document') && v.details_id === null)) continue;
        const same: boolean = previous !== null && previous.documentId === v.document_id && previous.text === v.content_text;
        const fields: SearchRawField[] | null = same && previous ? previous.fields : versionFields(v, words);
        previous = { documentId: v.document_id, text: v.content_text, fields };
        if (!fields) continue;
        circuits ??= this.versionCircuits(project.id);
        const circuit = circuits.get(v.id);
        const state: SearchState = trashed ? 'trash' : v.archived_at !== null ? 'archived' : null;
        if (!add({
          kind: 'document',
          id: v.id,
          projectId: project.id,
          itemId: v.document_id,
          projectName: project.name,
          ...withProjectCode(project),
          title: v.title,
          ref: v.ref,
          typeLabel: versionLabel(Number(v.version), circuit && circuit.documentId === v.document_id ? circuit : null),
          state,
          projectDeleted,
          updatedAt: v.created_at,
          fields: [...fields],
        })) return;
      }
      if (isCapped()) return;
      await yieldTurn();
    }
  }

  /**
   * Pièces jointes des cartes et des réunions (audit FUN-09, D-322) : une ligne par pièce dont le nom ou le texte (lu en tâche de
   * fond, `attachment-text.ts` ; pas encore lu : le nom seul) porte les mots. L'état suit celui de sa carte ou de sa réunion
   * (supprimée, archivée). Une pièce dont l'élément est d'un type inconnu de la méthode est ignorée.
   */
  private async fileRows(
    project: ProjectRow,
    def: MethodDefinition,
    projectDeleted: boolean,
    words: readonly string[],
    p: SearchRunParams,
    add: (r: SearchRawRow) => boolean,
    isCapped: () => boolean,
    archived: ReadonlySet<string>,
    parent: 'card' | 'meeting',
    only: Ids,
  ): Promise<void> {
    if (only?.length === 0) return;
    const onlyJson = only === null ? null : JSON.stringify(only);
    const sql = parent === 'card' ? (only === null ? SQL.cardFilesPage : SQL_CANDIDATES.cardFilesPage) : only === null ? SQL.meetingFilesPage : SQL_CANDIDATES.meetingFilesPage;
    let after = '';
    for (;;) {
      const page = only === null ? this.s.db.all<FileRow>(sql, project.id, after, PAGE_SIZE) : this.s.db.all<FileRow>(sql, project.id, after, onlyJson, PAGE_SIZE);
      if (page.length === 0) return;
      after = page[page.length - 1]!.id;
      for (const f of page) {
        const trashed = projectDeleted || f.item_deleted_at !== null;
        if (trashed && !p.includeTrash) continue;
        const type = findType(def, f.type_key);
        if (!type || type.traits.includes('meeting') !== (parent === 'meeting')) continue;
        const fields: SearchRawField[] = [];
        const name = matchText(f.file_name, words);
        if (name.hits.length > 0) fields.push({ field: 'title', hits: name.hits, snippet: name.snippet });
        const text = this.files.text(f.sha256) || this.scans.text(f.sha256);
        if (text) {
          for (const chunk of contentChunks(text)) {
            const m = matchText(chunk, words);
            if (m.hits.length > 0) fields.push({ field: 'content', hits: m.hits, snippet: m.snippet });
          }
        }
        if (!covers(fields, words.length)) continue;
        const state: SearchState = trashed ? 'trash' : archived.has(f.item_id) ? 'archived' : null;
        if (!add({
          kind: 'file',
          id: f.id,
          projectId: project.id,
          itemId: f.item_id,
          projectName: project.name,
          ...withProjectCode(project),
          title: f.file_name,
          ref: f.ref,
          typeLabel: `sur ${parent === 'card' ? 'l’élément' : 'la réunion'} « ${f.title} »`,
          state,
          projectDeleted,
          updatedAt: f.added_at,
          fields,
          parent,
        })) return;
      }
      if (isCapped()) return;
      await yieldTurn();
    }
  }

  /**
   * Lit toutes les pièces jointes, puis met l'index à jour (demande d'accès, FDP-08) ; rend les noms de celles dont le fichier est absent,
   * remplacé, trop gros ou illisible. Un scan pas encore reconnu, manqué ou reconnu en partie en fait partie (D-1084), un format sans
   * texte (son, vidéo) non.
   */
  async readAllFiles(): Promise<string[]> {
    const rows = this.s.db.all<{ kind: 'cardfile' | 'meetingfile'; id: string; itemId: string; fileName: string; relativePath: string; sha256: string }>(
      `SELECT 'cardfile' AS kind, id, item_id AS itemId, file_name AS fileName, relative_path AS relativePath, sha256 FROM card_files
       UNION ALL SELECT 'meetingfile', id, meeting_id, file_name, relative_path, sha256 FROM meeting_attachments`,
    );
    for (const r of rows) this.files.request(r);
    await this.files.settled();
    await this.warm();
    await this.files.settled();
    return [...rows.filter((r) => this.files.text(r.sha256) === null || (this.files.text(r.sha256) === '' && this.scans.incomplete(r))), ...this.s.db.all<{ fileName: string; sha256: string }>("SELECT file_name AS fileName, sha256 FROM document_versions WHERE content_text = ''").filter((v) => this.scans.incomplete(v))].map((r) => r.fileName);
  }

  /** Texte de chaque pièce jointe déjà lue (demande d'accès, D-1432). */
  *fileTexts(): Generator<{ id: string; itemId: string; fileName: string; text: string }> {
    for (const r of this.s.db.all<{ id: string; itemId: string; fileName: string; sha256: string }>('SELECT id, item_id AS itemId, file_name AS fileName, sha256 FROM card_files UNION ALL SELECT id, meeting_id, file_name, sha256 FROM meeting_attachments')) {
      yield { id: r.id, itemId: r.itemId, fileName: r.fileName, text: this.files.text(r.sha256) || this.scans.text(r.sha256) };
    }
  }

  /** Fin des lectures de pièces jointes en cours (essais). */
  async filesSettled(): Promise<void> {
    await this.files.settled();
  }

  /** Circuit le plus récent de chaque version d'un projet, avec les seuls visas (ni nom, ni motif). */
  private versionCircuits(projectId: string): Map<string, VersionCircuit> {
    const byCircuit = new Map<string, { verdict: VisaVerdict | null }[]>();
    for (const r of this.s.db.all<{ circuit_id: string; verdict: VisaVerdict | null }>(SQL.reviewVerdicts, projectId)) {
      (byCircuit.get(r.circuit_id) ?? byCircuit.set(r.circuit_id, []).get(r.circuit_id)!).push({ verdict: r.verdict });
    }
    const out = new Map<string, VersionCircuit>();
    // Ordre des identifiants croissant : le dernier circuit lu pour une version est le plus récent.
    for (const c of this.s.db.all<{ id: string; document_id: string; version_id: string; state: CircuitState }>(SQL.reviewCircuits, projectId)) {
      out.set(c.version_id, { documentId: c.document_id, state: c.state, verdicts: byCircuit.get(c.id) ?? [] });
    }
    return out;
  }
}

/** Les champs trouvés couvrent-ils tous les mots ? (le filtre de droits le redécide sur les seuls champs lisibles) */
/**
 * Champs trouvés dans une version (X-S) : son texte, lu en morceaux, et le titre du document, qui complète les mots sans faire trouver
 * seul ; l'extrait reste celui du texte. `null` : la version n'est pas trouvée.
 */
function versionFields(v: Pick<DocumentVersionRow, 'content_text' | 'title'>, words: readonly string[]): SearchRawField[] | null {
  const fields: SearchRawField[] = [];
  for (const chunk of contentChunks(v.content_text)) {
    const m = matchText(chunk, words);
    if (m.hits.length > 0) fields.push({ field: 'content', hits: m.hits, snippet: m.snippet });
  }
  if (fields.length === 0) return null;
  const title = matchText(v.title, words);
  if (title.hits.length > 0) fields.push({ field: 'content', hits: title.hits, snippet: fields[0]!.snippet });
  return covers(fields, words.length) ? fields : null;
}

function covers(fields: readonly SearchRawField[], wordCount: number): boolean {
  const seen = new Set<number>();
  for (const f of fields) for (const h of f.hits) seen.add(h.word);
  return seen.size >= wordCount;
}
