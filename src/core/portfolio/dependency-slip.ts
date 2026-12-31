/**
 * Simuler le glissement d'un élément amont et voir son effet sur les éléments et jalons aval des autres projets (mandat D-288, tranche l4-4 ;
 * situation 10 ; S10-b en partie, S10-a ; UC-21, UC-16). Noyau pur, sans base, sans horloge, sans exception : il **n'écrit rien**.
 *
 * Règles reprises, jamais recopiées (CH-12) :
 * - le plan est celui du Gantt (`planSuccessorShift`, GANTT-LIENS, D-258), appelé **une seule fois** sur l'ensemble des éléments lus de tous les
 *   projets lus : un lien entre deux projets lus est suivi comme un lien du même projet ; un lien n'est « externe » (jamais suivi) que si une de ses
 *   extrémités n'est pas lue (élément non lu, projet non lu, élément supprimé, projet dont les jours de l'équipe ne sont pas lus) ;
 * - seulement repousser, de 1 à 130 jours de travail ; le départ glisse par `shifted` (un jalon d'un bloc) sur ses jours, ceux d'une ligne du Gantt
 *   (personne responsable, sinon l'équipe de son projet, avec la mention) ; jamais de repli sur un autre calendrier ;
 * - période d'un élément : `timedTaskOf` (la période du Gantt, jalon par `isMilestoneType`), comme les conflits du portefeuille (L1-A) ;
 * - fin de chaque projet avant et après : `projectEnd` de la simulation de charge (l4-2), sur des copies écrites par `writeSpan` ;
 * - marge d'un lien non repoussé : `dependencyGap`, la seule règle du Gantt et du portefeuille.
 *
 * Un élément ou un projet non lu (au-delà du plafond, lecture en échec, absent d'une copie) n'est **jamais nommé** : le lien qui y mène
 * est dit « non consultable ici, à vérifier » (`REPLACEMENT_END_LABEL`).
 */
import { withProjectCode } from '../domain/qualified-ref';
import type { SharedWorkload, WorkloadScenarioRequest, WorkloadScenarioSlipChange } from '../contracts/api/portfolio';
import type { Item, Project } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { formatDateFr, toIsoDate } from '../domain/dates';
import { sameHalves } from '../domain/day-halves';
import { dependencyGap, shifted, timingShort, type DependencyType, type TimedTask } from '../domain/link-timing';
import { stateCategory } from '../domain/method-model';
import { barSpan, shiftTree } from '../domain/parent-links';
import { schedulingOf } from '../domain/task-constraint';
import { planSuccessorShift, SHIFT_MAX, type KeptReason, type ShiftLink, type ShiftTask } from '../domain/successor-shift';
import type { WorkCalendar } from '../domain/workdays';
import { pushTo } from '../domain/grouping';
import { formatAmount, roundAmount } from '../finance';
import { REPLACEMENT_END_LABEL, timedTaskOf } from './dependencies';
import { SCENARIO_UNKNOWN_ITEM, projectEnd, workloadPersonOf, writeSpan } from './workload-scenario';

/** Bornes du glissement : de 1 à 130 jours de travail (comme un report de la simulation de charge). */
export const SLIP_MIN_DAYS = 1;
export const SLIP_MAX_DAYS = 130;
/** Plafond des projets lus pour une simulation (les suivants ne sont pas lus, et c'est dit). */
export const SLIP_MAX_PROJECTS = 30;

/** Phrases de la simulation (une seule source pour l'écran, la note du guide et les essais). */
export const SLIP_NOTHING_WRITTEN =
  'Simulation : rien n’est écrit. Aucun élément, aucun lien ni aucune charge ne change, dans ce projet comme dans les autres ; les liens entre projets sont suivis en lecture seulement.';
export const SLIP_UNREAD = `${REPLACEMENT_END_LABEL}, à vérifier`;
/** Tranche l4-4b (S10-b) : règle de la charge après le glissement (une seule source pour l'écran, la note du guide et les essais). */
export const SLIP_LOAD_AFTER_RULE =
  'Charge après le glissement : pour chaque unité, la personne qui porte le plus des éléments déplacés et toutes celles qui en portent une part, aujourd’hui et après, comptées par la règle de la charge partagée (capacités, jours de travail, surcharges) aux dates du plan du glissement ; rien n’est écrit, rien ne s’applique.';
