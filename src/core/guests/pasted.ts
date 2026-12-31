/**
 * Liste d'invités collée ou écrite (D-1112, D-1500) : une personne par ligne, dans un tableau copié d'un tableur ou à la main. Une ligne de titres dit
 * l'ordre des colonnes. Rien n'est laissé de côté sans être rendu à l'appelant. Fonctions pures.
 */
import { readTable } from '../domain/cell-block';
import { linesByAddress, splitAddress } from '../domain/mail-lines';
import { CIVILITIES, isFullName } from '../domain/person-name';
import { normalizeLabel } from '../domain/text';

export interface GuestLine {
  name: string;
  organisation: string | null;
  email: string | null;
}
export interface GuestsRead {
  lines: GuestLine[];
  /** Lignes sans nom, laissées de côté. */
  unnamed: string[];
  /** Titres des colonnes, ou textes, qui ne sont pas repris. */
  left: string[];
  /** Sans ligne de titres : la deuxième colonne est-elle le prénom ? `null` : la question ne se pose pas. */
  secondIsFirstName: boolean | null;
}
export const GUESTS_PASTE_MAX = 300;
const TEXT_MAX = 200;

type Role = 'whole' | 'last' | 'first' | 'civility' | 'organisation' | 'service' | 'email';
/** Titres reconnus, sans accent ni ponctuation. */
const TITLES: Record<Role, readonly string[]> = {
  whole: ['nom et prenom', 'nom prenom', 'noms et prenoms', 'noms prenoms', 'prenom nom', 'prenom et nom', 'nom complet', 'personne', 'personnes', 'invite', 'invites', 'nom de l invite', 'participant', 'participants', 'contact', 'full name', 'name'],
  last: ['nom', 'noms', 'nom de famille', 'nom d usage', 'last name', 'lastname', 'surname'],
  first: ['prenom', 'prenoms', 'prenom s', 'first name', 'firstname', 'given name'],
  civility: ['civilite', 'civilites', 'civ'],
  organisation: ['organisation', 'organisme', 'structure', 'societe', 'entreprise', 'etablissement', 'association', 'collectivite', 'raison sociale', 'employeur', 'entite', 'company', 'organization'],
  service: ['service', 'direction', 'departement'],
  email: ['courriel', 'courriels', 'email', 'e mail', 'emails', 'mail', 'mel', 'adresse mail', 'adresse email', 'adresse e mail', 'adresse courriel', 'adresse de courriel', 'adresse electronique', 'email address', 'e mail address'],
};
const ROLES = new Map(Object.entries(TITLES).flatMap(([role, titles]) => titles.map((t) => [t, role as Role] as const)));
/** Titres qui ne trompent pas : « Nom » dit une colonne, « Contact » ou « Invité » peut aussi porter un oui ou un numéro. */
const saysName = (cell: string): boolean => /\b(?:nom|noms|prenoms?|name|surname|lastname|firstname)\b/.test(normalizeLabel(cell));
/** Rang le plus bas d'une ligne de titres : le tableau peut avoir son propre titre au-dessus. */
const HEAD_ROWS = 3;
/** Un service ou une structure, pas une personne. */
const PLACE_OF_WORK = /(?<!\p{L})(?:mai(?:rie)|ville|commune|departement|region|prefecture|ministere|conseil|communaute|syndicat|services?|direction|pole|equipe|unite|bureau|cabinet|agence|atelier|association|assoc|club|comite|federation|fondation|societe|entreprise|ets|sarl|sas|sasu|eurl|groupe|centre|college|lycee|ecole|universite|institut|office|maison|hopital|clinique|chu|musee|mediatheque|bibliotheque|theatre|dsi|drh)(?!\p{L})/iu;
const isStructure = (text: string): boolean => PLACE_OF_WORK.test(normalizeLabel(text));

const tidy = (text: string): string => text.replace(/\s+/g, ' ').trim();
const wordCount = (text: string): number => (text === '' ? 0 : text.split(' ').length);
/** Une case sans sa puce ni son numéro, l'adresse à part. */
function cellOf(raw: string): { text: string; email: string | null } {
  const read = splitAddress(tidy(raw).replace(/^(?:[-*•–]|\d+[.)])\s+/, ''));
  return { text: tidy(read.text), email: read.email };
}
const lineOf = (name: string, organisation: string | undefined, email: string | null): GuestLine => ({ name: name.slice(0, TEXT_MAX), organisation: organisation ? organisation.slice(0, TEXT_MAX) : null, email });
const blank = (row: readonly string[]): boolean => row.every((c) => c.trim() === '');
const rowText = (row: readonly string[]): string => tidy(row.join(' '));

