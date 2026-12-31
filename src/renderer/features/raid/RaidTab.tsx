/**
 * Onglet « RAID » d'un projet (BAO-11 ; UC-17, UC-15 ; audit US-035) : risques, hypothèses, problèmes, dépendances, décisions et
 * actions en un seul endroit,
 * calculés par la fonction pure `computeRaidOverview` sur les éléments déjà chargés du projet. Les niveaux des risques
 * viennent de `risks.register` (aucune seconde règle), lu par `call`.
 *
 * Audit US-020 (FUN-10) : un seul lieu pour les risques. L'ancien onglet « Risques » est fusionné ici : la section « Risques » porte la
 * matrice probabilité × impact (`RaidRiskMatrix`, mêmes risques que la liste), les colonnes de cotation et de traitement du registre (au choix, ERG-12),
 * et le bouton « + Risque » des types de risque que l'en-tête du projet ne porte pas déjà.
 */
import { Fragment, useEffect, useMemo, useState } from 'react';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { RegisterExportButton } from '../../components/print/RegisterExportButton';
import { stateOrder, type SortColumns } from '../../../core/domain/table-sort';
import { formatDateFr } from '../../../core/domain/dates';
import { findType, findWorkflow, typesWithTrait } from '../../../core/domain/method-model';
import { computeDecisions, computeRaidDependencies, computeRaidOverview, countMissingAmong, computeRiskReviews, resolveRaidConfig, type RaidRow, type RaidScope, type RaidSection, type RaidSort as CoreSort } from '../../../core/raid';
import { useQuery } from '../../api/hooks';
import { keepSorts, useAnySorted, useKeptSorts } from '../../components/table-sort/kept-sorts';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { plural } from '../../components/text';
import { SmallWindowGroup } from '../../components/SmallWindowGroup';
import { Button, ErrorBanner, FormField, Spinner } from '../../components/ui';
import { hasTeamRight, itemWritable, projectWritable } from '../../../core/domain/project-writable';
import { OverdueTag, overdueIds } from '../../components/overdue';
import { ItemMenu } from '../projects/item-menu/ItemMenu';
import { useItemChoice, type ItemChoice } from '../projects/item-menu/use-item-choice';
import { StateBadge } from '../projects/StateBadge';
import { loadDecisionLinks, loadDependencies, loadReviewCalendar, loadRiskLevels, loadTreatments, msUntilMidnight, raidToday, type RiskLevels } from './raid-data';
import { treatmentColumn, TreatmentsNote } from './RaidTreatments';
import { computeTreatments, treatmentTypes } from '../../../core/raid/treatments';
import { decisionColumns } from './RaidDecisions';
import { ColumnChooser, shownColumnKeys, useColumnChoice, type RaidColumn } from './RaidColumns';
import { LevelTag } from '../../components/risk-level';
import { MoreRow, useSliced } from '../../components/slice-row';
import { RaidRiskMatrix, RiskTypeChoice } from './RaidRiskMatrix';
import { RaidReviews } from './RaidReviews';
import { DEPENDENCY_COLUMNS, RaidDependenciesSection } from './RaidDependencies';
import { resolveRisksConfig } from '../../../core/risks/config';
import { MethodUpdateNote } from '../projects/MethodUpdateNote';
import type { ProjectContext } from '../types';
import { formatMoney } from '../../../core/finance/format';
import { residualPlaces } from '../../../core/raid/review';
import { computeExposure } from '../../../core/risks/exposure';
import { RiskExposureDetails, RiskFigures, RiskTrendDetails, useBudgetReserve } from './RiskMoney';
import './raid-frise.css';

/** Tri de l'écran (D-517) : « level » place les risques les plus critiques en tête ; les autres sections suivent la date. */
type RaidSort = CoreSort | 'level';

/** Choix de « Tri » qui dit que l'ordre d'un tableau vient de ses titres. */
const BY_COLUMN = 'column';

type Extra = { head: string[]; cells: (r: RaidRow) => React.ReactNode[] };

