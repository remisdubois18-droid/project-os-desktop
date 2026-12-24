/** Heures civiles d'un agenda (D-587) : instant ↔ date et heure lues dans un fuseau IANA. Fonctions pures. */

const formatters = new Map<string, Intl.DateTimeFormat | null>();

function formatterOf(timeZone: string): Intl.DateTimeFormat | null {
  let f = formatters.get(timeZone);
  if (f === undefined) {
    try {
      f = new Intl.DateTimeFormat('en-CA', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch {
      f = null;
    }
    formatters.set(timeZone, f);
  }
  return f;
}

export const isTimeZone = (timeZone: string): boolean => timeZone !== '' && formatterOf(timeZone) !== null;

/** `AAAA-MM-JJTHH:MM:SS` lu à cet instant dans ce fuseau ; `null` : fuseau ou instant illisible. */
export function civilIn(instant: number, timeZone: string): string | null {
  const f = formatterOf(timeZone);
  if (!f || !Number.isFinite(instant)) return null;
  const p = new Map(f.formatToParts(new Date(instant)).map((x) => [x.type, x.value]));
  return `${p.get('year')}-${p.get('month')}-${p.get('day')}T${p.get('hour')}:${p.get('minute')}:${p.get('second')}`;
}
