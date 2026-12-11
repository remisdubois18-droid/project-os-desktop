/**
 * Journal d'audit de l'espace (UC-37) : consultation filtrée, export CSV, contrôle d'intégrité.
 * Lecture seule sur les tables du noyau (`events`, `items`, `projects`, `proposals`) : aucune écriture.
 *
 * Le Journal suit ce que le compte lit (chantier SEC, tranche SEC-2c ; REV-IA-3, SEC-5). En mode équipe, pour un compte
 * qui n'est pas administrateur, un événement n'est rendu que si le compte lit son élément, décidé « à blanc »
 * (décideur à blanc en fin de fichier, sans trace au Journal) :
 * - événement sans projet (comptes, rôles, attributions, réglages, méthodes, espace) : administrateur seul (SEC-5) ;
 * - objet : décision `items.get` sur sa ligne, supprimé compris ; objet absent des tables (purgé, migré, copie réduite) :
 *   seulement au lecteur de tout le projet (fiche et chaque objet, sans condition) ;
 * - projet : `projects.get` ;
 * - lien : les deux extrémités lues (une extrémité absente des tables : cible non résolue, accordée seulement par une
 *   lecture qui la couvre ; un lien sans extrémités connues : lecteur de tout le projet) ;
 * - tout autre genre (proposition, réunion, document, capacité, refus d'accès, module futur) : la lecture de son objet
 *   si l'identifiant de l'élément en désigne un du même projet, sinon la lecture de tout le projet ;
 *   hors élément, un événement d'un module (connecteur, enregistrement, analyse, assistant, document) demande en plus la lecture
 *   de ce module, décidée par la règle de l'historique (port d'`access`, COORD-FUITES-D268 relance 1, jamais recopiée ici) ;
 * - données d'un événement rendu qui citent un objet ou une proposition que le compte ne lit pas : réduites selon les
 *   règles de `reduceObjectEvents` du module `access` (« Historique d'un objet lu sans tout le projet »), reproduites ici
 *   (l'import entre modules est interdit) ; une proposition n'est tenue pour lue que par le lecteur de tout son projet
 *   (plus strict que la décision d'`access`, qui résout la cible de la proposition) ;
 * - lecture d'un objet tenue de la seule invitation à une réunion (réunion, objet produit, pièce jointe) : jamais
 *   comptée (reprise, relecture B-1) — `access/reach.ts` exclut `history.list` des lectures d'invité ; décision « hors
 *   invitation » du décideur à blanc (option `invited`, port `meetingGuests.guestsOf` fourni par `index.ts`) ;
 * - genres « Comptes et droits » portant un projet (`access_*`) : le motif d'un refus (`message`, rédigé pour le compte
 *   refusé avec les noms de projets que lui voit) n'est jamais rendu (relecture C-1) ; et toute donnée hors contenu
 *   d'objet (`OBJECT_CONTENT_EVENTS`) qui nomme un autre projet que le compte ne lit pas (`projects.get`) est neutre —
 *   nom actuel ou passé (création, renommages inscrits au Journal ; seconde relecture M2-1).
 * Ce filtrage précède tout le reste : total, position (`offset`), pagination, filtre de texte (appliqué au texte rendu
 * de l'événement — sujet, projet, auteur, action, identifiant, changements et données après réduction —, jamais aux
 * données retirées), facettes et export CSV. Filtres de projet, de genre, d'auteur
 * et de dates : colonnes de l'événement lui-même (ou type de son objet, lu), appliqués en SQL avant le filtrage, ce qui
 * revient au même. Le contrôle d'intégrité, qui rend le nombre et les numéros de tous les événements, est réservé à
 * l'administrateur (voir `integrityForCaller`).
 *
 * Administrateur : compte auquel la décision à blanc accorde, sur tout l'espace, chaque capacité d'administration du
 * catalogue (`ADMIN_METHODS`, gestion des droits en tête) — ce que donne le préréglage « Administrateur » (toutes les
 * capacités) ; un tel compte peut de toute façon sauvegarder l'espace entier. Pas de raccourci par une lecture de
 * l'espace : la permission dérivée « copie partielle » l'accorde à un compte partiel (décideur à blanc). Mode individuel (ou
 * aucune décision installée) : tout est accordé, donc administrateur. Administrateur et mode individuel : résultats
 * strictement inchangés (chemin d'origine, essai `sec2c-journal.test.ts`). Point ouvert (relecture M-1, décision D-1) :
 * `access` reconnaît l'administrateur à « toutes les capacités » sur l'espace sans règle (`grant.kind === 'all'`,
 * invariant de délégation), que ce module ne peut pas lire sans un port d'`access` ; « gère les droits »
 * (`access.assign` seul) serait moins prudent (la délégation ne lui donne pas toutes les lectures).
 */
