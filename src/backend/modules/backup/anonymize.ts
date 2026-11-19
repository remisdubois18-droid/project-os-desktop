/**
 * Anonymisation de l'export JSON (EC-61 bis, UC-03/UC-37) : option `privacy.anonymizeOthers` de
 * `backup.exportData`. Le compte exportateur (`s.actor`) garde son identité ; les **autres** comptes
 * et les noms relevés dans les positions de personnes sont remplacés par des pseudonymes stables
 * « Personne 1 », « Personne 2 »… — déterministes : le même compte (identifiant) ou le même nom reçoit
 * le même libellé dans tout le document.
 *
 * Périmètre :
 * - identités connues de l'espace : `actors` (profils des postes et comptes), `access_accounts`
 *   (comptes d'équipe) et les couples `events.actor_id`/`actor_name` (les noms historiques d'un compte
 *   — renommages — restent ainsi rattachés à son pseudonyme) ;
 * - liaisons identifiant ↔ nom propres aux modules (`meeting_participants`, `recording_share_outbox`,
 *   `ui_team_templates`, `recordings`, `recording_transcripts`) : un nom affiché à côté de
 *   l'identifiant du compte est un alias du même pseudonyme ;
 * - identifiants de compte oubliés de l'annuaire (colonnes `*_account_id`, `profile_id`…) ;
 * - noms « orphelins » : valeurs des colonnes et champs dédiés aux personnes (`*_by`, `by_name`,
 *   `meeting_participants.name`, champs `person` des objets, du projet et des propositions…) qui ne
 *   correspondent à aucun compte connu (participant extérieur, nom saisi librement) ;
 * - remplacement ensuite générique : dans tout le document, chaque occurrence d'un identifiant ou
 *   d'un nom connu des autres comptes est remplacée par son pseudonyme (y compris dans les textes
 *   libres : transcriptions, citations, motifs, valeurs JSON des tables ligne à ligne).
 *
 * Jamais d'écriture dans l'espace : seules les données du document exporté sont transformées.
 *
 * Adresses, identifiants de connexion et libellés (chantier SAV-ANON-COURRIELS, réponse du propriétaire du 2026-11-19) :
 * - une adresse **enregistrée** (élément d'une liste de destinataires, adresse d'un compte, identifiant de connexion ou
 *   expéditeur rangé en JSON) est relevée telle quelle, quelle que soit sa forme, et remplacée partout par une adresse
 *   fictive `personne-N@anonyme.invalid` (domaine réservé, jamais joignable) — sans égard à la casse ; N est le numéro
 *   de « Personne N » quand l'adresse est liée à une personne connue (adresse et nom d'un même compte Microsoft 365, ou
 *   compte dont le nom est cette adresse), sinon un numéro propre, pris à la suite ;
 * - une adresse **découverte** dans un texte (résumé, texte libre, lien `mailto:`) l'est par la règle de l'anonymisation
 *   avant envoi à une IA (`maskText`, IA-ANON) — une seule règle de découverte dans le produit ;
 * - un identifiant de connexion qui n'est pas une adresse et le libellé d'un compte ou d'une connexion reçoivent un
 *   pseudonyme « Personne N », remplacé partout (question Q1 de la fiche : choix prudent en attendant) ;
 * - une seule passe de remplacement, sur le texte d'origine : une adresse l'emporte toujours sur le nom qu'elle contient.
 *
 * Limites connues : une adresse d'une forme inhabituelle (sans point dans le domaine, comme `x@localhost`) n'est
 * remplacée que si elle est enregistrée ; une adresse encodée (`%40`, `&amp;`) dans un texte libre n'est reconnue que
 * pour les adresses enregistrées (forme d'URL et forme JSON) ; le nom de session d'un chemin local (`C:\Users\<nom>\…`)
 * et un nom venu d'un outil relié rangé dans un champ de texte restent tels quels ; un nom de personne qui n'est ni un compte ni relevé dans une position dédiée
 * (par exemple cité uniquement dans un texte libre sous une orthographe inconnue de l'espace) n'est
 * pas traçable et reste tel quel ; la correspondance est sensible à la casse enregistrée ; deux
 * comptes portant le même nom partagent le pseudonyme de ce nom.
 */
