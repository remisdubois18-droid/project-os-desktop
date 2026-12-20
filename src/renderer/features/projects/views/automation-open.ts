/**
 * Cartes qui se répètent à l'ouverture du tableau (T11c, UC-16, UC-37, UC-42) : sans React, `call` injecté (un essai la rejoue contre le vrai module,
 * avec deux postes), ne lève jamais, tout échec est dans le résultat. Modèle : `card-copy-run.ts` (`runTemplateCard`) et `automation-run.ts`.
 * **Aucune méthode du serveur n'enchaîne ces gestes** : ce sont des appels de méthodes existantes, faits par l'écran de la personne qui ouvre le tableau.
 *
 * Ordre fixe, pour chaque date à créer : (a) tout se vérifie **avant d'écrire** (modèle utilisable, colonne présente) ; (b) `automation.beginRun` (clé =
 * répétition + date de l'occurrence : une date ne donne jamais deux cartes, ni ici, ni chez un autre poste qui a reçu la ligne) ; (c) la carte est créée
 * depuis le modèle, rangée dans la colonne choisie (étiquettes par nom exact, cases) ; (d) l'échéance est posée si la répétition en demande une ;
 * (e) `automation.finishRun`. Un plantage entre (b) et (e) laisse une ligne « interrompue » : jamais de seconde carte en silence. **Une répétition
 * n'archive jamais** (seule l'annulation, geste de la personne, range la carte créée). Au rattrapage UNE seule carte (la plus récente) est créée ;
 * les autres dates sont dites et se créent par `createMissed` (10 au plus). 10 cartes au plus à une ouverture, toutes répétitions confondues.
 */
import type { CardRepeatRecord, RunRecord } from '../../../../core/contracts/api/automations';
import type { Item } from '../../../../core/contracts/entities';
import { dueKeyOf } from '../../../../core/domain/automation-dates';
import { OPEN_MAX_CARDS_CREATED } from '../../../../core/domain/automation-limits';
import { dueOfOccurrence, planOpening, planWorkdayOpening, readRepeat, templateAssigneeOf, type CardRepeatRule } from '../../../../core/domain/automation-repeat';
import { serializeEffects, type EffectCard } from '../../../../core/domain/automation-steps';
import { dueUnreadFor } from '../../../../core/domain/automation-steps';
import { findType } from '../../../../core/domain/method-model';
import { isWorkday } from '../../../../core/domain/workdays';
import { LENT_REASON, assigneeOf, type ButtonContext } from './automation-run';
import { runTemplateCard, type CopyCall } from './card-copy-run';
import { BLOCK_LENT, BLOCK_PAUSED, BLOCK_READ_ONLY, BLOCK_RIGHT, cardNotMade, REPEAT_NA_CHANGED, REPEAT_NA_COLUMN, REPEAT_NA_MODEL, unreadDaysCard, unreadPeopleCard } from './automation-repeat-messages';
import { UNEXPECTED_FAILURE } from '../../../components/error-messages';

export type OpenCall = CopyCall;

/** Droits **déjà lus** sans trace : la suite n'appelle jamais une méthode qu'ils refusent. */
export interface OpenRights {
  /** `items.create` et `board.placeCard`. */
  create: boolean;
  placeCard: boolean;
  readLabels: boolean;
  attachLabels: boolean;
  addEntries: boolean;
  /** `items.update` (poser l'échéance de la carte créée). */
  edit: boolean;
  /** `automation.beginRun`, `finishRun` et `markUndone`. */
  press: boolean;
}

export interface OpenCreated {
  repeatId: string;
  date: string;
  item: Item;
  run: RunRecord | null;
  /** Échéance posée, ou `null`. */
  due: string | null;
  /** D'où viennent les jours comptés pour l'échéance posée, et si elle tombe un jour non travaillé (CAL-f). Facultatif : absent = pas d'échéance posée. */
  dueDays?: { origin: string; nonWorkday: boolean };
  /** Ce qui manque à la carte (étiquette retrouvée par nom, case, échéance) : la carte est créée mais incomplète. */
  incomplete: string | null;
  /** CAL-l : répétition « tous les N jours de travail » — d'où viennent les jours comptés pour la date, et si elle tombe un jour non travaillé. Facultatif. */
  counted?: { origin: string; nonWorkday: boolean };
}

export interface OpenMissed {
  repeatId: string;
  title: string;
  dates: string[];
  older: number;
}