const NONE = <span className="muted">—</span>;

/** Colonnes d'une source `head` / `cells`, une par titre. */
const columnsOf = (prefix: string, x: Extra | undefined): RaidColumn[] =>
  (x?.head ?? []).map((label, i) => ({ key: `${prefix}${i === 0 ? '' : `-${i}`}`, label, cell: (r) => x!.cells(r)[i] }));

/**
 * Colonnes d'une section, après la référence et le titre. Audit du 21/12/2026 (ERG-12) : `lead` (colonne « Traitement » et ses gestes)
 * vient juste après le titre, pour rester dans la fenêtre même en 1024 × 768. La colonne « Type » n'existe que si la section mêle
 * plusieurs types. Risques (`levels`) : le niveau suit le traitement ; probabilité, impact, criticité et champs de traitement à la fin.
 */
function sectionColumns(section: RaidSection, ctx: ProjectContext, p: { extra?: Extra | undefined; lead?: Extra | undefined; levels?: RiskLevels | undefined }): RaidColumn[] {
  const mixed = new Set(section.rows.map((r) => r.typeKey)).size > 1;
  const risk = riskColumns(p.levels);
  return [
    ...columnsOf('lead', p.lead),
    ...risk.level,
    { key: 'state', label: 'Statut', cell: (r) => <StateBadge workflow={findWorkflow(ctx.method.definition, r.typeKey)} state={r.state} />, sort: { value: (r) => stateOrder(ctx.method.definition, r.typeKey, r.state) } },
    ...(mixed ? [{ key: 'type', label: 'Type', cell: (r: RaidRow) => r.typeLabel, sort: { value: (r: RaidRow) => r.typeLabel } }] : []),
    { key: 'assignee', label: 'Responsable', cell: (r) => r.assignee ?? NONE, sort: { value: (r) => r.assignee } },
    { key: 'date', label: 'Date', cell: (r) => (r.date ? formatDateFr(r.date) : NONE), sort: { value: (r) => r.date } },
    ...columnsOf('extra', p.extra),
    ...risk.rest,
  ];
}

/** Ce tableau, dans ce projet : ses tris sont gardés tant que l'application est ouverte. */
const sortId = (projectId: string, section: string) => `raid ${projectId} ${section}`;
const FIXED_SORTS: SortColumns<RaidRow> = { ref: { value: (r) => r.ref }, title: { value: (r) => r.title } };

