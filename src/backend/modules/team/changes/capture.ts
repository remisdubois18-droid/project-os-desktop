/**
 * Relevé des changements d'un poste (D-532). Des déclencheurs temporaires notent, dans la transaction, la clé de chaque ligne écrite et ce qu'elle
 * était avant la première écriture ; juste avant la validation, la comparaison avec la ligne d'arrivée donne l'effet net du geste. Une
 * transaction annulée annule aussi ses notes. Rien n'est ajouté au schéma de la base.
 */
import { TEAM_LIMITS, teamScopeKey, type TeamCell, type TeamOp, type TeamRow, type TeamScope } from '../../../../core/contracts/team';
import { jsonEqual } from '../../../../core/domain/canonical';
import { isPurgedEventData, scrubPurgedJson } from '../../../../core/trash';
import { rowWithoutProjects } from '../../../../core/portfolio/shared-rows';
import { quoteIdent as q, type Db } from '../../../db/sqlite';
import { ADMINS, erasedProjectRow, isAdminTable, isErasureToTell, isWholeHere, noteErasure } from './admin-scope';
import type { Catalog, ExchangedTable, Reference, Row, Value } from './catalog';
import { homeOf, projectsOf } from './ownership';
import { cardRows, isTeamCard, PEOPLE_TABLES, staysPersonal } from './people-cards';
import { keyOf, keyText, keyValues, type Register } from './register';
import { projectOf } from './time-scope';

const TOUCHED = 'temp.team_touched';
/** Marge sous la limite du contrat, pour l'enrobage du lot. */
const PART_BYTES = TEAM_LIMITS.opBytes / 2 - 64 * 1024;

/** Lignes d'une portée relevées dans une transaction, et contenus de fichiers qu'elles citent. */
export interface Captured {
  scope: string;
  rows: TeamRow[];
  files: TeamOp['files'];
}

/** Portées communes où cet ordinateur écrit. */
export interface OpenScopes {
  team: boolean;
  admins: boolean;
  /** Cette personne administre l'équipe, que le portefeuille se partage déjà ou non. */
  isAdmin: boolean;
  /** Cette personne peut donner une méthode ou un modèle à l'équipe. */
  adds: () => boolean;
  teamId: () => string;
}

/** Portée ouverte d'un projet, pour son contenu ou pour ses temps. */
export const openAs = (kind: ExchangedTable['scope'], project: string): string => `${kind} ${project}`;

export class Capture {
  constructor(
    private readonly db: Db,
    private readonly catalog: Catalog,
    private readonly register: Register,
  ) {}

  /** Pose les déclencheurs s'ils n'y sont pas : ils disparaissent quand la connexion est rouverte (clé renouvelée), ou avec la transaction qui les posait. */
  install(): void {
    if (!this.db.get("SELECT 1 AS x FROM sqlite_temp_master WHERE name = 'team_touched'")) {
      this.db.temporary(() => {
        this.db.exec('CREATE TEMP TABLE team_touched (tbl TEXT NOT NULL, key TEXT NOT NULL, old TEXT, PRIMARY KEY (tbl, key)) WITHOUT ROWID');
        for (const t of this.catalog.tables) this.db.exec(triggersOf(t));
      });
    }
  }
  uninstall(): void {
    if (!this.db.get("SELECT 1 AS x FROM sqlite_temp_master WHERE name = 'team_touched'")) return;
    this.db.temporary(() => {
      for (const t of this.catalog.tables) for (const on of ['i', 'u', 'd']) this.db.exec(`DROP TRIGGER IF EXISTS temp.team_${on}_${t.name}`);
      this.db.exec(`DROP TABLE ${TOUCHED};`);
    });
  }

  /** Lignes des administrateurs dont l'effacement d'une simple copie vient de retirer un projet : elles se montrent de nouveau entières. */
  readonly stillCited: { scope: string; table: string; key: string }[] = [];

  /** Lignes écrites depuis le dernier relevé, sans leur contenu ; les notes sont effacées. */
  drain(): { table: string; key: string }[] {
    const rows = this.db.all<{ tbl: string; key: string }>(`SELECT tbl, key FROM ${TOUCHED}`);
    if (rows.length > 0) this.db.run(`DELETE FROM ${TOUCHED}`);
    return rows.map((r) => ({ table: r.tbl, key: keyText(keyValues(r.key)) }));
  }

