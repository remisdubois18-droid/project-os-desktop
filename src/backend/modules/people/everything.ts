/**
 * « Tout ce qui la concerne » (FDP-08, option A, D-469) : rassemble les données qui citent une personne, pour répondre à une demande
 * d'accès. **Lecture seule**. Règles et limites : `src/core/people/everything.ts`.
 *
 * Trois façons d'être concernée : son nom (ou une autre écriture) est dans un texte ; une ligne est rattachée à sa fiche (temps passés,
 * affectation, taux…) ; elle est l'auteur d'une ligne. Ce dernier cas est compté par nature et par projet, sauf un commentaire, montré.
 * Les pièces jointes sont cherchées par la recherche de l'application, qui lit déjà leur texte.
 *
 * D-1245 : une fiche qui **décrit** la personne (invité, inscription, partie prenante, contact d'un fournisseur, réponse à un formulaire) est
 * montrée en entier, avec ses commentaires, ses pièces et son Journal ; d'une transcription, on montre ce que la personne a dit.
 *
 * D-1432 : les courriels et téléphones de ces fiches sont cherchés aussi, sauf ceux d'un service ou d'une autre personne. Une donnée trouvée
 * ainsi n'est montrée que par le passage : une adresse ou un numéro peut être partagé sans qu'aucune fiche ne le dise.
 *
 * D-1524 : un échange de commentaires où elle est nommée est montré avec ses autres messages : la réponse parle souvent d'elle sans la nommer.
 */
import type { FieldValue, FieldValues } from '../../../core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { threadRoots } from '../../../core/domain/card-notes';
import { formatDateFr, localDay } from '../../../core/domain/dates';
import { displayValue } from '../../../core/domain/fields';
import { findState, findWorkflow } from '../../../core/domain/method-model';
import { plural } from '../../../core/domain/text';
import { journalActionText } from '../../../core/journal/action-labels';
import { CONTACTS_MAX, contactMatcher, contactsOf, isServiceBox, uniqueContacts, type ContactMatcher, type PersonContact } from '../../../core/people/contacts';
import { groupTraces, nameMatcher, passagesAt, type NameMatcher, type PersonTrace, type PersonTraceGroup, type PersonTraces } from '../../../core/people/everything';
import { saidInMinutes, saidInTranscript } from '../../../core/people/spoken';
import { describesPerson, personFieldsOf } from '../../../core/people/subject';
import type { SearchHit } from '../../../core/contracts/api/search';
import type { PersonRecord } from '../../../core/contracts/api/people';
import { PosError } from '../../../core/contracts/errors';
import type { WorkspaceSession } from '../../workspace/session';
import { rateStepsText, type RateStep } from '../../../core/resources';
import { readJson } from '../../util/json';
import { COLUMN_WORDS, PRIVATE_TABLES, SUBJECT_ROWS, TABLE_WORDS, VALUE_WORDS, WHOLE_ROW, WHOLE_WHEN } from './everything-labels';
import { cellTexts, scanPages, scanTables, type ScanTable } from './scan';

/** Signes gardés de part et d'autre d'une citation. */
const AROUND = 200;
const JOIN = ' […] ';
/** Paroles d'une personne montrées à l'écran au plus, en signes ; l'export les a toutes. */
const SPOKEN_SHOWN = 4000;
/** Suite d'un commentaire dont l'échange n'est pas montré (D-1524). */
const UNSHOWN = ' (échange à lire dans la fiche)';
/** Une valeur vide dans une phrase du Journal. */
const EMPTY = '(vide)';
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
  /** Texte de chaque pièce lue, son nom compris. */
  texts(): Iterable<{ id: string; itemId: string; fileName: string; text: string }>;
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

