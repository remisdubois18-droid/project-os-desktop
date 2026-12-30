/**
 * « Tout ce qui la concerne » (FDP-08, option A, D-469) : rassemble les données qui citent une personne, pour répondre à une demande
 * d'accès. **Lecture seule**. Règles et limites : `src/core/people/everything.ts`.
 *
 * Trois façons d'être concernée : son nom (ou une autre écriture) est dans un texte ; une ligne est rattachée à sa fiche (temps passés,
 * affectation, taux…) ; elle est l'auteur d'une ligne. Ce dernier cas est compté par nature et par projet, sauf un commentaire, montré.
 * Les pièces jointes sont cherchées par la recherche de l'application, qui lit déjà leur texte.
 */
import type { MethodDefinition } from '../../../core/contracts/method';
import { formatDateFr } from '../../../core/domain/dates';
import { plural } from '../../../core/domain/text';
import { journalActionText } from '../../../core/journal/action-labels';
import { groupTraces, nameMatcher, type NameMatcher, type PersonTrace, type PersonTraceGroup, type PersonTraces } from '../../../core/people/everything';
import type { SearchHit } from '../../../core/contracts/api/search';
import type { PersonRecord } from '../../../core/contracts/api/people';
import { PosError } from '../../../core/contracts/errors';
import type { WorkspaceSession } from '../../workspace/session';
import { rateStepsText, type RateStep } from '../../../core/resources';
import { readJson } from '../../util/json';
import { COLUMN_WORDS, PRIVATE_TABLES, TABLE_WORDS, VALUE_WORDS, WHOLE_ROW } from './everything-labels';
import { cellTexts, scanPages, scanTables, type ScanTable } from './scan';

/** Signes gardés de part et d'autre d'une citation. */
const AROUND = 200;
const JOIN = ' […] ';
/** Colonnes qui disent l'auteur d'une ligne. */
const AUTHOR = /(^|_)by(_name)?$/;
/** Colonnes qui rattachent une ligne à un élément, une réunion ou un document. */
const ITEM_COLUMNS = ['item_id', 'meeting_id', 'document_id', 'target_item_id', 'result_item_id'];
const DATE_COLUMNS = ['updated_at', 'created_at', 'at', 'added_at', 'given_at', 'decided_at', 'day', 'from_day'];

/** Recherche dans le texte des pièces jointes, fournie par le module. */
export interface FileSearch {
  /** Lit d'abord le texte de toutes les pièces ; rend les noms de celles qui n'ont pas pu l'être. */
  readAll(): Promise<string[]>;
  find(query: string): Promise<{ hits: SearchHit[]; cut: boolean }>;
}

const CLOSED_MESSAGE = 'L’Espace de travail a été fermé pendant la recherche : ouvrez-le et recommencez.';
/** Pièces illisibles nommées au plus dans la phrase ; au-delà, leur nombre. */
const UNREAD_NAMED = 10;

/** Ce qui n'a pas été cherché, à dire : une demande d'accès incomplète ne doit pas passer pour complète. */
function missingSentences(unread: readonly string[], cut: boolean): string[] {
  const more = unread.length - UNREAD_NAMED;
  const names = `${unread.slice(0, UNREAD_NAMED).join(', ')}${more > 0 ? ` et ${plural(more, 'autre', 'autres')}` : ''}`;
  return [
    ...(unread.length === 0 ? [] : [`${plural(unread.length, 'pièce jointe n’a pas pu être lue', 'pièces jointes n’ont pas pu être lues')} (fichier absent, modifié ou trop gros, scan pas reconnu en entier), à vérifier à la main : ${names}.`]),
    ...(cut ? ['Trop de pièces jointes portent ces mots : leur liste est incomplète. Cherchez aussi dans « Rechercher ou demander ».'] : []),
  ];
}

const yieldTurn = () => new Promise<void>((done) => setImmediate(done));

interface Owner {
  projectId: string | null;
  ref: string | null;
  title: string | null;
  type: string | null;
  trashed: boolean;
}

class Gatherer {
  private readonly items = new Map<string, Owner>();
  private readonly projects = new Map<string, { name: string; trashed: boolean; method: MethodDefinition | null }>();
  readonly traces: PersonTrace[] = [];
  private readonly authored = new Map<string, { label: string; projectId: string | null; n: number; from: string | null; to: string | null }>();

  /** Personne du poste, qui lit ce relevé. */
  private readonly reader: string;

  constructor(
    s: WorkspaceSession,
    private readonly person: PersonRecord,
    private readonly names: NameMatcher,
  ) {
    this.reader = s.actor.id;
    for (const p of s.db.all<{ id: string; name: string; method_key: string; method_version: string; deleted_at: string | null }>('SELECT id, name, method_key, method_version, deleted_at FROM projects')) {
      let method: MethodDefinition | null = null;
      try {
        method = s.methods.definition(p.method_key, p.method_version);
      } catch {
        // méthode introuvable : les champs gardent leur texte, sans leur libellé
      }
      this.projects.set(p.id, { name: p.name, trashed: p.deleted_at !== null, method });
    }
    for (const i of s.db.all<{ id: string; project_id: string; ref: string; title: string; type_key: string; deleted_at: string | null }>('SELECT id, project_id, ref, title, type_key, deleted_at FROM items')) {
      this.items.set(i.id, { projectId: i.project_id, ref: i.ref, title: i.title, type: i.type_key, trashed: i.deleted_at !== null });
    }
  }

