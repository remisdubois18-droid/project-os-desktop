/**
 * Journal d'audit de l'espace (UC-37) : consultation filtrée, export CSV, contrôle d'intégrité.
 * Lecture seule sur les tables du noyau (`events`, `items`, `projects`, `proposals`) : aucune écriture.
 *
 * V1 sans comptes ni droits (audit du 2026-12-11, D-312) : le Journal rend tous les événements de l'espace, sans filtrage
 * par compte ; les filtres de projet, de genre, d'auteur, de dates et de texte s'appliquent en SQL.
 */
import { chainAt, hasEventChain, verifyEventChainApart } from '../../workspace/event-chain';
import type { AuditChainCompare, AuditEvent, AuditFacets, AuditIntegrity, AuditPage } from '../../../core/contracts/api/backup';
import type { Change } from '../../../core/contracts/entities';
import { CSV_BOM, csvLines } from '../../../core/domain/csv';
import { journalEventText } from '../../../core/journal/action-labels';
import type { Db } from '../../db/sqlite';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { awayFromQueue } from '../../shared/call-place';
import { PosError } from '../../../core/contracts/errors';
import { readMigrations } from './archive';
import { throwIfAborted, type RunControl, yieldToLoop } from './operation';
import { expectedSchemaObjects, type MigrationsModule, type SchemaObject } from './schema';
import { plural } from '../../../core/domain/text';

/**
 * Sujet d'un genre sans ligne à relire (comptes, jours de travail, portefeuille, connecteurs…) : le résumé français du module, à défaut le
 * nom écrit avec l'événement. Jamais l'identifiant, qui peut être un code (« workcal_team ») : il a sa place au détail et dans le CSV.
 */
function writtenSubject(d: Record<string, unknown>): string {
  for (const k of ['summary', 'name', 'title', 'label', 'person']) {
    const v = d[k];
    if (typeof v === 'string' && v.trim()) return v;
  }
  return 'sans nom';
}

export interface AuditFilters {
  projectId?: string | null | undefined;
  elementTypes?: string[] | undefined;
  actorIds?: string[] | undefined;
  from?: string | undefined;
  to?: string | undefined;
  text?: string | undefined;
}

/**
 * Genres de lien en français pour le Journal et son export (W3-3, W3-4) : jamais la clé technique ; un genre de module
 * inconnu se lit « lien ».
 */
const LINK_KIND_LABELS: Record<string, string> = {
  relates: 'lien',
  depends_on: 'dépendance',
  produced_by: 'issu de la réunion',
  decided_in: 'décision prise en réunion',
  supersedes: 'décision remplacée par une autre',
  reserve_on: 'réserve sur un livrable',
  delivered_by: 'livrable porté par le document',
};

/** Lecture d'un lien dont le genre n'est pas connu du noyau. */
const LINK_FALLBACK_LABEL = 'lien';

/**
 * Libellés français des genres d'éléments (W4-1, D-219) : écran, liste des types du filtre et colonne « Genre » du CSV, jamais la clé
 * technique. Les types d'objets d'un projet (`item:<type>`) prennent le libellé de leur méthode. Même table que `KIND_LABELS` de
 * l'écran du Journal (essai `w4-1-journal-genres`).
 */
