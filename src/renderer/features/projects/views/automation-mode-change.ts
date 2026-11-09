/**
 * Aperçu du geste « Changer la façon de compter… » (CAL-l, D-184 QL-3 : « à partir d'aujourd'hui », « à partir de la dernière carte faite »), pur : il n'appelle
 * aucune méthode et ne lit aucune horloge (`today` est passé). L'écran lit les jours (`loadDueDays`) et la personne du modèle, puis demande l'aperçu ; seule
 * la confirmation envoie UN appel (`automation.saveRepeat` avec `modeChangeOn`, ou `automation.setDueRepeat` avec `modeChange`), avec les valeurs de la
 * répétition **enregistrée**, jamais une saisie non enregistrée. Le serveur contrôle le geste sans calendrier (`judgeModeChange`). Aucune clé technique en vue.
 */
import type { CardRepeatRecord, DueRepeatRecord } from '../../../../core/contracts/api/automations';
import { REPEAT_EVERY_MAX, RULE_EVERY_MESSAGE, repeatModeOf, type RepeatUnit } from '../../../../core/domain/automation-dates';
import { datesDroppedByModeChange, MODE_SAME_CARD_MESSAGE, MODE_SAME_DUE_MESSAGE, modeChangeStart, readRepeat } from '../../../../core/domain/automation-repeat';
import { DUE_DAYS_UNREAD, dueUnreadFor, type DueDaysResult } from '../../../../core/domain/automation-steps';
import { formatDateFr } from '../../../../core/domain/dates';
import { isWorkday } from '../../../../core/domain/workdays';
import { plural } from '../../../components/text';
import { dueModeNext, dueModeUnreadPeople, DUE_MODE_UNREAD_DAYS } from './automation-due-messages';
import {
  frDates, listUnreadPeople, LIST_UNREAD_DAYS, modeUnreadPeople, MODE_UNREAD_DAYS, REPEAT_MODE_BANNER_FIRST, REPEAT_MODE_CREATE_FIRST,
} from './automation-repeat-messages';

/**
 * Envois de la confirmation, de la même forme que ceux du crochet des automatisations (`use-automations.ts`), écrits ici sans
 * importer ce crochet : ce module reste pur et lisible par les essais du serveur (`tsconfig.node.json`, sans DOM ni React).
 * Importer le crochet, même pour un type, fait entrer `api/client.ts` et React côté serveur et casse la vérification des types
 * (intégration g29, D-187).
 */
export interface ModeChangeSender {
  saveRepeat: (r: SaveRepeatRequest) => Promise<void>;
  setDueRepeat: (itemId: string, rule: { unit: RepeatUnit; every: number; anchorDay: number } | null, paused?: boolean, modeChange?: true) => Promise<void>;
}

/** Valeurs d'une carte qui se répète telles qu'elles sont enregistrées, plus la marque du geste. */
export interface SaveRepeatRequest {
  id: string;
  templateId: string;
  column: string;
  unit: RepeatUnit;
  every: number;
  firstOn: string;
  dueOffset: number | null;
  paused: boolean;
  modeChangeOn: string;
}

export type RepeatModePreview =
  | { ok: false; sentence: string }
  | {
      ok: true;
      firstOn: string;
      from: 'last' | 'first';
      /** Date d'après (semaines et mois) ; `null` sinon. */
      afterNext: string | null;
      /** Jour du mois gardé (mois seulement). */
      keptDay: number | null;
      nonWorkday: boolean;
      /** Dates de l'ancienne façon qui n'ont pas donné de carte et ne seront plus proposées ; `null` : les jours ne se lisent pas, aucune liste. */
      lost: { dates: string[]; older: number } | null;
      sentences: string[];
      request: SaveRepeatRequest;
    };

/** Les unités que le geste propose : celles de l'autre mode seulement. */
export const otherModeUnits = (unit: RepeatUnit): RepeatUnit[] => (repeatModeOf(unit) === 'workday' ? ['day', 'week', 'month'] : ['workday']);