  private words(table: string): readonly [PersonTraceGroup, string] {
    return TABLE_WORDS[table] ?? ['autres', 'Réglage ou donnée technique'];
  }

  private place(table: string, row: Record<string, unknown>): { itemId: string | null; owner: Owner | null; projectId: string | null } {
    const itemId = table === 'items' ? (row.id as string) : (ITEM_COLUMNS.map((c) => row[c]).find((v): v is string => typeof v === 'string' && this.items.has(v)) ?? null);
    const owner = itemId === null ? null : this.items.get(itemId)!;
    const own = table === 'projects' ? row.id : (row.project_id ?? row.scope_project_id);
    return { itemId, owner, projectId: typeof own === 'string' ? own : (owner?.projectId ?? null) };
  }

  add(group: PersonTraceGroup, label: string, at: string | null, where: { projectId: string | null; itemId?: string | null; owner?: Owner | null }, field: string | null, text: string, privateToStation = false): void {
    const project = where.projectId === null ? undefined : this.projects.get(where.projectId);
    this.traces.push({
      group,
      label,
      projectId: project ? where.projectId : null,
      projectName: project?.name ?? null,
      itemId: where.itemId ?? null,
      ref: where.owner?.ref ?? null,
      title: where.owner?.title ?? null,
      field,
      text,
      at,
      trashed: (project?.trashed ?? false) || (where.owner?.trashed ?? false),
      privateToStation,
    });
  }

  /** Libellé d'un champ d'élément ou de projet dans sa méthode ; `null` si la méthode ne le connaît pas. */
  private fieldWord(table: string, projectId: string | null, type: string | null, key: string | null): string | null {
    if (key === null || projectId === null) return null;
    const def = this.projects.get(projectId)?.method;
    const fields = table === 'projects' ? def?.projectFields : def?.objectTypes.find((t) => t.key === type)?.fields;
    return fields?.find((f) => f.key === key)?.label ?? null;
  }

  private wholeRow(t: ScanTable, row: Record<string, unknown>): string {
    return t.columns
      .filter((c) => COLUMN_WORDS[c] !== undefined && row[c] !== null && row[c] !== '' && !(c === 'later' && row[c] === '[]'))
      .map((c) => {
        const v = row[c];
        const words = c === 'later' ? rateStepsText(readJson(String(v)) as RateStep[]) : typeof v !== 'string' ? String(v) : /^\d{4}-\d{2}-\d{2}$/.test(v) ? formatDateFr(v) : (VALUE_WORDS[v] ?? cellTexts(v).map((x) => x.text).join(' ; '));
        return `${COLUMN_WORDS[c]} : ${words}`;
      })
      .join(' · ');
  }

  private countAuthored(label: string, projectId: string | null, at: string | null): void {
    const key = `${projectId ?? ''}\u0000${label}`;
    const known = this.authored.get(key);
    if (!known) this.authored.set(key, { label, projectId, n: 1, from: at, to: at });
    else {
      known.n += 1;
      if (at !== null) {
        if (known.from === null || at < known.from) known.from = at;
        if (known.to === null || at > known.to) known.to = at;
      }
    }
  }

  row(t: ScanTable, row: Record<string, unknown>): void {
    const [group, label] = this.words(t.name);
    const { itemId, owner, projectId } = this.place(t.name, row);
    const at = (DATE_COLUMNS.map((c) => row[c]).find((v) => typeof v === 'string') as string | undefined) ?? null;
    const isPrivate = PRIVATE_TABLES.has(t.name);
    const where = { projectId, itemId, owner };

    const authors = t.text.filter((c) => AUTHOR.test(c) && c !== 'authorized_by');
    const isAuthor = authors.some((c) => typeof row[c] === 'string' && this.names.test(row[c] as string));
    // V-08 : texte non enregistré d'une autre personne que celle de ce poste.
    const othersText = (t.name === 'ui_unsaved_copies' || t.name === 'ui_drafts') && typeof row.kept_by === 'string' && row.kept_by !== this.reader;
    if (isAuthor) {
      if (t.name === 'card_comments' && row.deleted_at === null) {
        this.add('commentaires', 'Commentaire écrit par elle', at, where, null, String(row.text ?? ''));
        return;
      }
      this.countAuthored(label, othersText ? null : projectId, at);
    }

    const linked = row.person_id === this.person.id || (t.name === 'people' && row.id === this.person.id);
    const found: { field: string | null; passages: string[] }[] = [];
    for (const c of t.text) {
      if (authors.includes(c)) continue;
      const byField = new Map<string | null, string[]>();
      for (const { key, text } of cellTexts(row[c])) {
        const passages = this.names.passages(text, AROUND);
        if (passages.length === 0) continue;
        const field = (c === 'fields' ? this.fieldWord(t.name, projectId, t.name === 'items' ? (owner?.type ?? null) : null, key) : null) ?? COLUMN_WORDS[c] ?? null;
        byField.set(field, [...(byField.get(field) ?? []), ...passages]);
      }
      for (const [field, passages] of byField) found.push({ field, passages });
    }
    if (!linked && found.length === 0) return;
    // Le relevé dit que ce texte la cite, jamais ce qu'il contient ni d'où il vient.
    if (othersText) {
      this.add(group, label, at, { projectId: null }, null, `Un texte non enregistré de « ${String(row.kept_by_name)} » cite cette personne. Il est gardé pour son auteur : son contenu n’est pas montré.`, isPrivate);
      return;
    }
    if (linked || WHOLE_ROW.has(t.name)) {
      this.add(group, label, at, where, null, this.wholeRow(t, row), isPrivate);
      return;
    }
    for (const f of found) this.add(group, label, at, where, f.field, f.passages.join(JOIN), isPrivate);
  }

