/**
 * Export en XML de projet (MSPDI) d'un planning (mission 4 de L, part de L dans FMT-6, réponse L-13 (3)) : écriture pure
 * à partir du modèle de la lecture unique de R (`MspdiProject`, `core/imports/mspdi.ts`), relue par cette même lecture.
 * Un planning MPX (`parseMpx`) est d'abord ramené à ce modèle par ses numéros de champ (`planningFromMpx`) : aucune
 * seconde lecture du format.
 *
 * Écrit : nom et titre ; tâches (UID, N°, nom, niveau et numéro hiérarchiques, WBS, début, fin, durée, jalon,
 * récapitulative, % achevé, notes, prédécesseurs avec leur type) ; ressources (UID, N°, nom, initiales, groupe, adresse) ;
 * affectations (par le nom des ressources de chaque tâche, avec la part de chacune sur une tâche partagée, D-1527). Choix réversibles, à revoir : début à 08:00 et fin à 17:00
 * (les dates lues n'ont pas d'heure) ; UID non numériques, nuls ou en double (dès le second) renumérotés, un lien
 * vers un UID en double visant sa première occurrence ; éléments dans l'ordre du schéma (`WBS` avant `OutlineNumber`).
 * D-337 (échange de l'avancement avec Microsoft Project) : écrit aussi le début et la fin réels (`ActualStart` à 08:00, `ActualFinish` à 17:00),
 * la référence n° 0 (`Baseline` : début, fin, durée), le décalage de chaque lien en jours (`LinkLag` en dixièmes de minute, `LagFormat` 7), la date
 * de début du projet (`StartDate`) et, quand le modèle la donne, une contrainte « Ne pas commencer avant » (`ConstraintType` 4) : Microsoft Project
 * recalcule une tâche planifiée automatiquement à l'ouverture du fichier, la contrainte la garde à la date écrite (règle « seulement repousser » du
 * recalcul de Project OS). Durée : `DurationFormat` 7 (jours) quand le modèle la donne en jours de 8 h.
 * D-559 : référence et identifiant de l'élément de Project OS (`origin`), et dates réelles remplies par l'export, en champs texte personnalisés. Ordre du
 * D-1239 : calendrier de l'équipe (`mspdi-calendar.ts`), quand il est donné, avec la journée de 8 h à 17 h ; `Calendars` vient avant `Tasks`. Ordre du
 * schéma de Microsoft : `ExtendedAttributes` avant `Tasks` dans `Project` ; `ExtendedAttribute` entre `PredecessorLink` et `Baseline` dans `Task`.
 */
import type { MpxProject } from '../imports/mpx';
import type { MspdiProject, MspdiResource, MspdiTask } from '../imports/mspdi';

/**
 * Tâche à écrire (D-337) : celle du modèle lu, plus une contrainte « Ne pas commencer avant » (date AAAA-MM-JJ) facultative et une tâche inactive
 * (`Active` 0, une tâche annulée de Project OS) facultative.
 */
export type MspdiWriteTask = MspdiTask & { constraintStart?: string | null; inactive?: boolean; baselineDurationHours?: number | null };
import { PROJECT_OS_FIELDS } from '../imports/planning-return';
import { constraintCode } from '../imports/scheduling';
import { escapeXml } from '../documents/xml';
import { pausesCode } from '../domain/task-pauses';
import { calendarSettingsXml, calendarsXml, resourceCalendarUid, type MspdiCalendar } from './mspdi-calendar';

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

/**
 * Un jalon sans durée n'a qu'un instant : le soir de sa date, comme dans Project OS (D-1468), sinon Microsoft Project placerait la tâche suivante un jour
 * trop tôt. Celui d'un fichier relu garde son heure : au matin, sa suivante commence le jour même.
 */