function parsed(value: unknown): unknown {
  try {
    return typeof value === 'string' ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

class Gatherer {
  private readonly items = new Map<string, Owner & { ref: string; title: string }>();
  /** Éléments qui décrivent la personne (D-1245). */
  private readonly subjects = new Set<string>();
  /** Commentaires d'un échange où elle est nommée, montrés avec lui (D-1524) ; et ceux d'un échange qui n'est pas montré, à lire dans sa fiche. */
  private readonly exchanged = new Set<string>();
  private readonly unshown = new Set<string>();
  private readonly projects = new Map<string, { name: string; trashed: boolean; method: MethodDefinition | null }>();
  readonly traces: PersonTrace[] = [];
  private readonly authored = new Map<string, { label: string; projectId: string | null; n: number; from: string | null; to: string | null }>();

  /** Personne du poste, qui lit ce relevé. */
  private readonly reader: string;
  /** Courriels et téléphones lus dans les fiches qui la décrivent, ou donnés à la main (D-1432). */
  contacts: PersonContact[] = [];
  /** Contacts portés par la fiche de quelqu'un d'autre : pas cherchés d'office. */
  private readonly others = new Set<string>();
  private reached: ContactMatcher = contactMatcher([]);

  constructor(
    s: WorkspaceSession,
    private readonly person: PersonRecord | null,
    private readonly names: NameMatcher,
    private readonly exported: boolean,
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
    // Celui qui a répondu à un formulaire : la fiche créée porte ses réponses.
    for (const x of s.db.all<{ item: string; respondent_name: string }>('SELECT item, respondent_name FROM form_receipts WHERE item IS NOT NULL AND respondent_name IS NOT NULL')) {
      if (names.designates(x.respondent_name)) this.subjects.add(x.item);
    }
  }

  /** Repère une fiche qui décrit la personne ; à lire pour tous les éléments avant les autres tables. */
  spot(row: Record<string, unknown>): void {
    const [title, raw] = [String(row.title), String(row.fields)];
    const known = this.subjects.has(row.id as string);
    const method = this.projects.get(row.project_id as string)?.method ?? null;
    const typeKey = row.type_key as string;
    const describesSomeone = personFieldsOf(method, typeKey) !== null;
    if (!known && !describesSomeone && !this.names.test(title) && !this.names.test(raw)) return;
    const fields = (parsed(raw) ?? {}) as FieldValues;
    const own = known || describesPerson(method, { typeKey, title, fields }, this.names);
    if (!own && !describesSomeone) return;
    if (own) this.subjects.add(row.id as string);
    for (const v of Object.values(fields)) if (typeof v === 'string') this.note(v, own);
  }

  private note(value: string, own: boolean): void {
    if (own) this.contacts.push(...contactsOf(value));
    else for (const c of contactsOf(value)) this.others.add(c.key);
  }

  /** Contacts à chercher d'office, et ceux qui restent de côté parce qu'ils sont aussi à d'autres. */
  ownContacts(): { own: PersonContact[]; aside: PersonContact[] } {
    const all = uniqueContacts(this.contacts);
    const shared = (c: PersonContact) => isServiceBox(c) || this.others.has(c.key);
    return { own: all.filter((c) => !shared(c)), aside: all.filter(shared) };
  }

  /** Contacts des autres fiches qui la décrivent : fournisseur, participant à une réunion. */
  spotContacts(s: WorkspaceSession): void {
    for (const x of s.db.all<{ name: string; other_names: string; contact: string; phone: string; email: string }>('SELECT name, other_names, contact, phone, email FROM suppliers_cards')) {
      const own = [x.name, x.other_names, x.contact].some((v) => this.designated(v));
      for (const v of [x.email, x.phone]) this.note(v, own);
    }
    for (const x of s.db.all<{ name: string; email: string }>('SELECT name, email FROM meeting_participants WHERE email IS NOT NULL')) this.note(x.email, this.names.designates(x.name));
  }

  /** Échanges de commentaires où elle est nommée (D-1524) ; un nom plus long que le sien n'y suffit pas. */
  spotThreads(s: WorkspaceSession): void {
    const rows = s.db.all<{ id: string; parentId: string | null; deletedAt: string | null; text: string }>(
      'SELECT id, parent_id AS parentId, deleted_at AS deletedAt, text FROM card_comments WHERE parent_id IS NOT NULL OR id IN (SELECT parent_id FROM card_comments)',
    );
    const roots = threadRoots(rows);
    const living = rows.filter((r) => r.deletedAt === null);
    const named = new Set(living.flatMap((r) => (this.names.named(r.text) ? [roots.get(r.id)!] : [])));
    const size = new Map<string, number>();
    for (const r of living) size.set(roots.get(r.id)!, (size.get(roots.get(r.id)!) ?? 0) + 1);
    for (const r of living) {
      const root = roots.get(r.id)!;
      if (named.has(root)) this.exchanged.add(r.id);
      else if (size.get(root)! > 1) this.unshown.add(r.id);
    }
  }

  /** Contacts cherchés avec le nom ; à fixer avant de lire les tables. */
  reach(contacts: readonly PersonContact[]): void {
    this.contacts = [...contacts];
    this.reached = contactMatcher(contacts);
  }

  /** Passages qui la citent, par son nom ou par l'un de ses contacts. */
  private cited(text: string): string[] {
    return passagesAt(text, [...this.names.spans(text), ...this.reached.spans(text)], AROUND);
  }

  /** Une pièce jointe dont le texte porte l'un de ses contacts. */
  file(f: { itemId: string; fileName: string; text: string }): void {
    const owner = this.items.get(f.itemId);
    if (!owner) return;
    const passages = [f.fileName, f.text].flatMap((x) => passagesAt(x, this.reached.spans(x), AROUND));
    if (passages.length === 0) return;
    this.add('documents', 'Pièce jointe qui porte son courriel ou son téléphone', null, { projectId: owner.projectId, itemId: f.itemId, owner }, `« ${f.fileName} »`, passages.join(JOIN));
  }

  private typeOf(projectId: string | null, type: string | null): ObjectTypeDef | undefined {
    return projectId === null ? undefined : this.projects.get(projectId)?.method?.objectTypes.find((t) => t.key === type);
  }

  /** Une fiche entière : titre, statut et tous ses champs remplis, avec les mots de sa méthode. */
  private wholeItem(row: Record<string, unknown>): string {
    const projectId = row.project_id as string;
    const type = this.typeOf(projectId, row.type_key as string);
    const def = this.projects.get(projectId)?.method;
    const state = (def ? findState(findWorkflow(def, row.type_key as string), row.state as string | null)?.label : undefined) ?? (row.state as string | null);
    const values = (parsed(row.fields) ?? {}) as FieldValues;
    const fields = Object.entries(values).flatMap(([key, value]) => {
      const field = type?.fields.find((f) => f.key === key);
      const text = displayValue(field, value, this.items);
      return text === '' ? [] : [`${field?.label ?? key} : ${text}`];
    });
    return [`Titre : ${String(row.title)}`, ...(state ? [`Statut : ${state}`] : []), ...fields].join(' · ');
  }

  /** Ce que la personne a dit dans une transcription ou un compte rendu ; chaîne vide : elle n'y parle pas. */
  private said(table: string, row: Record<string, unknown>): string {
    let text = '';
    if (table === 'recording_transcripts') text = saidInTranscript(parsed(row.segments), this.names);
    else if (table === 'meeting_minutes' || table === 'meeting_minutes_drafts') {
      const kept = parsed(row.speakers);
      const speakers = Array.isArray(kept) ? (kept as { speaker?: unknown }[]).flatMap((x) => (typeof x?.speaker === 'string' ? [x.speaker] : [])) : [];
      if (speakers.some((x) => this.names.designates(x))) text = cellTexts(row.sections).map((x) => saidInMinutes(x.text, speakers, this.names)).filter(Boolean).join('\n\n');
    }
    return this.exported || text.length <= SPOKEN_SHOWN ? text : `${text.slice(0, SPOKEN_SHOWN)}… (la suite est dans l’export)`;
  }

  /** Vrai si cette valeur désigne la personne, et pas seulement un nom plus long que le sien. */
  private designated(value: unknown): boolean {
    return cellTexts(value).some((x) => this.names.designates(x.text));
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
      .flatMap((c) => {
        const v = row[c];
        const words = c === 'later' ? rateStepsText(readJson(String(v)) as RateStep[]) : typeof v !== 'string' ? String(v) : /^\d{4}-\d{2}-\d{2}$/.test(v) ? formatDateFr(v) : (VALUE_WORDS[v] ?? cellTexts(v).map((x) => x.text).join(' ; '));
        return words === '' ? [] : [`${COLUMN_WORDS[c]} : ${words}`];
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
    const [group, word] = this.words(t.name);
    const { itemId, owner, projectId } = this.place(t.name, row);
    const subject = itemId !== null && this.subjects.has(itemId);
    const rest = t.name === 'card_comments' && !subject && this.unshown.has(row.id as string) ? UNSHOWN : '';
    const label = `${word}${rest}`;
    const at = (DATE_COLUMNS.map((c) => row[c]).find((v) => typeof v === 'string') as string | undefined) ?? null;
    const isPrivate = PRIVATE_TABLES.has(t.name);
    const where = { projectId, itemId, owner };

    const authors = t.text.filter((c) => AUTHOR.test(c) && c !== 'authorized_by');
    const isAuthor = authors.some((c) => typeof row[c] === 'string' && this.names.test(row[c] as string));
    // V-08 : texte non enregistré d'une autre personne que celle de ce poste.
    const othersText = (t.name === 'ui_unsaved_copies' || t.name === 'ui_drafts') && typeof row.kept_by === 'string' && row.kept_by !== this.reader;
    if (isAuthor) {
      if (t.name === 'card_comments' && row.deleted_at === null && authors.some((c) => this.designated(row[c]))) {
        this.add('commentaires', `Commentaire écrit par elle${rest}`, at, where, null, String(row.text ?? ''));
        return;
      }
      this.countAuthored(word, othersText ? null : projectId, at);
    }

    const linked = this.person !== null && (row.person_id === this.person.id || (t.name === 'people' && row.id === this.person.id));
    if (subject && t.name === 'items') {
      this.add(group, label, at, where, null, this.wholeItem(row));
      return;
    }
    const said = this.said(t.name, row);
    if (said !== '') this.add(group, label, at, where, 'Ses paroles', said, isPrivate);
    const found: { field: string | null; passages: string[] }[] = [];
    for (const c of t.text) {
      if (authors.includes(c)) continue;
      const byField = new Map<string | null, string[]>();
      for (const { key, text } of cellTexts(row[c])) {
        // Son nom devant chaque passage n'apprend rien de plus que ses paroles, montrées plus haut.
        if (said !== '' && key === 'speaker') continue;
        const passages = this.cited(text);
        if (passages.length === 0) continue;
        const field = (c === 'fields' ? this.fieldWord(t.name, projectId, t.name === 'items' ? (owner?.type ?? null) : null, key) : null) ?? COLUMN_WORDS[c] ?? null;
        byField.set(field, [...(byField.get(field) ?? []), ...passages]);
      }
      for (const [field, passages] of byField) found.push({ field, passages });
    }
    const attached = subject && SUBJECT_ROWS.has(t.name);
    if (!attached && found.length === 0 && t.name === 'card_comments' && row.deleted_at === null && this.exchanged.has(row.id as string)) {
      this.add(group, 'Commentaire du même échange', at, where, null, String(row.text ?? ''));
      return;
    }
    if (!linked && !attached && found.length === 0) return;
    // Le relevé dit que ce texte la cite, jamais ce qu'il contient ni d'où il vient.
    if (othersText) {
      this.add(group, label, at, { projectId: null }, null, `Un texte non enregistré de « ${String(row.kept_by_name)} » cite cette personne. Il est gardé pour son auteur : son contenu n’est pas montré.`, isPrivate);
      return;
    }
    const describes = (WHOLE_WHEN[t.name] ?? (WHOLE_ROW.has(t.name) ? t.text.filter((c) => !authors.includes(c)) : [])).some((c) => this.designated(row[c]));
    if (linked || attached || describes) {
      const text = this.wholeRow(t, row);
      // Un commentaire supprimé n'a plus de texte.
      if (text !== '') this.add(group, label, at, where, null, text, isPrivate);
      return;
    }
    // Un message envoyé dit son objet ; la fiche d'une autre personne, trouvée par un contact partagé, dit son nom : sinon rien ne la désigne.
    const subjectOf = typeof row.recipients === 'string' && typeof row.subject === 'string' ? ` · Objet : ${row.subject}` : '';
    const holder = (t.name === 'suppliers_cards' || t.name === 'meeting_participants') && typeof row.name === 'string' ? row.name : null;
    for (const f of found) this.add(group, label, at, where, holder === null || f.field === COLUMN_WORDS.name ? f.field : `${f.field ?? 'Fiche'} (fiche « ${holder} »)`, `${f.passages.join(JOIN)}${f.field === COLUMN_WORDS.recipients ? subjectOf : ''}`, isPrivate);
  }

  /** Une ligne du Journal : ce qu'elle dit de la personne ; un geste fait par elle est compté. */
  event(row: Record<string, unknown>): void {
    const projectId = typeof row.project_id === 'string' ? row.project_id : null;
    const at = row.at as string;
    const itemId = this.items.has(row.entity_id as string) ? (row.entity_id as string) : null;
    if (typeof row.actor_name === 'string' && this.names.test(row.actor_name)) this.countAuthored('Geste inscrit au Journal', projectId, at);
    const passages = [row.changes, row.data].flatMap((v) => cellTexts(v).flatMap((x) => this.cited(x.text)));
    if (itemId !== null && this.subjects.has(itemId)) passages.push(...this.changed(row.changes, projectId, itemId));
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

  /** Ce qui a changé dans une fiche qui décrit la personne : « Courriel : avant → après ». */
  private changed(changes: unknown, projectId: string | null, itemId: string): string[] {
    const list = parsed(changes);
    if (!Array.isArray(list)) return [];
    const type = this.typeOf(projectId, this.items.get(itemId)!.type);
    const def = projectId === null ? null : this.projects.get(projectId)?.method;
    return (list as { field?: unknown; before?: unknown; after?: unknown }[]).flatMap((c) => {
      if (typeof c?.field !== 'string') return [];
      const field = type?.fields.find((f) => `fields.${f.key}` === c.field);
      const word = field?.label ?? (c.field === 'title' ? 'Titre' : c.field === 'state' ? 'Statut' : null);
      if (word === null) return [];
      const show = (v: unknown): string => (c.field === 'state' && def ? (findState(findWorkflow(def, type?.key ?? ''), String(v))?.label ?? String(v)) : displayValue(field, v as FieldValue) || EMPTY);
      return [`${word} : ${show(c.before)} → ${show(c.after)}`];
    });
  }

  finish(): PersonTrace[] {
    for (const a of this.authored.values()) {
      const span = a.from === null || a.to === null ? '' : `, du ${formatDateFr(localDay(a.from))} au ${formatDateFr(localDay(a.to))}`;
      this.add('auteur', a.label, a.to, { projectId: a.projectId }, null, `${plural(a.n, 'ligne porte', 'lignes portent')} son nom d’auteur${span}`);
    }
    // Les plus récentes d'abord dans chaque famille ; à date égale, l'ordre de lecture.
    return this.traces.sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
  }
}

/** Personne cherchée : sa fiche, ou un nom qui n'est pas dans la liste (un invité, le contact d'un fournisseur ; D-1245). */
export interface PersonWanted {
  id?: string | undefined;
  name?: string | undefined;
  /** Courriels et téléphones à chercher, à la place de ceux des fiches (D-1432). */
  contacts?: readonly string[] | undefined;
}

/** Contacts donnés à la main : chacun doit se lire comme un courriel ou un téléphone. */
function givenContacts(given: readonly string[]): PersonContact[] {
  return given.flatMap((x) => {
    const read = contactsOf(x);
    if (read.length === 0) throw new PosError('VALIDATION', `« ${x} » n’est ni un courriel ni un numéro de téléphone complet.`);
    return read;
  });
}

function wantedPerson(people: readonly PersonRecord[], wanted: PersonWanted): { person: PersonRecord | null; names: string[] } {
  const written = wanted.name === undefined ? null : wanted.name.trim();
  // Un nom déjà dans la liste, sous l'une de ses écritures : sa fiche, avec les autres écritures.
  const person = people.find((x) => (written === null ? x.id === wanted.id : nameMatcher([x.name, ...x.aliases.map((a) => a.name)]).whole(written))) ?? null;
  if (person) return { person, names: [person.name, ...person.aliases.map((a) => a.name)] };
  if (written === null) throw new PosError('NOT_FOUND', 'Personne introuvable dans la liste de cet Espace de travail.', { id: wanted.id });
  // Un mot seul trouverait trop de monde : « Martin » donnerait à l'un les données des autres.
  if (written.split(/[^\p{L}\p{N}]+/u).filter(Boolean).length < 2) throw new PosError('VALIDATION', 'Écrivez le prénom et le nom : un mot seul désignerait plusieurs personnes.');
  return { person: null, names: [written] };
}

/** Rassemble tout ce qui concerne une personne. `max` : lignes rendues par famille (les totaux restent entiers). */
export async function gatherPerson(s: WorkspaceSession, people: readonly PersonRecord[], wanted: PersonWanted, searchFiles: FileSearch, max: number, exported: boolean): Promise<PersonTraces> {
  const { person, names } = wantedPerson(people, wanted);
  const given = wanted.contacts === undefined ? null : givenContacts(wanted.contacts);
  const matcher = nameMatcher(names);
  const g = new Gatherer(s, person, matcher, exported);
  const tables = scanTables(s.db);
  for (const rows of scanPages(s.db, tables.find((t) => t.name === 'items')!)) {
    for (const row of rows) g.spot(row);
    await yieldTurn();
    if (s.isClosed) throw new PosError('CONFLICT', CLOSED_MESSAGE);
  }
  g.spotContacts(s);
  g.spotThreads(s);
  const { own, aside } = g.ownContacts();
  const contacts = given === null ? own : uniqueContacts(given);
  g.reach(contacts.slice(0, CONTACTS_MAX));
  for (const t of tables) {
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
  for (const f of searchFiles.texts()) if (!seen.has(f.id)) g.file(f);
  const all = g.finish();
  const kept = exported ? all.filter((t) => !t.privateToStation) : all;
  return { name: names[0]!, names, contacts: g.contacts.map((c) => c.shown), at: s.now(), total: kept.length, groups: groupTraces(kept, max), privateCount: all.filter((t) => t.privateToStation).length, missing: [...missingSentences(unread, cut), ...(given === null && aside.length > 0 ? [`Non cherché, car aussi à un service ou à une autre personne : ${aside.map((c) => c.shown).join(' ; ')}.`] : []), ...(contacts.length > CONTACTS_MAX ? [`Seuls ${CONTACTS_MAX} courriels et téléphones sur ${contacts.length} ont été cherchés.`] : [])] };
}