import { UUID_PATTERN } from '../../../core/domain/ids';
import { maskText, NO_KNOWN_DATA } from '../../../core/providers/anonymize';
import type { FieldValue, HistoryEvent, Item, Link, MethodVersionRecord, Project, Proposal } from '../../../core/contracts/entities';
import { quoteIdent } from '../../db/sqlite';
import type { WorkspaceSession } from '../../workspace/session';

export interface ExportAnonymizer {
  /** Nombre de numéros attribués (autres comptes, noms orphelins, identifiants de connexion, libellés, adresses sans personne connue). */
  readonly persons: number;
  /** Remplace les valeurs connues dans un texte (sous-chaînes délimitées, casse conservée). */
  text(value: string): string;
  /** Applique le pseudonymage en profondeur : objets (clés inchangées), listes, textes. */
  deep<T>(value: T): T;
}

/** Forme des tables ligne à ligne telles que produites par `exportData` (écart EC-28). */
interface TableDumpLike {
  name: string;
  columns: string[];
  rows: Record<string, unknown>[];
}

/** Colonnes « nom d'une personne » quelle que soit la table (rédaction, décision, application…). */
export const PERSON_NAME_COLUMNS: ReadonlySet<string> = new Set([
  'actor_name',
  'account_name',
  'by_name',
  'author',
  'created_by',
  'updated_by',
  'decided_by',
  'archived_by',
  'reverted_by',
  'captured_by',
  'added_by',
  'started_by',
  'installed_by',
  'granted_by',
  'revoked_by',
  'deleted_by',
  'audio_deleted_by',
  'retired_by',
  'published_by_name',
  'by',
  'set_by',
  'enabled_by',
  'requested_by',
  'removed_by',
]);

/**
 * Colonnes « nom d'une personne » propres à une table (le nom y désigne une personne — pas un rôle,
 * un modèle ou une extension). `meeting_participants` : participants, comptes ou extérieurs.
 */
export const PERSON_NAME_TABLE_COLUMNS: Readonly<Record<string, ReadonlySet<string>>> = {
  meeting_participants: new Set(['name']),
  // Compte Microsoft 365 d'une personne : son nom. Son adresse, son libellé et ses destinataires ont leurs propres listes plus bas.
  connector_m365_accounts: new Set(['display_name']),
  // CAL-c : personne sans compte des jours de travail (nom libre ; les personnes à compte n'ont pas de nom propre, vu par le compte).
  workcal_people: new Set(['name']),
  // CAL-i (Demande I3) : copie des jours portés par un prêt, une ligne par personne nommée (nom seul ; `data` ne porte que des dates).
  workcal_project_copies: new Set(['name']),
  // RES-PERS (relance 1, B1) : liste des personnes — nom d'une personne (souvent sans compte, citée dans aucun élément), ses autres écritures,
  // et qui a confirmé une fusion. `people.account_id` est déjà reconnu comme identifiant de compte (`PERSON_ID_COLUMN`).
  people: new Set(['name']),
  people_aliases: new Set(['alias', 'confirmed_by']),
  // RES-PERS2 : refus mémorisés (« deux personnes différentes ») — les deux noms de la paire (souvent cités dans aucun élément) et qui a décidé.
  people_distinct: new Set(['name_a', 'name_b', 'decided_by']),
};

/** Colonnes « identifiant d'un compte » : la valeur est un identifiant, pas un nom. */
export const PERSON_ID_COLUMN = /(^|_)(account_id|profile_id|actor_id|account_key|granted_by_id)$|^published_by$/;

/**
 * Colonnes « identifiant d'un compte » propres à une table, que le motif général ne reconnaît pas. `owner_id` : le compte
 * Project OS qui a relié un compte Microsoft 365 — relevé même si ce compte a été retiré de l'annuaire.
 */
export const PERSON_ID_TABLE_COLUMNS: Readonly<Record<string, ReadonlySet<string>>> = {
  connector_m365_accounts: new Set(['owner_id']),
};

/** Colonnes « adresse ou identifiant de connexion » : une adresse devient une adresse fictive, un autre identifiant « Personne N ». */
export const ADDRESS_COLUMNS: Readonly<Record<string, ReadonlySet<string>>> = {
  connector_m365_accounts: new Set(['username']),
};

/**
 * Colonnes « liste JSON d'adresses » (destinataires d'un envoi) : chaque élément est relevé tel quel, quelle que soit sa
 * forme, et remplacé à sa place — la colonne reste une liste JSON d'autant d'adresses, dans le même ordre.
 */
