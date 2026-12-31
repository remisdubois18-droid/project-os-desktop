/**
 * Tableau du portefeuille (UC-21 ; UI-14, constat C09) : la synthèse « priorités » d'abord — projet, avancement,
 * retards, blocages (éléments bloqués, décisions en attente, dépendances en conflit), prochain jalon — puis les
 * indicateurs détaillés (méthode, phase, décisions, risques, budget, dépendances, activité) dans le repli
 * « Détails par projet ». Recherche par nom ou code et filtres sur les indicateurs déjà retournés par
 * `portfolio.overview` : les données chargées sont réutilisées, aucune lecture ni calcul nouveau ; le nombre
 * affiché (« N projets affichés sur M ») et le périmètre des synthèses sont explicites. Chaque valeur ouvre le
 * projet source sur l'onglet pertinent ; « Non applicable » n'est jamais présenté comme 0.
 */
import { Fragment, useEffect, useMemo, useState, type MouseEvent, type ReactNode } from 'react';
import type { Indicator, PortfolioItemRef, PortfolioOverview, PortfolioProjectRow } from '../../../core/contracts/api/portfolio';
import { formatDateFr } from '../../../core/domain/dates';
import { searchFold } from '../../../core/domain/search-text';
import { paidOverrunAlertLabel } from '../../../core/finance/budget-export';
import { qualifiedRef } from '../../../core/domain/qualified-ref';
import { formatMoney } from '../../../core/finance/format';
import { ListFilters } from '../../components/ListFilters';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { useRowMenu } from '../../components/RowMenu';
import { Button, EmptyState, formatDateTime } from '../../components/ui';
import { useCreateProject } from '../projects/use-create-project';
import { detailSorts, projectEntries, SYNTHESIS_SORTS } from './project-lines';
import { NotApplicable, ProjectName, Rules, SourceLink, useOpenProject } from './shared';
import { plural } from '../../components/text';
import { FoldAlerts } from '../../components/fold-alerts';
import { anyProgress, ProgressChart } from './ProgressChart';
import { ProgressBar } from '../../components/progress-bar';
import './portfolio-frise.css';
import { groupTotals, matchesGroups, NO_GROUP } from '../../../core/portfolio/programs';
// BAO-7, étape 3 (CH-259, ajout) : colonne « Météo » de « Détails par projet » (lecture et cellule : fichier de BAO-7).
import { PortfolioWeatherCell, usePortfolioWeather, weatherAlertsOf, type PortfolioWeatherData } from './PortfolioWeather';
import { Sign } from '../../components/icons';

const refsTitle = (row: PortfolioProjectRow, items: PortfolioItemRef[]) => items.map((i) => `${qualifiedRef(row, i.ref)} ${i.title}${i.date ? ` (${formatDateFr(i.date)})` : ''}`).join('\n');

function Cell<T>({ ind, render }: { ind: Indicator<T>; render: (v: T) => ReactNode }) {
  return <>{ind.applicable ? render(ind.value) : <NotApplicable reason={ind.reason} />}</>;
}

function CountLink({ row, k, one, many }: { row: PortfolioProjectRow; k: 'overdue' | 'blocked' | 'pendingDecisions'; one: string; many: string }) {
  return (
    <Cell
      ind={row[k]}
      render={(items) => (
        <SourceLink projectId={row.projectId} tab={row.tabs[k]} label={`${plural(items.length, one, many)} — ouvrir le projet ${row.name}`} title={items.length ? refsTitle(row, items) : undefined} testId={k}>
          <span className={`portfolio-count ${!items.length ? 'is-none' : k === 'overdue' ? 'is-late' : k === 'blocked' ? 'is-blocked' : ''}`}>
            {items.length > 0 && k === 'blocked' && <Sign kind="blocked" />}
            {items.length}
          </span>
        </SourceLink>
      )}
    />
  );
}

/* ------------------------------------------------------------------ Synthèse « priorités » (UI-14) */

