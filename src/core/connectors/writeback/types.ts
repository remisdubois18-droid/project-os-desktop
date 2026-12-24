/**
 * Renvoi vers l'outil (D-589, UC-39) — contrat d'un adaptateur d'écriture, cœur pur (aucun réseau, aucune base).
 *
 * La lecture d'une source reste en lecture seule et l'outil y reste maître (`descriptor.ts` refuse toujours `write`). Le renvoi
 * est une opération **distincte**, sur les enregistrements déjà reliés : l'adaptateur dit, pour un outil, comment relire un
 * enregistrement seul, quelles colonnes s'écrivent, quelles requêtes les écrivent et ce que l'outil refuse. Les colonnes portent
 * les libellés du descripteur de lecture, qui convertit l'enregistrement relu : une valeur écrite est relue par la même voie.
 * Le service (`backend/modules/connectors/writeback`) exécute ces requêtes, compare, demande l'accord et tient la trace.
 */

/** Genre d'une colonne inscriptible. `login` : identifiant de compte lu tel quel dans l'outil, jamais une personne devinée. */
export type WriteKind = 'text' | 'longtext' | 'date' | 'status' | 'labels' | 'login';
export interface WriteColumn {
  column: string;
  kind: WriteKind;
}

/** Requête relative à l'adresse de base de la connexion ; jamais de secret, jamais d'adresse rendue par l'outil. */
export interface ToolRequest {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH';
  /** Segments du chemin, encodés un à un par `requestUrl`. */
  path: string[];
  query?: Record<string, string>;
  body?: unknown;
  /** Défaut : `application/json`. */
  contentType?: string;
}

export interface AdapterContext {
  params: Record<string, string>;
  filters: Record<string, string>;
}

/** Changement d'une colonne : texte voulu (`''` : vider), texte relu, éléments d'une liste, référence du statut choisi. */
export interface ColumnChange {
  column: string;
  kind: WriteKind;
  text: string;
  before: string;
  ref: string | null;
}

export interface WriteStep {
  request: ToolRequest;
  columns: string[];
}
export interface WritePlan {
  steps: WriteStep[];
  refused: { column: string; reason: string }[];
}

/** Statut offert par l'outil : `value` est le texte que lit la colonne, `ref` ce que l'écriture envoie. */
export interface ToolStatus {
  value: string;
  label: string;
  ref: string;
}
/** Choix exigé par l'outil pour créer un enregistrement (type, projet, liste). */
export interface CreateField {
  key: string;
  label: string;
  options: { value: string; label: string }[];
  /** Inutile quand le statut renvoyé le donne déjà (liste d'une carte Trello). */
  unlessStatus?: true;
}
export interface ToolOptions {
  statuses: ToolStatus[];
  create: CreateField[];
  /** L'outil a plus de choix que la page lue. */
  cut: boolean;
}

export interface WritebackAdapter {
  /** Nom de l'outil, à l'écran. */
  tool: string;
  /** Descripteurs de lecture servis. */
  descriptors: readonly string[];
  /** Forme d'un identifiant distant ; tout autre est refusé avant une requête. */
  id: RegExp;
  columns: readonly WriteColumn[];
  /** Colonnes lues que l'outil ne laisse pas écrire sans deviner, avec le motif montré. */
  notOffered: Readonly<Record<string, string>>;
  /** Droits demandés au jeton, en une phrase. */
  rights: string;
  /** Protection contre un changement concurrent, en une phrase. */
  guard: string;
  /** Pause entre deux écritures, en millisecondes. */
  pauseMs?: number;
  read(ctx: AdapterContext, id: string): ToolRequest;
  /** Enregistrement tel que le lit le descripteur, à partir de la réponse à `read` ou à une création. */
  record(body: unknown): unknown;
  revision(raw: unknown): string | null;
  optionRequests(ctx: AdapterContext): ToolRequest[];
  parseOptions(bodies: unknown[]): ToolOptions;
  /** Lecture de plus nécessaire à ces changements (transitions offertes par un ticket Jira). */
  before?(ctx: AdapterContext, id: string, changes: readonly ColumnChange[]): ToolRequest | null;
  update(ctx: AdapterContext, id: string, raw: unknown, changes: readonly ColumnChange[], extra: unknown): WritePlan;
  /** Création : colonnes portées par la première requête ; le reste passe ensuite par `update`. */
  create(ctx: AdapterContext, changes: readonly ColumnChange[], choices: Readonly<Record<string, string>>): WriteStep;
}

/* ------------------------------------------------------------------------------------------ Aides */

export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export const asList = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isRecord) : []);
export const at = (v: unknown, key: string): unknown => (isRecord(v) && Object.prototype.hasOwnProperty.call(v, key) ? v[key] : undefined);
export const textOf = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');

/** Éléments d'une colonne de liste (« a; b »), sans vide ni doublon. */
export function labelsOf(text: string): string[] {
  return [...new Set(text.split(';').map((s) => s.trim()).filter((s) => s !== ''))];
}
/** Mêmes étiquettes, dans n'importe quel ordre (l'outil les range à sa façon). */
export function sameLabels(a: string, b: string): boolean {
  const key = (t: string) => JSON.stringify(labelsOf(t).sort());
  return key(a) === key(b);
}

export const changeOf = (changes: readonly ColumnChange[], column: string): ColumnChange | undefined => changes.find((c) => c.column === column);

/** Champs `{ nom de l'outil: valeur }` des colonnes présentes dans les changements. */
export function fieldsOf(changes: readonly ColumnChange[], map: Readonly<Record<string, (c: ColumnChange) => Record<string, unknown>>>): { fields: Record<string, unknown>; columns: string[] } {
  const fields: Record<string, unknown> = {};
  const columns: string[] = [];
  for (const c of changes) {
    const make = map[c.column];
    if (!make) continue;
    Object.assign(fields, make(c));
    columns.push(c.column);
  }
  return { fields, columns };
}

/** Une seule requête pour toutes les colonnes ; aucune colonne, aucune requête. */
export const single = (request: ToolRequest, columns: string[]): WritePlan => ({ steps: columns.length ? [{ request, columns }] : [], refused: [] });

/**
 * Adresse d'une requête, sous l'adresse de base : chaque segment est encodé ; un segment vide, « . » ou « .. » est refusé (`null`).
 * L'échange contrôle de nouveau l'origine et le chemin (`allowedUrl`).
 */
export function requestUrl(base: string, r: ToolRequest): string | null {
  if (r.path.some((s) => s === '' || s === '.' || s === '..')) return null;
  const root = base.trim();
  const url = new URL(r.path.map(encodeURIComponent).join('/'), root.endsWith('/') ? root : `${root}/`);
  for (const [k, v] of Object.entries(r.query ?? {})) url.searchParams.set(k, v);
  return url.toString();
}
