/**
 * Du registre aux tables (D-532). L'état montré ne dépend que de l'ensemble des lots **acceptés** : une ligne se recalcule depuis toutes ses écritures, et ce que
 * la base ne peut pas montrer tel quel se règle de la même façon sur chaque ordinateur :
 * - fiche ou parent absent : la ligne attend sans se montrer, ou perd la référence, et revient avec lui ;
 * - deux lignes pour la même valeur unique : la plus ancienne garde la sienne, l'autre en montre une dérivée, jamais envoyée comme une saisie ;
 * - deux versions pour le même numéro : toutes celles du document se numérotent dans l'ordre où elles ont été écrites ;
 * - boucle de parents ou de dépendances : le lien le plus récent est mis de côté.
 * Tout ce qui est ainsi mis de côté est réexaminé à chaque passage. Une contrainte de la base ne refuse jamais un lot.
 */
import type { ChangeNotice, EntityKind } from '../../../../core/contracts/entities';
import { jsonEqual } from '../../../../core/domain/canonical';
import { scrubPurgedJson, type PurgedEventData } from '../../../../core/trash';
import { newId } from '../../../../core/domain/ids';
import { rowWithoutProjects } from '../../../../core/portfolio/shared-rows';
import type { TrashPort } from '../../../../core/trash/port';
import { quoteIdent as q, SqliteDb, type Db } from '../../../db/sqlite';
import { extendEventChain, fitsChain, forgetChainCheck, lastEventSeq, rebuildEventChain } from '../../../workspace/event-chain';
import { ADMINS, erasedProjects } from './admin-scope';
import { isErased, type Capture } from './capture';
import type { Catalog, ExchangedTable, Row, UniqueRule, Value } from './catalog';
import { foldRow, type RowView } from './fold';
import { homeOf, isForeign } from './ownership';
import { beforeWriting, CITED, isCardTable } from './people-cards';
import { keyOf, keyText, keyValues, type Register } from './register';
import { isToken, oldest, Purged, UUIDS } from './purged';
import { erasuresOf } from './time-scope';
import { keepApart } from './visa-periods';
import { isReadable, readableKeys, withoutUnreadable } from './sound';

export interface Place {
  scope: string;
  table: string;
  key: string;
}
/** `isMadeHere` : aucun autre ordinateur n'a créé cette ligne. */
type Received = (table: string, row: Row, isMadeHere: () => boolean) => void;
type Reason = 'taken' | 'parent' | 'reference' | 'number' | 'text' | 'twin' | 'cycle' | 'invalid';

interface Entry {
  table: ExchangedTable;
  scope: string;
  key: string;
  view: RowView;
  /** Ce que disent les écritures ; `null` : rien à montrer, et rien à attendre. */
  want: Row | null;
  /** `want` sans les écritures illisibles, s'il y en a. */
  readable: Row | null;
  /** Colonnes découpées déjà relues (`readableKeys`). */
  kept: Map<string, string | null>;
  /** Cases calculées par la méthode (`fields/clé`), et la colonne avec leurs valeurs du moment. */
  computed?: { names: ReadonlySet<string>; text: string };
  /** Ce que la base montre ; `null` : la ligne est cachée ou absente. */
  show: Row | null;
  aside: { reason: Reason; by: string | null } | null;
}

/** Premier numéro d'attente, le temps d'un échange : hors de ce qu'un lot peut contenir (`check.ts`), et tiré au hasard pour un texte qui l'imiterait. */
const parking = (): number => 8e15 + Math.floor(Math.random() * 1e15);
const MAX_PASSES = 50;

/** Lecture des champs selon une version de méthode. `typeKey` `null` : les champs du projet lui-même. */
export interface FieldReader {
  /** Champs qu'elle ne sait pas lire ; `null` : elle n'a pas ce type. */
  unknown: (typeKey: string, values: Record<string, unknown>) => readonly string[] | null;
  /** Champs que la méthode calcule, et les valeurs avec ces champs recalculés. */
  computed: (typeKey: string | null, values: Record<string, unknown>, title: string) => { names: readonly string[]; values: Record<string, unknown> };
}
export type ReadFields = (method: { key: string; version: string }) => FieldReader;
export const NO_METHOD: FieldReader = { unknown: () => [], computed: (_type, values) => ({ names: [], values }) };

export class Arranger {
  private checker: SqliteDb | null = null;
  /** Références de toute la base vers une table de l'équipe : une ligne encore citée ici ne se retire pas. */
  private readonly citing = new Map<string, { table: string; from: string; to: string }[]>();

  constructor(
    private readonly db: Db,
    private readonly catalog: Catalog,
    private readonly register: Register,
    private readonly capture: Capture,
    private readonly trash: () => TrashPort,
    private readonly notify: (notice: ChangeNotice) => void,
    private readonly mine: () => string | null,
    private readonly readFields: ReadFields,
    /** Une ligne de l'équipe vient d'être écrite, ou change de projet ou de contenu. */
    private readonly received: Received = () => undefined,
  ) {}

  dispose(): void {
    this.checker?.close();
    this.checker = null;
  }

  private pass(everything: boolean): Pass {
    return new Pass(this.db, this.catalog, this.register, this.trash, this.notify, this.mine, everything, (t, row) => this.isValid(t, row), (t, row) => this.isCited(t, row), this.readFields, this.received);
  }

  /** Ce que l'équipe montre d'une portée, sans rien écrire. */
  shown(scope: string): { table: ExchangedTable; key: string; row: Row }[] {
    return this.pass(false).peek(scope);
  }

  /** Dit d'une ligne mise de côté ici ce qu'un ordinateur qui la montre y lit (D-1360). À reprendre dès que la base a pu changer. */
  teller(): (table: ExchangedTable, scope: string, key: string) => Row | null {
    const pass = this.pass(false);
    return (table, scope, key) => pass.said(table, scope, key);
  }

  /**
   * Remet en accord les lignes données, et toutes celles que cela touche. À appeler dans une transaction, relevé vidé. `everything` : avec tout ce qui
   * est mis de côté ; faux : avec ce qui peut en changer (`widen`).
   */
  settle(places: Iterable<Place>, everything = true): void {
    const pass = this.pass(everything);
    let next = [...places];
    const chained = lastEventSeq(this.db);
    try {
      for (let n = 0; ; n++) {
        if (n > MAX_PASSES) throw new Error('La réunion des changements ne se stabilise pas.');
        const deferred = pass.run(next);
        // Ce que la base ou un module a changé de lui-même en passant : réexaminé aussi.
        next = this.capture.drain().filter((t) => !pass.wrote(t)).flatMap((t) => {
          const table = this.catalog.byName.get(t.table)!;
          const scope = homeOf(this.db, this.register, table, t.key, this.capture.read(table, t.key));
          return scope === null ? [] : [{ ...t, scope }];
        });
        next.unshift(...deferred);
        if (next.length === 0) break;
      }
      // Protections encore levées : elles l'ont été pour retirer la ligne.
      if (pass.eventsRemoved.length + pass.eventsRewritten.length > 0) rebuildEventChain(this.db, pass.eventsRemoved, pass.eventsRewritten);
    } finally {
      pass.end();
    }
    extendEventChain(this.db, chained);
  }

  /** Règles de la table elle-même (`CHECK`, `NOT NULL`, JSON), essayées à part, et sens de ses valeurs : le verdict est le même sur chaque ordinateur. */
  private isValid(table: ExchangedTable, row: Row): boolean {
    const db = (this.checker ??= this.openChecker());
    try {
      insertRow(db, table.name, row);
      db.run(`DELETE FROM ${q(table.name)}`);
      return isReadable(table, row);
    } catch (e) {
      if (String((e as { code?: unknown }).code).startsWith('SQLITE_CONSTRAINT')) return false;
      throw e;
    }
  }