export const ADDRESS_LIST_COLUMNS: Readonly<Record<string, ReadonlySet<string>>> = {
  connector_m365_sends: new Set(['recipients']),
  connector_mail_sends: new Set(['recipients']),
};

/**
 * Colonnes JSON qui rangent un identifiant de connexion ou une adresse : clés lues dans l'objet (jamais un secret, qui
 * reste dans le coffre du poste). Les autres clés (hôte, port, adresse du serveur) ne sont pas des données de personne.
 */
export const JSON_IDENTIFIER_COLUMNS: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  connector_connections: { remote: ['username'] },
  connector_mail_accounts: { imap: ['username'], smtp: ['username', 'from'] },
};

/** Colonnes « libellé d'un compte ou d'une connexion » (souvent un nom ou une adresse) : remplacé partout dans le document. */
export const LABEL_COLUMNS: Readonly<Record<string, ReadonlySet<string>>> = {
  connector_m365_accounts: new Set(['label']),
  connector_mail_accounts: new Set(['label']),
  connector_connections: new Set(['label']),
};

/** Domaine des adresses fictives : `.invalid` est réservé (RFC 2606), une telle adresse n'est jamais joignable. */
export const FICTITIOUS_DOMAIN = 'anonyme.invalid';
const fictitiousAddress = (n: number): string => `personne-${n}@${FICTITIOUS_DOMAIN}`;
const pseudonym = (n: number): string => `Personne ${n}`;
const numberOf = (pseudo: string): number => Number(pseudo.slice('Personne '.length));

/** Une valeur entière a la forme d'une adresse (un seul mot avec « @ ») : elle devient une adresse fictive, pas « Personne N ». */
const addressShaped = (v: string): boolean => /^\S+@\S+$/.test(v.trim());
/** Clé d'une adresse dans la table de correspondance : forme composée, sans la casse. */
const addressKey = (v: string): string => v.trim().normalize('NFC').toLowerCase();
const escapeRegExp = (v: string): string => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Lecture tolérante d'un JSON rangé en texte (une valeur illisible ne fait jamais échouer l'export). */
function parseStored(v: unknown): unknown {
  if (typeof v !== 'string') return undefined;
  try {
    return JSON.parse(v);
  } catch {
    return undefined;
  }
}

/** Tous les textes d'une valeur (objets, listes), sauf un contenu binaire en base64. */
function eachText(value: unknown, visit: (text: string) => void, key?: string): void {
  if (typeof value === 'string') {
    if (key !== 'base64') visit(value);
  } else if (Array.isArray(value)) {
    for (const v of value) eachText(v, visit);
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) eachText(v, visit, k);
  }
}

interface Span {
  start: number;
  end: number;
  to: string;
}

/**
 * Couples (colonne d'identifiant, colonne de nom) d'une même ligne : le nom est un alias du compte
 * (le nom actuel du compte peut avoir changé depuis).
 */
const ID_NAME_BINDINGS: readonly [table: string, idColumn: string, nameColumn: string][] = [
  ['meeting_participants', 'account_id', 'name'],
  ['recording_share_outbox', 'account_id', 'account_name'],
  ['ui_team_templates', 'published_by', 'published_by_name'],
  ['recordings', 'created_by_account_id', 'created_by'],
  ['recording_transcripts', 'created_by_account_id', 'created_by'],
];

/** Étiquettes qui ne sont pas des personnes (auteur des éléments fournis : le logiciel lui-même). */
const NON_PERSON_LABELS = new Set(['Project OS']);

const norm = (v: string) => v.trim().toLocaleLowerCase('fr');

const isIdentityId = (v: unknown): v is string => typeof v === 'string' && UUID_PATTERN.test(v);

function tableExists(s: WorkspaceSession, name: string): boolean {
  return !!s.db.get("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", name);
}

/** Valeurs d'un champ `person` (nom libre, possiblement plusieurs). */
function personFieldValues(v: FieldValue | undefined): string[] {
  if (typeof v === 'string') return v.trim() ? [v] : [];
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string' && x.trim() !== '');
  return [];
}

/**
 * Construit le pseudonymeur pour l'export de la session `s`, à partir des sections déjà lues
 * (méthodes pour repérer les champs `person`, projets, objets, liens, propositions, événements et
 * tables ligne à ligne).
 */