export const SLIP_RULES: readonly string[] = [
  SLIP_NOTHING_WRITTEN,
  `Glissement : l’élément de départ est repoussé de ${SLIP_MIN_DAYS} à ${SLIP_MAX_DAYS} jours de travail de sa personne responsable (sinon de l’équipe de son projet), comme dans le Gantt ; seulement repousser, jamais avancer ; un jalon glisse d’un bloc.`,
  'Les éléments qui en dépendent, dans son projet et dans les autres projets liés, sont repoussés juste assez, lien par lien, par la règle du Gantt (type et décalage du lien, jours de travail de chaque élément comme une ligne du Gantt) ; un élément qui a assez de marge ne bouge pas.',
  `Jamais déplacés, et dits : élément terminé ou annulé, sans dates, supprimé, d’un projet dont les jours de l’équipe ne sont pas lus (aucun repli sur un autre calendrier), élément ou projet qui n’a pas été lu (« ${SLIP_UNREAD} », sans titre ni projet).`,
  'Fin de chaque projet : la dernière fin des éléments lus non annulés, avant et après le glissement. Les fins prévues des étapes (rubrique « Étapes et jalons ») ne sont pas déplacées.',
  `Refusé : départ terminé, annulé, sans dates ou qui a des sous-éléments ; dépendances en boucle ; plus de ${SHIFT_MAX} éléments à repousser. Au-delà de ${SLIP_MAX_PROJECTS} projets liés, les suivants ne sont pas lus.`,
  `Charge : la charge portée par les éléments déplacés est celle d’aujourd’hui (Portefeuille > « Charge partagée »). ${SLIP_LOAD_AFTER_RULE}`,
];

/** Jours d'un élément lu, comme une ligne du Gantt : calendrier et mention du repli sur l'équipe (`rowDaysOf`). */
export interface SlipDays {
  calendar: WorkCalendar;
  mention: string | null;
}

/** Un projet lu : sa méthode, ses éléments lus (supprimés compris) et les jours de chacun ; `days` `null` : jours de l'équipe non lus. */
export interface SlipProjectInput {
  project: Project;
  def: MethodDefinition;
  items: readonly Item[];
  days: ReadonlyMap<string, SlipDays> | null;
}

/** Un lien de dépendance lu : `succ` dépend de `pred` ; `projectId` : projet qui tient le lien (celui de l'aval). */
export interface SlipLinkInput {
  id: string;
  projectId: string;
  pred: string;
  succ: string;
  type?: DependencyType;
  lag?: number;
  createdAt: string;
  createdBy: string;
}

export interface SlipInput {
  startId: string;
  workdays: number;
  projects: readonly SlipProjectInput[];
  links: readonly SlipLinkInput[];
  /** Projets liés dont la lecture a échoué (jamais nommés). */
  failedProjects?: number;
  /** Borne de la lecture atteinte : plus de `SLIP_MAX_PROJECTS` projets, ou plus de `SHIFT_MAX` éléments atteints ; les projets plus loin ne sont pas lus. */
  capped?: 'projects' | 'items' | null;
}

export interface SlipSpan {
  start: string | null;
  end: string | null;
}

export interface SlipMove {
  itemId: string;
  ref: string;
  title: string;
  role: 'start' | 'follower' | 'milestone';
  days: number;
  before: SlipSpan;
  after: SlipSpan;
  mention: string | null;
  text: string;
}

export interface SlipKept {
  itemId: string;
  ref: string;
  title: string;
  text: string;
}

export interface SlipProjectResult {
  projectId: string;
  projectName: string;
  endBefore: string | null;
  endAfter: string | null;
  endText: string;
  moves: SlipMove[];
  kept: SlipKept[];
}

export type SlipLinkOutcome = 'moved' | 'margin' | 'kept' | 'unread';

/** Un lien suivi depuis un élément qui glisse, avec sa source (S10-a) et ce qu'il devient. Extrémité non lue : `null`, jamais nommée. */
export interface SlipLinkResult {
  linkId: string;
  pred: { itemId: string; ref: string; title: string; projectName: string; projectCode?: string };
  succ: { itemId: string; ref: string; title: string; projectName: string; projectCode?: string } | null;
  crossProject: boolean;
  source: string;
  outcome: SlipLinkOutcome;
  text: string;
}

