/**
 * Page de suivi pour une personne qui n'a pas Project OS (D-1082) : ce qu'elle montre. Noyau pur.
 * Aucun nom de personne, aucune référence interne : un titre, une date, un état dit en mots simples.
 */
import { FOLLOW_LINES_MAX, FOLLOW_PARTS, type FollowContent, type FollowLine, type FollowOptions, type FollowPart, type ProgressReportSummary, type ReportSnapshotItem } from '../contracts/api/reports';
import type { MethodDefinition, StateCategory } from '../contracts/method';
import type { Item } from '../contracts/entities';
import { formatDateFr } from '../domain/dates';
import { findType, roleDate } from '../domain/method-model';
import { plannedEnd, rolloutConfigOf, rolloutRows, wavesOf, waveSpan, type RolloutRow } from '../rollout';

export const FOLLOW_PART_LABELS: Readonly<Record<FollowPart, string>> = {
  weather: 'Météo du projet',
  note: 'Commentaire de la météo',
  rollout: 'Déploiement',
  progress: 'Avancement',
  milestones: 'Jalons',
  deliverables: 'Livrables',
  actions: 'Actions ouvertes',
};

/** Le commentaire de la météo et les actions sont écrits pour l'équipe : ils n'y vont que si la personne les coche. */
export const FOLLOW_DEFAULTS: FollowOptions = { message: '', parts: ['weather', 'rollout', 'progress', 'milestones', 'deliverables'], hidden: [] };

const STATE_WORDS: Readonly<Record<StateCategory, string>> = { todo: 'À venir', active: 'En cours', done: 'Terminé', cancelled: 'Annulé' };
const LISTS = [
  { part: 'milestones', trait: 'milestone' },
  { part: 'deliverables', trait: 'deliverable' },
  { part: 'actions', trait: 'action' },
] as const satisfies readonly { part: FollowPart; trait: string }[];

const byDate = (a: FollowLine, b: FollowLine): number => (a.date ?? '9999').localeCompare(b.date ?? '9999') || a.title.localeCompare(b.title, 'fr');

/** Parties qu'un projet de cette méthode peut montrer. */
export const followParts = (def: MethodDefinition): FollowPart[] => FOLLOW_PARTS.filter((p) => p !== 'rollout' || rolloutConfigOf(def) !== null);

export interface FollowInput {
  def: MethodDefinition;
  projectName: string;
  snapshot: readonly ReportSnapshotItem[];
  /** Part terminée des éléments suivis ; `null` : rien à compter. */
  progress: number | null;
  latest: ProgressReportSummary | null;
  /** Dernier jour des éléments qui en durent plusieurs, par identifiant. */
  until?: ReadonlyMap<string, string>;
  /** Éléments du projet et jour de lecture, pour un déploiement ; absents : cette partie reste vide. */
  items?: readonly Item[];
  today?: string;
  options: FollowOptions;
}

const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim();
const count = (done: number, total: number): string => `${done} ${done > 1 ? 'terminés' : 'terminé'} sur ${total}`;

/**
 * Vagues, puis lignes de chaque grille d'un déploiement (D-1378), sans les annulées. Un blocage et sa raison sont écrits pour l'équipe : la page dit
 * « En cours ». Une ligne finie porte le jour où elle l'a été, une autre celui où elle doit l'être.
 */
