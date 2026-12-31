/**
 * Journal commun de ce que toute l'équipe partage hors des projets : annuaire des fournisseurs, salles, matériel, réservations (D-1041). Il se lit
 * dans les envois acceptés de l'équipe, signés de leur auteur : rien de plus ne s'échange, et personne n'y écrit au nom d'un autre.
 */
import type { TeamCell, TeamValue } from '../contracts/team';
import { pushTo } from '../domain/grouping';

/** Inscrit par le module `team`. */
export const TEAM_HISTORY_SERVICE = 'team.history';
export interface TeamHistory {
  /** Écritures acceptées de ces tables, dans l'ordre où elles ont été faites. Vide : pas d'équipe. */
  writes(tables: readonly string[]): TeamWrite[];
  /** Cette ligne du Journal est venue d'une autre personne, avec un projet : l'auteur et le texte y sont écrits, pas prouvés. */
  isReceived(eventId: string): boolean;
  /** Dernier lot reçu de chaque ordinateur, dans ce que toute l'équipe partage. */
  received(): Record<string, number>;
  /** De même, au moment où cet ordinateur est entré : ce qui précède n'est pas une nouvelle pour lui. */
  knownAtEntry(): Record<string, number>;
}
export const NO_TEAM_HISTORY: TeamHistory = { writes: () => [], isReceived: () => false, received: () => ({}), knownAtEntry: () => ({}) };

export interface TeamWrite {
  /** Le geste : ses écritures se lisent ensemble. */
  gesture: string;
  table: string;
  id: string;
  kind: 'insert' | 'update' | 'delete' | 'purge';
  cells: readonly TeamCell[];
  at: string;
  by: string;
  mine: boolean;
  /** Le lot d'où vient cette écriture. */
  deviceId: string;
  seq: number;
  /** L'heure écrite précède ce que son ordinateur avait déjà reçu : l'horloge de cet ordinateur était en retard. */
  late: boolean;
}

export interface SharedHistoryLine {
  id: string;
  entityId: string;
  at: string;
  by: string;
  mine: boolean;
  text: string;
  /** Rangée à sa place, mais son heure est à vérifier (voir `TeamWrite.late`). */
  late?: true;
}
export interface SharedHistory {
  lines: SharedHistoryLine[];
  /** Il y en a de plus anciennes. */
  more: boolean;
}
/** Une ligne du Journal de cet ordinateur. */
export interface LocalLine {
  id: string;
  entityId: string;
  at: string;
  by: string;
  text: string;
}

export type HistoryRow = Readonly<Record<string, TeamValue>>;
export interface HistoryStep {
  write: TeamWrite;
  /** La ligne avant et après ; `null` : elle n'était pas là, ou n'y est plus. */
  before: HistoryRow | null;
  after: HistoryRow | null;
  /** Colonnes dont le contenu change, sauf à la création. */
  changed: ReadonlySet<string>;
}

export const HISTORY_SHOWN_MAX = 500;
/** Une fiche faite nettement avant son envoi existait déjà : elle est mise en commun, pas créée. */
const BEFORE_TEAM_MS = 60_000;
/** Le même geste, écrit aussi au Journal de l'ordinateur qui l'a fait. */
const SAME_GESTURE_MS = 5_000;

const cellKey = (c: TeamCell): string => (c.key === undefined ? c.column : `${c.column}/${c.key}`);