export interface OpenNotApplicable {
  repeatId: string;
  title: string;
  why: string;
  /** CAL-l : la phrase est entière (elle nomme déjà la carte) ; le bandeau n'y ajoute pas le titre entre parenthèses. */
  said?: true;
}

export interface OpenResult {
  created: OpenCreated[];
  /** Dates venues et manquées, à proposer (« Créer aussi les cartes manquées »). */
  missed: OpenMissed[];
  notApplicable: OpenNotApplicable[];
  /** Répétitions dues non traitées faute de place (10 cartes au plus à une ouverture) : elles le seront à la prochaine ouverture. */
  over: number;
  /** Échecs : jamais d'exception. */
  failures: { title: string; message: string; reason: string | null }[];
  /** Confirmation de prêt retirée, ou refus d'une écriture de garde : l'ouverture s'arrête au premier refus au lieu de le répéter. */
  stopped: boolean;
}

const errOf = (e: unknown): { message: string; reason: string | null; code: string | null } => {
  const err = e as { message?: unknown; code?: unknown; details?: { reason?: unknown } | null };
  return { message: typeof err?.message === 'string' ? err.message : UNEXPECTED_FAILURE, reason: typeof err?.details?.reason === 'string' ? err.details.reason : null, code: typeof err?.code === 'string' ? err.code : null };
};

const emptyResult = (): OpenResult => ({ created: [], missed: [], notApplicable: [], over: 0, failures: [], stopped: false });

export interface PlannedRepeat {
  repeat: CardRepeatRecord;
  rule: CardRepeatRule;
  title: string;
  due: string | null;
  missed: string[];
  older: number;
  /** `null` : la répétition est applicable ; sinon la phrase « Pas applicable : … » (rien n'est écrit pour elle). */
  notApplicable: string | null;
  /** CAL-l : la phrase de `notApplicable` est entière (jours de travail non lus, compte qui ne lit pas les jours de la personne). */
  notApplicableSaid?: true;
  /** Relance 2 de CAL-l (Q2) : les jours de travail ne sont pas lus (compte qui ne lit pas ceux de la personne, ou jours illisibles) — QL-4 : rien n'est calculé ni créé. Distinct de `notApplicableSaid` (une raison de calcul du plan relu, bornes ou aucune date due, ne le pose pas). */
  daysUnread?: true;
  /** CAL-l : répétition « tous les N jours de travail » — origine des jours et première date un jour non travaillé. */
  counted?: { origin: string; nonWorkday: boolean };
}

const isActive = (r: CardRepeatRecord): boolean => r.archivedAt === null && !r.paused && r.readable;

/** Une répétition en service, lisible, « jours de travail » : l'ouverture lit les jours **avant** le plan (le plan en dépend). */
export function needsDaysBeforePlan(repeats: readonly CardRepeatRecord[]): boolean {
  return repeats.some((r) => isActive(r) && r.unit === 'workday');
}

/** « Créer aussi les cartes manquées » lit les jours si l'une des répétitions demandées compte en jours de travail ou pose une échéance « N jours après ». */
export function needsDaysForMissed(repeats: readonly CardRepeatRecord[], missed: readonly { repeatId: string }[]): boolean {
  return repeats.some((r) => missed.some((m) => m.repeatId === r.id) && (r.unit === 'workday' || r.dueOffset !== null));
}