import { API_MODULE_PARAMS } from '../../../core/contracts/api';
import { MANAGE_CAPABILITY, buildRules } from '../../../core/access';
import { accessLineReaderOf, historyModuleRuleOf, isAccessLine, type HistoryAccessEvent, type HistoryModuleEvent } from '../../../core/access/history-module-rule';
import { acceptedAlertsSuffix, withoutAcceptedAlertsSuffix } from '../../../core/meetings/similarity';
import type { AuditEvent, AuditFacets, AuditIntegrity, AuditPage } from '../../../core/contracts/api/backup';
import type { Change, FieldValues } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { CSV_BOM, csvLines } from '../../../core/domain/csv';
import { newId } from '../../../core/domain/ids';
import { journalActionText } from '../../../core/journal/action-labels';
import type { Db } from '../../db/sqlite';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { retiredStationEventRanges } from '../sync/station';
import { readMigrations } from './archive';
import { throwIfAborted, type RunControl } from './operation';
import { expectedSchemaObjects, type MigrationsModule, type SchemaObject } from './schema';
import type { MeetingGuestPorts, ServiceWriteInput, ServiceWriteTarget } from '../types';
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
  finance_capacity: 'Capacité',
  communication: 'Communication',
  // BAO-7 (D8) : points d'avancement.
  report: 'Point d’avancement',
  mailsend_phrase: 'Phrase d’envoi du compte rendu',
  document: 'Document',
  document_proof: 'Preuve d’un jalon',
  document_template: 'Modèle de document',
  document_review: 'Visa d’un document',
  portfolio_capacity: 'Capacité partagée',
  // BAO-17 (DEM-BAO17-5) : priorités du portefeuille.
  portfolio_criterion: 'Critère de priorité',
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
  workcal_team: 'Jours de travail de l’équipe',
  workcal_person: 'Jours de travail d’une personne',
  // SONDAGES (D9), BAO-22 (D4), BAO-4 (D7), BAO-5 (genres propres au poste).
  survey: 'Sondage',
  analysis: 'Analyse',
  timesheet: 'Temps passés',
  timesheet_remaining: 'Reste à faire réestimé',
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
  /**
   * `guests` : port des invités du module des réunions (`index.ts` le relit des modules installés) ; absent, aucune
   * invitation n'est connue — comme pour `access`, qui n'accorde alors aucune lecture d'invité.
   */
  constructor(
    private readonly s: WorkspaceSession,
    private readonly guests: MeetingGuestPorts | null = null,
  ) {}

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

  /**
   * Lecture du Journal par le compte de l'appel (SEC-2c) ; `null` : administrateur ou mode individuel, rien n'est
   * filtré. Une par appel : elle capture le compte actif et mémorise ses décisions le temps de l'appel.
   */
  private journal(): AccountJournal | null {
    if (administers(this.s)) return null;
    const guests = this.guests;
    const accountId = this.s.actor.id;
    return new AccountJournal(this.s, guests ? (objectId) => guests.guestsOf(this.s, objectId).includes(accountId) : undefined);
  }

  /**
   * Événements rendus au compte, par lots (ordre décroissant des numéros), filtres appliqués : SQL pour les colonnes de
   * l'événement, puis filtrage du compte et réduction, puis filtre de texte sur le texte rendu de l'événement (SEC-2c ;
   * relecture C-1 : sujet, nom du projet, auteur, action, identifiant, changements et données tels que `enrich` les
   * rend). Parcours par numéro (`e.seq < ?`) : coût linéaire, sans `OFFSET` croissant.
   */
  private *visible(f: AuditFilters, journal: AccountJournal, batch = 500): Generator<Row[]> {
    const { text, ...columns } = f;
    const w = whereClause(columns);
    const where = w.sql ? `${w.sql} AND e.seq < ?` : 'WHERE e.seq < ?';
    const wanted = text ? asciiLower(text) : null;
    for (let before = Number.MAX_SAFE_INTEGER; ; ) {
      const rows = this.db.all<Row>(`SELECT ${COLUMNS} ${FROM} ${where} ORDER BY e.seq DESC LIMIT ?`, ...w.params, before, batch);
      if (rows.length === 0) return;
      before = Number(rows.at(-1)!.seq);
      const kept = journal.keep(rows);
      if (wanted === null) yield kept;
      else {
        const shown = this.enrich(kept);
        yield kept.filter((_, i) => renderedText(shown[i]!).some((c) => asciiLower(c).includes(wanted)));
      }
      if (rows.length < batch) return;
    }
  }

  query(f: AuditFilters & { limit?: number | undefined; offset?: number | undefined }): AuditPage {
    const limit = f.limit ?? 50;
    const offset = f.offset ?? 0;
    const journal = this.journal();
    if (journal) {
      // Compte qui n'est pas administrateur : total, position et page comptés sur les seuls événements rendus.
      const { limit: _l, offset: _o, ...filters } = f;
      const page: Row[] = [];
      let total = 0;
      for (const rows of this.visible(filters, journal)) {
        for (const r of rows) {
          if (total >= offset && page.length < limit) page.push(r);
          total++;
        }
      }
      return { events: this.enrich(page), total, limit, offset };
    }
    const w = whereClause(f);
    const total = Number(this.db.get<{ n: number }>(`SELECT COUNT(*) AS n ${FROM} ${w.sql}`, ...w.params)?.n ?? 0);
    return { events: this.enrich(this.rows(f, limit, offset)), total, limit, offset };
  }

  /** Tous les événements correspondant aux filtres, par lots (export) ; ceux que le compte lit seulement (SEC-2c). */
  *all(f: AuditFilters, batch = 500): Generator<AuditEvent[]> {
    const journal = this.journal();
    if (journal) {
      for (const rows of this.visible(f, journal, batch)) if (rows.length > 0) yield this.enrich(rows);
      return;
    }
    for (let offset = 0; ; offset += batch) {
      const rows = this.rows(f, batch, offset);
      if (rows.length === 0) return;
      yield this.enrich(rows);
      if (rows.length < batch) return;
    }
  }

  facets(): AuditFacets {
    const journal = this.journal();
    if (journal) return this.facetsOf(this.visibleFacts(journal));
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

  /**
   * Valeurs des facettes tirées des seuls événements rendus au compte (SEC-2c) : mêmes formes que les requêtes de
   * `facets` (projets existants triés par nom, auteur nommé par son dernier événement rendu, genres triés, types des
   * objets existants de projets existants). Aucun événement sans projet n'est rendu à un tel compte (SEC-5).
   */
  private visibleFacts(journal: AccountJournal): FacetFacts {
    const known = new Map(this.db.all<{ id: string; name: string; method_key: string; method_version: string }>('SELECT id, name, method_key, method_version FROM projects').map((p) => [p.id, p]));
    const projects = new Map<string, string>();
    const actors = new Map<string, string | null>();
    const kinds = new Set<string>();
    const itemTypes = new Map<string, { type_key: string; method_key: string; method_version: string }>();
    let hasWorkspaceEvents = false;
    for (const rows of this.visible({}, journal)) {
      for (const r of rows) {
        if (r.project_id === null) hasWorkspaceEvents = true;
        else if (known.has(r.project_id)) projects.set(r.project_id, known.get(r.project_id)!.name);
        if (r.actor_id !== null && !actors.has(r.actor_id)) actors.set(r.actor_id, r.actor_name);
        kinds.add(r.entity_kind);
        const p = r.item_project === null ? undefined : known.get(r.item_project);
        if (r.entity_kind === 'item' && r.item_type !== null && p) {
          itemTypes.set(`${r.item_type}\u0000${p.method_key}\u0000${p.method_version}`, { type_key: r.item_type, method_key: p.method_key, method_version: p.method_version });
        }
      }
    }
    const binary = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
    return {
      projects: [...projects].map(([id, name]) => ({ id, name })).sort((a, b) => binary(a.name, b.name)),
      actors: [...actors].map(([id, name]) => ({ id, name })),
      kinds: [...kinds].sort(binary),
      itemTypes: [...itemTypes.values()],
      hasWorkspaceEvents,
    };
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
   * Contrôle d'intégrité demandé par l'appel d'API `backup.auditIntegrity` (SEC-2c) : il rend le nombre, le premier et
   * le dernier numéro de **tous** les événements et les lacunes de la numérotation — le volume du Journal entier, dont les
   * événements que le compte ne lit pas. Ramené aux seuls événements rendus, il n'aurait plus de sens (une lacune à chaque
   * événement retiré) et dirait encore combien d'événements manquent ; il est donc réservé à l'administrateur, choix le
   * plus prudent (l'écran du Journal n'affiche alors pas la ligne d'intégrité). `integrity` reste l'appel interne, sans
   * contrôle du compte.
   */
  integrityForCaller(modules: readonly MigrationsModule[]): AuditIntegrity {
    if (!administers(this.s)) {
      throw new PosError(
        'FORBIDDEN',
        'Le contrôle d’intégrité porte sur tout le Journal de l’espace, y compris les événements que ce compte ne lit pas : il est réservé à l’administrateur.',
      );
    }
    return this.integrity(modules);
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
      const spans = explainedSpans.length > 3 ? `${shown} et ${plural(explainedSpans.length - 3, 'autre plage', 'autres plages')}` : shown;
      messages.push(`Lignes propres au poste d’origine retirées de cette copie (R-35, Q3) : ${plural(retired, 'numéro', 'numéros')} (${spans}), ${retired > 1 ? 'gardés' : 'gardé'} sans contenu ; ce n’est pas une lacune.`);
    }
    messages.push(
      missing === 0
        ? `Numérotation continue : ${plural(n, 'événement', 'événements')}, sans lacune${retired > 0 ? ' hors des lignes retirées' : ''}.`
        : `Attention : ${missing > 1 ? `${missing} numéros d’événement manquants` : '1 numéro d’événement manquant'}.`,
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

/* ------------------------------------------------------------------ Journal d'un compte (SEC-2c ; REV-IA-3, SEC-5) */

/** Valeurs brutes des facettes, avant libellés et tris communs (`facetsOf`). */
interface FacetFacts {
  projects: { id: string; name: string }[];
  actors: { id: string; name: string | null }[];
  kinds: string[];
  itemTypes: { type_key: string; method_key: string; method_version: string }[];
  hasWorkspaceEvents: boolean;
}

let adminMethods: string[] | null = null;

/**
 * Capacités d'administration du catalogue (nature « administration », hors capacités toujours permises), la gestion des
 * droits (`MANAGE_CAPABILITY`) en tête : c'est le refus le plus courant, décidé d'abord. Calculées une fois.
 */
function adminCapabilities(): string[] {
  if (!adminMethods) {
    const methods = [...buildRules(API_MODULE_PARAMS).values()].filter((r) => r.status !== 'always' && r.nature === 'admin').map((r) => r.method);
    adminMethods = [MANAGE_CAPABILITY, ...methods.filter((m) => m !== MANAGE_CAPABILITY)];
  }
  return adminMethods;
}

/**
 * Le compte de l'appel est administrateur (voir l'en-tête) : la décision à blanc lui accorde, sur tout l'espace, chaque
 * capacité d'administration. Décisions sans trace (`session.checkServiceWrite`, branche ordinaire : aucune permission
 * dérivée pour une capacité d'administration). Mode individuel, ou aucune décision installée : vrai.
 */
function administers(s: WorkspaceSession): boolean {
  const actor = s.actor;
  const operation = { kind: BACKUP_READ, operationId: s.callInfo().operationId ?? newId(), accountId: actor.id, accountName: actor.name };
  return adminCapabilities().every((method) => s.checkServiceWrite({ operation, action: 'update', method, target: { projectId: null } }).allowed);
}

/**
 * Actions dont les données ne citent que leur objet, ou le contenu de cet objet : rendues telles quelles. Copie de
 * `OBJECT_CONTENT_EVENTS` du module `access` (« Historique d'un objet lu sans tout le projet »), à garder alignée.
 */
const OBJECT_CONTENT_EVENTS = new Set([
  ...['created', 'updated', 'transitioned', 'deleted', 'restored', 'migrated', 'migration_reverted'].map((a) => `item:${a}`),
  ...[
    'scheduled',
    'type_changed',
    'agenda_added',
    'agenda_updated',
    'agenda_moved',
    'agenda_removed',
    'notes_updated',
    'participant_added',
    'participant_updated',
    'participant_removed',
    'attachment_added',
    'attachment_removed',
    'proposal_rejected',
    'minutes_generated',
    'minutes_edited',
    'minutes_published',
  ].map((a) => `meeting:meetings.${a}`),
  ...['generated', 'new_version_after_validation', 'imported', 'version_imported', 'external_change', 'archived', 'unarchived', 'version_displaced'].map((a) => `document:documents.${a}`),
]);

/** Données d'un événement telles que le filtrage les lit (objet JSON, sinon vide). */
const dataOf = (raw: string | null): Record<string, unknown> => {
  const d = parseJson<unknown>(raw, null);
  return d && typeof d === 'object' && !Array.isArray(d) ? (d as Record<string, unknown>) : {};
};

/** Chaînes d'une valeur JSON (profondeur bornée) : identifiants candidats d'une action inconnue (copie d'`access`). */
function stringsOf(value: unknown, out: Set<string>, depth = 0): Set<string> {
  if (depth > 8) return out;
  if (typeof value === 'string') out.add(value);
  else if (Array.isArray(value)) for (const v of value) stringsOf(v, out, depth + 1);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) stringsOf(v, out, depth + 1);
  return out;
}

/** Minuscules ASCII seulement : le `LIKE` de SQLite (sans ICU) ne confond que les lettres ASCII. */
const asciiLower = (x: string) => x.replace(/[A-Z]/g, (c) => c.toLowerCase());

/**
 * Texte rendu d'un événement, cherché par le filtre de texte d'un compte qui n'est pas administrateur (relecture C-1) :
 * ce que la consultation et le CSV montrent (mêmes colonnes que la requête SQL de `whereClause`, prises après
 * réduction ; référence et titre de l'objet par le sujet).
 */
const renderedText = (e: AuditEvent): string[] =>
  [e.action, e.actorName, e.entityId, e.subject, e.projectName, JSON.stringify(e.changes), e.data === null ? null : JSON.stringify(e.data)].filter((c): c is string => c !== null);

/** Motif d'un refus d'un autre compte, jamais rendu à un compte qui n'est pas administrateur (relecture C-1). */
const NEUTRAL_DENIAL_MESSAGE = 'Motif du refus non présenté : rédigé pour le compte refusé, il peut nommer ce que ce compte-ci ne lit pas.';

/**
 * Lecture du Journal par un compte qui n'est pas administrateur (voir l'en-tête du fichier). Décisions à blanc
 * mémorisées le temps de l'appel ; lignes d'objets et de propositions citées relues par lots.
 */
class AccountJournal {
  private readonly reads: ReadDecider;
  private readonly entire = new Map<string, boolean>();

  /**
   * Projets que le compte ne lit pas (`projects.get`) et leurs noms non vides, actuel et passés (relecture M2-1 : nom à
   * la création et avant/après chaque renommage, lus dans les événements `project:created` et `project:updated` du
   * projet) : relus une fois par appel.
   */
  private unread: { id: string; names: string[] }[] | null = null;

  /** `invited` : le compte est invité de cet objet (port des réunions) — lecture hors invitation exigée (décideur à blanc). */
  /** Règle des événements de module de l'historique, pour le compte de l'appel (port d'`access` ; décisions mémorisées par appel). */
  private readonly readsModuleOf: (event: HistoryModuleEvent) => boolean;
  /** Règle des lignes d'accès de l'historique, pour le compte de l'appel (port d'`access` ; une seule implémentation, jamais recopiée ici). */
  private readonly readsAccessLine: (event: HistoryAccessEvent) => boolean;

  constructor(
    private readonly s: WorkspaceSession,
    invited?: (objectId: string) => boolean,
  ) {
    this.reads = readDecider(s, BACKUP_READ, invited);
    // Relance 3 de COORD-FUITES-D268 (m3) : règle relue dans la case du port à chaque appel ; sans règle inscrite, repli fermé.
    this.readsModuleOf = historyModuleRuleOf(s).readerFor(s.actor.id);
    // EQUIPE-DROITS 1a (fuite n° 13, CH-263) : règle des lignes d'accès, relue dans la même case ; sans règle inscrite, repli fermé.
    this.readsAccessLine = accessLineReaderOf(s, s.actor.id);
  }

  /** Le texte (données et changements) nomme-t-il un autre projet que celui de l'événement, que le compte ne lit pas ? */
  private namesUnreadProject(r: Row): boolean {
    if (!this.unread) {
      const all = this.s.db.all<{ id: string; name: string }>('SELECT id, name FROM projects');
      this.unread = all.filter((p) => !this.reads.project(p.id)).map((p) => ({ id: p.id, names: this.namesOf(p.id, p.name) })).filter((p) => p.names.length > 0);
    }
    const others = this.unread.filter((p) => p.id !== r.project_id);
    if (others.length === 0) return false;
    const strings = [...stringsOf(parseJson<unknown>(r.changes, []), stringsOf(dataOf(r.data), new Set()))];
    return others.some((p) => p.names.some((name) => strings.some((x) => x.includes(name))));
  }

  /** Noms non vides d'un projet : l'actuel, celui de sa création et ceux d'avant et d'après chaque renommage. */
  private namesOf(projectId: string, current: string): string[] {
    const names = new Set<string>([current]);
    const rows = this.s.db.all<{ action: string; changes: string | null; data: string | null }>(
      `SELECT action, changes, data FROM events WHERE entity_id = ? AND entity_kind = 'project' AND action IN ('created', 'updated')`,
      projectId,
    );
    for (const e of rows) {
      if (e.action === 'created' && typeof dataOf(e.data).name === 'string') names.add(dataOf(e.data).name as string);
      const changes = parseJson<unknown>(e.changes, []);
      for (const c of Array.isArray(changes) ? changes : []) {
        const ch = c as { field?: unknown; before?: unknown; after?: unknown } | null;
        if (ch?.field !== 'name') continue;
        for (const v of [ch.before, ch.after]) if (typeof v === 'string') names.add(v);
      }
    }
    return [...names].map((n) => n.trim()).filter((n) => n !== '');
  }

  /** Lit tout le projet : sa fiche et chaque objet, supprimés compris, sans condition. */
  private readsEntireProject(projectId: string): boolean {
    let v = this.entire.get(projectId);
    if (v === undefined) {
      v = this.reads.project(projectId) && this.reads.allItems(projectId);
      this.entire.set(projectId, v);
    }
    return v;
  }

  /** Projet de chaque objet et de chaque proposition de ces identifiants (absents : non connus). */
  private owners(ids: Iterable<string>): { items: Map<string, string>; proposals: Map<string, string> } {
    const items = new Map<string, string>();
    const proposals = new Map<string, string>();
    const wanted = [...new Set(ids)];
    for (let i = 0; i < wanted.length; i += 400) {
      const chunk = wanted.slice(i, i + 400);
      const marks = chunk.map(() => '?').join(', ');
      for (const x of this.s.db.all<{ id: string; project_id: string }>(`SELECT id, project_id FROM items WHERE id IN (${marks})`, ...chunk)) items.set(x.id, x.project_id);
      for (const x of this.s.db.all<{ id: string; project_id: string }>(`SELECT id, project_id FROM proposals WHERE id IN (${marks})`, ...chunk)) proposals.set(x.id, x.project_id);
    }
    return { items, proposals };
  }

  /** Le compte lit cet objet du projet de l'événement (ligne connue : décision `items.get`, supprimé compris). */
  private readsObjectOf(r: Row, owner: string | undefined, projectId: string): boolean {
    if (owner === undefined) return this.readsEntireProject(projectId);
    return owner === projectId && this.reads.item(r.entity_id);
  }

  /** L'événement est rendu au compte (avant réduction de ses données). */
  private shown(r: Row, owners: Map<string, string>): boolean {
    const projectId = r.project_id;
    // SEC-5 : événement sans projet (comptes, rôles, réglages, méthodes, espace) — administrateur seul.
    if (projectId === null) return false;
    // COORD-FUITES-D268, fuite 4 (CH-168 ; même règle que `filterHistoryEvents` d'`access`) : un refus dont la réponse a été rendue
    // neutre au compte refusé (marque `neutral` posée par `access`) n'est pas rendu à qui n'administre pas l'espace — sa ligne dans
    // le Journal du projet dirait que la cible existe (un refus sur un identifiant introuvable n'a pas de projet).
    if (r.entity_kind === 'access_denial' && dataOf(r.data).neutral === true) return false;
    // EQUIPE-DROITS 1a, fuite n° 13 (CH-263 ; même règle que `filterHistoryEvents` d'`access`, demandée par son port) : une ligne
    // d'accès (attribution, retrait, changement de propriétaire et son motif, refus) n'est rendue qu'à qui lit la liste des accès
    // du projet, ou au compte dont elle parle — avant toutes les voies ; la ligne gardée suit ensuite les règles d'avant.
    if (isAccessLine(r) && !this.readsAccessLine({ projectId, action: r.action, data: dataOf(r.data) })) return false;
    switch (r.entity_kind) {
      case 'item':
        return this.readsObjectOf(r, r.item_project ?? undefined, projectId);
      case 'project':
        return r.entity_id === projectId && this.reads.project(projectId);
      case 'link': {
        const d = dataOf(r.data);
        if (typeof d.fromId !== 'string' || typeof d.toId !== 'string') return this.readsEntireProject(projectId);
        return this.reads.item(d.fromId) && this.reads.item(d.toId);
      }
      default: {
        const owner = owners.get(r.entity_id);
        // COORD-FUITES-D268, relance 1, D4 (b) et Q1 (CH-174) : un événement d'un module, hors élément, n'est rendu que si le compte lit
        // ce module — règle de l'historique demandée à `access` par son port (une seule implémentation, jamais recopiée ici).
        if (owner === undefined && !this.readsModuleOf({ projectId, entityKind: r.entity_kind, data: dataOf(r.data) })) return false;
        return this.readsObjectOf(r, owner, projectId);
      }
    }
  }

  /** Identifiants cités par les données d'un événement rendu (règles de `reduceObjectEvents`). */
  private cited(r: Row, data: Record<string, unknown>): string[] {
    const key = `${r.entity_kind}:${r.action}`;
    if (OBJECT_CONTENT_EVENTS.has(key)) return [];
    if (key === 'meeting:meetings.proposal_accepted') {
      const alerts = Array.isArray(data.alertsAtDecision) ? (data.alertsAtDecision as { targetId?: unknown }[]) : [];
      return alerts.flatMap((a) => (typeof a?.targetId === 'string' ? [a.targetId] : []));
    }
    if (key === 'document:documents.divergence_applied') return [];
    // Action inconnue : toute chaîne de ses données ou de ses changements, sauf son propre élément.
    const strings = stringsOf(parseJson<unknown>(r.changes, []), stringsOf(data, new Set()));
    strings.delete(r.entity_id);
    return [...strings];
  }

  /**
   * Événements de ce lot rendus au compte, dans l'ordre, données réduites (le filtre de texte est appliqué ensuite, au
   * texte rendu : `AuditService.visible`).
   */
  keep(rows: Row[]): Row[] {
    const others = this.owners(rows.filter((r) => r.project_id !== null && r.entity_kind !== 'item' && r.entity_kind !== 'link' && r.entity_kind !== 'project').map((r) => r.entity_id)).items;
    const shown = rows.filter((r) => this.shown(r, others));
    const data = new Map(shown.map((r) => [r, dataOf(r.data)]));
    const known = this.owners(shown.flatMap((r) => this.cited(r, data.get(r)!)));
    // Objet ou proposition cité : lu par sa décision (objet), ou par la lecture de tout son projet (proposition).
    const either = (id: string) => (known.items.has(id) ? this.reads.item(id) : known.proposals.has(id) && this.readsEntireProject(known.proposals.get(id)!));
    return shown.map((r) => this.neutralNames(this.reduce(r, data.get(r)!, either, (id) => known.items.has(id) || known.proposals.has(id))));
  }

  /**
   * Relecture C-1 : hors contenu d'objet (`OBJECT_CONTENT_EVENTS`, contenu de l'objet lu, rendu tel quel comme dans
   * `access`), un événement dont les données ou les changements, après réduction, nomment un autre projet que le
   * compte ne lit pas est rendu neutre. Comparaison par inclusion du nom : un faux positif rend neutre un événement
   * lisible (sens prudent), jamais l'inverse.
   */
  private neutralNames(r: Row): Row {
    if (OBJECT_CONTENT_EVENTS.has(`${r.entity_kind}:${r.action}`) || !this.namesUnreadProject(r)) return r;
    return { ...r, changes: '[]', data: JSON.stringify({ summary: `Événement « ${r.action} » : détail non présenté (il nomme un projet que ce compte ne lit pas)` }) };
  }

  /** Événement réduit (règles de `reduceObjectEvents` d'`access`) : ce qu'il cite d'un élément non lu en est retiré. */
  private reduce(original: Row, originalData: Record<string, unknown>, either: (id: string) => boolean, known: (id: string) => boolean): Row {
    const key = `${original.entity_kind}:${original.action}`;
    if (OBJECT_CONTENT_EVENTS.has(key)) return original;
    // Comptes et droits (relecture C-1) : le motif d'un refus est rédigé pour le compte refusé (noms de projets que lui
    // voit, valeurs de l'objet visé) — jamais rendu ; le reste des données suit la règle d'une action inconnue.
    const denial = original.entity_kind.startsWith('access_') && 'message' in originalData;
    const data = denial ? { ...originalData, message: NEUTRAL_DENIAL_MESSAGE } : originalData;
    const r: Row = denial ? { ...original, data: JSON.stringify(data) } : original;
    const withData = (next: Record<string, unknown>, changes = r.changes): Row => ({ ...r, changes, data: JSON.stringify(next) });
    if (key === 'meeting:meetings.proposal_accepted') {
      // Alertes dont la cible est lue ; nombre d'alertes du résumé ramené aux alertes rendues.
      const all = Array.isArray(data.alertsAtDecision) ? (data.alertsAtDecision as { targetId?: unknown }[]) : [];
      const alerts = all.filter((a) => typeof a?.targetId === 'string' && either(a.targetId));
      if (alerts.length === all.length) return r;
      const summary = typeof data.summary === 'string' ? data.summary : '';
      const base = withoutAcceptedAlertsSuffix(summary, all.length) ?? `Proposition acceptée : ${String(data.itemRef ?? '')}`;
      return withData({ ...data, alertsAtDecision: alerts, summary: `${base}${acceptedAlertsSuffix(alerts.length)}` });
    }
    if (key === 'document:documents.divergence_applied') {
      if (r.project_id !== null && this.readsEntireProject(r.project_id)) return r;
      return withData({
        ref: data.ref,
        version: data.version,
        summary: `Valeur du document v${String(data.version ?? '?')} reportée dans la donnée de référence (détail non présenté : ce compte ne lit pas tout le projet)`,
      });
    }
    // Action inconnue : neutre dès qu'un objet ou une proposition connus, non lus, y sont désignés.
    if (!this.cited(r, data).some((id) => known(id) && !either(id))) return r;
    return withData({ summary: `Événement « ${r.action} » : détail non présenté (il désigne un élément que ce compte ne lit pas)` }, '[]');
  }
}

/* ------------------------------------------------------------------ Décideur de lecture à blanc */

/*
 * Copie locale du décideur de lecture « à blanc » (même texte que `src/backend/modules/portfolio/reads.ts`, nature
 * d'opération et port des invités en plus) : gardée dans `audit.ts` comme dette déclarée (D-SEC-4 ; emplacement commun
 * reporté par la coordination), l'import entre modules étant interdit (`lint:boundaries`).
 */
/**
 * Lectures du compte de l'appel, décidées « à blanc » (chantier SEC, tranche SEC-2c), sans trace ni écriture —
 * contrairement à `app.checkAccess` ou à un appel imbriqué, qui inscrivent chaque refus au Journal. La décision est celle
 * de `session.checkServiceWrite` pour une méthode de lecture (`items.get`, `projects.get`) : branche « lecture » de la
 * décision installée par `access` (décision ordinaire, puis permissions dérivées « invité » et « copie partielle »).
 * Mode individuel (aucune décision installée, ou `access` hors équipe) : tout est accordé.
 *
 * Copie de la variante de référence `portfolio/reads.ts` (l'import entre modules est interdit par `lint:boundaries`) :
 * à l'écriture de ce fichier, même code (comparé par `diff`), sauf la constante de nature d'opération (`BACKUP_READ`
 * ici, au lieu de `PORTFOLIO_READ`) et le nom de l'appelant dans un commentaire. Quatrième copie (après `extensions`,
 * `imports`, `portfolio`) : emplacement commun, ou port de lecture du module `access`, demandé à la coordination
 * (D-SEC-4). `item` ne lève jamais : ligne illisible ou décision qui échoue (copie reçue corrompue) valent « non lu ».
 *
 * Aucun raccourci « lit tout l'espace » : une cible d'espace est accordée à un compte partiel par la permission dérivée
 * « copie partielle » dès qu'un projet est détenu en copie (`access/reach.ts`) ; elle ne prouve donc pas qu'un compte lit
 * tout (le Journal ne s'en sert pas : voir `audit.ts`, « administrateur »). Un décideur par appel : il capture le compte
 * actif, il n'est jamais conservé d'un appel à l'autre ; ses décisions sont mémorisées le temps de l'appel.
 *
 * Nature d'opération : « backup » est absente de `ServiceOperationKind` (contrat de la coordination, même point ouvert
 * que « portfolio ») ; la décision ne s'en sert que pour le libellé d'un message de refus, jamais rendu ici.
 *
 * Écart voulu avec `portfolio/reads.ts` (reprise SEC-2c, relecture B-1) : option `invited`. La décision de lecture
 * d'`access` accorde `items.get` à l'invité d'une réunion (permission dérivée « invité » : la réunion, l'objet qu'elle a
 * produit, une pièce jointe) ; or `history.list` est volontairement exclu de ces lectures (`access/reach.ts`,
 * `GUEST_READ_METHODS` : l'historique de la réunion contournerait la neutralisation du document invité). Avec `invited`
 * (port `meetingGuests.guestsOf` relu par l'appelant), un objet dont le compte est invité n'est tenu pour lu que par une
 * lecture **hors invitation** : tout le type dans le projet, ou la décision `items.get` sur une cible sans identifiant
 * d'objet (type et valeurs de l'objet : les règles des rôles sont évaluées ; la permission dérivée « invité », qui exige
 * un objet, et la « copie partielle », qui exige une cible non résolue, n'y entrent pas). Limite prudente : une
 * permission de portée « objet » sur un objet dont le compte est aussi invité n'est pas reconnue (non lu). Objet absent
 * des tables dont le compte est invité (pièce jointe) : non lu.
 */

type Kind = ServiceWriteInput['operation']['kind'];

/** Nature d'opération du Journal de l'espace (voir l'en-tête). */
export const BACKUP_READ = 'backup' as string as Kind;

/** Colonnes d'un objet utiles à la décision (règles de portée sur le type, le titre, l'état ou les valeurs : « @moi »…). */
export interface ReadRow {
  id: string;
  projectId: string;
  typeKey: string;
  title: string;
  state: string | null;
  fields: FieldValues;
}

interface ItemColumns {
  id: string;
  project_id: string;
  type_key: string;
  title: string;
  state: string | null;
  fields: string | null;
}

/**
 * Ligne de l'objet relue telle quelle (supprimée comprise), sans recharger la méthode ni valider les valeurs ;
 * `undefined` : introuvable ; `null` : ne se relit plus (erreur de lecture, valeurs illisibles ou qui ne sont pas un
 * objet).
 */
function readRow(s: WorkspaceSession, id: string): ReadRow | null | undefined {
  try {
    const r = s.db.get<ItemColumns>('SELECT id, project_id, type_key, title, state, fields FROM items WHERE id = ?', id);
    if (!r) return undefined;
    const fields: unknown = r.fields === null ? {} : JSON.parse(r.fields);
    if (fields === null || typeof fields !== 'object' || Array.isArray(fields)) return null;
    return { id: r.id, projectId: r.project_id, typeKey: r.type_key, title: r.title, state: r.state, fields: fields as FieldValues };
  } catch {
    return null;
  }
}

export type ReadDecider = ReturnType<typeof readDecider>;

export function readDecider(s: WorkspaceSession, kind: Kind, invited?: (objectId: string) => boolean) {
  const actor = s.actor;
  const operation = { kind, operationId: s.callInfo().operationId ?? newId(), accountId: actor.id, accountName: actor.name };
  // `action` est sans effet pour une méthode de lecture (décision de lecture d'`authorizeServiceWrite`).
  const ask = (method: 'items.get' | 'projects.get', target: ServiceWriteTarget) => s.checkServiceWrite({ operation, action: 'update', method, target }).allowed;
  const memo = new Map<string, boolean>();
  // Invitation illisible (le port lève) : tenue pour une invitation — seule une lecture hors invitation compte alors.
  const isInvited = (id: string): boolean => {
    if (!invited) return false;
    try {
      return invited(id);
    } catch {
      return true;
    }
  };
  const once = (key: string, f: () => boolean): boolean => {
    const known = memo.get(key);
    if (known !== undefined) return known;
    const v = f();
    memo.set(key, v);
    return v;
  };
  const d = {
    /** Lit la fiche du projet (« Lire un projet » : même règle que le filtre d'accès des listes du portefeuille). */
    project: (id: string) => once(`p|${id}`, () => ask('projects.get', { projectId: id })),
    /** Lit tout objet du projet, sans condition (raccourci : n'accorde que ce que la décision objet par objet accorderait). */
    allItems: (id: string) => once(`a|${id}`, () => ask('items.get', { projectId: id })),
    /** Lit tout objet d'un type du projet, sans condition (même raccourci). */
    allOfType: (id: string, typeKey: string) => once(`t|${id}|${typeKey}`, () => d.allItems(id) || ask('items.get', { projectId: id, typeKey })),
    /** Lit cet objet (ligne connue du module, supprimée comprise) ; avec `invited`, hors invitation (voir l'en-tête). */
    row: (r: ReadRow) =>
      once(`i|${r.id}`, () => {
        if (d.allOfType(r.projectId, r.typeKey)) return true;
        const subject = { title: r.title, state: r.state, fields: r.fields };
        if (!ask('items.get', { projectId: r.projectId, typeKey: r.typeKey, objectId: r.id, subject })) return false;
        // Lecture accordée, peut-être par la seule invitation : redécidée sans identifiant d'objet (aucune dérivée).
        return !isInvited(r.id) || ask('items.get', { projectId: r.projectId, typeKey: r.typeKey, subject });
      }),
    /**
     * Lit l'objet de cet identifiant, relu par SQL (supprimé compris). Introuvable : cible non résolue (une lecture de
     * tout l'espace, ou la copie détenue de cet objet, la couvre ; comme l'appel direct). Objet qui ne se relit plus, ou
     * décision qui échoue (copie reçue illisible : `INTERNAL` levé par le port des copies, message portant l'identifiant
     * de l'objet) : non lu, jamais une exception — l'appelant (Journal de l'espace) n'échoue pas et ne transmet
     * aucun message ; même règle que la copie d'`extensions`.
     */
    item: (id: string): boolean => {
      const known = memo.get(`i|${id}`);
      if (known !== undefined) return known;
      try {
        const r = readRow(s, id);
        if (r === null) return once(`i|${id}`, () => false);
        if (r === undefined) return once(`i|${id}`, () => ask('items.get', { projectId: null, objectId: id }) && !isInvited(id));
        return d.row(r);
      } catch {
        return once(`i|${id}`, () => false);
      }
    },
  };
  return d;
}