export const ENTITY_KIND_LABELS: Record<string, string> = {
  workspace: 'Espace de travail',
  method: 'Méthode',
  board: 'Tableau',
  label: 'Étiquette',
  comment: 'Commentaire',
  flow: 'Automatisme',
  form: 'Formulaire',
  card_file: 'Pièce jointe',
  project_file: 'Fichier du projet',
  project_file_out: 'Fichier du projet déposé',
  project_relay_out: 'Don ou prêt de projet',
  project_signer_out: 'Personne reconnue',
  team: 'Équipe',
  project_relay: 'Reprise de projet',
  profile: 'Nom de session',
  project: 'Projet',
  item: 'Élément',
  link: 'Lien',
  proposal: 'Proposition',
  meeting: 'Réunion',
  communication: 'Communication',
  // BAO-7 (D8) : points d'avancement.
  report: 'Point d’avancement',
  mailsend_phrase: 'Phrase d’envoi du compte rendu',
  document: 'Document',
  document_folder: 'Dossier de documents',
  document_proof: 'Preuve d’un jalon',
  document_template: 'Modèle de document',
  document_review: 'Visa d’un document',
  // BAO-17 (DEM-BAO17-5) : priorités du portefeuille.
  portfolio_criterion: 'Critère de priorité',
  portfolio_request: 'Demande',
  portfolio_program: 'Programme',
  portfolio_arbitration: 'Arbitrage de portefeuille',
  portfolio_selection: 'Essai de choix des projets',
  portfolio_report: 'Rapport sur les projets',
  portfolio_goal: 'Objectif',
  portfolio_freeze: 'Période sans mise en production',
  portfolio_priority: 'Note de priorité',
  // Annuaire des fournisseurs (D-786).
  supplier: 'Fournisseur',
  // Matériel et salles partagés (D-806).
  shared_thing: 'Matériel ou salle',
  booking: 'Réservation',
  import: 'Import',
  extension: 'Extension',
  network: 'Proxy du réseau',
  lecture: 'Lecture par une IA',
  connector: 'Connecteur',
  connector_sync: 'Synchronisation de connecteur',
  access_account: 'Compte',
  access_role: 'Rôle',
  access_assignment: 'Attribution',
  access_denial: 'Refus d’accès',
  access_invitation: 'Invitation',
  access_recovery: 'Clé de récupération',
  provider: 'Fournisseur',
  provider_run: 'Envoi à un assistant',
  sync_point: 'Point de synchronisation',
  recording: 'Enregistrement',
  recording_consent: 'Accord d’enregistrement',
  recording_transcript: 'Transcription',
  recording_retention: 'Conservation des enregistrements',
  recording_capture: 'Capture du micro',
  recording_share: 'Partage de transcription',
  recording_share_grant: 'Demande de partage',
  recording_share_authorization: 'Autorisation de partage',
  recording_share_gap: 'Écart avec le point',
  element_pack: 'Ensemble d’éléments réutilisables',
  ui_template: 'Modèle d’équipe',
  message_template: 'Modèle de message',
  diagram_template: 'Modèle de schéma',
  document_charter: 'Charte',
  project_template: 'Modèle de projet',
  work_template: 'Modèle',
  checklist: 'Liste à cocher',
  mail_account: 'Compte de messagerie',
  connector_channel: 'Canal de discussion',
  connector_check: 'Suivi d’une connexion',
  m365_account: 'Compte Microsoft 365',
  m365_send: 'Envoi par Microsoft 365',
  m365_file: 'Dépôt sur Microsoft 365',
  google_account: 'Compte Google',
  storage_account: 'Dossier Nextcloud ou WebDAV',
  storage_file: 'Dépôt d’un document hors du poste',
  workcal_team: 'Jours de travail de l’équipe',
  workcal_person: 'Jours de travail d’une personne',
  workcal_project: 'Jours de travail du projet',
  // SONDAGES (D9), BAO-22 (D4), BAO-4 (D7), BAO-5 (genres propres au poste).
  survey: 'Sondage',
  runsheet: 'Déroulé heure par heure',
  plan_study: 'Étude du planning',
  analysis: 'Analyse',
  timesheet: 'Temps passés',
  timesheet_remaining: 'Reste à faire réestimé',
  resource_capacity: 'Capacité d’une personne',
  resource_rate: 'Taux d’une personne',
  resource_assignment: 'Affectation des personnes',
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

const COLUMNS = 'e.*, i.ref AS item_ref, i.title AS item_title, i.type_key AS item_type, p.name AS project_name';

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
    // Sujet affiché (W4-1, journal-1) : les colonnes ci-dessus ne portent pas le texte que `enrich` écrit (libellé du genre de
    // lien, référence et titre d'un document, nom d'une méthode). Ajouts seulement : rien de ce qui était trouvé ne l'est moins.
    const like = likeEscape(f.text);
    const wanted = asciiLower(f.text);
    const shown = (label: string) => asciiLower(label).includes(wanted);
    const known = Object.keys(LINK_KIND_LABELS);
    const kinds = known.filter((k) => shown(LINK_KIND_LABELS[k]!));
    const subject: string[] = [];
    if (kinds.length > 0) {
      subject.push(`(e.entity_kind = 'link' AND json_extract(e.data, '$.kind') IN (${kinds.map(() => '?').join(', ')}))`);
      params.push(...kinds);
    }
    if (shown(LINK_FALLBACK_LABEL)) {
      // Genre de module inconnu : lu « lien ».
      subject.push(`(e.entity_kind = 'link' AND json_extract(e.data, '$.kind') IS NOT NULL AND json_extract(e.data, '$.kind') NOT IN (${known.map(() => '?').join(', ')}))`);
      params.push(...known);
    }
    // Références des deux extrémités d'un lien (`A-2 → A-1`).
    subject.push(`(e.entity_kind = 'link' AND (
      EXISTS (SELECT 1 FROM items x WHERE x.id IN (json_extract(e.data, '$.fromId'), json_extract(e.data, '$.toId')) AND x.ref LIKE ? ESCAPE '\\')
      OR EXISTS (SELECT 1 FROM link_ends x WHERE x.item_id IN (json_extract(e.data, '$.fromId'), json_extract(e.data, '$.toId')) AND x.ref LIKE ? ESCAPE '\\')))`);
    params.push(like, like);
    subject.push(`(e.entity_kind = 'document' AND EXISTS (SELECT 1 FROM items d WHERE d.id = e.entity_id AND (d.ref LIKE ? ESCAPE '\\' OR d.title LIKE ? ESCAPE '\\')))`);
    params.push(like, like);
    subject.push(`(e.entity_kind = 'method' AND (
      EXISTS (SELECT 1 FROM method_versions mv WHERE mv.method_key || '@' || mv.version = e.entity_id AND mv.name LIKE ? ESCAPE '\\')
      OR EXISTS (SELECT 1 FROM method_draft_archive ma WHERE ma.method_key || '@' || ma.version = e.entity_id AND ma.name LIKE ? ESCAPE '\\')))`);
    params.push(like, like);
    // Remplace la condition de colonnes déjà posée par « colonnes OU sujet affiché ».
    const base = conds.pop()!;
    conds.push(`(${base} OR ${subject.join(' OR ')})`);
  }
  return { sql: conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '', params };
}