export type SlipResult =
  | { status: 'refused'; text: string; rules: string[] }
  | { status: 'ok'; start: SlipMove; summary: string; projects: SlipProjectResult[]; links: SlipLinkResult[]; notes: string[]; rules: string[] };

const days = (n: number) => `${formatAmount(n)} ${n >= 2 ? 'jours' : 'jour'} de travail`;
const period = (s: SlipSpan): string =>
  s.start && s.end && s.start !== s.end ? `du ${formatDateFr(s.start)} au ${formatDateFr(s.end)}` : s.end || s.start ? `le ${formatDateFr((s.end ?? s.start)!)}` : 'sans date';
/** Jour local d'un horodatage (comme les écrans) ; repli sur ses dix premiers caractères s'il ne se lit pas. */
const localDay = (at: string): string => {
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? at.slice(0, 10) : toIsoDate(d);
};
const refused = (why: string): SlipResult => ({ status: 'refused', text: `Glissement non simulé : ${why}.`, rules: [...SLIP_RULES] });

const KEPT_WORDS: Record<KeptReason | 'deleted' | 'no_days' | 'unread', string> = {
  moved: 'a déjà bougé : le lien n’est pas tenu',
  parent: 'suit ses sous-éléments : le lien n’est pas tenu',
  started: 'déjà commencé : non déplacé, à vérifier',
  done: 'terminé : non déplacé (ses dates réelles comptent), à vérifier',
  cancelled: 'annulé : non déplacé, à vérifier',
  no_dates: 'sans dates : non déplacé, à vérifier',
  outside_view: SLIP_UNREAD,
  other_project: SLIP_UNREAD,
  out_of_range: 'le repoussement sortirait des années 2000 à 2999 : non déplacé, à vérifier',
  constraint: 'tenu par sa contrainte de date : non déplacé, à vérifier',
  deleted: 'supprimé : le lien vise un élément qui n’existe plus, à vérifier',
  no_days: 'jours de travail de l’équipe de son projet non lus : non déplacé (aucun repli sur un autre calendrier), à vérifier',
  unread: SLIP_UNREAD,
};

interface Read {
  item: Item;
  input: SlipProjectInput;
}

/**
 * Simule le glissement de `startId` de `workdays` jours de travail et ses effets sur les avals de tous les projets lus. Lecture pure : les éléments
 * donnés ne sont jamais modifiés (copies), rien n'est écrit.
 */
