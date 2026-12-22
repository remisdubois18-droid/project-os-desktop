/**
 * Échéances de la sauvegarde programmée (REV-DE-1, SAV-3) : calcul **pur**. Les règles (heure locale du poste, rattrapage unique, délais
 * après un échec, retard gardé d'un réglage à l'autre, dates dans le futur) sont dites en tête de `schedule.ts`.
 */
import { HHMM, type ScheduleEntry, type ScheduleRhythm } from './schedule-store';

/** Délai avant la première nouvelle tentative après un échec, application ouverte ; doublé à chaque échec de la série. */
export const SCHEDULE_RETRY_MS = 30 * 60 * 1000;
/** Délai maximal entre deux tentatives d'une série d'échecs. */
export const SCHEDULE_RETRY_MAX_MS = 4 * 60 * 60 * 1000;
/** Marge au-delà de laquelle une date de l'état postérieure à `now` est ignorée. */
export const FUTURE_SLACK_MS = 10 * 60 * 1000;
/** Jours examinés autour de `now` (un fuseau peut sauter un jour du calendrier). */
const SEARCH_DAYS = 15;
const isoWeekday = (d: Date) => d.getDay() || 7;

function requireRhythm(rhythm: ScheduleRhythm): void {
  if (!HHMM.test(rhythm.time) || (rhythm.kind === 'weekly' && !(Number.isInteger(rhythm.day) && rhythm.day >= 1 && rhythm.day <= 7))) {
    throw new Error('Rythme de sauvegarde programmée invalide.');
  }
}

/** Échéance du jour civil local de `day` (minuit local) : l'heure de `time`, ou la première minute valide qui suit. */
export function slotOn(day: Date, time: string): Date {
  if (!HHMM.test(time)) throw new Error('Heure de sauvegarde programmée invalide.');
  const [h, m] = time.split(':').map(Number) as [number, number];
  const y = day.getFullYear();
  const mo = day.getMonth();
  const d = day.getDate();
  const at = new Date(y, mo, d, h, m, 0, 0);
  if (at.getHours() === h && at.getMinutes() === m && at.getDate() === d) return at;
  // Heure absente ce jour-là (heure d'été) : le moteur l'a décalée ; on prend la première minute valide après h:m.
  for (let minutes = h * 60 + m + 1; minutes < 24 * 60; minutes++) {
    const candidate = new Date(y, mo, d, Math.floor(minutes / 60), minutes % 60, 0, 0);
    if (candidate.getDate() === d && candidate.getHours() * 60 + candidate.getMinutes() === minutes) return candidate;
  }
  return new Date(y, mo, d + 1, 0, 0, 0, 0);
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const dayShift = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
const matches = (rhythm: ScheduleRhythm, day: Date) => rhythm.kind === 'daily' || isoWeekday(day) === rhythm.day;

/** Dernière échéance passée ou égale à `now`, ou `null`. */
export function lastSlot(rhythm: ScheduleRhythm, now: Date): Date | null {
  requireRhythm(rhythm);
  for (let i = 0; i <= SEARCH_DAYS; i++) {
    const day = dayShift(startOfDay(now), -i);
    if (!matches(rhythm, day)) continue;
    const at = slotOn(day, rhythm.time);
    if (at.getTime() <= now.getTime()) return at;
  }
  return null;
}

/** Prochaine échéance strictement après `now`. */
export function nextSlot(rhythm: ScheduleRhythm, now: Date): Date {
  requireRhythm(rhythm);
  for (let i = 0; i <= SEARCH_DAYS; i++) {
    const day = dayShift(startOfDay(now), i);
    if (!matches(rhythm, day)) continue;
    const at = slotOn(day, rhythm.time);
    if (at.getTime() > now.getTime()) return at;
  }
  // Inatteignable pour un rythme valide (une échéance au moins par semaine).
  throw new Error('Rythme sans échéance.');
}

export type DueReason = 'slot' | 'retry';

/** Délai avant la tentative suivante après `streak` échecs consécutifs (30 min, 1 h, 2 h, 4 h, puis 4 h). */
export function retryDelay(streak: number): number {
  const n = Math.max(1, Math.floor(streak));
  return Math.min(SCHEDULE_RETRY_MS * 2 ** Math.min(n - 1, 10), SCHEDULE_RETRY_MAX_MS);
}

/** Date de l'état utilisable : lisible et pas dans le futur au-delà de la marge, sinon `null` (ignorée). */
export function stateTime(value: string | null, now: Date): number | null {
  if (value === null) return null;
  const t = Date.parse(value);
  return Number.isFinite(t) && t <= now.getTime() + FUTURE_SLACK_MS ? t : null;
}

type DueState = Pick<ScheduleEntry, 'rhythm' | 'configuredAt' | 'lateSlotAt' | 'lastSuccessAt' | 'lastAttemptAt' | 'lastError' | 'failureStreak'>;

/**
 * Échéance passée que rien n'a couverte : la dernière échéance du rythme si elle compte (postérieure au réglage, ou laissée
 * non couverte par un échec), sinon le retard constaté à l'enregistrement du réglage (`lateSlotAt`). Une réussite depuis la
 * couvre ; une tentative sans erreur ni réussite (annulée par la personne) attend l'échéance suivante. `failedAt` : fin de la
 * tentative en échec depuis cette échéance, ou `null` si aucune tentative n'a eu lieu depuis.
 */
export function uncoveredSlot(entry: DueState, now: Date): { slot: Date; failedAt: number | null } | null {
  const success = stateTime(entry.lastSuccessAt, now);
  const attempt = stateTime(entry.lastAttemptAt, now);
  const configured = stateTime(entry.configuredAt, now);
  const check = (at: number): { slot: Date; failedAt: number | null } | null => {
    if (success !== null && success >= at) return null;
    if (attempt === null || attempt < at) return { slot: new Date(at), failedAt: null };
    return entry.lastError === null ? null : { slot: new Date(at), failedAt: attempt };
  };
  const slot = lastSlot(entry.rhythm, now);
  if (slot) {
    const found = check(slot.getTime());
    if (found && (configured === null || slot.getTime() > configured || found.failedAt !== null)) return found;
  }
  const late = stateTime(entry.lateSlotAt ?? null, now);
  return late === null ? null : check(late);
}

/** Une sauvegarde est-elle due maintenant ? Échéance non couverte (`uncoveredSlot`), le délai de la série d'échecs passé. */
export function isDue(entry: DueState, now: Date): { due: false } | { due: true; slot: Date; reason: DueReason } {
  const found = uncoveredSlot(entry, now);
  if (!found) return { due: false };
  if (found.failedAt === null) return { due: true, slot: found.slot, reason: 'slot' };
  return now.getTime() - found.failedAt >= retryDelay(entry.failureStreak) ? { due: true, slot: found.slot, reason: 'retry' } : { due: false };
}
