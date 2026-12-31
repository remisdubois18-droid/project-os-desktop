/**
 * Lecture du XML de projet de Microsoft Project (MSPDI, `.xml` enregistré « Format XML » ; aussi produit par
 * ProjectLibre, GanttProject et d'autres) sans dépendance — lot R6 du chantier R (EC-45, UC-06). Lecture unique du
 * dépôt, réutilisée en lecture seule par le module Documents (aperçu, chantier L) et par l'import (NOUVEAU-V7-10).
 * Réutilise l'analyseur XML maîtrisé du dépôt (`core/documents/xml.ts` : sans DTD ni entité externe) et ses bornes de
 * profondeur et de nombre d'éléments.
 *
 * Lu : nom et titre du projet ; tâches (identifiants, nom, niveau et numéro hiérarchique, WBS, début, fin, durée en
 * heures, jalon, récapitulative, % achevé, notes, prédécesseurs avec leur décalage) ; D-337 : début et fin réels, début et
 * fin de la référence n° 0 (`Baseline` de numéro 0, le « planning de référence » de Microsoft Project) ; D-559 : élément de Project OS d'où vient la
 * tâche (champs texte personnalisés de notre export) ; D-1236 : heures de début et de fin, tâche désactivée (`Active`) ; ressources (nom, initiales, groupe, courriel) ;
 * affectations (ressources de chaque tâche, avec leur part, D-1525) ; tâche arrêtée puis reprise (D-1526). La tâche récapitulative du projet (`UID` 0) et les tâches
 * vides (`IsNull`) ne sont pas des lignes. Rien n'est calculé au-delà du fichier
 * (ses calendriers ne servent qu'à reconnaître une tâche interrompue).
 */
import { elements, firstElement, innerText, parseXml, rawDepthExceeds, rawElementsExceed, rootElement, XmlError, type XmlElement } from '../documents/xml';
import { plural } from '../domain/text';
import type { CsvIssue, CsvTable } from './csv';
import { DEFAULT_WORK_TIME, dependencyTypeOf, validMinutesPerDay, type PlanningTaskLinks } from './planning-links';
import { interruptionReader, type Interruption } from './mspdi-calendars';
import { fileHalves, planningMark, type PlanningMark } from './planning-marks';
import type { DayHalves } from '../domain/day-halves';
import type { TaskScheduling } from '../domain/task-constraint';
import { pausesFromCode } from '../domain/task-pauses';
import { constraintFromFile } from './scheduling';
import { PLANNING_END_HEADER, PLANNING_PERSON_HEADER, PLANNING_START_HEADER, PROJECT_OS_FIELDS, type PlanningItemOrigin } from './planning-return';
import { clipValue, joinBounded, PLANNING_LIMITS, quoteShort, valueCutMessage, type PlanningLimits } from './mpx';
import { taskPeople, type TaskAssignment, type TaskPeople } from './several-people';

