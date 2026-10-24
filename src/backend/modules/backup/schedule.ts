/**
 * Sauvegarde programmée (REV-DE-1, chantier SAV, tranche SAV-3) : calcul **pur** des échéances et du nom des fichiers.
 *
 * Rythmes en **heure locale du poste** : chaque jour à HH:MM, ou chaque semaine le jour J (1 = lundi … 7 = dimanche, ISO) à
 * HH:MM. Changements d'heure : une heure qui n'existe pas (passage à l'heure d'été) est reportée à la première minute valide
 * qui suit ; une heure en double (passage à l'heure d'hiver) ne compte qu'une fois, l'échéance étant une par jour.
 *
 * **Rattrapage unique** : seule la dernière échéance passée compte ; trois vendredis manqués (poste éteint, espace fermé)
 * donnent une seule sauvegarde au premier passage suivant. Écart assumé avec les planificateurs du point (O,
 * `hosting/backup-schedule.ts`) et des extensions (N, `extensions/scheduler.ts`), qui ne rattrapent rien : ici, « sans y
 * penser » le demande. Une échéance antérieure au réglage ne compte pas. Après un échec, nouvelle tentative toutes les
 * `SCHEDULE_RETRY_MS` ; après une annulation (tentative sans erreur et sans réussite), rien avant l'échéance suivante.
 */
import { isPortableSegment, portableFileName } from '../../../core/domain/archive-paths';
import { BACKUP_EXTENSION } from '../../../core/backup/format';
import type { ScheduleEntry, ScheduleRhythm } from './schedule-store';

/** Délai entre deux tentatives après un échec, application ouverte. */
export const SCHEDULE_RETRY_MS = 30 * 60 * 1000;
/** Longueur bornée de la partie « nom de l'espace » du fichier. */
const NAME_MAX = 60;

const pad = (n: number) => String(n).padStart(2, '0');
const isoWeekday = (d: Date) => d.getDay() || 7;

/** Échéance du jour civil local de `day` (minuit local) : l'heure de `time`, ou la première minute valide qui suit. */
export function slotOn(day: Date, time: string): Date {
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

/** Dernière échéance passée ou égale à `now`, ou `null` (au plus 8 jours en arrière). */
export function lastSlot(rhythm: ScheduleRhythm, now: Date): Date | null {
  for (let i = 0; i <= 8; i++) {
    const day = dayShift(startOfDay(now), -i);
    if (!matches(rhythm, day)) continue;
    const at = slotOn(day, rhythm.time);
    if (at.getTime() <= now.getTime()) return at;
  }
  return null;
}

/** Prochaine échéance strictement après `now`. */
export function nextSlot(rhythm: ScheduleRhythm, now: Date): Date {
  for (let i = 0; i <= 8; i++) {
    const day = dayShift(startOfDay(now), i);
    if (!matches(rhythm, day)) continue;
    const at = slotOn(day, rhythm.time);
    if (at.getTime() > now.getTime()) return at;
  }
  // Inatteignable pour un rythme valide (une échéance au moins par semaine).
  throw new Error('Rythme sans échéance.');
}

export type DueReason = 'slot' | 'retry';

/**
 * Une sauvegarde est-elle due maintenant ? Oui si la dernière échéance passée est postérieure au réglage, qu'aucune
 * sauvegarde n'a réussi depuis, et qu'aucune tentative n'a eu lieu depuis — ou que la dernière tentative a échoué il y a
 * au moins `SCHEDULE_RETRY_MS`. Une tentative sans erreur ni réussite (annulée) attend l'échéance suivante.
 */
export function isDue(
  entry: Pick<ScheduleEntry, 'rhythm' | 'configuredAt' | 'lastSuccessAt' | 'lastAttemptAt' | 'lastError'>,
  now: Date,
): { due: false } | { due: true; slot: Date; reason: DueReason } {
  const slot = lastSlot(entry.rhythm, now);
  if (!slot || slot.getTime() <= Date.parse(entry.configuredAt)) return { due: false };
  if (entry.lastSuccessAt && Date.parse(entry.lastSuccessAt) >= slot.getTime()) return { due: false };
  if (!entry.lastAttemptAt || Date.parse(entry.lastAttemptAt) < slot.getTime()) return { due: true, slot, reason: 'slot' };
  if (entry.lastError && now.getTime() - Date.parse(entry.lastAttemptAt) >= SCHEDULE_RETRY_MS) return { due: true, slot, reason: 'retry' };
  return { due: false };
}

/**
 * Nom du fichier d'une sauvegarde programmée : `<espace> <AAAA-MM-JJ HHhMMmSS> <8 derniers caractères de l'id>
 * (programmée).posbackup`, en heure locale, nom portable (règle commune `portableFileName`). Les 8 derniers caractères de
 * l'identifiant (aléatoires dans un UUID v7, les premiers n'étant qu'un horodatage) distinguent deux espaces de même nom
 * dans un même dossier.
 */
export function scheduledFileName(workspaceName: string, workspaceId: string, at: Date): string {
  const name = portableFileName(workspaceName, 'Espace', NAME_MAX);
  const stamp = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${pad(at.getHours())}h${pad(at.getMinutes())}m${pad(at.getSeconds())}`;
  const tag = portableFileName(workspaceId.slice(-8), 'espace', 8);
  const file = `${name} ${stamp} ${tag} (programmée).${BACKUP_EXTENSION}`;
  if (!isPortableSegment(file)) throw new Error('Nom de sauvegarde programmée non portable.');
  return file;
}