  /** Lignes écrites depuis le dernier relevé ; les notes restent. */
  touched(): { table: ExchangedTable; key: string; isNew: boolean }[] {
    return this.db.all<{ tbl: string; key: string; isNew: number }>(`SELECT tbl, key, old IS NULL AS isNew FROM ${TOUCHED}`).map((r) => ({ table: this.table(r.tbl), key: r.key, isNew: r.isNew === 1 }));
  }

  /** Effet net de la transaction en cours, par portée (l'équipe d'abord), et notes effacées. `projects` : portées ouvertes, par `openAs`. `open` : celles
   * de l'équipe et des administrateurs, si cette personne en est. */
  take(projects: ReadonlyMap<string, string>, open: OpenScopes): Captured[] {
    const touched = this.db.all<{ tbl: string; key: string; old: string | null }>(`SELECT tbl, key, old FROM ${TOUCHED}`);
    if (touched.length === 0) return [];
    this.db.run(`DELETE FROM ${TOUCHED}`);
    const out = new Collected(this.catalog);
    const purging = touched.some((t) => t.tbl === 'trash_purges' && t.old === null);
    const gone = new Set(purging ? touched.flatMap((t) => (t.old === null || this.read(this.table(t.tbl), keyText(keyValues(t.key))) ? [] : [String(keyValues(t.key)[0])])) : []);
    /** Projets effacés en entier : une seule ligne le dit, le reste part avec elle. */
    const erased = new Set<string>();
    /** Tous, partagés ou non : les arbitrages en gardaient peut-être quelque chose. */
    const projectsGone = new Set<string>();
    /** Parmi eux, ceux qui vivent encore ailleurs. */
    const copies = new Set<string>();
    for (const t of touched) {
      if (t.tbl !== 'projects' || t.old === null || this.read(this.table('projects'), t.key)) continue;
      const project = String(keyValues(t.key)[0]);
      projectsGone.add(project);
      if (isErasureToTell(this.db, project)) {
        if (!isWholeHere(this.db, this.register.owners(), project, this.register.writer()?.memberId ?? null)) copies.add(project);
        else if (open.admins) out.add(ADMINS, erasedProjectRow(project));
        else noteErasure(this.db, project);
      }
      const scope = projects.get(openAs('project', project));
      if (scope === undefined) continue;
      erased.add(scope).add(projects.get(openAs('time', project)) ?? '');
      out.add(scope, { table: 'projects', key: keyValues(t.key), kind: 'purge', cells: [] });
    }
    for (const t of touched) {
      const table = this.table(t.tbl);
      const key = keyText(keyValues(t.key));
      const old = t.old === null ? null : (JSON.parse(t.old) as Row);
      const now = this.read(table, key);
      const known = homeOf(this.db, this.register, table, key, now ?? old);
      const scope = known ?? (now ? this.scopeOf(table, now, projects, open) : null);
      if (scope === null || erased.has(scope) || staysPersonal(this.register, table, (now ?? old)!)) continue;
      if (known === null && now && this.staysWithAuthor(table, now, open)) continue;
      const before = old && table.travels(old) ? old : null;
      const after = now && table.travels(now) ? now : null;
      if (table.name === 'events') {
        // Le Journal ne change pas ; un contenu effacé pour de bon l'est partout.
        if (after && known === null) out.add(scope, this.insert(table, after));
        else if (purging && after && known !== null && isErased(after) && !(before && isErased(before))) out.add(scope, { table: 'events', key: keyValues(key), kind: 'purge', cells: [] });
        continue;
      }
      // Chaque administrateur retire lui-même un projet effacé de ses arbitrages.
      const rest = before && table.scope === 'admins' ? rowWithoutProjects(table.name, before, projectsGone) : before;
      if (known !== null && before && copies.size > 0 && table.scope === 'admins' && rowWithoutProjects(table.name, before, copies) !== before) this.stillCited.push({ scope: known, table: table.name, key });
      if (!after) {
        if (known === null || !old || (before && !rest)) continue;
        // Les temps suivent leur élément, effacé dans la portée du projet (`entryOf`, `tidyTimes`). Dits à part, ils partiraient même si l'équipe refusait
        // cet effacement.
        if (purging && table.scope === 'time') continue;
        const kind = purging ? 'purge' : 'delete';
        out.add(scope, { table: table.name, key: keyValues(key), kind, cells: [] });
        // La même ligne saisie deux fois : retirer celle qu'on voit retire aussi celle qu'elle cachait.
        // Deux périodes qui se chevauchent sont deux décisions : retirer l'une montre l'autre.
        if (table.unique.some((u) => u.kind === 'apart')) continue;
        for (const twin of this.hiddenBy(scope, table.name, key)) out.add(scope, { table: table.name, key: keyValues(twin), kind, cells: [] });
        continue;
      }
      // Les méthodes fournies viennent avec le logiciel : seule leur présence part, quand un projet s'en sert.
      if (table.name === 'method_versions' && after.origin === 'builtin') continue;
      if (known === null || !before) {
        out.add(scope, this.insert(table, after));
        continue;
      }
      // Un instantané dont l'effacement a retiré des objets : chacun fait ce retrait chez lui, il ne se renvoie pas à chaque fois en entier.
      const base = purging && table.scrubbed.length > 0 ? { ...before, ...Object.fromEntries(table.scrubbed.map((c) => [c, scrubbed(before[c] ?? null, gone)])) } : (rest ?? before);
      const cells = changedCells(table, this.translate(table, base), this.translate(table, after));
      if (cells.length > 0) out.add(scope, { table: table.name, key: keyValues(key), kind: 'update', cells });
    }
    return this.finish(out);
  }

