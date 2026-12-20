/**
 * Tableau du portefeuille (UC-21 ; UI-14, constat C09) : la synthèse « priorités » d'abord — projet, avancement,
 * retards, blocages (éléments bloqués, décisions en attente, dépendances en conflit), prochain jalon — puis les
 * indicateurs détaillés (méthode, phase, décisions, risques, budget, dépendances, activité) dans le repli
 * « Détails par projet ». Recherche par nom ou code et filtres sur les indicateurs déjà retournés par
 * `portfolio.overview` : les données chargées sont réutilisées, aucune lecture ni calcul nouveau ; le nombre
 * affiché (« N projets affichés sur M ») et le périmètre des synthèses sont explicites. Chaque valeur ouvre le
 * projet source sur l'onglet pertinent ; « Non applicable » n'est jamais présenté comme 0.
 */
import { useEffect, useState, type ReactNode } from 'react';
import type { Indicator, PortfolioItemRef, PortfolioOverview, PortfolioProjectRow } from '../../../core/contracts/api/portfolio';
import { formatDateFr } from '../../../core/domain/dates';
import { searchFold } from '../../../core/domain/search-text';
import { paidOverrunAlertLabel } from '../../../core/finance/budget-export';
import { formatAmount } from '../../../core/finance/format';
import { Button, formatDateTime } from '../../components/ui';
import { NotApplicable, Rules, SourceLink, useOpenProject } from './shared';
import { plural } from '../../components/text';
import { ProgressChart } from './ProgressChart';
import { groupTotals, matchesGroups, NO_GROUP } from '../../../core/portfolio/programs';
// BAO-7, étape 3 (CH-259, ajout) : colonne « Météo » de « Détails par projet » (lecture et cellule : fichier de BAO-7).
import { PortfolioWeatherCell, usePortfolioWeather, type PortfolioWeatherData } from './PortfolioWeather';

const refsTitle = (items: PortfolioItemRef[]) => items.map((i) => `${i.ref} ${i.title}${i.date ? ` (${formatDateFr(i.date)})` : ''}`).join('\n');

function Cell<T>({ ind, render }: { ind: Indicator<T>; render: (v: T) => ReactNode }) {
  return <>{ind.applicable ? render(ind.value) : <NotApplicable reason={ind.reason} />}</>;
}

