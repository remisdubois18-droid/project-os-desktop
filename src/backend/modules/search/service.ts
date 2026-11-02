/**
 * Service de la recherche globale (T10) : **lecture seule, lecture directe, par projet et par pages**. Aucune écriture, aucun
 * cache entre deux appels, aucune trace de la requête. Rend un résultat **brut non coupé** que le filtre de droits (module
 * `access`) réduit avant toute sortie (`contracts/api/search.ts`, `sources.ts`).
 *
 * Ce que l'on cherche : projet (nom, code, description) ; carte (titre, référence, description et responsable, **par les rôles
 * de la méthode** — jamais en parcourant toutes les valeurs) ; réunion (titre, référence, type). Un élément est carte ou
 * réunion, jamais les deux. Cède la main entre deux pages et deux projets (`setImmediate`) : `node:sqlite` est synchrone.
 */
import { PosError } from '../../../core/contracts/errors';
import type { SearchKind, SearchRawResult, SearchRawRow, SearchRawField, SearchState } from '../../../core/contracts/api/search';
import type { FieldValues } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { findType, roleValue } from '../../../core/domain/method-model';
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
      if (wants('card') || wants('meeting')) await this.itemRows(row, projectDeleted, words, p, wants, add, () => capped);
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
    projectDeleted: boolean,
    words: readonly string[],
    p: SearchRunParams,
    wants: (k: SearchKind) => boolean,
    add: (r: SearchRawRow) => boolean,
    isCapped: () => boolean,
  ): Promise<void> {
    let def: MethodDefinition;
    try {
      def = this.s.methods.definition(project.method_key, project.method_version);
    } catch {
      return; // méthode introuvable : le projet n'a pas d'éléments lisibles pour la recherche, jamais une exception
    }
    const meetingConfig = resolveMeetingsConfig(def).config;
    const meetingTypes = new Map(this.s.db.all<{ meeting_id: string; meeting_type: string }>(SQL.meetingTypes, project.id).map((r) => [r.meeting_id, r.meeting_type]));
    const archived = this.archivedIds(project.id, def);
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
            push('description', textOf(roleValue(type, 'description', values)));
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