/** Signaux de la synthèse, tous lus sur les indicateurs déjà retournés par `portfolio.overview` — aucun calcul nouveau. */
export type PriorityFilter = 'overdue' | 'blocked' | 'pendingDecisions' | 'lateMilestone' | 'budgetOverrun' | 'dependencyConflicts';

export interface PriorityFilterDef {
  key: PriorityFilter;
  label: string;
  /** Vrai quand le signal est présent sur la ligne (indicateur applicable et non vide). */
  active: (row: PortfolioProjectRow) => boolean;
}

const signalCount = (ind: Indicator<unknown[]>): number => (ind.applicable ? ind.value.length : 0);

export const PRIORITY_FILTERS: readonly PriorityFilterDef[] = [
  // Un blocage passe avant un retard (D-513).
  { key: 'blocked', label: 'Éléments bloqués', active: (r) => signalCount(r.blocked) > 0 },
  { key: 'overdue', label: 'En retard', active: (r) => signalCount(r.overdue) > 0 },
  { key: 'pendingDecisions', label: 'Décisions à prendre', active: (r) => signalCount(r.pendingDecisions) > 0 },
  { key: 'lateMilestone', label: 'Jalon dépassé', active: (r) => r.nextMilestone.applicable && r.nextMilestone.value?.late === true },
  { key: 'budgetOverrun', label: 'Dépassement de budget', active: (r) => r.budget.applicable && r.budget.value.overrun },
  { key: 'dependencyConflicts', label: 'Dépendances en conflit', active: (r) => r.dependencyConflicts > 0 },
];

/**
 * Recherche par nom ou code de projet, puis filtres de la synthèse : sélection non destructive sur les lignes
 * déjà retournées. Comparaison sans casse ni accents (`searchFold`, comme la recherche globale et la liste de « Mon travail ») ;
 * un critère inconnu est ignoré, jamais destructeur.
 */
export function filterProjects(rows: readonly PortfolioProjectRow[], query: string, filters: ReadonlySet<PriorityFilter>): PortfolioProjectRow[] {
  const q = searchFold(query.trim());
  const wanted = PRIORITY_FILTERS.filter((f) => filters.has(f.key));
  return rows.filter((r) => (!q || searchFold(`${r.name} ${r.code ?? ''}`).includes(q)) && wanted.every((f) => f.active(r)));
}

/** Filtres proposés : un signal présent sur au moins un projet, ou déjà coché (pour pouvoir le décocher). */
export function offeredPriorityFilters(rows: readonly PortfolioProjectRow[], filters: ReadonlySet<PriorityFilter>): PriorityFilterDef[] {
  return PRIORITY_FILTERS.filter((f) => filters.has(f.key) || rows.some(f.active));
}

/** Projets par gravité (D-516) : blocages, puis retards ; à égalité, l'ordre reçu. La liste passée n'est pas modifiée. */
export function bySeverity(rows: readonly PortfolioProjectRow[]): PortfolioProjectRow[] {
  return [...rows].sort((a, b) => signalCount(b.blocked) - signalCount(a.blocked) || signalCount(b.overdue) - signalCount(a.overdue));
}