export function simulateDependencySlip(input: SlipInput): SlipResult {
  if (!Number.isInteger(input.workdays) || input.workdays < SLIP_MIN_DAYS || input.workdays > SLIP_MAX_DAYS) {
    return refused(`le nombre de jours de travail va de ${SLIP_MIN_DAYS} à ${SLIP_MAX_DAYS}`);
  }
  const read = new Map<string, Read>();
  for (const p of input.projects) for (const item of p.items) if (!read.has(item.id)) read.set(item.id, { item, input: p });
  const startRead = read.get(input.startId);
  if (!startRead || startRead.item.deletedAt) return refused(SCENARIO_UNKNOWN_ITEM);
  const { item: startItem, input: startProject } = startRead;
  const category = stateCategory(startProject.def, startItem.typeKey, startItem.state);
  if (category === 'done') return refused('l’élément de départ est terminé');
  if (category === 'cancelled') return refused('l’élément de départ est annulé');
  const startTimed = timedTaskOf(startItem, startProject.def);
  if (!startTimed) return refused('l’élément de départ n’a pas de dates');
  if (startProject.items.some((i) => i.parentId === startItem.id && !i.deletedAt)) return refused('l’élément de départ a des sous-éléments : sa période vient d’eux');
  const startDays = startProject.days?.get(startItem.id) ?? null;
  if (!startDays) return refused('les jours de travail de l’équipe de son projet ne sont pas lus (aucun repli sur un autre calendrier)');
  const startAfter = shifted(startDays.calendar, startTimed, input.workdays);
  if (!startAfter) return refused('le glissement sortirait des années 2000 à 2999');

  // Tâches du plan : les éléments lus, non supprimés, des projets dont les jours sont lus ; chacune avec ses jours (jamais de repli).
  const tasks: ShiftTask[] = [];
  const timed = new Map<string, TimedTask | null>();
  for (const [id, r] of read) {
    if (r.item.deletedAt || !r.input.days) continue;
    const d = r.input.days.get(id);
    if (!d) continue;
    const t = timedTaskOf(r.item, r.input.def);
    timed.set(id, t);
    tasks.push({
      id,
      start: t?.start ?? null,
      end: t?.end ?? null,
      milestone: t?.milestone ?? false,
      category: stateCategory(r.input.def, r.item.typeKey, r.item.state),
      calendar: d.calendar,
      started: !!r.item.actualStart,
      mention: d.mention,
      constraint: schedulingOf(r.item).constraint,
      ...(t?.halves ? { halves: t.halves } : {}),
    });
  }
  const inPlan = new Set(tasks.map((t) => t.id));
  // Un lien n'est externe que si une extrémité n'est pas dans le plan (non lue, supprimée, ou d'un projet aux jours non lus).
  const links: ShiftLink[] = input.links.map((l) => ({
    pred: l.pred,
    succ: l.succ,
    ...(l.type ? { type: l.type } : {}),
    ...(l.lag ? { lag: l.lag } : {}),
    ...(!inPlan.has(l.pred) || !inPlan.has(l.succ) ? { external: true } : {}),
  }));
  // Un lien posé sur un parent vaut pour ses sous-éléments, comme dans le Gantt (D-1237) ; le parent suit leurs dates.
  const tree = shiftTree(new Map(tasks.map((t) => [t.id, read.get(t.id)!.item.parentId ?? null])), links, new Set(tasks.filter((t) => t.category !== 'cancelled').map((t) => t.id)));
  const plan = planSuccessorShift({
    moved: { id: startItem.id, start: startAfter.start, end: startAfter.end },
    tasks,
    links: tree.links,
    bars: tree.bars,
    calendar: startDays.calendar,
    projectItemIds: inPlan,
  });
  if (plan.status === 'cycle') return refused('l’élément de départ est pris dans une boucle de dépendances');
  if (plan.status === 'too_many') return refused(`plus de ${plan.max} éléments seraient repoussés`);
  if (plan.status === 'no_calendar') return refused('les jours de travail de l’équipe de son projet ne sont pas lus');

  // Copies des éléments, écrites par `writeSpan` : fins avant et après par `projectEnd` (rien n'est modifié dans les éléments donnés).
  const copies = new Map<string, Item[]>(input.projects.map((p) => [p.project.id, p.items.map((i) => ({ ...i, fields: { ...i.fields } }))]));
  const after = new Map<string, TimedTask>([[startItem.id, startAfter]]);
  const moves = new Map<string, SlipMove[]>();
  const kept = new Map<string, SlipKept[]>();
  const addMove = (projectId: string, m: SlipMove) => pushTo(moves, projectId, m);
  const addKept = (projectId: string, k: SlipKept) => {
    const list = kept.get(projectId) ?? [];
    if (!list.some((x) => x.itemId === k.itemId)) list.push(k);
    kept.set(projectId, list);
  };
  const write = (r: Read, t: TimedTask) => {
    const copy = copies.get(r.input.project.id)?.find((i) => i.id === r.item.id);
    if (copy) writeSpan({ def: r.input.def }, copy, t.start, t.end);
  };

  const startMove: SlipMove = {
    itemId: startItem.id,
    ref: startItem.ref,
    title: startItem.title,
    role: 'start',
    days: input.workdays,
    before: { start: startTimed.start, end: startTimed.end },
    after: { start: startAfter.start, end: startAfter.end },
    mention: startDays.mention,
    text: `${startTimed.milestone ? 'jalon de départ glissé' : 'glissé'} de ${days(input.workdays)}, ${period(startAfter)} (avant : ${period(startTimed)})`,
  };
  write(startRead, startAfter);
  addMove(startProject.project.id, startMove);

  for (const s of plan.shifts) {
    const r = read.get(s.id)!;
    const before = timed.get(s.id)!;
    const halves = s.halves ?? before.halves;
    const next: TimedTask = { start: s.start, end: s.end, milestone: before.milestone, ...(halves ? { halves } : {}) };
    after.set(s.id, next);
    write(r, next);
    addMove(r.input.project.id, {
      itemId: s.id,
      ref: r.item.ref,
      title: r.item.title,
      role: before.milestone ? 'milestone' : 'follower',
      days: s.days,
      before: { start: before.start, end: before.end },
      after: { start: s.start, end: s.end },
      mention: s.mention,
      text: `${before.milestone ? 'jalon repoussé' : 'repoussé'} de ${days(s.days)}, ${period(next)} (avant : ${period(before)})`,
    });
  }

  // Un parent dure le temps de ses sous-éléments : sa période d'avant, puis celle d'après si l'un d'eux a bougé.
  for (const [id, below] of tree.bars) {
    const was = barSpan(below, (x) => timed.get(x));
    const now = barSpan(below, (x) => after.get(x) ?? timed.get(x));
    if (!was || !now) continue;
    timed.set(id, { ...was, milestone: false });
    if (was.start !== now.start || was.end !== now.end || !sameHalves(was.halves, now.halves)) after.set(id, { ...now, milestone: false });
  }

  /** Raison dite pour un élément gardé : celles du plan, puis (extrémité hors du plan) supprimé, jours non lus ou non lu. */
  const keptReason = (id: string, reason: KeptReason): keyof typeof KEPT_WORDS => {
    if (reason !== 'other_project' && reason !== 'outside_view') return reason;
    const r = read.get(id);
    if (!r) return 'unread';
    if (r.item.deletedAt) return 'deleted';
    if (!r.input.days || !r.input.days.get(id)) return 'no_days';
    return 'unread';
  };
  const keptOf = new Map<string, keyof typeof KEPT_WORDS>();
  for (const k of plan.kept) {
    const why = keptReason(k.id, k.reason);
    keptOf.set(k.id, why);
    const r = read.get(k.id);
    if (!r || why === 'unread') continue;
    addKept(r.input.project.id, { itemId: k.id, ref: r.item.ref, title: r.item.title, text: KEPT_WORDS[why] });
  }

  // Liens suivis : ceux qui partent d'un élément qui glisse ; chacun avec sa source (S10-a) et son issue.
  const nameOfProject = new Map(input.projects.map((p) => [p.project.id, p.project.name]));
  const shiftDays = new Map(plan.shifts.map((s) => [s.id, s.days]));
  const linkResults: SlipLinkResult[] = [];
  const calOf = (id: string): WorkCalendar | null => read.get(id)?.input.days?.get(id)?.calendar ?? null;
  for (const l of input.links) {
    if (!after.has(l.pred)) continue;
    const p = read.get(l.pred)!;
    // Aval non lu (élément ou projet) : jamais nommé, ni par son titre, ni par son projet, ni par le projet qui tient le lien.
    const s = read.get(l.succ);
    const pred = { itemId: p.item.id, ref: p.item.ref, title: p.item.title, projectName: p.input.project.name, ...withProjectCode(p.input.project) };
    const succ = s ? { itemId: s.item.id, ref: s.item.ref, title: s.item.title, projectName: s.input.project.name, ...withProjectCode(s.input.project) } : null;
    const holder = succ ? nameOfProject.get(l.projectId) : undefined;
    const timing = timingShort(l.type ?? 'fs', l.lag ?? 0);
    const source = holder
      ? `lien posé dans le projet ${holder} le ${formatDateFr(localDay(l.createdAt))}${l.createdBy ? ` par ${l.createdBy}` : ''} (${timing})`
      : `lien posé par le projet de l’élément qui attend (${timing})`;
    // Le lien est tenu par le projet de l'aval : « entre projets » se lit sur lui, sans rien lire de l'aval non lu.
    const crossProject = l.projectId !== p.input.project.id;
    let outcome: SlipLinkOutcome;
    let text: string;
    if (!succ) {
      outcome = 'unread';
      text = SLIP_UNREAD;
    } else if (shiftDays.has(l.succ)) {
      outcome = 'moved';
      text = `repoussé de ${days(shiftDays.get(l.succ)!)}`;
    } else if (keptOf.has(l.succ)) {
      outcome = 'kept';
      text = KEPT_WORDS[keptOf.get(l.succ)!];
    } else if (tree.bars.has(l.succ) && after.has(l.succ)) {
      outcome = 'moved';
      text = 'repoussé avec ses sous-éléments';
    } else {
      const sAfter = after.get(l.succ) ?? timed.get(l.succ) ?? null;
      const pCal = calOf(l.pred);
      const sCal = calOf(l.succ);
      const gap = sAfter && pCal && sCal ? dependencyGap({ type: l.type, lag: l.lag }, after.get(l.pred)!, pCal, sAfter, sCal) : null;
      outcome = 'margin';
      text = gap === null ? 'non repoussé' : `non repoussé : la marge suffit (${days(gap)} de marge après le glissement)`;
    }
    linkResults.push({ linkId: l.id, pred, succ, crossProject, source, outcome, text });
  }

  const touched = new Set<string>([startProject.project.id, ...moves.keys(), ...kept.keys()]);
  const projects: SlipProjectResult[] = input.projects
    .filter((p) => touched.has(p.project.id))
    .map((p) => {
      const base = { project: p.project, def: p.def, items: [] as Item[] };
      const endBefore = projectEnd(base, p.items);
      const endAfter = projectEnd(base, copies.get(p.project.id)!);
      const endText =
        endBefore === endAfter
          ? `fin du projet inchangée (${endAfter ? formatDateFr(endAfter) : 'aucun élément daté'})`
          : `fin du projet : ${endBefore ? formatDateFr(endBefore) : 'aucune'} → ${endAfter ? formatDateFr(endAfter) : 'aucune'}`;
      return { projectId: p.project.id, projectName: p.project.name, endBefore, endAfter, endText, moves: moves.get(p.project.id) ?? [], kept: kept.get(p.project.id) ?? [] };
    })
    .sort((a, b) => Number(b.projectId === startProject.project.id) - Number(a.projectId === startProject.project.id) || a.projectName.localeCompare(b.projectName, 'fr'));

  const notes: string[] = [];
  const mentions = [...new Set([startMove, ...plan.shifts].map((m) => m.mention).filter((m): m is string => !!m))];
  for (const m of mentions) notes.push(m);
  const unread = linkResults.filter((l) => l.outcome === 'unread').length;
  if (unread > 0) notes.push(unread === 1 ? `Un lien mène à un élément ${REPLACEMENT_END_LABEL} : il n’est ni nommé ni simulé, à vérifier.` : `${unread} liens mènent à des éléments ${REPLACEMENT_END_LABEL} : ils ne sont ni nommés ni simulés, à vérifier.`);
  const failed = input.failedProjects ?? 0;
  if (failed > 0) notes.push(failed === 1 ? 'Un projet lié n’a pas pu être lu : ses éléments ne sont pas simulés, à vérifier.' : `${failed} projets liés n’ont pas pu être lus : leurs éléments ne sont pas simulés, à vérifier.`);
  if (input.capped) {
    const what = input.capped === 'projects' ? `Plus de ${SLIP_MAX_PROJECTS} projets liés` : `Plus de ${SHIFT_MAX} éléments atteints par les liens`;
    notes.push(`${what} : les projets au-delà ne sont pas lus ici ; leurs liens sont dits « ${SLIP_UNREAD} ».`);
  }

  const followers = plan.shifts.length;
  const elsewhere = projects.filter((p) => p.projectId !== startProject.project.id && p.moves.length > 0);
  const otherMoves = elsewhere.reduce((a, p) => a + p.moves.length, 0);
  const where = elsewhere.length === 0 ? '' : ` (${otherMoves} dans ${elsewhere.length === 1 ? 'un autre projet' : `${elsewhere.length} autres projets`})`;
  const summary =
    `${startItem.ref} ${startItem.title} glissé de ${days(input.workdays)} : ` +
    (followers === 0 ? 'aucun élément qui en dépend n’est repoussé.' : `${followers === 1 ? '1 élément qui en dépend est repoussé' : `${followers} éléments qui en dépendent sont repoussés`}${where}.`);
  return { status: 'ok', start: startMove, summary, projects, links: linkResults, notes, rules: [...SLIP_RULES] };
}

