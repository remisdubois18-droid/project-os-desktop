/**
 * Agenda dans les deux sens (D-586) : comparaison à trois points entre les objets datés d'un projet, un agenda, et le dernier
 * état échangé. Calcul pur : aucun réseau, aucune écriture. Le service montre les lignes, reçoit les choix, puis applique.
 *
 * - changé dans Project OS seulement : l'agenda reçoit ; changé dans l'agenda seulement : l'objet reçoit ; les deux
 *   différemment : conflit à trancher, champ par champ ; sans dernier état, un écart est un conflit ;
 * - rien n'est supprimé ni retiré sans un choix explicite ;
 * - un événement en série, privé, ou que le service ne laisse pas modifier est lu, jamais écrit ;
 * - un événement que Project OS n'a pas écrit n'est modifié que si la personne le coche (ses invités peuvent être prévenus) ;
 * - échéance et jalon n'ont qu'un jour : une heure ou une durée donnée dans l'agenda y reste, sans changer l'objet ;
 * - le titre d'un jalon vient de la méthode : seule sa date se change depuis l'agenda.
 */
import { formatDateFr } from '../../domain/dates';
import { receivedTitle } from '../../domain/text';
import type { AgendaDraft, AgendaEvent, AgendaUnread } from './port';
import { dayWhen, daysBetween, firstDay, hasHours, isDay, lastDay, meetingWhen, momentsOf, shiftMoment, whenKey, whenLabel, type AgendaWhen } from './moments';

export const AGENDA_OBJECT_KINDS = ['action', 'meeting', 'milestone'] as const;
export type AgendaObjectKind = (typeof AGENDA_OBJECT_KINDS)[number];
export const AGENDA_FIELDS = ['title', 'when', 'place'] as const;
export type AgendaField = (typeof AGENDA_FIELDS)[number];
export const AGENDA_FIELD_LABELS: Readonly<Record<AgendaField, string>> = { title: 'Titre', when: 'Date et heure', place: 'Lieu' };

export const PRIVATE_TITLE = 'Occupé';
export const UNTITLED = '(sans objet)';
export const TITLE_MAX = 500;

export interface AgendaObject {
  /** `<id>@project-os`. */
  key: string;
  kind: AgendaObjectKind;
  itemId: string | null;
  phaseKey: string | null;
  ref: string | null;
  title: string;
  when: AgendaWhen;
  /** Lieu ; `null` : ce type d'objet n'a pas de lieu, il n'est pas comparé. */
  place: string | null;
  /** Objet terminé : suivi s'il l'est déjà, jamais envoyé de nouveau. */
  done: boolean;
}

/** Objet relié qui n'a plus sa place dans l'agenda. */
export interface AgendaGone {
  key: string;
  kind: AgendaObjectKind;
  itemId: string | null;
  ref: string | null;
  title: string;
  reason: string;
  /** Élément effacé définitivement : ni sa nature ni son titre ne sont gardés, ceux de l'événement sont montrés. */
  erased?: boolean;
}

export interface AgendaBase {
  title: string;
  when: AgendaWhen;
  place: string | null;
}

export interface AgendaLink {
  key: string;
  itemId: string | null;
  /** `null` : objet que la personne ne veut pas suivre, jamais envoyé. */
  eventId: string | null;
  /** Événement né dans l'agenda, repris comme réunion. */
  foreign: boolean;
  state: 'followed' | 'unfollowed';
  base: AgendaBase | null;
}

export interface AgendaInclude {
  actions: boolean;
  meetings: boolean;
  milestones: boolean;
}