/**
 * Plusieurs personnes sur une seule ligne (« Martin Claire; Dupont Jean; Petit Zoé ») : au moins trois morceaux, chacun de deux à quatre mots,
 * tous écrits de la même façon, et aucun qui dise une structure (« Alix Noir, chargée de mission, Service Achats » reste une seule personne).
 */
function peopleOnOneLine(line: string): string[] | null {
  const pieces = line.split(line.includes(';') ? ';' : ',').filter((p) => p.trim() !== '');
  const said = pieces.map((p) => cellOf(p).text);
  const oneWay = new Set(said.map((t) => /^\p{Lu}/u.test(t))).size === 1;
  return pieces.length >= 3 && oneWay && !said.some(isStructure) && said.every((t) => wordCount(t) >= 2 && wordCount(t) <= 4) ? pieces : null;
}

const roleOf = (cell: string): Role | undefined => ROLES.get(normalizeLabel(cell));
const isNameRole = (r: Role | undefined): boolean => r === 'whole' || r === 'last' || r === 'first';

/**
 * Ligne de titres : au moins deux cases, dont une qui dit le nom sans se tromper. « Invité » ou « Contact » n'en est une qu'en tête de liste, ou
 * derrière un titre connu : « Anne Noir | Direction | Invité » est une personne.
 */
function rolesOf(row: readonly string[], rank: number): (Role | undefined)[] | null {
  const roles = row.map(roleOf);
  if (row.filter((c) => c.trim() !== '').length < 2 || !roles.some(isNameRole)) return null;
  if (row.some((c, i) => isNameRole(roles[i]) && saysName(c))) return roles;
  const known = roles.filter(Boolean).length >= 2 && (roles[0] !== undefined || /^(?:n|no|num|numero|id|titre|)$/.test(normalizeLabel(row[0]!)));
  return known || (rank === 0 && isNameRole(roles[0])) ? roles : null;
}
/** « Participants : », « Nom » : un intitulé seul au-dessus de la liste. Il ne dit rien de l'ordre des colonnes. */
const isHeading = (row: readonly string[]): boolean => row.filter((c) => c.trim() !== '').length === 1 && isNameRole(roleOf(row.find((c) => c.trim() !== '')!));

/** Sans prénom, la civilité distingue deux conjoints : elle reste devant le nom. */
const withCivility = (civility: string, name: string): string => (civility !== '' && !isFullName(name) ? `${civility} ${name}` : name);

/** Sous une ligne de titres : chaque colonne à sa place, prénom et nom réunis. */
function underTitles(titles: readonly string[], roles: readonly (Role | undefined)[], rows: readonly string[][]): Omit<GuestsRead, 'secondIsFirstName'> {
  const column = (role: Role) => roles.indexOf(role);
  const [last, first] = [column('last'), column('first')];
  // « Invité : oui » à côté de Nom et Prénom n'est pas un nom.
  const sure = roles.findIndex((r, i) => r === 'whole' && saysName(titles[i]!));
  const whole = sure >= 0 || last >= 0 || first >= 0 ? sure : column('whole');
  const organisation = column('organisation') >= 0 ? column('organisation') : column('service');
  const used = new Set([whole, last, first, organisation]);
  const civility = column('civility');
  const lines: GuestLine[] = [];
  const unnamed: string[] = [];
  const columns = new Map<number, string>();
  const texts: string[] = [];
  for (const row of rows) {
    const cells = row.map(cellOf);
    const at = (i: number) => cells[i]?.text ?? '';
    const name = at(whole) || [at(first), at(last)].filter(Boolean).join(' ');
    const own = cells.findIndex((c, i) => roles[i] === 'email' && c.email);
    const mail = own >= 0 ? own : cells.findIndex((c) => c.email);
    if (!name) {
      unnamed.push(rowText(row));
      continue;
    }
    const polite = withCivility(at(civility), name);
    lines.push(lineOf(polite, at(organisation), cells[mail]?.email ?? null));
    // Le reste se dit : le titre de la colonne, ou ce qui est écrit s'il n'en dit pas assez.
    for (const [i, cell] of cells.entries()) {
      if (used.has(i)) texts.push(...(cell.email && i !== mail ? [cell.email] : []));
      else if (i === mail || i === column('email')) texts.push(...(cell.text ? [cell.text.replace(/^[\s,;]+/, '')] : []));
      else if (row[i]!.trim() !== '' && !columns.has(i) && !(i === civility && polite !== name)) columns.set(i, titles[i]?.trim() ? tidy(titles[i]!) : `colonne sans titre (« ${tidy(row[i]!)} »)`);
    }
  }
  return { lines, unnamed, left: [...[...columns].sort((x, y) => x[0] - y[0]).map(([, said]) => said), ...texts] };
}

