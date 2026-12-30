/** Fiche d'un programme → document imprimable (D-578) : les mêmes chiffres et les mêmes mots que l'écran. Fonction pure. */
import type { PortfolioProjectRow, PortfolioRoadmap } from '../contracts/api/portfolio';
import type { PortfolioProgram } from '../contracts/api/portfolio-demand';
import type { PortfolioGoal } from '../contracts/api/portfolio-goals';
import { formatDateFr } from '../domain/dates';
import { calendarLate, lateBy, type LateCounter } from '../domain/late-days';
import { plural } from '../domain/text';
import { formatMoney } from '../finance/format';
import { gainSentence, goalGain, goalStatus, goalValue, leftOutText, programFigures, sortGoals } from '../portfolio/goals';
import { NO_VALUE } from './dashboard-print';
import { STATUS_LABELS as PROJECT_STATUS_WORDS } from './portfolio-print';
import type { PrintDocument } from './print-html';

export function programPrintDocument({ program: p, rows, roadmap, goals, today, count = calendarLate, footer }: { program: PortfolioProgram; rows: readonly PortfolioProjectRow[]; roadmap: PortfolioRoadmap; goals: readonly PortfolioGoal[]; today: string; count?: LateCounter; footer: string }): PrintDocument {
  const f = programFigures(p, rows, goals, today);
  const money = (v: number | null, currency = f.currency) => (v === null ? NO_VALUE : `${formatMoney(v)} ${currency}`);
  const percent = (v: number | null) => (v === null ? NO_VALUE : `${Math.round(v * 100)} %`);
  const own = sortGoals(goals.filter((g) => g.programId === p.id && g.archivedAt === null), today);
  const mine = rows.filter((r) => r.program?.id === p.id).sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }));
  const spans = new Map(roadmap.rows.map((r) => [r.projectId, r.span]));
  const facts: [string, string][] = [
    ['But', p.description],
    ['Commanditaire', p.sponsor],
    ['Responsable', p.owner],
    ['Début', formatDateFr(p.startsOn)],
    ['Fin prévue', p.endsOn ? `${formatDateFr(p.endsOn)}${f.lateDays ? `, ${lateBy('dépassée', count(p.endsOn, today, p.owner))}` : ''}` : ''],
    ['Avancement', percent(f.totals.ratio)],
    ['Éléments bloqués', String(f.totals.blocked)],
    ['Éléments en retard', String(f.totals.overdue)],
    ['Enveloppe', `${money(p.envelope, p.currency)}${f.over ? `, dépassée de ${money(f.over, f.overCurrency)}` : ''}`],
    ['Budget des projets', `Prévu ${money(f.planned)}, commandé ${money(f.committed)}, payé ${money(f.actual)}. ${f.notes.join(' ')}`.trim()],
    ...(f.gain ? [['Gains des objectifs', gainSentence(f.gain, p.currency)] as [string, string]] : []),
  ];
  return {
    title: `Programme : ${p.name}`,
    subtitle: `Situation au ${formatDateFr(today)} — ${plural(mine.length, 'projet', 'projets')}, clôturés et archivés compris`,
    orientation: 'landscape',
    footer,
    tables: [
      { heading: 'En bref', columns: ['Information', 'Valeur'], rows: facts.map(([k, v]) => [k, v.trim() || NO_VALUE]) },
      {
        heading: 'Objectifs',
        columns: ['Objectif', 'État', 'Dernière mesure', 'Date de la mesure', 'À atteindre', 'Échéance', 'Gain', 'Responsable'],
        rows: own.map((g) => {
          const s = goalStatus(g, today, count);
          const gain = goalGain(g, today);
          return [g.title, g.leftOut ? `${s.label} (${leftOutText(g.leftOut)})` : s.label, s.last ? goalValue(g, s.last.value) : NO_VALUE, s.last ? formatDateFr(s.last.on) : NO_VALUE, goalValue(g, g.target), g.dueOn ? formatDateFr(g.dueOn) : NO_VALUE, gain ? gainSentence(gain, g.gainUnit) : NO_VALUE, g.owner || NO_VALUE];
        }),
      },
      {
        heading: 'Projets',
        columns: ['Projet', 'Situation', 'Étape', 'Début', 'Fin', 'Avancement', 'Bloqués', 'En retard'],
        rows: mine.map((r) => [
          r.name,
          PROJECT_STATUS_WORDS[r.status],
          r.phase.applicable ? r.phase.value.label : NO_VALUE,
          formatDateFr(spans.get(r.projectId)?.start) || NO_VALUE,
          formatDateFr(spans.get(r.projectId)?.end) || NO_VALUE,
          percent(r.progress.applicable && r.progress.value.counted > 0 ? r.progress.value.done / r.progress.value.counted : null),
          r.status === 'active' && r.blocked.applicable ? String(r.blocked.value.length) : NO_VALUE,
          r.status === 'active' && r.overdue.applicable ? String(r.overdue.value.length) : NO_VALUE,
        ]),
      },
    ],
  };
}