export interface AgendaPlanInput {
  projectName: string;
  objects: readonly AgendaObject[];
  gone: readonly AgendaGone[];
  links: readonly AgendaLink[];
  /** Événements de la période. */
  events: readonly AgendaEvent[];
  /** Événements reliés absents de la période, relus un par un (`linksToCheck`) ; `null` : supprimé de l'agenda. */
  fetched: ReadonlyMap<string, AgendaEvent | null>;
  /** Événements présents mais illisibles (D-850) : leur objet n'est ni dit supprimé de l'agenda, ni envoyé de nouveau. */
  unread?: readonly AgendaUnread[];
  /** Événements déjà connus d'un objet par une invitation envoyée depuis Project OS : identifiant ou UID → clé de l'objet. */
  known?: ReadonlyMap<string, string>;
  include: AgendaInclude;
  proposeNew: boolean;
  from: string;
  /** Exclue. */
  to: string;
  stationZone: string;
  writable: boolean;
}

export const AGENDA_DECISIONS = ['apply', 'send', 'create', 'link', 'recreate', 'remove', 'unfollow', 'follow', 'skip'] as const;
export type AgendaDecision = (typeof AGENDA_DECISIONS)[number];
export const AGENDA_RESOLUTIONS = ['project', 'agenda', 'ignore'] as const;
export type AgendaResolution = (typeof AGENDA_RESOLUTIONS)[number];

export interface AgendaChange {
  field: AgendaField;
  label: string;
  /** Valeurs montrées ; `base` : `null` sans dernier état échangé. */
  base: string | null;
  project: string;
  agenda: string;
  /** `none` : écart montré, que Project OS ne peut écrire nulle part. */
  direction: 'to_project' | 'to_agenda' | 'conflict' | 'none';
  /** Choix permis : à faire sur un conflit ; facultatif sur une valeur de l'agenda, reprise sinon. */
  options: AgendaResolution[];
}

export type AgendaRowKind = 'linked' | 'same' | 'new_in_project' | 'new_in_agenda' | 'missing_in_agenda' | 'gone_in_project' | 'unfollowed';

export interface AgendaRow {
  id: string;
  kind: AgendaRowKind;
  objectKind: AgendaObjectKind;
  itemId: string | null;
  ref: string | null;
  title: string;
  when: string;
  /** Premier jour d'un événement nouveau dans l'agenda. */
  day?: string;
  place: string;
  changes: AgendaChange[];
  /** Décision proposée, et décisions permises. */
  decision: AgendaDecision;
  allowed: AgendaDecision[];
  notes: string[];
  private: boolean;
  recurring: boolean;
  /** Révision lue : elle entre dans l'empreinte de l'analyse. */
  etag: string | null;
}

export interface AgendaRowSource {
  object: AgendaObject | null;
  event: AgendaEvent | null;
  link: AgendaLink | null;
}

export interface AgendaPlan {
  rows: AgendaRow[];
  sources: Map<string, AgendaRowSource>;
  /** Objets reliés sans aucun écart. */
  unchanged: number;
  /** Événements écrits par Project OS pour un objet que ce projet ne connaît pas : ni proposés, ni touchés. */
  otherProjects: number;
}

const clean = (t: string): string => receivedTitle(t).replace(/\s+/gu, ' ');
const inWindow = (date: string, p: Pick<AgendaPlanInput, 'from' | 'to'>) => date >= p.from && date < p.to;
const includeOf = (i: AgendaInclude, kind: AgendaObjectKind) => (kind === 'action' ? i.actions : kind === 'meeting' ? i.meetings : i.milestones);

/** Titre d'un événement, sans la référence que l'agenda exporté mettait devant. */
function eventTitle(e: AgendaEvent, ref: string | null): string {
  const t = clean(e.title);
  const prefix = ref ? `${ref} — ` : null;
  return (prefix && t.startsWith(prefix) ? t.slice(prefix.length) : t).slice(0, TITLE_MAX);
}

/** Moment d'un événement, à la mesure de l'objet. */
export function eventWhen(e: AgendaEvent, kind: AgendaObjectKind, zones: readonly string[], stationZone: string): AgendaWhen | null {
  return kind === 'meeting' ? meetingWhen(e, zones) : dayWhen(e, stationZone);
}

