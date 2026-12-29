/**
 * Placement de la feuille de route (BAO-17, D-259) : positions en pour cent d'une échelle commune (aucun défilement
 * horizontal), mois écrits en haut par `monthSegments` (frise du planning). Calcul pur, sans date réécrite.
 */
import { qualifiedRef } from '../../../../core/domain/qualified-ref';
import type { PortfolioRoadmap, PortfolioRoadmapRow } from '../../../../core/contracts/api/portfolio';
import { dayNumber, formatDateFr } from '../../../../core/domain/dates';
import { monthSegments } from '../../../../core/domain/timeline-scale';
import { ROADMAP_PHASES_NOT_READ } from '../../../../core/portfolio/roadmap';
import { plural } from '../../../components/text';
import { freezeWhen } from '../releases/release-text';

export interface RoadmapScale {
  from: number;
  days: number;
}

export const scaleOf = (range: PortfolioRoadmap['range']): RoadmapScale => {
  const from = dayNumber(range.start);
  return { from, days: Math.max(1, dayNumber(range.end) - from + 1) };
};

/** Bord gauche (pour cent) du jour `iso`. */
export const leftOf = (scale: RoadmapScale, iso: string): number => ((dayNumber(iso) - scale.from) / scale.days) * 100;

/** Barre d'une période, jours de début et de fin compris. */
export const barOf = (scale: RoadmapScale, span: { start: string; end: string }): { left: number; width: number } => ({
  left: leftOf(scale, span.start),
  width: ((dayNumber(span.end) - dayNumber(span.start) + 1) / scale.days) * 100,
});

/** Bande d'une période, coupée aux bords de l'échelle. */
export const bandOf = (scale: RoadmapScale, f: { startsOn: string; endsOn: string }): { left: number; width: number } => {
  const left = Math.max(0, leftOf(scale, f.startsOn));
  const right = Math.min(100, leftOf(scale, f.endsOn) + 100 / scale.days);
  return { left, width: Math.max(0, right - left) };
};

/** Repère d'un jour : milieu de la case du jour. */
export const markOf = (scale: RoadmapScale, iso: string): number => leftOf(scale, iso) + 50 / scale.days;

/** « sept. 2026 » → « sept. 26 » (colonnes étroites, UI-N07) ; libellé inchangé s'il n'a pas cette forme. */
export function shortMonthLabel(label: string): string {
  const m = /^(.+) (\d{4})$/.exec(label);
  return m ? `${m[1]!} ${m[2]!.slice(2)}` : label;
}

/**
 * Mois de la frise : libellé entier (`full`, aussi en bulle), abrégé (`short`, « sept. 26 ») et mois seul (`month`, « sept. » ; l'année pour janvier). Le choix se fait à l'affichage, selon la
 * largeur réelle de la colonne (requête de conteneur, roadmap-mois.css) : jamais de mois coupé, « juin 202 » (UI-N07).
 */
export const monthsOf = (scale: RoadmapScale): { full: string; short: string; month: string; left: number; width: number }[] =>
  monthSegments(scale.from, scale.days, 1).map((m) => ({
    full: m.label,
    short: shortMonthLabel(m.label),
    // Colonne la plus étroite : janvier porte l'année (« 2027 ») pour garder le repère, les autres mois leur nom seul.
    month: m.label.startsWith('janv. ') ? m.label.slice(6) : m.label.replace(/ \d{4}$/, ''),
    left: (m.left / scale.days) * 100,
    width: (m.width / scale.days) * 100,
  }));

/** Phrase lue au lecteur d'écran : dit ce que la ligne dessine. */
export function rowSentence(row: PortfolioRoadmapRow, freezes: readonly { title: string; startsOn: string; endsOn: string }[] = []): string {
  const parts: string[] = [];
  parts.push(row.span ? `Du ${formatDateFr(row.span.start)} au ${formatDateFr(row.span.end)} (${plural(row.datedItems, 'élément daté', 'éléments datés')})` : 'Aucune date');
  if (!row.phases.applicable) {
    if (row.phases.reason === ROADMAP_PHASES_NOT_READ) parts.push(ROADMAP_PHASES_NOT_READ);
  } else {
    const current = row.phases.value.find((p) => p.state === 'current');
    parts.push(current ? `Étape en cours : ${current.label}` : 'Toutes les étapes sont passées');
    for (const p of row.phases.value)
      if (p.plannedEnd) parts.push(`Fin prévue de l’étape ${p.label} : ${formatDateFr(p.plannedEnd)}${p.late ? ', dépassée' : ''}`);
  }
  if (row.milestones.length === 0) parts.push('Aucun jalon daté');
  else parts.push(`${plural(row.milestones.length, 'jalon', 'jalons')} : ${row.milestones.map((m) => `${qualifiedRef(row, m.ref)} ${m.title} le ${formatDateFr(m.date)}`).join(' ; ')}`);
  // Un projet clos n'alerte plus : ses conflits se lisent dans « Dépendances », sans être niés ici.
  if (row.status === 'active') parts.push(row.dependencyConflicts === 0 ? 'Aucune dépendance en conflit' : plural(row.dependencyConflicts, 'dépendance en conflit', 'dépendances en conflit'));
  for (const f of freezes) parts.push(`Aucune mise en production ${freezeWhen(f)} : ${f.title}`);
  return `${parts.join('. ')}.`;
}