function rolloutLists(def: MethodDefinition, items: readonly Item[], today: string, snapshot: readonly ReportSnapshotItem[], hidden: ReadonlySet<string>): FollowContent['lists'] {
  const config = rolloutConfigOf(def);
  if (!config) return [];
  const states = new Map(snapshot.map((i) => [i.id, i.category]));
  const grids = config.grids.map((grid) => ({ grid, rows: rolloutRows(def, grid, items, today).filter((r) => !r.cancelled) }));
  const list = (label: string, lines: FollowLine[], summary: string | undefined): FollowContent['lists'][number] => ({
    part: 'rollout', label, ...(summary === undefined ? {} : { summary }), lines: lines.sort(byDate).slice(0, FOLLOW_LINES_MAX), more: Math.max(0, lines.length - FOLLOW_LINES_MAX),
  });
  const waves = wavesOf(def, config, items).flatMap((w): FollowLine[] => {
    const category = states.get(w.id) ?? null;
    if (category === 'cancelled') return [];
    const own = grids.flatMap(({ grid, rows }) => rows.filter((r) => grid.waveField !== undefined && r.item.fields[grid.waveField] === w.id));
    const { start, end } = waveSpan(def, w);
    return [{ id: w.id, title: oneLine(w.title), date: start ?? end, ...(start !== null && end !== null && end > start ? { until: end } : {}), category, state: category === null ? '' : STATE_WORDS[category], ...(own.length === 0 ? {} : { detail: count(own.filter((r) => r.finished).length, own.length) }), hidden: hidden.has(w.id) }];
  });
  const line = (r: RolloutRow): FollowLine => {
    const steps = r.cells.filter((c) => c.state !== 'skipped');
    const made = steps.flatMap((c) => c.done ?? []).sort();
    const category: StateCategory = r.finished ? 'done' : r.started || r.category === 'active' ? 'active' : 'todo';
    return {
      id: r.item.id, title: oneLine(r.item.title), date: r.finished ? (made.at(-1) ?? null) : (plannedEnd(r) ?? roleDate(findType(def, r.item.typeKey), r.item.fields, 'due')), category, state: STATE_WORDS[category],
      ...(category === 'active' && steps.length > 1 ? { detail: `${made.length} ${made.length > 1 ? 'étapes faites' : 'étape faite'} sur ${steps.length}` } : {}), hidden: hidden.has(r.item.id),
    };
  };
  return [
    ...(waves.length > 0 ? [list(findType(def, config.waveType ?? '')?.pluralLabel ?? '', waves, undefined)] : []),
    ...grids.filter(({ rows }) => rows.length > 0).map(({ grid, rows }) => list(findType(def, grid.typeKey)?.pluralLabel ?? '', rows.map(line), count(rows.filter((r) => r.finished).length, rows.length))),
  ];
}

/** Contenu de la page. Une ligne écartée par la personne reste rendue, marquée `hidden` : l'écran la montre décochée, la page ne la porte pas. */
export function followContent({ def, projectName, snapshot, progress, latest, until, items, today, options }: FollowInput): FollowContent {
  const wants = (part: FollowPart) => options.parts.includes(part);
  const hidden = new Set(options.hidden);
  const taken = new Set<string>();
  const config = rolloutConfigOf(def);
  const rollout = wants('rollout') && items && today !== undefined ? rolloutLists(def, items, today, snapshot, hidden) : [];
  // Déjà dits au-dessus : une vague qui est aussi un jalon ne revient pas plus bas.
  const told = new Set(rollout.length > 0 && config ? [config.waveType, ...config.grids.map((g) => g.typeKey)] : []);
  return {
    title: projectName,
    message: options.message.trim(),
    weather: wants('weather') && latest ? { level: latest.weather, date: latest.reportDate, note: wants('note') ? latest.weatherNote.trim() : '' } : null,
    progress: wants('progress') ? progress : null,
    lists: [...rollout, ...LISTS.filter(({ part }) => wants(part)).map(({ part, trait }) => {
      const lines = snapshot
        .filter((i) => !taken.has(i.id) && !told.has(i.typeKey) && i.category !== 'cancelled' && (part !== 'actions' || i.category !== 'done') && !!findType(def, i.typeKey)?.traits.includes(trait))
        .map((i): FollowLine => ({ id: i.id, title: oneLine(i.title), date: i.due, ...(until?.has(i.id) ? { until: until.get(i.id)! } : {}), category: i.category, state: i.category === null ? '' : STATE_WORDS[i.category], hidden: hidden.has(i.id) }))
        .sort(byDate);
      // Un type à la fois jalon et livrable n'est dit qu'une fois.
      for (const l of lines) taken.add(l.id);
      return { part, label: FOLLOW_PART_LABELS[part], lines: lines.slice(0, FOLLOW_LINES_MAX), more: Math.max(0, lines.length - FOLLOW_LINES_MAX) };
    })],
  };
}

/** Date d'une ligne, en toutes lettres : « du … au … » quand elle dure plusieurs jours. */
export const followWhen = (l: Pick<FollowLine, 'date' | 'until'>): string =>
  l.date === null ? 'Sans date' : l.until === undefined ? formatDateFr(l.date) : `du ${formatDateFr(l.date)} au ${formatDateFr(l.until)}`;

/** Lignes que la page porte vraiment. */
export const followShown = (content: FollowContent): string[] => content.lists.flatMap((l) => l.lines.filter((x) => !x.hidden).map((x) => x.id));
