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
import { MoreHelp } from '../../components/MoreHelp';
import { Fragment, useMemo, useRef, useState, type ReactNode } from 'react';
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
} from '../../../core/domain/cockpit';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { formatAmount } from '../../../core/finance/format';
import { DEFAULT_VIEW_CARD_LIMIT, projectDefaultDashboard } from '../../../core/domain/dashboard';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { useQuery } from '../../api/hooks';
import { Button, DashboardCard, formatDateTime } from '../../components/ui';
import { QuietCardsProvider, quietLineText } from '../../components/dashboard-quiet';
import { cockpitCards, projectTabs } from '../registry';
import { applyOverlay, composedCardIds, type AppliedOverlay } from '../../../core/ui/dashboard';
import { uiScopeSchema, type DashboardOverlay } from '../../../core/ui/layout';
import { usePrefs, type Preferences } from '../../shell/menu/usePreferences';
import { useToast } from '../../components/toast';
import type { ProjectContext } from '../types';
import { describeProjectEvent, PROPOSAL_SOURCE_LABELS } from './history-text';
import { plural } from '../../components/text';
import { PARTIAL_READ_DASHBOARD_NOTE } from '../../../core/finance/earned-value';
import { useReadsEachItem } from './reads-each-item';
import { committeeIndicators } from '../../../core/reports/report-values';
import { EDITIONS_UNREAD_TEXT, editionIdsOf, editionsExcludedText, editionsOutOfProgress } from '../../../core/reports/edition-progress';
import type { CommitteeIndicators } from '../../../core/contracts/api/reports';
import { call } from '../../api/client';
import { BoardSpreadSection } from './BoardSpreadSection';
import { DashboardExportButton } from '../../components/print/DashboardExportButton';
import { PrintButton, PrintHeading } from '../../components/print/PrintButton';

/** Identifiant de l'encart « Avancement » (composition et surcouche personnelle). */
const PROGRESS_CARD_ID = 'builtin:avancement';
/** D2 (PIL-02) : lignes de « Dernières modifications » montrées avant « Voir tout l’historique ». */
const RECENT_LINES = 3;

function EntryLine({ e, ctx, dateLabel, open }: { e: CockpitEntry; ctx: ProjectContext; dateLabel?: string; open?: () => void }) {
  return (
    <li className="cockpit-entry" data-item-ref={e.ref}>
      <button type="button" className="link-button" onClick={open ?? (() => ctx.openItem(e.id))}>
        <span className="ref">{e.ref}</span> {e.title}
      </button>
      <span className="small muted">
        {[e.stateLabel, e.assignee, e.date ? `${dateLabel ?? 'le'} ${formatDateFr(e.date)}` : null].filter(Boolean).join(' · ')}
      </span>
    </li>
  );
}

function EntryList({ entries, ctx, empty, dateLabel, max = 6 }: { entries: CockpitEntry[]; ctx: ProjectContext; empty: string; dateLabel?: string; max?: number }) {
  if (entries.length === 0) return <p className="muted small">{empty}</p>;
  return (
    <ul className="cockpit-list">
      {entries.slice(0, max).map((e) => (
        <EntryLine key={e.id} e={e} ctx={ctx} {...(dateLabel ? { dateLabel } : {})} />
      ))}
      {entries.length > max && <li className="small muted">… et {plural(entries.length - max, 'autre', 'autres')}</li>}
    </ul>
  );
}