const instantOf = (t: MspdiWriteTask): string | null => (!t.milestone || t.durationHours ? null : t.scheduling?.halves?.end ? '12:00:00' : `${t.finishTime ?? t.startTime ?? '17:00'}:00`);
/** Heure du début (13:00 l'après-midi) et de la fin (12:00 à midi) d'une tâche en demi-journées (D-1368). */
const startTime = (t: MspdiWriteTask): string => instantOf(t) ?? (t.scheduling?.halves?.start && !t.milestone ? '13:00:00' : '08:00:00');
const finishTime = (t: MspdiWriteTask): string => instantOf(t) ?? (t.scheduling?.halves?.end ? '12:00:00' : '17:00:00');

/** Contrainte choisie (D-559), sinon celle qui garde la tâche à sa date ; une contrainte sur la fin vaut jusqu'à 17:00. */
function constraintXml(t: MspdiWriteTask, taskCalendar = ''): string {
  const keep = t.constraintStart;
  const c = t.scheduling?.constraint ?? (keep ? { type: 'snet' as const, date: keep } : null);
  if (!c) return taskCalendar;
  const onEnd = c.type === 'fnet' || c.type === 'fnlt' || c.type === 'mfo';
  const time = onEnd ? (c.date === t.finish && c.type !== 'fnlt' ? finishTime(t) : '17:00:00') : c.date === t.start ? startTime(t) : '08:00:00';
  return `<ConstraintType>${constraintCode(c.type)}</ConstraintType>${taskCalendar}${c.date ? `<ConstraintDate>${c.date}T${time}</ConstraintDate>` : ''}`;
}

