/**
 * Base récupérée remise d'aplomb (D-1403) : ce que l'historique permet de refaire est refait, ce qui désigne une ligne perdue est détaché ou
 * retiré, et tout est compté. Une valeur que rien ne donne n'est jamais inventée : elle manque, et la personne le lit.
 */
import type { SalvagedThing } from '../../../../core/contracts/api/backup';
import type { Change } from '../../../../core/contracts/entities';
import { compareSemver, maxSemver } from '../../../../core/domain/semver';
import { BUILTIN_METHODS } from '../../../../core/methods/builtin';
import { instantOfId, rankForNewItem } from '../../../../core/domain/rank';
import { journalPlace } from '../../../../core/team/rights/journal-lines';
import { quoteIdent, type Db, type SqlValue } from '../../../db/sqlite';
import { checksumOf } from '../../../util/hash';
import { parseJson } from '../../../util/json';
import { CONTENTS_KEY_META, drawContentsKey } from '../../../workspace/contents-key';
import { extendEventChain, lastEventSeq } from '../../../workspace/event-chain';
import type { Filled } from './fill';

export interface Repaired {
  /** Projets et fiches perdus, refaits d'après l'historique. */
  rebuilt: SalvagedThing[];
  /** Perdus, et que l'historique ne permet pas de refaire. */
  lost: SalvagedThing[];
  /** Projets dont la méthode est perdue : la plus proche la remplace. */
  methods: { project: string; method: string; instead: string }[];
  /** L'Espace de travail était dans une équipe : il n'y est plus relié. */
  team: boolean;
  /** Clé des fichiers gardés par l'application perdue : ces fichiers ne se lisent plus. */
  filesKeyLost: boolean;
  /** Projets et fiches perdus dont plus rien ne dit même l'existence, sauf leur compte. */
  unknown: Map<string, number>;
  /** Lignes retirées parce qu'elles désignaient une ligne perdue, par table. */
  removed: Map<string, number>;
  /** Liens vidés : ils menaient à une ligne perdue. */
  unlinked: number;
}

interface Story {
  created: { at: string; by: string; projectId: string | null; data: Record<string, unknown> } | null;
  last: { at: string; by: string; projectId: string | null; ref: string | null };
  /** Dernière valeur connue de chaque champ changé depuis la création. */
  now: Map<string, unknown>;
  deletedAt: string | null;
  changes: number;
}

/** Ce que l'historique dit d'un projet ou d'une fiche ; `null` : rien. Une simple trace (D-1208), permise en Lecture, n'y change rien. */
function storyOf(db: Db, kind: 'item' | 'project', id: string): Story | null {
  const rows = db.all<{ at: string; actor_name: string | null; project_id: string | null; action: string; changes: string; data: string | null }>(
    'SELECT at, actor_name, project_id, action, changes, data FROM events WHERE entity_kind = ? AND entity_id = ? ORDER BY seq',
    kind,
    id,
  ).filter((r) => journalPlace(kind, r.action, 2) !== 'trace');
  if (rows.length === 0) return null;
  const story: Story = { created: null, last: { at: '', by: '', projectId: null, ref: null }, now: new Map(), deletedAt: null, changes: 0 };
  for (const r of rows) {
    const data = parseJson<Record<string, unknown> | null>(r.data, null) ?? {};
    const by = r.actor_name ?? '';
    if (r.action === 'created') story.created = { at: r.at, by, projectId: r.project_id, data };
    else if (r.action === 'deleted') story.deletedAt = r.at;
    else if (r.action === 'restored') story.deletedAt = null;
    for (const c of parseJson<Change[]>(r.changes, [])) story.now.set(c.field, c.after ?? null);
    if (r.action !== 'created') story.changes++;
    story.last = { at: r.at, by, projectId: r.project_id ?? story.last.projectId, ref: typeof data['ref'] === 'string' ? data['ref'] : story.last.ref };
  }
  return story;
}

/** Champs tels qu'ils étaient : ceux de la création, puis chaque changement. */
function fieldsOf(story: Story): Record<string, unknown> {
  const fields = { ...(story.created!.data['fields'] as Record<string, unknown> | undefined) };
  for (const [name, value] of story.now) {
    if (!name.startsWith('fields.')) continue;
    if (value === null) delete fields[name.slice('fields.'.length)];
    else fields[name.slice('fields.'.length)] = value;
  }
  return fields;
}

const text = (value: unknown): string | null => (typeof value === 'string' ? value : null);
const plain = (value: unknown): SqlValue => (typeof value === 'string' || typeof value === 'number' ? value : null);