  /** Contenu d'une portée, comme s'il venait d'être créé. `shown` : ce que l'équipe en montre déjà ; seul l'écart part. */
  whole(of: TeamScope, shown: readonly { table: ExchangedTable; key: string; row: Row }[] = [], teamId: () => string = () => ''): Captured[] {
    const scope = teamScopeKey(of);
    const project = projectOf(of);
    const out = new Collected(this.catalog);
    const there = new Set(shown.map(({ table, key }) => `${table.name} ${key}`));
    /** Ce qui a une corbeille ne disparaît que par une suppression définitive, avec tout ce qui en dépend. */
    const erased = new Set<string>();
    for (const { table, key, row } of shown) {
      const now = this.read(table, key);
      if (table.name === 'events') {
        if (now && isErased(now) && !isErased(row)) out.add(scope, { table: 'events', key: keyValues(key), kind: 'purge', cells: [] });
        continue;
      }
      if (!now) {
        if (table.scope === 'time' && typeof row.item_id === 'string' && !this.db.get('SELECT 1 AS x FROM items WHERE id = ?', row.item_id)) continue;
        const purged = table.trash !== null || table.references.some((r) => r.required && r.from.some((c) => erased.has(String(row[c]))));
        if (purged && table.key.length === 1) erased.add(String(keyValues(key)[0]));
        out.add(scope, { table: table.name, key: keyValues(key), kind: purged ? 'purge' : 'delete', cells: [] });
      }
      const cells = now ? changedCells(table, this.translate(table, row), this.translate(table, now)) : [];
      if (cells.length > 0) out.add(scope, { table: table.name, key: keyValues(key), kind: 'update', cells });
    }
    const only = new Map(project === null ? [] : [[openAs(of.kind as ExchangedTable['scope'], project), scope]]);
    for (const table of this.catalog.tables) {
      if (table.scope !== of.kind) continue;
      const direct = table.paths[0] && !table.paths[0].via ? table.paths[0].column : null;
      const rows = direct ? this.db.all<Row>(`SELECT * FROM ${q(table.name)} WHERE ${q(direct)} = ? ORDER BY rowid`, project) : this.db.all<Row>(`SELECT * FROM ${q(table.name)}`);
      for (const row of rows) {
        // Une case prise sur la fiche d'un autre projet n'est pas une saisie d'ici.
        if (table.scope === 'time' && typeof row.item_id === 'string' && this.db.get('SELECT 1 AS x FROM items WHERE id = ? AND project_id <> ?', row.item_id, project)) continue;
        if (!table.travels(row) || staysPersonal(this.register, table, row) || (table.name === 'method_versions' && row.origin === 'builtin')) continue;
        const open: OpenScopes = { team: of.kind === 'team', admins: of.kind === 'admins', isAdmin: true, adds: () => true, teamId };
        if (!there.has(`${table.name} ${keyOf(table, row)}`) && this.staysWithAuthor(table, row, open)) continue;
        if (this.scopeOf(table, row, only, open) === scope && !there.has(`${table.name} ${keyOf(table, row)}`)) out.add(scope, this.insert(table, row));
      }
    }
    return this.finish(out);
  }