/** Moment d'une réunion à créer depuis un événement : à défaut d'heures possibles, son premier jour. */
export const createdWhen = (e: AgendaEvent, stationZone: string): AgendaWhen => meetingWhen(e, [stationZone]) ?? { date: firstDay(e) };
export const createdTitle = (e: AgendaEvent): string => (e.private ? PRIVATE_TITLE : eventTitle(e, null) || UNTITLED);
export const baseOf = (o: Pick<AgendaObject, 'title' | 'when' | 'place'>): AgendaBase => ({ title: o.title, when: o.when, place: o.place });

/** Dit si l'événement d'un objet est de ceux que l'agenda porte sans qu'on sache le lire. */
function isUnread(unread: readonly AgendaUnread[] = []): (key: string, eventId: string | null | undefined) => boolean {
  const keys = new Set(unread.map((u) => u.ownKey));
  const ids = new Set(unread.map((u) => u.id));
  return (key, eventId) => keys.has(key) || (!!eventId && (ids.has(eventId) || ids.has(eventId.split('#')[0]!)));
}

/** Liens dont l'événement est absent de la période lue : à relire un par un, sans quoi un événement déplacé serait dit supprimé. */
export function linksToCheck(p: Pick<AgendaPlanInput, 'links' | 'events' | 'objects' | 'gone' | 'from' | 'to' | 'include' | 'unread'>): string[] {
  const read = new Set(p.events.map((e) => e.id));
  const own = new Set(p.events.map((e) => e.ownKey).filter(Boolean));
  const unread = isUnread(p.unread);
  const objects = new Map(p.objects.map((o) => [o.key, o]));
  const gone = new Map(p.gone.map((g) => [g.key, g]));
  return p.links
    .filter((l) => {
      if (l.state !== 'followed' || !l.eventId || read.has(l.eventId) || own.has(l.key) || unread(l.key, l.eventId)) return false;
      const o = objects.get(l.key);
      // Élément effacé : aucune date gardée. Son événement est signalé quand la période le montre, sans relecture une à une.
      if (!l.base && gone.get(l.key)?.erased) return false;
      const kind = o?.kind ?? gone.get(l.key)?.kind;
      if (!kind || !includeOf(p.include, kind)) return false;
      return (l.base ? inWindow(l.base.when.date, p) : true) || (!!o && inWindow(o.when.date, p));
    })
    .map((l) => l.eventId!);
}

/** Pourquoi Project OS ne peut pas écrire cet événement ; `null` : il le peut. */
function readOnlyReason(e: AgendaEvent, writable: boolean): string | null {
  if (!writable) return 'Cet agenda est en lecture seule : l’événement n’y sera pas modifié.';
  if (e.recurring) return 'Événement en série : Project OS le lit, sans jamais le modifier.';
  if (e.private) return 'Événement privé : Project OS ne le modifie pas.';
  if (!e.etag) return 'L’agenda ne laisse pas modifier cet événement : changez-le dans l’agenda.';
  return null;
}