const everyValid = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= REPEAT_EVERY_MAX;

/** Phrase quand les jours de travail ne se lisent pas : la personne que ce compte ne lit pas, ou les jours non lus du tout. */
function unreadKind(days: DueDaysResult | null, who: string | null): { people: string | null } {
  return { people: days !== null && !days.ok && who !== null && days.why === dueUnreadFor(who) ? who : null };
}

/** Aperçu du changement d'une carte qui se répète. Ne lève jamais. */
export function previewRepeatModeChange(a: { repeat: CardRepeatRecord; newUnit: RepeatUnit; newEvery: number; today: string; who: string | null; days: DueDaysResult | null }): RepeatModePreview {
  const { repeat, newUnit, newEvery, today, who, days } = a;
  if (!everyValid(newEvery)) return { ok: false, sentence: RULE_EVERY_MESSAGE };
  if (repeatModeOf(newUnit) === repeatModeOf(repeat.unit)) return { ok: false, sentence: MODE_SAME_CARD_MESSAGE };
  const old = readRepeat(repeat.unit, repeat.every, repeat.firstOn, repeat.dueOffset);
  if (!old) return { ok: false, sentence: MODE_SAME_CARD_MESSAGE };
  const toWork = repeatModeOf(newUnit) === 'workday';
  const read = days !== null && days.ok ? days : null;
  const kind = unreadKind(days, who);
  // Vers les jours de travail : sans jours lus, aucune date n'est calculée et le changement n'est pas proposé (D-184 QL-4).
  if (toWork && read === null) return { ok: false, sentence: kind.people !== null ? modeUnreadPeople(kind.people) : MODE_UNREAD_DAYS };
  const start = modeChangeStart({ unit: newUnit, every: newEvery }, { firstOn: repeat.firstOn, lastOn: repeat.lastOn }, today, toWork ? read!.calendar : null);
  if (!start.ok) return { ok: false, sentence: start.why };
  const nonWorkday = toWork && !isWorkday(read!.calendar, start.firstOn);
  const sentences: string[] = [];
  const origin = toWork ? ` (${read!.origin})` : '';
  const since = start.from === 'last' ? `de la dernière carte faite, le ${formatDateFr(repeat.lastOn!)}` : `de la première date, le ${formatDateFr(repeat.firstOn)}`;
  sentences.push(
    `Les prochaines dates compteront en ${toWork ? 'jours de travail' : 'jours du calendrier'}${origin}, à partir ${since} : prochaine carte le ${formatDateFr(start.firstOn)}` +
      `${start.after !== null ? `, puis le ${formatDateFr(start.after)}` : ''}${start.keptDay !== null ? ` : la carte reviendra le ${start.keptDay} de chaque mois` : ''}${nonWorkday ? ' : elle tombe un jour non travaillé' : ''}. Les cartes déjà faites ne bougent pas.`,
  );
  // Dates de l'ancienne façon qui n'ont pas donné de carte : comptées avec les jours lus quand l'ancienne façon est en jours de travail (jamais ceux de l'équipe).
  const dropped = datesDroppedByModeChange(old, repeat.lastOn, today, start.firstOn, old.unit === 'workday' ? (read?.calendar ?? null) : null);
  let lost: { dates: string[]; older: number } | null = null;
  if (dropped.ok) {
    lost = { dates: dropped.dates, older: dropped.older };
    if (dropped.dates.length > 0 || dropped.older > 0) {
      sentences.push(`Ces dates n’ont pas donné de carte et ne seront plus proposées : ${frDates(dropped.dates)}${dropped.older > 0 ? ` et ${plural(dropped.older, 'autre plus ancienne', 'autres plus anciennes')}` : ''}.`);
      sentences.push(REPEAT_MODE_CREATE_FIRST);
    }
  } else if (dropped.why === DUE_DAYS_UNREAD) sentences.push(kind.people !== null ? listUnreadPeople(kind.people) : LIST_UNREAD_DAYS);
  // Relance 1, R6 : toute autre raison (bornes, trop de dates) est dite telle quelle, jamais « Les jours de travail n’ont pas pu être lus ».
  else sentences.push(dropped.why);
  sentences.push(REPEAT_MODE_BANNER_FIRST);
  return {
    ok: true,
    firstOn: start.firstOn,
    from: start.from,
    afterNext: start.after,
    keptDay: start.keptDay,
    nonWorkday,
    lost,
    sentences,
    request: { id: repeat.id, templateId: repeat.templateId, column: repeat.column, unit: newUnit, every: newEvery, firstOn: start.firstOn, dueOffset: repeat.dueOffset, paused: repeat.paused, modeChangeOn: today },
  };
}

