/**
 * Indicateurs du portefeuille → document imprimable (BAO-16, étape 2, UC-21). Fonction pure : elle met en tableaux les
 * lignes de `portfolio.overview` (déjà calculées par le noyau, sous les droits du compte) pour les **projets affichés**
 * à l'écran, puis les synthèses du portefeuille telles que le noyau les rend. Le même document sert au PDF (A4 paysage,
 * `printHtml`) et au classeur (`printWorkbook`).
 *
 * Règles reprises de l'écran (`IndicatorsPanel.tsx`) : un indicateur sans objet pour la méthode est écrit « Sans objet »
 * avec sa raison, jamais 0 ; une valeur absente (avancement sans objet de travail, montant non renseigné) est écrite
 * « — ». **Aucun total de montants de devises différentes** : chaque montant porte la devise de son projet
 * (`PortfolioBudget.currency`) et les synthèses de budget sont celles du noyau, une par devise. Les synthèses portent sur
 * tous les projets retenus par le filtre du portefeuille (la recherche et les filtres d'affichage ne les changent pas,
 * comme à l'écran) ; le document le dit.
 */
import type { Indicator, PortfolioOverview, PortfolioProjectRow } from '../contracts/api/portfolio';
import type { WeatherLevel } from '../contracts/api/reports';
import type { ProjectStatus, UnreadableCount } from '../contracts/entities';
import { formatDateFr, localDay } from '../domain/dates';
import { plural } from '../domain/text';
import { uncountedSentence } from '../domain/unreadable-items';
import { paidOverrunAlertLabel } from '../finance/budget-export';
import { formatMoney } from '../finance/format';
import { weatherText } from '../reports/weather';
import { NO_VALUE } from './dashboard-print';
import type { PrintDocument, PrintTable } from './print-html';

/** Écrit pour un indicateur sans objet pour la méthode du projet. */
export const NOT_APPLICABLE = 'Sans objet';

export const STATUS_LABELS: Record<ProjectStatus, string> = { active: 'Actif', closed: 'Clôturé', archived: 'Archivé' };

/** Raison écrite telle que le noyau la donne ; préfixée de « Sans objet » si elle ne commence pas déjà ainsi. */
const notApplicable = (reason: string) => (reason.startsWith(NOT_APPLICABLE) ? reason : `${NOT_APPLICABLE} (${reason})`);
const cell = <T>(ind: Indicator<T>, render: (v: T) => string): string => (ind.applicable ? render(ind.value) : notApplicable(ind.reason));
const count = (ind: Indicator<unknown[]>) => cell(ind, (v) => String(v.length));
const money = (n: number | null, currency: string) => (n === null ? NO_VALUE : `${formatMoney(n)} ${currency}`);
const projectLabel = (r: PortfolioProjectRow) => (r.code ? `${r.code} — ${r.name}` : r.name);

function priorityRow(r: PortfolioProjectRow): string[] {
  return [
    projectLabel(r),
    STATUS_LABELS[r.status] ?? r.status,
    cell(r.progress, (p) => (p.ratio === null ? NO_VALUE : `${Math.round(p.ratio * 100)} % (${p.done}/${p.counted})`)),
    count(r.overdue),
    count(r.blocked),
    count(r.pendingDecisions),
    r.status === 'active' ? String(r.dependencyConflicts) : NOT_APPLICABLE,
    cell(r.nextMilestone, (m) => (m ? `${m.label}${m.date ? ` (${formatDateFr(m.date)})` : ' (non planifié)'}${m.late ? ' — date dépassée' : ''}` : 'Aucun')),
  ];
}