/** Charge portée par les éléments déplacés, lue dans la charge partagée d'aujourd'hui (sans scénario) : par unité et par personne. */
export interface SlipCarriedLoad {
  unit: string;
  resource: string;
  load: number;
  text: string;
}

/**
 * Charge que portent aujourd'hui les éléments `itemIds` dans la charge partagée (`portfolio.workload` sans scénario, déjà filtrée par l'accès) :
 * somme de leurs parts dans les cellules de chaque personne, puis leur charge non planifiée (sans personne). Aucun recalcul de la charge.
 */
export function slipCarriedLoad(workload: SharedWorkload, itemIds: ReadonlySet<string>): SlipCarriedLoad[] {
  const out: SlipCarriedLoad[] = [];
  for (const g of workload.groups) {
    for (const r of g.resources) {
      const load = roundAmount(r.cells.flatMap((c) => c.contributions.filter((x) => itemIds.has(x.itemId))).reduce((a, x) => a + x.load, 0));
      if (load > 0) out.push({ unit: g.unit, resource: r.label, load, text: `${r.label} : ${formatAmount(load)} ${g.unit} portés par les éléments déplacés` });
    }
    const loose = roundAmount(g.unscheduled.filter((x) => itemIds.has(x.itemId)).reduce((a, x) => a + x.load, 0));
    if (loose > 0) out.push({ unit: g.unit, resource: '', load: loose, text: `Charge non planifiée : ${formatAmount(loose)} ${g.unit} portés par les éléments déplacés` });
  }
  return out;
}

