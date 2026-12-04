/**
 * Service de la recherche globale (T10) : **lecture seule, lecture directe, par projet et par pages**. Aucune écriture, aucun
 * cache entre deux appels, aucune trace de la requête. Rend un résultat **brut non coupé** que le filtre de droits (module
 * `access`) réduit avant toute sortie (`contracts/api/search.ts`, `sources.ts`).
 *
 * Ce que l'on cherche : projet (nom, code, description) ; carte (titre, référence, description et responsable, **par les rôles
 * de la méthode** — jamais en parcourant toutes les valeurs) ; réunion (titre, référence, type, notes générales et points de
 * l'ordre du jour) ; commentaire (texte non supprimé) ; case d'une liste à cocher (texte de la case, aidé du titre de sa liste). Un élément est carte ou réunion, jamais les deux. Cède la main entre deux pages et deux projets (`setImmediate`) : `node:sqlite` est synchrone.
 */
import { PosError } from '../../../core/contracts/errors';
import type { SearchKind, SearchRawResult, SearchRawRow, SearchRawField, SearchState } from '../../../core/contracts/api/search';
import type { FieldValues } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { findType, roleValue } from '../../../core/domain/method-model';
import { renderPlain } from '../../../core/domain/rich-text';
import { resolveMeetingsConfig, meetingTypeOf } from '../../../core/meetings/config';
import { SEARCH_RAW_MAX, type SearchField } from '../../../core/domain/search-rank';
import { matchText, parseQuery, SEARCH_TOO_SHORT } from '../../../core/domain/search-text';
import type { WorkspaceSession } from '../../workspace/session';
import { PAGE_SIZE, SQL } from './sources';

export interface SearchRunParams {
  query: string;
  kinds?: readonly SearchKind[];
  projectId?: string;
  includeTrash: boolean;
}

interface ProjectRow {
  id: string;
  name: string;
  code: string | null;
  description: string;
  method_key: string;
  method_version: string;
  updated_at: string;
  deleted_at: string | null;
}

interface ItemRow {
  id: string;
  type_key: string;
  ref: string;
  title: string;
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

const yieldTurn = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** Texte d'un champ de rôle : une chaîne, ou une liste de chaînes jointes ; tout le reste n'est pas un texte à chercher. */
function textOf(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string').join(' ');
  return '';
}

export class SearchService {
  constructor(private readonly s: WorkspaceSession) {}

  async run(p: SearchRunParams): Promise<SearchRawResult> {
    const parsed = parseQuery(p.query);
    // Refus sans rien citer de ce qui a été tapé (la phrase est fixe).
    if (parsed.problem === 'short') throw new PosError('VALIDATION', SEARCH_TOO_SHORT);
    if (parsed.problem === 'empty') throw new PosError('VALIDATION', 'Tapez ce que vous cherchez.');
    const words = parsed.words;
    const wants = (kind: SearchKind): boolean => p.kinds === undefined || p.kinds.includes(kind);
    const rows: SearchRawRow[] = [];
    let capped = false;
    const add = (row: SearchRawRow): boolean => {
      if (rows.length >= SEARCH_RAW_MAX) {
        capped = true;
        return false;
      }
      rows.push(row);
      return true;
    };

    const projects = p.projectId === undefined ? this.s.db.all<ProjectRow>(SQL.projects) : this.s.db.all<ProjectRow>(SQL.project, p.projectId);
    for (const row of projects) {
      if (capped) break;
      const projectDeleted = row.deleted_at !== null;
      // Un projet supprimé n'est cherché qu'avec la case « corbeille » ; ses éléments suivent.
      if (projectDeleted && !p.includeTrash) continue;
      if (wants('project')) this.projectRow(row, projectDeleted, words, add);
      if (wants('card') || wants('meeting') || wants('comment') || wants('case')) {
        let def: MethodDefinition | null = null;
        try {
          def = this.s.methods.definition(row.method_key, row.method_version);
        } catch {
          def = null; // méthode introuvable : le projet n'a pas d'éléments cherchables, jamais une exception
        }
        if (def) {
          const archived = this.archivedIds(row.id, def);
          if (wants('card') || wants('meeting')) await this.itemRows(row, def, projectDeleted, words, p, wants, add, () => capped, archived);
          if (wants('comment') && !capped) await this.commentRows(row, def, projectDeleted, words, p, add, () => capped, archived);
          if (wants('case') && !capped) await this.caseRows(row, def, projectDeleted, words, p, add, () => capped, archived);
        }
      }
      await yieldTurn();
    }
    return { rows, wordCount: words.length, capped };
  }