  private openChecker(): SqliteDb {
    const db = new SqliteDb(':memory:');
    db.exec('PRAGMA foreign_keys = OFF');
    const rows = this.db.all<{ name: string; type: string; tbl_name: string; sql: string }>("SELECT name, type, tbl_name, sql FROM sqlite_master WHERE type IN ('table', 'trigger') AND sql IS NOT NULL ORDER BY type");
    for (const r of rows) if (this.catalog.byName.has(r.tbl_name) && (r.type === 'table' || /_json_guard_insert$/.test(r.name))) db.exec(r.sql);
    return db;
  }

  /** Un modèle choisi pour un livrable ne retient pas ce modèle : ce choix s'échange aussi, et se règle après lui. */
  private isCited(table: ExchangedTable, row: Row): boolean {
    let refs = this.citing.get(table.name);
    if (!refs) {
      refs = this.db.all<{ table: string; from: string; to: string | null }>(
        `SELECT m.name AS "table", f."from", f."to" FROM sqlite_master m JOIN pragma_foreign_key_list(m.name) f WHERE m.type = 'table' AND f."table" = ? AND m.name <> 'document_template_links'`,
        table.name,
      ).map((r) => ({ table: r.table, from: r.from, to: r.to ?? table.key[0]! }));
      this.citing.set(table.name, refs);
    }
    return refs.some((r) => this.db.get(`SELECT 1 AS x FROM ${q(r.table)} WHERE ${q(r.from)} = ? LIMIT 1`, row[r.to]) !== undefined);
  }
}

export function insertRow(db: Db, table: string, row: Row): void {
  const columns = Object.keys(row);
  db.run(`INSERT INTO ${q(table)} (${columns.map(q).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`, ...columns.map((c) => row[c]));
}

/** Un passage : tables parentes d'abord ; chaque table est réglée puis écrite avant la suivante. */
class Pass {
  private readonly todo = new Map<string, Map<string, string>>();
  private readonly written = new Set<string>();
  private readonly told = new Set<string>();
  /** Méthode de chaque projet, le temps d'un passage : projets et méthodes sont écrits avant les fiches. */
  private readonly readers = new Map<string, FieldReader>();
  private readonly erasedScopes = new Map<string, boolean>();
  private readonly projects: Map<string, string | null>;
  private readonly purged = new Map<string, Purged>();
  /** Lignes de ce poste qui tiennent à un autre projet : jamais touchées. */
  private readonly foreign = new Map<string, boolean>();
  private readonly taken: { table: ExchangedTable; scope: string; key: string }[] = [];
  /** Lignes d'une autre portée sous un identifiant déjà en jeu : au passage suivant. */
  private deferred: Place[] = [];
  /** Lignes du Journal retirées, leur lot refusé après coup. */
  readonly eventsRemoved: { seq: number; data: Value }[] = [];
  readonly eventsRewritten: number[] = [];
  private restore: (() => void) | null = null;
  private started = false;

  constructor(
    private readonly db: Db,
    private readonly catalog: Catalog,
    private readonly register: Register,
    private readonly trash: () => TrashPort,
    private readonly notify: (notice: ChangeNotice) => void,
    private readonly mine: () => string | null,
    private readonly everything: boolean,
    private readonly isValid: (table: ExchangedTable, row: Row) => boolean,
    private readonly isCited: (table: ExchangedTable, row: Row) => boolean,
    private readonly readFields: ReadFields,
    private readonly received: Received,
  ) {
    this.projects = new Map(register.scopes().map((s) => [s.key, s.project]));
  }

  wrote(at: { table: string; key: string }): boolean {
    return this.written.has(`${at.table} ${at.key}`);
  }
  end(): void {
    this.restore?.();
    this.restore = null;
  }

  /** Rend les lignes à reprendre au passage suivant. */
  run(places: Iterable<Place>): Place[] {
    const first = !this.started;
    for (const d of this.deferred) this.foreign.delete(`${d.scope} ${d.table} ${d.key}`);
    // Une ligne de temps dit elle-même son projet : la vraie, écrite au passage d'avant, change la réponse pour qui tenait la case à tort.
    for (const id of [...this.foreign.keys()]) if (id.startsWith('time.')) this.foreign.delete(id);
    this.deferred = [];
    this.readers.clear();
    this.todo.clear();
    this.written.clear();
    if (!this.started) {
      this.db.exec('PRAGMA defer_foreign_keys = ON');
      this.started = true;
    }
    for (const p of places) this.add(p.table, p.key, p.scope);
    const asked = this.deferred.length;
    // Un identifiant ou un code pris par un autre projet, une version de méthode gardée pour un projet d'ici : ce qui les libère ne passe pas toujours
    // par les lots, et un projet effacé n'entre pas dans le calcul.
    const always = this.everything ? '' : " WHERE reason = 'taken' OR tbl IN ('method_versions', 'projects')";
    for (const a of this.db.all<{ scope: string; tbl: string; key: string }>(`SELECT scope, tbl, key FROM team_aside${always}`)) this.add(a.tbl, a.key, a.scope);
    // Déjà réexaminées au premier passage : elles ne se renvoient pas l'une l'autre sans fin.
    if (!first) this.deferred.length = asked;
    for (const { table, scope, key } of this.taken.splice(0)) this.note(table, new Map([[key, { ...this.entryOf(table, scope, key), aside: { reason: 'taken', by: null } }]]));
    for (const table of this.catalog.tables) if (this.todo.has(table.name)) this.runTable(table);
    return this.deferred;
  }

  /** Ce que cette portée montrerait. Le calcul peut faire entrer une ligne d'une autre portée : elle n'en est pas. */
  peek(scope: string): { table: ExchangedTable; key: string; row: Row }[] {
    for (const r of this.db.all<{ tbl: string; key: string }>('SELECT DISTINCT tbl, key FROM team_rows WHERE scope = ?', scope)) this.add(r.tbl, r.key, scope);
    return this.catalog.tables.flatMap((table) => (this.todo.has(table.name) ? [...this.evaluate(table).values()].flatMap((e) => (e.show && e.scope === scope ? [{ table, key: e.key, row: e.show }] : [])) : []));
  }

  /** Ce que dit la ligne, avec ses valeurs calculées ; ce que l'application n'en sait pas lire y reste. */
  said(table: ExchangedTable, scope: string, key: string): Row | null {
    const e = this.entryOf(table, scope, key);
    if (!e.want || e.readable) return e.want;
    e.show = { ...e.want };
    this.keepReadableKeys(e);
    if (!e.show || e.aside) return e.want;
    this.compute(e);
    return e.show;
  }

  private rowAt(table: ExchangedTable, key: string): Row | undefined {
    return this.db.get<Row>(`SELECT * FROM ${q(table.name)} WHERE ${table.key.map((c) => `${q(c)} = ?`).join(' AND ')}`, ...keyValues(key));
  }
  private home(table: ExchangedTable, key: string): string | null {
    return homeOf(this.db, this.register, table, key, this.rowAt(table, key) ?? null);
  }

