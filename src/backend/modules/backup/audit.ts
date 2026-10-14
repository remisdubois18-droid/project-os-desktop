/**
 * Journal d'audit de l'espace (UC-37) : consultation filtrée, export CSV, contrôle d'intégrité.
 * Lecture seule sur les tables du noyau (`events`, `items`, `projects`, `proposals`) : aucune écriture.
 */
import type { AuditEvent, AuditFacets, AuditIntegrity, AuditPage } from '../../../core/contracts/api/backup';
import type { Change } from '../../../core/contracts/entities';
import { CSV_BOM, csvLines } from '../../../core/domain/csv';
import { journalActionText } from '../../../core/journal/action-labels';
import type { Db } from '../../db/sqlite';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { retiredStationEventRanges } from '../sync/station';
import { readMigrations } from './archive';
import { throwIfAborted, type RunControl } from './operation';
import { expectedSchemaObjects, type MigrationsModule, type SchemaObject } from './schema';

/** Genres d'éléments dont le sujet affiché est le résumé du module (demandes K-1, M-1). */
const SUMMARY_SUBJECT = /^(access_|provider)/;

export interface AuditFilters {
  projectId?: string | null | undefined;
  elementTypes?: string[] | undefined;
  actorIds?: string[] | undefined;
  from?: string | undefined;
  to?: string | undefined;
  text?: string | undefined;
}

/** Libellés neutres des genres d'entité du noyau (les types d'objets prennent le libellé de la méthode). */
export const ENTITY_KIND_LABELS: Record<string, string> = {
  workspace: 'Espace',
  method: 'Méthode',
  project: 'Projet',
  item: 'Objet',
  link: 'Lien',
  proposal: 'Proposition',
  meeting: 'Réunion',
  finance_capacity: 'Capacité',
  document: 'Document',
  document_template: 'Modèle de document',
  portfolio_capacity: 'Capacité partagée',
};

interface Row {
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
  item_ref: string | null;
  item_title: string | null;
  item_type: string | null;
  project_name: string | null;
}

const FROM = `FROM events e
  LEFT JOIN items i ON e.entity_kind = 'item' AND i.id = e.entity_id
  LEFT JOIN projects p ON p.id = e.project_id`;