  read(table: ExchangedTable, key: string): Row | null {
    return this.db.get<Row>(`SELECT * FROM ${q(table.name)} WHERE ${table.key.map((c) => `${q(c)} = ?`).join(' AND ')}`, ...keyValues(key)) ?? null;
  }

  /**
   * Ce que l'équipe n'a pas encore, et qui reste chez son auteur (D-660) : il sert à ses propres projets, et l'équipe n'a rien à en dire. Un modèle de
   * document part avec sa première version publiée, ou avec ce qui le cite : `finish` le joint alors.
   */
  private staysWithAuthor(table: ExchangedTable, row: Row, open: OpenScopes): boolean {
    switch (table.name) {
      case 'portfolio_criteria':
      case 'document_charter':
        // Celui d'un administrateur est celui de l'équipe.
        return !open.isAdmin;
      case 'message_templates':
      case 'diagram_templates':
      case 'project_templates':
      case 'work_templates':
        // Celui qui vient d'une autre équipe n'a pas été proposé à celle-ci.
        return row.team_id !== open.teamId();
      case 'document_templates':
        return true;
      case 'document_template_versions':
      case 'document_template_links':
        return !this.register.knows('team', 'document_templates', keyText([row.template_id!])) && !open.adds();
      default:
        return false;
    }
  }

  /** Portée d'une ligne : l'équipe, ses administrateurs, ou le projet partagé auquel mènent tous ses chemins. */
  private scopeOf(table: ExchangedTable, row: Row, projects: ReadonlyMap<string, string>, open: OpenScopes): string | null {
    if (table.scope === 'team') return open.team ? 'team' : null;
    if (isAdminTable(table.name)) {
      // Une décision sur une demande des administrateurs est à eux : qui ne l'est plus ne la prend pas pour lui seul.
      const isTheirs = table.references.some((r) => r.required && isAdminTable(r.table) && this.register.knows(ADMINS, r.table, keyText(r.from.map((c) => row[c]!))));
      return open.admins || isTheirs ? ADMINS : null;
    }
    const found = new Set(projectsOf(this.db, table, row).map((p) => (p === null ? null : (projects.get(openAs(table.scope, p)) ?? null))));
    return found.size === 1 ? [...found][0]! : null;
  }

  private table(name: string): ExchangedTable {
    return this.catalog.byName.get(name)!;
  }

  /** Un numéro d'événement est propre au poste : l'identifiant de l'événement part à sa place. */
  private translate(table: ExchangedTable, row: Row): Row {
    const c = table.eventNumber;
    if (c === null || row[c] === null || row[c] === undefined) return row;
    return { ...row, [c]: this.db.get<{ id: string }>('SELECT id FROM events WHERE seq = ?', row[c])?.id ?? null };
  }

  private insert(table: ExchangedTable, raw: Row): TeamRow {
    const row = this.translate(table, raw);
    return { table: table.name, key: table.key.map((c) => row[c] as string | number), kind: 'insert', cells: table.columns.flatMap((c) => cellsOf(table, c, undefined, row[c] ?? null)) };
  }

  private hiddenBy(scope: string, table: string, key: string): string[] {
    return this.db.all<{ key: string }>('SELECT key FROM team_aside WHERE scope = ? AND tbl = ? AND by_key = ? AND hidden = 1', scope, table, key).map((r) => r.key);
  }