function detailRow(r: PortfolioProjectRow, weather: ReadonlyMap<string, WeatherLevel> | null | undefined): string[] {
  const budget = (k: 'planned' | 'committed' | 'actual') => cell(r.budget, (b) => money(b[k], b.currency));
  const level = weather?.get(r.projectId);
  return [
    projectLabel(r),
    // Météo du dernier point (BAO-7-D16) : mots de l'écran (`weatherText`) ; « — » sans point, sans lecture ou au-delà de la borne.
    level ? weatherText(level) : NO_VALUE,
    `${r.methodName} v${r.methodVersion}`,
    cell(r.phase, (p) => `${p.label}${p.position !== null ? ` (${p.position}/${p.count})` : ''}`),
    cell(r.risks, (x) => String(x.open)),
    cell(r.risks, (x) => (x.highest ? `${x.highest.label} × ${x.highest.count}` : 'Aucun coté')),
    budget('planned'),
    budget('committed'),
    budget('actual'),
    cell(r.budget, (b) => (b.overrun ? 'Oui' : 'Non')),
    cell(r.budget, (b) => paidOverrunAlertLabel(b.paidOverrunKind ?? undefined) ?? NO_VALUE),
    r.lastActivity ? `${formatDateFr(localDay(r.lastActivity.at))} · ${r.lastActivity.summary}` : NO_VALUE,
  ];
}

/** Le document, précédé de ce que ses nombres ne comptent pas (D-532) ; rendu tel quel s'il n'y a rien à dire. */
export const withUncounted = (doc: PrintDocument, unreadable: readonly UnreadableCount[] | undefined): PrintDocument =>
  unreadable?.length ? { ...doc, tables: [{ heading: 'À savoir', columns: ['Fiches non comptées'], rows: unreadable.map((u) => [uncountedSentence(u)]) }, ...doc.tables] } : doc;

export interface PortfolioPrintInput {
  overview: PortfolioOverview;
  /** Projets affichés, déjà croisés avec `overview.rows` par l'appelant (ordre du portefeuille). */
  rows: PortfolioProjectRow[];
  footer: string;
  /**
   * Météo du dernier point de chaque projet (`report.latestByProject`, lue par l'appelant sous les droits du compte ; FINITIONS-D280 F3,
   * BAO-7-D16). Absente, `null` ou sans entrée pour un projet : « — » (compte qui ne lit pas la météo, projet sans point, au-delà de la borne).
   */
  weather?: ReadonlyMap<string, WeatherLevel> | null | undefined;
}

export function portfolioPrintDocument({ overview, rows, footer, weather }: PortfolioPrintInput): PrintDocument {
  const scope = overview.includeClosed ? 'actifs, clôturés et archivés' : 'actifs';
  const tables: PrintTable[] = [
    {
      heading: 'Priorités par projet',
      columns: ['Projet', 'Statut', 'Avancement', 'En retard', 'Bloqués', 'Décisions à prendre', 'Dépendances en conflit', 'Prochain jalon'],
      rows: rows.map(priorityRow),
    },
    {
      heading: 'Détails par projet',
      columns: ['Projet', 'Météo', 'Méthode', 'Étape', 'Risques ouverts', 'Niveau le plus élevé', 'Budget prévu', 'Budget commandé', 'Budget payé', 'Dépassement', 'Dépassement du payé', 'Dernière activité'],
      rows: rows.map((r) => detailRow(r, weather)),
    },
    {
      heading: `Synthèses du portefeuille — ${plural(overview.rows.length, 'projet retenu', 'projets retenus')} par le filtre (${scope}) ; la recherche et les filtres d’affichage ne les modifient pas`,
      columns: ['Synthèse', 'Valeur', 'Règle de calcul', 'Projets exclus'],
      rows: overview.totals.map((t) => [t.label, t.value, t.rule, t.exclusion ?? NO_VALUE]),
    },
    { heading: 'Règles', columns: ['Règle'], rows: overview.rules.map((r) => [r]) },
  ];
  const shown = rows.length === overview.rows.length ? plural(rows.length, 'projet', 'projets') : `${plural(rows.length, 'projet affiché', 'projets affichés')} sur ${overview.rows.length}`;
  const excluded = overview.excluded.count > 0 ? ` ; ${plural(overview.excluded.count, 'projet clôturé ou archivé exclu', 'projets clôturés ou archivés exclus')} par le filtre` : '';
  return withUncounted({ title: 'Indicateurs du portefeuille', subtitle: `Situation au ${formatDateFr(overview.today)} — ${shown} (${scope})${excluded}`, tables, footer, orientation: 'landscape' }, overview.unreadable);
}