/** Encart « liste d'une vue » d'un tableau de bord composé (EC-13) : éléments filtrés, total, lien vers la vue. */
function ViewListCard({ card, index, ctx }: { card: Extract<DashboardCardDef, { kind: 'view' }>; index: number; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const view = def.views.find((v) => v.key === card.view);
  const limit = card.limit ?? DEFAULT_VIEW_CARD_LIMIT;
  const list = useMemo(
    () => viewCardEntries(def, view?.typeKeys ?? [], ctx.items, { categories: card.categories, limit }),
    [def, view, ctx.items, card.categories, limit],
  );
  if (!view) return null;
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
 * Tranche l3-4 (L3.7-b, S31) : les mesures du jour en indicateurs de comité — unité, date d'arrêté, règle, exclusions et sources que
 * le compte lit. Aucun calcul ici : `committeeIndicators` (noyau) met en forme les mesures déjà calculées.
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

function ProgressMeasuresList({ m, timesLoading, indicators }: { m: ProgressMeasures; timesLoading: boolean; indicators: CommitteeIndicators | null }) {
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
      {!timesLoading && indicators && <TodayIndicators set={indicators} />}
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
  if (ctx.items.length > 0 || ctx.project.status !== 'active' || ctx.project.copy === true) return null;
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

const BUILTIN_LABELS: Record<DashboardBuiltinCard, string> = {
  avancement: 'Avancement',
  'prochaine-action': 'Prochaine action',
  'prochaine-reunion': 'Prochaine réunion',
  'prochain-jalon': 'Prochain jalon',
  retards: 'En retard',
  blocages: 'Blocages',
  decisions: 'Décisions attendues',
  alertes: 'À vérifier',
  propositions: 'Propositions à valider',
  activite: 'Dernières modifications',
};
const MODULE_CARD_LABELS: Record<string, string> = { risks: 'Risques principaux', finance: 'Budget', documents: 'Documents' };
/** Libellé neutre d'un encart de module sans libellé connu : jamais sa clé technique (MC73-UB-8). */
export const moduleCardLabel = (key: string): string => MODULE_CARD_LABELS[key] ?? 'Encart d’un module';

function cardLabel(card: DashboardCardDef, ctx: ProjectContext): string {
  if (card.kind === 'builtin') return BUILTIN_LABELS[card.key];
  if (card.kind === 'module') return moduleCardLabel(card.key);
  return card.label ?? ctx.method.definition.views.find((v) => v.key === card.view)?.label ?? card.view;
}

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
  tools,
}: {
  ctx: ProjectContext;
  cards: { id: string; label: string }[];
  overlay: DashboardOverlay | null;
  applied: AppliedOverlay;
  prefs: Preferences;
  tools: ReactNode;
}) {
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
      {/* D2 (VIS-03) : une seule rangée de commandes — Exporter, Imprimer, Personnaliser. */}
      <div className="cockpit-personal-bar" data-print-hide="">
        {tools}
        {scopeValid ? (
          <Button size="sm" variant="ghost" aria-expanded={open} onClick={() => { setList(initial); setOpen(!open); }}>
            Personnaliser le tableau de bord
          </Button>
        ) : (
          <p className="muted small" data-testid="dashboard-not-customizable">
            Le tableau de bord de cette méthode ne peut pas être personnalisé : le nom interne de la méthode est trop long.
          </p>
        )}
      </div>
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
                <Button size="sm" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Monter « ${label(x.id)} »`}>
                  ↑
                </Button>
                <Button size="sm" variant="ghost" disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label={`Descendre « ${label(x.id)} »`}>
                  ↓
                </Button>
              </li>
            ))}
          </ul>
          <div className="my-work-customize-actions">
            <Button variant="primary" disabled={!prefs.canSave} onClick={() => void save(build(list))}>
              Enregistrer le tableau de bord
            </Button>
            <Button
              disabled={!prefs.canSave || !overlay}
              onClick={() =>
                void prefs
                  .reset(scope, build(cards.map((c) => ({ id: c.id, hidden: false }))))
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
function CockpitBody({ ctx, tools }: { ctx: ProjectContext; tools: ReactNode }) {
  const prefs = usePrefs();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const today = toIsoDate(new Date());
  const concerns = (n: { projectId: string | null }[]) => n.some((x) => x.projectId === ctx.project.id);
  // Tranche l3-5 : l'encart « Avancement » est-il affiché (composition de la méthode, puis surcouche personnelle) ? Masqué : ni les
  // éditions des points ni le tableau « Temps » ne sont lus.
  const composedIds = ctx.method.definition.dashboard ? composedCardIds(ctx.method.definition.dashboard.cards) : null;
  const progressShown = (!composedIds || composedIds.includes(PROGRESS_CARD_ID)) && !(prefs?.dashboard(ctx.method.key)?.hidden.includes(PROGRESS_CARD_ID) ?? false);
  // Tranche l3-5 (D-291 Q26) : éditions diffusées des points (`report.list`, réduit par le serveur aux documents lus, lecture permise
  // seulement), retirées de l'avancement si elles ne portent aucun document attendu par la méthode (règle unique `editionsOutOfProgress`).
  // Lecture en échec : rien n'est retiré, et l'encart le dit (choix de la session, à confirmer).
  const reports = useQuery(() => (progressShown ? call('report.list', { projectId: ctx.project.id }) : Promise.resolve(null)), [ctx.project.id, progressShown], concerns);
  const editionIds = reports.error ? '' : [...editionIdsOf(reports.data ?? [])].sort().join('\n');
  const excluded = useMemo(() => editionsOutOfProgress(ctx.method.definition, ctx.items, editionIds ? editionIds.split('\n') : []), [ctx.method.definition, ctx.items, editionIds]);
  const cockpit = useMemo(() => computeCockpit(ctx.method.definition, ctx.items, today, excluded), [ctx.method.definition, ctx.items, today, excluded]);
  // Lectures facultatives : appelées seulement si le droit est acquis (lecture sans trace, MC69-U-2).
  const pending = useQuery(() => call('proposals.list', { projectId: ctx.project.id, status: ['pending'] }), [ctx.project.id], concerns);
  const recent = useQuery(() => call('history.list', { projectId: ctx.project.id, limit: 8 }), [ctx.project.id], concerns);
  const byId = useMemo(() => new Map(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  const hasPhases = ctx.method.definition.phases.length > 0;
  const phases = useQuery(() => (hasPhases ? call('phases.overview', { projectId: ctx.project.id }) : Promise.resolve(null)), [ctx.project.id, hasPhases], concerns);
  const phaseLabel = (key: string | null) => ctx.method.definition.phases.find((p) => p.key === key)?.label ?? '';
  const moduleCards = cockpitCards().filter((c) => c.isAvailable(ctx));
  const milestoneDate = phases.data?.phases.find((p) => p.key === phases.data?.current)?.plannedEnd ?? null;
  const milestoneLate = !!milestoneDate && milestoneDate < today && ctx.project.status === 'active';
  // Mandat D-288, lot 3, point 7 : le tableau « Temps » (prévu, réalisé, reste) n'est lu que si la méthode suit la charge. Le service ne
  // rend que les éléments que le compte lit, avec un réalisé cumulé par élément. Lecture non permise (`null`) ou en échec (`times.error`,
  // y compris après une lecture réussie : l'ancien tableau n'est plus montré) : non lu, et dit ; jamais lu comme un zéro ni « en cours ».
  const tracksLoad = !!resolveFinanceConfig(ctx.method.definition).config?.workload;
  const times = useQuery(
    () => (tracksLoad && progressShown ? call('timesheets.summary', { projectId: ctx.project.id }) : Promise.resolve(null)),
    [ctx.project.id, tracksLoad, progressShown],
    concerns,
  );
  const timesRead = times.error ? null : (times.data ?? null);
  const timesLoading = tracksLoad && !times.error && times.data === undefined;
  const measures = useMemo(() => computeProgressMeasures(ctx.method.definition, ctx.items, timesRead, excluded), [ctx.method.definition, ctx.items, timesRead, excluded]);
  // Tranche l3-4 : mêmes mesures en indicateurs de comité du jour ; sources « que votre compte lit » s'il ne lit pas chaque élément
  // (aide commune `useReadsEachItem`, la même que la phrase sous le titre du tableau de bord).
  const readsEach = useReadsEachItem(ctx.project);
  const indicators = useMemo(
    () => (readsEach === null ? null : committeeIndicators({ asOf: today, progress: measures.done, measures, readerPartial: !readsEach })),
    [today, measures, readsEach],
  );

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

  // Audit du 18/12/2026 (D2, PIL-02, VIS-03) : l'avancement est dit une fois — une barre et une phrase, avec le pourcentage du
  // portefeuille (même total, FUN-N23, D-422) ; le détail par type, la charge et les indicateurs du jour sont repliés dessous.
  const total = progressTotal(cockpit.progress);
  const totalPct = total.ratio === null ? null : Math.round(total.ratio * 100);
  // « Prochaine action » ne répète pas une entrée déjà listée dans « En retard » (six premières), quand « En retard » est affiché.
  const shown = { retards: true };
  const builtin: Record<DashboardBuiltinCard, () => ReactNode> = {
    avancement: () => (
      <DashboardCard title="Avancement" testId="avancement">
        {cockpit.progress.length === 0 ? (
          <p className="muted small">Aucun élément suivi pour l’instant.</p>
        ) : (
          <>
            <div className="progress" role="progressbar" aria-label="Avancement du projet" aria-valuemin={0} aria-valuemax={100} {...(totalPct === null ? {} : { 'aria-valuenow': totalPct })}>
              <div className="progress-bar" style={{ width: `${totalPct ?? 0}%` }} />
            </div>
            {/* FUN-N23 (D-422) : un seul total, le même que le portefeuille et la liste des projets ; ce qui compte, au survol. */}
            <p className="small cockpit-progress-total" data-testid="avancement-total" title={progressScopeText(ctx.method.definition)}>
              {`${total.done} sur ${plural(total.counted, 'élément terminé', 'éléments terminés')}${totalPct === null ? '' : ` (${totalPct} %)`}`}
              <span className="sr-only">{` (${progressScopeText(ctx.method.definition)})`}</span>
            </p>
          </>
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
        {cockpit.progress.length > 0 && (
          <details className="cockpit-progress-more" data-testid="avancement-detail">
            <summary>Détail par type{measures.unit !== null ? ' et charge' : ''}</summary>
            {/* UX-N06 (C5) : livrables et actions d'abord, puis les autres types. */}
            <ul className="cockpit-progress">{[...progressMain, ...progressRest].map(progressLine)}</ul>
            <ProgressMeasuresList m={measures} timesLoading={timesLoading} indicators={indicators} />
          </details>
        )}
      </DashboardCard>
    ),
    'prochaine-action': () => (
      <DashboardCard
        title="Prochaine action"
        testId="prochaine-action"
        empty={!cockpit.nextAction}
        redundant={shown.retards && !!cockpit.nextAction && cockpit.overdue.slice(0, 6).some((e) => e.id === cockpit.nextAction!.id)}
      >
        {cockpit.nextAction ? (
          <ul className="cockpit-list">
            <EntryLine e={cockpit.nextAction} ctx={ctx} dateLabel="échéance" />
          </ul>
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
        ) : cockpit.nextMeeting ? (
          <ul className="cockpit-list">
            {/* D4 de l'audit du 18/12/2026 (TRV-09) : la page de la réunion, onglet « Préparation », comme la recherche. */}
            <EntryLine
              e={cockpit.nextMeeting}
              ctx={ctx}
              open={() => ctx.showTab('meetings', { meetingId: cockpit.nextMeeting!.id })}
            />
          </ul>
        ) : (
          <p className="muted small">Aucune réunion à venir.</p>
        )}
      </DashboardCard>
    ),
    'prochain-jalon': () => (
      // D2 (PIL-02) : sans étapes ni jalon à venir, l'encart est masqué (nommé dans « Rien à signaler ») ; une méthode sans jalons
      // n'a rien à en dire (masqué sans être nommé).
      <DashboardCard
        title="Prochain jalon"
        testId="prochain-jalon"
        tone={milestoneLate ? 'danger' : undefined}
        empty={!hasPhases && !cockpit.noMilestoneType && !cockpit.nextMilestone}
        redundant={!hasPhases && cockpit.noMilestoneType}
      >
        {hasPhases && phases.data ? (
          phases.data.current ? (
            <p className="small">
              <strong>{phases.data.milestoneLabel}</strong> (fin de l’étape « {phaseLabel(phases.data.current)} »)
              {milestoneDate ? (
                <>
                  {' '}
                  prévu le <strong data-milestone-date>{formatDateFr(milestoneDate)}</strong>
                  {milestoneLate && <strong className="text-danger"> — date dépassée</strong>}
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
        )}
      </DashboardCard>
    ),
    retards: () => (
      <DashboardCard title="En retard" count={cockpit.overdue.length} tone={cockpit.overdue.length ? 'danger' : undefined} testId="retards">
        <EntryList entries={cockpit.overdue} ctx={ctx} empty="Aucun élément en retard." dateLabel="échéance" />
      </DashboardCard>
    ),
    blocages: () => (
      <DashboardCard title="Blocages" count={cockpit.blocked.length} tone={cockpit.blocked.length ? 'warning' : undefined} testId="blocages" empty={cockpit.blocked.length === 0}>
        <EntryList entries={cockpit.blocked} ctx={ctx} empty="Aucun élément bloqué." dateLabel="échéance" />
      </DashboardCard>
    ),
    decisions: () => (
      <DashboardCard title="Décisions attendues" count={cockpit.pendingDecisions.length} testId="decisions" empty={cockpit.pendingDecisions.length === 0}>
        <EntryList entries={cockpit.pendingDecisions} ctx={ctx} empty="Aucune décision en attente." />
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
                <span className="small muted">{w.messages.join(' ; ')}</span>
              </li>
            ))}
          </ul>
        )}
      </DashboardCard>
    ),
    propositions: () => (
      <DashboardCard title="Propositions à valider" count={pending.data?.length ?? 0} testId="propositions" empty={!!pending.data && pending.data.length === 0}>
        {pending.data && pending.data.length > 0 ? (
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
            {pending.data === null ? 'Votre compte ne lit pas les propositions de ce projet.' : 'Aucune proposition en attente de validation.'}
          </p>
        )}
      </DashboardCard>
    ),
    activite: () => (
      // D2 (PIL-02) : trois lignes, puis « Voir tout l’historique » ; sans activité, l'encart est masqué.
      <DashboardCard title="Dernières modifications" testId="activite" empty={!!recent.data && recent.data.length === 0}>
        {recent.data && recent.data.length > 0 ? (
          <ul className="cockpit-list">
            {recent.data.slice(0, RECENT_LINES).map((ev) => {
              const d = describeProjectEvent(ev, ctx.method, byId);
              return (
                <li key={ev.id} className="cockpit-entry">
                  <span>
                    {d.subject} — {d.detail}
                  </span>
                  <span className="small muted">
                    {formatDateTime(ev.at)} · {ev.actorName}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="muted small">{recent.data === null ? 'Votre compte ne lit pas l’historique de ce projet.' : 'Aucune activité.'}</p>
        )}
        {recent.data && recent.data.length > 0 && (
          <button type="button" className="link-button small" onClick={() => ctx.showTab('history')}>
            Voir tout l’historique
          </button>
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
        if (card.kind === 'builtin') return [{ id: `builtin:${card.key}`, label: BUILTIN_LABELS[card.key], render: builtin[card.key] }];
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
  shown.retards = overlay ? applied.shown.includes('builtin:retards') : cards.some((c) => c.id === 'builtin:retards');
  const personalBar = prefs ? (
    <DashboardPersonalization ctx={ctx} cards={cards} overlay={overlay} applied={applied} prefs={prefs} tools={tools} />
  ) : (
    <div className="cockpit-personal-bar" data-print-hide="">
      {tools}
    </div>
  );

  // Audit du 18/12/2026 (D2, VIS-03) : un seul quadrillage à deux colonnes dont les encarts gardent leur hauteur ; les encarts
  // vides sont masqués et nommés sur une ligne « Rien à signaler ». Surcouche personnelle : dans l'ordre de la personne ; méthode
  // qui compose : dans son ordre ; sinon, composition par défaut (`projectDefaultDashboard`, la même que l'export).
  const grid = overlay ? (
    <div className="cockpit-grid" data-testid="cockpit-synthese">
      {applied.shown.map((id) => (
        <Fragment key={id}>
          {applied.added.includes(id) && <span className="sr-only">Nouveau dans la méthode : </span>}
          <div className={applied.added.includes(id) ? 'cockpit-card-new' : undefined} data-card-id={id}>
            {cardById.get(id)!.render()}
          </div>
        </Fragment>
      ))}
    </div>
  ) : composed ? (
    <div className="cockpit-grid" data-testid="cockpit-synthese">
      {composed.cards.map((card, i) => (
        <Fragment key={`${i}-${card.kind}`}>{renderComposed(card, i)}</Fragment>
      ))}
    </div>
  ) : (
    <div className="cockpit-grid" data-testid="cockpit-synthese">
      {cards.map((c) => (
        <Fragment key={c.id}>{c.render()}</Fragment>
      ))}
    </div>
  );
  return (
    <QuietCardsProvider root={() => rootRef.current}>
      {(quiet) => (
        <div ref={rootRef} className={composed ? 'cockpit cockpit-composed' : 'cockpit'} data-dashboard={composed ? 'composed' : 'default'} data-personal={overlay ? 'true' : undefined}>
          <GettingStarted ctx={ctx} />
          {personalBar}
          {quiet.length > 0 && (
            <p className="small muted cockpit-quiet" data-testid="cockpit-rien-a-signaler">
              {quietLineText(quiet)}
            </p>
          )}
          {grid}
        </div>
      )}
    </QuietCardsProvider>
  );
}

/** Tableau de bord : le corps actuel, puis (T8) la section de répartition des cartes du tableau, qui n'est pas un encart de la méthode. */
export function CockpitView({ ctx }: { ctx: ProjectContext }) {
  // EQUIPE-DROITS, relance 1 de 1b, décision (f) : mêmes compteurs que le tableau de bord exporté (BAO-16), même phrase sous le titre pour un
  // compte qui ne lit pas chaque élément du projet (aide commune, sans trace) ; imprimée avec le tableau.
  const readsEach = useReadsEachItem(ctx.project);
  return (
    <div data-print-root="dashboard">
      <PrintHeading title={`Tableau de bord — ${ctx.project.code ? `${ctx.project.code} — ` : ''}${ctx.project.name}`} subtitle={`Imprimé le ${formatDateFr(toIsoDate(new Date()))}`} />
      {readsEach === false && !ctx.project.copy && (
        <p className="small muted" role="note" data-testid="dashboard-partial-read">
          {PARTIAL_READ_DASHBOARD_NOTE}
        </p>
      )}
      <CockpitBody
        ctx={ctx}
        tools={
          <>
            <DashboardExportButton project={ctx.project} definition={ctx.method.definition} moduleData={ctx.moduleData} />
            <PrintButton root="dashboard" />
          </>
        }
      />
      <BoardSpreadSection ctx={ctx} />
    </div>
  );
}