/** Ligne de la synthèse : projet et étape, avancement, blocages, retards, prochain jalon. */
function PriorityRow({ row, onMenu }: { row: PortfolioProjectRow; onMenu: (e: MouseEvent<HTMLElement>) => void }) {
  const open = useOpenProject();
  const decisions = row.pendingDecisions.applicable ? row.pendingDecisions.value : [];
  return (
    <tr data-synthese={row.name} onContextMenu={onMenu}>
      <th scope="row">
        <button type="button" className="link-button" onClick={() => open(row.projectId, 'cockpit')}>
          <ProjectName code={row.code} name={row.name} />
        </button>
        {row.phase.applicable && <span className="portfolio-code">Étape : {row.phase.value.label}</span>}
        {row.status !== 'active' && <span className="portfolio-flag">{row.status === 'closed' ? 'Clôturé' : 'Archivé'}</span>}
      </th>
      <td className="portfolio-progress">
        <Cell
          ind={row.progress}
          render={(p) => (
            <SourceLink
              projectId={row.projectId}
              tab={row.tabs.progress}
              label={`Avancement ${p.ratio === null ? 'sans objet de travail' : `${Math.round(p.ratio * 100)} %`} — ouvrir le tableau de bord du projet ${row.name}`}
              title={p.byType.map((t) => `${t.label} : ${t.done} / ${t.counted}`).join('\n') || 'Aucun objet de travail'}
              testId="progress"
            >
              {p.ratio === null ? '—' : `${Math.round(p.ratio * 100)} %`}
              <span className="muted small"> ({p.done}/{p.counted})</span>
            </SourceLink>
          )}
        />
        {row.progress.applicable && row.progress.value.counted > 0 && <ProgressBar done={row.progress.value.done} counted={row.progress.value.counted} />}
      </td>
      <td className="portfolio-num">
        {/* UX-12 (D-641) : un « 0 » seul au-dessus de décisions à prendre faisait croire que rien n'attend. */}
        {signalCount(row.blocked) === 0 && row.blocked.applicable && (decisions.length > 0 || row.dependencyConflicts > 0) ? (
          <span className="sr-only">Aucun élément bloqué.</span>
        ) : (
          <CountLink row={row} k="blocked" one="élément bloqué" many="éléments bloqués" />
        )}
        {/* Autres signaux de blocage déjà retournés : décisions en attente et dépendances en conflit. */}
        <div className="portfolio-sub">
          {decisions.length > 0 && (
            <SourceLink
              projectId={row.projectId}
              tab={row.tabs.pendingDecisions}
              label={`${plural(decisions.length, 'décision à prendre', 'décisions à prendre')} — ouvrir le projet ${row.name}`}
              title={refsTitle(row, decisions)}
              testId="decisions"
            >
              {plural(decisions.length, 'décision à prendre', 'décisions à prendre')}
            </SourceLink>
          )}
          {row.dependencyConflicts > 0 && (
            <SourceLink projectId={row.projectId} tab={row.tabs.dependencies} label={`${plural(row.dependencyConflicts, 'dépendance en conflit', 'dépendances en conflit')} — ouvrir les dépendances du projet ${row.name}`} testId="dependencies">
              <Sign kind="warning" /> {plural(row.dependencyConflicts, 'dépendance en conflit', 'dépendances en conflit')}
            </SourceLink>
          )}
        </div>
      </td>
      <td className="portfolio-num">
        <CountLink row={row} k="overdue" one="élément en retard" many="éléments en retard" />
      </td>
      <td>
        <Cell
          ind={row.nextMilestone}
          render={(m) =>
            m ? (
              <SourceLink projectId={row.projectId} tab={row.tabs.nextMilestone} label={`${m.label} (${m.date ? formatDateFr(m.date) : 'sans date'})${m.late ? ' Date dépassée' : ''} — prochain jalon, ouvrir le projet ${row.name}`} testId="milestone">
                {m.label}
                <span className="muted small"> ({m.date ? formatDateFr(m.date) : 'sans date'})</span>
                {m.late && <span className="portfolio-flag portfolio-flag-warning">Date dépassée</span>}
              </SourceLink>
            ) : (
              <span className="muted">Aucun</span>
            )
          }
        />
      </td>
    </tr>
  );
}

/* ------------------------------------------------------------------ Détails par projet (second niveau) */