export class AuditService {
  constructor(private readonly s: WorkspaceSession) {}


  private get db(): Db {
    return this.s.db;
  }

  /** Lignes filtrées, de numéro inférieur à `before` : la suite se lit par la clé, sans reparcourir celles déjà rendues (D-895). */
  private rowsBefore(f: AuditFilters, before: number, limit: number): Row[] {
    const w = whereClause(f);
    const sql = w.sql ? `${w.sql} AND e.seq < ?` : 'WHERE e.seq < ?';
    return this.db.all<Row>(`SELECT ${COLUMNS} ${FROM} ${sql} ORDER BY e.seq DESC LIMIT ?`, ...w.params, before, limit);
  }

  private rows(f: AuditFilters, limit: number, offset: number): Row[] {
    const w = whereClause(f);
    return this.db.all<Row>(
      `SELECT ${COLUMNS} ${FROM} ${w.sql} ORDER BY e.seq DESC LIMIT ? OFFSET ?`,
      ...w.params,
      limit,
      offset,
    );
  }

  /**
   * Nom d'une version de méthode (W4-1, journal-2) : la version installée ou brouillon ; à défaut, la dernière archive de
   * brouillon (archiver ou supprimer un brouillon retire sa ligne de `method_versions`, pas son nom).
   */
  private methodName(key: string, version: string): string | undefined {
    return (
      this.db.get<{ name: string }>('SELECT name FROM method_versions WHERE method_key = ? AND version = ?', key, version)?.name ??
      this.db.get<{ name: string }>('SELECT name FROM method_draft_archive WHERE method_key = ? AND version = ? ORDER BY archived_at DESC LIMIT 1', key, version)?.name
    );
  }