function compare(o: AgendaObject, e: AgendaEvent, base: AgendaBase | null, p: AgendaPlanInput): { changes: AgendaChange[]; notes: string[]; stale: boolean } {
  const notes: string[] = [];
  const changes: AgendaChange[] = [];
  const readOnly = readOnlyReason(e, p.writable);
  let stale = !base;
  const add = (field: AgendaField, b: string | null, pv: string, av: string, shown: { base: string | null; project: string; agenda: string }, canPull: boolean, locked = readOnly) => {
    if (pv === av) {
      if (b !== pv) stale = true;
      return;
    }
    const projectMoved = b === null || b !== pv;
    const agendaMoved = b === null || b !== av;
    if (!projectMoved && !canPull) return;
    const wanted = projectMoved && agendaMoved && canPull ? 'conflict' : projectMoved ? 'to_agenda' : 'to_project';
    const direction = wanted === 'to_agenda' && locked ? 'none' : wanted;
    if (direction === 'none' && !notes.includes(locked!)) notes.push(locked!);
    const options: AgendaResolution[] = direction === 'conflict' ? (locked ? ['agenda', 'ignore'] : ['project', 'agenda', 'ignore']) : direction === 'to_project' && !locked ? ['agenda', 'project'] : [];
    changes.push({ field, label: AGENDA_FIELD_LABELS[field], ...shown, direction, options });
  };
  if (!e.private) {
    const [pt, at] = [clean(o.title), eventTitle(e, o.ref)];
    const canPull = o.kind !== 'milestone' && at !== '';
    if (at === '' && o.kind !== 'milestone') notes.push('L’événement n’a plus de titre dans l’agenda : celui de Project OS est gardé.');
    add('title', base ? clean(base.title) : null, pt, at, { base: base?.title ?? null, project: o.title, agenda: at }, canPull);
  }
  const zones = [...(hasHours(o.when) ? [o.when.timeZone] : []), p.stationZone];
  const aw = eventWhen(e, o.kind, zones, p.stationZone);
  if (aw) {
    const label = (w: AgendaWhen) => (o.kind === 'meeting' ? whenLabel(w, p.stationZone) : formatDateFr(w.date));
    add('when', base ? whenKey(base.when) : null, whenKey(o.when), whenKey(aw), { base: base ? label(base.when) : null, project: label(o.when), agenda: label(aw) }, true);
  } else if (hasHours(o.when)) {
    // Reprendre le seul jour garderait des heures qui n'existent nulle part : l'écart est montré, rien n'est écrit.
    const day = formatDateFr(firstDay(e));
    const why = readOnly ?? 'L’événement passe minuit ou n’a pas de durée : Project OS ne peut pas reprendre ces heures, et ne le modifie pas.';
    if (!notes.includes(why)) notes.push(why);
    changes.push({ field: 'when', label: AGENDA_FIELD_LABELS.when, base: base ? whenLabel(base.when, p.stationZone) : null, project: whenLabel(o.when, p.stationZone), agenda: `${day}, heures différentes`, direction: 'none', options: [] });
  } else {
    // Heures qu'une réunion ne peut pas porter : seul le premier jour se compare, et l'événement n'est pas réécrit.
    const day = firstDay(e);
    add('when', base?.when.date ?? null, o.when.date, day, { base: base ? formatDateFr(base.when.date) : null, project: formatDateFr(o.when.date), agenda: formatDateFr(day) }, true, readOnly ?? 'L’événement passe minuit ou n’a pas de durée : Project OS n’en reprend que le jour, et ne le modifie pas.');
  }
  if (o.place !== null && !e.private) {
    const [pp, ap] = [clean(o.place), clean(e.location).slice(0, TITLE_MAX)];
    add('place', base ? clean(base.place ?? '') : null, pp, ap, { base: base ? (base.place ?? '') : null, project: pp, agenda: ap }, true);
  }
  return { changes, notes, stale };
}