/** Tranche l4-4b : un déplacement d'un glissement, aux dates de son plan. */
export type SlipScenarioMove = WorkloadScenarioSlipChange['moves'][number];

/**
 * Tranche l4-4b (S10-b) : déplacements d'un glissement simulé, **aux dates de son plan** — le départ, puis chaque élément repoussé, projet par
 * projet, dans l'ordre de la simulation ; un élément n'y paraît qu'une fois. Aucun recalcul : les dates sont celles de `simulateDependencySlip`.
 */
export function slipScenarioMoves(result: Extract<SlipResult, { status: 'ok' }>): SlipScenarioMove[] {
  const out: SlipScenarioMove[] = [];
  const seen = new Set<string>();
  for (const m of [result.start, ...result.projects.flatMap((p) => p.moves)]) {
    if (seen.has(m.itemId)) continue;
    seen.add(m.itemId);
    out.push({ itemId: m.itemId, start: m.after.start, end: m.after.end });
  }
  return out;
}

/**
 * Tranche l4-4b (S10-b) : demandes de la charge après le glissement — **une par unité** où une personne porte une part des éléments déplacés
 * (charge partagée d'aujourd'hui, `slipCarriedLoad`), pour la personne qui en porte le plus (à égalité : la première dans l'ordre de la charge
 * partagée), avec un seul scénario : le changement `slip` aux dates du plan. Les déplacements sont les mêmes pour chaque unité ; le moteur ne retient
 * que ceux de son unité.
 *
 * Relance 1 (C1) : la charge d'aujourd'hui d'un élément déplacé **non planifiée** (en retard : fin passée) n'a pas de personne dans la charge
 * partagée ; avec `projects` (les projets lus de la simulation), la personne nommée de l'élément (`workloadPersonOf`, la règle de la charge) en est
 * comptée porteuse, pour cette charge. Une charge non planifiée sans personne nommée ne donne aucune demande.
 */