const likeEscape = (s: string) => `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

function whereClause(f: AuditFilters): { sql: string; params: unknown[] } {
  const conds: string[] = [];
  const params: unknown[] = [];
  if (f.projectId === null) conds.push('e.project_id IS NULL');
  else if (f.projectId !== undefined) {
    conds.push('e.project_id = ?');
    params.push(f.projectId);
  }
  if (f.elementTypes && f.elementTypes.length > 0) {
    const ors = f.elementTypes.map((t) => {
      if (t.startsWith('item:')) {
        params.push(t.slice(5));
        return `(e.entity_kind = 'item' AND i.type_key = ?)`;
      }
      params.push(t);
      return 'e.entity_kind = ?';
    });
    conds.push(`(${ors.join(' OR ')})`);
  }
  if (f.actorIds && f.actorIds.length > 0) {
    conds.push(`e.actor_id IN (${f.actorIds.map(() => '?').join(', ')})`);
    params.push(...f.actorIds);
  }
  if (f.from) {
    conds.push('e.at >= ?');
    params.push(f.from);
  }
  if (f.to) {
    conds.push('e.at < ?');
    params.push(f.to);
  }
  if (f.text) {
    const cols = ['e.action', 'e.actor_name', 'e.entity_id', 'e.changes', 'e.data', 'i.ref', 'i.title', 'p.name'];
    conds.push(`(${cols.map((c) => `${c} LIKE ? ESCAPE '\\'`).join(' OR ')})`);
    params.push(...cols.map(() => likeEscape(f.text!)));
  }
  return { sql: conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '', params };
}

export class AuditService {
  constructor(private readonly s: WorkspaceSession) {}

  private get db(): Db {
    return this.s.db;
  }

  private rows(f: AuditFilters, limit: number, offset: number): Row[] {
    const w = whereClause(f);
    return this.db.all<Row>(
      `SELECT e.*, i.ref AS item_ref, i.title AS item_title, i.type_key AS item_type, p.name AS project_name
       ${FROM} ${w.sql} ORDER BY e.seq DESC LIMIT ? OFFSET ?`,
      ...w.params,
      limit,
      offset,
    );
  }

  private enrich(rows: Row[]): AuditEvent[] {
    // Libellés des éléments référencés indirectement (liens, propositions).
    const linkItemIds = new Set<string>();
    const proposalIds: string[] = [];
    for (const r of rows) {
      if (r.entity_kind === 'link') {
        const d = parseJson<{ fromId?: string; toId?: string }>(r.data, {});
        if (d.fromId) linkItemIds.add(d.fromId);
        if (d.toId) linkItemIds.add(d.toId);
      }
      if (r.entity_kind === 'proposal') proposalIds.push(r.entity_id);
    }
    const refs = new Map<string, string>();
    if (linkItemIds.size > 0) {
      const ids = [...linkItemIds];
      for (const x of this.db.all<{ id: string; ref: string }>(`SELECT id, ref FROM items WHERE id IN (${ids.map(() => '?').join(', ')})`, ...ids)) refs.set(x.id, x.ref);
      // Extrémité de remplacement (lot L5, table `link_ends`) : la cible du lien n'est pas dans `items` sur ce
      // poste mais sa référence est livrée par le lien — l'audit la nomme au lieu d'un « ? » muet.
      const missing = ids.filter((id) => !refs.has(id));
      if (missing.length > 0) {
        for (const x of this.db.all<{ item_id: string; ref: string }>(`SELECT item_id, ref FROM link_ends WHERE item_id IN (${missing.map(() => '?').join(', ')})`, ...missing)) refs.set(x.item_id, x.ref);
      }
    }
    const proposals = new Map<string, string>();
    if (proposalIds.length > 0) {
      for (const x of this.db.all<{ id: string; payload: string }>(`SELECT id, payload FROM proposals WHERE id IN (${proposalIds.map(() => '?').join(', ')})`, ...proposalIds)) {
        proposals.set(x.id, parseJson<{ title?: string }>(x.payload, {}).title ?? '');
      }
    }
    const projectNames = new Map(this.db.all<{ id: string; name: string }>('SELECT id, name FROM projects').map((p) => [p.id, p.name]));
    const workspaceName = this.s.info.name;

    return rows.map((r) => {
      const data = parseJson<unknown>(r.data, null);
      const d = (data ?? {}) as Record<string, unknown>;
      let subject: string;
      switch (r.entity_kind) {
        case 'item': {
          const ref = r.item_ref ?? (typeof d.ref === 'string' ? d.ref : null);
          const title = r.item_title ?? (typeof d.title === 'string' ? d.title : null);
          subject = `${ref ?? r.entity_id}${title ? ` « ${title} »` : ''}`;
          break;
        }
        case 'project':
          subject = projectNames.get(r.entity_id) ?? r.project_name ?? r.entity_id;
          break;
        case 'link': {
          const from = typeof d.fromId === 'string' ? (refs.get(d.fromId) ?? '?') : '?';
          const to = typeof d.toId === 'string' ? (refs.get(d.toId) ?? '?') : '?';
          subject = `${from} → ${to}${typeof d.kind === 'string' ? ` (${d.kind})` : ''}`;
          break;
        }
        case 'proposal': {
          const title = proposals.get(r.entity_id);
          subject = title ? `« ${title} »` : r.entity_id;
          break;
        }
        case 'workspace':
          subject = workspaceName;
          break;
        default:
          // Comptes et droits, fournisseurs (demandes K-1, M-1) : identifiants sans signification pour l'utilisateur, le
          // résumé français du module sert de sujet quand il existe ; les autres modules gardent leur identifiant.
          subject = SUMMARY_SUBJECT.test(r.entity_kind) && typeof d.summary === 'string' && d.summary.trim() ? d.summary : r.entity_id;
      }
      return {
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
        data,
        correlationId: r.correlation_id,
        subject,
        projectName: r.project_id ? (projectNames.get(r.project_id) ?? r.project_name) : null,
        itemTypeKey: r.item_type,
      };
    });
  }

  query(f: AuditFilters & { limit?: number | undefined; offset?: number | undefined }): AuditPage {
    const limit = f.limit ?? 50;
    const offset = f.offset ?? 0;
    const w = whereClause(f);
    const total = Number(this.db.get<{ n: number }>(`SELECT COUNT(*) AS n ${FROM} ${w.sql}`, ...w.params)?.n ?? 0);
    return { events: this.enrich(this.rows(f, limit, offset)), total, limit, offset };
  }

  /** Tous les événements correspondant aux filtres, par lots (export). */
  *all(f: AuditFilters, batch = 500): Generator<AuditEvent[]> {
    for (let offset = 0; ; offset += batch) {
      const rows = this.rows(f, batch, offset);
      if (rows.length === 0) return;
      yield this.enrich(rows);
      if (rows.length < batch) return;
    }
  }

  facets(): AuditFacets {
    const projects = this.db.all<{ id: string; name: string }>(
      'SELECT DISTINCT p.id, p.name FROM events e JOIN projects p ON p.id = e.project_id ORDER BY p.name',
    );
    const actors = this.db
      .all<{ id: string; name: string | null }>(
        `SELECT e.actor_id AS id,
                (SELECT e2.actor_name FROM events e2 WHERE e2.actor_id = e.actor_id ORDER BY e2.seq DESC LIMIT 1) AS name
         FROM events e WHERE e.actor_id IS NOT NULL GROUP BY e.actor_id`,
      )
      .map((a) => ({ id: a.id, name: a.name ?? a.id }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));

    const kinds = this.db.all<{ k: string }>('SELECT DISTINCT entity_kind AS k FROM events ORDER BY entity_kind').map((r) => r.k);
    const itemTypes = this.db.all<{ type_key: string; method_key: string; method_version: string }>(
      `SELECT DISTINCT i.type_key, p.method_key, p.method_version
       FROM events e JOIN items i ON e.entity_kind = 'item' AND i.id = e.entity_id JOIN projects p ON p.id = i.project_id`,
    );
    const typeLabels = new Map<string, Set<string>>();
    for (const t of itemTypes) {
      let label = t.type_key;
      try {
        label = this.s.methods.definition(t.method_key, t.method_version).objectTypes.find((o) => o.key === t.type_key)?.label ?? t.type_key;
      } catch {
        /* méthode introuvable : clé brute */
      }
      if (!typeLabels.has(t.type_key)) typeLabels.set(t.type_key, new Set());
      typeLabels.get(t.type_key)!.add(label);
    }
    const elementTypes: { value: string; label: string }[] = [];
    for (const k of kinds) {
      if (k === 'item') {
        for (const [key, labels] of [...typeLabels].sort((a, b) => a[0].localeCompare(b[0]))) {
          elementTypes.push({ value: `item:${key}`, label: `Objet — ${[...labels].join(' / ')}` });
        }
        continue;
      }
      elementTypes.push({ value: k, label: ENTITY_KIND_LABELS[k] ?? k });
    }
    const hasWorkspaceEvents = !!this.db.get('SELECT 1 AS x FROM events WHERE project_id IS NULL LIMIT 1');
    return { projects, actors, elementTypes, hasWorkspaceEvents };
  }

  /**
   * `modules` (migrations installées) : fournis, chaque déclencheur du journal est vérifié **au corps
   * près** — catalogue `trigger:<nom>` dérivé des migrations déclarées appliquées (CH-80, constat D-2 :
   * un déclencheur attendu au texte modifié est une protection absente, jamais « active ») ; absents,
   * la présence seule est relevée (appels internes sans catalogue).
   */
  integrity(modules?: readonly MigrationsModule[]): AuditIntegrity {
    const triggers = new Map(
      this.db.all<{ name: string; sql: string }>(`SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'events'`).map((t) => [t.name, t.sql]),
    );
    let expectedTriggers: ReadonlyMap<string, SchemaObject> | null = null;
    // Catalogue demandé mais impossible à produire (revue du 2026-10-14 zone 1 m-14) : jamais un repli muet sur la
    // présence seule — les protections ne sont pas tenues pour actives, et le motif est dit.
    let catalogError: string | null = null;
    if (modules) {
      const applied = readMigrations(this.db).map((m) => m.id);
      const expected = expectedSchemaObjects(modules, applied);
      if (expected.error) catalogError = expected.error;
      else expectedTriggers = expected.objects;
    }
    const protectionOn = (name: string): boolean => {
      const actual = triggers.get(name);
      if (actual === undefined || catalogError !== null) return false;
      if (expectedTriggers === null) return true; // appel interne sans catalogue : présence seule relevée
      return actual === (expectedTriggers.get(`trigger:${name}`)?.sql ?? null);
    };
    const stats = this.db.get<{ n: number; lo: number | null; hi: number | null }>('SELECT COUNT(*) AS n, MIN(seq) AS lo, MAX(seq) AS hi FROM events');
    const n = Number(stats?.n ?? 0);
    const seqRow = this.db.get<{ seq: number }>(`SELECT seq FROM sqlite_sequence WHERE name = 'events'`);
    const highest = Math.max(Number(stats?.hi ?? 0), Number(seqRow?.seq ?? 0));
    // Lignes propres au poste d'origine retirées de cette copie (état initial du point, espace rejoint ; `docs/CONTRACTS.md`
    // §9.1 point 8, R-35, Q3) : relevé sans contenu tenu par K ; ces numéros ne sont pas une lacune. Seuls les numéros
    // réellement absents d'une plage relevée sont expliqués : plages bornées à [1, plus haut numéro], chacune plafonnée à
    // son nombre relevé, puis regroupées quand elles se chevauchent et chaque groupe plafonné à ses numéros absents (une
    // plage dupliquée ou enjambée n'explique jamais deux fois le même numéro ; revue MC36-C-1, C-2).
    const absentIn = (first: number, last: number) =>
      last - first + 1 - Number(this.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE seq BETWEEN ? AND ?', first, last)?.n ?? 0);
    const groups: { first: number; last: number; terms: number }[] = [];
    // Une plage `realign` (R-48, lot L2-c) recouvre par construction des lignes reportées, présentes sous de
    // nouveaux numéros — elle n'explique rien et est exclue : une absence qu'elle recouvrirait reste une
    // lacune signalée, jamais masquée sous un libellé « retirée » (retouche de coordination, REP-20261008-1900).
    for (const r of retiredStationEventRanges(this.db)
      .filter((x) => x.context !== 'realign')
      .map((x) => ({ first: Math.max(1, x.first), last: Math.min(highest, x.last), count: x.count }))
      .filter((x) => x.first <= x.last)
      .sort((a, b) => a.first - b.first || a.last - b.last)) {
      const term = Math.max(0, Math.min(r.count, absentIn(r.first, r.last)));
      const g = groups.at(-1);
      if (g && r.first <= g.last) {
        g.last = Math.max(g.last, r.last);
        g.terms += term;
      } else groups.push({ first: r.first, last: r.last, terms: term });
    }
    let retired = 0;
    const explainedSpans: string[] = [];
    for (const g of groups) {
      const explained = Math.min(g.terms, absentIn(g.first, g.last));
      if (explained <= 0) continue;
      retired += explained;
      explainedSpans.push(g.first === g.last ? `n° ${g.first}` : `n° ${g.first} à ${g.last}`);
    }
    const missing = Math.max(0, highest - n - retired);
    const protections = { noUpdate: protectionOn('events_no_update'), noDelete: protectionOn('events_no_delete') };
    const messages: string[] = [];
    messages.push(
      protections.noUpdate && protections.noDelete
        ? 'Protections actives : la base refuse toute modification ou suppression d’événement.'
        : 'Attention : les protections du journal sont absentes ou incomplètes.',
    );
    if (catalogError !== null) messages.push(`Protections du journal non vérifiables : le catalogue attendu n’a pas pu être produit (${catalogError}).`);
    if (retired > 0) {
      // Trois plages au plus dans le message (revue MC36-C-4 : région annoncée en entier par un lecteur d'écran).
      const shown = explainedSpans.slice(0, 3).join(', ');
      const spans = explainedSpans.length > 3 ? `${shown} et ${explainedSpans.length - 3} autre(s) plage(s)` : shown;
      messages.push(`Lignes propres au poste d’origine retirées de cette copie (R-35, Q3) : ${retired} numéro(s) (${spans}), gardés sans contenu ; ce n’est pas une lacune.`);
    }
    messages.push(
      missing === 0
        ? `Numérotation continue : ${n} événement(s), sans lacune${retired > 0 ? ' hors des lignes retirées' : ''}.`
        : `Attention : ${missing} numéro(s) d’événement manquant(s).`,
    );
    return {
      ok: protections.noUpdate && protections.noDelete && missing === 0,
      events: n,
      firstSeq: stats?.lo === null || stats?.lo === undefined ? null : Number(stats.lo),
      lastSeq: stats?.hi === null || stats?.hi === undefined ? null : Number(stats.hi),
      missing,
      retiredStationEvents: retired,
      protections,
      messages,
    };
  }

  /**
   * CSV en flux (CH-100) : BOM, en-tête puis lignes émises par lots de 500 — jamais le document
   * entier en une seule chaîne. Chaque morceau est une suite complète de lignes `\r\n` : la
   * concaténation des morceaux est octet-pour-octet le `toCsv` historique (même échappement
   * `csvCell`, même BOM, même séparateur). `ctl` : vérifié entre deux lots (annulation → erreur
   * en amont, fichier temporaire supprimé par l'appelant). Rend le nombre de lignes écrites.
   */
  streamCsv(f: AuditFilters, emit: (chunk: string) => void, ctl?: RunControl): number {
    emit(CSV_BOM + csvLines([CSV_HEADER]));
    let rows = 0;
    for (const batch of this.all(f)) {
      emit(csvLines(batch.map((e) => csvRow(e))));
      rows += batch.length;
      throwIfAborted(ctl);
    }
    return rows;
  }

  /** Contenu CSV de tous les événements filtrés (colonnes documentées dans la fiche du chantier A). */
  csv(f: AuditFilters): { content: string; rows: number } {
    const parts: string[] = [];
    const rows = this.streamCsv(f, (c) => parts.push(c));
    return { content: parts.join(''), rows };
  }
}

/** En-tête des colonnes du CSV du journal (ordre documenté dans la fiche du chantier A, EC-59). */
const CSV_HEADER = ['N°', 'Date (UTC)', 'Auteur', 'Projet', 'Genre', 'Type d’objet', 'Élément', 'Action', 'Changements', 'Données', 'Identifiant de l’élément', 'Code de l’action'];

/** Une ligne CSV d'un événement : libellé d'action de l'écran (EC-59), code d'origine en dernière colonne. */
function csvRow(e: AuditEvent): unknown[] {
  return [
    e.seq,
    e.at,
    e.actorName ?? '',
    e.projectName ?? '',
    ENTITY_KIND_LABELS[e.entityKind] ?? e.entityKind,
    e.itemTypeKey ?? '',
    e.subject,
    journalActionText(e.action, e.entityKind),
    e.changes.map((c) => `${c.field} : ${fmt(c.before)} → ${fmt(c.after)}`).join(' ; '),
    e.data === null ? '' : JSON.stringify(e.data),
    e.entityId,
    e.action,
  ];
}

function fmt(v: unknown): string {
  if (v === null || v === undefined) return '(vide)';
  return typeof v === 'string' ? v : JSON.stringify(v);
}
