/**
 * Plusieurs personnes dans une même case, ou sur une même tâche d'un planning (D-1525 ; UC-06, UC-18). Noyau pur.
 *
 * Un élément n'a qu'un responsable (D-613). La première personne du fichier le devient ; les autres reçoivent leur part de la charge
 * (`resources.assign`), quand le type en porte une. Sinon l'aperçu nomme celles qui ne sont pas reprises. Avant, le texte entier devenait une
 * personne qui n'existe pas.
 */
import type { ImportDecision, ImportRowPreview, ImportRowStatus, ImportWarningCode } from '../contracts/api/imports';
import type { FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { findType } from '../domain/method-model';
import { formatPlainNumber } from '../domain/number-format';
import { foldText } from '../domain/text';
import { ASSIGNMENT_PARTS_MAX, restOf } from '../resources';
import type { CsvTable } from './csv';

/** Personne lue, avec son poids dans la tâche (heures, ou part de son temps) ; `null` : le fichier ne le dit pas. */
export interface PersonShare {
  name: string;
  weight: number | null;
}

/** Ce qu'un planning dit des ressources d'une tâche. `things` : matériels et coûts, qui ne sont pas des personnes. */
export interface TaskPeople {
  people: PersonShare[];
  things: string[];
}

/** Case lue. `doubt` : le texte ressemble à plusieurs noms, sans que rien ne le prouve ; il reste un seul nom. */
export interface PeopleCell extends TaskPeople {
  doubt: boolean;
}

/* ------------------------------------------------------------------------------------------------------- Lecture d'une case */

/** Nom comparé sans casse, accents ni espaces doublés : dans une même case, « KARIM HADDAD » et « Karim Haddad » sont une seule personne. */
export const nameKey = (name: string): string => foldText(name).replace(/\s+/g, ' ').trim();
const sameName = (a: string, b: string): boolean => nameKey(a) === nameKey(b);

/** Ces signes séparent toujours deux noms. */
const STRONG = /[;|\r\n]/;
/** Virgule ou barre isolée : deux noms, ou « Nom, Prénom ». */
const COMMA = /,|\s\/\s/;
/** Mot de liaison : deux noms, ou un service (« Achats et Marchés »). */
const AND = /\s+(?:et|and|&|\+)\s+/i;
/** « Camille Martin[50%] », comme Microsoft Project l'écrit dans un tableur. */
const UNITS = /\s*\[\s*(\d+(?:[.,]\d+)?)\s*%\s*\]$/;

const cut = (text: string, by: RegExp): string[] => text.split(by).map((x) => x.trim()).filter(Boolean);
const bare = (piece: string): string => piece.replace(UNITS, '').trim();
/** Texte sans ses parts de temps, que Microsoft Project ajoute aux noms. */
export const withoutUnits = (text: string): string => text.replace(/\s*\[\s*\d+(?:[.,]\d+)?\s*%\s*\]/g, '');
/** Deux à cinq mots, sans chiffre : un prénom et un nom. */
const isFullName = (piece: string): boolean => /^\S+(?:\s+\S+){1,4}$/.test(piece) && !/\d/.test(piece);

/**
 * Lecture d'une colonne de personnes. La colonne entière sert d'indice : un nom seul dans sa case prouve qu'il désigne quelqu'un, et une majorité de
 * « Martin, Camille » dit que la virgule n'y sépare pas deux personnes. Rien n'est deviné : sans preuve, la case reste un seul nom, avec un doute.
 * `listed` : le nom est celui d'une personne de la liste.
 */
export function peopleColumn(cells: readonly string[], listed: (name: string) => boolean): (raw: string) => PeopleCell {
  const entries = cells.flatMap((c) => cut(c, STRONG).map(bare));
  const alone = new Set(entries.filter((e) => !COMMA.test(e) && !AND.test(e)).map(nameKey));
  const known = (name: string) => listed(name) || alone.has(nameKey(name));
  const plausible = (name: string) => known(name) || isFullName(name);
  const listsNames = (() => {
    const pairs = [...new Set(entries)].map((e) => cut(e, COMMA)).filter((p) => p.length > 1);
    const lists = pairs.filter((p) => p.every(plausible)).length;
    return lists * 2 >= pairs.length;
  })();
  const joined = (entry: string, inList: boolean): { names: string[]; doubt: boolean } => {
    const names = cut(entry, AND);
    if (names.length < 2) return { names: [entry], doubt: false };
    const sure = names.every(known) || (names.every(plausible) && (inList || names.some(listed)));
    return sure ? { names, doubt: false } : { names: [entry], doubt: names.every(isFullName) && !listed(entry) };
  };
  const separate = (entry: string): { names: string[]; doubt: boolean } => {
    const names = cut(entry, COMMA);
    // Une part de temps en fin de nom ne se trouve que dans une liste de ressources.
    if (names.length > 1 && names.some((n) => UNITS.test(n))) return { names, doubt: false };
    if (names.length > 1 && (names.every(listed) || (listsNames && names.every(plausible)))) {
      const read = names.map((n) => joined(n, true));
      return { names: read.flatMap((r) => r.names), doubt: false };
    }
    if (names.length > 1) return { names: [entry], doubt: !listed(entry) };
    return joined(entry, false);
  };
  return (raw) => {
    const read = cut(raw, STRONG).map(separate);
    const names = read.flatMap((r) => r.names);
    const units = names.map((n) => UNITS.exec(n)?.[1]);
    const said = units.some((u) => u !== undefined);
    const people = names.map((n, i) => ({ name: bare(n), weight: said ? Number((units[i] ?? '100').replace(',', '.')) : null })).filter((p) => p.name !== '');
    return { people, things: [], doubt: read.some((r) => r.doubt) };
  };
}

/** Une même personne n'y figure qu'une fois, sous son nom d'aujourd'hui ; ses poids s'ajoutent. */
export function uniquePeople(people: readonly PersonShare[], personName: ((name: string) => string) | undefined): PersonShare[] {
  const out: PersonShare[] = [];
  for (const p of people) {
    const name = personName?.(p.name) ?? p.name;
    const same = out.find((o) => sameName(o.name, name));
    if (same) same.weight = same.weight === null || p.weight === null ? null : same.weight + p.weight;
    else out.push({ name, weight: p.weight });
  }
  return out;
}

/** Ressource affectée à une tâche d'un planning : heures de travail et part de son temps, `null` si le fichier ne les donne pas. */
export interface TaskAssignment {
  name: string;
  /** Matériel ou coût. */
  thing: boolean;
  units: number | null;
  work: number | null;
}

/** Personnes d'une tâche d'après ses affectations : pesées par leurs heures, sinon par la part de leur temps, sinon sans poids. */
export function taskPeople(assigned: readonly TaskAssignment[]): TaskPeople | null {
  const people = assigned.filter((a) => !a.thing);
  const key = people.every((a) => (a.work ?? 0) > 0) ? 'work' : people.every((a) => a.units !== null && a.units >= 0) && people.some((a) => a.units! > 0) ? 'units' : null;
  const things = [...new Set(assigned.filter((a) => a.thing).map((a) => a.name))];
  return assigned.length ? { people: uniquePeople(people.map((a) => ({ name: a.name, weight: key ? a[key] : null })), undefined), things } : null;
}

/** Ressources d'une tâche écrites en un texte (MPX : « Camille Martin,Karim Haddad[50%] »). `names` : celles du fichier, dont une peut contenir le séparateur. */
export function namedResources(text: string, names: ReadonlySet<string>): TaskAssignment[] {
  const pieces = cut(text, /[,;]/);
  const out: TaskAssignment[] = [];
  for (let i = 0; i < pieces.length; ) {
    // Le nom le plus long qui figure dans la liste des ressources ; à défaut, le morceau seul.
    const taken = [4, 3, 2].find((n) => i + n <= pieces.length && names.has(nameKey(bare(pieces.slice(i, i + n).join(', '))))) ?? 1;
    const read = pieces.slice(i, i + taken).join(', ');
    const units = UNITS.exec(read)?.[1];
    out.push({ name: bare(read), thing: false, units: units === undefined ? 1 : Number(units.replace(',', '.')) / 100, work: null });
    i += taken;
  }
  return out.filter((a) => a.name !== '');
}

interface MpxPart {
  fieldIds: readonly number[];
  table: { rows: readonly { cells: readonly string[] }[] };
}

/** Personnes des tâches d'un MPX (champ 72), lues avec les noms de sa table des ressources (champ 1). */
export function mpxPeople(tasks: MpxPart, resources: MpxPart): CsvTable['planningPeople'] {
  const column = tasks.fieldIds.indexOf(72);
  const nameAt = resources.fieldIds.indexOf(1);
  const names = new Set(nameAt < 0 ? [] : resources.table.rows.map((r) => nameKey(r.cells[nameAt] ?? '')));
  return column < 0 ? undefined : { column, tasks: tasks.table.rows.map((r) => taskPeople(namedResources(r.cells[column] ?? '', names))) };
}

/** Personnes de chaque case d'un tableau. Un planning les donne à part (`planningPeople`) ; ailleurs, elles se lisent dans le texte. */
export function peopleReader(table: CsvTable, listed: (name: string) => boolean, personName: ((name: string) => string) | undefined): (row: number, column: number) => PeopleCell {
  const columns = new Map<number, (raw: string) => PeopleCell>();
  return (row, column) => {
    if (column === table.planningPeople?.column) {
      const task = table.planningPeople.tasks[row];
      return { people: uniquePeople(task?.people ?? [], personName), things: task?.things ?? [], doubt: false };
    }
    let read = columns.get(column);
    if (!read) columns.set(column, (read = peopleColumn(table.rows.map((r) => r.cells[column] ?? ''), listed)));
    const cell = read(table.rows[row]?.cells[column] ?? '');
    return { ...cell, people: uniquePeople(cell.people, personName) };
  };
}

/* ------------------------------------------------------------------------------------------------------------- Partage de la charge */

export interface NamedPart {
  name: string;
  percent: number;
}

/** Parts des personnes après la première, à qui le reste revient ; `left` : sans aucune part, ou au-delà du nombre permis. */
export function partsOfPeople(people: readonly PersonShare[]): { parts: NamedPart[]; left: string[]; even: boolean } {
  const [first, ...others] = people;
  if (!first) return { parts: [], left: [], even: true };
  const weight = (p: PersonShare) => p.weight ?? 1;
  const kept = others.filter((p) => weight(p) > 0).slice(0, ASSIGNMENT_PARTS_MAX);
  const total = [first, ...kept].reduce((n, p) => n + weight(p), 0);
  const parts = kept.map((p) => ({ name: p.name, percent: Math.floor((weight(p) / total) * 10000 + 1e-6) / 100 })).filter((p) => p.percent > 0);
  // Un responsable sans part dans le fichier n'en reçoit pas par l'arrondi.
  if (weight(first) === 0 && parts[0]) parts[0].percent = Math.round((parts[0].percent + restOf(parts)) * 100) / 100;
  return { parts, left: others.filter((p) => !parts.some((q) => q.name === p.name)).map((p) => p.name), even: kept.every((p) => Math.abs(weight(p) - weight(first)) < 1e-6) };
}

/** Partage complet d'un élément : le responsable et le reste qui lui revient, puis les parts des autres. */
export function fullShares(owner: string | null, parts: readonly NamedPart[]): NamedPart[] {
  const own = parts.filter((p) => owner !== null && sameName(p.name, owner)).reduce((n, p) => n + p.percent, 0);
  const others = parts.filter((p) => owner === null || !sameName(p.name, owner));
  return [...(owner !== null ? [{ name: owner, percent: Math.round((own + restOf(parts)) * 100) / 100 }] : []), ...others];
}

export const sharesText = (shares: readonly NamedPart[]): string => shares.map((p) => `${p.name} ${formatPlainNumber(p.percent)} %`).join(', ');

const samePeople = (a: readonly NamedPart[], b: readonly NamedPart[]) => a.length === b.length && a.every((p) => b.some((q) => sameName(p.name, q.name)));
/** Au centième près : une part passe par des unités arrondies dans le fichier. */
export const sameShares = (a: readonly NamedPart[], b: readonly NamedPart[]) =>
  samePeople(a, b) && a.every((p) => b.some((q) => sameName(p.name, q.name) && Math.abs(p.percent - q.percent) < 0.021));

export interface ShareRules {
  /** Champ du responsable de chaque type qui porte une charge. */
  fields: ReadonlyMap<string, string>;
  /** Parts d'aujourd'hui, par élément. */
  current: ReadonlyMap<string, readonly NamedPart[]>;
  /** Vrai : la personne n'a pas le droit de partager la charge dans ce projet. */
  refused?: boolean;
}

/** « A, B et C ». */
export const namesList = (names: readonly string[]): string => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} et ${names.at(-1)}`);

/** Libellé du changement montré dans l'aperçu d'une mise à jour. */
export const SHARES_CHANGE_LABEL = 'Partage de la charge';

/** Ce qu'une ligne a lu dans ses colonnes de personnes : par champ, les personnes dans l'ordre. */
export type RowPeople = Map<string, PersonShare[]>;

interface SharedRow {
  index: number;
  status: ImportRowStatus;
  decision: ImportDecision | null;
  match: ImportRowPreview['match'];
  typeKey?: string;
  patch: FieldValues;
  changes: ImportRowPreview['changes'];
  warnings: string[];
  warningDetails: { code: ImportWarningCode; message: string }[];
  people?: RowPeople;
  shares?: NamedPart[];
}

/**
 * Mise à jour : le responsable d'aujourd'hui le reste s'il figure parmi les personnes du fichier. L'ordre des noms n'y est pas un choix : Planner et
 * Microsoft Project le changent d'un export à l'autre.
 */
export function keepOwner(people: RowPeople, patch: FieldValues, current: Item, rules: ShareRules | undefined): void {
  for (const [key, list] of people) {
    const owner = current.fields[key];
    const parts = (rules?.fields.get(current.typeKey) === key && rules.current.get(current.id)) || [];
    // Élément partagé sans responsable : l'export nomme les personnes des parts, aucune n'en devient responsable au retour.
    if ((owner ?? '') === '' && parts.length === list.length && list.every((p) => parts.some((q) => sameName(p.name, q.name)))) {
      people.delete(key);
      delete patch[key];
      continue;
    }
    const at = typeof owner === 'string' ? list.findIndex((p) => sameName(p.name, owner)) : -1;
    if (at < 0) continue;
    list.unshift(...list.splice(at, 1));
    patch[key] = current.fields[key]!;
  }
}

/** Pose le partage de chaque ligne gardée, et dit ce qui ne peut pas être repris. `planning` : le fichier est un planning. */
export function assignShares(rows: SharedRow[], def: MethodDefinition, typeKey: string, rules: ShareRules | undefined, current: (itemId: string) => Item | undefined, planning: boolean): void {
  for (const row of rows) {
    delete row.shares;
    if (!row.people || (row.status !== 'create' && row.status !== 'update' && row.status !== 'unchanged')) continue;
    const item = row.status === 'create' ? undefined : row.match ? current(row.match.itemId) : undefined;
    const type = findType(def, item?.typeKey ?? row.typeKey ?? typeKey);
    const warn = (message: string) => {
      row.warningDetails.push({ code: 'method_rule', message });
      row.warnings = row.warningDetails.map((w) => w.message);
    };
    for (const [key, people] of row.people) {
      const field = type?.fields.find((f) => f.key === key);
      if (!type || !field || people.length === 0) continue;
      const shares = rules?.fields.get(type.key) === key;
      const owner = people[0]!.name;
      const parts = (item && rules?.current.get(item.id)) ?? [];
      const kept = fullShares(owner, parts);
      if (people.length === 1) {
        if (planning && shares && kept.length > 1) warn(`Partage gardé : ${sharesText(kept)}. Dans le fichier, la tâche n’a plus que ${owner}.`);
        continue;
      }
      const wanted = partsOfPeople(people);
      const left = shares && !rules?.refused ? wanted.left : people.slice(1).map((p) => p.name);
      if (left.length) {
        const list = type.fields.find((f) => f.type === 'people' && !f.formula);
        warn(
          `Le fichier cite aussi ${namesList(left)} : ${left.length > 1 ? 'ces noms ne sont pas repris' : 'ce nom n’est pas repris'}. ` +
            (shares ? (rules?.refused ? 'Vous n’avez pas le droit de partager la charge dans ce projet.' : 'Aucun travail n’y est prévu à ce nom.') : `« ${field.label} » n’a qu’une personne.${list ? ` Pour garder tous les noms, reliez la colonne à « ${list.label} ».` : ''}`),
        );
      }
      if (!shares || rules?.refused || wanted.parts.length === 0) continue;
      const after = fullShares(owner, wanted.parts);
      if (item) {
        // Parts égales : le fichier ne fait que nommer les personnes. Un autre partage, réglé dans Project OS, reste.
        if (sameShares(kept, after) || (wanted.even && samePeople(kept, after))) continue;
        const was = item.fields[key];
        const before = fullShares(typeof was === 'string' && was !== '' ? was : null, parts);
        row.changes.push({ label: SHARES_CHANGE_LABEL, before: before.length > 1 ? sharesText(before) : '', after: sharesText(after) });
        if (row.status === 'unchanged') {
          row.status = 'update';
          row.decision = 'update';
        }
      }
      row.shares = after;
    }
  }
}