  /** Une ligne du Journal : ce qu'elle dit de la personne ; un geste fait par elle est compté. */
  event(row: Record<string, unknown>): void {
    const projectId = typeof row.project_id === 'string' ? row.project_id : null;
    const at = row.at as string;
    const itemId = this.items.has(row.entity_id as string) ? (row.entity_id as string) : null;
    if (typeof row.actor_name === 'string' && this.names.test(row.actor_name)) this.countAuthored('Geste inscrit au Journal', projectId, at);
    const passages = [row.changes, row.data].flatMap((v) => cellTexts(v).flatMap((x) => this.names.passages(x.text, AROUND)));
    if (passages.length === 0) return;
    this.add(
      'journal',
      journalActionText(row.action as string, row.entity_kind as string),
      at,
      { projectId, itemId, owner: itemId === null ? null : this.items.get(itemId)! },
      null,
      [...new Set(passages)].join(JOIN),
      // Le motif d'un gel reste sur ce poste, au Journal comme dans sa table.
      row.action === 'retention.held',
    );
  }

  finish(): PersonTrace[] {
    for (const a of this.authored.values()) {
      const span = a.from === null || a.to === null ? '' : `, du ${formatDateFr(a.from.slice(0, 10))} au ${formatDateFr(a.to.slice(0, 10))}`;
      this.add('auteur', a.label, a.to, { projectId: a.projectId }, null, `${plural(a.n, 'ligne porte', 'lignes portent')} son nom d’auteur${span}`);
    }
    // Les plus récentes d'abord dans chaque famille ; à date égale, l'ordre de lecture.
    return this.traces.sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
  }
}

/** Rassemble tout ce qui concerne une personne. `max` : lignes rendues par famille (les totaux restent entiers). */
export async function gatherPerson(s: WorkspaceSession, people: readonly PersonRecord[], id: string, searchFiles: FileSearch, max: number, exported: boolean): Promise<PersonTraces> {
  const p = people.find((x) => x.id === id);
  if (!p) throw new PosError('NOT_FOUND', 'Personne introuvable dans la liste de cet Espace de travail.', { id });
  const names = [p.name, ...p.aliases.map((a) => a.name)];
  const matcher = nameMatcher(names);
  const g = new Gatherer(s, p, matcher);
  for (const t of scanTables(s.db)) {
    for (const rows of scanPages(s.db, t)) {
      for (const row of rows) {
        if (t.name === 'events') g.event(row);
        // D-1084 : un texte par contenu ; il se montre à chaque version qui le porte, une pièce jointe est lue plus bas.
        else if (t.name === 'search_scans') for (const v of s.db.all<Record<string, unknown>>("SELECT document_id AS item_id, project_id, created_at FROM document_versions WHERE sha256 = ? AND content_text = ''", row.sha256)) g.row({ ...t, text: ['text'] }, { ...v, text: row.text });
        else g.row(t, row);
      }
      await yieldTurn();
      if (s.isClosed) throw new PosError('CONFLICT', CLOSED_MESSAGE);
    }
  }
  const unread = await searchFiles.readAll();
  if (s.isClosed) throw new PosError('CONFLICT', CLOSED_MESSAGE);
  let cut = false;
  const seen = new Set<string>();
  for (const name of names) {
    const found = await searchFiles.find(name);
    cut ||= found.cut;
    for (const h of found.hits) {
      if (seen.has(h.id)) continue;
      seen.add(h.id);
      const owner: Owner = { projectId: h.projectId, ref: h.ref, title: h.title, type: null, trashed: h.state === 'trash' };
      g.add('documents', 'Pièce jointe qui contient les mots de son nom', null, { projectId: h.projectId, itemId: h.itemId, owner }, h.typeLabel || null, h.snippet || h.title);
    }
  }
  const all = g.finish();
  const kept = exported ? all.filter((t) => !t.privateToStation) : all;
  return { name: p.name, names, at: s.now(), total: kept.length, groups: groupTraces(kept, max), privateCount: all.filter((t) => t.privateToStation).length, missing: missingSentences(unread, cut) };
}
