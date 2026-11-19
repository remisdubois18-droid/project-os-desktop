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
 * Limites connues : un nom de personne qui n'est ni un compte ni relevé dans une position dédiée
 * (par exemple cité uniquement dans un texte libre sous une orthographe inconnue de l'espace) n'est
 * pas traçable et reste tel quel ; la correspondance est sensible à la casse enregistrée ; deux
 * comptes portant le même nom partagent le pseudonyme de ce nom.
 */
import { UUID_PATTERN } from '../../../core/domain/ids';
import type { FieldValue, HistoryEvent, Item, Link, MethodVersionRecord, Project, Proposal } from '../../../core/contracts/entities';
import { quoteIdent } from '../../db/sqlite';
import type { WorkspaceSession } from '../../workspace/session';

export interface ExportAnonymizer {
  /** Nombre de pseudonymes attribués (autres comptes + noms orphelins). */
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
const PERSON_NAME_COLUMNS = new Set([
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
 * un modèle ou une extension). `meeting_participants` : participants, comptes ou extérieurs ;
 * `connector_mail_accounts` : libellés de boîtes (souvent une adresse ou un nom de personne).
 */
const PERSON_NAME_TABLE_COLUMNS: Record<string, ReadonlySet<string>> = {
  meeting_participants: new Set(['name']),
  connector_mail_accounts: new Set(['name']),
  // CONN-M365-2 (demande M365-D8) : compte Microsoft 365 d'une personne — son adresse, son nom et le libellé du compte (souvent un
  // nom) ; destinataires d'un envoi (liste JSON d'adresses, relevée telle quelle : la liste entière reçoit un pseudonyme).
  connector_m365_accounts: new Set(['username', 'display_name', 'label']),
  connector_m365_sends: new Set(['recipients']),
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
const PERSON_ID_COLUMN = /(^|_)(account_id|profile_id|actor_id|account_key|granted_by_id)$|^published_by$/;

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
    for (const c of t.columns.filter((x) => PERSON_ID_COLUMN.test(x))) {
      for (const row of t.rows) addIdentity(row[c]);
    }
  }

  // Compte exportateur : protégé — son identifiant, et toute identité portant son nom (son profil de
  // poste peut être un identifiant distinct de son compte d'équipe).
  const exporterName = norm(s.actor.name);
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
  for (const id of [...identities.keys()].filter((x) => !isProtected(x)).sort()) pseudoByIdentity.set(id, `Personne ${next++}`);
  const pseudoByOrphan = new Map<string, string>();
  for (const name of [...orphans].sort((a, b) => a.localeCompare(b, 'fr'))) pseudoByOrphan.set(name, `Personne ${next++}`);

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

  const pattern =
    replacements.size === 0
      ? null
      : new RegExp(
          `(?<![\\p{L}\\p{N}_'’\\-])(?:${[...replacements.keys()]
            .sort((a, b) => b.length - a.length || a.localeCompare(b))
            .map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
            .join('|')})(?![\\p{L}\\p{N}_'’\\-])`,
          'gu',
        );
  const text = (value: string): string => (pattern ? value.replace(pattern, (m) => replacements.get(m) ?? m) : value);
  const deep = <T,>(value: T, key?: string): T => {
    if (typeof value === 'string') return (key === 'base64' ? value : text(value)) as T;
    if (Array.isArray(value)) return value.map((v) => deep(v)) as T;
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, deep(v, k)])) as T;
    }
    return value;
  };
  return { persons: pseudoByIdentity.size + pseudoByOrphan.size, text, deep };
}
