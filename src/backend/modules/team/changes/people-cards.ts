/**
 * Fiches de personnes dont l'équipe a besoin (D-539). La liste des personnes d'un ordinateur est personnelle : fusions, retraits et noms y restent
 * l'affaire de chacun. En partent seulement :
 * - la fiche et la capacité de chaque **membre**, connues de toute l'équipe ;
 * - pour une autre personne citée par un temps, une affectation ou un visa d'un projet partagé, son nom et sa capacité, **avec ce projet seul**
 *   (`people_cited`) : qui n'a pas le projet ne les reçoit pas.
 * Jamais les autres noms de la liste ; son taux, fermé pour les seuls responsables du projet (D-544).
 *
 * Le nom désigne la personne : deux ordinateurs qui ajoutent « Marie Dupont » chacun de son côté donnent la même fiche.
 */
import { normalizeName, sameName } from '../../../../core/domain/workcal-resolve';
import { isPersonName } from '../../../../core/team/rights/values';
import { quoteIdent as q, type Db } from '../../../db/sqlite';
import { sha256 } from '../../../util/hash';
import { readJson } from '../../../util/json';
import type { ExchangedTable, Row } from './catalog';
import { keyText, keyValues, type Register } from './register';
import { TIME_TABLES } from './time-scope';

/** Tables d'une fiche, la fiche d'abord. */
export const PEOPLE_TABLES = ['people', 'resources_capacities'] as const;
const CARD = 'people';
const TEAM = 'team';
/** Noms et capacités des personnes citées, dans la portée des temps du projet. */
export const CITED = 'people_cited';
export const isCardTable = (table: string): boolean => (PEOPLE_TABLES as readonly string[]).includes(table);

