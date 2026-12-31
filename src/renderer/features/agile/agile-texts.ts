/**
 * Textes de l'onglet « Sprints » (BAO-19), écrits par le produit en français. Feuille sans dépendance d'écran.
 */
import type { VersionForecast } from '../../../core/agile/forecast';
import type { BurnupPoint } from '../../../core/agile/burnup';
import type { ScopeChange } from '../../../core/agile/scope-changes';
import { formatDateFr } from '../../../core/domain/dates';
import type { MonthlyFlow } from '../../../core/domain/board-flow';
import { lateDays, type Late } from '../../../core/domain/late-days';
import { valueText } from '../../components/chart/model';
import { plural } from '../../components/text';

/** « 12 points » ; l'unité vient de la méthode (bloc `modules.agile`). Même mise en forme que les graphiques (unité `count`). */
export function pointsText(value: number, unit: string): string {
  // « 1 point » : l'unité est un mot de la méthode, écrit au pluriel. « mois » ne change pas.
  const label = value === 1 && unit.endsWith('s') && !/mois$/i.test(unit) ? unit.slice(0, -1) : unit;
  return valueText({ kind: 'count', label }, value);
}

export const sprintName = (s: { ref: string; title: string }): string => `${s.ref} · ${s.title}`;

/** Ce qu'il reste à finir avant de livrer, par type : « Élément du carnet : 2, Anomalie : 1 » (aucun pluriel à deviner). */
export const openText = (open: readonly { label: string; count: number }[]): string => (open.length === 0 ? 'Tout est fini' : open.map((o) => `${o.label} : ${o.count}`).join(', '));

/** Fin prévue d'une version (D-1065) : la date, puis ce qui l'accompagne. `late` : écart avec la date visée, comme la personne compte un retard. */
export function forecastTexts(f: VersionForecast, late: Late | null): { main: string; late: string; notes: string[] } {
  const words = { date: formatDateFr(f.date), finished: 'Tout est fini', 'no-points': 'Pas de date : rien n’a de points', 'no-speed': '—', 'too-far': 'Dans plus de trois ans' };
  const range = f.kind === 'date' && f.earliest !== null && f.latest !== null && f.earliest !== f.latest;
  return {
    main: words[f.kind],
    late: f.kind === 'date' && late ? (late.days > 0 ? `${lateDays(late)} après la date visée` : 'Après la date visée') : '',
    notes: [
      ...(range ? [`Entre le ${formatDateFr(f.earliest)} et le ${formatDateFr(f.latest)}`] : []),
      ...(f.withoutPoints > 0 && (f.kind === 'date' || f.kind === 'too-far') ? [plural(f.withoutPoints, 'élément sans points non compté', 'éléments sans points non comptés')] : []),
    ],
  };
}

export const NO_SPEED = 'Fin prévue : elle paraîtra dès qu’un sprint terminé, avec ses dates et des points faits, donnera la vitesse de l’équipe.';
export const SPEED_UNREAD = 'Fin prévue indisponible : les jours de travail n’ont pas pu être lus.';

export function speedSentence(average: number, sprints: number, unit: string): string {
  const rate = pointsText(Math.round(average * 100) / 100, unit);
  return `Fin prévue à la vitesse de l’équipe : ${rate} par personne et par jour de travail, d’après ${sprints > 1 ? `les ${sprints} derniers sprints terminés` : 'le dernier sprint terminé'}.`;
}

/** « 2 éléments ajoutés (5 points), 1 retiré (3 points) » ; vide : rien n'a bougé. */
export function scopeText(c: ScopeChange | undefined, unit: string): string {
  if (!c) return '';
  const added = c.added.count > 0 ? `${plural(c.added.count, 'élément ajouté', 'éléments ajoutés')} (${pointsText(c.added.points, unit)})` : '';
  const removed = c.removed.count > 0 ? `${plural(c.removed.count, added ? 'retiré' : 'élément retiré', added ? 'retirés' : 'éléments retirés')} (${pointsText(c.removed.points, unit)})` : '';
  return [added, removed].filter(Boolean).join(', ');
}

export const SCOPE_NOTE = 'Totaux et vélocité d’après l’appartenance actuelle des éléments aux sprints et leurs points actuels.';
/** Sprints terminés dont des éléments sont partis à la clôture (D-710). */
export const CARRIED_NOTE = 'Un sprint terminé compte aussi, dans « Engagé », ce qu’il n’avait pas fini à sa clôture.';
export const CARRIED_UNREAD = 'L’historique du projet est trop long pour être relu ici : « Engagé » ne compte pas ce qu’un sprint terminé a laissé.';

export function closedSentence({ name, closed, moved, destination }: { name: string; closed: boolean; moved: number; destination: string }): string {
  const reported = moved === 0 ? '' : `${plural(moved, 'élément non fini reporté', 'éléments non finis reportés')} dans ${destination}.`;
  return [closed ? `« ${name} » est clos.` : '', reported].filter(Boolean).join(' ');
}

