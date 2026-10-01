/**
 * Export en XML de projet (MSPDI) d'un planning (mission 4 de L, part de L dans FMT-6, réponse L-13 (3)) : écriture pure
 * à partir du modèle de la lecture unique de R (`MspdiProject`, `core/imports/mspdi.ts`), relue par cette même lecture.
 * Un planning MPX (`parseMpx`) est d'abord ramené à ce modèle par ses numéros de champ (`planningFromMpx`) : aucune
 * seconde lecture du format.
 *
 * Écrit : nom et titre ; tâches (UID, N°, nom, niveau et numéro hiérarchiques, WBS, début, fin, durée, jalon,
 * récapitulative, % achevé, notes, prédécesseurs avec leur type) ; ressources (UID, N°, nom, initiales, groupe, adresse) ;
 * affectations (par le nom des ressources de chaque tâche). Choix réversibles, à revoir : début à 08:00 et fin à 17:00
 * (les dates lues n'ont pas d'heure) ; UID non numériques, nuls ou en double (dès le second) renumérotés, un lien
 * vers un UID en double visant sa première occurrence ; éléments dans l'ordre du schéma (`WBS` avant `OutlineNumber`).
 * Non écrit : les décalages des liens (`1FS+2d` en MPX ; absents du modèle de R) — limite écrite (MC17-L-5).
 */
import type { MpxProject } from '../imports/mpx';
import type { MspdiProject, MspdiResource, MspdiTask } from '../imports/mspdi';
import { escapeXml } from '../documents/xml';

const NS = 'http://schemas.microsoft.com/project';
/** Types de lien du format (valeurs 0 à 3), comme la lecture de R. */
const LINK_TYPES = ['FF', 'FS', 'SF', 'SS'];

/**
 * UID numériques et uniques, par élément : un UID non numérique, nul, ou déjà pris (doublon, dès le second) est
 * renuméroté à partir du plus grand + 1 (MC17-L-5) ; `first` : UID d'origine → UID écrit de sa **première** occurrence
 * (cible des liens qui le citent).
 */
function numericUids(uids: readonly string[]): { byIndex: string[]; first: Map<string, string> } {
  const used = new Set<string>();
  const first = new Map<string, string>();
  let next = Math.max(0, ...uids.filter((u) => /^\d{1,9}$/.test(u)).map(Number)) + 1;
  const byIndex = uids.map((u) => {
    let id: string;
    if (/^\d{1,9}$/.test(u) && Number(u) !== 0 && !used.has(String(Number(u)))) id = String(Number(u));
    else {
      while (used.has(String(next))) next++;
      id = String(next++);
    }
    used.add(id);
    if (!first.has(u)) first.set(u, id);
    return id;
  });
  return { byIndex, first };
}

/** Numéro du type de lien ; type inconnu : fin → début (FS), comme la lecture de R. */
function linkType(type: string): number {
  const k = LINK_TYPES.indexOf(type);
  return k < 0 ? 1 : k;
}

function hours(h: number): string {
  const total = Math.round(h * 60);
  return `PT${Math.floor(total / 60)}H${total % 60}M0S`;
}

