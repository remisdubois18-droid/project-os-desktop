/**
 * Tableau de bord du projet (UC-15) : avancement, retards, blocages, prochaine action, décisions attendues,
 * prochaine réunion et prochain jalon, calculés à partir des données réelles (computeCockpit). Une méthode peut
 * composer son tableau de bord (UC-08, écart EC-13 : encarts choisis et ordonnés, listes de vues) ; sinon, disposition
 * par défaut.
 *
 * Mandat D-288, tranche l3-4 (L3.7-b, S31) : sous les quatre mesures de l'encart « Avancement », « Unité, date d'arrêté, exclusions et
 * sources » montre chaque mesure en indicateur de comité (`committeeIndicators`, la fonction unique du noyau, la même que la
 * photographie d'un point), sous le titre « Aujourd'hui » : le pilotage du jour, distinct de la photographie gardée par un point.
 *
 * Mandat D-288, tranche l3-5 (D-291 Q26) : les éditions diffusées des points qui ne portent aucun document attendu par la méthode sont
 * retirées de l'encart « Avancement » et des indicateurs (`editionsOutOfProgress`), et une phrase le dit ; encart masqué : ni
 * `report.list` ni `timesheets.summary` ne sont lus.
 */
import { FoldAlerts, FoldAlertsScope, useFoldTally } from '../../components/fold-alerts';
import { MoreHelp } from '../../components/MoreHelp';
import { createContext, Fragment, useContext, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { DashboardBuiltinCard, DashboardCardDef } from '../../../core/contracts/method';
import {
  computeCockpit,
  computeProgressMeasures,
  MEASURE_DISTINCT_TEXT,
  progressScopeText,
  progressTotal,
  viewCardEntries,
  type CockpitEntry,
  type ProgressMeasures,
  shownNextAction,
} from '../../../core/domain/cockpit';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { formatAmount } from '../../../core/finance/format';
import { BUILTIN_CARD_LABELS, DEFAULT_VIEW_CARD_LIMIT, MODULE_DASHBOARD_CARDS, projectDefaultDashboard } from '../../../core/domain/dashboard';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { hiddenIds } from '../../../core/domain/board-archive';
import { cardHasDoneBox } from '../../../core/domain/board-done';
import type { BoardMarks } from '../../../core/domain/work-due';
import { typesWithTrait } from '../../../core/domain/method-model';
import { joinReasons } from '../../../core/domain/text';
import { useQuery } from '../../api/hooks';
import { useCockpitMeetings } from '../../api/meeting-hours';
import { MeetingTime } from '../../components/MeetingTime';
import { LateWords } from '../../components/overdue';
import { useMoreRows } from '../../components/more-rows';
import { READ_LOADING, ReadFailed } from '../../components/query-state';
import './cockpit-detail.css';
import { FRISE_ROWS, FriseAxis, FriseList, friseRows, useFriseWindow } from './DashboardFrise';
import { Button, DashboardCard, formatDateTime } from '../../components/ui';
import { cockpitCards, projectTabs } from '../registry';
import { applyOverlay, composedCardIds, type AppliedOverlay } from '../../../core/ui/dashboard';
import { uiScopeSchema, type DashboardOverlay } from '../../../core/ui/layout';
import { usePrefs, type Preferences } from '../../shell/menu/usePreferences';
import { useToast } from '../../components/toast';
import type { ProjectContext } from '../types';
import { isCopy } from './copy-text';
import { scopeFor } from '../../../core/domain/view-start';
import { describeProjectEvent, PROPOSAL_SOURCE_LABELS, withFlowNames } from './history-text';
import { unreadableSentence } from './UnreadableItems';
import { plural } from '../../components/text';
import { committeeIndicators } from '../../../core/reports/report-values';
import { EDITIONS_UNREAD_TEXT, editionIdsOf, editionsExcludedText, editionsOutOfProgress } from '../../../core/reports/edition-progress';
import type { CommitteeIndicators } from '../../../core/contracts/api/reports';
import { call } from '../../api/client';
import { BoardSpreadSection } from './BoardSpreadSection';
import { DashboardExportButton } from '../../components/print/DashboardExportButton';
import { SmallWindowGroup } from '../../components/SmallWindowGroup';
import { PrintButton, PrintHeading } from '../../components/print/PrintButton';
import { projectWritable } from '../../../core/domain/project-writable';
import { isPortfolioEvent } from '../../../core/journal/station-events';

/** Identifiant de l'encart « Avancement » (composition et surcouche personnelle). */
const PROGRESS_CARD_ID = 'builtin:avancement';

function EntryLine({ e, ctx, dateLabel, late = false }: { e: CockpitEntry; ctx: ProjectContext; dateLabel?: string; /** Retard écrit au bout de la ligne : l'élément n'est pas répété sous « En retard ». */ late?: boolean }) {
  return (
    <li className={late ? 'cockpit-entry is-late' : 'cockpit-entry'} data-item-ref={e.ref}>
      <button type="button" className="link-button" onClick={() => ctx.openItem(e.id)}>
        <MeetingTime hours={e.hours} />
        <span className="ref">{e.ref}</span> {e.title}
      </button>
      <span className="small muted">
        {[e.stateLabel, e.assignee, e.date ? `${dateLabel ?? 'le'} ${formatDateFr(e.date)}` : null].filter(Boolean).join(' · ')}
      </span>
      {late && (
        <strong className="cockpit-entry-late">
          <LateWords due={e.date ?? undefined} who={e.assignee} />
        </strong>
      )}
    </li>
  );
}

function EntryList({ entries, ctx, empty, dateLabel, late = false, max = 6, lateIds, what = 'éléments' }: { /** Ce que la liste contient, dit par le bouton de la suite. */ what?: string; entries: CockpitEntry[]; ctx: ProjectContext; empty: string; dateLabel?: string; /** Toute la liste est en retard. */ late?: boolean; max?: number; lateIds?: ReadonlySet<string> }) {
  const { shown, more } = useMoreRows(entries, max, what);
  if (entries.length === 0) return <p className="muted small">{empty}</p>;
  return (
    <ul className="cockpit-list">
      {shown.map((e) => (
        <EntryLine key={e.id} e={e} ctx={ctx} late={late || lateIds?.has(e.id) === true} {...(dateLabel ? { dateLabel } : {})} />
      ))}
      {more}
    </ul>
  );
}

async function readMarks(projectId: string): Promise<BoardMarks> {
  const [{ done }, archive] = await Promise.all([call('board.getDone', { projectId }), call('board.getArchive', { projectId })]);
  return { done: new Set(done.map((r) => r.itemId)), archived: hiddenIds(archive.cards, archive.columns) };
}

/** Encart « liste d'une vue » d'un tableau de bord composé (EC-13) : éléments filtrés, total, lien vers la vue. */
export function ViewListCard({ card, index, ctx }: { card: Extract<DashboardCardDef, { kind: 'view' }>; index: number; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const view = def.views.find((v) => v.key === card.view);
  const limit = card.limit ?? DEFAULT_VIEW_CARD_LIMIT;
  const partial = isCopy(ctx.project);
  const today = toIsoDate(new Date());
  // Cartes sans statuts : leur fin et leur archive sont des repères du tableau, lus seulement si la vue en montre.
  const cards = !partial && !!view?.typeKeys.some((k) => cardHasDoneBox(def, k));
  const marks = useQuery(() => (cards ? readMarks(ctx.project.id) : Promise.resolve(null)), [ctx.project.id, cards], (n) => n.some((x) => x.projectId === ctx.project.id));
  const list = useMemo(
    () => viewCardEntries(def, view?.typeKeys ?? [], ctx.items, { categories: card.categories, limit, scope: view && { ...scopeFor(view, partial), today }, marks: marks.data }),
    [def, view, ctx.items, card.categories, limit, partial, today, marks.data],
  );
  if (!view) return null;
  if (cards && !marks.data)
    return (
      <DashboardCard title={card.label ?? view.label} testId={`vue-${index + 1}-${view.key}`}>
        {marks.error ? <ReadFailed what="les cartes terminées et archivées" error={marks.error} onRetry={marks.reload} /> : <p className="muted small">{READ_LOADING}</p>}
      </DashboardCard>
    );
  return (
    <DashboardCard title={card.label ?? view.label} count={list.total} testId={`vue-${index + 1}-${view.key}`}>
      <EntryList entries={list.entries} ctx={ctx} empty="Aucun élément concerné." max={limit} />
      {list.total > list.entries.length && <p className="small muted">… et {plural(list.total - list.entries.length, 'autre', 'autres')}</p>}
      <button type="button" className="link-button small" onClick={() => ctx.showView(view.key)}>
        Ouvrir la vue « {view.label} »
      </button>
    </DashboardCard>
  );
}

/**
 * Quatre mesures distinctes de l'avancement (mandat D-288, lot 3, point 7) : éléments terminés en nombre, part de la charge prévue
 * portée par les éléments terminés, charge réalisée (temps saisis), reste à faire. Calculées par `computeProgressMeasures` ; chaque
 * mesure non calculable dit pourquoi, et les données absentes ou d'une autre unité sont dites sous la liste. `timesLoading` : le
 * tableau « Temps » est en cours de lecture.
 */
/**
 * Tranche l3-4 (L3.7-b, S31) : les mesures du jour en indicateurs de comité — unité, date d'arrêté, règle, exclusions et sources.
 * Aucun calcul ici : `committeeIndicators` (noyau) met en forme les mesures déjà calculées.
 */
function TodayIndicators({ set }: { set: CommitteeIndicators }) {
  return (
    <details className="cockpit-indicators" data-testid="indicateurs-comite">
      <summary>Unité, date d’arrêté, exclusions et sources</summary>
      <p className="small muted" data-indicators-title="">
        Aujourd’hui, arrêté au {formatDateFr(set.asOf)} : pilotage du jour. Un point d’avancement garde sa propre photographie (rubrique « Points d’avancement »).
      </p>
      {/* Liste, et non `dl` : les quatre libellés des mesures (`.cockpit-measures dt`) restent les seuls de l'encart. */}
      <ul className="small" data-indicators-list="">
        {set.indicators.map((i) => (
          <li key={i.key} data-indicator={i.key}>
            <strong>{i.label}</strong> — Unité : {i.unit} · Arrêté au {formatDateFr(i.asOf)} · Règle : {i.rule} · Exclusions :{' '}
            {i.exclusions.length > 0 ? i.exclusions.join(', ') : 'aucune'} · Sources : {i.sources.join(', ')}
          </li>
        ))}
      </ul>
    </details>
  );
}

function ProgressMeasuresList({ m, timesLoading, indicators }: { m: ProgressMeasures; timesLoading: boolean; indicators: CommitteeIndicators }) {
  const pct = (r: number) => `${Math.round(r * 100)} %`;
  const qty = (n: number) => `${formatAmount(n)} ${m.unit ?? ''}`.trim();
  const reading = <span className="muted">Lecture des temps saisis…</span>;
  return (
    <div className="cockpit-measures" data-testid="mesures-avancement" style={{ marginTop: 12 }}>
      <dl className="cockpit-figures">
        <div>
          <dt>Éléments terminés (en nombre)</dt>
          <dd data-measure="termines">
            {m.done.map((p) => `${p.label} : ${p.done} sur ${p.total - p.cancelled}${p.ratio === null ? '' : ` (${pct(p.ratio)})`}`).join(' · ')}
          </dd>
        </div>
        {m.unit !== null && (
          <>
            <div>
              <dt>Part de la charge prévue portée par les {m.scope === 'actions' ? 'actions terminées' : 'éléments terminés'}</dt>
              <dd data-measure="part-charge">
                {m.loadShare.status === 'ok' ? (
                  <>
                    {pct(m.loadShare.ratio)} <span className="small muted">({qty(m.loadShare.doneLoad)} sur {qty(m.loadShare.plannedLoad)} prévus)</span>
                  </>
                ) : (
                  <span className="small muted">{m.loadShare.reason}</span>
                )}
              </dd>
            </div>
            <div>
              <dt>Charge réalisée (temps saisis)</dt>
              <dd data-measure="charge-realisee">
                {timesLoading ? reading : m.actual.status === 'ok' ? (m.actual.noTimes ? 'Aucun temps saisi' : qty(m.actual.value)) : <span className="small muted">{m.actual.reason}</span>}
              </dd>
            </div>
            <div>
              <dt>Reste à faire</dt>
              <dd data-measure="reste">
                {timesLoading ? reading : m.remaining.status === 'ok' ? qty(m.remaining.value) : <span className="small muted">{m.remaining.reason}</span>}
              </dd>
            </div>
          </>
        )}
      </dl>
      {/* Audit de simplicité (S3) : une méthode qui ne suit pas la charge n'a rien à dire ici (plus de phrase technique). */}
      {m.unit === null ? null : (
        <>
          {!timesLoading && m.notes.length > 0 && (
            <ul className="small muted" data-measure="notes">
              {m.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
          <MoreHelp>
            <p data-measure="distinctes">{MEASURE_DISTINCT_TEXT}</p>
          </MoreHelp>
        </>
      )}
      {!timesLoading && <TodayIndicators set={indicators} />}
    </div>
  );
}

/**
 * R11 (chantier U, constat 18 de l'audit) : projet actif sans aucun élément. Dit par quoi commencer, avec les types de
 * la méthode du projet (aucun libellé inventé) ; disparaît dès le premier élément.
 */
function GettingStarted({ ctx }: { ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const action = def.objectTypes.find((t) => t.traits.includes('action')) ?? def.objectTypes.find((t) => !t.traits.includes('meeting'));
  const meeting = def.objectTypes.find((t) => t.traits.includes('meeting'));
  const meetingsTab = cockpitTabAvailable(ctx, 'meetings');
  // Copie partielle : aucune action proposée — les gestes affichés écriraient (lecture seule ; bandeau copie déjà visible).
  if (ctx.items.length > 0 || !projectWritable(ctx.project)) return null;
  return (
    <section className="cockpit-start" aria-labelledby="cockpit-start-h" data-testid="cockpit-start">
      <h2 id="cockpit-start-h">Commencez par</h2>
      <ul>
        {action && (
          <li>
            <button type="button" className="link-button" onClick={() => ctx.createItem(action.key)}>
              ajouter un élément « {action.label} »
            </button>
          </li>
        )}
        {meeting && (
          <li>
            <button type="button" className="link-button" onClick={() => (meetingsTab ? ctx.showTab('meetings') : ctx.createItem(meeting.key))}>
              planifier une réunion
            </button>
          </li>
        )}
        <li>
          <button type="button" className="link-button" onClick={() => ctx.showTab('sheet')}>
            compléter la fiche du projet
          </button>
        </li>
      </ul>
    </section>
  );
}

function cockpitTabAvailable(ctx: ProjectContext, key: string): boolean {
  return projectTabs().some((t) => t.key === key && t.isAvailable(ctx));
}


/** Libellé neutre d'un encart de module sans libellé connu : jamais sa clé technique (MC73-UB-8). */
export const moduleCardLabel = (key: string): string => MODULE_DASHBOARD_CARDS.find((c) => c.key === key)?.label ?? 'Encart d’un module';

function cardLabel(card: DashboardCardDef, ctx: ProjectContext): string {
  if (card.kind === 'builtin') return BUILTIN_CARD_LABELS[card.key];
  if (card.kind === 'module') return moduleCardLabel(card.key);
  return card.label ?? ctx.method.definition.views.find((v) => v.key === card.view)?.label ?? card.view;
}

/** Place des outils du tableau de bord : « Personnaliser » y rejoint « Exporter… » et « Imprimer », sur une seule ligne. */
const DashboardToolsSlot = createContext<HTMLElement | null>(null);

/**
 * Personnalisation du tableau de bord (chantier U, lot U3 ; ADR-U1 v3 §7) : surcouche par méthode, pour le compte
 * courant ; ordre et affichage des encarts que la méthode et les modules fournissent ; « Revenir à la méthode ». À une
 * mise à jour de méthode, un bandeau le signale ; un encart retiré est compté, un encart nouveau est marqué.
 */
function DashboardPersonalization({
  ctx,
  cards,
  overlay,
  applied,
  prefs,
}: {
  ctx: ProjectContext;
  cards: { id: string; label: string }[];
  overlay: DashboardOverlay | null;
  applied: AppliedOverlay;
  prefs: Preferences;
}) {
  const toolsSlot = useContext(DashboardToolsSlot);
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const initial = [...applied.shown, ...applied.hidden].map((id) => ({ id, hidden: applied.hidden.includes(id) }));
  const [list, setList] = useState(initial);
  const scope = `dashboard:${ctx.method.key}`;
  // Portée bornée à 90 caractères : une clé de méthode de plus de 80 caractères n'a pas de surcouche (MC73-UB-9).
  const scopeValid = uiScopeSchema.safeParse(scope).success;
  const label = (id: string) => cards.find((c) => c.id === id)?.label ?? id;
  const save = async (next: DashboardOverlay) => {
    try {
      await prefs.save(scope, next);
      toast.success('Tableau de bord enregistré');
      setOpen(false);
    } catch (e) {
      toast.error('Impossible d’enregistrer le tableau de bord', [String((e as Error).message)]);
    }
  };
  const build = (l: typeof list): DashboardOverlay => ({
    format: 'project-os/ui-dashboard',
    version: 1,
    methodKey: ctx.method.key,
    seenMethodVersion: ctx.method.version,
    order: l.map((x) => x.id),
    hidden: l.filter((x) => x.hidden).map((x) => x.id),
    known: cards.map((c) => c.id),
  });
  const move = (i: number, d: number) => {
    const next = [...list];
    const [x] = next.splice(i, 1);
    next.splice(i + d, 0, x!);
    setList(next);
  };
  return (
    <>
      {overlay && applied.methodChanged && (
        <div className="banner banner-info" role="status" data-testid="dashboard-method-changed">
          La méthode a changé depuis votre personnalisation : vérifiez votre tableau de bord.{' '}
          <Button size="sm" disabled={!prefs.canSave} onClick={() => void save({ ...overlay, seenMethodVersion: ctx.method.version, known: cards.map((c) => c.id) })}>
            Compris
          </Button>
        </div>
      )}
      {scopeValid ? (
        toolsSlot && createPortal(
          <Button size="sm" variant="ghost" aria-expanded={open} onClick={() => { setList(initial); setOpen(!open); }}>
            Personnaliser le tableau de bord
          </Button>,
          toolsSlot,
        )
      ) : (
        <p className="muted small" data-testid="dashboard-not-customizable">
          Le tableau de bord de cette méthode ne peut pas être personnalisé : le nom interne de la méthode est trop long.
        </p>
      )}
      {open && (
        <section className="my-work-customize" aria-labelledby="dashboard-customize-h" data-testid="dashboard-customize">
          <h2 id="dashboard-customize-h">Personnaliser le tableau de bord</h2>
          <p className="muted small">Pour tous vos projets de la méthode « {ctx.method.name} ». La méthode reste inchangée.</p>
          {!prefs.canSave && prefs.cannotSaveReason && <p className="muted small">{prefs.cannotSaveReason}</p>}
          {applied.removed > 0 && (
            <p className="muted small">{plural(applied.removed, 'encart n’existe plus dans cette version de la méthode', 'encarts n’existent plus dans cette version de la méthode')}.</p>
          )}
          <ul className="plain-list">
            {list.map((x, i) => (
              <li key={x.id} className="my-work-customize-row" data-card-id={x.id}>
                <label className="checkbox">
                  <input type="checkbox" checked={!x.hidden} onChange={(e) => setList(list.map((y) => (y.id === x.id ? { ...y, hidden: !e.target.checked } : y)))} />
                  {label(x.id)}
                  {applied.added.includes(x.id) && <span className="badge badge-info"> Nouveau dans la méthode</span>}
                </label>
                <Button size="sm" variant="ghost" atEdge={i === 0} onClick={() => move(i, -1)} aria-label={`Monter « ${label(x.id)} »`}>
                  ↑
                </Button>
                <Button size="sm" variant="ghost" atEdge={i === list.length - 1} onClick={() => move(i, 1)} aria-label={`Descendre « ${label(x.id)} »`}>
                  ↓
                </Button>
              </li>
            ))}
          </ul>
          <div className="my-work-customize-actions">
            <Button data-shortcut="save" variant="primary" disabled={!prefs.canSave} onClick={() => void save(build(list))}>
              Enregistrer le tableau de bord
            </Button>
            <Button
              disabled={!prefs.canSave || !overlay}
              onClick={() =>
                void prefs
                  .reset(scope)
                  .then(() => setOpen(false))
                  .catch((e: Error) => toast.error('Impossible de revenir à la méthode', [e.message]))
              }
            >
              Revenir à la méthode
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Fermer
            </Button>
          </div>
        </section>
      )}
    </>
  );
}

/** Corps du tableau de bord : les encarts de la méthode, inchangés par T8. */
/** ERG-11 : clé de la préférence du poste — « 1 » quand la personne a déplié « Voir le détail » du tableau de bord. */
export const DASHBOARD_DETAIL_KEY = 'project-os.tableau-de-bord.detail';
function dashboardDetailOpen(): boolean {
  try {
    return window.localStorage.getItem(DASHBOARD_DETAIL_KEY) === '1';
  } catch {
    return false;
  }
}

function CockpitBody({ ctx }: { ctx: ProjectContext }) {
  const prefs = usePrefs();
  // V-19 : alertes des encarts rangés sous « Voir le détail », dites sur sa ligne.
  const detailAlerts = useFoldTally();
  const [detailOpen, setDetailOpen] = useState(dashboardDetailOpen);
  const today = toIsoDate(new Date());
  const concerns = (n: { projectId: string | null }[]) => n.some((x) => x.projectId === ctx.project.id);
  // Tranche l3-5 : l'encart « Avancement » est-il affiché (composition de la méthode, puis surcouche personnelle) ? Masqué : ni les
  // éditions des points ni le tableau « Temps » ne sont lus.
  const composedIds = ctx.method.definition.dashboard ? composedCardIds(ctx.method.definition.dashboard.cards) : null;
  const progressShown = (!composedIds || composedIds.includes(PROGRESS_CARD_ID)) && !(prefs?.dashboard(ctx.method.key)?.hidden.includes(PROGRESS_CARD_ID) ?? false);
  // ERG-11 : « En retard » montré ? (composition de la méthode, puis surcouche personnelle) — règle de « Prochaine action ».
  const overdueShown = (!composedIds || composedIds.includes('builtin:retards')) && !(prefs?.dashboard(ctx.method.key)?.hidden.includes('builtin:retards') ?? false);
  // Tranche l3-5 (D-291 Q26) : éditions diffusées des points (`report.list`), retirées de l'avancement si elles ne portent aucun document attendu par la méthode (règle unique `editionsOutOfProgress`).
  // Lecture en échec : rien n'est retiré, et l'encart le dit (choix de la session, à confirmer).
  const reports = useQuery(() => (progressShown ? call('report.list', { projectId: ctx.project.id }) : Promise.resolve(null)), [ctx.project.id, progressShown], concerns);
  const editionIds = reports.error ? '' : [...editionIdsOf(reports.data ?? [])].sort().join('\n');
  const excluded = useMemo(() => editionsOutOfProgress(ctx.method.definition, ctx.items, editionIds ? editionIds.split('\n') : []), [ctx.method.definition, ctx.items, editionIds]);
  // « Prochaine réunion » : heures lues à part (une lecture par projet), seulement si l'encart est montré.
  const nextMeetingShown = (!composedIds || composedIds.includes('builtin:prochaine-reunion')) && typesWithTrait(ctx.method.definition, 'meeting').length > 0;
  const { meetings, loading: hoursLoading } = useCockpitMeetings(ctx.project.id, nextMeetingShown);
  const cockpit = useMemo(() => computeCockpit(ctx.method.definition, ctx.items, today, excluded, meetings), [ctx.method.definition, ctx.items, today, excluded, meetings]);
  // Frise : retards puis échéances à venir, à la même échelle de temps.
  const blockedIds = useMemo(() => new Set(cockpit.blocked.map((e) => e.id)), [cockpit]);
  // Un élément bloqué et en retard n'est montré qu'une fois, dans « Blocages », avec ses jours de retard ; si cet encart n'est pas affiché, il reste ici.
  const blockedShown = (!composedIds || composedIds.includes('builtin:blocages')) && !(prefs?.dashboard(ctx.method.key)?.hidden.includes('builtin:blocages') ?? false);
  const lateIds = useMemo(() => new Set(cockpit.overdue.map((e) => e.id)), [cockpit]);
  const late = useMemo(() => (blockedShown ? cockpit.overdue.filter((e) => !blockedIds.has(e.id)) : cockpit.overdue), [cockpit, blockedIds, blockedShown]);
  const lateElsewhere = cockpit.overdue.length - late.length;
  const lateRows = useMemo(() => friseRows(ctx, late, blockedIds), [ctx, late, blockedIds]);
  const aheadRows = useMemo(() => friseRows(ctx, cockpit.upcoming, blockedIds), [ctx, cockpit, blockedIds]);
  // L'échelle suit les premières lignes : ouvrir la suite d'une liste ne la change pas.
  const allRows = useMemo(() => [...lateRows.slice(0, FRISE_ROWS), ...aheadRows.slice(0, FRISE_ROWS)], [lateRows, aheadRows]);
  const span = useFriseWindow(allRows, today);
  const pending = useQuery(() => call('proposals.list', { projectId: ctx.project.id, status: ['pending'] }), [ctx.project.id], concerns);
  // Projet partagé : cette page s'imprime, les demandes et les arbitrages du portefeuille n'y paraissent pas (D-543).
  const isShared = ctx.project.teamRights !== undefined;
  const recent = useQuery(
    async () => (await call('history.list', { projectId: ctx.project.id, limit: isShared ? 50 : 8 })).filter((e) => !isShared || !isPortfolioEvent(e.action)).slice(0, 8),
    [ctx.project.id, isShared],
    concerns,
  );
  const byId = useMemo(() => new Map(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  const recentDetail = withFlowNames(recent.data ?? [], (ev) => describeProjectEvent(ev, ctx.method, byId).detail);
  const hasPhases = ctx.method.definition.phases.length > 0;
  const phases = useQuery(() => (hasPhases ? call('phases.overview', { projectId: ctx.project.id }) : Promise.resolve(null)), [ctx.project.id, hasPhases], concerns);
  const phaseLabel = (key: string | null) => ctx.method.definition.phases.find((p) => p.key === key)?.label ?? '';
  const moduleCards = cockpitCards().filter((c) => c.isAvailable(ctx));
  const milestoneDate = phases.data?.phases.find((p) => p.key === phases.data?.current)?.plannedEnd ?? null;
  const milestoneLate = !!milestoneDate && milestoneDate < today && ctx.project.status === 'active';
  // Jalons dont la date est passée : dits comme une fin d'étape dépassée, pour un projet actif.
  const passedMilestones = ctx.project.status === 'active' ? cockpit.lateMilestones : [];
  // RCI-03 : lecture des étapes en échec (bandeau, « Réessayer ») ou en cours ; `null` : le contenu ordinaire de l'encart.
  const milestoneNotice: ReactNode = !hasPhases
    ? null
    : phases.error
      ? <ReadFailed what="les étapes du projet" error={phases.error} onRetry={phases.reload} testId="prochain-jalon-non-lu" />
      : phases.data === undefined
        ? <p className="muted small">{READ_LOADING}</p>
        : null;
  // Mandat D-288, lot 3, point 7 : le tableau « Temps » (prévu, réalisé, reste) n'est lu que si la méthode suit la charge.
  // Lecture en échec (`times.error`, y compris après une lecture réussie : l'ancien tableau n'est plus montré) : non lu, et dit ;
  // jamais lu comme un zéro ni « en cours ».
  const tracksLoad = !!resolveFinanceConfig(ctx.method.definition).config?.workload;
  const times = useQuery(
    () => (tracksLoad && progressShown ? call('timesheets.summary', { projectId: ctx.project.id }) : Promise.resolve(null)),
    [ctx.project.id, tracksLoad, progressShown],
    concerns,
  );
  const timesRead = times.error ? null : (times.data ?? null);
  const timesLoading = tracksLoad && !times.error && times.data === undefined;
  const measures = useMemo(() => computeProgressMeasures(ctx.method.definition, ctx.items, timesRead, excluded), [ctx.method.definition, ctx.items, timesRead, excluded]);
  // Tranche l3-4 : mêmes mesures en indicateurs de comité du jour.
  const indicators = useMemo(() => committeeIndicators({ asOf: today, progress: measures.done, measures }), [today, measures]);

  // UX-N06 (C5) : barres des types d'actions et de livrables en tête (au plus deux autres types sinon), le reste replié.
  const mainTraits = new Set(ctx.method.definition.objectTypes.filter((t) => t.traits.includes('action') || t.traits.includes('deliverable')).map((t) => t.key));
  const progressMain = mainTraits.size > 0 ? cockpit.progress.filter((p) => mainTraits.has(p.typeKey)) : cockpit.progress.slice(0, 2);
  const progressRest = cockpit.progress.filter((p) => !progressMain.includes(p));
  const progressLine = (p: (typeof cockpit.progress)[number]) => {
    const pct = p.ratio === null ? 0 : Math.round(p.ratio * 100);
    return (
      <li key={p.typeKey}>
        <div className="cockpit-progress-head">
          <strong>{p.label}</strong>
          <span className="small muted">
            {p.done} {p.done > 1 ? 'terminés' : 'terminé'} sur {p.total - p.cancelled}
            {p.cancelled > 0 ? ` · ${plural(p.cancelled, 'annulé', 'annulés')}` : ''}
          </span>
        </div>
        <div className="progress" role="progressbar" aria-label={`Avancement : ${p.label}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
          <div className="progress-bar" style={{ width: `${pct}%` }} />
        </div>
      </li>
    );
  };

  const builtin: Record<DashboardBuiltinCard, () => ReactNode> = {
    avancement: () => (
      <DashboardCard title="Avancement" testId="avancement">
        {cockpit.progress.length === 0 ? (
          <p className="muted small">Aucun élément suivi pour l’instant.</p>
        ) : (
          <>
            <ul className="cockpit-progress">{progressMain.map(progressLine)}</ul>
            {/* UX-N06 (C5) : livrables et actions d'abord ; le détail des autres types derrière « Voir tout ». */}
            {progressRest.length > 0 && (
              <details className="cockpit-progress-more" data-testid="avancement-voir-tout">
                <summary>Voir tout ({plural(progressRest.length, 'autre type', 'autres types')})</summary>
                <ul className="cockpit-progress">{progressRest.map(progressLine)}</ul>
              </details>
            )}
          </>
        )}
        {/* FUN-N23 (D-422) : un seul total, le même que le portefeuille et la liste des projets ; ce qui compte, au survol.
            ERG-11 (audit du 21/12/2026) : avec un seul type suivi, le total répéterait sa ligne — il n'est pas écrit. */}
        {cockpit.progress.length > 1 && (
          <p className="small" data-testid="avancement-total" title={progressScopeText(ctx.method.definition)}>
            {`Total : ${progressTotal(cockpit.progress).done} sur ${progressTotal(cockpit.progress).counted} terminés`}
            <span className="sr-only">{` (${progressScopeText(ctx.method.definition)})`}</span>
          </p>
        )}
        {excluded.size > 0 && (
          <p className="muted small" role="note" data-testid="avancement-editions">
            {editionsExcludedText(excluded.size)}
          </p>
        )}
        {reports.error && (
          <p className="muted small" role="note" data-testid="avancement-editions-non-lues">
            {EDITIONS_UNREAD_TEXT}
          </p>
        )}
        {/* ERG-11 : les mesures (dont le nombre d'éléments terminés, déjà dit par les barres) derrière « Voir le détail ». */}
        {cockpit.progress.length > 0 && (
          <details className="cockpit-progress-more" data-testid="avancement-detail">
            <summary>Voir le détail</summary>
            <ProgressMeasuresList m={measures} timesLoading={timesLoading} indicators={indicators} />
          </details>
        )}
      </DashboardCard>
    ),
    'prochaine-action': () => (
      <DashboardCard title="Prochaine action" testId="prochaine-action">
        {/* ERG-11 : une action déjà « En retard » n'est pas répétée ici. */}
        {shownNextAction(cockpit, overdueShown) ? (
          <ul className="cockpit-list">
            <EntryLine e={shownNextAction(cockpit, overdueShown)!} ctx={ctx} dateLabel="échéance" />
          </ul>
        ) : cockpit.nextAction ? (
          <p className="muted small" data-testid="prochaine-action-en-retard">
            Toutes les actions ouvertes sont en retard : voir « En retard ».
          </p>
        ) : (
          <p className="muted small">Aucune action ouverte.</p>
        )}
      </DashboardCard>
    ),
    // Audit de simplicité (S3, « rien de vide ») : un encart sans rien à montrer est masqué (`empty`) ; « En retard » reste, repère
    // du tableau de bord. L'encart paraît dès qu'il a un élément.
    'prochaine-reunion': () => (
      <DashboardCard title="Prochaine réunion" testId="prochaine-reunion" empty={!cockpit.noMeetingType && !cockpit.nextMeeting}>
        {cockpit.noMeetingType ? (
          <p className="muted small">La méthode du projet ne prévoit pas de réunions.</p>
        ) : cockpit.nextMeeting && hoursLoading ? (
          <p className="muted small">{READ_LOADING}</p>
        ) : cockpit.nextMeeting ? (
          <ul className="cockpit-list">
            <EntryLine e={cockpit.nextMeeting} ctx={ctx} />
          </ul>
        ) : (
          <p className="muted small">Aucune réunion à venir.</p>
        )}
      </DashboardCard>
    ),
    'prochain-jalon': () => (
      <DashboardCard title="Prochain jalon" testId="prochain-jalon" tone={milestoneLate || passedMilestones.length > 0 ? 'warning' : undefined}>
        {passedMilestones.length > 0 && <EntryList entries={passedMilestones} ctx={ctx} empty="" late />}
        {/* RCI-03 (audit du 21/12/2026) : lecture des étapes en échec ou en cours, jamais « Aucun jalon à venir ». */}
        {milestoneNotice ?? (hasPhases && phases.data ? (
          phases.data.current ? (
            <p className="small">
              <strong>{phases.data.milestoneLabel}</strong> (fin de l’étape « {phaseLabel(phases.data.current)} »)
              {milestoneDate ? (
                <>
                  {' '}
                  prévu le <strong data-milestone-date>{formatDateFr(milestoneDate)}</strong>
                  {milestoneLate && <strong className="text-warning"> — date dépassée</strong>}
                </>
              ) : (
                <span className="muted"> — date non planifiée</span>
              )}
              {' '}: {plural(phases.data.checks.filter((c) => c.ok).length, 'prérequis rempli', 'prérequis remplis')} sur {phases.data.checks.length}.
            </p>
          ) : (
            <p className="muted small">Toutes les étapes sont passées : le projet peut être clôturé.</p>
          )
        ) : cockpit.noMilestoneType ? (
          <p className="muted small">La méthode du projet ne définit pas de jalons.</p>
        ) : cockpit.nextMilestone ? (
          <ul className="cockpit-list">
            <EntryLine e={cockpit.nextMilestone} ctx={ctx} />
          </ul>
        ) : (
          <p className="muted small">Aucun jalon à venir.</p>
        ))}
      </DashboardCard>
    ),
    retards: () => (
      <DashboardCard title="En retard" count={cockpit.overdue.length} tone={cockpit.overdue.length ? 'warning' : undefined} testId="retards">
        <div className="frise-board">
          <FriseAxis w={span} today={today} />
          <FriseList rows={lateRows} what="éléments en retard" w={span} today={today} ctx={ctx} empty={lateElsewhere > 0 ? 'Aucun autre élément en retard.' : 'Aucun élément en retard.'} />
        </div>
        {lateElsewhere > 0 && <p className="small muted cockpit-late-elsewhere">{plural(lateElsewhere, 'autre élément en retard est bloqué : il est', 'autres éléments en retard sont bloqués : ils sont')} dans « Blocages ».</p>}
      </DashboardCard>
    ),
    'a-venir': () => (
      <DashboardCard title="À venir" count={cockpit.upcoming.length} testId="a-venir" empty={cockpit.upcoming.length === 0}>
        <div className="frise-board">
          {/* Disposition par défaut : l'échelle de « En retard », juste au-dessus, sert aux deux. */}
          {(composed || overlay) && <FriseAxis w={span} today={today} />}
          <FriseList rows={aheadRows} what="échéances à venir" w={span} today={today} ctx={ctx} empty="Aucune échéance à venir." />
        </div>
      </DashboardCard>
    ),
    blocages: () => (
      <DashboardCard title="Blocages" sign="blocked" count={cockpit.blocked.length} tone={cockpit.blocked.length ? 'danger' : undefined} testId="blocages" empty={cockpit.blocked.length === 0}>
        <EntryList entries={cockpit.blocked} ctx={ctx} what="éléments bloqués" empty="Aucun élément bloqué." dateLabel="échéance" lateIds={lateIds} />
      </DashboardCard>
    ),
    decisions: () => (
      <DashboardCard title="Décisions à prendre" count={cockpit.pendingDecisions.length} testId="decisions" empty={cockpit.pendingDecisions.length === 0}>
        <EntryList entries={cockpit.pendingDecisions} ctx={ctx} what="décisions à prendre" empty="Aucune décision à prendre." />
      </DashboardCard>
    ),
    alertes: () => (
      <DashboardCard title="À vérifier" count={cockpit.warnings.length} tone={cockpit.warnings.length ? 'warning' : undefined} testId="alertes" empty={cockpit.warnings.length === 0}>
        {cockpit.warnings.length === 0 ? (
          <p className="muted small">Aucune alerte de contrôle.</p>
        ) : (
          <ul className="cockpit-list">
            {cockpit.warnings.slice(0, 6).map((w) => (
              <li key={w.id} className="cockpit-entry" data-item-ref={w.ref}>
                <button type="button" className="link-button" onClick={() => ctx.openItem(w.id)}>
                  <span className="ref">{w.ref}</span> {w.title}
                </button>
                <span className="small muted">{joinReasons(w.messages)}</span>
              </li>
            ))}
          </ul>
        )}
      </DashboardCard>
    ),
    propositions: () => (
      <DashboardCard title="Propositions à valider" count={pending.error || pending.data === undefined ? undefined : pending.data.length} testId="propositions" empty={!pending.error && !!pending.data && pending.data.length === 0}>
        {pending.error ? (
          <ReadFailed what="les propositions du projet" error={pending.error} onRetry={pending.reload} testId="propositions-non-lues" />
        ) : pending.data && pending.data.length > 0 ? (
          <ul className="cockpit-list">
            {pending.data.slice(0, 6).map((p) => (
              <li key={p.id} className="cockpit-entry">
                <span>
                  {p.kind === 'update' ? 'Modification de ' : p.kind === 'transition' ? 'Changement de statut de ' : ''}
                  {p.payload.title}
                </span>
                <span className="small muted">
                  {PROPOSAL_SOURCE_LABELS[p.sourceKind] ?? p.sourceKind} · proposé par {p.createdBy} le {formatDateTime(p.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small">
            {pending.data === undefined ? READ_LOADING : 'Aucune proposition en attente de validation.'}
          </p>
        )}
      </DashboardCard>
    ),
    activite: () => (
      <DashboardCard title="Dernières modifications" testId="activite">
        {recent.error ? (
          <ReadFailed what="l’historique du projet" error={recent.error} onRetry={recent.reload} testId="activite-non-lue" />
        ) : recent.data && recent.data.length > 0 ? (
          <ul className="cockpit-list">
            {recent.data.map((ev) => {
              const d = describeProjectEvent(ev, ctx.method, byId);
              return (
                <li key={ev.id} className="cockpit-entry">
                  <span>
                    {d.subject} — {recentDetail(ev)}
                  </span>
                  <span className="small muted">
                    {formatDateTime(ev.at)} · {ev.actorName}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="muted small">{recent.data === undefined ? READ_LOADING : 'Aucune activité.'}</p>
        )}
      </DashboardCard>
    ),
  };

  const composed = ctx.method.definition.dashboard;
  // Encarts du tableau de bord, identifiés (ADR-U1 §7) : composé par la méthode, sinon tableau de bord par défaut.
  const renderComposed = (card: DashboardCardDef, index: number): ReactNode => {
    if (card.kind === 'builtin') return builtin[card.key]();
    if (card.kind === 'module') {
      const moduleCard = cockpitCards().find((c) => c.key === card.key);
      return moduleCard && moduleCard.isAvailable(ctx) ? moduleCard.render(ctx) : null;
    }
    return <ViewListCard card={card} index={index} ctx={ctx} />;
  };
  const cards: { id: string; label: string; render: () => ReactNode }[] = composed
    ? composedCardIds(composed.cards).map((id, i) => {
        const card = composed.cards[i]!;
        return { id, label: cardLabel(card, ctx), render: () => renderComposed(card, i) };
      })
    : // Règle unique de la composition par défaut d'un projet (BAO-16, relance D-264, point 2 bis), partagée avec l'export.
      projectDefaultDashboard(ctx.method.definition, ctx.moduleData).flatMap((card) => {
        if (card.kind === 'builtin') return [{ id: `builtin:${card.key}`, label: BUILTIN_CARD_LABELS[card.key], render: builtin[card.key] }];
        const m = card.kind === 'module' ? moduleCards.find((c) => c.key === card.key) : undefined;
        return m ? [{ id: `module:${m.key}`, label: moduleCardLabel(m.key), render: () => m.render(ctx) }] : [];
      });
  const overlay = prefs?.dashboard(ctx.method.key) ?? null;
  const applied = applyOverlay(
    cards.map((c) => c.id),
    overlay,
    ctx.method.version,
  );
  const cardById = new Map(cards.map((c) => [c.id, c]));
  const personalBar = prefs && (
    <DashboardPersonalization ctx={ctx} cards={cards} overlay={overlay} applied={applied} prefs={prefs} />
  );

  // Surcouche personnelle : un seul quadrillage, dans l'ordre de la personne.
  if (overlay) {
    return (
      <div className={composed ? 'cockpit cockpit-composed' : 'cockpit'} data-dashboard={composed ? 'composed' : 'default'} data-personal="true">
        <GettingStarted ctx={ctx} />
        {personalBar}
        <div className="cockpit-grid">
          {applied.shown.map((id) => (
            <Fragment key={id}>
              {applied.added.includes(id) && <span className="sr-only">Nouveau dans la méthode : </span>}
              <div className={applied.added.includes(id) ? 'cockpit-card-new' : undefined} data-card-id={id}>
                {cardById.get(id)!.render()}
              </div>
            </Fragment>
          ))}
        </div>
      </div>
    );
  }

  if (composed) {
    return (
      <div className="cockpit cockpit-composed" data-dashboard="composed">
        <GettingStarted ctx={ctx} />
        {personalBar}
        <div className="cockpit-grid">
          {composed.cards.map((card, i) => (
            <Fragment key={`${i}-${card.kind}`}>{renderComposed(card, i)}</Fragment>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="cockpit">
      <GettingStarted ctx={ctx} />
      {personalBar}
      {/* Frise : blocages, retards, puis les échéances à venir dessinées dans le temps ; décisions, réunion, jalon et prochaine action
          dessous (même ordre que `defaultDashboard`).
          ERG-11 (audit du 21/12/2026) : prochaine action et prochaine réunion sur la même grille (plus de rangée à moitié vide),
          puis l'avancement, les alertes et les propositions ; les encarts des modules (météo, risques, budget, documents…) et
          l'activité récente derrière « Voir le détail », pour tenir sur une hauteur d'écran. Un tableau de bord composé par la
          méthode ou personnalisé n'est pas touché. */}
      <div className="cockpit cockpit-frise" data-testid="cockpit-synthese">
        {builtin.blocages()}
        <div>
          {builtin.retards()}
          {builtin['a-venir']()}
        </div>
        <div className="cockpit-next">
          {builtin.decisions()}
          {builtin['prochaine-reunion']()}
          {builtin['prochain-jalon']()}
          {builtin['prochaine-action']()}
        </div>
      </div>

      {builtin.avancement()}

      <div className="cockpit-grid">
        {builtin.alertes()}
        {builtin.propositions()}
      </div>

      {/* Une lecture en échec dans le détail (activité récente) l'ouvre d'office : l'erreur et « Réessayer » restent visibles.
          Le choix de la personne (déplié ou replié) est gardé sur le poste. */}
      <details
        className="cockpit-detail"
        data-testid="cockpit-voir-detail"
        open={detailOpen || !!recent.error}
        onToggle={(e) => {
          const next = e.currentTarget.open;
          if (next === (detailOpen || !!recent.error)) return;
          setDetailOpen(next);
          try {
            window.localStorage.setItem(DASHBOARD_DETAIL_KEY, next ? '1' : '0');
          } catch {
            // Préférence d'affichage seulement.
          }
        }}
      >
        <summary>Voir le détail ({plural(moduleCards.length + 1, 'encart de plus', 'encarts de plus')}, dont « {BUILTIN_CARD_LABELS.activite} »)<FoldAlerts count={detailAlerts.count} danger={detailAlerts.danger} /></summary>
        {moduleCards.length > 0 && (
          <FoldAlertsScope announce={detailAlerts.announce}>
            <div className="cockpit-grid">
              {moduleCards.map((c) => (
                <Fragment key={c.key}>{c.render(ctx)}</Fragment>
              ))}
            </div>
          </FoldAlertsScope>
        )}
        <div className="cockpit-grid">{builtin.activite()}</div>
      </details>
    </div>
  );
}

/** Tableau de bord : le corps actuel, puis (T8) la section de répartition des cartes du tableau, qui n'est pas un encart de la méthode. */
export function CockpitView({ ctx }: { ctx: ProjectContext }) {
  const [toolsSlot, setToolsSlot] = useState<HTMLElement | null>(null);
  return (
    <div data-print-root="dashboard">
      <PrintHeading title={`Tableau de bord — ${ctx.project.code ? `${ctx.project.code} — ` : ''}${ctx.project.name}`} subtitle={`Imprimé le ${formatDateFr(toIsoDate(new Date()))}`} warning={ctx.unreadable ? `${unreadableSentence(ctx.unreadable)} Cette page peut donc être incomplète.` : undefined} />
      <SmallWindowGroup label="Outils" testId="view-tools">
        <div className="screen-export-bar" data-print-hide="">
          <span ref={setToolsSlot} />
          <DashboardExportButton project={ctx.project} definition={ctx.method.definition} moduleData={ctx.moduleData} />
          <PrintButton root="dashboard" />
        </div>
      </SmallWindowGroup>
      <DashboardToolsSlot.Provider value={toolsSlot}>
        <CockpitBody ctx={ctx} />
      </DashboardToolsSlot.Provider>
      <BoardSpreadSection ctx={ctx} />
    </div>
  );
}