/** Calcul pur de ce que ferait l'ouverture (rien n'est écrit). Les répétitions en pause, mises de côté ou illisibles ne comptent pas. */
export function planOpenings(ctx: ButtonContext, repeats: readonly CardRepeatRecord[], today: string): PlannedRepeat[] {
  const out: PlannedRepeat[] = [];
  for (const repeat of repeats) {
    if (repeat.archivedAt !== null || repeat.paused || !repeat.readable || repeat.viewKey !== ctx.viewKey) continue;
    const rule = readRepeat(repeat.unit, repeat.every, repeat.firstOn, repeat.dueOffset);
    if (!rule) continue;
    const template = ctx.templates.find((t) => t.id === repeat.templateId);
    let plan: { due: string | null; missed: string[]; older: number };
    let counted: PlannedRepeat['counted'];
    let said: string | null = null;
    if (rule.unit === 'workday') {
      // CAL-l : les jours de la personne responsable de la carte créée (modèle, sinon valeur par défaut du champ), sinon l'équipe ; un compte qui ne lit pas ses jours ne calcule rien.
      if (rule.firstOn > today) continue;
      const who = template ? templateAssigneeOf(ctx.def, template.typeKey, template.fields) : null;
      const title = template?.title ?? '';
      let found: ReturnType<NonNullable<ButtonContext['dueDays']>> | null = null;
      try {
        found = ctx.dueDays ? ctx.dueDays(who) : null;
      } catch {
        found = null;
      }
      let unread = false;
      if (found === null || !found.ok) {
        unread = true;
        said = who !== null && found !== null && !found.ok && found.why === dueUnreadFor(who) ? unreadPeopleCard(title, who) : unreadDaysCard(title);
        plan = { due: null, missed: [], older: 0 };
      } else {
        const wp = planWorkdayOpening(rule, found.calendar, repeat.lastOn, today);
        if (!wp.ok) {
          said = cardNotMade(title, wp.why);
          plan = { due: null, missed: [], older: 0 };
        } else {
          plan = wp;
          if (wp.due === null) continue;
          counted = { origin: found.origin, nonWorkday: wp.dueOff };
        }
      }
      if (said !== null) {
        out.push({ repeat, rule, title, due: null, missed: [], older: 0, notApplicable: said, notApplicableSaid: true, ...(unread ? { daysUnread: true as const } : {}) });
        continue;
      }
    } else {
      plan = planOpening(rule, repeat.lastOn, today);
      if (plan.due === null) continue;
    }
    const column = repeat.column === '' ? null : ctx.columns.find((c) => c.id === repeat.column);
    const notApplicable = !template || !template.usable || template.archivedAt !== null ? REPEAT_NA_MODEL : repeat.column !== '' && (!column || column.archived) ? REPEAT_NA_COLUMN : ctx.intakeId === null && repeat.column === '' ? REPEAT_NA_COLUMN : null;
    out.push({ repeat, rule, title: template?.title ?? '', due: plan.due, missed: plan.missed, older: plan.older, notApplicable, ...(counted ? { counted } : {}) });
  }
  return out.sort((a, b) => (a.repeat.id < b.repeat.id ? -1 : a.repeat.id > b.repeat.id ? 1 : 0));
}