/** Texte XML de projet (MSPDI) d'un planning. */
export function mspdiXml(p: Pick<MspdiProject, 'name' | 'title' | 'tasks' | 'resources'>): string {
  const taskUid = numericUids(p.tasks.map((t) => t.uid));
  const resUid = numericUids(p.resources.map((r) => r.uid));
  const taskUidAt = (k: number) => taskUid.byIndex[k]!;
  const resByName = new Map<string, string>();
  p.resources.forEach((r, k) => {
    if (r.name && !resByName.has(r.name)) resByName.set(r.name, resUid.byIndex[k]!);
  });
  const el = (name: string, value: string | number | null | undefined) => (value === null || value === undefined || value === '' ? '' : `<${name}>${escapeXml(String(value))}</${name}>`);
  const tasks = p.tasks.map((t, k) => {
    const links = t.predecessors
      .filter((l) => taskUid.first.has(l.uid))
      .map((l) => `<PredecessorLink><PredecessorUID>${taskUid.first.get(l.uid)}</PredecessorUID><Type>${linkType(l.type)}</Type></PredecessorLink>`)
      .join('');
    return (
      '<Task>' +
      el('UID', taskUidAt(k)) + el('ID', t.id) + el('Name', t.name) + el('WBS', t.wbs) + el('OutlineNumber', t.outlineNumber) + el('OutlineLevel', t.outlineLevel) +
      el('Start', t.start ? `${t.start}T08:00:00` : null) + el('Finish', t.finish ? `${t.finish}T17:00:00` : null) +
      el('Duration', t.durationHours === null ? null : hours(t.durationHours)) +
      el('Milestone', t.milestone ? 1 : 0) + el('Summary', t.summary ? 1 : 0) + el('PercentComplete', t.percentComplete) + el('Notes', t.notes) +
      links + '</Task>'
    );
  });
  const resources = p.resources.map(
    (r, k) => '<Resource>' + el('UID', resUid.byIndex[k]) + el('ID', r.id) + el('Name', r.name) + el('Initials', r.initials) + el('Group', r.group) + el('EmailAddress', r.email) + '</Resource>',
  );
  let n = 0;
  const assignments = p.tasks.flatMap((t, k) =>
    [...new Set(t.resourceNames)]
      .filter((name) => resByName.has(name))
      .map((name) => `<Assignment><UID>${++n}</UID><TaskUID>${taskUidAt(k)}</TaskUID><ResourceUID>${resByName.get(name)}</ResourceUID></Assignment>`),
  );
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Project xmlns="${NS}">` +
    el('Name', p.name) + el('Title', p.title) +
    `<Tasks>${tasks.join('')}</Tasks><Resources>${resources.join('')}</Resources><Assignments>${assignments.join('')}</Assignments></Project>\n`
  );
}

/** Durée MPX (`5d`, `16h`, `2.5d`, `1w`, `30m`, `1mo`, préfixe `e` des durées écoulées) en heures ; `null` si illisible. */
export function mpxDurationHours(value: string): number | null {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(e?)(mo|m|h|d|w|y)\??\s*$/i.exec(value);
  if (!m) return null;
  const per: Record<string, number> = { m: 1 / 60, h: 1, d: 8, w: 40, mo: 160, y: 2080 };
  return Number(m[1]!.replace(',', '.')) * per[m[3]!.toLowerCase()]!;
}

/** Liste d'un champ MPX (prédécesseurs, noms des ressources) : séparée par `,` ou `;`. */
const listOf = (v: string) => v.split(/[,;]/).map((x) => x.trim()).filter((x) => x !== '');

/**
 * Planning MPX lu par R → modèle du XML de projet. Colonnes repérées par leur numéro de champ (pas par leur libellé) ;
 * prédécesseurs donnés par N° de tâche (`2`, `2FS+1d`, `3SS`) ramenés aux UID ; jalon `Yes`/`Oui`/`1`.
 */
export function planningFromMpx(p: MpxProject): Pick<MspdiProject, 'name' | 'title' | 'tasks' | 'resources'> {
  const col = (ids: readonly number[], cells: readonly string[], field: number) => {
    const k = ids.indexOf(field);
    return k < 0 ? '' : (cells[k] ?? '').trim();
  };
  const t = p.tasks;
  const rows = t.table.rows.map((r, k) => {
    const get = (f: number) => col(t.fieldIds, r.cells, f);
    const id = get(90) || String(k + 1);
    return { get, id, uid: get(98) || id };
  });
  const uidById = new Map(rows.map((r) => [r.id, r.uid]));
  const num = (v: string) => (v === '' || Number.isNaN(Number(v.replace('%', '').replace(',', '.'))) ? null : Number(v.replace('%', '').replace(',', '.')));
  const tasks: MspdiTask[] = rows.map(({ get, id, uid }) => ({
    uid,
    id,
    name: get(1),
    outlineLevel: num(get(3)),
    outlineNumber: get(99),
    wbs: get(2),
    start: /^\d{4}-\d{2}-\d{2}$/.test(get(50)) ? get(50) : null,
    finish: /^\d{4}-\d{2}-\d{2}$/.test(get(51)) ? get(51) : null,
    durationHours: get(40) ? mpxDurationHours(get(40)) : null,
    milestone: /^(yes|oui|1|true)$/i.test(get(81)),
    summary: false,
    percentComplete: num(get(44)),
    notes: get(14),
    predecessors: listOf(get(70))
      .map((x) => /^(\d+)\s*(FS|SS|FF|SF)?/i.exec(x))
      .filter((m): m is RegExpExecArray => m !== null && uidById.has(m[1]!))
      .map((m) => ({ uid: uidById.get(m[1]!)!, type: (m[2] ?? 'FS').toUpperCase() })),
    resourceNames: listOf(get(72)),
  }));
  const rs = p.resources;
  const resources: MspdiResource[] = rs.table.rows.map((r, k) => {
    const get = (f: number) => col(rs.fieldIds, r.cells, f);
    const id = get(40) || String(k + 1);
    return { uid: get(49) || id, id, name: get(1), initials: get(2), group: get(3), email: get(11) };
  });
  return { name: '', title: p.title, tasks, resources };
}
