/**
 * Fiches de personnes dont l'équipe a besoin (D-539). La liste des personnes d'un ordinateur est personnelle : un nom n'en part que s'il compte dans un
 * projet partagé (un temps, une affectation, un visa) ou s'il est celui d'un membre. Partent alors sa fiche, ses autres écritures et sa capacité ;
 * jamais son taux, ni les autres noms de la liste.
 *
 * Le nom désigne la personne : deux ordinateurs qui ajoutent « Marie Dupont » chacun de son côté donnent la même fiche. Une fiche d'ici qui porte le nom
 * d'une fiche de l'équipe lui laisse donc la place, avec tout ce qui la citait.
 */
import type { TeamRow } from '../../../../core/contracts/team';
import { normalizeName } from '../../../../core/domain/workcal-resolve';
import { quoteIdent as q, type Db } from '../../../db/sqlite';
import { sha256 } from '../../../util/hash';
import type { ExchangedTable, Row } from './catalog';
import { keyText, keyValues, type Register } from './register';
import { TIME_TABLES } from './time-scope';

/** Tables d'une fiche, la fiche d'abord. */
export const PEOPLE_TABLES = ['people', 'people_aliases', 'resources_capacities'] as const;
const CARD = 'people';
const TEAM = 'team';
export const isCardTable = (table: string): boolean => (PEOPLE_TABLES as readonly string[]).includes(table);

/** Identifiant d'une fiche dans une équipe, le même sur chaque ordinateur ; sans celui de l'équipe, il ne dit rien du nom. */
export function cardIdOf(teamId: string, name: string): string {
  const h = sha256(`project-os/fiche\n${teamId}\n${normalizeName(name)}`);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export const isTeamCard = (register: Register, person: string): boolean => register.knows(TEAM, CARD, keyText([person]));

/** Personne que cite une ligne de temps, ou dont cette ligne est la fiche. */
export function personOf(table: ExchangedTable, row: Row): string | null {
  const person = table.name === CARD ? row.id : isCardTable(table.name) || table.name in TIME_TABLES ? row.person_id : null;
  return typeof person === 'string' ? person : null;
}
/** Une ligne d'une fiche reste ici tant que l'équipe n'a pas cette fiche. */
export const staysPersonal = (register: Register, table: ExchangedTable, row: Row): boolean => isCardTable(table.name) && !isTeamCard(register, personOf(table, row) ?? '');

/** Lignes d'une fiche, dans l'ordre de `PEOPLE_TABLES`. */
export const cardRows = (db: Db, table: ExchangedTable, person: string): Row[] => db.all<Row>(`SELECT * FROM ${q(table.name)} WHERE ${table.name === CARD ? 'id' : 'person_id'} = ?`, person);

/** Personnes que citent des lignes de temps d'un lot. */
export const citedBy = (table: ExchangedTable, row: TeamRow): string | null => {
  const at = table.scope === 'time' ? table.key.indexOf('person_id') : -1;
  return at < 0 || row.kind === 'delete' || row.kind === 'purge' ? null : String(row.key[at]);
};

/** Tables où une personne est désignée par sa fiche, et ce qui rend une ligne unique avec elle. */
const CITING: readonly { table: string; with: readonly string[]; add?: { sum: string; same?: string; most?: number } }[] = [
  { table: 'timesheets_entries', with: ['item_id', 'day'], add: { sum: 'quantity', same: 'unit' } },
  { table: 'resources_assignments', with: ['item_id'], add: { sum: 'percent', most: 100 } },
  { table: 'resources_capacities', with: ['unit', 'period'] },
  { table: 'resources_rates', with: [] },
  { table: 'resources_known_people', with: [] },
  { table: 'people_aliases', with: ['alias'] },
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
  if (isTeamCard(register, person)) return person;
  const card = db.get<{ name: string; me: number }>('SELECT name, me FROM people WHERE id = ?', person);
  if (!card) return person;
  const id = cardIdOf(teamId, card.name);
  // Pris par une fiche renommée ou retirée depuis : celle-ci est une autre personne.
  if (id === person || isTeamCard(register, id) || db.get('SELECT 1 AS x FROM people WHERE id = ?', id)) return person;
  db.run('UPDATE people SET id = ? WHERE id = ?', id, person);
  giveCard(db, person, id);
  return id;
}

/** Personnes que citent les lignes de temps d'un projet, ou seulement celles-ci. */
export function peopleIn(db: Db, tables: readonly ExchangedTable[], project: string): string[] {
  const cited = tables.filter((t) => t.scope === 'time' && t.columns.includes('person_id')).flatMap((t) => db.all<{ p: string }>(`SELECT DISTINCT person_id AS p FROM ${q(t.name)} WHERE project_id = ?`, project).map((r) => r.p));
  return [...new Set(cited)];
}
export function peopleAt(db: Db, touched: readonly { table: ExchangedTable; key: string }[], projects: ReadonlySet<string>): string[] {
  const out = new Set<string>();
  for (const { table, key } of touched) {
    const at = table.scope === 'time' ? table.key.indexOf('person_id') : -1;
    if (at < 0) continue;
    const row = db.get<{ project_id: string }>(`SELECT project_id FROM ${q(table.name)} WHERE ${table.key.map((c) => `${q(c)} = ?`).join(' AND ')}`, ...keyValues(key));
    if (row && projects.has(row.project_id)) out.add(String(keyValues(key)[at]));
  }
  return [...out];
}

/**
 * Avant de montrer des fiches reçues : une fiche d'ici, inconnue de l'équipe, qui porte le même nom leur laisse la place. Rend ce qu'il reste à faire
 * une fois les fiches écrites.
 */
export function makeRoom(db: Db, register: Register, table: ExchangedTable, wants: readonly Row[]): () => void {
  let me: string | null = null;
  for (const want of wants) {
    const person = personOf(table, want);
    const name = table.name === CARD ? want.name : table.name === 'people_aliases' ? want.alias : null;
    if (person === null || typeof name !== 'string') continue;
    if (table.name !== CARD && !db.get('SELECT 1 AS x FROM people WHERE id = ?', person)) continue;
    const here = db.get<{ id: string }>('SELECT id FROM people WHERE name = ? AND id <> ?', name, person);
    if (here && !isTeamCard(register, here.id) && giveCard(db, here.id, person)) me = person;
  }
  return () => {
    if (me !== null) db.run('UPDATE people SET me = 1 WHERE id = ?', me);
  };
}