  /** Ajoute ce que l'équipe ne connaît pas encore et dont les lignes ont besoin (méthode, modèle), puis met les textes longs à part. */
  private finish(out: Collected): Captured[] {
    const pending = [...out.all()];
    for (let at = 0; at < pending.length; at++) {
      const { table, row } = pending[at]!;
      if (row.kind === 'delete' || row.kind === 'purge') continue;
      const values = Object.fromEntries(row.cells.flatMap((c) => (c.key === undefined && 'value' in c ? [[c.column, c.value]] : []))) as Row;
      for (const r of table.references) {
        const target = this.table(r.table);
        if (target.scope !== 'team' || r.from.some((c) => values[c] === null || values[c] === undefined)) continue;
        const wanted = this.parent(target, r, values);
        if (!wanted || (!target.travels(wanted) && !r.required) || out.has('team', target.name, keyOf(target, wanted)) || this.register.knows('team', target.name, keyOf(target, wanted))) continue;
        const adopt = (of: ExchangedTable, raw: Row): void => {
          const adopted = this.insert(of, raw);
          out.add('team', adopted);
          pending.push({ table: of, row: adopted });
        };
        adopt(target, wanted);
        // Un modèle entre avec toutes ses versions publiées : son nom seul ne servirait à personne.
        if (target.name !== 'document_templates') continue;
        const versions = this.table('document_template_versions');
        for (const v of this.db.all<Row>('SELECT * FROM document_template_versions WHERE template_id = ? ORDER BY version', wanted.id!))
          if (versions.travels(v) && !out.has('team', versions.name, keyOf(versions, v)) && !this.register.knows('team', versions.name, keyOf(versions, v))) adopt(versions, v);
      }
    }
    return out.scopes().map(({ scope, rows }) => {
      const files = new Map<string, number>();
      for (const row of rows) {
        const table = this.table(row.table);
        if (table.file) {
          const at = Object.fromEntries(row.cells.map((c) => [c.column, 'value' in c ? c.value : null]));
          const sha = at[table.file.sha256];
          if (typeof sha === 'string') files.set(sha, Number(at[table.file.size] ?? this.read(table, keyText(row.key))?.[table.file.size] ?? 0));
        }
        row.cells = this.withLargeApart(row.cells, files);
      }
      return { scope, rows, files: [...files].map(([sha256, size]) => ({ sha256, size })) };
    });
  }

  /** Fiches entières, comme si elles venaient d'être créées ; rien pour celles que l'équipe a déjà. */
  cards(people: Iterable<string>): Captured[] {
    const out = new Collected(this.catalog);
    for (const person of people) this.addCard(out, person);
    return this.finish(out);
  }
  private addCard(out: Collected, person: string): void {
    if (out.has('team', 'people', keyText([person])) || isTeamCard(this.register, person)) return;
    if (!this.read(this.table('people'), keyText([person]))) return;
    for (const name of PEOPLE_TABLES) for (const row of cardRows(this.db, this.table(name), person)) out.add('team', this.insert(this.table(name), row));
  }

  private parent(target: ExchangedTable, r: Reference, values: Row): Row | null {
    return this.db.get<Row>(`SELECT * FROM ${q(target.name)} WHERE ${r.to.map((c) => `${q(c)} = ?`).join(' AND ')}`, ...r.from.map((c) => values[c])) ?? null;
  }

  private withLargeApart(cells: TeamCell[], files: Map<string, number>): TeamCell[] {
    const sizes = cells.map((c) => ('value' in c && typeof c.value === 'string' ? c.value.length : 0));
    let total = sizes.reduce((a, b) => a + b, 0);
    // Du plus long au plus court : une ligne entière tient toujours dans un morceau.
    const apart = new Set(sizes.map((_, i) => i).sort((a, b) => sizes[b]! - sizes[a]!).filter((i) => {
      if (sizes[i]! <= TEAM_LIMITS.cellChars && total <= PART_BYTES / 3) return false;
      total -= sizes[i]!;
      return true;
    }));
    return cells.map((c, i) => {
      if (!apart.has(i) || !('value' in c)) return c;
      const text = String(c.value);
      const large = this.register.keepText(text);
      files.set(large, Buffer.byteLength(text));
      return { column: c.column, ...(c.key === undefined ? {} : { key: c.key }), large };
    });
  }
}

/** Lignes par portée, une au plus par clé. */
class Collected {
  private readonly byScope = new Map<string, Map<string, TeamRow>>();
  constructor(private readonly catalog: Catalog) {}
  add(scope: string, row: TeamRow): void {
    const rows = this.byScope.get(scope) ?? new Map<string, TeamRow>();
    rows.set(`${row.table} ${keyText(row.key)}`, row);
    this.byScope.set(scope, rows);
  }
  has(scope: string, table: string, key: string): boolean {
    return this.byScope.get(scope)?.has(`${table} ${key}`) ?? false;
  }
  *all(): Iterable<{ table: ExchangedTable; row: TeamRow }> {
    for (const rows of this.byScope.values()) for (const row of rows.values()) yield { table: this.catalog.byName.get(row.table)!, row };
  }
  scopes(): { scope: string; rows: TeamRow[] }[] {
    const order = new Map(this.catalog.tables.map((t, i) => [t.name, i]));
    return [...this.byScope]
      .map(([scope, rows]) => ({ scope, rows: [...rows.values()].sort((a, b) => order.get(a.table)! - order.get(b.table)!) }))
      .sort((a, b) => (a.scope === 'team' ? -1 : b.scope === 'team' ? 1 : a.scope < b.scope ? -1 : 1));
  }
}