/** Écrit une ligne neuve ; `false` : la structure la refuse (code ou référence déjà pris). */
function insert(db: Db, table: string, row: Record<string, SqlValue>): boolean {
  const names = Object.keys(row);
  try {
    db.run(`INSERT INTO ${quoteIdent(table)} (${names.map(quoteIdent).join(', ')}) VALUES (${names.map(() => '?').join(', ')})`, ...Object.values(row));
    return true;
  } catch (e) {
    if (String((e as { code?: unknown }).code).startsWith('SQLITE_CONSTRAINT')) return false;
    throw e;
  }
}

/** Colonnes d'une fiche que l'historique nomme autrement. */
const ITEM_COLUMNS = {
  title: 'title', state: 'state', phase: 'phase', parentId: 'parent_id', percentComplete: 'percent_complete', actualStart: 'actual_start', actualEnd: 'actual_end',
  constraintType: 'constraint_type', constraintDate: 'constraint_date', deadline: 'deadline',
} as const;

export class Repair {
  private readonly out: Repaired = { rebuilt: [], lost: [], methods: [], team: false, filesKeyLost: false, unknown: new Map(), removed: new Map(), unlinked: 0 };

  constructor(private readonly db: Db, private readonly filled: Filled, private readonly now: string) {}

  /** `identity` : ce que le fichier d'identité et le poste savent encore de l'Espace de travail. */
  run(identity: { id: string; createdAt: string; formatVersion: number; name: string }): Repaired {
    const { db } = this;
    db.transaction(() => {
      this.leaveTeam();
      this.identity(identity);
      this.methods();
      this.projects();
      this.items();
      this.counters();
      this.references();
      const whole = (table: string) => this.filled.tables.find((t) => t.name === table)?.whole !== false;
      // Des lignes du Journal manquent : la suite se rattache à ce qui reste, et l'événement de la récupération le dit.
      if ((!whole('events') || !whole('event_chain')) && this.has('event_chain')) {
        db.run('DELETE FROM event_chain');
        extendEventChain(db);
      }
      this.rules(); // en dernier : une chaîne posée ne s'efface plus
    });
    return this.out;
  }

  private has(table: string): boolean {
    return this.filled.tables.some((t) => t.name === table);
  }

  /** Un registre d'équipe troué ferait passer des lignes perdues pour des suppressions, chez les collègues aussi : la copie n'est plus dans l'équipe. */
  private leaveTeam(): void {
    const tables = this.filled.tables.map((t) => t.name).filter((n) => n.startsWith('team_'));
    this.out.team = tables.some((t) => this.db.get(`SELECT 1 AS x FROM ${quoteIdent(t)} LIMIT 1`) !== undefined);
    if (this.out.team) for (const t of tables) this.db.run(`DELETE FROM ${quoteIdent(t)}`);
  }

  private identity(known: { id: string; createdAt: string; formatVersion: number; name: string }): void {
    const put = (key: string, value: string) => this.db.run('INSERT INTO workspace_meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO NOTHING', key, value);
    put('id', known.id);
    put('name', known.name);
    put('created_at', known.createdAt);
    put('format_version', String(known.formatVersion));
    if (!this.has('stored_contents') || this.db.get('SELECT 1 AS x FROM workspace_meta WHERE key = ?', CONTENTS_KEY_META)) return;
    drawContentsKey(this.db);
    this.out.filesKeyLost = true;
  }

  private versions(key: string): string[] {
    return this.db.all<{ version: string }>('SELECT version FROM method_versions WHERE method_key = ?', key).map((r) => r.version);
  }

  /** Remet une version fournie avec le logiciel, à l'identique (`MethodService.installBuiltins`) ; `false` : elle n'en est pas une. */
  private putBuiltin(key: string, version: string): boolean {
    const def = BUILTIN_METHODS.find((m) => m.key === key && m.version === version);
    if (!def) return false;
    const by = 'Project OS';
    insert(this.db, 'method_versions', {
      method_key: key, version, status: 'published', origin: 'builtin', name: def.name, description: def.description, definition: JSON.stringify(def), checksum: checksumOf(def),
      created_at: this.now, created_by: by, published_at: this.now, published_by: by,
    });
    return true;
  }

