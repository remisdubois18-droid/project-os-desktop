/**
 * Page de suivi pour une personne qui n'a pas Project OS (D-1082) : ce qu'elle montre. Noyau pur.
 * Aucun nom de personne, aucune référence interne : un titre, une date, un état dit en mots simples.
 */
import { FOLLOW_LINES_MAX, type FollowContent, type FollowLine, type FollowOptions, type FollowPart, type ProgressReportSummary, type ReportSnapshotItem } from '../contracts/api/reports';
import type { MethodDefinition, StateCategory } from '../contracts/method';
import { formatDateFr } from '../domain/dates';
import { findType } from '../domain/method-model';

export const FOLLOW_PART_LABELS: Readonly<Record<FollowPart, string>> = {
  weather: 'Météo du projet',
  note: 'Commentaire de la météo',
  progress: 'Avancement',
  milestones: 'Jalons',
  deliverables: 'Livrables',
  actions: 'Actions ouvertes',
};

/** Le commentaire de la météo et les actions sont écrits pour l'équipe : ils n'y vont que si la personne les coche. */
export const FOLLOW_DEFAULTS: FollowOptions = { message: '', parts: ['weather', 'progress', 'milestones', 'deliverables'], hidden: [] };

const STATE_WORDS: Readonly<Record<StateCategory, string>> = { todo: 'À venir', active: 'En cours', done: 'Terminé', cancelled: 'Annulé' };
const LISTS = [
  { part: 'milestones', trait: 'milestone' },
  { part: 'deliverables', trait: 'deliverable' },
  { part: 'actions', trait: 'action' },
] as const satisfies readonly { part: FollowPart; trait: string }[];

const byDate = (a: FollowLine, b: FollowLine): number => (a.date ?? '9999').localeCompare(b.date ?? '9999') || a.title.localeCompare(b.title, 'fr');

export interface FollowInput {
  def: MethodDefinition;
  projectName: string;
  snapshot: readonly ReportSnapshotItem[];
  /** Part terminée des éléments suivis ; `null` : rien à compter. */
  progress: number | null;
  latest: ProgressReportSummary | null;
  /** Dernier jour des éléments qui en durent plusieurs, par identifiant. */
  until?: ReadonlyMap<string, string>;
  options: FollowOptions;
}

/** Contenu de la page. Une ligne écartée par la personne reste rendue, marquée `hidden` : l'écran la montre décochée, la page ne la porte pas. */
export function followContent({ def, projectName, snapshot, progress, latest, until, options }: FollowInput): FollowContent {
  const wants = (part: FollowPart) => options.parts.includes(part);
  const hidden = new Set(options.hidden);
  const taken = new Set<string>();
  return {
    title: projectName,
    message: options.message.trim(),
    weather: wants('weather') && latest ? { level: latest.weather, date: latest.reportDate, note: wants('note') ? latest.weatherNote.trim() : '' } : null,
    progress: wants('progress') ? progress : null,
    lists: LISTS.filter(({ part }) => wants(part)).map(({ part, trait }) => {
      const lines = snapshot
        .filter((i) => !taken.has(i.id) && i.category !== 'cancelled' && (part !== 'actions' || i.category !== 'done') && !!findType(def, i.typeKey)?.traits.includes(trait))
        .map((i): FollowLine => ({ id: i.id, title: i.title.replace(/\s+/g, ' ').trim(), date: i.due, ...(until?.has(i.id) ? { until: until.get(i.id)! } : {}), category: i.category, state: i.category === null ? '' : STATE_WORDS[i.category], hidden: hidden.has(i.id) }))
        .sort(byDate);
      // Un type à la fois jalon et livrable n'est dit qu'une fois.
      for (const l of lines) taken.add(l.id);
      return { part, label: FOLLOW_PART_LABELS[part], lines: lines.slice(0, FOLLOW_LINES_MAX), more: Math.max(0, lines.length - FOLLOW_LINES_MAX) };
    }),
  };
}

/** Date d'une ligne, en toutes lettres : « du … au … » quand elle dure plusieurs jours. */
export const followWhen = (l: Pick<FollowLine, 'date' | 'until'>): string =>
  l.date === null ? 'Sans date' : l.until === undefined ? formatDateFr(l.date) : `du ${formatDateFr(l.date)} au ${formatDateFr(l.until)}`;

/** Lignes que la page porte vraiment. */
export const followShown = (content: FollowContent): string[] => content.lists.flatMap((l) => l.lines.filter((x) => !x.hidden).map((x) => x.id));
