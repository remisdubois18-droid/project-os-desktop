/** Utilitaires de dates civiles (AAAA-MM-JJ), sans fuseau horaire. */
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Jours déjà lus (PERF-N03) : les calculs de charge et de dépendances relisent les mêmes dates des milliers de fois. Mémoire
 * bornée (vidée au-delà de 20 000 dates) ; seules les dates valides y entrent, avec leur numéro de jour.
 */
const KNOWN_DAYS = new Map<string, number>();
const KNOWN_DAYS_MAX = 20_000;

function rememberDay(iso: string, n: number): number {
  if (KNOWN_DAYS.size >= KNOWN_DAYS_MAX) KNOWN_DAYS.clear();
  KNOWN_DAYS.set(iso, n);
  return n;
}

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (KNOWN_DAYS.has(value)) return true;
  const m = DATE_PATTERN.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  const valid = date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
  if (valid) rememberDay(value, Math.floor(date.getTime() / 86_400_000));
  return valid;
}

export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Jour, sur cet ordinateur, d'un moment enregistré en heure universelle (D-1326). Ses dix premiers signes donnaient la veille entre minuit et 1 h (2 h en
 * été) à Paris, et toute la matinée à Nouméa. Une date sans heure, ou un texte illisible, se rend tel quel.
 */
export function localDay(at: string): string {
  const when = new Date(at);
  const start = at.slice(0, 10);
  return isIsoDate(at) || Number.isNaN(when.getTime()) ? start : toIsoDate(when);
}

/** « 22/12/2026 14:05 » d'un moment enregistré en heure universelle, à l'heure de cet ordinateur ; vide s'il est illisible. Seule écriture d'un moment, à l'écran comme dans un message. */
export function formatDateTime(at: string): string {
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? '' : `${formatDateFr(toIsoDate(d))} ${localClock(d)}`;
}

const localClock = (d: Date): string => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** Date civile → nombre de jours depuis l'époque (calculs de planning sans fuseau). */
export function dayNumber(iso: string): number {
  const known = KNOWN_DAYS.get(iso);
  if (known !== undefined) return known;
  const m = DATE_PATTERN.exec(iso);
  if (!m) throw new Error(`Date invalide : ${iso}`);
  return Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000);
}

/** Dates déjà écrites par numéro de jour (PERF-N03), même borne que `KNOWN_DAYS`. */
const KNOWN_ISO = new Map<number, string>();

export function fromDayNumber(n: number): string {
  const known = KNOWN_ISO.get(n);
  if (known !== undefined) return known;
  const d = new Date(n * 86_400_000);
  const iso = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  if (Number.isInteger(n)) {
    if (KNOWN_ISO.size >= KNOWN_DAYS_MAX) KNOWN_ISO.clear();
    KNOWN_ISO.set(n, iso);
  }
  return iso;
}

export function addDays(iso: string, days: number): string {
  return fromDayNumber(dayNumber(iso) + days);
}

export function formatDateFr(iso: string | null | undefined): string {
  if (!iso || !isIsoDate(iso)) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