/** Part du temps d'une personne sur une tâche partagée (D-1527 ; 1 : tout son temps) ; rien pour une tâche tenue par une seule personne à plein temps. */
function unitsXml(t: MspdiWriteTask, name: string): string {
  const people = (t.assignments ?? []).filter((a) => !a.thing);
  const units = people.find((a) => a.name === name)?.units ?? null;
  return units === null || (people.length === 1 && units === 1) ? '' : `<Units>${Math.round(units * 10000) / 10000}</Units>`;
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

/** Le champ des interruptions (D-1557) n'est déclaré que s'il sert. */
const extendedAttributes = (paused: boolean) => `<ExtendedAttributes>${Object.values(PROJECT_OS_FIELDS)
  .filter((f) => paused || f !== PROJECT_OS_FIELDS.pauses)
  .map((f) => `<ExtendedAttribute><FieldID>${f.fieldId}</FieldID><FieldName>${f.name}</FieldName><Alias>${f.alias}</Alias></ExtendedAttribute>`)
  .join('')}</ExtendedAttributes>`;
const extendedAttribute = (fieldId: string, value: string) => `<ExtendedAttribute><FieldID>${fieldId}</FieldID><Value>${escapeXml(value)}</Value></ExtendedAttribute>`;

/** Texte XML de projet (MSPDI) d'un planning. `startDate` (D-337) : début du projet (AAAA-MM-JJ) ; `calendar` (D-1239) : jours de l'équipe ; écrits s'ils sont donnés. */
export function mspdiXml(p: Pick<MspdiProject, 'name' | 'title' | 'resources'> & { tasks: readonly MspdiWriteTask[]; startDate?: string | null; calendar?: MspdiCalendar | null }): string {
  const calendar = p.calendar ?? null;
  const taskUid = numericUids(p.tasks.map((t) => t.uid));
  const resUid = numericUids(p.resources.map((r) => r.uid));
  const taskUidAt = (k: number) => taskUid.byIndex[k]!;
  const resByName = new Map<string, string>();
  p.resources.forEach((r, k) => {
    if (r.name && !resByName.has(r.name)) resByName.set(r.name, resUid.byIndex[k]!);
  });
  const el = (name: string, value: string | number | null | undefined) => (value === null || value === undefined || value === '' ? '' : `<${name}>${escapeXml(String(value))}</${name}>`);
  const at = (iso: string | null | undefined, time: string) => (iso ? `${iso}T${time}` : null);
  // Durée en jours de 8 h, ou en demi-journées : format « jours » (7), comme la saisie d'une durée en jours dans Microsoft Project.
  const inDays = (h: number | null) => h !== null && Number.isInteger(Math.round(h * 1000) / 4000);
  // Tâche interrompue (D-1557) : un calendrier à elle, celui de l'équipe moins ses jours d'arrêt ; Microsoft Project retrouve ainsi sa durée et sa fin.
  const paused = calendar ? p.tasks.flatMap((t, k) => (t.scheduling?.pauses ? [{ k, name: `Interruption ${k + 1} : ${t.name}`.slice(0, 250), pauses: t.scheduling.pauses }] : [])) : [];
  const pausedUid = new Map(paused.map((x, n) => [x.k, resourceCalendarUid(p.resources.length + n)]));
  const tasks = p.tasks.map((t, k) => {
    const links = t.predecessors
      .filter((l) => taskUid.first.has(l.uid))
      .map(
        (l) =>
          `<PredecessorLink><PredecessorUID>${taskUid.first.get(l.uid)}</PredecessorUID><Type>${linkType(l.type)}</Type>` +
          (l.lagDays ? `<LinkLag>${Math.round(l.lagDays * 4800)}</LinkLag><LagFormat>7</LagFormat>` : '') +
          '</PredecessorLink>',
      )
      .join('');
    const baseline =
      t.baselineStart || t.baselineFinish
        ? `<Baseline><Number>0</Number>${el('Start', at(t.baselineStart, instantOf(t) ? '17:00:00' : '08:00:00'))}${el('Finish', at(t.baselineFinish, '17:00:00'))}` +
          (t.baselineDurationHours === null || t.baselineDurationHours === undefined ? '' : `<Duration>${hours(t.baselineDurationHours)}</Duration>${inDays(t.baselineDurationHours) ? '<DurationFormat>7</DurationFormat>' : ''}`) +
          '</Baseline>'
        : '';
    const origin = t.origin
      ? extendedAttribute(PROJECT_OS_FIELDS.ref.fieldId, t.origin.ref) +
        extendedAttribute(PROJECT_OS_FIELDS.id.fieldId, t.origin.id) +
        (t.origin.filledActuals ? extendedAttribute(PROJECT_OS_FIELDS.filledActuals.fieldId, t.origin.filledActuals) : '') +
        (t.origin.heldStart ? extendedAttribute(PROJECT_OS_FIELDS.heldStart.fieldId, t.origin.heldStart) : '') +
        (t.scheduling?.pauses ? extendedAttribute(PROJECT_OS_FIELDS.pauses.fieldId, pausesCode(t.scheduling.pauses)) : '')
      : '';
    return (
      '<Task>' +
      el('UID', taskUidAt(k)) + el('ID', t.id) + el('Name', t.name) + (t.inactive ? '<Active>0</Active>' : '') + el('WBS', t.wbs) + el('OutlineNumber', t.outlineNumber) + el('OutlineLevel', t.outlineLevel) +
      el('Start', at(t.start, startTime(t))) + el('Finish', at(t.finish, finishTime(t))) +
      el('Duration', t.durationHours === null ? null : hours(t.durationHours)) + (inDays(t.durationHours) ? '<DurationFormat>7</DurationFormat>' : '') +
      el('Milestone', t.milestone ? 1 : 0) + el('Summary', t.summary ? 1 : 0) + el('PercentComplete', t.percentComplete) +
      el('ActualStart', at(t.actualStart, t.actualStart === t.start ? startTime(t) : instantOf(t) ? '17:00:00' : '08:00:00')) + el('ActualFinish', at(t.actualFinish, t.actualFinish === t.finish ? finishTime(t) : '17:00:00')) +
      constraintXml(t, pausedUid.has(k) ? `<CalendarUID>${pausedUid.get(k)}</CalendarUID>` : '') + el('Deadline', at(t.scheduling?.deadline, '17:00:00')) +
      el('Notes', t.notes) +
      links + origin + baseline + '</Task>'
    );
  });
  const resources = p.resources.map(
    (r, k) => '<Resource>' + el('UID', resUid.byIndex[k]) + el('ID', r.id) + el('Name', r.name) + el('Initials', r.initials) + el('Group', r.group) + el('EmailAddress', r.email) + (calendar ? `<CalendarUID>${resourceCalendarUid(k)}</CalendarUID>` : '') + '</Resource>',
  );
  let n = 0;
  const assignments = p.tasks.flatMap((t, k) =>
    [...new Set(t.resourceNames)]
      .filter((name) => resByName.has(name))
      .map((name) => `<Assignment><UID>${++n}</UID><TaskUID>${taskUidAt(k)}</TaskUID><ResourceUID>${resByName.get(name)}</ResourceUID>${unitsXml(t, name)}</Assignment>`),
  );
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Project xmlns="${NS}">` +
    el('Name', p.name) + el('Title', p.title) + (p.startDate ? `<ScheduleFromStart>1</ScheduleFromStart>${el('StartDate', at(p.startDate, '08:00:00'))}` : '') +
    (calendar ? calendarSettingsXml(calendar) : '') +
    (p.tasks.some((t) => t.origin) ? extendedAttributes(p.tasks.some((t) => t.scheduling?.pauses)) : '') +
    (calendar ? calendarsXml(calendar, p.resources, paused) : '') +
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

/** Décalage d'un lien MPX (`+1d`, `-2h`) en jours de travail de 8 h (D-337) ; absent, nul ou illisible : rien. */
function mpxLag(sign: string | undefined, value: string | undefined): { lagDays?: number } {
  const h = value ? mpxDurationHours(value) : null;
  if (!sign || h === null || h === 0) return {};
  return { lagDays: (sign === '-' ? -1 : 1) * Math.round((h / 8) * 100) / 100 };
}

const isoOrNull = (v: string): string | null => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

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
  const num = (v: string) => {
    const n = Number(v.replaceAll('%', '').replace(',', '.'));
    return v === '' || Number.isNaN(n) ? null : n;
  };
  const tasks: MspdiTask[] = rows.map(({ get, id, uid }) => ({
    uid,
    id,
    name: get(1),
    outlineLevel: num(get(3)),
    outlineNumber: get(99),
    wbs: get(2),
    start: isoOrNull(get(50)),
    finish: isoOrNull(get(51)),
    durationHours: get(40) ? mpxDurationHours(get(40)) : null,
    milestone: /^(yes|oui|1|true)$/i.test(get(81)),
    summary: false,
    percentComplete: num(get(44)),
    notes: get(14),
    predecessors: listOf(get(70))
      .map((x) => /^(\d+)\s*(FS|SS|FF|SF)?\s*(?:([+-])\s*(.+))?$/i.exec(x))
      .filter((m): m is RegExpExecArray => m !== null && uidById.has(m[1]!))
      .map((m) => ({ uid: uidById.get(m[1]!)!, type: (m[2] ?? 'FS').toUpperCase(), ...mpxLag(m[3], m[4]) })),
    resourceNames: listOf(get(72)),
    // D-337 : référence (champs 56, 57) et réel (58, 59), numéros de MPXJ (`MPXTaskField`).
    baselineStart: isoOrNull(get(56)),
    baselineFinish: isoOrNull(get(57)),
    actualStart: isoOrNull(get(58)),
    actualFinish: isoOrNull(get(59)),
  }));
  const rs = p.resources;
  const resources: MspdiResource[] = rs.table.rows.map((r, k) => {
    const get = (f: number) => col(rs.fieldIds, r.cells, f);
    const id = get(40) || String(k + 1);
    return { uid: get(49) || id, id, name: get(1), initials: get(2), group: get(3), email: get(11) };
  });
  return { name: '', title: p.title, tasks, resources };
}
