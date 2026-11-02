/**
 * Semaines du Calendrier (T8, UC-16) : règles pures sur des dates civiles AAAA-MM-JJ. La semaine va du lundi au dimanche.
 * Tout se calcule sur les numéros de jour de `dates.ts` (jamais `new Date(y, m, d + n)`) : un changement d'heure ne déplace
 * aucun jour. Aucune fonction ne lit l'heure ni le jour courant : tout arrive en paramètre.
 */
import { dayNumber, fromDayNumber, isIsoDate } from './dates';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const WEEKDAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

export interface WeekDays {
  monday: string;
  sunday: string;
  /** Sept dates, du lundi au dimanche. */
  days: string[];
}

/** Rang du jour dans la semaine (0 = lundi … 6 = dimanche). Le jour 0 du calendrier (1970-01-01) est un jeudi. */
export function weekdayIndex(iso: string): number {
  split(iso);
  return (((dayNumber(iso) + 3) % 7) + 7) % 7;
}

/** La semaine (lundi à dimanche) qui contient `iso`. */
export function weekOf(iso: string): WeekDays {
  const first = dayNumber(iso) - weekdayIndex(iso);
  const days = Array.from({ length: 7 }, (_, k) => fromDayNumber(first + k));
  return { monday: days[0]!, sunday: days[6]!, days };
}

/** Décale de `delta` semaines : le même jour de la semaine. */
export function shiftWeeks(iso: string, delta: number): string {
  return fromDayNumber(dayNumber(iso) + 7 * delta);
}

function split(iso: string): { y: number; m: number; d: number } {
  if (!isIsoDate(iso)) throw new Error(`Date invalide : ${iso}`);
  return { y: Number(iso.slice(0, 4)), m: Number(iso.slice(5, 7)), d: Number(iso.slice(8, 10)) };
}

function pad(n: number, size: number): string {
  return String(n).padStart(size, '0');
}

/** Nombre de jours du mois `m` (1 à 12) de l'année `y`. */
export function daysInMonth(y: number, m: number): number {
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  return dayNumber(`${pad(ny, 4)}-${pad(nm, 2)}-01`) - dayNumber(`${pad(y, 4)}-${pad(m, 2)}-01`);
}

/**
 * Décale de `delta` mois. Le jour de repère se replie sur le dernier jour du mois d'arrivée (31 janvier + 1 mois = dernier jour
 * de février) : jamais un saut vers le mois suivant.
 */
export function shiftMonths(iso: string, delta: number): string {
  const { y, m, d } = split(iso);
  const index = y * 12 + (m - 1) + delta;
  const ny = Math.floor(index / 12);
  const nm = (((index % 12) + 12) % 12) + 1;
  return `${pad(ny, 4)}-${pad(nm, 2)}-${pad(Math.min(d, daysInMonth(ny, nm)), 2)}`;
}

/** Mois (année, rang 0 à 11) qui contient le jour de repère. */
export function monthOf(iso: string): { y: number; m: number } {
  const { y, m } = split(iso);
  return { y, m: m - 1 };
}

/** Jour de repère du premier jour du mois `m` (0 à 11) de l'année `y`. */
export function firstOfMonth(y: number, m: number): string {
  return `${pad(y, 4)}-${pad(m + 1, 2)}-01`;
}

function dayWord(d: number): string {
  return d === 1 ? '1er' : String(d);
}

/** « Semaine du 2 au 8 novembre 2026 », « du 30 octobre au 5 novembre 2026 », « du 29 décembre 2025 au 4 janvier 2026 ». */
export function weekTitle(iso: string): string {
  const w = weekOf(iso);
  const a = split(w.monday);
  const b = split(w.sunday);
  if (a.y !== b.y) return `Semaine du ${dayWord(a.d)} ${MONTHS[a.m - 1]} ${a.y} au ${dayWord(b.d)} ${MONTHS[b.m - 1]} ${b.y}`;
  if (a.m !== b.m) return `Semaine du ${dayWord(a.d)} ${MONTHS[a.m - 1]} au ${dayWord(b.d)} ${MONTHS[b.m - 1]} ${b.y}`;
  return `Semaine du ${dayWord(a.d)} au ${dayWord(b.d)} ${MONTHS[b.m - 1]} ${b.y}`;
}

/** « jeudi 5 novembre » (sans majuscule) : nom accessible d'un jour. */
export function dayLongName(iso: string): string {
  const { m, d } = split(iso);
  return `${WEEKDAYS[weekdayIndex(iso)]} ${dayWord(d)} ${MONTHS[m - 1]}`;
}