  private add(table: string, key: string, scope: string): boolean {
    if (!this.projects.has(scope) || this.isErased(scope) || (scope === ADMINS && table === 'projects')) return false;
    const rows = this.todo.get(table) ?? new Map<string, string>();
    if (rows.get(key) === scope) return false;
    // Relevé avant toute écriture du passage : un parent retiré ensuite ne dirait plus à quel projet tient la ligne.
    const id = `${scope} ${table} ${key}`;
    if (!this.foreign.has(id)) {
      const t = this.catalog.byName.get(table)!;
      const now = this.rowAt(t, key);
      const foreign = now !== undefined && !this.isMisplaced(t, now) && isForeign(this.db, t, now, this.projects.get(scope)!);
      this.foreign.set(id, foreign);
      if (foreign) this.taken.push({ table: t, scope, key });
    }
    // Une ligne d'un autre projet porte cet identifiant ici : elle n'entre pas dans le calcul, pour ne pas y prendre la place de la vraie.
    if (this.foreign.get(id)) return false;
    if (rows.has(key)) {
      this.deferred.push({ scope, table, key });
      return false;
    }
    rows.set(key, scope);
    this.todo.set(table, rows);
    return true;
  }

  /** Temps ou part notés, dans un autre projet, sur une fiche d'ici : la case revient au projet de la fiche. */
  private isMisplaced(table: ExchangedTable, row: Row): boolean {
    if (table.scope !== 'time' || typeof row.item_id !== 'string') return false;
    const item = this.db.get<{ project_id: string }>('SELECT project_id FROM items WHERE id = ?', row.item_id);
    return item !== undefined && item.project_id !== row.project_id;
  }
  /** Des fiches viennent d'arriver : les cases prises par un autre projet avant elles se règlent au passage suivant. */
  private freeCells(items: readonly Entry[]): void {
    for (const table of this.catalog.tables) {
      if (table.scope !== 'time' || !table.columns.includes('item_id')) continue;
      for (const { key: item } of items) {
        for (const row of this.db.all<Row>(`SELECT * FROM ${q(table.name)} WHERE item_id = ?`, keyValues(item)[0])) {
          if (!this.isMisplaced(table, row)) continue;
          const key = keyOf(table, row);
          for (const { key: scope } of this.register.scopesOf(table.name, key)) this.deferred.push({ scope, table: table.name, key });
        }
      }
    }
  }

  /** Projet effacé pour de bon : tout part d'un coup, et rien de ce qui arrive encore ne se montre. */
  private isErased(scope: string): boolean {
    const known = this.erasedScopes.get(scope);
    if (known !== undefined) return known;
    this.erasedScopes.set(scope, false);
    const project = this.projects.get(scope);
    if (!project) return false;
    const purge = this.db.get<{ purge_id: string }>("SELECT purge_id FROM team_purged WHERE tbl = 'projects' AND id = ? AND scope = ? ORDER BY stamp LIMIT 1", project, erasuresOf(scope));
    if (!purge) return false;
    this.erasedScopes.set(scope, true);
    for (const t of ['team_aside', 'team_conflicts']) this.db.run(`DELETE FROM ${t} WHERE scope = ?`, scope);
    if (this.db.get('SELECT 1 AS x FROM projects WHERE id = ?', project)) {
      this.trash().eraseReceivedProject(project, purge.purge_id);
      this.notify({ entityKind: 'project', entityId: project, projectId: null, action: 'purged' });
    }
    return true;
  }

  private runTable(table: ExchangedTable): void {
    const wants = isCardTable(table.name) || table.name === CITED ? [...this.todo.get(table.name)!].map(([key, scope]) => this.entryOf(table, scope, key).want).filter((want) => want !== null) : [];
    const settled = wants.length > 0 ? beforeWriting(this.db, this.register, table, wants, this.mine) : null;
    const entries = this.evaluate(table);
    if (table.name === 'items') this.dropOwned('item', table, entries);
    if (table.name === 'survey_defs') this.dropOwned('survey', table, entries);
    const born = [...entries.values()].filter((e) => e.show !== null && !this.rowAt(table, e.key));
    const arrived = born.length > 0 || [...entries.values()].some((e) => e.want === null);
    this.write(table, entries);
    if (table.name === 'items') this.freeCells(born);
    settled?.();
    // Une personne citée fait entrer sa fiche dans la liste d'ici : ce qui l'attendait se relit.
    this.wakeChildren(table.name === CITED ? this.catalog.byName.get('people')! : table, arrived || table.name === CITED);
    if (table.name === 'items') this.raiseCounters(entries);
    this.note(table, entries);
  }

  /* ---------------------------------------------------------------- Ce que chaque ligne doit montrer */

  private evaluate(table: ExchangedTable): Map<string, Entry> {
    const entries = new Map<string, Entry>();
    const own = table.references.find((r) => r.table === table.name);
    const invalid = new Set<Entry>();
    for (;;) {
      for (const [key, scope] of this.todo.get(table.name)!) if (!entries.has(key)) entries.set(key, this.entryOf(table, scope, key));
      const before = this.todo.get(table.name)!.size;
      for (const e of entries.values()) {
        if (invalid.has(e)) this.hide(e, 'invalid', null);
        else this.start(e);
      }
      if (own) this.breakParentLoops(table, own.from[0]!, entries);
      for (const rule of table.unique) this.settleUnique(table, rule, entries);
      if (table.name === 'links') this.breakDependencyLoops(table, entries);
      // Une ligne de plus en jeu : on recommence avec elle.
      if (this.todo.get(table.name)!.size > before) continue;
      if (!this.everything) this.widen(table, entries);
      if (this.todo.get(table.name)!.size > before) continue;
      const known = invalid.size;
      for (const e of entries.values()) {
        if (!e.show || this.isValid(table, this.complete(table, e.show, true))) continue;
        invalid.add(e);
        this.hide(e, 'invalid', null);
      }
      // Une ligne qui s'en cache laisse derrière elle celles qui la citent dans la même table.
      if (!own || invalid.size === known) return entries;
    }
  }

  /**
   * Fait entrer dans le calcul les lignes mises de côté que celles-ci peuvent changer. Une valeur disputée ne bouge que si une ligne montrée quitte la
   * sienne, ou si la gagnante (`by_key`) est réexaminée ; un parent ou une boucle, que si une ligne arrive, part ou a un parent, même inchangé : la date
   * de sa dernière écriture choisit le lien coupé. Le calcul sur ces seules lignes donne alors ce que donnerait le calcul sur toutes : `equipe-hasard.test.ts` le compare.
   */
  private widen(table: ExchangedTable, entries: ReadonlyMap<string, Entry>): void {
    const aside = this.asidesOf(table.name);
    if (aside.length === 0) return;
    const listed = this.todo.get(table.name)!;
    const claims = [...new Set(table.unique.flatMap((r) => r.columns))];
    const ups = table.name === 'links' ? ['from_id', 'to_id', 'kind'] : table.references.filter((r) => r.table === table.name).flatMap((r) => r.from);
    let freed = false;
    let moved = false;
    for (const e of entries.values()) {
      const now = this.rowAt(table, e.key);
      freed ||= now !== undefined && (!e.show || claims.some((c) => now[c] !== e.show![c]));
      moved ||= ups.length > 0 && ((now === undefined) !== (e.show === null) || ups.some((c) => (e.show?.[c] ?? null) !== null || (now?.[c] ?? null) !== null));
      if (freed && moved) break;
    }
    for (const a of aside) {
      if (listed.has(a.key)) continue;
      const disputed = DISPUTED.has(a.reason);
      if ((disputed && (freed || (a.by_key !== null && listed.has(a.by_key)))) || (moved && (a.reason === 'cycle' || citesIn(a, ups)))) this.add(table.name, a.key, a.scope);
    }
  }