/**
 * Un nom sans prénom devant, un seul mot derrière : « Martin | Claire | … », « Le Gall | Élodie | … ». La question se pose dès qu'une ligne d'un tableau s'écrit ainsi, et dans une
 * liste de plusieurs lignes ; la réponse proposée est « oui » si c'est le cas presque partout, avec autre chose ensuite. `null` : pas de question.
 */
function guessFirstName(rows: readonly { text: string }[][], tabbed: boolean): boolean | null {
  const several = rows.filter((r) => r.filter((c) => c.text).length >= 2);
  const pairs = several.filter((r) => !isFullName(r[0]!.text) && wordCount(r[1]!.text) === 1);
  if (pairs.length === 0 || (!tabbed && rows.length === 1)) return null;
  const followed = pairs.filter((r) => r.filter((c) => c.text).length >= 3).length;
  return pairs.length * 3 >= several.length * 2 && followed * 2 >= pairs.length && !several.some((r) => isStructure(r[1]!.text));
}
/** Sans titres, une colonne de numéros ou de civilités tient la place du nom : les numéros partent, les civilités sont rendues à part. */
function withoutLead(cells: { text: string; email: string | null }[]): { cells: { text: string; email: string | null }[]; lead: string | null } {
  if (cells.length < 2 || !cells[1]!.text) return { cells, lead: null };
  const said = cells[0]!.text;
  if (/^\d+\.?$/.test(said)) return withoutLead(cells.slice(1));
  return CIVILITIES.has(normalizeLabel(said)) ? { cells: cells.slice(1), lead: said } : { cells, lead: null };
}

/**
 * Une personne par ligne : « Nom ; organisation ; courriel », ou un tableau et ses titres. L'adresse se reconnaît partout. `secondIsFirstName` : ce
 * que la personne a répondu quand un tableau sans titres peut se lire de deux façons ; sinon, le plus probable.
 */
export function readGuestLines(text: string, secondIsFirstName?: boolean): GuestsRead {
  const table = text.includes('\t') ? readTable(text) : text.split(/[\r\n]+/).map((l) => [l]);
  // Une ligne sans tabulation se coupe aux points-virgules, même au milieu d'un tableau.
  const split = (row: string[]) => (row.length === 1 ? row[0]!.split(';') : row);
  const all = table.filter((r) => !blank(r));
  const isHead = (row: string[], rank: number) => rank < HEAD_ROWS && isHeading(split(row));
  for (const [rank, row] of all.slice(0, HEAD_ROWS).entries()) {
    const titles = split(row);
    const roles = titles.some((c) => cellOf(c).email) ? null : rolesOf(titles, rank);
    if (!roles) continue;
    const read = underTitles(titles, roles, all.slice(rank + 1).map(split));
    return { ...read, left: [...all.slice(0, rank).filter((r) => !isHeading(split(r))).map(rowText), ...read.left], secondIsFirstName: null };
  }
  const written = all.filter((r, rank) => !isHead(r, rank));
  const alone = written.length === 1 && written[0]!.length === 1 ? peopleOnOneLine(written[0]![0]!) : null;
  // Une ligne qui porte plusieurs adresses vient d'un courriel ; dans un tableau, ce sont deux adresses d'une même personne.
  const rows = alone?.map((piece) => [piece]) ?? written.flatMap((r) => (r.length === 1 ? linesByAddress(r[0]!).map((l) => l.split(';')) : [r]));
  // Une case qui ne porte qu'une adresse ne tient pas la place d'une autre colonne.
  const read = rows.map((r) => r.map(cellOf)).map((cells) => ({ ...withoutLead(cells.filter((c) => c.text || !c.email)), emails: cells.flatMap((c) => c.email ?? []) }));
  const guess = guessFirstName(read.map((r) => r.cells), text.includes('\t'));
  const second = guess === null ? null : (secondIsFirstName ?? guess);
  const out: GuestsRead = { lines: [], unnamed: [], left: [], secondIsFirstName: second };
  for (const [i, { cells, lead, emails }] of read.entries()) {
    const [name, ...rest] = second ? [[cells[1]?.text, cells[0]?.text].filter(Boolean).join(' '), ...cells.slice(2).map((c) => c.text)] : cells.map((c) => c.text).filter(Boolean);
    const said = rest.filter(Boolean);
    // Première case vide : le reste n'est pas un nom.
    if (!name || rows[i]![0]!.trim() === '') {
      if (!blank(rows[i]!)) out.unnamed.push(rowText(rows[i]!));
      continue;
    }
    const polite = withCivility(lead ?? '', name);
    out.lines.push(lineOf(polite, said[0], emails[0] ?? null));
    out.left.push(...(lead && polite === name ? [lead] : []), ...said.slice(1), ...emails.slice(1));
  }
  return out;
}