export function planAgenda(p: AgendaPlanInput): AgendaPlan {
  const rows: AgendaRow[] = [];
  const sources = new Map<string, AgendaRowSource>();
  let unchanged = 0;
  const byId = new Map(p.events.map((e) => [e.id, e]));
  const byOwn = new Map(p.events.filter((e) => e.ownKey).map((e) => [e.ownKey!, e]));
  for (const e of p.events) {
    const key = p.known?.get(e.id) ?? p.known?.get(e.uid);
    if (key && !byOwn.has(key)) byOwn.set(key, e);
  }
  const objects = new Map(p.objects.map((o) => [o.key, o]));
  const gone = new Map(p.gone.map((g) => [g.key, g]));
  const links = new Map(p.links.map((l) => [l.key, l]));
  const taken = new Set<string>();
  const unread = isUnread(p.unread);

  const push = (row: Partial<AgendaRow> & Pick<AgendaRow, 'id' | 'kind' | 'objectKind' | 'title' | 'decision' | 'allowed'>, source: AgendaRowSource) => {
    const e = source.event;
    rows.push({ itemId: null, ref: null, when: '', place: '', changes: [], notes: [], private: e?.private ?? false, recurring: e?.recurring ?? false, etag: e?.etag ?? null, ...row });
    sources.set(row.id, source);
  };
  const shown = (o: AgendaObject) => ({ id: `object:${o.key}`, objectKind: o.kind, itemId: o.itemId, ref: o.ref, title: o.title, when: o.kind === 'meeting' ? whenLabel(o.when, p.stationZone) : formatDateFr(o.when.date), place: o.place ?? '' });

  const compared = (o: AgendaObject, e: AgendaEvent, link: AgendaLink | null) => {
    const { changes, notes, stale } = compare(o, e, link?.base ?? null, p);
    const source = { object: o, event: e, link };
    if (!changes.length) {
      if (stale) push({ ...shown(o), kind: 'same', notes, decision: 'link', allowed: ['link', 'skip'] }, source);
      else if (notes.length) push({ ...shown(o), kind: 'linked', notes, decision: 'skip', allowed: ['skip'] }, source);
      else unchanged += 1;
      return;
    }
    // Événement né ailleurs : l'écrire peut prévenir ses invités, donc jamais d'office.
    const foreign = e.ownKey === null || link?.foreign === true;
    const foreignWrite = foreign && changes.some((c) => c.direction === 'to_agenda' || c.options.includes('project'));
    if (foreignWrite) notes.push('Cet événement n’a pas été écrit par Project OS. S’il a des invités, votre agenda peut les prévenir d’un changement.');
    if (changes.every((c) => c.direction === 'none')) {
      push({ ...shown(o), kind: 'linked', changes, notes, decision: 'skip', allowed: ['skip'] }, source);
      return;
    }
    push({ ...shown(o), kind: 'linked', changes, notes, decision: foreign && changes.some((c) => c.direction === 'to_agenda') ? 'skip' : 'apply', allowed: ['apply', 'skip'] }, source);
  };

  // 1. Objets déjà reliés, ou reconnus par leur clé.
  const free: AgendaObject[] = [];
  for (const o of p.objects) {
    if (!includeOf(p.include, o.kind)) continue;
    const link = links.get(o.key) ?? null;
    if (link?.state === 'unfollowed') {
      const e = (link.eventId ? byId.get(link.eventId) : null) ?? byOwn.get(o.key) ?? null;
      if (e) taken.add(e.id);
      if (inWindow(o.when.date, p)) push({ ...shown(o), kind: 'unfollowed', decision: 'skip', allowed: ['skip', 'follow'] }, { object: o, event: e, link });
      continue;
    }
    const event = (link?.eventId ? (byId.get(link.eventId) ?? p.fetched.get(link.eventId)) : undefined) ?? byOwn.get(o.key);
    if (event) taken.add(event.id);
    if (!event && unread(o.key, link?.eventId)) continue;
    if (event && !event.cancelled) compared(o, event, link);
    else if (event || (link?.eventId && p.fetched.has(link.eventId))) {
      push(
        {
          ...shown(o),
          kind: 'missing_in_agenda',
          notes: [event ? 'L’événement a été annulé dans l’agenda. L’élément du projet n’est pas supprimé.' : 'L’événement n’est plus dans l’agenda. L’élément du projet n’est pas supprimé.'],
          decision: 'skip',
          allowed: event || !p.writable ? ['skip', 'unfollow'] : ['skip', 'recreate', 'unfollow'],
        },
        { object: o, event: event ?? null, link },
      );
    } else if (!link) free.push(o);
  }

  // 2. Objets reliés qui n'ont plus leur place dans l'agenda.
  for (const g of p.gone) {
    const link = links.get(g.key);
    if (!g.erased && !includeOf(p.include, g.kind)) continue;
    const event = (link?.eventId ? (byId.get(link.eventId) ?? p.fetched.get(link.eventId)) : undefined) ?? byOwn.get(g.key);
    if (event) taken.add(event.id);
    if (!event || event.cancelled || link?.state === 'unfollowed') continue;
    const own = event.ownKey !== null && !link?.foreign;
    const locked = readOnlyReason(event, p.writable);
    const kind = g.erased && !isDay(event.start) ? 'meeting' : g.kind;
    push(
      {
        id: `object:${g.key}`,
        kind: 'gone_in_project',
        objectKind: kind,
        itemId: g.itemId,
        ref: g.ref,
        title: g.erased ? createdTitle(event) : g.title,
        when: whenLabel(eventWhen(event, kind, [p.stationZone], p.stationZone), p.stationZone),
        notes: [`${g.reason} L’événement est toujours dans l’agenda.`, ...(own && locked ? [locked] : []), ...(own ? [] : ['Il n’a pas été écrit par Project OS : retirez-le vous-même de l’agenda si besoin.'])],
        decision: 'skip',
        allowed: own && !locked ? ['skip', 'remove', 'unfollow'] : ['skip', 'unfollow'],
      },
      { object: null, event, link: link ?? { key: g.key, itemId: g.itemId, eventId: event.id, foreign: !own, state: 'followed', base: null } },
    );
  }

  // 3. Événements que Project OS ne connaît pas ; ceux qui ressemblent trait pour trait à une réunion s'y relient.
  const strangers: AgendaEvent[] = [];
  let otherProjects = 0;
  for (const e of p.events) {
    if (taken.has(e.id) || e.cancelled) continue;
    if (e.ownKey !== null) {
      if (!objects.has(e.ownKey) && !gone.has(e.ownKey)) otherProjects += 1;
      continue;
    }
    strangers.push(e);
  }
  // Même titre et même moment que la réunion qui serait créée depuis l'événement : c'est elle, déjà créée par une liaison d'avant.
  const twin = (e: AgendaEvent) =>
    free.find((o) => {
      if (o.kind !== 'meeting') return false;
      const title = e.private ? PRIVATE_TITLE : eventTitle(e, o.ref) || UNTITLED;
      if (clean(o.title).toLocaleLowerCase('fr') !== title.toLocaleLowerCase('fr')) return false;
      const at = eventWhen(e, 'meeting', [...(hasHours(o.when) ? [o.when.timeZone] : []), p.stationZone], p.stationZone);
      return at ? whenKey(at) === whenKey(o.when) : !hasHours(o.when) && firstDay(e) === o.when.date;
    });
  const linkable = new Set<string>();
  for (const e of strangers) {
    const o = twin(e);
    if (!o || linkable.has(o.key)) continue;
    linkable.add(o.key);
    taken.add(e.id);
    push({ ...shown(o), kind: 'same', notes: ['Même titre et même date que cet événement de l’agenda : les relier évite un doublon.'], decision: 'link', allowed: ['link', 'skip'] }, { object: o, event: e, link: null });
  }

  // 4. Objets à envoyer.
  for (const o of free) {
    if (linkable.has(o.key) || o.done || !inWindow(o.when.date, p)) continue;
    if (!p.writable) continue;
    // Un événement illisible au même titre et au même jour est sans doute le sien : l'envoi reste possible, jamais d'office.
    const alike = p.unread?.some((u) => u.date === o.when.date && clean(u.title).toLocaleLowerCase('fr') === clean(o.title).toLocaleLowerCase('fr'));
    push({ ...shown(o), kind: 'new_in_project', ...(alike ? { notes: ['L’agenda porte déjà un événement au même titre et à la même date, qui n’a pas pu être lu : l’envoyer ferait un doublon.'] } : {}), decision: alike ? 'skip' : 'send', allowed: ['send', 'skip', 'unfollow'] }, { object: o, event: null, link: null });
  }

  // 5. Événements à proposer comme réunions : jamais retenus d'office.
  if (p.proposeNew) {
    for (const e of strangers) {
      if (taken.has(e.id)) continue;
      const exact = meetingWhen(e, [p.stationZone]);
      const days = daysBetween(firstDay(e), lastDay(e));
      push(
        {
          id: `event:${e.id}`,
          kind: 'new_in_agenda',
          objectKind: 'meeting',
          title: createdTitle(e),
          when: whenLabel(createdWhen(e, p.stationZone), p.stationZone),
          day: firstDay(e),
          place: e.private ? '' : clean(e.location),
          notes: [
            ...(e.private ? ['Événement privé : son titre et son lieu ne sont pas montrés.'] : []),
            ...(e.recurring ? ['Événement en série : cette date seule serait créée.'] : []),
            ...(!exact ? ['L’événement passe minuit ou n’a pas de durée : la réunion serait créée sans heures, à son premier jour.'] : days > 0 && isDay(e.start) ? ['L’événement dure plusieurs jours : la réunion serait créée au premier.'] : []),
          ],
          decision: 'skip',
          allowed: ['skip', 'create'],
        },
        { object: null, event: e, link: null },
      );
    }
  }
  return { rows, sources, unchanged, otherProjects };
}