  /** Une ligne arrive, ou n'est plus attendue : celles des autres tables qui la citent et sont de côté se relisent. */
  private wakeChildren(table: ExchangedTable, arrived: boolean): void {
    if (this.everything || !arrived) return;
    const children = [...(this.catalog.childrenOf.get(table.name) ?? []).map(({ table: t, reference }) => ({ t, from: reference.from })), ...(table.name === 'events' ? this.catalog.tables.flatMap((t) => (t.eventNumber === null ? [] : [{ t, from: [t.eventNumber] }])) : [])];
    for (const { t, from } of children) if (t !== table) for (const a of this.asidesOf(t.name)) if (citesIn(a, from)) this.add(t.name, a.key, a.scope);
  }

  private asidesOf(table: string): Aside[] {
    return this.db.all<Aside>('SELECT scope, key, reason, by_key, wanted FROM team_aside WHERE tbl = ?', table);
  }

  private entryOf(table: ExchangedTable, scope: string, key: string): Entry {
    const writes = this.register.counted(scope, table.name, key, this.register.writes(scope, table.name, key));
    // Une création qui l'emporte, ou n'est plus acceptée, change aussi les projets de l'arbitrage.
    if (table.name === 'portfolio_arbitrations') for (const k of this.register.arbitrated(String(keyValues(key)[0]))) this.add('portfolio_arbitration_projects', k, scope);
    const kept = table.name === 'events' ? writes.filter((w) => w.kind !== 'purge') : writes;
    let view = foldRow(table, kept, this.register.text);
    const rowOf = (v: RowView): Row | null => {
      if (v.presence !== 'present' || !table.travels(v.values)) return null;
      // Les temps d'une fiche effacée pour de bon partent avec elle, même écrits sans l'avoir su.
      if (table.scope === 'time' && this.purgedIn(erasuresOf(scope)).row('items', String(v.values.item_id))) return null;
      if (table.scope === 'admins') return rowWithoutProjects(table.name, { ...v.values }, this.projectsGone());
      const row = table.name === 'events' ? this.withoutErased(scope, v.values) : { ...v.values };
      if (table.scrubbed.length > 0) {
        const ids = new Set(this.purgedIn(scope).named.keys());
        for (const c of table.scrubbed) if (typeof row[c] === 'string') row[c] = scrubPurgedJson(row[c], ids) ?? row[c];
      }
      return row;
    };
    const want = rowOf(view);
    let readable: Row | null = null;
    if (want && !this.isFit(table, want)) {
      const other = withoutUnreadable(table, kept, this.register.text, (row) => this.isFit(table, row));
      readable = other && rowOf(other);
      if (other && readable) view = other;
    }
    return { table, scope, key, view, want, readable, kept: new Map(), show: null, aside: null };
  }

  private isFit(table: ExchangedTable, row: Row): boolean {
    const c = table.eventNumber;
    // Le numéro d'ici remplacera l'identifiant de l'événement.
    return this.isValid(table, this.complete(table, c !== null && row[c] != null ? { ...row, [c]: 1 } : row, true));
  }

  /** Ce que l'application ne sait pas lire dans une colonne découpée est mis de côté ; le reste se montre. */
  private keepReadableKeys(e: Entry): void {
    for (const column of e.table.split) {
      const text = e.show?.[column];
      if (typeof text !== 'string') continue;
      // Une fois par passage : une fiche peut porter des milliers de valeurs, et le calcul se reprend tant que des lignes s'y ajoutent.
      const known = e.kept.get(column);
      const kept = known === undefined ? readableKeys(column, text, (values) => this.unknownIn(e, values)) : known;
      e.kept.set(column, kept);
      if (kept === null) return this.hide(e, 'invalid', null);
      if (kept === text) continue;
      e.show![column] = kept;
      e.aside = { reason: 'invalid', by: null };
    }
  }
  /**
   * Une valeur calculée ne se choisit pas entre deux saisies : elle suit ce que la ligne montre. Chaque ordinateur la calcule, rien ne repart.
   */
  private compute(e: Entry): void {
    const { name } = e.table;
    if ((name !== 'items' && name !== 'projects') || typeof e.show!.fields !== 'string') return;
    if (!e.computed) {
      const values = JSON.parse(e.show!.fields) as Record<string, unknown>;
      const type = name === 'items' ? String(e.show!.type_key) : null;
      const { names, values: now } = this.reader(e).computed(type, values, String((name === 'items' ? e.show!.title : e.show!.name) ?? ''));
      e.computed = { names: new Set(names.map((n) => `fields/${n}`)), text: jsonEqual(values, now) ? e.show!.fields : JSON.stringify(now) };
    }
    e.show!.fields = e.computed.text;
  }
  private unknownIn(e: Entry, values: Record<string, unknown>): readonly string[] | null {
    return e.table.name === 'items' ? this.reader(e).unknown(String(e.show!.type_key), values) : [];
  }
  /** Selon la méthode du projet ; un projet se lit avec celle qu'il va montrer. */
  private reader(e: Entry): FieldReader {
    if (e.table.name === 'projects') return this.readFields({ key: String(e.show!.method_key), version: String(e.show!.method_version) });
    const project = String(e.show!.project_id);
    let read = this.readers.get(project);
    if (!read) {
      const method = this.db.get<{ key: string; version: string }>('SELECT method_key AS "key", method_version AS version FROM projects WHERE id = ?', project);
      this.readers.set(project, (read = method ? this.readFields(method) : NO_METHOD));
    }
    return read;
  }

  private hide(e: Entry, reason: Reason, by: string | null): void {
    e.show = null;
    e.aside = { reason, by };
  }

  /** Point de départ : ce que disent les écritures, références absentes comprises. */
  private start(e: Entry): void {
    e.aside = e.readable ? { reason: 'invalid', by: null } : null;
    e.show = e.want ? { ...(e.readable ?? e.want) } : null;
    if (!e.show) return;
    this.keepReadableKeys(e);
    if (!e.show) return;
    this.compute(e);
    if (this.isMisplaced(e.table, e.show)) return this.hide(e, 'taken', null);
    for (const r of e.table.references) {
      const wanted = r.from.map((c) => e.show![c] ?? null);
      if (wanted.some((v) => v === null)) continue;
      // Le parent d'une fiche ou d'un dossier est dans la même table : `breakParentLoops` s'en charge.
      if (r.table === e.table.name || this.exists(r.table, r.to, wanted, e.table.scope === 'project' ? this.projects.get(e.scope)! : null)) continue;
      if (r.required) {
        // Effacé pour de bon, le parent ne reviendra pas : rien à attendre.
        if (wanted.some((v) => this.purgedIn(e.scope).row(r.table, String(v)))) {
          e.show = null;
          e.want = null;
          return;
        }
        this.hide(e, 'parent', null);
        return;
      }
      for (const c of r.from) if (!e.table.notNull.has(c)) e.show[c] = null;
      e.aside = { reason: 'reference', by: null };
    }
    const c = e.table.eventNumber;
    if (c !== null && e.show[c] !== null && e.show[c] !== undefined) {
      const seq = this.db.get<{ seq: number }>('SELECT seq FROM events WHERE id = ?', e.show[c])?.seq ?? null;
      if (seq === null && e.table.notNull.has(c)) return this.hide(e, 'parent', null);
      e.show[c] = seq;
      if (seq === null) e.aside = { reason: 'reference', by: null };
    }
  }