export interface MspdiTask {
  uid: string;
  id: string;
  name: string;
  outlineLevel: number | null;
  outlineNumber: string;
  wbs: string;
  /** `AAAA-MM-JJ` (partie date de l'horodatage du fichier) ; `null` si absent. */
  start: string | null;
  finish: string | null;
  /** Durée en heures lue d'une durée ISO 8601 (`PT16H0M0S`) ; `null` si absente ou illisible. */
  durationHours: number | null;
  milestone: boolean;
  summary: boolean;
  percentComplete: number | null;
  notes: string;
  /**
   * UID des prédécesseurs, avec le type de lien (`FS`, `SS`, `FF`, `SF`) ; D-337 : `lagDays`, décalage en jours de travail (du projet, `minutesPerDay`) quand le fichier en
   * donne un non nul (`LinkLag` en dixièmes de minute ; un décalage en pourcentage ou en temps écoulé n'est pas lu, voir `lagOf`).
   * D-424 : `lagUnread` marque un tel décalage non lu (compté à l'import des liens) ; `typeUnknown` garde un code `Type` hors de 0 à 3
   * (la colonne de texte l'écrit « FS », comme avant ; l'import des liens l'écarte et le compte).
   */
  predecessors: { uid: string; type: string; lagDays?: number; lagUnread?: true; typeUnknown?: string }[];
  resourceNames: string[];
  /** D-1525 : ressources affectées, avec leur part ; absent : le fichier ne donne que leurs noms. */
  assignments?: TaskAssignment[];
  /** D-337 : début et fin réels (`ActualStart`, `ActualFinish`) ; `null` ou absent : non commencée, non finie. */
  actualStart?: string | null;
  actualFinish?: string | null;
  /** D-337 : dates de la référence n° 0 (`Baseline`) ; `null` ou absent : tâche non enregistrée dans la référence. */
  baselineStart?: string | null;
  baselineFinish?: string | null;
  /** D-559 : contrainte de date et date limite (`ConstraintType`, `ConstraintDate`, `Deadline`) ; absent : aucune. */
  scheduling?: TaskScheduling;
  /** D-559 : élément de Project OS exporté dans cette tâche (`PROJECT_OS_FIELDS`) ; absent : tâche d'un autre outil. */
  origin?: PlanningItemOrigin;
  /** D-1236 : heures `HH:MM` du début et de la fin ; absentes si le fichier n'en donne pas. */
  startTime?: string;
  finishTime?: string;
  /** D-1236 : tâche désactivée dans l'outil (`Active` à 0). */
  inactive?: true;
  /** D-1236 : durée en temps écoulé (jours de 24 h), à ne pas compter en jours de travail. */
  elapsed?: true;
  /** D-1526 : tâche arrêtée puis reprise dans l'outil. */
  interrupted?: Interruption;
}

export interface MspdiResource {
  uid: string;
  id: string;
  name: string;
  initials: string;
  group: string;
  email: string;
}

export interface MspdiProject {
  name: string;
  title: string;
  tasks: MspdiTask[];
  resources: MspdiResource[];
  issues: CsvIssue[];
  /** Coupures faites par les bornes (`PlanningLimits`, revue MC14-R-1) ; vide si tout a été lu. */
  cut: string[];
  /** D-424 (relecture) : minutes de travail par jour (`MinutesPerDay` de l'élément `Project`) ; absent ou illisible : 480 (8 h). */
  minutesPerDay?: number;
  /** D-1236 : début et fin de la journée par défaut du projet (`HH:MM`) ; absents : 8 h et 17 h. */
  dayStart?: string;
  dayEnd?: string;
}

const LINK_TYPES = ['FF', 'FS', 'SF', 'SS']; // valeurs 0 à 3 du format