  private projectRow(row: ProjectRow, deleted: boolean, words: readonly string[], add: (r: SearchRawRow) => boolean): void {
    const fields: SearchRawField[] = [];
    for (const [field, text] of [['name', row.name], ['code', row.code ?? ''], ['description', row.description]] as [SearchField, string][]) {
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
    archivedSet: Set<string>,
  ): Promise<void> {
    const meetingConfig = resolveMeetingsConfig(def).config;
    const details = new Map(this.s.db.all<{ meeting_id: string; meeting_type: string; general_notes: string }>(SQL.meetingTypes, project.id).map((r) => [r.meeting_id, r]));
    const meetingTypes = new Map([...details].map(([id, r]) => [id, r.meeting_type]));
    // Notes et points de l'ordre du jour, lus seulement si une réunion peut être trouvée (kinds) ; le filtre de droits décide qui les lit.
    const agenda = new Map<string, { title: string; notes: string }[]>();
    if (wants('meeting')) for (const a of this.s.db.all<{ meeting_id: string; title: string; notes: string }>(SQL.agendaPoints, project.id)) (agenda.get(a.meeting_id) ?? agenda.set(a.meeting_id, []).get(a.meeting_id)!).push(a);
    const archived = archivedSet;
    let after = '';
    for (;;) {
      const page = this.s.db.all<ItemRow>(SQL.itemsPage, project.id, after, PAGE_SIZE);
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
        const fields: SearchRawField[] = [];
        const push = (field: SearchField, text: string): void => {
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
            push('note', a.title);
            push('note', a.notes);
          }
        } else {
          let values: FieldValues | null = null;
          if (item.fields !== '{}') {
            try {
              const parsed = JSON.parse(item.fields) as unknown;
              if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) values = parsed as FieldValues;
            } catch {
              continue; // fiche illisible : la ligne est ignorée, jamais une exception
            }
          }
          if (values) {
            // Description d'une carte : texte sans marques ; d'un lien, son texte sans son adresse (FINITIONS-D280 F3, EDITEUR-D4).
            // Nom, code et description d'un projet : lus comme avant.
            push('description', renderPlain(textOf(roleValue(type, 'description', values))));
            push('assignee', textOf(roleValue(type, 'assignee', values)));
          }
        }
        if (!covers(fields, words.length)) continue;
        const state: SearchState = trashed ? 'trash' : archived.has(item.id) ? 'archived' : null;
        if (!add({
          kind,
          id: item.id,
          projectId: project.id,
          itemId: item.id,
          projectName: project.name,
          title: item.title,
          ref: item.ref,
          typeLabel: type.label,
          state,
          projectDeleted,
          updatedAt: item.updated_at,
          fields,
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
    archived: Set<string>,
  ): Promise<void> {
    let after = '';
    for (;;) {
      const page = this.s.db.all<CommentRow>(SQL.commentsPage, project.id, after, PAGE_SIZE);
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
    archived: Set<string>,
  ): Promise<void> {
    let after = '';
    for (;;) {
      const page = this.s.db.all<CaseRow>(SQL.casesPage, project.id, after, PAGE_SIZE);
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
   * Cartes archivées d'un projet : archivées une à une, ou rangées dans une colonne archivée d'un tableau dont elles sont d'un type
   * (même règle que le module des tableaux, lue en SQL). Un projet sans vue Kanban ne masque rien.
   */
  private archivedIds(projectId: string, def: MethodDefinition): Set<string> {
    const out = new Set<string>();
    const boards = def.views.filter((v) => v.kind === 'kanban');
    if (boards.length === 0) return out;
    for (const r of this.s.db.all<{ item_id: string }>(SQL.archivedCards, projectId)) out.add(r.item_id);
    const types = new Map<string, Set<string>>(boards.map((v) => [v.key, new Set(v.typeKeys)]));
    const itemTypes = new Map<string, string>();
    for (const r of this.s.db.all<{ item_id: string; view_key: string }>(SQL.archivedColumnCards, projectId)) {
      const allowed = types.get(r.view_key);
      if (!allowed || out.has(r.item_id)) continue;
      let type = itemTypes.get(r.item_id);
      if (type === undefined) {
        type = this.s.db.get<{ type_key: string }>('SELECT type_key FROM items WHERE id = ?', r.item_id)?.type_key ?? '';
        itemTypes.set(r.item_id, type);
      }
      if (allowed.has(type)) out.add(r.item_id);
    }
    return out;
  }
}

/** Les champs trouvés couvrent-ils tous les mots ? (le filtre de droits le redécide sur les seuls champs lisibles) */
function covers(fields: readonly SearchRawField[], wordCount: number): boolean {
  const seen = new Set<number>();
  for (const f of fields) for (const h of f.hits) seen.add(h.word);
  return seen.size >= wordCount;
}