  /** Une fiche ne cite que des lignes de son projet, ou de l'équipe. */
  private exists(table: string, columns: readonly string[], values: readonly Value[], project: string | null): boolean {
    const target = this.catalog.byName.get(table)!;
    const same = project !== null && target.scope === 'project' && target.columns.includes('project_id');
    return this.db.get(`SELECT 1 AS x FROM ${q(table)} WHERE ${columns.map((c) => `${q(c)} = ?`).join(' AND ')}${same ? ' AND project_id = ?' : ''}`, ...values, ...(same ? [project] : [])) !== undefined;
  }

  /** Ajoute au calcul une ligne déjà montrée ; faux : elle est propre à ce poste, elle garde sa valeur. */
  private enlist(table: ExchangedTable, key: string): boolean {
    if (this.todo.get(table.name)!.has(key)) return true;
    const scope = this.home(table, key);
    if (scope === null) return false;
    this.add(table.name, key, scope);
    return this.todo.get(table.name)!.has(key);
  }

  /* ---------------------------------------------------------------- Valeurs uniques */

  private settleUnique(table: ExchangedTable, rule: UniqueRule, entries: ReadonlyMap<string, Entry>): void {
    if (rule.kind === 'apart') {
      const there = (row: Row): string[] => this.db.all<Row>(`SELECT * FROM ${q(table.name)} WHERE ${rule.per.map((c) => `${q(c)} = ?`).join(' AND ')}`, ...rule.per.map((c) => row[c])).map((r) => keyOf(table, r));
      return keepApart(rule, entries, there, (key) => void this.enlist(table, key), (e, winner) => this.hide(e, 'twin', winner));
    }
    if (rule.kind === 'number' && rule.byAge) return this.numberByAge(table, rule, entries);
    const claimOf = (row: Row): string | null => (rule.columns.some((c) => (row[c] ?? null) === null) || ('when' in rule && rule.when && !rule.when(row)) ? null : JSON.stringify(rule.columns.map((c) => row[c])));
    /** Ligne de la base, hors calcul, qui porte déjà cette valeur. */
    const holder = (row: Row): string | null => {
      for (const r of this.db.all<Row>(`SELECT * FROM ${q(table.name)} WHERE ${rule.columns.map((c) => `${q(c)} = ?`).join(' AND ')}`, ...rule.columns.map((c) => row[c]))) {
        const key = keyOf(table, r);
        if (claimOf(r) !== null && !this.todo.get(table.name)!.has(key)) return key;
      }
      return null;
    };
    const claims = new Map<string, Entry[]>();
    for (const e of entries.values()) {
      const claim = e.show && claimOf(e.show);
      if (claim) claims.set(claim, [...(claims.get(claim) ?? []), e]);
    }
    const claimed = (e: Entry): string => (rule.kind === 'number' ? e.view.since.get(rule.number) : rule.kind === 'text' ? e.view.since.get(rule.text) : undefined) ?? e.view.born;
    const older = (a: Entry, b: Entry): number => (claimed(a) < claimed(b) ? -1 : claimed(a) > claimed(b) ? 1 : a.key < b.key ? -1 : 1);
    const losers: { e: Entry; winner: string }[] = [];
    for (const group of claims.values()) {
      const held = holder(group[0]!.show!);
      if (held !== null && this.enlist(table, held)) continue;
      group.sort(older);
      const winner = held ?? group[0]!.key;
      for (const e of held === null ? group.slice(1) : group) losers.push({ e, winner });
    }
    losers.sort((a, b) => older(a.e, b.e));
    const taken = new Set(claims.keys());
    /** Dernier numéro donné par valeur disputée : mille doublons ne se comptent pas mille fois. */
    const given = new Map<string, number>();
    for (const { e, winner } of losers) {
      if (rule.kind !== 'number' && rule.kind !== 'text') {
        this.hide(e, 'twin', winner);
        continue;
      }
      const base = e.show!;
      const disputed = claimOf(base)!;
      for (let n = given.get(disputed) ?? (rule.kind === 'number' ? Number(base[rule.number]) + 1 : 2); ; n++) {
        const row = derived(rule, base, n);
        const claim = claimOf(row)!;
        if (taken.has(claim)) continue;
        const held = holder(row);
        if (held !== null) {
          this.enlist(table, held);
          continue;
        }
        taken.add(claim);
        given.set(disputed, n + 1);
        e.show = row;
        e.aside = { reason: rule.kind, by: winner };
        break;
      }
    }
  }

  /**
   * Versions qui se suivent. Sans numéro disputé, chacune garde le sien. Sinon toutes prennent leur rang dans l'ordre où elles ont été écrites, sans
   * jamais reculer : une version vient toujours après celle dont elle part, déjà connue de son auteur, et la plus récente reste la dernière.
   */
  private numberByAge(table: ExchangedTable, rule: Extract<UniqueRule, { kind: 'number' }>, entries: ReadonlyMap<string, Entry>): void {
    const per = rule.columns.filter((c) => c !== rule.number);
    const groups = new Map<string, Entry[]>();
    for (const e of entries.values()) {
      if (!e.show) continue;
      const of = JSON.stringify(per.map((c) => e.show![c]));
      groups.set(of, [...(groups.get(of) ?? []), e]);
    }
    const listed = this.todo.get(table.name)!;
    const moved = new Set(this.asidesOf(table.name).flatMap((a) => (a.reason === 'number' ? [a.key] : [])));
    for (const group of groups.values()) {
      const wanted = (e: Entry): number => Number(e.show![rule.number]);
      const others = this.db
        .all<Row>(`SELECT ${[...new Set([...table.key, rule.number])].map(q).join(', ')} FROM ${q(table.name)} WHERE ${per.map((c) => `${q(c)} = ?`).join(' AND ')}`, ...per.map((c) => group[0]!.show![c]))
        .map((r) => ({ key: keyOf(table, r), n: Number(r[rule.number]) }))
        .filter((o) => !listed.has(o.key));
      const numbers = [...group.map(wanted), ...others.map((o) => o.n)];
      if (new Set(numbers).size === numbers.length && !others.some((o) => moved.has(o.key))) continue;
      const own = others.filter((o) => !this.enlist(table, o.key));
      // D'autres versions entrent dans le calcul : il reprend avec elles.
      if (own.length < others.length) continue;
      const taken = new Set(own.map((o) => o.n));
      const born = (a: Entry, b: Entry): number => (a.view.born < b.view.born ? -1 : a.view.born > b.view.born ? 1 : wanted(a) - wanted(b) || (a.key < b.key ? -1 : 1));
      const first = new Map<number, string>();
      let last = 0;
      for (const e of [...group].sort(born)) {
        const asked = wanted(e);
        let n = Math.max(asked, last + 1);
        while (taken.has(n)) n++;
        last = n;
        if (!first.has(asked)) first.set(asked, e.key);
        if (n === asked) continue;
        e.show = derived(rule, e.show!, n);
        e.aside = { reason: 'number', by: first.get(asked) === e.key ? null : first.get(asked)! };
      }
    }
  }

  /* ---------------------------------------------------------------- Boucles */