/* ------------------------------------------------------------------ Choix */

export interface AgendaChoices {
  /** Ligne → décision parmi celles permises ; absente : décision proposée. */
  rows?: Record<string, AgendaDecision> | undefined;
  /** `<ligne>|<champ>` → choix entre les deux valeurs ; absent : un conflit reste à trancher, une valeur de l'agenda est reprise. */
  conflicts?: Record<string, AgendaResolution> | undefined;
}

export const conflictKey = (rowId: string, field: AgendaField): string => `${rowId}|${field}`;
export const decisionOf = (row: Pick<AgendaRow, 'id' | 'decision'>, c: AgendaChoices): AgendaDecision => c.rows?.[row.id] ?? row.decision;

/** Champs que l'application écrit de chaque côté pour une ligne reliée. */
export function fieldsToWrite(row: Pick<AgendaRow, 'id' | 'decision' | 'changes'>, c: AgendaChoices): { toProject: AgendaField[]; toAgenda: AgendaField[]; open: AgendaField[] } {
  const out = { toProject: [] as AgendaField[], toAgenda: [] as AgendaField[], open: [] as AgendaField[] };
  if (decisionOf(row, c) !== 'apply') return out;
  for (const x of row.changes) {
    if (x.direction === 'none') continue;
    const chosen = c.conflicts?.[conflictKey(row.id, x.field)];
    const choice = x.direction === 'conflict' ? chosen : x.direction === 'to_project' ? (chosen ?? 'agenda') : 'project';
    if (choice === 'agenda') out.toProject.push(x.field);
    else if (choice === 'project') out.toAgenda.push(x.field);
    else if (choice === undefined) out.open.push(x.field);
  }
  return out;
}