  private methods(): void {
    for (const [key, version] of this.filled.lostKeys('method_versions')) this.putBuiltin(String(key), String(version));
    for (const p of this.db.all<{ id: string; name: string; method_key: string; method_version: string }>(
      'SELECT id, name, method_key, method_version FROM projects p WHERE NOT EXISTS (SELECT 1 FROM method_versions m WHERE m.method_key = p.method_key AND m.version = p.method_version)',
    )) {
      if (this.putBuiltin(p.method_key, p.method_version)) continue;
      const instead = this.nearest(p.id, p.method_key, p.method_version);
      this.db.run('UPDATE projects SET method_key = ?, method_version = ? WHERE id = ?', instead.key, instead.version, p.id);
      this.out.methods.push({ project: p.name, method: `${p.method_key} ${p.method_version}`, instead: `${instead.name} ${instead.version}` });
    }
  }

  /** La même méthode dans la version la plus proche, sinon la méthode qui connaît le plus de types des fiches du projet. */
  private nearest(projectId: string, key: string | null, version: string | null): { key: string; version: string; name: string } {
    const nameOf = (k: string, v: string) => this.db.get<{ name: string }>('SELECT name FROM method_versions WHERE method_key = ? AND version = ?', k, v)?.name ?? k;
    const same = key === null ? [] : this.versions(key);
    if (key !== null && same.length > 0) {
      const above = same.filter((v) => version !== null && compareSemver(v, version) > 0).sort(compareSemver)[0];
      const found = above ?? maxSemver(same)!;
      return { key, version: found, name: nameOf(key, found) };
    }
    const used = new Set(this.db.all<{ type_key: string }>('SELECT DISTINCT type_key FROM items WHERE project_id = ?', projectId).map((r) => r.type_key));
    const fit = (def: { itemTypes?: { key: string }[] }) => (def.itemTypes ?? []).filter((t) => used.has(t.key)).length;
    const newest = new Map<string, { version: string; fit: number }>();
    for (const m of this.db.all<{ method_key: string; version: string; definition: string }>("SELECT method_key, version, definition FROM method_versions WHERE status = 'published'")) {
      const seen = newest.get(m.method_key);
      if (seen && compareSemver(seen.version, m.version) >= 0) continue;
      newest.set(m.method_key, { version: m.version, fit: fit(parseJson(m.definition, {})) });
    }
    const best = [...newest].sort(([ka, a], [kb, b]) => b.fit - a.fit || Number(kb === 'builtin.simple') - Number(ka === 'builtin.simple'))[0];
    if (best) return { key: best[0], version: best[1].version, name: nameOf(best[0], best[1].version) };
    const builtin = maxSemver(BUILTIN_METHODS.filter((m) => m.key === 'builtin.simple').map((m) => m.version))!;
    this.putBuiltin('builtin.simple', builtin);
    return { key: 'builtin.simple', version: builtin, name: nameOf('builtin.simple', builtin) };
  }

  /**
   * Identifiants qui manquent à cette table. Ceux que l'index ne donne plus sont dans l'historique : une création dont le contenu y est encore
   * (`said`) n'a pas été effacée pour de bon. Sauf en équipe, où un projet peut avoir quitté cet ordinateur sans être effacé.
   */
  private lost(table: string, kind: 'item' | 'project', said: string): string[] {
    const { read, expected } = this.filled.tables.find((t) => t.name === table) ?? { read: 0, expected: 0 };
    const ids = new Set(this.filled.lostKeys(table).map(([key]) => String(key)));
    const more = () => (expected === null ? Infinity : expected - read - ids.size);
    if (!this.out.team && more() > 0) {
      const told = this.db.all<{ id: string }>(
        `SELECT entity_id AS id FROM events WHERE entity_kind = ? AND action = 'created' AND json_extract(data, ?) IS NOT NULL AND entity_id NOT IN (SELECT id FROM ${quoteIdent(table)}) ORDER BY seq`,
        kind,
        `$.${said}`,
      );
      for (const { id } of told) ids.add(id);
    }
    if (expected !== null && more() > 0) this.out.unknown.set(table, more());
    return [...ids];
  }