export function buildExportAnonymizer(
  s: WorkspaceSession,
  data: {
    methods: MethodVersionRecord[];
    projects: Project[];
    items: Item[];
    links: Link[];
    proposals: Proposal[];
    events: HistoryEvent[];
    tables: TableDumpLike[];
  },
): ExportAnonymizer {
  // 1. Identités connues : annuaire des acteurs, comptes d'équipe, auteurs de l'historique (alias compris).
  const identities = new Map<string, Set<string>>(); // identifiant → noms connus
  const addIdentity = (id: unknown, name?: unknown): void => {
    if (!isIdentityId(id)) return;
    if (!identities.has(id)) identities.set(id, new Set());
    if (typeof name === 'string' && name.trim()) identities.get(id)!.add(name);
  };
  for (const r of s.db.all<{ id: string; name: string }>('SELECT id, name FROM actors')) addIdentity(r.id, r.name);
  if (tableExists(s, 'access_accounts')) {
    for (const r of s.db.all<{ id: string; name: string }>('SELECT id, name FROM access_accounts')) addIdentity(r.id, r.name);
  }
  for (const r of s.db.all<{ actor_id: string | null; actor_name: string | null }>(
    'SELECT DISTINCT actor_id, actor_name FROM events WHERE actor_id IS NOT NULL',
  )) {
    addIdentity(r.actor_id, r.actor_name);
  }
  // Liaisons identifiant ↔ nom propres aux modules (alias du même compte).
  for (const [table, idColumn, nameColumn] of ID_NAME_BINDINGS) {
    if (!tableExists(s, table)) continue;
    for (const r of s.db.all<Record<string, unknown>>(`SELECT ${quoteIdent(idColumn)} AS i, ${quoteIdent(nameColumn)} AS n FROM ${quoteIdent(table)} WHERE ${quoteIdent(idColumn)} IS NOT NULL`)) {
      addIdentity(r.i, r.n);
    }
  }
  // Identifiants de compte sans ligne d'annuaire (compte retiré, copie partielle…) : colonnes d'id des tables.
  for (const t of data.tables) {
    for (const c of t.columns.filter((x) => PERSON_ID_COLUMN.test(x) || PERSON_ID_TABLE_COLUMNS[t.name]?.has(x))) {
      for (const row of t.rows) addIdentity(row[c]);
    }
  }

  // Compte exportateur : protégé — son identifiant, et toute identité portant son nom (son profil de
  // poste peut être un identifiant distinct de son compte d'équipe).
  const exporterName = norm(s.actor.name);

  // Adresses enregistrées, identifiants de connexion et libellés (SAV-ANON-COURRIELS). Une adresse est relevée telle quelle,
  // quelle que soit sa forme ; `link` désigne la valeur (nom ou identifiant) dont elle prend le numéro.
  const rowsOf = (table: string): Record<string, unknown>[] => data.tables.find((t) => t.name === table)?.rows ?? [];
  const addressLinks = new Map<string, string | null>(); // clé d'adresse → valeur liée (ou aucune)
  const lateNames = new Map<string, string | null>(); // identifiant de connexion ou libellé → valeur liée (ou aucune)
  const urlNames = new Set<string>(); // identifiants de connexion : aussi cherchés sous leur forme d'URL
  const registerAddress = (v: unknown, link: string | null = null): void => {
    if (typeof v !== 'string' || v.trim() === '') return;
    const k = addressKey(v);
    if (!addressLinks.get(k)) addressLinks.set(k, link);
  };
  const registerName = (v: unknown, link: string | null = null): void => {
    if (typeof v !== 'string' || v.trim() === '') return;
    if (addressShaped(v)) return registerAddress(v, link);
    const name = v.trim();
    if (NON_PERSON_LABELS.has(name) || isIdentityId(name) || norm(name) === exporterName) return;
    if (!lateNames.get(name)) lateNames.set(name, link);
  };
  // Compte Microsoft 365 : la ligne du compte (son identifiant, repris par ses envois), son nom et son adresse sont une seule
  // personne, sous un seul numéro. Si le nom est celui de l'exportateur, il n'est pas lié : sinon l'identité serait protégée
  // et l'adresse resterait en clair — l'identifiant et l'adresse prennent alors un numéro à eux et restent remplacés.
  for (const row of rowsOf('connector_m365_accounts')) {
    const name = typeof row.display_name === 'string' && row.display_name.trim() !== '' && norm(row.display_name) !== exporterName ? row.display_name : null;
    addIdentity(row.id, name);
    for (const c of ADDRESS_COLUMNS.connector_m365_accounts ?? []) registerName(row[c], name ?? (isIdentityId(row.id) ? row.id : null));
  }
  for (const [table, columns] of Object.entries(ADDRESS_COLUMNS)) {
    for (const row of rowsOf(table)) for (const c of columns) registerName(row[c]);
  }
  for (const [table, columns] of Object.entries(ADDRESS_LIST_COLUMNS)) {
    for (const row of rowsOf(table)) {
      for (const c of columns) {
        const list = parseStored(row[c]);
        // Une liste illisible est relevée entière : dans le doute, remplacer.
        if (!Array.isArray(list)) registerAddress(row[c]);
        else for (const address of list) registerAddress(address);
      }
    }
  }
  for (const [table, columns] of Object.entries(JSON_IDENTIFIER_COLUMNS)) {
    for (const row of rowsOf(table)) {
      for (const [c, keys] of Object.entries(columns)) {
        const stored = parseStored(row[c]);
        if (!stored || typeof stored !== 'object') continue;
        for (const k of keys) {
          const v = (stored as Record<string, unknown>)[k];
          registerName(v);
          if (typeof v === 'string' && v.trim() !== '' && !addressShaped(v)) urlNames.add(v.trim());
        }
      }
    }
  }
  for (const [table, columns] of Object.entries(LABEL_COLUMNS)) {
    for (const row of rowsOf(table)) for (const c of columns) registerName(row[c]);
  }
  const isProtected = (id: string): boolean => id === s.actor.id || [...(identities.get(id) ?? [])].some((n) => norm(n) === exporterName);

  // 2. Noms → identité (collision de nom entre deux identifiants : le plus petit identifiant gagne, choix stable).
  const canonicalByName = new Map<string, string>();
  for (const id of [...identities.keys()].sort()) {
    for (const n of identities.get(id)!) {
      const k = norm(n);
      if (!canonicalByName.has(k)) canonicalByName.set(k, id);
    }
  }

  // 3. Noms orphelins : positions de personnes sans identité connue (participants externes, saisies libres).
  const orphans = new Set<string>();
  const orphan = (v: unknown) => {
    if (typeof v !== 'string' || v.trim() === '' || NON_PERSON_LABELS.has(v) || isIdentityId(v)) return;
    if (norm(v) === exporterName || canonicalByName.has(norm(v))) return;
    orphans.add(v);
  };
  for (const t of data.tables) {
    for (const c of t.columns.filter((x) => PERSON_NAME_COLUMNS.has(x) || PERSON_NAME_TABLE_COLUMNS[t.name]?.has(x))) {
      for (const row of t.rows) orphan(row[c]);
    }
  }
  // ... et dans les sections structurées : champs `person` des méthodes et positions d'attribution.
  const definitionOf = new Map<string, MethodVersionRecord>();
  for (const m of data.methods) definitionOf.set(`${m.key}@${m.version}`, m);
  const personKeysOf = (projectId: string, typeKey: string | null): Set<string> => {
    const project = data.projects.find((p) => p.id === projectId);
    const def = project ? definitionOf.get(`${project.methodKey}@${project.methodVersion}`)?.definition : undefined;
    if (!def) return new Set();
    const fields = typeKey === null ? def.projectFields : (def.objectTypes.find((t) => t.key === typeKey)?.fields ?? []);
    return new Set(fields.filter((f) => f.type === 'person').map((f) => f.key));
  };
  for (const p of data.projects) {
    for (const k of personKeysOf(p.id, null)) for (const v of personFieldValues(p.fields[k])) orphan(v);
    orphan(p.createdBy);
    orphan(p.updatedBy);
  }
  for (const i of data.items) {
    for (const k of personKeysOf(i.projectId, i.typeKey)) for (const v of personFieldValues(i.fields[k])) orphan(v);
    orphan(i.createdBy);
    orphan(i.updatedBy);
    if (i.origin.kind === 'proposal') orphan(i.origin.validatedBy);
  }
  for (const p of data.proposals) {
    for (const k of personKeysOf(p.projectId, p.targetTypeKey)) {
      for (const v of personFieldValues(p.payload.fields[k])) orphan(v);
      for (const v of personFieldValues(p.expected?.fields?.[k])) orphan(v);
    }
    orphan(p.createdBy);
    orphan(p.decidedBy);
  }
  for (const l of data.links) orphan(l.createdBy);
  for (const e of data.events) orphan(e.actorName);
  for (const m of data.methods) {
    orphan(m.deprecation?.by);
    // SM-11 : auteur du brouillon et de la publication d'une version.
    orphan(m.createdBy);
    orphan(m.publishedBy);
  }
  // Personnes sans compte des jours de travail (intégration de CAL-c, D-157) : rapprochées d'une identité par leur forme
  // EXACTE seulement. Une variante de casse (« jean dupont » à côté du compte « Jean Dupont ») est une autre personne :
  // elle reçoit son propre pseudonyme, jamais celui du compte (sinon son nom en clair désignerait ce compte, et deux
  // personnes seraient fusionnées).
  const exactKnown = new Set([...identities.values()].flatMap((names) => [...names]));
  if (tableExists(s, 'workcal_people')) {
    for (const r of s.db.all<{ name: string }>("SELECT name FROM workcal_people WHERE account IS NULL AND id LIKE 'n:%'")) {
      if (typeof r.name === 'string' && r.name.trim() !== '' && norm(r.name) !== exporterName && !exactKnown.has(r.name)) orphans.add(r.name);
    }
  }
  // Copie des jours portés par un prêt (CAL-i, Demande I3) : même règle de forme exacte pour le nom de chaque personne de la copie
  // (chez le prêteur comme chez l'emprunteur, où ce nom peut n'être écrit nulle part ailleurs).
  if (tableExists(s, 'workcal_project_copies')) {
    for (const r of s.db.all<{ name: string }>("SELECT name FROM workcal_project_copies WHERE kind = 'person'")) {
      if (typeof r.name === 'string' && r.name.trim() !== '' && norm(r.name) !== exporterName && !exactKnown.has(r.name)) orphans.add(r.name);
    }
  }

  // Liste des personnes (RES-PERS, D-255, relecture de suivi) : même règle de forme EXACTE. « sophie roy », écriture fusionnée
  // sous le compte « Sophie Roy », n'est pas le nom de ce compte : elle reçoit son propre pseudonyme (sinon elle sortirait en clair,
  // le remplacement ne visant que la forme exacte du compte).
  if (tableExists(s, 'people')) {
    for (const r of s.db.all<{ name: string }>('SELECT name FROM people')) {
      if (typeof r.name === 'string' && r.name.trim() !== '' && norm(r.name) !== exporterName && !exactKnown.has(r.name)) orphans.add(r.name);
    }
  }
  if (tableExists(s, 'people_aliases')) {
    for (const r of s.db.all<{ alias: string; confirmed_by: string | null }>('SELECT alias, confirmed_by FROM people_aliases')) {
      for (const v of [r.alias, r.confirmed_by]) {
        if (typeof v === 'string' && v.trim() !== '' && norm(v) !== exporterName && !exactKnown.has(v)) orphans.add(v);
      }
    }
  }
  // Refus mémorisés (RES-PERS2) : même règle de forme EXACTE pour les deux noms de chaque paire et pour qui a décidé (deux écritures
  // voisines reçoivent chacune leur pseudonyme : elles ont été dites deux personnes différentes).
  if (tableExists(s, 'people_distinct')) {
    for (const r of s.db.all<{ name_a: string; name_b: string; decided_by: string | null }>('SELECT name_a, name_b, decided_by FROM people_distinct')) {
      for (const v of [r.name_a, r.name_b, r.decided_by]) {
        if (typeof v === 'string' && v.trim() !== '' && norm(v) !== exporterName && !exactKnown.has(v)) orphans.add(v);
      }
    }
  }

  // 4. Pseudonymes : comptes d'abord (identifiants triés — UUID v7 ≈ chronologique), puis orphelins (nom trié).
  const pseudoByIdentity = new Map<string, string>();
  let next = 1;
  for (const id of [...identities.keys()].filter((x) => !isProtected(x)).sort()) pseudoByIdentity.set(id, pseudonym(next++));
  const pseudoByOrphan = new Map<string, string>();
  for (const name of [...orphans].sort((a, b) => a.localeCompare(b, 'fr'))) pseudoByOrphan.set(name, pseudonym(next++));

  // 5. Paires valeur → pseudonyme : identifiants, noms connus et orphelins ; un nom partagé par deux
  // comptes rend le pseudonyme du plus petit identifiant (choix stable).
  const replacements = new Map<string, string>();
  const put = (value: string, pseudo: string) => {
    if (!replacements.has(value)) replacements.set(value, pseudo);
  };
  for (const id of [...identities.keys()].sort()) {
    const pseudo = pseudoByIdentity.get(id);
    if (!pseudo) continue; // identité du compte exportateur : inchangée
    put(id, pseudo);
    for (const n of [...identities.get(id)!].sort()) put(n, pseudo);
  }
  for (const [name, pseudo] of [...pseudoByOrphan.entries()].sort(([a], [b]) => a.localeCompare(b))) put(name, pseudo);

  // CAL-c, relance 1 (D-156) : l'identifiant `n:<empreinte>` d'une personne sans compte (jours de travail) se calcule depuis son nom ; il reçoit
  // le pseudonyme de ce nom, donc le même dans `workcal_people`, `workcal_person_days`/`_rhythms` (`person`, `id`) et `events.entity_id`.
  if (tableExists(s, 'workcal_people')) {
    for (const r of s.db.all<{ id: string; name: string }>("SELECT id, name FROM workcal_people WHERE account IS NULL AND id LIKE 'n:%'")) {
      // Le pseudonyme réellement appliqué au nom exact (jamais une correspondance en minuscules, intégration de CAL-c, D-157).
      const pseudo = replacements.get(r.name);
      if (pseudo) put(r.id, pseudo);
    }
  }

  // Identifiants de connexion et libellés (SAV-ANON-COURRIELS) : numérotés **après** les comptes et les noms — les numéros
  // d'un espace sans compte de courriel ni connexion ne bougent pas. Une valeur déjà connue garde son pseudonyme ; une
  // valeur liée prend celui de sa personne.
  for (const name of [...lateNames.keys()].sort((a, b) => a.localeCompare(b, 'fr'))) {
    if (replacements.has(name)) continue;
    const link = lateNames.get(name);
    put(name, (link ? replacements.get(link) : undefined) ?? pseudonym(next++));
  }
  // Forme d'URL d'un identifiant de connexion (chemin de l'adresse d'un fichier distant).
  for (const name of urlNames) {
    const pseudo = replacements.get(name);
    if (pseudo && encodeURIComponent(name) !== name) put(encodeURIComponent(name), encodeURIComponent(pseudo));
  }

  // Adresses : même table de correspondance, clé sans la casse. Liée à une personne connue (nom du même compte, ou compte
  // dont le nom est cette adresse) : le numéro de cette personne ; sinon un numéro propre, à la suite.
  const pseudoByFoldedName = new Map<string, string>();
  for (const [value, pseudo] of replacements) if (!pseudoByFoldedName.has(addressKey(value))) pseudoByFoldedName.set(addressKey(value), pseudo);
  const addresses = new Map<string, string>(); // forme cherchée (minuscules) → texte remplaçant
  const addressOf = (key: string): string => {
    let to = addresses.get(key);
    if (to === undefined) {
      to = fictitiousAddress(next++);
      addresses.set(key, to);
    }
    return to;
  };
  for (const key of [...addressLinks.keys()].sort()) {
    const link = addressLinks.get(key);
    const known = (link ? replacements.get(link) : undefined) ?? pseudoByFoldedName.get(key);
    const to = known && /^Personne \d+$/.test(known) ? fictitiousAddress(numberOf(known)) : addressOf(key);
    addresses.set(key, to);
    // Formes rangées : dans une adresse d'URL (`%40`) et dans un texte JSON (guillemet ou barre oblique échappés).
    const inUrl = encodeURIComponent(key).toLowerCase();
    if (inUrl !== key) addresses.set(inUrl, encodeURIComponent(to));
    const inJson = JSON.stringify(key).slice(1, -1);
    if (inJson !== key) addresses.set(inJson, to);
  }
  // Adresses enregistrées : cherchées partout sans la casse, la plus longue d'abord, sans borne de mot (dans le doute, remplacer).
  const addressPattern =
    addresses.size === 0
      ? null
      : new RegExp(
          [...addresses.keys()]
            .sort((a, b) => b.length - a.length || a.localeCompare(b))
            .map(escapeRegExp)
            .join('|'),
          'giu',
        );
  // Adresses découvertes dans un texte : règle d'IA-ANON (`maskText`), jamais un motif recopié. Seuls les textes qui portent
  // « @ » sont lus (une adresse en porte toujours une) ; écritures exactes des découvertes, gardées par texte.
  const discoveredIn = new Map<string, readonly string[]>();
  const discover = (composed: string): readonly string[] => {
    let found = discoveredIn.get(composed);
    if (!found) {
      found = [...new Set(maskText(composed, NO_KNOWN_DATA).spans.map((x) => x.original).filter((x) => x.includes('@')))];
      discoveredIn.set(composed, found);
    }
    return found;
  };
  /** Adresses d'un texte en forme composée : enregistrées (sans la casse) et découvertes, avec leur remplaçante. */
  const addressSpans = (value: string): Span[] => {
    const spans: Span[] = [];
    const add = (start: number, written: string) => spans.push({ start, end: start + written.length, to: addressOf(written.toLowerCase()) });
    if (addressPattern) for (const m of value.matchAll(addressPattern)) add(m.index, m[0]);
    if (value.includes('@')) {
      for (const written of discover(value)) {
        for (let i = value.indexOf(written); i !== -1; i = value.indexOf(written, i + written.length)) add(i, written);
      }
    }
    return spans;
  };
  /** Portées retenues : la plus à gauche d'abord, puis la plus longue ; une portée contenue dans une autre est écartée. */
  const kept = (spans: Span[]): Span[] => {
    const out: Span[] = [];
    let at = 0;
    for (const span of spans.sort((a, b) => a.start - b.start || b.end - a.end)) {
      if (span.end <= at) continue;
      out.push(span);
      at = span.end;
    }
    return out;
  };
  // Numéros des adresses découvertes fixés d'avance, par ordre de clé : ils ne dépendent pas de l'ordre de lecture du document.
  // (Une adresse d'un texte hors de ces sections — nom de l'espace, chemin d'un fichier — reçoit son numéro à la lecture.)
  {
    const fresh = new Set<string>();
    const scan = (raw: string): void => {
      if (!raw.includes('@')) return;
      const value = raw.normalize('NFC');
      const spans: Span[] = [];
      for (const written of discover(value)) {
        for (let i = value.indexOf(written); i !== -1; i = value.indexOf(written, i + written.length)) spans.push({ start: i, end: i + written.length, to: written.toLowerCase() });
      }
      if (addressPattern) for (const m of value.matchAll(addressPattern)) spans.push({ start: m.index, end: m.index + m[0].length, to: '' });
      for (const span of kept(spans)) if (span.to !== '' && !addresses.has(span.to)) fresh.add(span.to);
    };
    eachText(data, scan);
    for (const key of [...fresh].sort()) addressOf(key);
  }

  const pattern =
    replacements.size === 0
      ? null
      : new RegExp(
          `(?<![\\p{L}\\p{N}_'’\\-])(?:${[...replacements.keys()]
            .sort((a, b) => b.length - a.length || a.localeCompare(b))
            .map(escapeRegExp)
            .join('|')})(?![\\p{L}\\p{N}_'’\\-])`,
          'gu',
        );
  // Une seule passe, sur le texte d'origine : adresses et noms relevés ensemble, puis un seul remplacement. Une adresse
  // l'emporte sur le nom qu'elle contient (« Bernard.Martin@ville.fr » ne devient jamais « Personne N.Martin@ville.fr ») ;
  // un nom qui déborde d'une adresse est remplacé lui aussi. Un texte qui porte « @ » est lu en forme composée.
  const text = (raw: string): string => {
    const value = raw.includes('@') ? raw.normalize('NFC') : raw;
    const spans = addressSpans(value);
    if (pattern) {
      for (const m of value.matchAll(pattern)) {
        const to = replacements.get(m[0]);
        if (to !== undefined) spans.push({ start: m.index, end: m.index + m[0].length, to });
      }
    }
    if (spans.length === 0) return raw;
    let out = '';
    let at = 0;
    for (const span of kept(spans)) {
      out += value.slice(Math.min(at, span.start), span.start) + span.to;
      at = span.end;
    }
    return out + value.slice(at);
  };
  const deep = <T,>(value: T, key?: string): T => {
    if (typeof value === 'string') return (key === 'base64' ? value : text(value)) as T;
    if (Array.isArray(value)) return value.map((v) => deep(v)) as T;
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, deep(v, k)])) as T;
    }
    return value;
  };
  return {
    get persons() {
      return next - 1;
    },
    text,
    deep,
  };
}