function DetailRow({ row, weather, onMenu }: { row: PortfolioProjectRow; onMenu: (e: MouseEvent<HTMLElement>) => void; weather: PortfolioWeatherData | undefined }) {
  const open = useOpenProject();
  const money = (n: number | null, c: string) => (n === null ? '—' : `${formatMoney(n)} ${c}`);
  return (
    <tr data-project={row.name} onContextMenu={onMenu}>
      <th scope="row">
        <button type="button" className="link-button" onClick={() => open(row.projectId, 'cockpit')}>
          <ProjectName code={row.code} name={row.name} />
        </button>
        {row.status !== 'active' && <span className="portfolio-flag">{row.status === 'closed' ? 'Clôturé' : 'Archivé'}</span>}
      </th>
      <PortfolioWeatherCell projectId={row.projectId} projectName={row.name} data={weather} />
      <td className="small portfolio-method">
        {row.methodName} <span className="muted">v{row.methodVersion}</span>
      </td>
      <td>
        <Cell
          ind={row.phase}
          render={(p) => (
            <SourceLink projectId={row.projectId} tab={row.tabs.phase} label={`Étape : ${p.label} — ouvrir les étapes du projet ${row.name}`} testId="phase">
              {p.label}
              {p.position !== null && <span className="muted small"> ({p.position}/{p.count})</span>}
            </SourceLink>
          )}
        />
      </td>
      <td>
        <Cell
          ind={row.nextMilestone}
          render={(m) =>
            m ? (
              <SourceLink projectId={row.projectId} tab={row.tabs.nextMilestone} label={`${m.label} (${m.date ? formatDateFr(m.date) : 'sans date'})${m.late ? ' Date dépassée' : ''} — prochain jalon, ouvrir le projet ${row.name}`} testId="milestone">
                {m.label}
                <span className="muted small"> ({m.date ? formatDateFr(m.date) : 'sans date'})</span>
                {m.late && <span className="portfolio-flag portfolio-flag-warning">Date dépassée</span>}
              </SourceLink>
            ) : (
              <span className="muted">Aucun</span>
            )
          }
        />
      </td>
      <td>
        <Cell
          ind={row.progress}
          render={(p) => (
            <SourceLink
              projectId={row.projectId}
              tab={row.tabs.progress}
              label={`Avancement ${p.ratio === null ? 'sans objet de travail' : `${Math.round(p.ratio * 100)} %`} — ouvrir le tableau de bord du projet ${row.name}`}
              title={p.byType.map((t) => `${t.label} : ${t.done} / ${t.counted}`).join('\n') || 'Aucun objet de travail'}
              testId="progress"
            >
              {p.ratio === null ? '—' : `${Math.round(p.ratio * 100)} %`}
              <span className="muted small"> ({p.done}/{p.counted})</span>
            </SourceLink>
          )}
        />
      </td>
      <td className="portfolio-num">
        <CountLink row={row} k="overdue" one="élément en retard" many="éléments en retard" />
      </td>
      <td className="portfolio-num">
        <CountLink row={row} k="blocked" one="élément bloqué" many="éléments bloqués" />
      </td>
      <td className="portfolio-num">
        <CountLink row={row} k="pendingDecisions" one="décision à prendre" many="décisions à prendre" />
      </td>
      <td>
        <Cell
          ind={row.risks}
          render={(r) => (
            <SourceLink
              projectId={row.projectId}
              tab={row.tabs.risks}
              // D-336 (WCAG 2.5.3) : le nom lu reprend mot pour mot le texte affiché, puis dit où mène le lien.
              label={`${r.highest ? `${r.highest.label} × ${r.highest.count}` : 'Aucun coté'} · ${plural(r.open, 'ouvert', 'ouverts')} — niveau de risque le plus élevé et risques ouverts ; ouvrir les risques du projet ${row.name}`}
              title={r.items.length ? refsTitle(row, r.items) : undefined}
              testId="risks"
            >
              {r.highest ? (
                <span className="portfolio-level">
                  {r.highest.color && <span className="portfolio-dot" style={{ background: r.highest.color }} aria-hidden="true" />}
                  {r.highest.label} × {r.highest.count}
                </span>
              ) : (
                <span className="muted">Aucun coté</span>
              )}
              <span className="muted small"> · {plural(r.open, 'ouvert', 'ouverts')}</span>
            </SourceLink>
          )}
        />
      </td>
      <td>
        <Cell
          ind={row.budget}
          render={(b) => {
            const mark = paidOverrunAlertLabel(b.paidOverrunKind ?? undefined);
            return (
              <SourceLink
                projectId={row.projectId}
                tab={row.tabs.budget}
                label={`Budget prévu ${money(b.planned, b.currency)}, commandé ${money(b.committed, b.currency)}, payé ${money(b.actual, b.currency)}${b.overrun ? ', dépassement' : ''}${mark ? `, ${mark.toLowerCase()}` : ''} — ouvrir le budget du projet ${row.name}`}
                title={b.alerts.join('\n') || undefined}
                testId="budget"
              >
                <span className="portfolio-budget small">
                  <span>Prévu {money(b.planned, b.currency)}</span>
                  <span>Commandé {money(b.committed, b.currency)}</span>
                  <span>Payé {money(b.actual, b.currency)}</span>
                </span>
                {b.overrun && <span className="portfolio-flag portfolio-flag-danger">Dépassement</span>}
                {/* CH-169 (D-271, réponse 21) : marque des deux sortes, d'après `paidOverrunKind` seulement — jamais d'après le texte ni le nombre des alertes. */}
                {mark && <span className="portfolio-flag portfolio-flag-warning">{mark}</span>}
              </SourceLink>
            );
          }}
        />
      </td>
      <td className="portfolio-num">
        <SourceLink projectId={row.projectId} tab={row.tabs.dependencies} label={`${plural(row.dependencyConflicts, 'dépendance en conflit', 'dépendances en conflit')} — ouvrir les dépendances du projet ${row.name}`} testId="dependencies">
          {row.dependencyConflicts ? <span className="portfolio-alert"><Sign kind="warning" /> {row.dependencyConflicts}</span> : row.status === 'active' ? '0' : 'Sans objet'}
        </SourceLink>
      </td>
      <td className="small portfolio-activity">
        {row.lastActivity ? (
          <SourceLink projectId={row.projectId} tab={row.tabs.lastActivity} label={`Dernière activité : ${formatDateTime(row.lastActivity.at)} · ${row.lastActivity.summary} — ouvrir l’historique du projet ${row.name}`} testId="activity">
            {formatDateTime(row.lastActivity.at)}
            <span className="muted"> · {row.lastActivity.summary}</span>
          </SourceLink>
        ) : (
          <span className="muted">—</span>
        )}
      </td>
    </tr>
  );
}