  /** Projets que l'index cite encore, ou auxquels des fiches se rattachent. */
  private projects(): void {
    const cited = this.db.all<{ id: string }>('SELECT DISTINCT project_id AS id FROM items WHERE project_id NOT IN (SELECT id FROM projects)').map((r) => r.id);
    let found = 0;
    for (const id of new Set([...this.lost('projects', 'project', 'method'), ...cited])) {
      const story = storyOf(this.db, 'project', id);
      const made = story?.created ?? null;
      const [, createdKey = null, createdVersion = null] = /^(.+)@([^@]+)$/.exec(text(made?.data['method']) ?? '') ?? [];
      const key = text(story?.now.get('methodKey')) ?? createdKey;
      const version = text(story?.now.get('methodVersion')) ?? createdVersion;
      const known = key !== null && version !== null && (this.versions(key).includes(version) || this.putBuiltin(key, version));
      const method = known ? { key: key!, version: version! } : this.nearest(id, key, version);
      const name = text(story?.now.get('name')) ?? text(made?.data['name']) ?? `Projet retrouvé ${++found}`;
      const roles = [...(story?.now ?? [])].flatMap(([field, person]) => (/^roles\.[^.]+$/.test(field) && typeof person === 'string' ? [[field.slice('roles.'.length), person] as const] : []));
      const row = {
        id, name, description: text(story?.now.get('description')) ?? '', method_key: method.key, method_version: method.version, status: text(story?.now.get('status')) ?? 'active',
        fields: JSON.stringify(made ? fieldsOf(story!) : {}), created_at: made?.at ?? this.now, created_by: made?.by ?? '', updated_at: story?.last.at ?? this.now, updated_by: story?.last.by ?? '',
        rev: 1 + (story?.changes ?? 0), current_phase: this.phaseOf(id, story), deleted_at: story?.deletedAt ?? null,
        role_assignments: roles.length > 0 ? JSON.stringify(Object.fromEntries(roles.sort(([a], [b]) => a.localeCompare(b)).map(([k, person]) => [k, { person, accountId: null, label: this.roleLabel(method, k) }]))) : null,
      };
      const code = story?.now.has('code') ? text(story.now.get('code')) : text(made?.data['code']);
      if (!insert(this.db, 'projects', { ...row, code }) && !insert(this.db, 'projects', { ...row, code: null })) {
        this.out.lost.push({ kind: 'project', name, ref: null, project: null });
        continue;
      }
      this.out[made ? 'rebuilt' : 'lost'].push({ kind: 'project', name, ref: code, project: null });
      if (!known) this.out.methods.push({ project: name, method: key === null ? '' : `${key} ${version}`, instead: `${this.nameOfMethod(method)} ${method.version}` });
    }
  }

  private nameOfMethod({ key, version }: { key: string; version: string }): string {
    return this.db.get<{ name: string }>('SELECT name FROM method_versions WHERE method_key = ? AND version = ?', key, version)?.name ?? key;
  }

  private roleLabel({ key, version }: { key: string; version: string }, role: string): string {
    const def = parseJson<{ projectRoles?: { key: string; label: string }[] }>(this.db.get<{ definition: string }>('SELECT definition FROM method_versions WHERE method_key = ? AND version = ?', key, version)?.definition ?? null, {});
    return def.projectRoles?.find((r) => r.key === role)?.label ?? role;
  }

  /** Étape en cours : la dernière que l'historique a écrite, sinon la première que le projet a ouverte. */
  private phaseOf(projectId: string, story: Story | null): string | null {
    const said = story?.now.get('currentPhase');
    if (said !== undefined) return text(said);
    if (!this.has('project_phases')) return null;
    return this.db.get<{ phase_key: string }>("SELECT phase_key FROM project_phases WHERE project_id = ? AND status = 'active' LIMIT 1", projectId)?.phase_key ?? null;
  }

  private items(): void {
    for (const id of this.lost('items', 'item', 'typeKey')) {
      const story = storyOf(this.db, 'item', id);
      const made = story?.created ?? null;
      const typeKey = text(made?.data['typeKey']);
      const ref = story?.last.ref ?? text(made?.data['ref']);
      const title = text(story?.now.get('title')) ?? text(made?.data['title']);
      const projectId = story?.last.projectId ?? made?.projectId ?? null;
      const project = projectId === null ? null : (this.db.get<{ name: string }>('SELECT name FROM projects WHERE id = ?', projectId)?.name ?? null);
      const thing: SalvagedThing = { kind: 'item', name: title ?? '', ref, project };
      const seq = Number(/\d+$/.exec(ref ?? '')?.[0] ?? NaN);
      if (!made || !typeKey || ref === null || title === null || project === null || !Number.isSafeInteger(seq)) {
        this.out.lost.push(thing);
        continue;
      }
      const columns = Object.fromEntries(Object.entries(ITEM_COLUMNS).map(([field, column]) => [column, plain(story!.now.has(field) ? story!.now.get(field) : made.data[field])]));
      const done = insert(this.db, 'items', {
        ...columns, id, project_id: projectId, type_key: typeKey, ref, seq, title, fields: JSON.stringify(fieldsOf(story!)), origin: JSON.stringify(made.data['origin'] ?? { kind: 'manual' }),
        created_at: made.at, created_by: made.by, updated_at: story!.last.at, updated_by: story!.last.by, rev: 1 + story!.changes, deleted_at: story!.deletedAt,
        rank: rankForNewItem(instantOfId(id) ?? Date.parse(made.at), seq), method_element: plain(made.data['methodElement']),
      });
      this.out[done ? 'rebuilt' : 'lost'].push(thing);
    }
  }