/** Phrase d'un refus tel que le serveur la dit (jamais réécrite ni recalculée). */
const sentenceOf = (e: unknown): string => {
  const m = (e as { message?: unknown } | null)?.message;
  return typeof m === 'string' && m !== '' ? m : 'Le changement n’a pas pu être fait : rien n’a été modifié.';
};

/** Confirmation : UN seul appel, avec les valeurs de la répétition enregistrée. Un refus est rendu tel quel, la fenêtre reste ouverte. */
export async function confirmRepeatModeChange(ui: Pick<ModeChangeSender, 'saveRepeat'>, preview: RepeatModePreview): Promise<{ ok: true } | { ok: false; sentence: string }> {
  if (!preview.ok) return { ok: false, sentence: preview.sentence };
  try {
    await ui.saveRepeat(preview.request);
    return { ok: true };
  } catch (e) {
    return { ok: false, sentence: sentenceOf(e) };
  }
}

export type DueModePreview =
  | { ok: false; sentence: string }
  | { ok: true; sentences: string[]; request: { rule: { unit: RepeatUnit; every: number; anchorDay: number }; paused: boolean; modeChange: true } };

/**
 * Aperçu du changement d'une échéance qui se répète : rien n'est calculé (l'échéance de la carte ne bouge pas ; la prochaine avance compte avec la nouvelle façon).
 * Vers les jours de travail, un compte qui ne lit pas les jours de la personne de la carte reste autorisé, et la fenêtre dit que l'échéance n'avancera pas depuis ce compte.
 */
export function previewDueModeChange(a: { repeat: DueRepeatRecord; dueOn: string; newUnit: RepeatUnit; newEvery: number; who: string | null; days: DueDaysResult | null }): DueModePreview {
  const { repeat, dueOn, newUnit, newEvery, who, days } = a;
  if (!everyValid(newEvery)) return { ok: false, sentence: RULE_EVERY_MESSAGE };
  if (repeatModeOf(newUnit) === repeatModeOf(repeat.unit)) return { ok: false, sentence: MODE_SAME_DUE_MESSAGE };
  const toWork = repeatModeOf(newUnit) === 'workday';
  const read = days !== null && days.ok ? days : null;
  const sentences = [dueModeNext(toWork ? 'workday' : 'calendar', toWork && read ? read.origin : null, dueOn)];
  if (toWork && read === null) {
    const kind = unreadKind(days, who);
    sentences.push(kind.people !== null ? dueModeUnreadPeople(kind.people) : DUE_MODE_UNREAD_DAYS);
  }
  return { ok: true, sentences, request: { rule: { unit: newUnit, every: newEvery, anchorDay: Number(dueOn.slice(8, 10)) || repeat.anchorDay }, paused: repeat.paused, modeChange: true } };
}

/** Confirmation : UN seul `setDueRepeat` avec la marque ; l'échéance de la carte n'est pas envoyée. */
export async function confirmDueModeChange(ui: Pick<ModeChangeSender, 'setDueRepeat'>, itemId: string, preview: DueModePreview): Promise<{ ok: true } | { ok: false; sentence: string }> {
  if (!preview.ok) return { ok: false, sentence: preview.sentence };
  try {
    await ui.setDueRepeat(itemId, preview.request.rule, preview.request.paused, true);
    return { ok: true };
  } catch (e) {
    return { ok: false, sentence: sentenceOf(e) };
  }
}
