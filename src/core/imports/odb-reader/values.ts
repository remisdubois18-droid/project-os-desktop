/**
 * Dates et nombres des bases LibreOffice. Dans le lecteur, une valeur est un texte ou `null` ; elle ne devient une cellule
 * d'import qu'à la fin (`table.ts`), où tout ce qui n'est pas représentable est signalé, jamais arrondi en silence.
 */
const DAY = 86_400_000;
const HOUR = 3_600_000;
/** Java applique avant 1900 l'heure d'hiver actuelle du poste, puis l'ancien calendrier (julien) avant le 15 octobre 1582. */
const YEAR_1900 = -2_208_988_800_000;
const GREGORIAN_START_DAY = -141_427;

const pad = (n: number, size = 2): string => String(n).padStart(size, '0');
const isoDay = (y: number, m: number, d: number): string => (y >= 1 && y <= 9999 ? `${pad(y, 4)}-${pad(m)}-${pad(d)}` : 'hors calendrier');

/** Jour écrit, depuis un nombre de jours compté à partir du 1er janvier 1970, calendrier grégorien prolongé. */
export function gregorianDay(days: number): string {
  if (!Number.isInteger(days) || Math.abs(days) > 10_000_000) return isoDay(0, 0, 0);
  const d = new Date(days * DAY);
  return isoDay(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** Même jour, avec le calendrier julien avant 1582 : c'est ce que HSQLDB (Java) écrit et montre. */
export function hybridDay(days: number): string {
  if (days >= GREGORIAN_START_DAY || !Number.isInteger(days) || Math.abs(days) > 10_000_000) return gregorianDay(days);
  const c = days + 2_440_588 + 32_082;
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  return isoDay(d - 4800 + Math.floor(m / 10), m + 3 - 12 * Math.floor(m / 10), e - Math.floor((153 * m + 2) / 5) + 1);
}

/** Heure du poste, en millisecondes comptées comme si elle était universelle. */
function wallClock(ms: number): number {
  if (ms < YEAR_1900) return ms - Math.max(new Date(2026, 0, 1).getTimezoneOffset(), new Date(2026, 6, 1).getTimezoneOffset()) * 60_000;
  const d = new Date(ms);
  const local = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds());
  return ms + (local - d.getTime());
}

const usable = (ms: bigint): number | null => (ms > -8_640_000_000_000_000n && ms < 8_640_000_000_000_000n ? Number(ms) : null);

/** Date HSQLDB : minuit, dans le fuseau du poste qui l'a écrite. `shifted` : ce n'est pas minuit ici, le jour est le plus proche. */
export function javaDate(ms: bigint): { text: string; shifted: boolean } {
  const value = usable(ms);
  if (value === null) return { text: isoDay(0, 0, 0), shifted: false };
  const wall = wallClock(value);
  const day = Math.round(wall / DAY);
  return { text: hybridDay(day), shifted: Math.abs(wall - day * DAY) > HOUR };
}

const clock = (seconds: number): string => `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;

export function javaTimestamp(ms: bigint, nanos: number): string {
  const value = usable(ms);
  if (value === null || nanos < 0 || nanos > 999_999_999) return isoDay(0, 0, 0);
  const seconds = Math.floor(wallClock(value) / 1000);
  const day = Math.floor(seconds / 86_400);
  return dateTime(hybridDay(day), clock(seconds - day * 86_400), pad(nanos, 9));
}

export function javaTime(ms: bigint): string {
  const value = usable(ms);
  if (value === null) return isoDay(0, 0, 0);
  const seconds = Math.floor(wallClock(value) / 1000);
  return clock(seconds - Math.floor(seconds / 86_400) * 86_400);
}

/** Jour et heure réunis ; les décimales de seconde nulles sont ôtées, pour que deux écritures d'un même instant soient égales. */
export function dateTime(day: string, time: string, fraction = ''): string {
  const rest = fraction.replace(/0+$/, '');
  return `${day}T${time}${rest ? `.${rest}` : ''}`;
}

/** Date Firebird : jours depuis le 17 novembre 1858 ; heure en dix-millièmes de seconde. */
export const firebirdDay = (days: number): string => gregorianDay(days - 40_587);
export function firebirdDateTime(days: number, ticks: number): string {
  if (ticks < 0 || ticks >= 864_000_000) return isoDay(0, 0, 0);
  return dateTime(firebirdDay(days), clock(Math.floor(ticks / 10_000)), pad(ticks % 10_000, 4));
}

/** Nombre décimal écrit en entier, sans exposant : chiffres × 10^-scale. Rend `null` au-delà de 128 caractères. */
export function plainDecimal(unscaled: bigint, scale: number): string | null {
  if (!Number.isInteger(scale) || Math.abs(scale) > 128) return unscaled === 0n ? '0' : null;
  const digits = (unscaled < 0n ? -unscaled : unscaled).toString();
  const sign = unscaled < 0n ? '-' : '';
  if (digits.length > 128) return null;
  const text = scale <= 0
    ? sign + digits + (unscaled === 0n ? '' : '0'.repeat(-scale))
    : `${sign}${digits.padStart(scale + 1, '0').slice(0, -scale)}.${digits.padStart(scale + 1, '0').slice(-scale)}`;
  return text.length <= 128 ? text : null;
}

/** Le même nombre, lu dans une instruction SQL (`12.30`, `1E-8`). */
export function decimalLiteral(text: string): string | null {
  const m = /^(-?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d{1,6}))?$/.exec(text);
  const digits = m ? m[2]! + (m[3] ?? '') : '';
  if (!m || !digits || digits.length > 256) return null;
  return plainDecimal(BigInt(m[1]! + digits), (m[3]?.length ?? 0) - Number(m[4] ?? 0));
}