export function slipScenarioRequests(
  result: Extract<SlipResult, { status: 'ok' }>,
  workload: SharedWorkload,
  projects: readonly SlipProjectInput[] = [],
): WorkloadScenarioRequest[] {
  const moves = slipScenarioMoves(result);
  const moved = new Set(moves.map((m) => m.itemId));
  const carried = slipCarriedLoad(workload, moved);
  const requests: WorkloadScenarioRequest[] = [];
  for (const g of workload.groups) {
    // Porteurs de l'unité, dans l'ordre de la charge partagée, puis les personnes nommées d'une charge non planifiée.
    const loads = new Map<string, number>();
    for (const c of carried) {
      if (c.unit !== g.unit) continue;
      // `slipCarriedLoad` nomme une personne par son libellé ; seule une personne réelle (ni non planifiée, ni « sans ressource ») est visée.
      const who = g.resources.find((r) => r.label === c.resource && r.resource !== null)?.resource;
      if (who) loads.set(who, (loads.get(who) ?? 0) + c.load);
    }
    for (const x of g.unscheduled) {
      if (!moved.has(x.itemId) || !(x.load > 0)) continue;
      const p = projects.find((q) => q.project.id === x.projectId);
      const item = p?.items.find((i) => i.id === x.itemId);
      const who = p && item ? workloadPersonOf(p.def, item) : null;
      if (who) loads.set(who, (loads.get(who) ?? 0) + x.load);
    }
    let best: { resource: string; load: number } | null = null;
    for (const [resource, load] of loads) if (best === null || load > best.load) best = { resource, load };
    if (best) requests.push({ resource: best.resource, unit: g.unit, options: [{ changes: [{ kind: 'slip', moves }] }] });
  }
  return requests;
}