export interface AgendaTotals {
  toProject: number;
  toAgenda: number;
  /** Conflits encore sans choix. */
  open: number;
  /** Lignes signalées sans suite choisie (événement ou objet disparu). */
  signals: number;
  /** Liens et suivis réglés, sans rien changer au projet ni à l'agenda. */
  settled: number;
}

/** Ce que feraient ces choix : une ligne compte une fois de chaque côté. */
export function agendaTotals(rows: readonly AgendaRow[], c: AgendaChoices): AgendaTotals {
  const t: AgendaTotals = { toProject: 0, toAgenda: 0, open: 0, signals: 0, settled: 0 };
  for (const row of rows) {
    const d = decisionOf(row, c);
    const f = fieldsToWrite(row, c);
    if (f.toProject.length || d === 'create') t.toProject += 1;
    if (f.toAgenda.length || d === 'send' || d === 'recreate' || d === 'remove') t.toAgenda += 1;
    if (d === 'link' || d === 'unfollow' || d === 'follow') t.settled += 1;
    t.open += f.open.length;
    if ((row.kind === 'missing_in_agenda' || row.kind === 'gone_in_project') && d === 'skip') t.signals += 1;
  }
  return t;
}

/** Première anomalie des choix reçus : une décision ou un conflit que l'analyse ne permet pas. */
export function choicesProblem(rows: readonly AgendaRow[], c: AgendaChoices): string | null {
  const byId = new Map(rows.map((r) => [r.id, r]));
  for (const [id, d] of Object.entries(c.rows ?? {})) if (!byId.get(id)?.allowed.includes(d)) return 'Un choix ne correspond plus à cette analyse.';
  const allowed = new Map(rows.flatMap((r) => r.changes.map((x) => [conflictKey(r.id, x.field), x.options] as const)));
  for (const [key, r] of Object.entries(c.conflicts ?? {})) if (!allowed.get(key)?.includes(r)) return 'Un conflit tranché ne correspond plus à cette analyse.';
  return null;
}