/** Crée la carte d'UNE date d'une répétition. Rend `null` si rien n'est créé (clé déjà prise, refus : l'appelant lit `fail`). */
async function createOccurrence(
  call: OpenCall,
  ctx: ButtonContext,
  p: PlannedRepeat,
  date: string,
  a: { today: string; station: string; rights: OpenRights },
  fail: (message: string, reason: string | null) => void,
): Promise<OpenCreated | null> {
  const template = ctx.templates.find((t) => t.id === p.repeat.templateId)!;
  let run: RunRecord;
  try {
    run = (await call('automation.beginRun', { projectId: ctx.projectId, sourceKind: 'repeat', sourceId: p.repeat.id, occurrenceOn: date, today: a.today, station: a.station })) as RunRecord;
  } catch (e) {
    const f = errOf(e);
    // Une date déjà faite (par ce poste, ou par un autre qui a envoyé sa ligne) n'est ni une erreur ni une seconde carte : rien à dire.
    if (f.code !== 'CONFLICT') fail(f.message, f.reason);
    return null;
  }
  const r = await runTemplateCard(
    call,
    ctx.projectId,
    { typeKey: template.typeKey, fields: template.fields, labelNames: template.labelNames, entries: template.entries },
    template.title,
    { viewKey: ctx.viewKey, columnId: p.repeat.column === '' ? null : p.repeat.column },
    { readLabels: a.rights.readLabels, attachLabels: a.rights.attachLabels, addEntries: a.rights.addEntries, placeCard: a.rights.placeCard },
  );
  const card: EffectCard | null = r.item ? { id: r.item.id, created: true, changes: [] } : null;
  const problems: string[] = r.failures.map((f) => f.message);
  if (r.labelsDenied) problems.push('vous ne pouvez pas poser d’étiquette');
  if (r.missingLabels.length > 0) problems.push(`étiquette introuvable : ${r.missingLabels.join(', ')}`);
  let due: string | null = null;
  let dueDays: { origin: string; nonWorkday: boolean } | undefined;
  let item = r.item;
  if (item && p.rule.dueOffset !== null) {
    const key = dueKeyOf(findType(ctx.def, item.typeKey));
    // « N jours de travail après » la date de la répétition, selon les jours de la personne responsable de la carte créée (modèle ou valeur par défaut du type), sinon l'équipe ; jamais une date devinée (CAL-f).
    const out = dueOfOccurrence(p.rule, date, assigneeOf(ctx, item), ctx.dueDays);
    if (!key || out === null) problems.push('ce type de carte n’a pas d’échéance');
    else if (!a.rights.edit) problems.push('vous ne pouvez pas poser l’échéance');
    else if (out.due === null) problems.push(`l’échéance n’est pas posée (${out.why})`);
    else {
      try {
        item = (await call('items.update', { id: item.id, rev: item.rev, fields: { [key]: out.due } })) as Item;
        due = out.due;
        dueDays = { origin: out.origin, nonWorkday: out.nonWorkday };
      } catch (e) {
        const f = errOf(e);
        problems.push(f.message);
        if (f.reason === LENT_REASON) fail(f.message, f.reason);
      }
    }
  }
  const status = item && problems.length === 0 ? 'done' : 'partial';
  let finished: RunRecord | null = run;
  try {
    finished = (await call('automation.finishRun', { projectId: ctx.projectId, runId: run.id, status, effects: serializeEffects({ cards: card ? [card] : [] }) })) as RunRecord;
  } catch (e) {
    const f = errOf(e);
    fail(f.message, f.reason);
  }
  if (!item) {
    const f = r.failures[0];
    fail(f?.message ?? 'La carte n’a pas pu être créée.', f?.reason ?? null);
    return null;
  }
  // CAL-l : une carte « jours de travail » dit la date comptée et l'origine des jours (la première date peut tomber un jour non travaillé).
  let counted: OpenCreated['counted'];
  if (p.rule.unit === 'workday' && ctx.dueDays) {
    try {
      const found = ctx.dueDays(templateAssigneeOf(ctx.def, template.typeKey, template.fields));
      if (found.ok) counted = { origin: found.origin, nonWorkday: !isWorkday(found.calendar, date) };
    } catch {
      counted = undefined;
    }
  }
  return { repeatId: p.repeat.id, date, item, run: finished, due, ...(dueDays ? { dueDays } : {}), ...(counted ? { counted } : {}), incomplete: problems.length > 0 ? problems.join(' ; ') : null };
}

/**
 * Ce qui empêche d'écrire à l'ouverture, avant tout appel (sans trace, sans fenêtre) : la phrase à dire, ou `null`. Ordre : pause du projet, projet qui ne se
 * modifie pas (clos, archivé), droit de créer et de réclamer. Le prêt se juge ensuite (`isLentFromHere`), seulement hors espace d'équipe.
 */
export function openBlocker(a: { projectPaused: boolean; writable: boolean; canCreate: boolean; canPress: boolean }): string | null {
  if (a.projectPaused) return BLOCK_PAUSED;
  if (!a.writable) return BLOCK_READ_ONLY;
  if (!a.canCreate || !a.canPress) return BLOCK_RIGHT;
  return null;
}

/** Le projet est-il donné ou prêté **depuis ce poste** (relais ouvert, ce poste a donné) ? Écrire demanderait une confirmation que personne n'a demandée. */
export function isLentFromHere(relays: readonly { projectId: string; role: string; state: string }[], projectId: string): boolean {
  return relays.some((r) => r.projectId === projectId && r.role === 'gave' && r.state === 'open');
}

/** Phrase d'un projet prêté (le bandeau la dit avec le nombre de cartes qui devaient être créées). */
export const LENT_PHRASE = BLOCK_LENT;

export interface OpenArgs {
  ctx: ButtonContext;
  repeats: readonly CardRepeatRecord[];
  /** AAAA-MM-JJ, passé par l'écran : jamais lu ici. */
  today: string;
  station: string;
  rights: OpenRights;
}

/**
 * L'ouverture : pour chaque répétition dont une date est venue, UNE carte (la plus récente), 10 au plus toutes répétitions confondues. Les dates
 * manquées sont rendues pour être proposées. Aucune écriture si la personne ne peut pas créer (le résultat le dit par `notApplicable`/rien : c'est
 * l'appelant qui lit les droits avant et dit « votre compte ne peut pas créer de carte »).
 */