  /** `up` : colonne qui cite une ligne de la même table (fiche dans une fiche, dossier dans un dossier). */
  private breakParentLoops(table: ExchangedTable, up: string, entries: ReadonlyMap<string, Entry>): void {
    const id = (e: Entry): string => String(keyValues(e.key)[0]);
    const byId = new Map([...entries.values()].map((e) => [id(e), e]));
    const parentOf = (item: string): string | null => {
      const e = byId.get(item);
      if (e) return e.show ? ((e.show[up] as string | null) ?? null) : null;
      return this.db.get<{ up: string | null }>(`SELECT ${q(up)} AS up FROM ${q(table.name)} WHERE id = ?`, item)?.up ?? null;
    };
    for (const e of entries.values()) {
      // Les enfants d'une ligne qui part se règlent avec elle.
      if (!e.show) for (const c of this.db.all<{ id: string }>(`SELECT id FROM ${q(table.name)} WHERE ${q(up)} = ?`, id(e))) this.enlist(table, keyText([c.id]));
      const parent = e.show?.[up];
      if (typeof parent !== 'string') continue;
      const known = byId.get(parent);
      const there = known ? known.show !== null && known.scope === e.scope : this.exists(table.name, ['id'], [parent], this.projects.get(e.scope)!);
      if (there) continue;
      e.show![up] = null;
      e.aside = { reason: 'reference', by: null };
    }
    for (const e of entries.values()) {
      if (!e.show?.[up]) continue;
      const path = [id(e)];
      for (let at = parentOf(path[0]!); at !== null && at !== path[0] && !path.includes(at); at = parentOf(at)) path.push(at);
      if (parentOf(path[path.length - 1]!) !== path[0]) continue;
      const loop = path.map((item) => byId.get(item) ?? (this.enlist(table, keyText([item])), null));
      // Une ligne de la boucle manque au calcul : elle vient d'y entrer, on recommence.
      if (loop.includes(null)) continue;
      const since = (x: Entry): string => `${x.view.since.get(up) ?? x.view.born} ${x.key}`;
      const last = loop.reduce((a, b) => (since(a!) > since(b!) ? a : b))!;
      last.show![up] = null;
      last.aside = { reason: 'cycle', by: null };
    }
  }

  private breakDependencyLoops(table: ExchangedTable, entries: ReadonlyMap<string, Entry>): void {
    interface Edge {
      key: string;
      from: string;
      to: string;
    }
    const mine: Edge[] = [...entries.values()].flatMap((e) => (e.show?.kind === 'depends_on' ? [{ key: e.key, from: String(e.show.from_id), to: String(e.show.to_id) }] : []));
    const listed = this.todo.get(table.name)!;
    const group = (side: 'from' | 'to'): Map<string, Edge[]> => {
      const out = new Map<string, Edge[]>();
      for (const e of mine) out.set(e[side], [...(out.get(e[side]) ?? []), e]);
      return out;
    };
    const ways = { from: group('from'), to: group('to') };
    const cached = new Map<string, Edge[]>();
    const edges = (side: 'from' | 'to', item: string): Edge[] => {
      const at = `${side} ${item}`;
      const known = cached.get(at);
      if (known) return known;
      const here = this.db.all<{ id: string; from_id: string; to_id: string }>(`SELECT id, from_id, to_id FROM links WHERE ${side}_id = ? AND kind = 'depends_on'`, item).map((r) => ({ key: keyText([r.id]), from: r.from_id, to: r.to_id })).filter((e) => !listed.has(e.key));
      const all = [...here, ...(ways[side].get(item) ?? [])];
      cached.set(at, all);
      return all;
    };
    const reach = (start: string, side: 'from' | 'to'): Map<string, Edge[]> => {
      const seen = new Map<string, Edge[]>();
      const stack = [start];
      while (stack.length > 0) {
        const item = stack.pop()!;
        if (seen.has(item)) continue;
        const next = edges(side, item);
        seen.set(item, next);
        for (const e of next) stack.push(side === 'from' ? e.to : e.from);
      }
      return seen;
    };
    const done = new Set<string>();
    for (const edge of mine) {
      if (done.has(edge.key)) continue;
      const ahead = reach(edge.to, 'from');
      if (!ahead.has(edge.from)) continue;
      const behind = reach(edge.from, 'to');
      const loop = [...ahead].flatMap(([item, out]) => (behind.has(item) ? out.filter((e) => ahead.has(e.to) && behind.has(e.to)) : []));
      const missing = loop.filter((e) => !listed.has(e.key) && this.enlist(table, e.key));
      if (missing.length > 0) continue;
      // Du plus ancien au plus récent : un lien qui fermerait une boucle est mis de côté.
      const born = (e: Edge): string => `${entries.get(e.key)?.view.born ?? ''} ${e.key}`;
      const kept = new Map<string, string[]>();
      for (const e of loop.sort((a, b) => (born(a) < born(b) ? -1 : 1))) {
        done.add(e.key);
        const stack = [e.to];
        const seen = new Set<string>();
        while (stack.length > 0) {
          const item = stack.pop()!;
          if (!seen.has(item)) stack.push(...(kept.get(item) ?? []));
          seen.add(item);
        }
        const entry = entries.get(e.key);
        if (seen.has(e.from) && entry) this.hide(entry, 'cycle', null);
        else kept.set(e.from, [...(kept.get(e.from) ?? []), e.to]);
      }
    }
  }

  /* ---------------------------------------------------------------- Suppressions définitives */

  private purgedIn(scope: string): Purged {
    let known = this.purged.get(scope);
    if (!known) this.purged.set(scope, (known = new Purged(this.db, scope)));
    return known;
  }

  private gone: ReadonlySet<string> | null = null;
  /** Projets effacés pour de bon, d'après les administrateurs ou d'après ce que cet ordinateur en sait déjà. */
  private projectsGone(): ReadonlySet<string> {
    return (this.gone ??= new Set([...this.purgedIn(ADMINS).named.keys(), ...erasedProjects(this.db, () => this.register.owners())]));
  }

  /** Un événement perd son contenu s'il porte sur un objet effacé, ou s'il en cite un ; le jeton est celui de la plus ancienne suppression. */
  private withoutErased(scope: string, want: Row): Row {
    const purged = this.purgedIn(scope).named;
    const text = `${String(want.data ?? '')} ${String(want.changes)}`;
    // Ce que l'événement cite fait foi, jamais ce qu'un lot en dit : effacer une fiche n'efface pas l'histoire d'une autre.
    const found = [purged.get(String(want.entity_id))];
    for (const id of text.match(UUIDS) ?? []) {
      const p = purged.get(id);
      if (p?.target) found.push(p);
    }
    const first = oldest(found);
    if (first) return { ...want, changes: '[]', data: JSON.stringify({ purged: first.purgeId } satisfies PurgedEventData) };
    // Rangé, et la suppression ne vaut plus : le contenu est parti, les identifiants gardés ne se montrent pas.
    return isToken(String(want.data ?? '')) ? { ...want, changes: '[]' } : want;
  }

  /** Fiches et sondages effacés pour de bon : chaque module retire d'abord ce qu'il garde pour eux, sur ce poste compris. */
  private dropOwned(kind: 'item' | 'survey', table: ExchangedTable, entries: ReadonlyMap<string, Entry>): void {
    const groups = new Map<string, { project: string; purgeId: string; ids: string[] }>();
    for (const e of entries.values()) {
      const id = String(keyValues(e.key)[0]);
      const purge = e.show ? undefined : this.purgedIn(e.scope).row(table.name, id);
      const row = purge && this.db.get<{ project_id: string }>(`SELECT project_id FROM ${q(table.name)} WHERE id = ?`, id);
      if (!row) continue;
      const at = `${row.project_id} ${purge.purgeId}`;
      const group = groups.get(at) ?? { project: row.project_id, purgeId: purge.purgeId, ids: [] };
      group.ids.push(id);
      groups.set(at, group);
    }
    if (groups.size > 0) this.lift();
    for (const { project, purgeId, ids } of groups.values()) this.trash().dropReceived(kind, project, purgeId, ids);
  }

  private lift(): void {
    this.restore ??= this.trash().lift();
  }

