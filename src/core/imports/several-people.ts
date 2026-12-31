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
  /** Le fichier lui donne une part de son temps autre que le plein temps : le partage y est un choix. */
  part?: true;
}

/** Ce qu'un planning dit des ressources d'une tâche. `things` : matériels et coûts, qui ne sont pas des personnes. */
export interface TaskPeople {
  people: PersonShare[];
  things: string[];
}

/**
 * Case lue. `doubt` : le texte ressemble à plusieurs noms, sans que rien ne le prouve ; il reste un seul nom. `guess` : découpé d'après sa seule
 * forme, l'un des noms n'est connu ni de la liste, ni du fichier.
 */
export interface PeopleCell extends TaskPeople {
  doubt: boolean;
  guess: boolean;
}

/* ------------------------------------------------------------------------------------------------------- Lecture d'une case */

/** Nom comparé sans casse, accents ni espaces doublés : dans une même case, « KARIM HADDAD » et « Karim Haddad » sont une seule personne. */
export const nameKey = (name: string): string => foldText(name).replace(/\s+/g, ' ').trim();
const sameName = (a: string, b: string): boolean => nameKey(a) === nameKey(b);

/** Ces signes séparent toujours deux noms. */
const STRONG = /[;|\r\n]/;
/** Virgule (hors des crochets : « [0,5] ») ou barre : deux noms, ou « Nom, Prénom ». */
const COMMA = /,(?![^[\]]{0,40}\])|\//;
/** Mot de liaison : deux noms, ou un service (« Achats et Marchés »). */
const AND = / (?:et|and|&|\+) /i;

const cut = (text: string, by: RegExp): string[] => text.split(by).map((x) => x.trim()).filter(Boolean);
/** Espaces réduits à un seul : la suite de la lecture reste proportionnée à la taille de la case. */
const tidy = (text: string): string => text.replace(/[^\S\r\n]+/g, ' ');

/** Ce que Microsoft Project écrit après un nom dans un tableur : « [50%] », « [0,5] », ou « [3 m3] » pour un matériel. */
const INSIDE = /^ ?(\d{1,9}(?:[.,]\d{1,9})?) ?([^[\]]{0,40})$/;
interface Bracketed {
  name: string;
  /** Part du temps, en % ; `null` : non dite. */
  percent: number | null;
  /** Quantité d'un matériel : une autre unité, ou un nombre seul au-dessus de 1. */
  quantity: 'unit' | 'number' | null;
}
function bracketed(piece: string): Bracketed {
  const at = piece.endsWith(']') ? piece.lastIndexOf('[') : -1;
  const read = at < 0 || piece.length - at > 60 ? null : INSIDE.exec(piece.slice(at + 1, -1));
  if (!read) return { name: piece, percent: null, quantity: null };
  const [amount, unit] = [Number(read[1]!.replace(',', '.')), read[2]!.trim()];
  return { name: piece.slice(0, at).trim(), percent: unit === '%' ? amount : unit === '' ? amount * 100 : null, quantity: unit === '%' ? null : unit !== '' ? 'unit' : amount > 1 ? 'number' : null };
}
const bare = (piece: string): string => bracketed(piece).name;

/** Texte d'un champ « Plusieurs personnes », sans les parts de temps ni les matériels que Microsoft Project y met. */
export function withoutUnits(text: string): string {
  const pieces = tidy(text).split(/(,(?![^[\]]{0,40}\])|[;|\r\n])/);
  if (!pieces.some((x) => x.trimEnd().endsWith(']'))) return text;
  return pieces.filter((_, i) => i % 2 === 0).map((x) => bracketed(x.trim())).filter((x) => x.quantity !== 'unit').map((x) => x.name).join('; ');
}