/** Tableau d'une section : référence, titre, puis les colonnes données. */
function Rows({ section, ctx, columns, shown, late, choice, ownerUnderTitle = false }: { choice: ItemChoice; section: RaidSection; ctx: ProjectContext; columns: RaidColumn[]; shown: ReadonlySet<string>; /** Éléments en retard, selon la règle du tableau de bord. */ late: ReadonlySet<string>; /** Personne en charge sous le titre tant que sa colonne n'est pas affichée. */ ownerUnderTitle?: boolean }) {
  const visible = columns.filter((c) => shown.has(c.key));
  const sort = useTableSort(sortId(ctx.project.id, section.key), section.rows, { ...FIXED_SORTS, ...Object.fromEntries(visible.flatMap((c) => (c.sort ? [[c.key, c.sort]] : []))) });
  const rows = useSliced()(sort.rows);
  if (section.rows.length === 0) return <p className="muted small">Aucun élément dans cette sélection.</p>;
  const ids = sort.rows.map((r) => r.id);
  return (
    <div className="table-wrap" data-item-menu="">
      <table aria-label={section.label} {...choice.table} className={`table raid-table ${choice.table.className ?? ''}`.trim()}>
        <thead>
          <tr>
            <SortTh by={sort} id="ref" lead={choice.all(ids)}>Réf.</SortTh>
            <SortTh by={sort} id="title" className="col-title">Titre</SortTh>
            {visible.map((c) => (
              <SortTh key={c.key} by={sort} id={c.key}>
                {c.label}
              </SortTh>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.shown.map((r) => (
            <tr key={r.id} data-item-ref={r.ref} data-item-id={r.id} className={choice.chosen(r.id) ? 'is-chosen' : undefined}>
              <td className="ref">
                {choice.one(r.id, ids)}
                <button type="button" className="link-button" aria-label={`${r.ref} ${r.title} — ouvrir la fiche`} onClick={() => ctx.openItem(r.id)}>
                  {r.ref}
                </button>
              </td>
              <td className="raid-title">
                {r.title}
                {late.has(r.id) && !shown.has('date') && <> <OverdueTag compact due={r.date ?? undefined} who={r.assignee} /></>}
                {ownerUnderTitle && !shown.has('assignee') && <span className="raid-owner">{r.assignee ?? 'Sans responsable'}</span>}
              </td>
              {visible.map((c) => (
                <td key={c.key}>
                  {c.cell(r, shown)}
                  {c.key === 'date' && late.has(r.id) && <> <OverdueTag compact due={r.date ?? undefined} who={r.assignee} /></>}
                </td>
              ))}
            </tr>
          ))}
          <MoreRow slice={rows} what="lignes" span={visible.length + 2} />
        </tbody>
      </table>
    </div>
  );
}

/** Risques du plus critique au moins critique (criticité du registre, aucune seconde règle) ; à égalité, l'ordre par date reste. */
function byLevel(section: RaidSection, levels: RiskLevels | undefined): RaidSection {
  if (levels?.status !== 'ready') return section;
  const score = (r: RaidRow) => levels.scores.get(r.id) ?? -1;
  return { ...section, rows: [...section.rows].sort((a, b) => score(b) - score(a)) };
}

/** Risques : mêmes lignes, avec le choix des colonnes (cinq au plus à l'ouverture). */
function RiskRows({ section, ctx, columns, late, choice: chosen }: { choice: ItemChoice; section: RaidSection; ctx: ProjectContext; columns: RaidColumn[]; late: ReadonlySet<string> }) {
  const [choice, setChoice] = useColumnChoice();
  const shown = shownColumnKeys(columns, choice);
  const id = sortId(ctx.project.id, section.key);
  const sorts = useKeptSorts(id);
  const change = (next: typeof choice) => {
    setChoice(next);
    // Une colonne retirée emporte son tri : il ne revient pas avec elle.
    const kept = shownColumnKeys(columns, next);
    keepSorts(id, sorts.filter((s) => s.key in FIXED_SORTS || kept.has(s.key)));
  };
  return (
    <>
      <Rows section={section} ctx={ctx} columns={columns} shown={shown} late={late} choice={chosen} ownerUnderTitle />
      {section.rows.length > 0 && <ColumnChooser columns={columns} shown={shown} choice={choice} onChange={change} />}
    </>
  );
}

/** Colonnes du registre des risques : le niveau ; puis probabilité, impact, criticité et champs de traitement de la méthode. */
function riskColumns(levels: RiskLevels | undefined): { level: RaidColumn[]; rest: RaidColumn[] } {
  if (levels?.status !== 'ready') return { level: [], rest: [] };
  const reg = levels.register;
  return {
    level: [
      {
        key: 'level',
        label: 'Niveau',
        sort: { value: (r) => (levels.rows.get(r.id)?.opportunity ? null : levels.scores.get(r.id)), first: -1 },
        // La criticité accompagne le niveau tant que sa colonne n'est pas affichée : la valeur reste lisible à l'ouverture.
        cell: (r, shown) => {
          if (levels.rows.get(r.id)?.opportunity) return <span className="raid-opportunity">Opportunité</span>;
          const score = levels.scores.get(r.id);
          return (
            <>
              <LevelTag level={levels.levels.get(r.id)} />
              {score != null && !shown.has('score') && (
                <span className="muted small raid-level-score" title={levels.scoreLabel}>
                  ({score})
                </span>
              )}
            </>
          );
        },
      },
    ],
    rest: [
      { key: 'probability', label: reg.matrix?.probabilityLabel ?? 'Probabilité', cell: (r) => levels.rows.get(r.id)?.probability?.label ?? NONE, sort: { value: (r) => levels.rows.get(r.id)?.probability?.rank, first: -1 } },
      { key: 'impact', label: reg.matrix?.impactLabel ?? 'Impact', cell: (r) => levels.rows.get(r.id)?.impact?.label ?? NONE, sort: { value: (r) => levels.rows.get(r.id)?.impact?.rank, first: -1 } },
      { key: 'score', label: levels.scoreLabel, cell: (r) => levels.scores.get(r.id) ?? NONE, sort: { value: (r) => levels.scores.get(r.id), first: -1 } },
      ...reg.treatmentColumns.map((c) => ({
        key: `field:${c.key}`,
        label: c.label,
        cell: (r: RaidRow) => {
          const v = levels.rows.get(r.id)?.treatment.find((t) => t.key === c.key)?.value;
          return v ? <span className="risks-treatment">{v}</span> : NONE;
        },
        sort: { value: (r: RaidRow) => levels.rows.get(r.id)?.treatment.find((t) => t.key === c.key)?.value },
      })),
      ...followedColumns(levels),
    ],
  };
}

/** Colonnes ajoutées par D-570, seulement pour les champs que la méthode suit et qu'un risque au moins remplit. */
function followedColumns(levels: Extract<RiskLevels, { status: 'ready' }>): RaidColumn[] {
  const rows = [...levels.rows.values()];
  const column = (key: 'categoryLabel' | 'cost' | 'delay' | 'proximity', label: string, text: (v: string | number) => string): RaidColumn[] =>
    rows.some((r) => r[key] !== null)
      ? [
          {
            key,
            label,
            cell: (r) => {
              const v = levels.rows.get(r.id)?.[key];
              return v === null || v === undefined ? NONE : text(v);
            },
            sort: { value: (r) => levels.rows.get(r.id)?.[key], first: key === 'cost' || key === 'delay' ? -1 : 1 },
          },
        ]
      : [];
  return [
    ...column('categoryLabel', 'Famille', String),
    ...column('cost', 'Coût s’il arrive', (v) => formatMoney(Number(v))),
    ...column('delay', 'Jours s’il arrive', (v) => String(v)),
    ...column('proximity', 'Date probable', (v) => formatDateFr(String(v))),
  ];
}

function RisksNote({ levels }: { levels: RiskLevels | undefined }) {
  if (!levels) return <Spinner label="Lecture du registre des risques…" />;
  if (levels.status === 'unconfigured') {
    return (
      <div className="small muted" data-risks="non-configure">
        <p>{levels.explanation}</p>
        {levels.issues.length > 0 && (
          <ul>
            {levels.issues.map((m, k) => (
              <li key={k}>{m}</li>
            ))}
          </ul>
        )}
        <p>Dans Méthodes, onglet « Modules », réglez les types de risque, leur probabilité, leur impact et les seuils de niveau.</p>
      </div>
    );
  }
  return null;
}

/** Date du jour du poste, relue à minuit et au retour sur la fenêtre : un onglet laissé ouvert ne garde pas la veille. */
function useRaidToday(): string {
  const [today, setToday] = useState(raidToday);
  useEffect(() => {
    const refresh = () => setToday(raidToday());
    const timer = setTimeout(refresh, msUntilMidnight(new Date()) + 1000);
    window.addEventListener('focus', refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [today]);
  return today;
}

export function RaidTab({ ctx }: { ctx: ProjectContext }) {
  const [scope, setScope] = useState<RaidScope>('open');
  const [sort, setSort] = useState<RaidSort>('level');
  const def = ctx.method.definition;
  const state = useMemo(() => resolveRaidConfig(def), [def]);
  const view = useMemo(() => computeRaidOverview(def, state, ctx.items, { scope, sort: sort === 'level' ? 'date' : sort }), [def, state, ctx.items, scope, sort]);
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === ctx.project.id);
  const [riskType, setRiskType] = useState<string | undefined>(undefined);
  const levels = useQuery(() => loadRiskLevels(ctx.project.id, riskType), [ctx.project.id, riskType], concerns);
  const writable = projectWritable(ctx.project);
  const today = useRaidToday();
  const late = useMemo(() => overdueIds(def, ctx.items, today), [def, ctx.items, today]);
  const reviewsWanted = (state.config?.riskReviews ?? []).length > 0 && levels.data?.status === 'ready';
  const side = useQuery(
    async () => (reviewsWanted ? { calendar: await loadReviewCalendar(ctx.project.id, today) } : null),
    [ctx.project.id, reviewsWanted, today],
    concerns,
  );
  const hasDecisions = view.sections.some((x) => x.key === 'decisions' && x.configured);
  const links = useQuery(async () => (hasDecisions ? loadDecisionLinks(ctx.project.id) : []), [ctx.project.id, hasDecisions], concerns);
  // Lecture des liens en échec : le « Pourquoi » reste affiché, la réunion manquante est dite.
  const decisions = useMemo(
    () => (links.data || links.error ? computeDecisions(def, state.config, ctx.items, links.data ?? null) : null),
    [links.data, links.error, def, state.config, ctx.items],
  );
  const reviews = useMemo(
    () =>
      reviewsWanted && side.data
        ? computeRiskReviews(def, state.config, resolveRisksConfig(def).config, ctx.items, today, side.data.calendar?.calOf ?? null, side.data.calendar?.originOf)
        : null,
    [reviewsWanted, side.data, def, state.config, ctx.items, today],
  );
  // D-570 : case de chaque risque après traitement, tous statuts (la matrice ne garde que les risques affichés).
  const after = useMemo(() => residualPlaces(state.config, ctx.items), [state.config, ctx.items]);
  const exposure = useMemo(() => computeExposure(def, resolveRisksConfig(def).config, state.config, ctx.items), [def, state.config, ctx.items]);
  const budget = useBudgetReserve(ctx, exposure.lines.length > 0);
  const problemTypes = def.objectTypes.filter((t) => (state.config?.problems ?? []).some((p) => p.typeKey === t.key));
  const assumptionTypes = def.objectTypes.filter((t) => (state.config?.assumptions ?? []).some((p) => p.typeKey === t.key));
  const riskTypes = typesWithTrait(def, 'risk');
  // Ce type a déjà son bouton à droite du titre de la page : jamais deux fois le même bouton (D-814).
  const inHeader = riskTypes.find((t) => itemWritable(ctx.project, def, t.key))?.key;
  const createTypes: Partial<Record<RaidSection['key'], typeof riskTypes>> = { risks: riskTypes, problems: problemTypes, assumptions: assumptionTypes };
  // Mandat D-288, X-Q : colonne « Traitement » (liens `relates`) et gestes de chaîne, si la vue a des risques et un type à créer.
  const chainTypes = useMemo(() => treatmentTypes(def, state), [def, state]);
  const hasChains = view.sections.some((x) => x.key === 'risks' && x.configured) && chainTypes.actions.length + chainTypes.problems.length + assumptionTypes.length > 0;
  const treat = useQuery(() => (hasChains ? loadTreatments(ctx.project.id) : Promise.resolve(null)), [ctx.project.id, hasChains], concerns);
  const treatments = useMemo(() => (treat.data ? computeTreatments(def, state, ctx.items, treat.data) : null), [treat.data, def, state, ctx.items]);
  const chainColumn = (key: RaidSection['key']) => treatmentColumn(ctx, key, treatments, chainTypes, writable, state);
  // Audit US-035 : dépendances du projet (règle unique `portfolio.dependencies`).
  const deps = useQuery(() => loadDependencies(ctx.project.id, today), [ctx.project.id, today], (n) => n.length > 0);
  const columnsOfSection = (s: RaidSection): RaidColumn[] =>
    sectionColumns(s, ctx, s.key === 'risks' ? { lead: chainColumn('risks'), levels: levels.data } : s.key === 'decisions' ? { extra: decisions ? decisionColumns(ctx, decisions, writable && (hasTeamRight(ctx.project, 'decisions') || hasTeamRight(ctx.project, 'reunions'))) : undefined } : { lead: chainColumn(s.key) });
  const sortable = new Map<string, ReadonlySet<string>>([
    [sortId(ctx.project.id, 'dependencies'), DEPENDENCY_COLUMNS],
    ...view.sections.filter((s) => s.configured).map((s) => [sortId(ctx.project.id, s.key), new Set([...Object.keys(FIXED_SORTS), ...columnsOfSection(s).map((c) => c.key)])] as const),
  ]);
  const byColumn = useAnySorted(sortable);
  const owner = { project: ctx.project, def, items: ctx.items };
  const choice = useItemChoice([owner], view.sections.flatMap((s) => (s.configured ? s.rows.map((r) => r.id) : [])));
  const dependencies = useMemo(() => (deps.data ? computeRaidDependencies(deps.data.edges, ctx.project.id, scope) : null), [deps.data, ctx.project.id, scope]);

  return (
    <div className="raid" data-raid="vue">
      <MethodUpdateNote ctx={ctx} screen="raid" />
      <SmallWindowGroup label="Sélection et tri" testId="raid-tools">
      <div className="raid-toolbar">
        <FormField label="Sélection" htmlFor="raid-scope">
          <select id="raid-scope" value={scope} onChange={(e) => setScope(e.target.value as RaidScope)}>
            <option value="open">Ouverts (à faire et en cours)</option>
            <option value="all">Tous les statuts (y compris terminés et annulés)</option>
          </select>
        </FormField>
        <FormField label="Tri" htmlFor="raid-sort">
          <select id="raid-sort" value={byColumn ? BY_COLUMN : sort}
            onChange={(e) => {
              if (e.target.value === BY_COLUMN) return;
              for (const id of sortable.keys()) keepSorts(id, []);
              setSort(e.target.value as RaidSort);
            }}
          >
            {byColumn && <option value={BY_COLUMN}>Par la colonne choisie</option>}
            <option value="level">Par niveau de risque, puis par date</option>
            <option value="date">Par date (sans date à la fin)</option>
            <option value="ref">Par référence</option>
          </select>
        </FormField>
        {ctx.items.some((i) => !i.deletedAt && !!findType(ctx.method.definition, i.typeKey)?.traits.includes('risk')) && <RegisterExportButton register="risks" project={ctx.project} />}
      </div>
      </SmallWindowGroup>
      {view.issues.length > 0 && (
        <div className="banner banner-warning" role="status" data-raid="anomalies">
          <strong>La rubrique « RAID » est mal réglée dans la méthode : corrigez-la dans Méthodes, onglet « Modules ».</strong>
          <ul>
            {view.issues.map((i, k) => (
              <li key={k}>{i.message}</li>
            ))}
          </ul>
        </div>
      )}
      {choice.bar}
      <ItemMenu owners={[owner]} onOpen={(i) => ctx.openItem(i.id)} />
      {view.sections.map((s) => {
        // D-1187 : rien encore dans cette partie : son titre et son bouton suffisent.
        const nothing = s.configured && s.total === 0;
        return (
        <Fragment key={s.key}>
        <section className={(nothing || !s.configured) && s.key !== 'risks' ? 'raid-block is-empty' : 'raid-block'} aria-labelledby={`raid-${s.key}-title`} data-raid-section={s.key}>
          <div className="raid-head">
            <h2 id={`raid-${s.key}-title`}>
              {s.label} <span className="muted small">({s.rows.length === s.total ? s.total : `${s.rows.length} sur ${s.total}`})</span>
            </h2>
            {writable && createTypes[s.key]?.filter((t) => t.key !== inHeader && itemWritable(ctx.project, def, t.key)).map((t) => (
              <Button key={t.key} size="sm" onClick={() => ctx.createItem(t.key)}>
                + {t.label}
              </Button>
            ))}
            {s.key === 'decisions' && nothing && (
              <Button size="sm" variant="ghost" data-raid="decisions-registre" onClick={() => ctx.showTab('decisions')}>
                Ouvrir le registre des décisions
              </Button>
            )}
          </div>
          {s.note && <p className="small muted">{s.note}</p>}
          {s.key === 'risks' && levels.error && <ErrorBanner error={levels.error} title="Impossible de lire le registre des risques." />}
          {s.key === 'risks' && s.configured && <RisksNote levels={levels.data} />}
          {s.key === 'risks' && !nothing && levels.data?.status === 'ready' && <RiskFigures register={levels.data.register} exposure={exposure} reviews={reviews} budget={budget} />}
          {s.key === 'risks' && s.configured && treat.error && !treat.data && <TreatmentsNote />}
          {s.key === 'decisions' && s.configured && !nothing && (
            // D-321 : un seul lieu pour toutes les décisions du projet (jalons, visas, réunions comprises) : le registre (D-317).
            <p className="small" data-raid="decisions-registre">
              Cette section ne montre que les décisions saisies comme éléments. Toutes les décisions du projet, jalons et visas compris, sont dans le registre.{' '}
              <Button size="sm" variant="ghost" onClick={() => ctx.showTab('decisions')}>
                Ouvrir le registre des décisions
              </Button>
            </p>
          )}
          {s.key === 'decisions' && !nothing && decisions && (
            <p className="small muted" data-raid="decisions-note">
              {(() => {
                const missing = countMissingAmong(decisions, s.rows.map((r) => r.id));
                return missing > 0 ? `${plural(missing, 'décision affichée sans', 'décisions affichées sans')} « ${decisions.reasonLabel} » (ouvertes et prises ; une décision abandonnée n’est pas signalée). ` : '';
              })()}
              {!decisions.linksRead && 'Les liens de ce projet n’ont pas pu être lus : la réunion de chaque décision n’est pas affichée.'}
            </p>
          )}
          {s.configured &&
            (!nothing || s.key === 'risks') &&
            (s.key === 'risks' ? (
              <RiskRows section={sort === 'level' ? byLevel(s, levels.data) : s} ctx={ctx} late={late} choice={choice} columns={columnsOfSection(s)} />
            ) : (
              (() => {
                const columns = columnsOfSection(s);
                return <Rows section={s} ctx={ctx} late={late} choice={choice} columns={columns} shown={new Set(columns.map((c) => c.key))} />;
              })()
            ))}
          {/* D-517 : la liste d'abord (quel risque, quel niveau, qui), la matrice ensuite. */}
          {s.key === 'risks' && s.configured && !nothing && levels.data?.status === 'ready' && (
            <>
              <RiskTypeChoice register={levels.data.register} onChange={setRiskType} />
              <RaidRiskMatrix register={levels.data.register} rows={levels.data.rows} shownIds={s.rows.map((r) => r.id)} after={after} ctx={ctx} />
              <RiskExposureDetails ctx={ctx} exposure={exposure} budget={budget} writable={writable && hasTeamRight(ctx.project, 'budget')} />
              <RiskTrendDetails ctx={ctx} register={levels.data.register} today={today} currency={budget.currency} />
            </>
          )}
          {s.key === 'risks' && !nothing && reviews && side.data && <RaidReviews ctx={ctx} reviews={reviews} today={today} writable={projectWritable(ctx.project, 'risques')} />}
        </section>
        {s.key === 'problems' && <RaidDependenciesSection ctx={ctx} data={dependencies} unreadable={deps.data?.unreadable} loading={deps.loading} error={deps.error} />}
        </Fragment>
        );
      })}
      <p className="small muted">
        {plural(view.sections.reduce((n, s) => n + s.rows.length, 0), 'élément affiché', 'éléments affichés')} ; chaque élément n’apparaît qu’une fois (ordre : risque, hypothèse, problème,
        décision, action).
      </p>
    </div>
  );
}
