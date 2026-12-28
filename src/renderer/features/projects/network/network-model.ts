/**
 * Réseau des tâches d'un Planning (D-744), sans React : une case par élément montré, daté ou non, et une flèche par enchaînement écrit.
 *
 * - Lien `depends_on` : `toId` est attendu par `fromId` ; la flèche va du premier au second, comme dans le Gantt.
 * - Un élément qui a des sous-éléments n'a sa case que si un enchaînement est écrit sur lui, ou si aucun d'eux n'est montré ; ses sous-éléments disent toujours où ils sont rangés.
 * - Les dates, la durée, les marges et le chemin critique viennent du calcul du Gantt : rien n'est recalculé ici.
 */
import type { Item, Link } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import type { ScheduledTask } from '../../../../core/domain/critical-path';
import { DEPENDENCY_TYPE_LABELS, isMilestoneType, lagShort, type DependencyType } from '../../../../core/domain/link-timing';
import { stateCategory } from '../../../../core/domain/method-model';
import { planningSpan } from '../../../../core/domain/workday-spans';
import { DEPENDENCY_KIND } from '../../../../core/portfolio/dependencies';
import { assigneeOf } from '../../../../core/reminders/compute';

export interface NetworkInput {
  def: MethodDefinition;
  /** Éléments retenus par le filtre de la vue. */
  kept: readonly Item[];
  items: ReadonlyMap<string, Item>;
  links: readonly Link[] | null;
  parentIds: ReadonlySet<string>;
  cancelled: ReadonlySet<string>;
  /** Dates montrées par le Gantt (celles d'un parent viennent de ses sous-éléments). */
  spans: ReadonlyMap<string, { start: string; end: string }>;
  scheduled: ReadonlyMap<string, ScheduledTask>;
  progress: ReadonlyMap<string, { percent: number | null }>;
  blocked: ReadonlyMap<string, string>;
  late: ReadonlySet<string>;
  criticalOnly: boolean;
  /** Nom d'un bout de lien, même absent du projet. */
  refOf: (id: string) => string;
  /** Bout de lien mis à la corbeille : il n'est plus attendu. */
  isGone: (id: string) => boolean;
}

export interface NetworkBox {
  id: string;
  ref: string;
  title: string;
  /** Élément qui le contient, « A-4 Préparer ». */
  parent: string | null;
  start: string | null;
  end: string | null;
  /** Jours de travail ; `null` : hors du calcul. */
  days: number | null;
  milestone: boolean;
  person: string | null;
  percent: number;
  critical: boolean;
  blocked: string | null;
  late: boolean;
  done: boolean;
  cancelled: boolean;
  /** Ce qu'il attend et qui n'a pas de case ici : autre projet, caché par le filtre, hors du planning. */
  alsoAfter: string[];
}

export interface NetworkLink {
  id: string;
  from: string;
  to: string;
  type: DependencyType;
  lag: number;
  /** Rien pour « fin → début » sans attente, le cas courant. */
  label: string;
  /** Entre deux tâches du chemin critique. */
  critical: boolean;
}

export interface Network {
  boxes: NetworkBox[];
  links: NetworkLink[];
}

const numberIn = (ref: string): number => Number(/(\d+)\s*$/.exec(ref)?.[1] ?? Number.MAX_SAFE_INTEGER);

export const linkLabel = (type: DependencyType, lag: number): string => [type === 'fs' ? '' : DEPENDENCY_TYPE_LABELS[type], lag === 0 ? '' : lagShort(lag)].filter(Boolean).join(', ');

export function buildNetwork(a: NetworkInput): Network {
  const isCritical = (id: string): boolean => a.scheduled.get(id)?.critical === true;
  const written = (a.links ?? []).filter((l) => l.kind === DEPENDENCY_KIND);
  const ends = new Set(written.flatMap((l) => [l.fromId, l.toId]));
  // Un élément découpé dont le filtre ne garde aucun sous-élément se montre lui-même.
  const opened = new Set(a.kept.map((i) => i.parentId));
  const shown = a.kept.filter((i) => (!a.parentIds.has(i.id) || ends.has(i.id) || !opened.has(i.id)) && (!a.criticalOnly || isCritical(i.id)));
  const shownIds = new Set(shown.map((i) => i.id));

  const links: NetworkLink[] = [];
  const alsoAfter = new Map<string, string[]>();
  for (const l of written) {
    if (!shownIds.has(l.fromId)) continue;
    if (shownIds.has(l.toId)) {
      const [type, lag] = [l.dependencyType ?? 'fs', l.lagDays ?? 0];
      links.push({ id: l.id, from: l.toId, to: l.fromId, type, lag, label: linkLabel(type, lag), critical: isCritical(l.toId) && isCritical(l.fromId) });
    } else if (!a.criticalOnly && !l.toEnd?.deleted && !a.isGone(l.toId)) alsoAfter.set(l.fromId, [...(alsoAfter.get(l.fromId) ?? []), a.refOf(l.toId)]);
  }

  const boxes = shown.map((i): NetworkBox => {
    const span = a.spans.get(i.id) ?? planningSpan(a.def, i);
    const parent = i.parentId ? a.items.get(i.parentId) : undefined;
    const isDone = stateCategory(a.def, i.typeKey, i.state) === 'done';
    return {
      id: i.id,
      ref: i.ref,
      title: i.title,
      parent: parent ? `${parent.ref} ${parent.title}` : null,
      start: span?.start ?? null,
      end: span?.end ?? null,
      days: a.scheduled.get(i.id)?.duration ?? null,
      milestone: !a.parentIds.has(i.id) && isMilestoneType(a.def, i.typeKey),
      person: assigneeOf(a.def, i),
      percent: isDone ? 100 : (a.progress.get(i.id)?.percent ?? 0),
      critical: isCritical(i.id),
      blocked: a.blocked.get(i.id) ?? null,
      late: a.late.has(i.id),
      done: isDone,
      cancelled: a.cancelled.has(i.id),
      alsoAfter: alsoAfter.get(i.id) ?? [],
    };
  });
  // Les premières dates d'abord : le dessin garde cet ordre de haut en bas quand les flèches le permettent. Sans date, à la fin.
  boxes.sort((x, y) => (x.start ?? '9999').localeCompare(y.start ?? '9999') || numberIn(x.ref) - numberIn(y.ref) || x.ref.localeCompare(y.ref));
  return { boxes, links };
}

/** Tout ce qui précède et tout ce qui suit une case : les flèches à faire ressortir. */
export function chainOf(links: readonly NetworkLink[], id: string): Set<string> {
  const out = new Set<string>();
  for (const [here, there] of [['to', 'from'], ['from', 'to']] as const) {
    const byEnd = new Map<string, NetworkLink[]>();
    for (const l of links) byEnd.set(l[here], [...(byEnd.get(l[here]) ?? []), l]);
    const seen = new Set([id]);
    const queue = [id];
    while (queue.length > 0) {
      for (const l of byEnd.get(queue.pop()!) ?? []) {
        out.add(l.id);
        if (!seen.has(l[there])) {
          seen.add(l[there]);
          queue.push(l[there]);
        }
      }
    }
  }
  return out;
}