/** Champs déjà égaux des deux côtés, ou que cet objet ne compare pas. */
export function equalFields(o: AgendaObject, e: AgendaEvent, stationZone: string): AgendaField[] {
  const out: AgendaField[] = [];
  if (!e.private && clean(o.title) === eventTitle(e, o.ref)) out.push('title');
  const at = eventWhen(e, o.kind, [...(hasHours(o.when) ? [o.when.timeZone] : []), stationZone], stationZone);
  if (at ? whenKey(at) === whenKey(o.when) : !hasHours(o.when) && firstDay(e) === o.when.date) out.push('when');
  if (o.place === null || (!e.private && clean(o.place) === clean(e.location).slice(0, TITLE_MAX))) out.push('place');
  return out;
}

/** Valeurs de l'agenda reprises dans l'objet, pour les champs donnés. */
export function pulled(o: AgendaObject, e: AgendaEvent, fields: readonly AgendaField[], stationZone: string): AgendaObject {
  const next = { ...o };
  if (fields.includes('title')) next.title = eventTitle(e, o.ref);
  if (fields.includes('when')) next.when = eventWhen(e, o.kind, [...(hasHours(o.when) ? [o.when.timeZone] : []), stationZone], stationZone) ?? { ...o.when, date: firstDay(e) };
  if (fields.includes('place') && o.place !== null) next.place = clean(e.location).slice(0, TITLE_MAX);
  return next;
}

/**
 * Dernier état après l'échange des champs `settled`. Sans état précédent, il reste absent tant qu'un écart demeure : cet écart
 * sera encore un conflit, jamais pris pour un changement d'un seul côté.
 */
export function nextBase(old: AgendaBase | null, o: AgendaObject, settled: readonly AgendaField[], differing: readonly AgendaField[]): AgendaBase | null {
  if (!old) return differing.some((f) => !settled.includes(f)) ? null : baseOf(o);
  return { title: settled.includes('title') ? o.title : old.title, when: settled.includes('when') ? o.when : old.when, place: settled.includes('place') ? o.place : old.place };
}

/* ------------------------------------------------------------------ Contenu écrit dans l'agenda */

const KIND_LABELS: Readonly<Record<AgendaObjectKind, string>> = { action: 'Échéance', meeting: 'Réunion', milestone: 'Jalon' };

/** Événement neuf. Le lien d'accès d'une réunion n'y est jamais écrit : il peut porter un code. */
export function newDraft(o: AgendaObject, projectName: string): AgendaDraft {
  return {
    ownKey: o.key,
    title: o.title,
    description: [`Projet : ${projectName}`, `${KIND_LABELS[o.kind]}${o.ref ? ` ${o.ref}` : ''}`, 'Suivi par Project OS'].join('\n'),
    location: o.place ?? '',
    ...momentsOf(o.when),
  };
}

/** Événement modifié : seuls les champs donnés changent ; notes, heures et durée ajoutées dans l'agenda sont gardées. */
export function editedDraft(o: AgendaObject, e: AgendaEvent, fields: readonly AgendaField[], stationZone: string): AgendaDraft {
  const d: AgendaDraft = { ownKey: o.key, title: e.title, description: e.description, location: e.location, start: e.start, end: e.end };
  if (fields.includes('title')) d.title = o.title;
  if (fields.includes('place')) d.location = o.place ?? '';
  if (fields.includes('when')) {
    if (o.kind === 'meeting' && (hasHours(o.when) || !isDay(e.start))) Object.assign(d, momentsOf(o.when));
    else {
      const days = daysBetween(o.kind === 'meeting' ? firstDay(e) : dayWhen(e, stationZone).date, o.when.date);
      d.start = shiftMoment(e.start, days);
      d.end = shiftMoment(e.end, days);
    }
  }
  return d;
}