function CountLink({ row, k, one, many }: { row: PortfolioProjectRow; k: 'overdue' | 'blocked' | 'pendingDecisions'; one: string; many: string }) {
  return (
    <Cell
      ind={row[k]}
      render={(items) => (
        <SourceLink projectId={row.projectId} tab={row.tabs[k]} label={`${plural(items.length, one, many)} — ouvrir le projet ${row.name}`} title={items.length ? refsTitle(items) : undefined} testId={k}>
          <span className={items.length ? 'portfolio-alert' : 'portfolio-zero'}>{items.length}</span>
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
  { key: 'overdue', label: 'En retard', active: (r) => signalCount(r.overdue) > 0 },
  { key: 'blocked', label: 'Éléments bloqués', active: (r) => signalCount(r.blocked) > 0 },
  { key: 'pendingDecisions', label: 'Décisions en attente', active: (r) => signalCount(r.pendingDecisions) > 0 },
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

/** Ligne de la synthèse : projet, avancement, retards, blocages, prochain jalon. */
function PriorityRow({ row }: { row: PortfolioProjectRow }) {
  const open = useOpenProject();
  const decisions = row.pendingDecisions.applicable ? row.pendingDecisions.value : [];
  return (
    <tr data-synthese={row.name}>
      <th scope="row">
        <button type="button" className="link-button" onClick={() => open(row.projectId, 'cockpit')}>
          {row.code ? `${row.code} — ` : ''}
          {row.name}
        </button>
        {row.status !== 'active' && <span className="portfolio-flag">{row.status === 'closed' ? 'Clôturé' : 'Archivé'}</span>}
      </th>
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
      <td className="portfolio-blocks">
        {/* Audit du 18/12/2026 (PAR-T12) : chaque signal de blocage est écrit en toutes lettres, l'un sous l'autre et aligné à
            gauche sous le titre « Blocages » : éléments bloqués, puis décisions en attente et dépendances en conflit. */}
        <BlockedLine row={row} />
        <div className="portfolio-sub">
          {decisions.length > 0 && (
            <SourceLink
              projectId={row.projectId}
              tab={row.tabs.pendingDecisions}
              label={`${plural(decisions.length, 'décision en attente', 'décisions en attente')} — ouvrir le projet ${row.name}`}
              title={refsTitle(decisions)}
              testId="decisions"
            >
              {plural(decisions.length, 'décision en attente', 'décisions en attente')}
            </SourceLink>
          )}
          {row.dependencyConflicts > 0 && (
            <SourceLink projectId={row.projectId} tab={row.tabs.dependencies} label={`${plural(row.dependencyConflicts, 'dépendance en conflit', 'dépendances en conflit')} — ouvrir les dépendances du projet ${row.name}`} testId="dependencies">
              ⚠ {plural(row.dependencyConflicts, 'dépendance en conflit', 'dépendances en conflit')}
            </SourceLink>
          )}
        </div>
      </td>
      <td>
        <Cell
          ind={row.nextMilestone}
          render={(m) =>
            m ? (
              <SourceLink projectId={row.projectId} tab={row.tabs.nextMilestone} label={`Prochain jalon : ${m.label}${m.date ? `, prévu le ${formatDateFr(m.date)}` : ''}${m.late ? ', date dépassée' : ''} — ouvrir le projet ${row.name}`} testId="milestone">
                {m.label}
                {m.date && <span className="muted small"> ({formatDateFr(m.date)})</span>}
                {m.late && <span className="portfolio-flag portfolio-flag-danger">Date dépassée</span>}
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

/**
 * Éléments bloqués d'une ligne de synthèse, en toutes lettres (« 2 éléments bloqués ») : le lien reste vers le projet. Rien à dire
 * quand il n'y en a pas mais qu'un autre signal suit (décision, dépendance) ; « Aucun » quand la ligne n'a aucun blocage.
 * Indicateur sans objet : « Sans objet », jamais 0.
 */
function BlockedLine({ row }: { row: PortfolioProjectRow }) {
  if (!row.blocked.applicable) return <NotApplicable reason={row.blocked.reason} />;
  const n = row.blocked.value.length;
  const others = signalCount(row.pendingDecisions) > 0 || row.dependencyConflicts > 0;
  if (n === 0 && others) return null;
  const text = n === 0 ? 'Aucun' : plural(n, 'élément bloqué', 'éléments bloqués');
  return (
    <SourceLink projectId={row.projectId} tab={row.tabs.blocked} label={`${n === 0 ? 'Aucun élément bloqué' : text} — ouvrir le projet ${row.name}`} title={n ? refsTitle(row.blocked.value) : undefined} testId="blocked">
      <span className={n ? 'portfolio-alert' : 'muted'}>{text}</span>
    </SourceLink>
  );
}

/* ------------------------------------------------------------------ Détails par projet (second niveau) */

function DetailRow({ row, weather }: { row: PortfolioProjectRow; weather: PortfolioWeatherData | undefined }) {
  const open = useOpenProject();
  const money = (n: number | null, c: string) => (n === null ? '—' : `${formatAmount(n)} ${c}`);
  return (
    <tr data-project={row.name}>
      <th scope="row">
        <button type="button" className="link-button" onClick={() => open(row.projectId, 'cockpit')}>
          {row.code ? `${row.code} — ` : ''}
          {row.name}
        </button>
        {row.status !== 'active' && <span className="portfolio-flag">{row.status === 'closed' ? 'Clôturé' : 'Archivé'}</span>}
      </th>
      <PortfolioWeatherCell projectId={row.projectId} projectName={row.name} data={weather} />
      <td className="small">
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
              <SourceLink projectId={row.projectId} tab={row.tabs.nextMilestone} label={`Prochain jalon : ${m.label}${m.date ? `, prévu le ${formatDateFr(m.date)}` : ''}${m.late ? ', date dépassée' : ''} — ouvrir le projet ${row.name}`} testId="milestone">
                {m.label}
                {m.date && <span className="muted small"> ({formatDateFr(m.date)})</span>}
                {m.late && <span className="portfolio-flag portfolio-flag-danger">Date dépassée</span>}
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
        <CountLink row={row} k="pendingDecisions" one="décision attendue" many="décisions attendues" />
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
              title={r.items.length ? refsTitle(r.items) : undefined}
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
                label={`Budget prévu ${money(b.planned, b.currency)}, commandé ${money(b.committed, b.currency)}, payé ${money(b.actual, b.currency)}${b.partialRead ? ' (lignes que vous lisez)' : ''}${b.overrun ? ', dépassement' : ''}${mark ? `, ${mark.toLowerCase()}` : ''} — ouvrir le budget du projet ${row.name}`}
                title={b.alerts.join('\n') || undefined}
                testId="budget"
              >
                <span className="portfolio-budget small">
                  <span>Prévu {money(b.planned, b.currency)}</span>
                  <span>Commandé {money(b.committed, b.currency)}</span>
                  <span>Payé {money(b.actual, b.currency)}</span>
                </span>
                {/* EQUIPE-DROITS étape 2 (n° 24) : lecteur partiel — montants et marques de ses seules lignes, dits tels. */}
                {b.partialRead && <span className="muted small">Lignes que vous lisez</span>}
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
          {row.dependencyConflicts ? <span className="portfolio-alert">⚠ {row.dependencyConflicts}</span> : '0'}
        </SourceLink>
      </td>
      <td className="small">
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
 * les éditions diffusées des points n'ont pas été lues (module des points absent, droit refusé, vérification en échec) ; rien n'est
 * alors retiré de l'avancement. Ces phrases commencent par `EDITIONS_NOTE_PREFIX` (même début que les phrases du service, figé par
 * l'essai d'intégration) : l'écran les montre sous les synthèses, hors du repli « Règles de calcul ». Aucune règle de droit à l'écran.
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
  const open = useOpenProject();
  const [query, setQuery] = useState(initialQuery);
  const [filters, setFilters] = useState<ReadonlySet<PriorityFilter>>(() => new Set(initialFilters));
  // Audit du 2026-12-11 (FUN-03) : filtre par programme et par direction (clés de `groupOf` ; `undefined` = tous).
  const [program, setProgram] = useState<string | undefined>(undefined);
  const [direction, setDirection] = useState<string | undefined>(undefined);
  const programChoices = groupTotals(data.rows, 'program');
  const directionChoices = groupTotals(data.rows, 'direction');
  const shown = filterProjects(data.rows, query, filters).filter((r) => matchesGroups(r, { program, direction }));
  // BAO-16 (ajout) : la page lit les projets affichés par ce rappel ; la clé ne change que si la liste change.
  const shownKey = shown.map((r) => r.projectId).join(',');
  useEffect(() => {
    onShownChange?.(shownKey ? shownKey.split(',') : []);
  }, [shownKey, onShownChange]);
  // BAO-7, étape 3 (CH-259, ajout) : météo des projets affichés, lue par `call`.
  const weather = usePortfolioWeather(shown.map((r) => r.projectId));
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
      <div className="view-toolbar" role="group" aria-label="Recherche et filtres du portefeuille">
        <label className="sr-only" htmlFor="portfolio-search">
          Rechercher un projet par nom ou code
        </label>
        <input id="portfolio-search" type="search" placeholder="Rechercher un projet (nom ou code)" value={query} onChange={(e) => setQuery(e.target.value)} />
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
            <label key={f.key} className="portfolio-filter">
              <input type="checkbox" checked={filters.has(f.key)} onChange={() => toggle(f.key)} data-filter={f.key} />
              {/* Audit du 18/12/2026 (PAR-T12) : le compteur dit des projets (« 1 projet »), pour ne pas le confondre avec le nombre
                  de dépendances ou d'éléments écrit sur les lignes. */}
              {f.label} <span className="muted">({plural(data.rows.filter(f.active).length, 'projet', 'projets')})</span>
            </label>
          ))}
        </fieldset>
        )}
        {filtering && (
          <Button size="sm" variant="ghost" onClick={reset}>
            Réinitialiser
          </Button>
        )}
        <span className="muted small" role="status" data-portfolio="compteur">
          {filtering ? `${plural(shown.length, 'projet affiché', 'projets affichés')} sur ${data.rows.length}` : plural(shown.length, 'projet', 'projets')}
        </span>
      </div>
      <ProgressChart rows={shown} all={data.rows} />
      <section aria-labelledby="portfolio-priorites-title">
        <h2 id="portfolio-priorites-title">Priorités par projet</h2>
        {/* Audit du 18/12/2026 (PAR-T12) : « jalon » est le mot de toute l'application (tableau de bord du projet, Gantt) ; il est dit en une phrase. */}
        <p className="muted small" data-portfolio="jalon-explique">
          Un jalon est une date clé du projet : une étape à valider ou une livraison. La colonne « Prochain jalon » montre le plus proche.
        </p>
        {data.rows.length === 0 ? (
          <p className="muted">Aucun projet retenu par le filtre.</p>
        ) : shown.length === 0 ? (
          <p className="muted">Aucun projet ne correspond à la recherche ou aux filtres.</p>
        ) : (
          <div className="table-wrap">
            <table className="table portfolio-table portfolio-synthese" data-portfolio="priorites">
              <caption className="sr-only">Priorités par projet : avancement, retards, blocages et prochain jalon</caption>
              <thead>
                <tr>
                  <th scope="col">Projet</th>
                  <th scope="col">Avancement</th>
                  <th scope="col" className="portfolio-num">
                    En retard
                  </th>
                  <th scope="col">Blocages</th>
                  <th scope="col">Prochain jalon</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <PriorityRow key={r.projectId} row={r} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {shown.length > 0 && (
        <details className="portfolio-details-panel">
          <summary>Détails par projet — méthode, étape, décisions, risques, budget, dépendances, activité</summary>
          <p className="muted small">Les mêmes projets que la synthèse ci-dessus : la recherche et les filtres s’y appliquent aussi.</p>
          <div className="table-wrap">
            <table className="table portfolio-table" data-portfolio="projets">
              <caption className="sr-only">Indicateurs détaillés par projet</caption>
              <thead>
                <tr>
                  <th scope="col">Projet</th>
                  <th scope="col">Météo</th>
                  <th scope="col">Méthode</th>
                  <th scope="col">Étape</th>
                  <th scope="col">Prochain jalon</th>
                  <th scope="col">Avancement</th>
                  <th scope="col" className="portfolio-num">
                    En retard
                  </th>
                  <th scope="col" className="portfolio-num">
                    Bloqués
                  </th>
                  <th scope="col" className="portfolio-num">
                    Décisions attendues
                  </th>
                  <th scope="col">Risques</th>
                  <th scope="col">Budget</th>
                  <th scope="col" className="portfolio-num">
                    Dépendances en conflit
                  </th>
                  <th scope="col">Dernière activité</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <DetailRow key={r.projectId} row={r} weather={weather} />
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
          Recalculées par le noyau sur les {plural(data.rows.length, 'projet retenu', 'projets retenus')} par le filtre du portefeuille (
          {data.includeClosed ? 'actifs, clôturés et archivés' : 'actifs'}) ; la recherche et les filtres d’affichage ne modifient pas ces valeurs.
        </p>
        <div className="portfolio-totals">
          {data.totals.map((t) => (
            <div key={t.key} className="portfolio-total" data-total={t.key}>
              <h3>{t.label}</h3>
              <p className="portfolio-total-value">{t.value}</p>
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
                      {i > 0 && ', '}
                      <button type="button" className="link-button" onClick={() => open(id, 'cockpit')}>
                        {nameOf(id)}
                      </button>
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
