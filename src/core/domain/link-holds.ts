/**
 * Liens que des dates nouvelles ne tiennent plus (D-1237 ; UC-16, UC-18) : noyau pur, sans base, sans horloge. Une seule règle pour tout choix partiel :
 * les cases d'un lissage, et les changements d'une variante repris un par un. L'écart d'un lien est celui du Gantt (`dependencyGap`).
 */
import { dependencyGap, type DependencyType, type TimedTask } from './link-timing';
import { plural } from './text';
import type { WorkCalendar } from './workdays';

export interface UnheldLink {
  pred: string;
  succ: string;
  /** Jours de travail qui manquent pour que le lien tienne. */
  days: number;
}

/** Au plus autant de liens nommés dans une phrase ; les autres sont comptés. */
const NAMED_MAX = 5;

/** « T-2, qui attend T-1 : il manque 3 jours de travail » pour chaque lien. */
export function unheldText(links: readonly UnheldLink[], refOf: (id: string) => string): string {
  const named = links.slice(0, NAMED_MAX).map((l) => `${refOf(l.succ)}, qui attend ${refOf(l.pred)} : il manque ${plural(l.days, 'jour de travail', 'jours de travail')}`);
  const more = links.length - named.length;
  return `${named.join(' ; ')}${more > 0 ? ` ; et ${more} ${more > 1 ? 'autres' : 'autre'}` : ''}.`;
}

/**
 * Liens tenus avec les dates `before` et plus avec `after`, ou dont le retard grandit, dans l'ordre reçu. `before` et `after` rendent la période montrée
 * (la barre d'un parent, sinon ses dates) ; `null` : sans dates, ou hors du calcul (annulé). Un lien vers un autre projet n'est pas jugé ; un lien neuf
 * ou changé (`fresh`) est jugé sans regarder s'il aurait tenu avant.
 */
export function unheldLinks(a: {
  links: readonly { pred: string; succ: string; type?: DependencyType; lag?: number; external?: boolean; fresh?: boolean }[];
  before: (id: string) => TimedTask | null;
  after: (id: string) => TimedTask | null;
  calendarOf: (id: string) => WorkCalendar;
}): UnheldLink[] {
  const out: UnheldLink[] = [];
  for (const l of a.links) {
    if (l.external) continue;
    const gapOf = (at: (id: string) => TimedTask | null): number | null => {
      const [p, s] = [at(l.pred), at(l.succ)];
      return p && s ? dependencyGap({ type: l.type, lag: l.lag }, p, a.calendarOf(l.pred), s, a.calendarOf(l.succ)) : null;
    };
    const now = gapOf(a.after);
    if (now === null || now >= 0) continue;
    const was = l.fresh ? null : gapOf(a.before);
    if (was === null || now < was) out.push({ pred: l.pred, succ: l.succ, days: -now });
  }
  return out;
}