const PARTICLES = new Set('de du des da das do dos di del della den der ten ter van von zu zur le la les el al bin ben ibn y e'.split(' '));
/** Deux à cinq mots, sans chiffre, dont aucun en minuscules hors particule : un prénom et un nom, pas « Chef de projet ». */
function isFullName(piece: string): boolean {
  if (piece.length > 200 || /\d/.test(piece)) return false;
  const words = piece.split(' ');
  return words.length >= 2 && words.length <= 5 && words.every((w, i) => !/^\p{Ll}/u.test(w) || /^\p{Ll}{1,2}['’]\p{Lu}/u.test(w) || (i < words.length - 1 && PARTICLES.has(w)));
}
/** « LE GOFF, Anne Marie » : un nom en capitales et un prénom, une seule personne. */
const surnameFirst = (names: readonly string[]): boolean => {
  const capitals = names.map((n) => n === n.toUpperCase() && n !== n.toLowerCase());
  return names.length === 2 && capitals[0] !== capitals[1];
};

/**
 * Lecture d'une colonne de personnes. La colonne entière sert d'indice : un nom seul dans sa case prouve qu'il désigne quelqu'un, et autant de
 * « Martin, Camille » que de listes dit que la virgule n'y sépare pas deux personnes. Une personne de la liste reste entière. Sans preuve, la case
 * reste un seul nom, avec un doute ; un découpage fait sur la seule forme des noms est dit aussi.
 * `listed` : le nom est celui d'une personne de la liste.
 */
export function peopleColumn(cells: readonly string[], listed: (name: string) => boolean): (raw: string) => PeopleCell {
  /** Morceaux d'une case ; ce qui n'a aucune lettre (« ? », un téléphone) n'est pas un nom à côté d'un autre. */
  const strong = (raw: string): string[] => {
    const all = cut(tidy(raw), STRONG);
    const named = all.filter((x) => /\p{L}/u.test(x));
    return named.length ? named : all;
  };
  const columns = cells.map(strong);
  const entries = columns.flat();
  /** « Martin, Camille[50%];Haddad, Karim » : le point-virgule sépare, la virgule est dans le nom. */
  const semicolons = columns.some((c) => c.length > 1 && c.some((x) => x.endsWith(']')));
  const alone = new Set(entries.map(bracketed).filter((e) => e.quantity === null && !COMMA.test(e.name) && !AND.test(e.name)).map((e) => nameKey(e.name)));
  const known = (name: string) => listed(name) || alone.has(nameKey(name));
  const plausible = (name: string) => known(name) || isFullName(name);
  const isList = (names: readonly string[]) => names.every((n) => plausible(n) || cut(n, AND).every(plausible)) && (names.every(known) || !surnameFirst(names));
  const listsNames = (() => {
    // Une barre sans espaces (« N/A ») ne compte que si elle sépare bien des noms.
    const pairs = [...new Set(entries)].flatMap((e) => ((names) => (names.length > 1 && (/,| \/ /.test(e) || isList(names)) ? [names] : []))(cut(e, COMMA).map(bare)));
    return pairs.filter(isList).length * 2 > pairs.length;
  })();
  type Read = { names: string[]; doubt?: boolean; guess?: boolean };
  const joined = (entry: string, inList: boolean): Read => {
    const names = cut(entry, AND);
    const read = names.map(bare);
    if (names.length < 2 || (listed(bare(entry)) && !read.every(listed))) return { names: [entry] };
    const sure = read.every(known) || (read.every(plausible) && (inList || read.some(listed)));
    return sure ? { names, guess: !read.every(known) } : { names: [entry], doubt: read.every(isFullName) };
  };
  const separate = (entry: string, single: boolean): Read => {
    const pieces = cut(entry, COMMA);
    const names = pieces.map(bare);
    if (pieces.length < 2) return pieces[0] === undefined ? { names: [] } : joined(pieces[0], false);
    const all = names.every(listed);
    if (!all && listed(bare(entry))) return { names: [entry] };
    // Microsoft Project colle ses noms à la virgule ; une part de temps ailleurs qu'à la fin ne se trouve que dans une liste.
    const units = !semicolons && (pieces.slice(0, -1).some((x) => bare(x) !== x) || (bare(pieces.at(-1)!) !== pieces.at(-1) && !/, /.test(entry)));
    if (!all && !(single && (units || (listsNames && isList(names))))) return { names: [entry], doubt: single ? /,| \/ /.test(entry) || isList(names) : isList(names) };
    const read = pieces.map((x) => joined(x, true));
    return { names: read.flatMap((r) => r.names), guess: !names.every(known) || read.some((r) => r.guess) };
  };
  return (raw) => {
    const parts = strong(raw);
    const read = parts.map((x) => separate(x, parts.length === 1));
    const found = read.flatMap((r) => r.names).map(bracketed).filter((x) => x.name !== '');
    const isThing = (x: Bracketed) => x.quantity !== null && !listed(x.name) && (x.quantity === 'unit' || !plausible(x.name));
    const people = found.filter((x) => !isThing(x));
    const said = people.some((x) => x.percent !== null);
    return {
      people: people.map((x) => ({ name: x.name, weight: said ? (x.percent ?? 100) : null, ...(x.percent !== null && x.percent !== 100 ? { part: true as const } : {}) })),
      things: found.filter(isThing).map((x) => x.name),
      doubt: read.some((r) => r.doubt === true),
      guess: read.some((r) => r.guess === true),
    };
  };
}

/** Une même personne (même `key`) n'y figure qu'une fois ; ses poids s'ajoutent. */
function merged(people: readonly PersonShare[], read: (name: string) => { name: string; key: string }): PersonShare[] {
  const out = new Map<string, PersonShare>();
  for (const p of people) {
    const { name, key } = read(p.name);
    const same = out.get(key);
    if (!same) out.set(key, { ...p, name });
    else {
      same.weight = same.weight === null || p.weight === null ? null : same.weight + p.weight;
      if (p.part) same.part = true;
    }
  }
  return [...out.values()];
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
  const partTime = (a: TaskAssignment) => a.units !== null && a.units > 0 && Math.abs(a.units - 1) > 0.001;
  // Les noms sont ceux de la table des ressources : comparés tels quels ici, réglés à la lecture (`peopleReader`).
  return assigned.length ? { people: merged(people.map((a) => ({ name: a.name, weight: key ? a[key] : null, ...(partTime(a) ? { part: true as const } : {}) })), (name) => ({ name, key: name })), things } : null;
}

/** Ressources d'une tâche écrites en un texte (MPX : « Camille Martin,Karim Haddad[50%] »). `names` : celles du fichier, dont une peut contenir le séparateur. */
export function namedResources(text: string, names: ReadonlySet<string>): TaskAssignment[] {
  const pieces = cut(tidy(text), /[,;](?![^[\]]{0,40}\])/);
  const out: TaskAssignment[] = [];
  for (let i = 0; i < pieces.length; ) {
    // Le nom le plus long qui figure dans la liste des ressources ; à défaut, le morceau seul.
    const taken = [4, 3, 2].find((n) => i + n <= pieces.length && names.has(nameKey(bare(pieces.slice(i, i + n).join(', '))))) ?? 1;
    const read = bracketed(pieces.slice(i, i + taken).join(', '));
    out.push({ name: read.name, thing: read.quantity === 'unit' || (read.quantity === 'number' && !isFullName(read.name)), units: read.percent === null ? 1 : read.percent / 100, work: null });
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
  // Nom d'aujourd'hui de chaque nom lu, cherché une seule fois : un planning répète les mêmes ressources à chaque tâche.
  const today = new Map<string, { name: string; key: string }>();
  const nameOf = (raw: string) => {
    let read = today.get(raw);
    if (!read) {
      const name = personName?.(raw) ?? raw;
      today.set(raw, (read = { name, key: nameKey(name) }));
    }
    return read;
  };
  return (row, column) => {
    if (column === table.planningPeople?.column) {
      const task = table.planningPeople.tasks[row];
      return { people: merged(task?.people ?? [], nameOf), things: task?.things ?? [], doubt: false, guess: false };
    }
    let read = columns.get(column);
    if (!read) columns.set(column, (read = peopleColumn(table.rows.map((r) => r.cells[column] ?? ''), listed)));
    const cell = read(table.rows[row]?.cells[column] ?? '');
    return { ...cell, people: merged(cell.people, nameOf) };
  };
}

/* ------------------------------------------------------------------------------------------------------------- Partage de la charge */

export interface NamedPart {
  name: string;
  percent: number;
}

/** Parts des personnes après la première, à qui le reste revient ; `left` : sans aucune part ; `over` : au-delà du nombre permis ; `even` : le fichier ne fait que les nommer. */
export function partsOfPeople(people: readonly PersonShare[]): { parts: NamedPart[]; left: string[]; over: string[]; even: boolean } {
  const [first, ...others] = people;
  if (!first) return { parts: [], left: [], over: [], even: true };
  const weight = (p: PersonShare) => p.weight ?? 1;
  const working = others.filter((p) => weight(p) > 0);
  const kept = working.slice(0, ASSIGNMENT_PARTS_MAX);
  const total = [first, ...kept].reduce((n, p) => n + weight(p), 0);
  const parts = kept.map((p) => ({ name: p.name, percent: Math.floor((weight(p) / total) * 10000 + 1e-6) / 100 })).filter((p) => p.percent > 0);
  // Un responsable sans part dans le fichier n'en reçoit pas par l'arrondi.
  if (weight(first) === 0 && parts[0]) parts[0].percent = Math.round((parts[0].percent + restOf(parts)) * 100) / 100;
  return {
    parts,
    left: others.filter((p) => weight(p) <= 0 || (kept.includes(p) && !parts.some((q) => q.name === p.name))).map((p) => p.name),
    over: working.slice(ASSIGNMENT_PARTS_MAX).map((p) => p.name),
    even: kept.every((p) => Math.abs(weight(p) - weight(first)) < 1e-6) && !people.some((p) => p.part),
  };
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

/** « A, B et C » ; au-delà de six noms, cinq et le nombre des autres. */
export const namesList = (names: readonly string[]): string =>
  names.length < 2 ? (names[0] ?? '') : names.length > 6 ? `${names.slice(0, 5).join(', ')} et ${names.length - 5} autres` : `${names.slice(0, -1).join(', ')} et ${names.at(-1)}`;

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
 * Microsoft Project le changent d'un export à l'autre. `returning` : tâche venue de notre propre export.
 */
export function keepOwner(people: RowPeople, patch: FieldValues, current: Item, rules: ShareRules | undefined, returning: boolean): void {
  for (const [key, list] of people) {
    const owner = current.fields[key];
    const parts = (rules?.fields.get(current.typeKey) === key && rules.current.get(current.id)) || [];
    // Élément partagé sans responsable : l'export nomme les personnes des parts, aucune n'en devient responsable au retour.
    if (returning && (owner ?? '') === '' && parts.length === list.length && list.every((p) => parts.some((q) => sameName(p.name, q.name)))) {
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
      const others = (names: readonly string[]) => `Le fichier cite aussi ${namesList(names)} : ${names.length > 1 ? 'ces noms ne sont pas repris' : 'ce nom n’est pas repris'}.`;
      if (!shares) {
        const list = type.fields.find((f) => f.type === 'people' && !f.formula);
        warn(`${others(people.slice(1).map((p) => p.name))} « ${field.label} » n’a qu’une personne.${list ? ` Pour garder tous les noms, reliez la colonne à « ${list.label} ».` : ''}`);
      } else if (rules?.refused) warn(`${others(people.slice(1).map((p) => p.name))} Vous n’avez pas le droit de partager la charge dans ce projet.`);
      else {
        if (wanted.left.length) warn(`${others(wanted.left)} Aucun travail n’y est prévu à ${wanted.left.length > 1 ? 'ces noms' : 'ce nom'}.`);
        if (wanted.over.length) warn(`${others(wanted.over)} Une charge se partage entre ${ASSIGNMENT_PARTS_MAX + 1} personnes au plus.`);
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
