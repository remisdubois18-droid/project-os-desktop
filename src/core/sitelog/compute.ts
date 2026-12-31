/**
 * Journal de chantier (D-1341) : les journées, leurs effectifs, et les totaux d'une période. Calcul pur sur les éléments du projet ; l'écran,
 * l'export et l'encart lisent ce même résultat.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { addDays, formatDateFr, isIsoDate } from '../domain/dates';
import { fileLinks } from '../domain/link-fields';
import { findType } from '../domain/method-model';
import { formatAmount } from '../finance/format';
import { resolveProcurementConfig } from '../procurement/config';
import { MIN_DATE } from '../domain/workdays';
import type { SitelogConfig } from './config';
import { companyKey, readCrew, textLines, type CrewLine } from './crew';

export interface SiteDay {
  id: string;
  ref: string;
  date: string | null;
  morning: string | null;
  afternoon: string | null;
  low: number | null;
  high: number | null;
  lostHours: number;
  crew: CrewLine[];
  /** Lignes d'effectifs qui ne disent pas « entreprise : nombre » : montrées, jamais comptées. */
  crewOther: string[];
  /** Personnes présentes ; `null` : aucun effectif noté, à ne pas confondre avec zéro. */
  people: number | null;
  work: string;
  deliveries: string[];
  incidents: string[];
  photos: number;
  /** Une autre journée porte la même date. */
  twice: boolean;
  /** Réceptions du projet à cette date (« Marchés et achats ») : montrées à côté des livraisons, pas comptées deux fois. */
  receipts: { id: string; ref: string; title: string }[];
}

export interface SitelogTotals {
  days: number;
  /** Moyenne des personnes présentes, sur les seules journées dont l'effectif est noté. */
  average: number | null;
  lostHours: number;
  deliveries: number;
  incidents: number;
  /** Par entreprise : jours où elle est venue, et somme de ses personnes jour après jour. */
  companies: { company: string; days: number; people: number }[];
}

const numberOf = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Toutes les journées, la plus récente d'abord ; celles sans date à la fin. */
export function siteDays(def: MethodDefinition, config: SitelogConfig, items: readonly Item[]): SiteDay[] {
  const live = items.filter((i) => !i.deletedAt);
  const type = findType(def, config.typeKey);
  const label = (key: string | undefined, item: Item): string | null => {
    const value = key ? item.fields[key] : null;
    if (typeof value !== 'string' || !value) return null;
    return type?.fields.find((f) => f.key === key)?.options?.find((o) => o.key === value)?.label ?? value;
  };
  const field = (key: string | undefined, item: Item): unknown => (key ? item.fields[key] : null);
  const receipts = new Map<string, SiteDay['receipts']>();
  for (const r of resolveProcurementConfig(def).config?.receipts ?? []) {
    for (const i of live) {
      const date = i.typeKey === r.typeKey ? i.fields[r.dateField] : null;
      if (isIsoDate(date)) receipts.set(date, [...(receipts.get(date) ?? []), { id: i.id, ref: i.ref, title: i.title }]);
    }
  }
  const mine = live.filter((i) => i.typeKey === config.typeKey);
  const dateOf = (i: Item): string | null => (isIsoDate(i.fields[config.dateField]) ? (i.fields[config.dateField] as string) : null);
  const uses = new Map<string, number>();
  for (const i of mine) {
    const d = dateOf(i);
    if (d) uses.set(d, (uses.get(d) ?? 0) + 1);
  }
  return mine
    .map((i): SiteDay => {
      const date = dateOf(i);
      const { lines, other } = readCrew(field(config.crewField, i));
      const work = field(config.workField, i);
      return {
        id: i.id,
        ref: i.ref,
        date,
        morning: label(config.morningField, i),
        afternoon: label(config.afternoonField, i),
        low: numberOf(field(config.lowField, i)),
        high: numberOf(field(config.highField, i)),
        lostHours: Math.max(0, numberOf(field(config.lostHoursField, i)) ?? 0),
        crew: lines,
        crewOther: other,
        people: lines.length > 0 ? lines.reduce((n, l) => n + l.people, 0) : null,
        work: typeof work === 'string' ? work.trim() : '',
        deliveries: textLines(field(config.deliveriesField, i)),
        incidents: textLines(field(config.incidentsField, i)),
        photos: fileLinks(field(config.photosField, i)).length,
        twice: date !== null && uses.get(date)! > 1,
        receipts: (date && receipts.get(date)) || [],
      };
    })
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || a.ref.localeCompare(b.ref, 'fr', { numeric: true }));
}

/** Entreprises proposées pour les effectifs : celles des journées notées, puis les fournisseurs du projet. */
export function crewCompanies(def: MethodDefinition, days: readonly SiteDay[], items: readonly Item[]): string[] {
  const suppliers = new Set((resolveProcurementConfig(def).config?.suppliers ?? []).map((s) => s.typeKey));
  const names = [...days.flatMap((d) => d.crew.map((c) => c.company)), ...items.filter((i) => !i.deletedAt && suppliers.has(i.typeKey)).map((i) => i.title)];
  return [...new Map(names.map((n) => [companyKey(n), n])).values()].sort((a, b) => a.localeCompare(b, 'fr'));
}