export async function runOpening(call: OpenCall, a: OpenArgs): Promise<OpenResult> {
  const out = emptyResult();
  // Sans le droit de créer et de réclamer, rien n'est écrit (l'écran le dit avant : il lit les droits sans trace).
  if (!a.rights.create || !a.rights.press) return out;
  const planned = planOpenings(a.ctx, a.repeats, a.today);
  for (const p of planned) {
    if (p.notApplicable) {
      out.notApplicable.push({ repeatId: p.repeat.id, title: p.title || '—', why: p.notApplicable, ...(p.notApplicableSaid ? { said: true as const } : {}) });
      continue;
    }
    if (out.stopped) break;
    if (out.created.length >= OPEN_MAX_CARDS_CREATED) {
      out.over += 1;
      continue;
    }
    const made = await createOccurrence(call, a.ctx, p, p.due!, a, (message, reason) => {
      out.failures.push({ title: p.title, message, reason });
      if (reason === LENT_REASON) out.stopped = true;
    });
    if (made) out.created.push(made);
    // Les dates manquées ne se proposent que si la carte de la date la plus récente a bien été créée ou était déjà faite.
    if (p.missed.length > 0 || p.older > 0) out.missed.push({ repeatId: p.repeat.id, title: p.title, dates: p.missed, older: p.older });
  }
  return out;
}

/** « Créer aussi les cartes manquées » : une carte par date manquée proposée (10 au plus par répétition, 10 au plus en tout). Une date déjà faite n'est pas refaite. */
export async function createMissed(call: OpenCall, a: OpenArgs & { missed: readonly OpenMissed[] }): Promise<OpenResult> {
  const out = emptyResult();
  if (!a.rights.create || !a.rights.press) return out;
  const byId = new Map(planOpenings(a.ctx, a.repeats, a.today).map((p) => [p.repeat.id, p]));
  for (const m of a.missed) {
    const base = byId.get(m.repeatId);
    // La répétition a pu changer depuis l'ouverture (mise en pause, de côté, modèle retiré) : on la relit ; si elle n'est plus applicable, rien n'est créé.
    const repeat = a.repeats.find((r) => r.id === m.repeatId);
    if (!repeat || repeat.archivedAt !== null || repeat.paused) continue;
    const rule = readRepeat(repeat.unit, repeat.every, repeat.firstOn, repeat.dueOffset);
    if (!rule) continue;
    const template = a.ctx.templates.find((t) => t.id === repeat.templateId);
    const column = repeat.column === '' ? null : a.ctx.columns.find((c) => c.id === repeat.column);
    const na = !template || !template.usable || template.archivedAt !== null ? REPEAT_NA_MODEL : repeat.column !== '' && (!column || column.archived) ? REPEAT_NA_COLUMN : null;
    if (na) {
      out.notApplicable.push({ repeatId: repeat.id, title: template?.title ?? '—', why: na });
      continue;
    }
    const p: PlannedRepeat = base ?? { repeat, rule, title: template!.title, due: null, missed: [], older: 0, notApplicable: null };
    // CAL-l (RC1-5) : la répétition relue peut avoir une nouvelle première date (façon de compter changée depuis l'ouverture) : aucune date d'avant n'est envoyée.
    const dates = m.dates.filter((d) => d >= repeat.firstOn);
    if (dates.length < m.dates.length) out.notApplicable.push({ repeatId: repeat.id, title: template!.title, why: REPEAT_NA_CHANGED });
    // Une répétition « jours de travail » sans jours lus, ou d'une personne que ce compte ne lit pas : rien n'est envoyé ici non plus, et c'est dit avec la phrase du plan relu (QL-4 : « il ne la crée pas, il le dit »). Une raison de calcul du plan relu (bornes, aucune date due) ne la saute pas : le serveur juge chaque date.
    if (rule.unit === 'workday' && (base?.daysUnread || !a.ctx.dueDays)) {
      out.notApplicable.push({ repeatId: repeat.id, title: template!.title, why: base?.daysUnread && base.notApplicable ? base.notApplicable : unreadDaysCard(template!.title), said: true });
      continue;
    }
    for (const date of dates) {
      if (out.stopped) break;
      if (out.created.length >= OPEN_MAX_CARDS_CREATED) {
        out.over += 1;
        continue;
      }
      const made = await createOccurrence(call, a.ctx, p, date, a, (message, reason) => {
        out.failures.push({ title: p.title, message, reason });
        if (reason === LENT_REASON) out.stopped = true;
      });
      if (made) out.created.push(made);
    }
  }
  return out;
}