/** Vrai si le texte ressemble à un XML de projet (racine `Project` de l'espace de noms de Microsoft Project). */
export function isMspdi(text: string): boolean {
  return /<Project\b[^>]*xmlns\s*=\s*["']http:\/\/schemas\.microsoft\.com\/project["']/.test(text.slice(0, 4096));
}

/** Heures d'une durée ISO 8601 (`PT8H30M0S`, `P1DT2H`) ; jours comptés 24 h (valeur brute du fichier). */
export function isoDurationHours(value: string): number | null {
  const m = /^-?P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(value.trim());
  if (!m || value.trim() === 'P' || value.trim() === 'PT') return null;
  const [, d, h, min, s] = m;
  const hours = Number(d ?? 0) * 24 + Number(h ?? 0) + Number(min ?? 0) / 60 + Number(s ?? 0) / 3600;
  return Math.round(hours * 100) / 100;
}

const text = (e: XmlElement | undefined, name: string) => {
  const c = e ? firstElement(e, name) : undefined;
  return c ? innerText(c).trim() : '';
};
const dateOf = (v: string) => (/^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
const timeOf = (v: string) => /^(?:\d{4}-\d{2}-\d{2}T)?(\d{2}:\d{2})/.exec(v)?.[1];
/** Durées en temps écoulé (`DurationFormat` ; au-delà de 32 : la même unité, estimée). */
const ELAPSED_FORMATS = new Set(['4', '6', '8', '10', '12', '20', '36', '38', '40', '42', '44', '52']);
const minutesOf = (time: string | undefined) => (time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : undefined);
const numOf = (v: string) => (v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

/**
 * Décalage d'un lien en jours de travail (D-337) : `LinkLag` en dixièmes de minute, divisé par la durée du jour du projet (D-424, relecture :
 * `MinutesPerDay` de l'élément `Project`, 480 minutes par défaut ; un projet en journées de 7 h compte 4 200 dixièmes par jour) ; absent, nul,
 * illisible, en pourcentage (`LagFormat` 19, 20) ou en temps écoulé (4, 6, 8, 10, 12 : compté en heures du calendrier civil, pas en heures de
 * travail) : rien (limite écrite).
 */
const UNREAD_LAG_FORMATS = new Set(['4', '6', '8', '10', '12', '19', '20']);
function lagOf(l: XmlElement, minutesPerDay: number): { lagDays?: number; lagUnread?: true } {
  const raw = numOf(text(l, 'LinkLag'));
  const format = text(l, 'LagFormat');
  if (raw === null || raw === 0) return {};
  if (UNREAD_LAG_FORMATS.has(format)) return { lagUnread: true };
  // Dixièmes de minute → jours de travail du projet (4 800 pour un jour de 8 h) ; arrondi au centième de jour.
  return { lagDays: Math.round((raw / (minutesPerDay * 10)) * 100) / 100 };
}

/** Dates de la référence n° 0 d'une tâche (D-337) : élément `Baseline` dont `Number` vaut 0 (ou est absent). */
function baselineOf(t: XmlElement): { baselineStart: string | null; baselineFinish: string | null } {
  const b = elements(t, 'Baseline').find((x) => (text(x, 'Number') || '0') === '0');
  return { baselineStart: dateOf(text(b, 'Start')), baselineFinish: dateOf(text(b, 'Finish')) };
}

export function parseMspdi(xml: string, limits: Readonly<PlanningLimits> = PLANNING_LIMITS): MspdiProject {
  const out: MspdiProject = { name: '', title: '', tasks: [], resources: [], issues: [], cut: [] };
  if (rawDepthExceeds(xml) || rawElementsExceed(xml)) {
    out.issues.push({ line: 0, message: 'XML de projet refusé : structure anormale (imbrication ou nombre d’éléments excessif).' });
    return out;
  }
  try {
    readProject(rootElement(parseXml(xml)), out, limits);
  } catch (e) {
    // Structure illisible (`XmlError`) ou valeur impossible à décoder (entité numérique hors d'Unicode : `RangeError`,
    // revue MC10-R-1) : erreur lisible, jamais une exception.
    const detail = e instanceof XmlError ? e.message : e instanceof RangeError ? 'caractère codé hors d’Unicode (entité numérique invalide)' : String(e);
    return { name: '', title: '', tasks: [], resources: [], issues: [{ line: 0, message: `XML de projet illisible : ${detail}.` }], cut: [] };
  }
  return out;
}

function readProject(root: XmlElement, out: MspdiProject, limits: Readonly<PlanningLimits>): void {
  const cutOnce = new Set<string>();
  const cut = (key: string, message: string) => {
    if (cutOnce.has(key)) return;
    cutOnce.add(key);
    out.cut.push(message);
    out.issues.push({ line: 1, message });
  };
  // Valeur coupée : le message situe l'élément et le champ (revue MC16-R-4), identifiant cité coupé.
  const clipAt = (v: string, where: string) => clipValue(v, limits.maxValueChars, (n) => cut(`value-${where}`, valueCutMessage(where, n, limits.maxValueChars)));
  const clip = (v: string) => clipAt(v, 'XML de projet');
  if (root.name !== 'Project') {
    out.issues.push({ line: 0, message: `Ce fichier XML n’est pas un XML de projet (racine « ${root.name} »).` });
    return;
  }
  const textC = (e: XmlElement | undefined, name: string, where?: string) => (where ? clipAt(text(e, name), `${where}, champ ${name}`) : clip(text(e, name)));
  // Un message par champ du projet (MC17-R-3).
  out.name = textC(root, 'Name', 'Projet');
  out.title = textC(root, 'Title', 'Projet');
  const minutesPerDay = validMinutesPerDay(numOf(text(root, 'MinutesPerDay')));
  if (minutesPerDay !== null) out.minutesPerDay = minutesPerDay;
  const [dayStart, dayEnd] = [timeOf(text(root, 'DefaultStartTime')), timeOf(text(root, 'DefaultFinishTime'))];
  if (dayStart && dayEnd) Object.assign(out, { dayStart, dayEnd });
  const resources = elements(firstElement(root, 'Resources') ?? root, 'Resource');
  for (const r of resources) {
    if (text(r, 'IsNull') === '1') continue;
    if (out.resources.length >= limits.maxRows) {
      cut('rows-res', `Plus de ${limits.maxRows} ressources : la lecture des ressources s’arrête là.`);
      break;
    }
    const uid = text(r, 'UID');
    const atR = `Ressource ${quoteShort(text(r, 'ID') || uid)}`;
    const name = textC(r, 'Name', atR);
    if (uid === '0' && !name) continue; // ressource vide réservée par Microsoft Project
    out.resources.push({ uid, id: textC(r, 'ID', atR), name, initials: textC(r, 'Initials', atR), group: textC(r, 'Group', atR), email: textC(r, 'EmailAddress', atR) });
  }
  const resourceName = new Map(out.resources.map((r) => [r.uid, r.name]));
  // Un matériel (type 0) ou un coût n'est pas une personne (D-1525) ; sans type, la ressource en est une.
  const about = new Map(resources.map((r) => [text(r, 'UID'), { thing: !['', '1'].includes(text(r, 'Type')) || text(r, 'IsCostResource') === '1', calendar: text(r, 'CalendarUID') }]));
  const assignmentsOf = new Map<string, XmlElement[]>();
  for (const a of elements(firstElement(root, 'Assignments') ?? root, 'Assignment')) {
    const task = text(a, 'TaskUID');
    const known = task ? assignmentsOf.get(task) : undefined;
    if (known) known.push(a);
    else if (task) assignmentsOf.set(task, [a]);
  }
  /** Affectations nommées d'une tâche ; sans ressource (UID -65535), il n'y a personne à nommer. */
  const assigned = (uid: string): TaskAssignment[] =>
    (assignmentsOf.get(uid) ?? []).flatMap((a) => {
      const res = text(a, 'ResourceUID');
      const name = resourceName.get(res);
      return name ? [{ name, thing: about.get(res)?.thing === true, units: numOf(text(a, 'Units')), work: isoDurationHours(text(a, 'Work')) }] : [];
    });
  const interruption = interruptionReader(root, out.minutesPerDay ?? DEFAULT_WORK_TIME.minutesPerDay, { opens: minutesOf(out.dayStart) ?? 480, closes: minutesOf(out.dayEnd) ?? 1020 });
  const originOf = originReader(root);
  for (const t of elements(firstElement(root, 'Tasks') ?? root, 'Task')) {
    const uid = text(t, 'UID');
    if (uid === '0' || text(t, 'IsNull') === '1') continue;
    const at = `Tâche ${quoteShort(text(t, 'ID') || uid)}`;
    if (out.tasks.length >= limits.maxRows) {
      cut('rows-tasks', `Plus de ${limits.maxRows} tâches : la lecture des tâches s’arrête là.`);
      break;
    }
    const duration = text(t, 'Duration');
    const assignments = assigned(uid);
    const elapsed = ELAPSED_FORMATS.has(text(t, 'DurationFormat'));
    const plain = !elapsed && text(t, 'Milestone') !== '1' && text(t, 'Summary') !== '1';
    const interrupted = plain
      ? interruption({
          start: text(t, 'Start'),
          finish: text(t, 'Finish'),
          durationMinutes: (isoDurationHours(duration) ?? 0) * 60,
          calendar: text(t, 'CalendarUID'),
          resourceCalendars: (assignmentsOf.get(uid) ?? []).map((a) => about.get(text(a, 'ResourceUID'))?.calendar ?? ''),
          assignments: assignmentsOf.get(uid) ?? [],
        })
      : null;
    out.tasks.push({
      uid,
      id: textC(t, 'ID', at),
      name: textC(t, 'Name', at),
      outlineLevel: numOf(text(t, 'OutlineLevel')),
      outlineNumber: textC(t, 'OutlineNumber', at),
      wbs: textC(t, 'WBS', at),
      start: dateOf(text(t, 'Start')),
      finish: dateOf(text(t, 'Finish')),
      durationHours: duration ? isoDurationHours(duration) : null,
      milestone: text(t, 'Milestone') === '1',
      summary: text(t, 'Summary') === '1',
      percentComplete: numOf(text(t, 'PercentComplete')),
      notes: textC(t, 'Notes', at),
      predecessors: elements(t, 'PredecessorLink')
        .map((l) => {
          const code = text(l, 'Type') || '1';
          const type = LINK_TYPES[Number(code)];
          return { uid: text(l, 'PredecessorUID'), type: type ?? 'FS', ...(type ? {} : { typeUnknown: code.slice(0, 20) }), ...lagOf(l, out.minutesPerDay ?? DEFAULT_WORK_TIME.minutesPerDay) };
        })
        .filter((l) => l.uid),
      resourceNames: [...new Set(assignments.map((a) => a.name))],
      ...(assignments.length ? { assignments } : {}),
      actualStart: dateOf(text(t, 'ActualStart')),
      actualFinish: dateOf(text(t, 'ActualFinish')),
      ...baselineOf(t),
      ...schedulingRead(t),
      ...originOf(t),
      ...hoursOf(t),
      ...(elapsed ? { elapsed: true as const } : {}),
      ...(interrupted ? { interrupted } : {}),
    });
  }
}

/** D-1236 : heures du début et de la fin, tâche désactivée ; rien de ce que le fichier ne dit pas. */
function hoursOf(t: XmlElement): Pick<MspdiTask, 'startTime' | 'finishTime' | 'inactive'> {
  const [startTime, finishTime] = [timeOf(text(t, 'Start')), timeOf(text(t, 'Finish'))];
  return {
    ...(startTime ? { startTime } : {}),
    ...(finishTime ? { finishTime } : {}),
    ...(text(t, 'Active') === '0' ? { inactive: true } : {}),
  };
}

/**
 * D-559 : lit la référence et l'identifiant posés par notre export, si le fichier déclare ces deux champs personnalisés sous leur alias, et les dates
 * réelles que l'export a remplies.
 */
function originReader(root: XmlElement): (t: XmlElement) => { origin?: PlanningItemOrigin } {
  const declared = elements(firstElement(root, 'ExtendedAttributes') ?? root, 'ExtendedAttribute');
  const fieldOf = (alias: string) => text(declared.find((d) => text(d, 'Alias') === alias), 'FieldID');
  const refField = fieldOf(PROJECT_OS_FIELDS.ref.alias);
  const idField = fieldOf(PROJECT_OS_FIELDS.id.alias);
  if (!refField || !idField) return () => ({});
  const filledField = fieldOf(PROJECT_OS_FIELDS.filledActuals.alias);
  const heldField = fieldOf(PROJECT_OS_FIELDS.heldStart.alias);
  const pausesField = fieldOf(PROJECT_OS_FIELDS.pauses.alias);
  return (t) => {
    const values = elements(t, 'ExtendedAttribute');
    const valueOf = (field: string, max = 64) => text(values.find((v) => text(v, 'FieldID') === field), 'Value').slice(0, max);
    const [ref, id] = [valueOf(refField), valueOf(idField)];
    const filledActuals = filledField ? valueOf(filledField) : '';
    const heldStart = heldField ? valueOf(heldField) : '';
    const pauses = pausesField ? pausesFromCode(valueOf(pausesField, 255)) : undefined;
    return ref && id ? { origin: { ref, id, ...(filledActuals ? { filledActuals } : {}), ...(heldStart ? { heldStart } : {}), ...(pauses ? { pauses } : {}) } } : {};
  };
}

/** D-559 : contrainte et date limite d'une tâche ; rien si le fichier n'en donne pas (ou une contrainte sans effet, `constraintFromFile`). */
function schedulingRead(t: Parameters<typeof baselineOf>[0]): { scheduling?: TaskScheduling } {
  const constraint = constraintFromFile(text(t, 'ConstraintType'), dateOf(text(t, 'ConstraintDate')), dateOf(text(t, 'Start')));
  const deadline = dateOf(text(t, 'Deadline'));
  return constraint || deadline ? { scheduling: { constraint, deadline } } : {};
}

export const MSPDI_TASK_HEADERS = [
  'Identificateur unique',
  'N°',
  'Nom',
  'Niveau hiérarchique',
  'Numéro hiérarchique',
  'WBS',
  PLANNING_START_HEADER,
  PLANNING_END_HEADER,
  'Durée (h)',
  'Jalon',
  'Récapitulative',
  '% achevé',
  'Prédécesseurs',
  PLANNING_PERSON_HEADER,
  'Notes',
  // D-337 : avancement réel et référence n° 0 (en fin de table : les colonnes d'avant gardent leur place).
  'Début réel',
  'Fin réelle',
  'Début de référence',
  'Fin de référence',
] as const;

/** Tableau d'import des tâches (une tâche = une ligne), au même format que la lecture CSV. */
export function mspdiTaskTable(p: MspdiProject, limits: Readonly<PlanningLimits> = PLANNING_LIMITS): CsvTable {
  const idOf = new Map(p.tasks.map((t) => [t.uid, t.id || t.uid]));
  const yesNo = (b: boolean) => (b ? 'Oui' : 'Non');
  // Bornes (MC14-R-1, MC15-R-2, MC15-R-4) : listes recopiées par tâche (ressources, prédécesseurs) jointes sans construire
  // au-delà de `maxValueChars` ; table arrêtée avant `maxTableChars`. Chaque coupure est signalée dans `issues` et versée
  // dans `p.cut` (l'appelant doit la montrer).
  const issues = [...p.issues];
  const signalled = new Set<string>();
  const cut = (key: string, line: number, message: string) => {
    if (signalled.has(key)) return;
    signalled.add(key);
    issues.push({ line, message });
    // Un second appel sur le même projet ne double pas les coupures (revue MC16-R-5).
    if (!p.cut.includes(message)) p.cut.push(message);
  };
  let chars = 0;
  const rows: CsvTable['rows'] = [];
  const planningLinks: PlanningTaskLinks[] = [];
  const planningScheduling: (TaskScheduling | null)[] = [];
  const planningOrigins: (PlanningItemOrigin | null)[] = [];
  const planningMarks: (PlanningMark | null)[] = [];
  const planningHalves: (DayHalves | null)[] = [];
  const people: (TaskPeople | null)[] = [];
  const day = { start: p.dayStart, end: p.dayEnd, minutesPerDay: p.minutesPerDay };
  for (const [i, t] of p.tasks.entries()) {
    const line = i + 1;
    const where = `Tâche ${quoteShort(t.id || t.uid)}`;
    const list = (parts: string[], sep: string, what: string) =>
      joinBounded(parts, sep, limits.maxValueChars, (n) => cut(`${what}-${line}`, line, `${where} : liste des ${what} (${plural(n, 'élément', 'éléments')}) coupée à ${limits.maxValueChars} caractères.`));
    const cells = [
      t.uid,
      t.id,
      t.name,
      t.outlineLevel === null ? '' : String(t.outlineLevel),
      t.outlineNumber,
      t.wbs,
      t.start ?? '',
      t.finish ?? '',
      t.durationHours === null ? '' : String(t.durationHours),
      yesNo(t.milestone),
      yesNo(t.summary),
      t.percentComplete === null ? '' : String(t.percentComplete),
      list(
        t.predecessors.map((l) => `${idOf.get(l.uid) ?? l.uid}${l.type === 'FS' ? '' : l.type}`),
        ';',
        'prédécesseurs',
      ),
      list(t.resourceNames, ', ', 'ressources'),
      t.notes,
      t.actualStart ?? '',
      t.actualFinish ?? '',
      t.baselineStart ?? '',
      t.baselineFinish ?? '',
    ].map((c) => clipValue(c, limits.maxValueChars, (n) => cut(`cell-${line}`, line, valueCutMessage(where, n, limits.maxValueChars))));
    const size = cells.reduce((n, c) => n + c.length, 0);
    if (chars + size > limits.maxTableChars) {
      cut('table', line, `Table des tâches : plus de ${limits.maxTableChars} caractères ; seules les ${rows.length} premières tâches sont lues.`);
      break;
    }
    chars += size;
    rows.push({ line, cells, issue: t.name ? null : `${where} sans nom.` }); // identifiant cité coupé (MC17-R-2)
    // D-424 : liens structurés (identifiant unique cité, type, décalage), à côté de la colonne de texte.
    planningScheduling.push(t.origin?.pauses ? { constraint: null, deadline: null, ...t.scheduling, pauses: t.origin.pauses } : (t.scheduling ?? null));
    planningOrigins.push(t.origin ?? null);
    planningMarks.push(planningMark(t, day));
    planningHalves.push(fileHalves(t, day));
    people.push(taskPeople(t.assignments ?? t.resourceNames.map((name) => ({ name, thing: false, units: null, work: null }))));
    planningLinks.push({
      key: t.uid,
      predecessors: t.predecessors.map((l) => ({
        key: l.uid,
        type: l.typeUnknown ? null : dependencyTypeOf(l.type),
        lagDays: l.lagUnread ? null : (l.lagDays ?? 0),
        raw: `${quoteShort(idOf.get(l.uid) ?? l.uid, 20)}${l.typeUnknown ? ` type ${l.typeUnknown}` : l.type}${l.lagUnread ? ' (décalage)' : l.lagDays ? `${l.lagDays > 0 ? '+' : ''}${String(l.lagDays).replace('.', ',')}j` : ''}`,
      })),
    });
  }
  const planningPeople = { column: MSPDI_TASK_HEADERS.indexOf(PLANNING_PERSON_HEADER), tasks: people };
  return { headers: [...MSPDI_TASK_HEADERS], headerLine: 0, rows, emptyLines: 0, issues, planningLinks, planningPeople, ...(planningScheduling.some(Boolean) ? { planningScheduling } : {}), ...(planningOrigins.some(Boolean) ? { planningOrigins } : {}), ...(planningMarks.some(Boolean) ? { planningMarks } : {}), ...(planningHalves.some(Boolean) ? { planningHalves } : {}) };
}

/** Tableau des ressources (une ressource = une ligne). */
export function mspdiResourceTable(p: MspdiProject): CsvTable {
  return {
    headers: ['Identificateur unique', 'N°', 'Nom', 'Initiales', 'Groupe', 'Adresse de messagerie'],
    headerLine: 0,
    rows: p.resources.map((r, i) => ({ line: i + 1, cells: [r.uid, r.id, r.name, r.initials, r.group, r.email], issue: null })),
    emptyLines: 0,
    issues: [],
  };
}