  /** Prochain numéro de chaque sorte de fiche : au-dessus de tous ceux que les fiches et l'historique citent. */
  private counters(): void {
    if (!this.has('ref_counters')) return;
    this.db.run(
      `INSERT INTO ref_counters (project_id, prefix, next)
       SELECT project_id, rtrim(rtrim(ref, '0123456789'), '-'), max(CAST(substr(ref, length(rtrim(ref, '0123456789')) + 1) AS INTEGER)) + 1
       FROM (SELECT project_id, ref FROM items UNION SELECT project_id, json_extract(data, '$.ref') FROM events WHERE entity_kind = 'item' AND action = 'created')
       WHERE project_id IN (SELECT id FROM projects) AND ref GLOB '*-[0-9]*' GROUP BY 1, 2
       ON CONFLICT (project_id, prefix) DO UPDATE SET next = excluded.next WHERE excluded.next > next`,
    );
  }

  /** Lignes qui désignent une ligne perdue : le lien est vidé s'il peut l'être, sinon la ligne part, et ce qui la désignait à son tour. */
  private references(): void {
    const { db } = this;
    for (;;) {
      const broken = db.all<{ table: string; rowid: number; fkid: number }>('PRAGMA foreign_key_check');
      if (broken.length === 0) return;
      for (const { table, rowid, fkid } of broken) {
        const from = db.all<{ id: number; from: string }>(`PRAGMA foreign_key_list(${quoteIdent(table)})`).filter((f) => Number(f.id) === Number(fkid)).map((f) => f.from);
        const strict = new Set(db.all<{ name: string; notnull: number; pk: number }>(`PRAGMA table_info(${quoteIdent(table)})`).flatMap((c) => (c.notnull || c.pk ? [c.name] : [])));
        const free = from.find((c) => !strict.has(c));
        if (free !== undefined && this.cleared(table, free, rowid)) {
          this.out.unlinked++;
          continue;
        }
        this.out.removed.set(table, (this.out.removed.get(table) ?? 0) + db.run(`DELETE FROM ${quoteIdent(table)} WHERE rowid = ?`, rowid).changes);
      }
    }
  }

  private cleared(table: string, column: string, rowid: number): boolean {
    try {
      this.db.run(`UPDATE ${quoteIdent(table)} SET ${quoteIdent(column)} = NULL WHERE rowid = ?`, rowid);
      return true;
    } catch (e) {
      if (String((e as { code?: unknown }).code).startsWith('SQLITE_CONSTRAINT')) return false;
      throw e;
    }
  }

  /** Règles de la base remises. Celles qui tiennent la liste des contenus d'abord : un trou de cette liste se refait en les faisant jouer. */
  private rules(): void {
    const { triggers, tables } = this.filled;
    const citing = triggers.filter((t) => t.name === `${t.table}_content_changed`);
    for (const t of citing) this.db.exec(t.sql);
    if (tables.find((t) => t.name === 'stored_contents')?.whole === false) {
      for (const t of citing) {
        const column = /\bUPDATE OF (\w+)/i.exec(t.sql)?.[1];
        if (column) this.db.run(`UPDATE ${quoteIdent(t.table)} SET ${quoteIdent(column)} = ${quoteIdent(column)}`);
      }
    }
    for (const t of triggers) if (!citing.includes(t)) this.db.exec(t.sql);
  }
}

/** Trace de la récupération, chaînée au Journal. */
export function recordSalvage(db: Db, e: { id: string; at: string; actor: { id: string; name: string }; workspaceId: string; data: Record<string, unknown> }): void {
  db.transaction(() => {
    const before = lastEventSeq(db);
    db.run(
      `INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes, data, correlation_id) VALUES (?, ?, ?, ?, NULL, 'workspace', ?, 'backup.salvaged', '[]', ?, NULL)`,
      e.id, e.at, e.actor.id, e.actor.name, e.workspaceId, JSON.stringify(e.data),
    );
    extendEventChain(db, before);
  });
}