/** Mois qui ont une journée, le plus récent d'abord : « 2027-01 ». */
export const monthsOf = (days: readonly SiteDay[]): string[] => [...new Set(days.flatMap((d) => (d.date ? [d.date.slice(0, 7)] : [])))].sort().reverse();
/** Journées d'un mois ; `''` : toutes. Une journée sans date se montre dans chaque mois, pour qu'elle soit complétée. */
export const inMonth = (days: readonly SiteDay[], month: string): SiteDay[] => (month ? days.filter((d) => d.date === null || d.date.startsWith(month)) : [...days]);

export function sitelogTotals(days: readonly SiteDay[]): SitelogTotals {
  const counted = days.filter((d) => d.people !== null);
  const companies = new Map<string, { company: string; days: Set<string>; people: number }>();
  for (const d of days) {
    for (const l of d.crew) {
      const c = companies.get(companyKey(l.company)) ?? { company: l.company, days: new Set<string>(), people: 0 };
      if (l.people > 0) c.days.add(d.date ?? d.id);
      companies.set(companyKey(l.company), { ...c, people: c.people + l.people });
    }
  }
  const sum = (of: (d: SiteDay) => number) => days.reduce((n, d) => n + of(d), 0);
  return {
    days: new Set(days.map((d) => d.date ?? d.id)).size,
    average: counted.length > 0 ? Math.round((counted.reduce((n, d) => n + d.people!, 0) / new Set(counted.map((d) => d.date ?? d.id)).size) * 10) / 10 : null,
    lostHours: Math.round(sum((d) => d.lostHours) * 100) / 100,
    deliveries: sum((d) => d.deliveries.length),
    incidents: sum((d) => d.incidents.length),
    companies: [...companies.values()].map((c) => ({ ...c, days: c.days.size })).sort((a, b) => b.people - a.people || a.company.localeCompare(b.company, 'fr')),
  };
}

/** Sans mois choisi, seuls ces derniers jours sont regardés ; un chantier sans journée depuis plus longtemps est arrêté ou fini. */
export const MISSING_DAYS = 30;

/** Jours travaillés sans journal, entre la première journée notée et la veille ; `month` : ceux de ce mois seulement. Une date d'avant 2000 ou à venir est une faute de frappe. */
export function daysToNote(days: readonly SiteDay[], today: string, worked: (iso: string) => boolean, month = ''): string[] {
  const noted = new Set(days.flatMap((d) => (d.date ? [d.date] : [])));
  const known = [...noted].filter((d) => d >= MIN_DATE && d <= today).sort();
  const first = known[0];
  const recent = addDays(today, -MISSING_DAYS);
  if (!first || (!month && known.at(-1)! < recent)) return [];
  const start = month ? `${month}-01` : recent;
  const out: string[] = [];
  for (let d = start > first ? start : first; d < today && (!month || d.startsWith(month)); d = addDays(d, 1)) if (!noted.has(d) && worked(d)) out.push(d);
  return out;
}

/** « Pluie le matin, nuages l'après-midi, de 4 à 11 °C ». */
export function weatherText(d: Pick<SiteDay, 'morning' | 'afternoon' | 'low' | 'high'>): string {
  const { morning: m, afternoon: a, low, high } = d;
  const sky = m && a ? (m === a ? m : `${m} le matin, ${a.toLocaleLowerCase('fr')} l’après-midi`) : m ? `${m} le matin` : a ? `${a} l’après-midi` : '';
  const heat = low !== null && high !== null ? (low === high ? `${formatAmount(low)} °C` : `de ${formatAmount(low)} à ${formatAmount(high)} °C`) : low !== null ? `${formatAmount(low)} °C au plus bas` : high !== null ? `${formatAmount(high)} °C au plus haut` : '';
  return [sky, heat].filter(Boolean).join(', ');
}

/** Chiffres de tête de l'écran, de l'encart et du tableau de bord imprimé ; une information que la méthode ne suit pas n'y est pas. */
export const sitelogFigures = (t: SitelogTotals, config: SitelogConfig): { key: string; label: string; value: string | number; tone?: 'warning' }[] => [
  { key: 'days', label: 'Journées notées', value: t.days },
  ...(t.average !== null ? [{ key: 'people', label: 'Personnes par jour, en moyenne', value: formatAmount(t.average) }] : []),
  ...(config.lostHoursField ? [{ key: 'lost', label: 'Heures perdues à cause du temps', value: formatAmount(t.lostHours) }] : []),
  ...(config.incidentsField ? [{ key: 'incidents', label: 'Incidents', value: t.incidents, ...(t.incidents > 0 ? { tone: 'warning' as const } : {}) }] : []),
];

export const siteDayTitle = (date: string): string => `Journal du ${formatDateFr(date)}`;