/* ------------------------------------------------------------------ Éditions des points non lues (tranche suites-libelles) */

/**
 * Suite de l3-5c (mandat D-288, tranche suites-libelles, relance 1 R5 ; D-291 Q26) : le service du portefeuille dit dans `rules` quand
 * les éditions diffusées des points n'ont pas été lues (module des points absent, vérification en échec) ; rien n'est
 * alors retiré de l'avancement. Ces phrases commencent par `EDITIONS_NOTE_PREFIX` (même début que les phrases du service, figé par
 * l'essai d'intégration) : l'écran les montre sous les synthèses, hors du repli « Règles de calcul ».
 */
export const EDITIONS_NOTE_PREFIX = 'Les éditions diffusées des points ';

export function editionNotesOf(rules: readonly string[]): { notes: string[]; others: string[] } {
  return { notes: rules.filter((r) => r.startsWith(EDITIONS_NOTE_PREFIX)), others: rules.filter((r) => !r.startsWith(EDITIONS_NOTE_PREFIX)) };
}

export function IndicatorsPanel({
  data,
  initialQuery = '',
  initialFilters = [],
  onShownChange,
}: {
  data: PortfolioOverview;
  /** BAO-16 (ajout) : identifiants des projets affichés (recherche et filtres appliqués), pour l'export du portefeuille. */
  onShownChange?: (projectIds: string[]) => void;
  /** Valeurs initiales des filtres d'affichage (recherche vide, aucun critère par défaut) — pour les tests. */
  initialQuery?: string;
  initialFilters?: readonly PriorityFilter[];
}) {
  const create = useCreateProject();
  const open = useOpenProject();
  const [query, setQuery] = useState(initialQuery);
  const [filters, setFilters] = useState<ReadonlySet<PriorityFilter>>(() => new Set(initialFilters));
  // Audit du 2026-12-11 (FUN-03) : filtre par programme et par direction (clés de `groupOf` ; `undefined` = tous).
  const [program, setProgram] = useState<string | undefined>(undefined);
  const [direction, setDirection] = useState<string | undefined>(undefined);
  const programChoices = groupTotals(data.rows, 'program');
  const directionChoices = groupTotals(data.rows, 'direction');
  const shown = bySeverity(filterProjects(data.rows, query, filters).filter((r) => matchesGroups(r, { program, direction })));
  // BAO-16 (ajout) : la page lit les projets affichés par ce rappel ; la clé ne change que si la liste change.
  const priorities = useTableSort('portfolio-priorities', shown, SYNTHESIS_SORTS);
  const shownKey = priorities.rows.map((r) => r.projectId).join(',');
  useEffect(() => {
    onShownChange?.(shownKey ? shownKey.split(',') : []);
  }, [shownKey, onShownChange]);
  // BAO-7, étape 3 (CH-259, ajout) : météo des projets affichés, lue par `call`.
  const weather = usePortfolioWeather(shown.map((r) => r.projectId));
  const detailColumns = useMemo(() => detailSorts(weather), [weather]);
  const details = useTableSort('portfolio-details', shown, detailColumns);
  const menu = useRowMenu();
  const menuOf = (r: PortfolioProjectRow) => menu.on(r.name, () => projectEntries(r, open));
  const weatherAlerts = weatherAlertsOf(shown.map((r) => r.projectId), weather);
  const filtering = query.trim() !== '' || filters.size > 0 || program !== undefined || direction !== undefined;
  const nameOf = (id: string) => data.rows.find((r) => r.projectId === id)?.name ?? id;
  const editionNotes = editionNotesOf(data.rules);
  const offeredFilters = offeredPriorityFilters(data.rows, filters);
  const toggle = (key: PriorityFilter) =>
    setFilters((s) => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const reset = () => {
    setQuery('');
    setFilters(new Set());
    setProgram(undefined);
    setDirection(undefined);
  };

  return (
    <div className="portfolio-panel">
      {create.dialog}
      {menu.menu}
      <div className="view-toolbar" role="group" aria-label="Recherche et filtres du portefeuille">
        <label className="sr-only" htmlFor="portfolio-search">
          Rechercher un projet par nom ou code
        </label>
        <input id="portfolio-search" type="search" placeholder="Rechercher un projet (nom ou code)" value={query} onChange={(e) => setQuery(e.target.value)} />
        <ListFilters active={filters.size + (program === undefined ? 0 : 1) + (direction === undefined ? 0 : 1)}>
          {(programChoices.some((g) => g.key !== NO_GROUP) || directionChoices.some((g) => g.key !== NO_GROUP)) && (
            <>
              <label className="sr-only" htmlFor="portfolio-program">
                Programme
              </label>
              <select id="portfolio-program" value={program ?? '*'} onChange={(e) => setProgram(e.target.value === '*' ? undefined : e.target.value)}>
                <option value="*">Tous les programmes</option>
                {programChoices.map((g) => (
                  <option key={g.key || '—'} value={g.key}>
                    {g.label} ({g.projectIds.length})
                  </option>
                ))}
              </select>
              <label className="sr-only" htmlFor="portfolio-direction">
                Direction
              </label>
              <select id="portfolio-direction" value={direction ?? '*'} onChange={(e) => setDirection(e.target.value === '*' ? undefined : e.target.value)}>
                <option value="*">Toutes les directions</option>
                {directionChoices.map((g) => (
                  <option key={g.key || '—'} value={g.key}>
                    {g.label} ({g.projectIds.length})
                  </option>
                ))}
              </select>
            </>
          )}
          {/* Audit de simplicité (S4, D-447) : seuls les signaux présents sur au moins un projet (ou déjà cochés) sont proposés. */}
          {offeredFilters.length > 0 && (
          <fieldset className="portfolio-filters">
            <legend className="sr-only">Filtrer par indicateur</legend>
            {offeredFilters.map((f) => (
              <label key={f.key} className="portfolio-filter" data-tone={f.key === 'blocked' ? 'blocked' : f.key === 'overdue' ? 'late' : undefined}>
                <input type="checkbox" checked={filters.has(f.key)} onChange={() => toggle(f.key)} data-filter={f.key} />
                {f.key === 'blocked' && <Sign kind="blocked" />}
                {f.key === 'overdue' && <Sign kind="late" />}
                {f.label} <span className="muted">({data.rows.filter(f.active).length})</span>
              </label>
            ))}
          </fieldset>
          )}
        </ListFilters>
        {filtering && (
          <Button size="sm" variant="ghost" onClick={reset}>
            Tout montrer
          </Button>
        )}
        <span className="muted small" role="status" data-portfolio="compteur">
          {filtering ? `${plural(shown.length, 'projet affiché', 'projets affichés')} sur ${data.rows.length}` : plural(shown.length, 'projet', 'projets')}
        </span>
      </div>
      <section aria-labelledby="portfolio-priorites-title">
        <h2 id="portfolio-priorites-title" className="sr-only">Priorités par projet</h2>
        {data.rows.length === 0 ? (
          <EmptyState title="Aucun projet pour l’instant" action={create.button}>
            Dès qu’un projet existe, cette page montre ses retards, ses blocages et son prochain jalon.
          </EmptyState>
        ) : shown.length === 0 ? (
          <p className="muted">Aucun projet ne correspond à la recherche ou aux filtres.</p>
        ) : (
          <div className="table-wrap">
            <table className="table portfolio-table portfolio-synthese" data-portfolio="priorites">
              <caption className="sr-only">Priorités par projet : avancement, retards, blocages et prochain jalon</caption>
              <thead>
                <tr>
                  <SortTh by={priorities} id="project">Projet</SortTh>
                  <SortTh by={priorities} id="progress">Avancement</SortTh>
                  <SortTh by={priorities} id="blocked" className="portfolio-num">Blocages</SortTh>
                  <SortTh by={priorities} id="overdue" className="portfolio-num">En retard</SortTh>
                  <SortTh by={priorities} id="milestone">Prochain jalon</SortTh>
                </tr>
              </thead>
              <tbody>
                {priorities.rows.map((r) => (
                  <PriorityRow key={r.projectId} row={r} onMenu={menuOf(r)} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {/* D-516 : le tableau dessine déjà l'avancement ; le graphique, qui compare les projets, s'ouvre à la demande. */}
      {shown.length > 0 && anyProgress(data.rows) && (
        <details className="portfolio-details-panel">
          <summary>Avancement par projet, en graphique</summary>
          <ProgressChart rows={shown} all={data.rows} />
        </details>
      )}
      {shown.length > 0 && (
        <details className="portfolio-details-panel">
          <summary>
            Détails par projet<span className="portfolio-details-what"> — météo et date du dernier point, méthode, étape, décisions, risques, budget, dépendances, activité</span>
            {/* V-19 (NOV-13) : la météo n'est que dans ce tableau ; les projets concernés se comptent sans l'ouvrir. */}
            <FoldAlerts count={weatherAlerts.count} danger={weatherAlerts.danger} one="projet à surveiller ou en difficulté" many="projets à surveiller ou en difficulté" />
          </summary>
          <p className="muted small">Les mêmes projets que la synthèse ci-dessus : la recherche et les filtres s’y appliquent aussi.</p>
          <div className="table-wrap">
            <table className="table portfolio-table portfolio-detail" data-portfolio="projets">
              <caption className="sr-only">Indicateurs détaillés par projet</caption>
              <thead>
                <tr>
                  <SortTh by={details} id="project">Projet</SortTh>
                  <SortTh by={details} id="weather">Météo</SortTh>
                  <SortTh by={details} id="method">Méthode</SortTh>
                  <SortTh by={details} id="phase">Étape</SortTh>
                  <SortTh by={details} id="milestone">Prochain jalon</SortTh>
                  <SortTh by={details} id="progress">Avancement</SortTh>
                  <SortTh by={details} id="overdue" className="portfolio-num">En retard</SortTh>
                  <SortTh by={details} id="blocked" className="portfolio-num">Bloqués</SortTh>
                  <SortTh by={details} id="decisions">Décisions à prendre</SortTh>
                  <SortTh by={details} id="risks">Risques</SortTh>
                  <SortTh by={details} id="budget">Budget</SortTh>
                  <SortTh by={details} id="conflicts">Dépendances en conflit</SortTh>
                  <SortTh by={details} id="activity">Dernière activité</SortTh>
                </tr>
              </thead>
              <tbody>
                {details.rows.map((r) => (
                  <DetailRow key={r.projectId} row={r} onMenu={menuOf(r)} weather={weather} />
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
      <details className="portfolio-details-panel portfolio-totals-panel" aria-labelledby="portfolio-totals-title">
        <summary>
          <h2 id="portfolio-totals-title">Synthèses du portefeuille</h2>
        </summary>
        <p className="muted small" data-portfolio="totaux-perimetre">
          Calculées sur les {plural(data.rows.length, 'projet retenu', 'projets retenus')} par le filtre du portefeuille (
          {data.includeClosed ? 'actifs, clôturés et archivés' : 'actifs'}). La recherche et les filtres d’affichage ne changent pas ces valeurs.
        </p>
        <div className="portfolio-totals">
          {data.totals.map((t) => (
            <div key={t.key} className="portfolio-total" data-total={t.key}>
              <h3>{t.label}</h3>
              <p className={`portfolio-total-value${t.value.includes(' · ') ? ' is-several' : ''}`}>
                {/* Un montant et son symbole restent sur la même ligne. */}
                {t.value.split(' · ').map((part, i) => (
                  <Fragment key={part}>
                    {i > 0 && ' · '}
                    <span className="portfolio-total-part">{part}</span>
                  </Fragment>
                ))}
              </p>
              {/* Projets exclus de la synthèse : toujours visibles, hors du repli (MC69-U-5, contrat `exclusion`). */}
              {t.exclusion && <p className="small portfolio-exclusion">{t.exclusion}</p>}
              {/* R6 (chantier U, constat 24) : la règle de calcul reste lisible, repliée sous la valeur. */}
              <details className="muted small portfolio-rule">
                <summary>Comment est-ce calculé ?</summary>
                {t.rule}
              </details>
              {t.key !== 'projects' && t.projectIds.length > 0 && (
                <p className="small portfolio-sources">
                  Projets :{' '}
                  {t.projectIds.map((id, i) => (
                    <span key={id}>
                      <button type="button" className="link-button" onClick={() => open(id, 'cockpit')}>
                        {nameOf(id)}
                      </button>
                      {i < t.projectIds.length - 1 && <span className="sr-only">, </span>}
                    </span>
                  ))}
                </p>
              )}
            </div>
          ))}
        </div>
        {editionNotes.notes.map((n) => (
          <p key={n} className="small" role="note" data-portfolio="editions-non-lues">
            {n}
          </p>
        ))}
      </details>
      {data.excluded.count > 0 && (
        <p className="muted small">
          {plural(data.excluded.count, 'projet clôturé ou archivé exclu', 'projets clôturés ou archivés exclus')} par le filtre.
        </p>
      )}
      <Rules rules={editionNotes.others} />
    </div>
  );
}