  /* ---------------------------------------------------------------- Écriture */

  /** Colonnes propres au poste que la table exige. */
  private complete(table: ExchangedTable, row: Row, fresh: boolean): Row {
    const out = { ...row };
    if (!fresh) return out;
    if (table.hasRev) out.rev = 1;
    for (const [column, valueOf] of Object.entries(table.received?.own ?? {})) out[column] = valueOf(row);
    if (table.revisionOf) {
      const { column, item } = table.revisionOf;
      out[column] = row[item] == null ? null : (this.db.get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', row[item])?.rev ?? null);
    }
    return out;
  }

  private write(table: ExchangedTable, entries: ReadonlyMap<string, Entry>): void {
    const where = table.key.map((c) => `${q(c)} = ?`).join(' AND ');
    const inserts: Entry[] = [];
    const updates: { e: Entry; changed: Row }[] = [];
    for (const e of entries.values()) {
      const now = this.db.get<Row>(`SELECT * FROM ${q(table.name)} WHERE ${where}`, ...keyValues(e.key));
      if (!e.show) {
        if (now && !this.staysHere(e, now)) {
          if (table.name === 'events') this.eventsRemoved.push({ seq: Number(now.seq), data: now.data ?? null });
          this.addChildren(table, now);
          if (table.frozen.size > 0) this.lift();
          this.db.run(`DELETE FROM ${q(table.name)} WHERE ${where}`, ...keyValues(e.key));
          this.wroteRow(e, now);
        }
      } else if (!now) inserts.push(e);
      else {
        if (table.name === 'method_versions' && now.origin === 'builtin') continue;
        if (table.name === 'method_versions' && now.status === 'draft') this.archiveDraft(now);
        else if (table.name === 'method_versions' && now.checksum !== e.show.checksum && this.isFollowedPrivately(now)) {
          // Réexaminée tant qu'elle est de côté : elle prend sa place quand plus aucun projet d'ici ne tient à l'ancienne.
          e.show = Object.fromEntries(Object.keys(e.show).map((c) => [c, now[c] ?? null]));
          e.aside = { reason: 'twin', by: null };
          continue;
        }
        const changed: Row = {};
        for (const [c, v] of Object.entries(e.show)) if (now[c] !== v && !(table.split.has(c) && typeof now[c] === 'string' && typeof v === 'string' && jsonEqual(JSON.parse(now[c]), JSON.parse(v)))) changed[c] = v;
        if (Object.keys(changed).length > 0) updates.push({ e, changed });
        if (table.name === 'projects' && ('method_key' in changed || 'method_version' in changed)) this.addItems(e.scope, now);
        if (table.name === 'method_versions' && 'checksum' in changed) this.addFollowers(now);
      }
    }
    // Deux lignes qui échangent leur numéro ou leur nom : l'une se gare le temps de l'échange.
    for (const rule of table.unique) {
      if (rule.kind !== 'number' && rule.kind !== 'text') continue;
      const moving = updates.filter(({ changed }) => rule.columns.some((c) => c in changed));
      if (moving.length + inserts.length < 2) continue;
      const parked0 = parking();
      moving.forEach(({ e, changed }, i) => {
        const now = this.db.get<Row>(`SELECT * FROM ${q(table.name)} WHERE ${where}`, ...keyValues(e.key))!;
        const parked = derived(rule, now, parked0 + i);
        const columns = Object.keys(parked).filter((c) => parked[c] !== now[c]);
        if (table.frozen.size > 0) this.lift();
        this.db.run(`UPDATE ${q(table.name)} SET ${columns.map((c) => `${q(c)} = ?`).join(', ')} WHERE ${where}`, ...columns.map((c) => parked[c]), ...keyValues(e.key));
        for (const c of columns) changed[c] = e.show![c]!;
      });
    }
    for (const { e, changed } of updates) {
      const columns = Object.keys(changed);
      if (columns.some((c) => table.frozen.has(c))) this.lift();
      const erased = table.name === 'events' && isErased(this.db.get<Row>(`SELECT * FROM events WHERE ${where}`, ...keyValues(e.key))!);
      this.db.run(`UPDATE ${q(table.name)} SET ${columns.map((c) => `${q(c)} = ?`).join(', ')}${table.hasRev ? ', rev = rev + 1' : ''} WHERE ${where}`, ...columns.map((c) => changed[c]), ...keyValues(e.key));
      if (table.name === 'events') {
        forgetChainCheck(this.db);
        // Vidé ici avec une copie qui le disait autrement : un fichier de projet n'emporte pas tout. Son maillon suit le texte de l'équipe.
        const now = this.db.get<Row>(`SELECT * FROM events WHERE ${where}`, ...keyValues(e.key))!;
        if (erased && !isErased(now) && !fitsChain(this.db, Number(now.seq), { changes: String(now.changes), data: now.data as string | null })) this.eventsRewritten.push(Number(now.seq));
      }
      if (columns.some((c) => ['id', 'project_id', 'sha256', 'action', 'data'].includes(c))) this.received(table.name, e.show!, () => this.isMadeHere(e));
      this.wroteRow(e, e.show!);
    }
    // Le Journal reçoit ses lignes dans l'ordre où elles ont été écrites.
    inserts.sort((a, b) => (a.view.born < b.view.born ? -1 : a.view.born > b.view.born ? 1 : String(a.show!.at ?? '').localeCompare(String(b.show!.at ?? '')) || (a.key < b.key ? -1 : 1)));
    for (const e of inserts) {
      insertRow(this.db, table.name, this.complete(table, e.show!, true));
      // Des heures reviennent : leur note, gardée ici, aussi (D-544).
      if (table.name === 'timesheets_entries') this.db.run('UPDATE timesheets_entries AS e SET note = d.shown FROM team_shown_notes d WHERE d.item_id = e.item_id AND d.person_id = e.person_id AND d.day = e.day AND d.project_id = e.project_id AND e.item_id = ? AND e.person_id = ? AND e.day = ?', ...keyValues(e.key));
      this.received(table.name, e.show!, () => this.isMadeHere(e));
      this.wroteRow(e, e.show!);
    }
  }

  private isMadeHere({ scope, table, key }: Entry): boolean {
    const own = this.register.writer()?.deviceId;
    return this.register.writes(scope, table.name, key).every((w) => w.kind !== 'insert' || w.deviceId === own);
  }

  /** Un projet que cet ordinateur garde pour lui suit cette version : personne d'autre ne répondrait de ses fiches. */
  private isFollowedPrivately(method: Row): boolean {
    const shared = new Set(this.projects.values());
    return this.db.all<{ id: string }>('SELECT id FROM projects WHERE method_key = ? AND method_version = ?', method.method_key, method.version).some((p) => !shared.has(p.id));
  }

  /** Le contenu d'une version de méthode change (publiée deux fois, par deux membres) : les projets qui la suivent se relisent. */
  private addFollowers(method: Row): void {
    // La portée des temps porte le même projet, mais pas ses fiches.
    for (const [scope, id] of this.projects) if (id !== null && erasuresOf(scope) === scope && this.db.get('SELECT 1 AS x FROM projects WHERE id = ? AND method_key = ? AND method_version = ?', id, method.method_key, method.version)) this.addItems(scope, { id });
  }

  /** La méthode du projet change : ce que ses fiches montrent en dépend. */
  private addItems(scope: string, project: Row): void {
    const items = this.catalog.byName.get('items')!;
    for (const r of this.db.all<Row>('SELECT id FROM items WHERE project_id = ?', project.id)) this.add('items', keyOf(items, r), scope);
    for (const a of this.db.all<{ key: string }>("SELECT key FROM team_aside WHERE scope = ? AND tbl = 'items'", scope)) this.add('items', a.key, scope);
  }

  /** Un collègue a publié la version dont ce poste tenait un brouillon : le brouillon rejoint les brouillons archivés, d'où il se restaure. */
  private archiveDraft(now: Row): void {
    const columns = ['method_key', 'version', 'origin', 'name', 'description', 'definition', 'checksum', 'created_at', 'created_by', 'derived_from_key', 'derived_from_version', 'method_uid', 'applies_to'];
    this.db.run(
      `INSERT INTO method_draft_archive (id, archived_at, archived_by, reason, ${columns.join(', ')}) VALUES (?, ?, ?, ?, ${columns.map(() => '?').join(', ')})`,
      newId(),
      new Date().toISOString(),
      String(now.created_by),
      'La même version a été publiée par un autre membre de l’équipe.',
      ...columns.map((c) => now[c] ?? null),
    );
  }

  /** Une ligne de l'équipe encore citée sur ce poste y reste, comme une méthode fournie avec le logiciel ; un projet ne part que s'il est effacé. */
  private staysHere(e: Entry, now: Row): boolean {
    // Un brouillon d'ici n'est pas à l'équipe.
    if (!e.table.travels(now)) return true;
    if (e.table.name === 'projects' || (e.table.name === 'method_versions' && now.origin === 'builtin')) return true;
    if (e.table.scope === 'admins') return this.isCitedHere(e.table, now);
    return e.table.scope === 'team' && this.isCited(e.table, now);
  }

  /** Un programme cité par le classement d'un projet, ou par une demande ou un objectif restés sur cet ordinateur. */
  private isCitedHere(table: ExchangedTable, now: Row): boolean {
    if (table.name === 'portfolio_programs' && this.db.get('SELECT 1 AS x FROM portfolio_project_class WHERE program_id = ? LIMIT 1', now.id)) return true;
    return (this.catalog.childrenOf.get(table.name) ?? []).some(({ table: child, reference: r }) =>
      this.db.all<Row>(`SELECT * FROM ${q(child.name)} WHERE ${r.from.map((x) => `${q(x)} = ?`).join(' AND ')}`, ...r.to.map((x) => now[x])).some((c) => this.home(child, keyOf(child, c)) === null),
    );
  }

  /** Les lignes qui citaient une ligne retirée se règlent ensuite. */
  private addChildren(table: ExchangedTable, row: Row): void {
    for (const { table: child, reference: r } of this.catalog.childrenOf.get(table.name) ?? []) {
      if (child.name === table.name) continue;
      for (const c of this.db.all<Row>(`SELECT * FROM ${q(child.name)} WHERE ${r.from.map((x) => `${q(x)} = ?`).join(' AND ')}`, ...r.to.map((x) => row[x]))) {
        const key = keyOf(child, c);
        const scope = this.home(child, key);
        if (scope !== null) this.add(child.name, key, scope);
      }
    }
  }

  private wroteRow(e: Entry, row: Row): void {
    this.written.add(`${e.table.name} ${e.key}`);
    const projectId = this.projects.get(e.scope) ?? null;
    // Les écrans relisent la liste des personnes quand l'Espace de travail change.
    const kind = e.table.name === 'events' ? String(row.entity_kind) : isCardTable(e.table.name) || e.table.name === CITED || e.table.scope === 'admins' ? 'workspace' : 'project';
    const days = workdaysNotice(e.table.name, row, projectId);
    const notice: ChangeNotice = days ?? (e.table.name === 'events' ? { entityKind: kind as EntityKind, entityId: String(row.entity_id), projectId, action: String(row.action) } : { entityKind: kind as EntityKind, entityId: projectId ?? 'team', projectId, action: 'updated' });
    const text = JSON.stringify(notice);
    if (this.told.has(text)) return;
    this.told.add(text);
    this.notify(notice);
  }

  /** Le prochain numéro donné ici dépasse tous ceux qu'on voit. */
  private raiseCounters(entries: ReadonlyMap<string, Entry>): void {
    for (const { show } of entries.values()) {
      if (!show) continue;
      const ref = String(show.ref);
      const next = Number(show.seq) + 1;
      this.db.run(
        'INSERT INTO ref_counters (project_id, prefix, next) VALUES (?, ?, ?) ON CONFLICT (project_id, prefix) DO UPDATE SET next = excluded.next WHERE excluded.next > next',
        show.project_id,
        ref.slice(0, ref.lastIndexOf('-')),
        next,
      );
    }
  }

  /** Tient à jour ce qui est mis de côté et ce qui est à vérifier. */
  private note(table: ExchangedTable, entries: ReadonlyMap<string, Entry>): void {
    for (const e of entries.values()) {
      this.db.run('DELETE FROM team_aside WHERE scope = ? AND tbl = ? AND key = ?', e.scope, table.name, e.key);
      this.db.run('DELETE FROM team_conflicts WHERE scope = ? AND tbl = ? AND key = ?', e.scope, table.name, e.key);
      if (e.aside && e.want) {
        const columns = e.show ? Object.keys(e.want).filter((c) => e.want![c] !== e.show![c] && c !== table.eventNumber) : [];
        const only = (row: Row): string => JSON.stringify(Object.fromEntries(columns.map((c) => [c, row[c]])));
        this.db.run(
          'INSERT INTO team_aside (scope, tbl, key, reason, hidden, by_key, wanted, shown) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          e.scope,
          table.name,
          e.key,
          e.aside.reason,
          e.show ? 0 : 1,
          e.aside.by,
          only(e.want),
          e.show ? only(e.show) : '{}',
        );
      }
      if (e.show) for (const c of e.view.conflicts) if (!e.computed?.names.has(c.cell)) this.db.run('INSERT INTO team_conflicts (scope, tbl, key, cell, shown, others) VALUES (?, ?, ?, ?, ?, ?)', e.scope, table.name, e.key, c.cell, JSON.stringify(c.shown), JSON.stringify(c.others));
    }
  }
}

interface Aside {
  scope: string;
  key: string;
  reason: string;
  by_key: string | null;
  wanted: string;
}

/** Des jours de travail arrivés s'annoncent comme ceux d'ici : les écrans qui comptent avec eux se relisent (D-1480). */
function workdaysNotice(table: string, row: Row, projectId: string | null): ChangeNotice | null {
  if (table.startsWith('workcal_team')) return { entityKind: 'workcal_team', entityId: 'workcal_team', projectId, action: 'workcal.team_set' };
  if (table === 'workcal_project_days') return { entityKind: 'workcal_project', entityId: String(row.project_id), projectId, action: 'workcal.project_set' };
  if (table === 'workcal_people' || table.startsWith('workcal_person_')) return { entityKind: 'workcal_person', entityId: String(row.person ?? row.id), projectId, action: 'workcal.person_set' };
  return null;
}

const DISPUTED: ReadonlySet<string> = new Set(['number', 'text', 'twin']);
/** La ligne attend un parent, ou a vidé l'une de ces colonnes faute de lui. */
const citesIn = (a: Aside, columns: readonly string[]): boolean => a.reason === 'parent' || columns.some((c) => a.wanted.includes(`"${c}":`));


function derived(rule: Extract<UniqueRule, { kind: 'number' | 'text' }>, row: Row, n: number): Row {
  return rule.kind === 'number' ? { ...row, [rule.number]: n, ...rule.also?.(row, n) } : { ...row, [rule.text]: rule.join(String(row[rule.text]), n) };
}