const scrubbed = (text: Value, ids: ReadonlySet<string>): Value => (typeof text === 'string' ? (scrubPurgedJson(text, ids) ?? text) : text);

export const isErased = (row: Row): boolean => {
  try {
    return typeof row.data === 'string' && isPurgedEventData(JSON.parse(row.data));
  } catch {
    return false;
  }
};

/** Déclencheurs d'une table : la première valeur d'avant, une seule fois par clé et par transaction. */
function triggersOf(t: ExchangedTable): string {
  const key = (side: 'NEW' | 'OLD'): string => `json_array(${t.key.map((c) => `${side}.${q(c)}`).join(', ')})`;
  const all = t.eventNumber === null ? t.columns : [...new Set([...t.columns, t.eventNumber])];
  const old = `json_object(${all.map((c) => `'${c}', OLD.${q(c)}`).join(', ')})`;
  const note = (k: string, was: string, when = ''): string =>
    `INSERT INTO team_touched (tbl, key, old) SELECT '${t.name}', ${k}, ${was} WHERE NOT EXISTS (SELECT 1 FROM team_touched WHERE tbl = '${t.name}' AND key = ${k})${when};`;
  const moved = t.key.map((c) => `NEW.${q(c)} IS NOT OLD.${q(c)}`).join(' OR ');
  return `CREATE TEMP TRIGGER team_i_${t.name} AFTER INSERT ON main.${q(t.name)} BEGIN ${note(key('NEW'), 'NULL')} END;
    CREATE TEMP TRIGGER team_u_${t.name} AFTER UPDATE ON main.${q(t.name)} BEGIN ${note(key('OLD'), old)} ${note(key('NEW'), 'NULL', ` AND (${moved})`)} END;
    CREATE TEMP TRIGGER team_d_${t.name} AFTER DELETE ON main.${q(t.name)} BEGIN ${note(key('OLD'), old)} END;`;
}

const objectOf = (value: Value): Map<string, unknown> | null => {
  if (typeof value !== 'string') return null;
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? new Map(Object.entries(parsed)) : null;
  } catch {
    return null;
  }
};
/** Une clé plus longue que ce que permet une case, ou vide : la colonne part alors entière. */
const splits = (keys: Iterable<string>): boolean => [...keys].every((k) => k.length > 0 && k.length <= 200);

/** Cases d'une colonne ; `was` absent : toutes, sinon les seules clés changées. */
function cellsOf(table: ExchangedTable, column: string, was: Value | undefined, now: Value): TeamCell[] {
  if (!table.split.has(column)) return [{ column, value: now }];
  const after = objectOf(now);
  const before = was === undefined ? new Map<string, unknown>() : objectOf(was);
  if (!after || !before || !splits([...after.keys(), ...before.keys()]) || (was === undefined && after.size === 0)) return [{ column, value: now }];
  const out: TeamCell[] = [];
  for (const [key, value] of after) if (!before.has(key) || !jsonEqual(before.get(key), value)) out.push({ column, key, value: JSON.stringify(value) });
  for (const key of before.keys()) if (!after.has(key)) out.push({ column, key, value: null });
  return out;
}

function changedCells(table: ExchangedTable, before: Row, after: Row): TeamCell[] {
  const changed = new Set(table.columns.filter((c) => (before[c] ?? null) !== (after[c] ?? null) && !table.frozen.has(c)));
  for (const c of [...changed]) for (const x of table.together.get(c) ?? []) changed.add(x);
  return table.columns.filter((c) => changed.has(c)).flatMap((c) => cellsOf(table, c, before[c] ?? null, after[c] ?? null));
}

/** Découpe un relevé en morceaux qui tiennent dans un lot. */
export function partsOf(rows: readonly TeamRow[]): TeamRow[][] {
  const parts: TeamRow[][] = [[]];
  let size = 0;
  for (const row of rows) {
    const bytes = Buffer.byteLength(JSON.stringify(row));
    const last = parts[parts.length - 1]!;
    if (last.length > 0 && (size + bytes > PART_BYTES || last.length >= TEAM_LIMITS.rows)) {
      parts.push([row]);
      size = bytes;
    } else {
      last.push(row);
      size += bytes;
    }
  }
  return parts;
}