/** Ce que le sprint contient, comparé à ce que les derniers sprints ont fini. `over` : il en contient plus que d'habitude. */
export function loadSentence(points: number, average: number | null, counted: number, unit: string): { text: string; over: boolean } {
  if (average === null) return { text: 'Le premier sprint terminé donnera un repère pour les suivants.', over: false };
  const usual = Math.round(average * 10) / 10;
  const said = `D’habitude, un sprint en finit ${pointsText(usual, unit)} (${counted > 1 ? `moyenne des ${counted} derniers terminés` : 'd’après le dernier terminé'}).`;
  const gap = Math.round((points - usual) * 10) / 10;
  if (gap > 0) return { text: `${said} Celui-ci en a ${pointsText(gap, unit)} de plus.`, over: true };
  return { text: gap === 0 ? said : `${said} Il reste de la place pour ${pointsText(-gap, unit)}.`, over: false };
}
export const COPY_SCOPE_NOTE = 'Copie partielle : les totaux ne portent que sur les éléments de cette copie ; d’autres éléments peuvent exister dans le projet.';

export function cancelledNote(n: number): string {
  return `${plural(n, 'élément annulé est exclu', 'éléments annulés sont exclus')} des totaux.`;
}

export function velocitySentence(average: number | null, counted: number, window: number, unit: string): string {
  if (average === null) return 'Vélocité : aucun sprint terminé pour l’instant.';
  const asked = counted < window ? ` (la méthode en prévoit ${window})` : '';
  return `Vélocité moyenne sur ${plural(counted, 'sprint terminé', 'derniers sprints terminés')}${asked} : ${pointsText(average, unit)}, d’après l’appartenance actuelle des éléments aux sprints.`;
}

export const BURNDOWN_PARTIAL_COPY = 'Burndown indisponible : cette copie ne porte pas tout l’historique du projet.';
export const BURNDOWN_TOO_LONG = 'Burndown indisponible : l’historique du projet est trop long pour être relu ici.';
export const BURNDOWN_SCOPE = 'Calculé sur les éléments et les points actuels du sprint.';
export const BURNDOWN_CALENDAR_DAYS = 'Jours calendaires : les jours de travail de l’équipe n’ont pas pu être lus.';

/** Phrase de synthèse du burndown, écrite par le produit (lue par un lecteur d'écran et affichée sous le graphique). */
export function burndownSentence(r: {
  start: string | null;
  end: string | null;
  calendar: 'workdays' | 'calendar';
  days: { date: string; remaining: number | null; ideal: number }[];
  total: number;
  unknownStates: string[];
}, name: string, unit: string, formatDate: (iso: string) => string): string {
  const kind = r.calendar === 'workdays' ? 'jour de travail de l’équipe' : 'jour calendaire';
  const kinds = r.calendar === 'workdays' ? 'jours de travail de l’équipe' : 'jours calendaires';
  const parts = [`Burndown de ${name} : du ${formatDate(r.start!)} au ${formatDate(r.end!)}, ${plural(r.days.length, kind, kinds)} ; total ${pointsText(r.total, unit)}.`];
  const known = r.days.filter((d) => d.remaining !== null);
  const last = known[known.length - 1];
  if (!last) parts.push('Le sprint n’a pas encore commencé.');
  else parts.push(`Restant au ${formatDate(last.date)} : ${pointsText(last.remaining!, unit)} (ligne idéale : ${pointsText(last.ideal, unit)}).`);
  if (r.unknownStates.length) parts.push(`${plural(r.unknownStates.length, 'état inconnu', 'états inconnus')} de la méthode actuelle (${r.unknownStates.join(', ')}) ${r.unknownStates.length > 1 ? 'sont comptés' : 'est compté'} comme restant.`);
  parts.push(BURNDOWN_SCOPE);
  if (r.calendar === 'calendar') parts.push(BURNDOWN_CALENDAR_DAYS);
  return parts.join(' ');
}

export const CURVE_PARTIAL_COPY = 'Graphique indisponible : cette copie ne porte pas tout l’historique du projet.';
export const CURVE_TOO_LONG = 'Graphique indisponible : l’historique du projet est trop long pour être relu ici.';

/** Où en est la version au dernier jour de la courbe, et ce que le prévu est devenu depuis le premier jour où il y en avait (D-1550). */
export function burnupSentence(points: readonly BurnupPoint[], withoutPoints: number, unit: string): string {
  const last = points[points.length - 1]!;
  const from = points.find((p) => p.planned > 0);
  const skipped = withoutPoints > 0 ? ` ${plural(withoutPoints, 'élément sans points n’est pas compté', 'éléments sans points ne sont pas comptés')}.` : '';
  if (!from) return `Rien à dessiner : aucun élément de cette version n’a de points.${skipped}`;
  const rest = Math.round((last.planned - last.done) * 100) / 100;
  const now = `Fait au ${formatDateFr(last.date)} : ${pointsText(last.done, unit)} sur ${pointsText(last.planned, unit)}. Reste : ${pointsText(rest, unit)}.`;
  const moved = from.planned === last.planned ? '' : ` Le ${formatDateFr(from.date)}, le travail prévu était de ${pointsText(from.planned, unit)}.`;
  const start = points.length === 1 ? ' La courbe paraîtra demain.' : '';
  return now + moved + skipped + start;
}

/** Bilan des créations et des fins (D-1551). */
export function monthlySentence(f: MonthlyFlow): string {
  const period = f.months.length === 1 ? 'Ce mois-ci' : `Sur ${f.months.length} mois`;
  const open = f.open === 0 ? 'Il ne reste rien à finir.' : `Il en reste ${f.open} à finir aujourd’hui.`;
  return `${period} : ${plural(f.created, 'élément créé', 'éléments créés')}, ${plural(f.finished, 'terminé', 'terminés')}. ${open}`;
}
