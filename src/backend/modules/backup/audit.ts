/**
 * Journal d'audit de l'espace (UC-37) : consultation filtrée, export CSV, contrôle d'intégrité.
 * Lecture seule sur les tables du noyau (`events`, `items`, `projects`, `proposals`) : aucune écriture.
 *
 * V1 sans comptes ni droits (audit du 2026-12-11, D-312) : le Journal rend tous les événements de l'espace, sans filtrage
 * par compte ; les filtres de projet, de genre, d'auteur, de dates et de texte s'appliquent en SQL.
 */
import { chainAt, hasEventChain, verifyEventChain } from '../../workspace/event-chain';
import { acceptedAlertsSuffix, withoutAcceptedAlertsSuffix } from '../../../core/meetings/similarity';
import type { AuditChainCompare, AuditEvent, AuditFacets, AuditIntegrity, AuditPage } from '../../../core/contracts/api/backup';
import type { Change, FieldValues } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { CSV_BOM, csvLines } from '../../../core/domain/csv';
import { journalActionText } from '../../../core/journal/action-labels';
import type { Db } from '../../db/sqlite';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { readMigrations } from './archive';
import { throwIfAborted, type RunControl } from './operation';
import { expectedSchemaObjects, type MigrationsModule, type SchemaObject } from './schema';
import { plural } from '../../../core/domain/text';

/** Genres d'éléments dont le sujet affiché est le résumé du module (demandes K-1, M-1 ; commentaires, étiquettes, pièces jointes et tableaux : CORR-AUDIT-47, point 5). */
const SUMMARY_SUBJECT = /^(access_|provider|communication$|recording|comment$|label$|card_file$|board$|project_file$|project_file_out$|project_relay$|project_relay_out$|project_signer_out$|profile$)/;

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
  workspace: 'Espace',
  method: 'Méthode',
  board: 'Tableau',
  label: 'Étiquette',
  comment: 'Commentaire',
  card_file: 'Pièce jointe',
  project_file: 'Fichier du projet',
  project_file_out: 'Fichier du projet déposé',
  project_relay_out: 'Don ou prêt de projet',
  project_signer_out: 'Personne reconnue',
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
  document_proof: 'Preuve d’un jalon',
  document_template: 'Modèle de document',
  document_review: 'Visa d’un document',
  // BAO-17 (DEM-BAO17-5) : priorités du portefeuille.
  portfolio_criterion: 'Critère de priorité',
  portfolio_request: 'Demande',
  portfolio_program: 'Programme',
  portfolio_arbitration: 'Arbitrage de portefeuille',
  portfolio_priority: 'Note de priorité',
  import: 'Import',
  extension: 'Extension',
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
  element_pack: 'Pack d’éléments',
  ui_template: 'Modèle d’équipe',
  checklist: 'Liste à cocher',
  mail_account: 'Compte de messagerie',
  m365_account: 'Compte Microsoft 365',
  m365_send: 'Envoi par Microsoft 365',
  m365_file: 'Dépôt sur Microsoft 365',
  workcal_team: 'Jours de travail de l’équipe',
  workcal_person: 'Jours de travail d’une personne',
  // SONDAGES (D9), BAO-22 (D4), BAO-4 (D7), BAO-5 (genres propres au poste).
  survey: 'Sondage',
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
  /** Projet de l'objet de l'événement (ligne de `items`), pour le filtrage d'un compte (SEC-2c) ; jamais rendu. */
  item_project: string | null;
  project_name: string | null;
}

const FROM = `FROM events e
  LEFT JOIN items i ON e.entity_kind = 'item' AND i.id = e.entity_id
  LEFT JOIN projects p ON p.id = e.project_id`;

const COLUMNS = 'e.*, i.ref AS item_ref, i.title AS item_title, i.type_key AS item_type, i.project_id AS item_project, p.name AS project_name';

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
          subject = `${ref ?? r.entity_id}${title ? ` « ${title} »` : ''}`;
          break;
        }
        case 'project':
          subject = projectNames.get(r.entity_id) ?? r.project_name ?? r.entity_id;
          break;
        case 'link': {
          const from = typeof d.fromId === 'string' ? (refs.get(d.fromId) ?? '?') : '?';
          const to = typeof d.toId === 'string' ? (refs.get(d.toId) ?? '?') : '?';
          const kind = typeof d.kind === 'string' ? (LINK_KIND_LABELS[d.kind] ?? LINK_FALLBACK_LABEL) : undefined;
          subject = `${from} → ${to}${kind ? ` (${kind})` : ''}`;
          break;
        }
        case 'meeting': {
          // Réunion : « R-1 « Comité de suivi » », jamais l'identifiant ; sans la référence écrite, le résumé du module ou l'identifiant (ancien événement).
          const ref = typeof d.ref === 'string' ? d.ref : null;
          const title = typeof d.title === 'string' ? d.title : null;
          subject = ref ? `${ref}${title ? ` « ${title} »` : ''}` : typeof d.summary === 'string' && d.summary.trim() ? d.summary : r.entity_id;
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

  /** Tous les événements correspondant aux filtres, par lots (export) ; ceux que le compte lit seulement (SEC-2c). */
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
    const actors = this.db.all<{ id: string; name: string | null }>(
      `SELECT e.actor_id AS id,
              (SELECT e2.actor_name FROM events e2 WHERE e2.actor_id = e.actor_id ORDER BY e2.seq DESC LIMIT 1) AS name
       FROM events e WHERE e.actor_id IS NOT NULL GROUP BY e.actor_id`,
    );
    const kinds = this.db.all<{ k: string }>('SELECT DISTINCT entity_kind AS k FROM events ORDER BY entity_kind').map((r) => r.k);
    const itemTypes = this.db.all<{ type_key: string; method_key: string; method_version: string }>(
      `SELECT DISTINCT i.type_key, p.method_key, p.method_version
       FROM events e JOIN items i ON e.entity_kind = 'item' AND i.id = e.entity_id JOIN projects p ON p.id = i.project_id`,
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

  /**
   * Contrôle d'intégrité demandé par l'appel d'API `backup.auditIntegrity` : nombre, premier et dernier numéro de tous les
   * événements et lacunes de la numérotation (V1 sans comptes : rien n'est réservé, audit du 2026-12-11, D-312).
   */
  integrityForCaller(modules: readonly MigrationsModule[], compareAt?: AuditChainCompare): AuditIntegrity {
    return this.integrity(modules, compareAt);
  }

  /**
   * `modules` (migrations installées) : fournis, chaque déclencheur du journal est vérifié **au corps
   * près** — catalogue `trigger:<nom>` dérivé des migrations déclarées appliquées (CH-80, constat D-2 :
   * un déclencheur attendu au texte modifié est une protection absente, jamais « active ») ; absents,
   * la présence seule est relevée (appels internes sans catalogue).
   */
  integrity(modules?: readonly MigrationsModule[], compareAt?: AuditChainCompare): AuditIntegrity {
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
    // D-397 (DATA-N12) : contenu des lignes recalculé par la chaîne d'empreintes. Base d'avant `core.0022_event_chain` : rien à
    // recalculer (la mise à jour de l'espace chaîne les lignes d'avant).
    const chain = hasEventChain(this.db) ? verifyEventChain(this.db) : null;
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

/* ------------------------------------------------------------------ Journal d'un compte (SEC-2c ; REV-IA-3, SEC-5) */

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