  private enrich(rows: Row[]): AuditEvent[] {
    // Libellés des éléments référencés indirectement (liens, propositions).
    const linkItemIds = new Set<string>();
    const proposalIds: string[] = [];
    const documentIds = new Set<string>();
    for (const r of rows) {
      if (r.entity_kind === 'document') documentIds.add(r.entity_id);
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
    // Documents (W3-4) : nommés par la référence et le titre de leur élément, jamais par leur identifiant.
    const documents = new Map<string, { ref: string; title: string }>();
    if (documentIds.size > 0) {
      const ids = [...documentIds];
      for (const x of this.db.all<{ id: string; ref: string; title: string }>(`SELECT id, ref, title FROM items WHERE id IN (${ids.map(() => '?').join(', ')})`, ...ids)) documents.set(x.id, { ref: x.ref, title: x.title });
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
          subject = ref ? `${ref}${title ? ` « ${title} »` : ''}` : title ? `« ${title} »` : writtenSubject(d);
          break;
        }
        case 'project':
          subject = projectNames.get(r.entity_id) ?? r.project_name ?? writtenSubject(d);
          break;
        case 'link': {
          const from = typeof d.fromId === 'string' ? (refs.get(d.fromId) ?? '?') : '?';
          const to = typeof d.toId === 'string' ? (refs.get(d.toId) ?? '?') : '?';
          const kind = typeof d.kind === 'string' ? (LINK_KIND_LABELS[d.kind] ?? LINK_FALLBACK_LABEL) : undefined;
          subject = `${from} → ${to}${kind ? ` (${kind})` : ''}`;
          break;
        }
        case 'meeting': {
          // Réunion : « R-1 « Comité de suivi » » ; sans la référence écrite (ancien événement), le résumé du module.
          const ref = typeof d.ref === 'string' ? d.ref : null;
          const title = typeof d.title === 'string' ? d.title : null;
          subject = ref ? `${ref}${title ? ` « ${title} »` : ''}` : writtenSubject(d);
          break;
        }
        case 'document': {
          const doc = documents.get(r.entity_id);
          subject = doc ? `${doc.ref} « ${doc.title} »` : typeof d.ref === 'string' ? d.ref : 'un document';
          break;
        }
        case 'method': {
          // L'identifiant d'une méthode est `clé@version` : la personne lit le nom de la méthode et sa version.
          const at = r.entity_id.lastIndexOf('@');
          const version = r.entity_id.slice(at + 1);
          const named = at > 0 ? this.methodName(r.entity_id.slice(0, at), version) : undefined;
          subject = named ? `${named} (version ${version})` : at > 0 ? `une méthode (version ${version})` : 'une méthode';
          break;
        }
        case 'proposal': {
          const title = proposals.get(r.entity_id);
          subject = title ? `« ${title} »` : writtenSubject(d);
          break;
        }
        case 'workspace':
          subject = workspaceName;
          break;
        default:
          subject = writtenSubject(d);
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
    // Le nombre ne dépend des éléments et des projets que si un filtre les lit.
    const joined = !!f.text || !!f.elementTypes?.length;
    const total = Number(this.db.get<{ n: number }>(`SELECT COUNT(*) AS n ${joined ? FROM : 'FROM events e'} ${w.sql}`, ...w.params)?.n ?? 0);
    return { events: this.enrich(this.rows(f, limit, offset)), total, limit, offset };
  }

  /** Tous les événements correspondant aux filtres, de numéro inférieur à `before`, par lots (export). */
  private *all(f: AuditFilters, before: number, batch = 500): Generator<AuditEvent[]> {
    for (;;) {
      const rows = this.rowsBefore(f, before, batch);
      if (rows.length === 0) return;
      before = Number(rows.at(-1)!.seq);
      yield this.enrich(rows);
      if (rows.length < batch) return;
    }
  }

  facets(): AuditFacets {
    // Lectures par les index, et une seule lecture entière du Journal : il compte des centaines de milliers de lignes dans un gros espace.
    const projects = this.db.all<{ id: string; name: string }>('SELECT p.id, p.name FROM projects p WHERE EXISTS (SELECT 1 FROM events e WHERE e.project_id = p.id) ORDER BY p.name');
    // Avec un seul `max`, SQLite prend les autres colonnes sur la ligne de ce maximum : le nom le plus récent de la personne.
    const seen = this.db.all<{ k: string; id: string | null; name: string | null; seq: number }>(
      'SELECT entity_kind AS k, actor_id AS id, actor_name AS name, max(seq) AS seq FROM events GROUP BY entity_kind, actor_id ORDER BY entity_kind, actor_id',
    );
    const kinds = [...new Set(seen.map((r) => r.k))];
    const latest = new Map<string, { id: string; name: string | null; seq: number }>();
    for (const { id, name, seq } of seen) if (id !== null && Number(seq) > Number(latest.get(id)?.seq ?? -1)) latest.set(id, { id, name, seq });
    const actors = [...latest.values()].map(({ id, name }) => ({ id, name })).sort((x, y) => (x.id < y.id ? -1 : 1));
    const itemTypes = this.db.all<{ type_key: string; method_key: string; method_version: string }>(
      `SELECT DISTINCT g.type_key, p.method_key, p.method_version
       FROM (SELECT DISTINCT project_id, type_key FROM items) g JOIN projects p ON p.id = g.project_id
       WHERE EXISTS (SELECT 1 FROM items i JOIN events e ON e.entity_id = i.id AND e.entity_kind = 'item' WHERE i.project_id = g.project_id AND i.type_key = g.type_key)
       ORDER BY g.type_key, p.method_key, p.method_version`,
    );
    const hasWorkspaceEvents = !!this.db.get('SELECT 1 AS x FROM events WHERE project_id IS NULL LIMIT 1');
    return this.facetsOf({ projects, actors, kinds, itemTypes, hasWorkspaceEvents });
  }

  private facetsOf(facts: FacetFacts): AuditFacets {
    const { projects, kinds, itemTypes, hasWorkspaceEvents } = facts;
    const actors = facts.actors.map((a) => ({ id: a.id, name: a.name ?? a.id })).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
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
          elementTypes.push({ value: `item:${key}`, label: `Élément — ${[...labels].join(' / ')}` });
        }
        continue;
      }
      elementTypes.push({ value: k, label: ENTITY_KIND_LABELS[k] ?? k });
    }
    return { projects, actors, elementTypes, hasWorkspaceEvents };
  }

  /** Rend la main au reste de l'application ; l'espace a pu être fermé entre-temps. */
  private async pause(): Promise<void> {
    await awayFromQueue(yieldToLoop);
    if (this.s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', 'L’Espace de travail a été fermé pendant le contrôle du Journal. Rouvrez-le pour recommencer.');
  }

  /**
   * `modules` (migrations installées) : fournis, chaque déclencheur du journal est vérifié **au corps
   * près** — catalogue `trigger:<nom>` dérivé des migrations déclarées appliquées (CH-80, constat D-2 :
   * un déclencheur attendu au texte modifié est une protection absente, jamais « active ») ; absents,
   * la présence seule est relevée (appels internes sans catalogue).
   */
  async integrity(modules?: readonly MigrationsModule[], compareAt?: AuditChainCompare): Promise<AuditIntegrity> {
    // D-397 (DATA-N12) : contenu des lignes recalculé par la chaîne d'empreintes, d'abord : il dure, et rend la main ; le reste se lit
    // ensuite d'une traite. Base d'avant `core.0022_event_chain` : rien à recalculer (la mise à jour de l'espace chaîne les lignes d'avant).
    const chain = hasEventChain(this.db) ? await verifyEventChainApart(this.db, () => this.pause()) : null;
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
    const missing = Math.max(0, highest - n);
    const protections = { noUpdate: protectionOn('events_no_update'), noDelete: protectionOn('events_no_delete') };
    const messages: string[] = [];
    messages.push(
      protections.noUpdate && protections.noDelete
        ? 'Protections actives : la base refuse toute modification ou suppression d’événement.'
        : 'Attention : les protections du journal sont absentes ou incomplètes.',
    );
    if (catalogError !== null) messages.push(`Protections du journal non vérifiables : le catalogue attendu n’a pas pu être produit (${catalogError}).`);
    messages.push(
      missing === 0
        ? `Numérotation continue : ${plural(n, 'événement', 'événements')}, sans lacune.`
        : `Attention : ${missing > 1 ? `${missing} numéros d’événement manquants` : '1 numéro d’événement manquant'}.`,
    );
    if (chain) {
      if (chain.altered === 0 && chain.unchained === 0) {
        messages.push(
          `Contenu vérifié : chaque ligne correspond à son empreinte${chain.purged > 0 ? ` (dont ${plural(chain.purged, 'ligne effacée', 'lignes effacées')} par une suppression définitive, empreinte d’origine gardée)` : ''}.`,
        );
      }
      if (chain.altered > 0) {
        messages.push(
          chain.altered > 1
            ? `Attention : ${chain.altered} lignes ne correspondent plus à leur empreinte (réécrites hors du logiciel ; première : ligne n° ${chain.firstAlteredSeq}).`
            : `Attention : 1 ligne ne correspond plus à son empreinte (réécrite hors du logiciel : ligne n° ${chain.firstAlteredSeq}).`,
        );
      }
      if (chain.unchained > 0) {
        messages.push(
          chain.unchained > 1
            ? `Attention : ${chain.unchained} lignes sont hors de la chaîne d’empreintes (ajoutées ou retirées hors du logiciel).`
            : 'Attention : 1 ligne est hors de la chaîne d’empreintes (ajoutée ou retirée hors du logiciel).',
        );
      }
    }
    let compared: AuditIntegrity['compared'] = null;
    if (compareAt) {
      const recorded = chain ? chainAt(this.db, compareAt.seq) : null;
      const noted = compareAt.head.trim().toLowerCase();
      compared = { seq: compareAt.seq, found: recorded !== null, same: recorded !== null && noted.length >= 16 && recorded.startsWith(noted) };
      messages.push(
        recorded === null
          ? `Comparaison impossible : la ligne n° ${compareAt.seq} n’a pas d’empreinte.`
          : compared.same
            ? `Empreinte de la ligne n° ${compareAt.seq} identique à celle que vous avez notée : le Journal jusqu’à cette ligne n’a pas été recalculé.`
            : `Attention : l’empreinte de la ligne n° ${compareAt.seq} diffère de celle que vous avez notée : le Journal jusqu’à cette ligne a été modifié depuis.`,
      );
    }
    return {
      ok:
        protections.noUpdate && protections.noDelete && missing === 0 && (chain === null || (chain.altered === 0 && chain.unchained === 0)) && (compared === null || compared.same),
      chain: chain && { altered: chain.altered, unchained: chain.unchained, purged: chain.purged, head: chain.head, headSeq: chain.headSeq },
      compared,
      events: n,
      firstSeq: stats?.lo === null || stats?.lo === undefined ? null : Number(stats.lo),
      lastSeq: stats?.hi === null || stats?.hi === undefined ? null : Number(stats.hi),
      missing,
      protections,
      messages,
    };
  }

  /**
   * CSV en flux (CH-100) : BOM, en-tête puis lignes émises par lots de 500 — jamais le document
   * entier en une seule chaîne. Chaque morceau est une suite complète de lignes `\r\n` : la
   * concaténation des morceaux est octet-pour-octet le `toCsv` historique (même échappement
   * `csvCell`, même BOM, même séparateur). La main est rendue entre deux lots (D-895), hors de la file des opérations en
   * plusieurs étapes : l'application répond pendant l'export et l'annulation arrive (erreur en amont, fichier temporaire
   * supprimé par l'appelant). Une ligne écrite au Journal pendant l'export n'y entre pas. Rend le nombre de lignes écrites.
   */
  async streamCsv(f: AuditFilters, emit: (chunk: string) => void, ctl?: RunControl, isClosed: () => boolean = () => false): Promise<number> {
    let rows = 0;
    for (const chunk of this.csvChunks(f)) {
      emit(chunk.text);
      rows += chunk.rows;
      await awayFromQueue(yieldToLoop);
      throwIfAborted(ctl);
      if (isClosed()) throw new PosError('WORKSPACE_NOT_OPEN', 'L’Espace de travail a été fermé pendant l’export du Journal : aucun fichier n’a été gardé.');
    }
    return rows;
  }

  private *csvChunks(f: AuditFilters): Generator<{ text: string; rows: number }> {
    const last = Number(this.db.get<{ n: number | null }>('SELECT max(seq) AS n FROM events')?.n ?? 0);
    yield { text: CSV_BOM + csvLines([CSV_HEADER]), rows: 0 };
    for (const batch of this.all(f, last + 1)) yield { text: csvLines(batch.map((e) => csvRow(e))), rows: batch.length };
  }

  /** Contenu CSV de tous les événements filtrés (colonnes documentées dans la fiche du chantier A). */
  csv(f: AuditFilters): { content: string; rows: number } {
    const chunks = [...this.csvChunks(f)];
    return { content: chunks.map((c) => c.text).join(''), rows: chunks.reduce((n, c) => n + c.rows, 0) };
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
    journalEventText(e),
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

/* ------------------------------------------------------------------ facettes et textes du Journal */

/** Valeurs brutes des facettes, avant libellés et tris communs (`facetsOf`). */
interface FacetFacts {
  projects: { id: string; name: string }[];
  actors: { id: string; name: string | null }[];
  kinds: string[];
  itemTypes: { type_key: string; method_key: string; method_version: string }[];
  hasWorkspaceEvents: boolean;
}

/** Minuscules ASCII seulement : le `LIKE` de SQLite (sans ICU) ne confond que les lettres ASCII. */
const asciiLower = (x: string) => x.replace(/[A-Z]/g, (c) => c.toLowerCase());