/** Rejoue les écritures : chaque pas dit ce que la ligne était et ce qu'elle devient. */
export function historySteps(writes: readonly TeamWrite[]): HistoryStep[] {
  const rows = new Map<string, HistoryRow>();
  const steps: HistoryStep[] = [];
  for (const write of writes) {
    const key = `${write.table} ${write.id}`;
    const before = rows.get(key) ?? null;
    if (write.kind === 'delete' || write.kind === 'purge') {
      // Retirée des deux côtés : la seconde fois ne change rien.
      if (before === null) continue;
      rows.delete(key);
      steps.push({ write, before, after: null, changed: new Set() });
      continue;
    }
    // Changée ici, retirée ailleurs avant : rien n'est revenu.
    if (write.kind === 'update' && before === null) continue;
    const after: Record<string, TeamValue> = { ...before };
    const changed = new Set<string>();
    for (const c of write.cells) {
      const value = 'large' in c ? `large:${c.large}` : c.value;
      if (before !== null && (before[cellKey(c)] ?? null) !== value) changed.add(c.column);
      after[cellKey(c)] = value;
    }
    rows.set(key, after);
    if (before !== null && changed.size === 0) continue;
    steps.push({ write, before, after, changed });
  }
  return steps;
}

export const textOf = (row: HistoryRow | null, column: string): string => (typeof row?.[column] === 'string' ? row[column] : '');

/** Faite avant d'entrer dans l'équipe. */
export function isOlder({ write, after }: HistoryStep): boolean {
  const made = Date.parse(textOf(after, 'created_at'));
  return Number.isFinite(made) && Date.parse(write.at) - made > BEFORE_TEAM_MS;
}

/** « Nom, Notes » : les colonnes changées qui ont un mot. */
export const changedWords = (changed: ReadonlySet<string>, words: Readonly<Record<string, string>>): string[] =>
  Object.entries(words).flatMap(([column, word]) => (changed.has(column) ? [word] : []));

/** Phrase d'un pas, d'après tous ceux du même geste ; `null` : rien à en dire. */
export type Teller = (step: HistoryStep, gesture: readonly HistoryStep[]) => string | null;

/** « A, B, C et 4 autres ». */
export const namesText = (names: readonly string[]): string => (names.length <= 4 ? names.join(', ') : `${names.slice(0, 3).join(', ')} et ${names.length - 3} autres`);

/**
 * Les lignes à montrer, la plus récente d'abord. `tellerOf` reçoit tous les pas, pour y lire le nom de ce qu'une ligne cite. Le Journal de cet ordinateur garde
 * seul ce qui s'est fait sans l'équipe.
 */
export function sharedHistory(writes: readonly TeamWrite[], local: readonly LocalLine[], tellerOf: (steps: readonly HistoryStep[]) => Teller): SharedHistory {
  const steps = historySteps(writes);
  const tell = tellerOf(steps);
  const gestures = new Map<string, HistoryStep[]>();
  for (const s of steps) {
    const same = gestures.get(s.write.gesture);
    if (same) same.push(s);
    else gestures.set(s.write.gesture, [s]);
  }
  // Les envois arrivent dans l'ordre de leur date logique, qui suit toujours ce que leur auteur avait reçu. Une horloge en retard ne fait donc pas passer un
  // changement avant ce qu'il change : il se range à l'heure de ce qui le précède.
  let reached = -Infinity;
  const lines = steps.flatMap((s, i): (SharedHistoryLine & { place: number })[] => {
    const { id: entityId, at, by, mine, late } = s.write;
    const place = late ? Math.max(reached, Date.parse(at)) : Date.parse(at);
    reached = Math.max(reached, place);
    const text = tell(s, gestures.get(s.write.gesture)!);
    return text === null ? [] : [{ id: `${s.write.gesture} ${i}`, entityId, at, by, mine, text, ...(late ? { late: true as const } : {}), place }];
  });
  const own = new Map<string, number[]>();
  for (const w of writes) if (w.mine) pushTo(own, w.id, Date.parse(w.at));
  const alone = local.filter((l) => !own.get(l.entityId)?.some((at) => Math.abs(at - Date.parse(l.at)) <= SAME_GESTURE_MS)).map((l) => ({ ...l, mine: false, place: Date.parse(l.at) }));
  const all = [...lines, ...alone].map(({ place, ...line }, i) => ({ line, place, i })).sort((a, b) => b.place - a.place || b.i - a.i).map((x) => x.line);
  return { lines: all.slice(0, HISTORY_SHOWN_MAX), more: all.length > HISTORY_SHOWN_MAX };
}