/** Identifiant d'une fiche dans une équipe, le même sur chaque ordinateur ; sans celui de l'équipe, il ne dit rien du nom. */
export function cardIdOf(teamId: string, name: string): string {
  const h = sha256(`project-os/fiche\n${teamId}\n${normalizeName(name)}`);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Fiche d'un membre, présent ou parti. */
export const isTeamCard = (register: Register, person: string): boolean => register.knows(TEAM, CARD, keyText([person]));
/** D'autres ordinateurs connaissent cette fiche sous cet identifiant : il ne change plus. */
const isKnown = (db: Db, register: Register, person: string): boolean => isTeamCard(register, person) || db.get('SELECT 1 AS x FROM people_cited WHERE person_id = ?', person) !== undefined;

/** Personne que cite une ligne de temps, ou dont cette ligne est la fiche. */
export function personOf(table: ExchangedTable, row: Row): string | null {
  const person = table.name === CARD ? row.id : isCardTable(table.name) || table.name in TIME_TABLES ? row.person_id : null;
  return typeof person === 'string' ? person : null;
}
/** Une ligne d'une fiche reste ici tant que l'équipe n'a pas cette fiche. */
export const staysPersonal = (register: Register, table: ExchangedTable, row: Row): boolean => isCardTable(table.name) && !isTeamCard(register, personOf(table, row) ?? '');

/** Lignes d'une fiche, dans l'ordre de `PEOPLE_TABLES`. */
export const cardRows = (db: Db, table: ExchangedTable, person: string): Row[] => db.all<Row>(`SELECT * FROM ${q(table.name)} WHERE ${table.name === CARD ? 'id' : 'person_id'} = ?`, person);

/** Tables où une personne est désignée par sa fiche, et ce qui rend une ligne unique avec elle. */
const CITING: readonly { table: string; with: readonly string[]; add?: { sum: string; same?: string; most?: number } }[] = [
  { table: 'timesheets_entries', with: ['item_id', 'day'], add: { sum: 'quantity', same: 'unit' } },
  { table: 'resources_assignments', with: ['item_id'], add: { sum: 'percent', most: 100 } },
  { table: 'resources_capacities', with: ['unit', 'period'] },
  { table: 'resources_rates', with: [] },
  { table: 'resources_project_rates', with: ['project_id'] },
  { table: 'resources_known_people', with: [] },
  { table: 'people_aliases', with: ['alias'] },
  { table: 'people_skills', with: ['skill'] },
];

/** Tout ce qui citait la fiche `from` cite `to` ; la fiche `from` disparaît. Rend vrai si elle était la fiche « moi ». */
export function giveCard(db: Db, from: string, to: string): boolean {
  const me = db.get<{ me: number }>('SELECT me FROM people WHERE id = ?', from)?.me === 1;
  for (const c of CITING) {
    const twin = `t.person_id = ?${c.with.map((x) => ` AND t.${q(x)} = ${q(c.table)}.${q(x)}`).join('')}`;
    if (c.add) {
      const { sum, same, most = Number.MAX_SAFE_INTEGER } = c.add;
      const other = `SELECT t.${q(sum)} FROM ${q(c.table)} t WHERE ${twin}${same === undefined ? '' : ` AND t.${q(same)} = ${q(c.table)}.${q(same)}`}`;
      db.run(`UPDATE ${q(c.table)} SET ${q(sum)} = min(?, round(${q(sum)} + (${other}), 2)) WHERE person_id = ? AND EXISTS (${other})`, most, from, to, from);
      db.run(`DELETE FROM ${q(c.table)} WHERE person_id = ? AND EXISTS (${other})`, from, to);
    }
    // Ce que la fiche gardée dit déjà vaut ; le reste la suit.
    db.run(`UPDATE ${q(c.table)} SET person_id = ? WHERE person_id = ? AND NOT EXISTS (SELECT 1 FROM ${q(c.table)} t WHERE ${twin})`, to, from, to);
  }
  // Deux visas qui se chevauchent ne tiennent pas ensemble : celui de la fiche gardée vaut.
  for (const v of db.all<{ project_id: string; period_start: string; period_end: string }>('SELECT project_id, period_start, period_end FROM timesheets_visas WHERE person_id = ?', from)) {
    const at = [v.project_id, v.period_start, v.period_end];
    if (db.get('SELECT 1 AS x FROM timesheets_visas WHERE person_id = ? AND project_id = ? AND period_start <= ? AND ? <= period_end', to, v.project_id, v.period_end, v.period_start)) db.run('DELETE FROM timesheets_visas WHERE person_id = ? AND project_id = ? AND period_start = ? AND period_end = ?', from, ...at);
    else db.run('UPDATE timesheets_visas SET person_id = ? WHERE person_id = ? AND project_id = ? AND period_start = ? AND period_end = ?', to, from, ...at);
  }
  db.run('DELETE FROM people WHERE id = ?', from);
  return me;
}

/** Donne à une fiche d'ici, avant qu'elle ne parte, l'identifiant que l'équipe lui donnerait partout. Rend l'identifiant de la fiche. */
export function settleCard(db: Db, register: Register, teamId: string, person: string): string {
  if (isKnown(db, register, person)) return person;
  const card = db.get<{ name: string; me: number }>('SELECT name, me FROM people WHERE id = ?', person);
  if (!card) return person;
  const id = cardIdOf(teamId, card.name);
  // Pris par une fiche renommée depuis : celle-ci est une autre personne.
  if (id === person || isKnown(db, register, id) || db.get('SELECT 1 AS x FROM people WHERE id = ?', id)) return person;
  db.run('UPDATE people SET id = ? WHERE id = ?', id, person);
  giveCard(db, person, id);
  return id;
}

/** Une personne citée dans un projet. */
export interface Citation {
  person: string;
  project: string;
  /** Le nom ou la capacité viennent d'être changés ici : le projet les suit. Sinon, ce qu'il en dit déjà reste. */
  changed?: true;
}
const citing = (t: ExchangedTable): boolean => t.scope === 'time' && t.name !== CITED && t.key.includes('person_id');

/** Personnes que citent les lignes de temps d'un projet. */
export function peopleIn(db: Db, tables: readonly ExchangedTable[], project: string, changed?: true): Citation[] {
  const cited = tables.filter(citing).flatMap((t) => db.all<{ p: string }>(`SELECT DISTINCT person_id AS p FROM ${q(t.name)} WHERE project_id = ?`, project).map((r) => r.p));
  return [...new Set(cited)].map((person) => ({ person, project, ...(changed && { changed }) }));
}
/** Personnes que citent ces lignes dans ces projets, et projets où sont citées celles dont la fiche ou la capacité vient de changer. */
export function peopleAt(db: Db, touched: readonly { table: ExchangedTable; key: string }[], projects: ReadonlySet<string>): Citation[] {
  const out = new Map<string, Citation>();
  const add = (person: string, project: string, changed?: true): void => {
    const at = `${project} ${person}`;
    if (projects.has(project) && (changed || !out.has(at))) out.set(at, { person, project, ...(changed && { changed }) });
  };
  for (const { table, key } of touched) {
    if (isCardTable(table.name)) {
      const person = String(keyValues(key)[0]);
      // Citée par un autre seulement, une fiche d'ici reste privée : ce qui y change ne part pas.
      if (!isFollowed(db, person)) continue;
      for (const r of db.all<{ project_id: string }>('SELECT project_id FROM people_cited WHERE person_id = ?', person)) add(person, r.project_id, true);
    } else if (citing(table)) {
      const row = db.get<{ project_id: string }>(`SELECT project_id FROM ${q(table.name)} WHERE ${table.key.map((c) => `${q(c)} = ?`).join(' AND ')}`, ...keyValues(key));
      if (row) add(String(keyValues(key)[table.key.indexOf('person_id')]), row.project_id);
    }
  }
  return [...out.values()];
}

interface Capacity {
  unit: string;
  period: string;
  capacity: number;
}
const CAPACITIES = 'SELECT unit, period, capacity FROM resources_capacities WHERE person_id = ? ORDER BY unit, period';

/** Note avec chaque projet le nom et la capacité, tels qu'ils sont ici, des personnes citées qui ne sont pas de l'équipe. */
export function cite(db: Db, register: Register, cited: readonly Citation[], mayWrite: (project: string) => boolean): void {
  for (const { person, project, changed } of cited) {
    const card = isTeamCard(register, person) ? undefined : db.get<{ name: string }>('SELECT name FROM people WHERE id = ?', person);
    if (!card || !mayWrite(project)) continue;
    // Citée par quelqu'un d'ici, elle suit désormais ce que l'équipe en dit.
    db.run('UPDATE people SET followed = name WHERE id = ? AND followed IS NULL', person);
    db.run(
      `INSERT INTO people_cited (project_id, person_id, name, capacities) VALUES (?, ?, ?, ?)
       ON CONFLICT (project_id, person_id) DO ${changed ? 'UPDATE SET name = excluded.name, capacities = excluded.capacities WHERE name <> excluded.name OR capacities <> excluded.capacities' : 'NOTHING'}`,
      project, person, card.name, JSON.stringify(db.all<Capacity>(CAPACITIES, person)),
    );
  }
}

/** Avant d'écrire des lignes reçues ; rend ce qu'il reste à faire une fois qu'elles le sont. `mine` : la fiche du membre de cet ordinateur. */
export function beforeWriting(db: Db, register: Register, table: ExchangedTable, wants: readonly Row[], mine: () => string | null): (() => void) | null {
  if (table.name === CARD) return makeRoom(db, register, wants, mine);
  return table.name === CITED ? welcome(db, register, wants) : null;
}

/** Une fiche d'ici, inconnue des autres, qui porte le nom d'un membre reçu lui laisse la place ; « moi » ne la laisse qu'à ma propre fiche. */
function makeRoom(db: Db, register: Register, wants: readonly Row[], mine: () => string | null): () => void {
  let me: string | null = null;
  for (const { id, name } of wants) {
    // Un membre est une personne à part entière : une autre fiche d'ici ne porte plus son nom ni ses heures.
    for (const a of db.all<{ alias: string; person_id: string; absorbed_id: string | null }>('SELECT alias, person_id, absorbed_id FROM people_aliases')) {
      if (a.absorbed_id === id || sameName(a.alias, String(name))) db.run('DELETE FROM people_aliases WHERE alias = ?', a.alias);
    }
    const here = db.get<{ id: string; me: number }>('SELECT id, me FROM people WHERE name = ? AND id <> ?', name, id);
    if (!here || isKnown(db, register, here.id) || (here.me === 1 && mine() !== id)) continue;
    // Sa capacité est celle qu'il dit, pas celle notée ici avant qu'il entre.
    if (mine() !== id) db.run('DELETE FROM resources_capacities WHERE person_id = ?', here.id);
    if (giveCard(db, here.id, String(id))) me = String(id);
  }
  return () => {
    if (me !== null) db.run('UPDATE people SET me = 1 WHERE id = ?', me);
  };
}

/** Une personne citée dans un projet reçu entre dans la liste d'ici, sans rien changer de ce que cette liste en dit déjà, sauf sa capacité. */
function welcome(db: Db, register: Register, wants: readonly Row[]): () => void {
  const read = (w: Row): Row | undefined => db.get<Row>('SELECT name, capacities FROM people_cited WHERE project_id = ? AND person_id = ?', w.project_id, w.person_id);
  const before = wants.map((w) => {
    const was = read(w);
    // Déjà dans cette liste sans que ce projet la cite : la citer ne change ni son nom ni sa capacité, qu'un autre pourrait sinon écrire à l'aveugle.
    return [w, was, was === undefined && db.get('SELECT 1 AS x FROM people WHERE id = ?', w.person_id) !== undefined] as const;
  });
  return () => {
    for (const [want, was, mine] of before) {
      const now = read(want);
      const person = String(want.person_id);
      if (!now || isTeamCard(register, person)) continue;
      if (mine) continue;
      if (was?.name !== now.name) nameHere(db, register, person, String(now.name));
      if (was?.capacities !== now.capacities && isFollowed(db, person)) takeCapacities(db, person, listOf(was?.capacities), listOf(now.capacities));
    }
  };
}

/** Fiche venue d'un projet partagé, ou citée d'ici dans l'un d'eux. Les autres sont privées : rien de reçu ne les change. */
const isFollowed = (db: Db, person: string): boolean => db.get('SELECT 1 AS x FROM people WHERE id = ? AND followed IS NOT NULL', person) !== undefined;

function nameHere(db: Db, register: Register, person: string, raw: string): void {
  const name = normalizeName(raw);
  // Écrit par un autre ordinateur, sans les contrôles d'ici : ses heures restent, sans nom.
  if (person === '' || !isPersonName(raw)) return;
  // Fondue dans une autre fiche de cette liste : elle y reste.
  if (db.get('SELECT 1 AS x FROM people_aliases WHERE absorbed_id = ?', person)) return;
  const people = db.all<{ id: string; name: string; me: number }>('SELECT id, name, me FROM people');
  const aliases = db.all<{ alias: string; absorbed_id: string | null }>('SELECT alias, absorbed_id FROM people_aliases');
  const taken = (n: string): boolean => people.some((p) => sameName(p.name, n)) || aliases.some((a) => sameName(a.alias, n));
  const now = new Date().toISOString();
  if (people.some((p) => p.id === person)) {
    // Renommée par un autre : le nouveau nom se lit comme une autre écriture, et la liste d'ici garde le sien.
    if (!taken(name) && isFollowed(db, person)) db.run('INSERT INTO people_aliases (alias, person_id, position, confirmed_at, confirmed_by) SELECT ?, ?, coalesce(max(position), 0) + 1, ?, ? FROM people_aliases WHERE person_id = ?', name, person, now, 'Équipe', person);
    return;
  }
  const alias = aliases.find((a) => sameName(a.alias, name));
  if (alias && alias.absorbed_id === null) return void db.run('UPDATE people_aliases SET absorbed_id = ? WHERE alias = ?', person, alias.alias);
  const same = people.find((p) => sameName(p.name, name));
  if (same && same.me === 0 && !isKnown(db, register, same.id)) {
    db.run('UPDATE people SET id = ? WHERE id = ?', person, same.id);
    giveCard(db, same.id, person);
    return;
  }
  let free = name;
  for (let n = 2; taken(free); n++) free = `${name} (${n})`;
  db.run('INSERT INTO people (id, name, created_at, followed) VALUES (?, ?, ?, ?)', person, free, now, free);
}

function listOf(text: unknown): Capacity[] {
  if (typeof text !== 'string') return [];
  const list = readJson(text);
  return Array.isArray(list) ? (list as Partial<Capacity>[]).filter((c): c is Capacity => typeof c?.unit === 'string' && (c.period === 'week' || c.period === 'month') && Number.isFinite(c.capacity) && c.capacity! >= 0) : [];
}
/** Une capacité changée ou retirée ailleurs l'est ici, si c'est celle qui en venait : une autre a été dite ici ou dans un autre projet. */
function takeCapacities(db: Db, person: string, was: readonly Capacity[], now: readonly Capacity[]): void {
  for (const w of was) if (!now.some((n) => n.unit === w.unit && n.period === w.period)) db.run('DELETE FROM resources_capacities WHERE person_id = ? AND unit = ? AND period = ? AND capacity = ?', person, w.unit, w.period, w.capacity);
  for (const n of now) {
    const before = was.find((w) => w.unit === n.unit && w.period === n.period)?.capacity;
    const here = db.get<{ capacity: number }>('SELECT capacity FROM resources_capacities WHERE person_id = ? AND unit = ? AND period = ?', person, n.unit, n.period)?.capacity;
    if (before === n.capacity || (here !== undefined && here !== before)) continue;
    db.run(
      `INSERT INTO resources_capacities (person_id, unit, period, capacity, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, 'Équipe')
       ON CONFLICT (person_id, unit, period) DO UPDATE SET capacity = excluded.capacity, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
      person, n.unit, n.period, n.capacity, new Date().toISOString(),
    );
  }
}
