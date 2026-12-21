/**
 * Onglet « RAID » d'un projet (BAO-11 ; UC-17, UC-15 ; audit US-035) : risques, hypothèses, problèmes, dépendances, décisions et
 * actions en un seul endroit,
 * calculés par la fonction pure `computeRaidOverview` sur les éléments déjà chargés du projet. Les niveaux des risques
 * viennent de `risks.register` (aucune seconde règle), lu par `call` ; registre non lu : la section le dit.
 *
 * Audit du 18/12/2026 (REG-04) : les décisions n'ont qu'une liste, le registre (D-317). La section « Décisions » du RAID n'est plus
 * qu'un lien « Voir les décisions (N) » vers lui ; le « pourquoi » manquant et la réunion de chaque décision y sont montrés.
 *
 * Audit US-020 (FUN-10) : un seul lieu pour les risques. L'ancien onglet « Risques » est fusionné ici : la section « Risques » porte la
 * matrice probabilité × impact (`RaidRiskMatrix`, mêmes risques que la liste), les colonnes de cotation et de traitement du registre.
 *
 * Chantier D3 de l'audit du 18/12/2026 (REG-02, TRV-13, PAR-07) : la page s'ouvre sur la liste courte des risques (cinq colonnes,
 * les plus graves d'abord) ; matrice et tableau de cotation et de traitement sont repliés dessous ; les autres sections vides sont
 * repliées ; la section « Actions » n'est plus affichée (les actions se suivent dans « Tâches », celles qui traitent un risque restent
 * lisibles dans la colonne « Traitement ») ; un seul bouton de création de risque, celui de l'en-tête (« + Risque », D-434).
 *
 * Chantier D6 de l'audit du 18/12/2026 (REG-01, D-479) : une méthode qui montre cet écran en version simple (Méthode simple 1.15.0,
 * `modules.menu`), outils avancés éteints, n'affiche que la liste des risques : ni matrice, ni section « Décisions » (rubrique à part),
 * ni hypothèses, problèmes ou dépendances tant que le projet n'en a pas. Ceux qui existent restent affichés : rien ne se perd.
 */
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { formatDateFr } from '../../../core/domain/dates';
import { findWorkflow } from '../../../core/domain/method-model';
import { computeRaidDependencies, computeRaidOverview, computeRiskReviews, resolveRaidConfig, type RaidScope, type RaidSection, type RaidSort } from '../../../core/raid';
import { useQuery } from '../../api/hooks';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Spinner } from '../../components/ui';
import { projectWritable } from '../../../core/domain/project-writable';
import { StateBadge } from '../projects/StateBadge';
import { call } from '../../api/client';
import { canWrite, loadDependencies, loadReviewCalendar, loadRiskLevels, loadTreatments, msUntilMidnight, raidToday, type RiskLevels } from './raid-data';
import { treatmentColumn, TreatmentsNote } from './RaidTreatments';
import { computeTreatments, treatmentTypes } from '../../../core/raid/treatments';
import { RaidRiskMatrix, RiskTypeChoice } from './RaidRiskMatrix';
import { byLevel, RiskDetail, RiskList, type Extra } from './RaidRiskList';
import { RaidReviews } from './RaidReviews';
import { RaidDependenciesSection } from './RaidDependencies';
import { RaidColumnsChoice, useRaidColumns, type RaidColumn } from './RaidColumns';
import { resolveRisksConfig } from '../../../core/risks/config';
import type { ProjectContext } from '../types';
import { createLabel } from '../../components/page-action';
import { useSimpleScreen } from '../projects/advanced-tools';

/** Ordre d'importance des colonnes de base (audit du 18/12/2026, VIS-08) : référence, titre, statut, puis personne, date et type. */
const BASE_COLS: RaidColumn[] = [
  { head: 'Réf.', prio: 0 },
  { head: 'Titre', prio: 1 },
  { head: 'Type', prio: 7 },
  { head: 'Statut', prio: 2 },
  { head: 'Personne en charge', prio: 5 },
  { head: 'Date', prio: 6 },
];

/**
 * Tableau d'une section (hypothèses, problèmes, décisions, actions). VIS-08 : six colonnes visibles d'office ; les autres
 * restent dans le tableau, masquées (`hidden`), et s'affichent par « Colonnes… ».
 */
function Rows({ section, ctx, extra }: { section: RaidSection; ctx: ProjectContext; extra?: Extra | undefined }) {
  const cols: RaidColumn[] = [...BASE_COLS, ...(extra?.head ?? []).map((h) => ({ head: h, prio: 3 }))];
  const columns = useRaidColumns(section.key, cols);
  if (section.rows.length === 0) return <p className="muted small">Aucun élément dans cette sélection.</p>;
  const hide = (i: number) => !columns.shown.has(i);
  const n = BASE_COLS.length;
  return (
    <>
      <RaidColumnsChoice section={section.key} cols={cols} columns={columns} />
      <div className="table-wrap">
        <table className="table raid-table">
          <thead>
            <tr>
              {cols.map((c, i) => (
                <th scope="col" key={c.head} hidden={hide(i)} className={i === 1 ? 'raid-title' : undefined}>
                  {c.head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {section.rows.map((r) => (
              <tr key={r.id} data-item-ref={r.ref}>
                <td className="ref">
                  <button type="button" className="link-button" aria-label={`${r.ref} ${r.title} — ouvrir la fiche`} onClick={() => ctx.openItem(r.id)}>
                    {r.ref}
                  </button>
                </td>
                <td className="raid-title">{r.title}</td>
                <td hidden={hide(2)}>{r.typeLabel}</td>
                <td hidden={hide(3)}>
                  <StateBadge workflow={findWorkflow(ctx.method.definition, r.typeKey)} state={r.state} />
                </td>
                <td hidden={hide(4)} className="cell-person">
                  {r.assignee ?? <span className="muted">—</span>}
                </td>
                <td hidden={hide(5)}>{r.date ? formatDateFr(r.date) : <span className="muted">—</span>}</td>
                {extra?.cells(r).map((c, i) => (
                  <td key={i} hidden={hide(n + i)}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Colonnes ajoutées bout à bout (niveaux du registre, puis « Traitement ») ; `undefined` si aucune. */
function joinExtra(...parts: (Extra | undefined)[]): Extra | undefined {
  const present = parts.filter((x): x is Extra => x !== undefined);
  if (present.length === 0) return undefined;
  return { head: present.flatMap((x) => x.head), cells: (r) => present.flatMap((x) => x.cells(r)) };
}

/** Colonnes du registre des risques : probabilité, impact, criticité, puis les champs de traitement de la méthode (le niveau est dans la liste). */
function RisksExtra(levels: RiskLevels | undefined): Extra | undefined {
  if (levels?.status !== 'ready') return undefined;
  const reg = levels.register;
  const none = <span className="muted">—</span>;
  return {
    head: [reg.matrix?.probabilityLabel ?? 'Probabilité', reg.matrix?.impactLabel ?? 'Impact', levels.scoreLabel, ...reg.treatmentColumns.map((c) => c.label)],
    cells: (r) => {
      const row = levels.rows.get(r.id);
      return [
        row?.probability?.label ?? none,
        row?.impact?.label ?? none,
        levels.scores.get(r.id) ?? none,
        ...reg.treatmentColumns.map((c) => {
          const v = row?.treatment.find((t) => t.key === c.key)?.value;
          return v ? <span className="risks-treatment">{v}</span> : none;
        }),
      ];
    },
  };
}

function RisksNote({ levels }: { levels: RiskLevels | undefined }) {
  if (!levels) return <Spinner label="Lecture du registre des risques…" />;
  if (levels.status === 'denied') {
    return (
      <p className="small muted" data-raid="risques-sans-droit">
        Votre compte ne peut pas lire le registre des risques de ce projet : la criticité, le niveau et les revues ne sont pas affichés.
      </p>
    );
  }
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
        <p>Un bloc « modules.risks » de la méthode désigne les types de risque, les champs de probabilité, d’impact et de criticité, et les seuils de niveau (Méthodes, onglet « Modules »).</p>
      </div>
    );
  }
  return null;
}

/**
 * Section repliable (D3, PAR-07) : ouverte quand elle montre au moins une ligne, repliée sinon ; le titre (et son nombre) reste
 * lisible dans le résumé. `data-raid-section` garde la clé de la section, comme avant.
 */
export function FoldSection({ sectionKey, title, open, children }: { sectionKey: string; title: ReactNode; open: boolean; children: ReactNode }) {
  return (
    <section className="raid-block" aria-labelledby={`raid-${sectionKey}-title`} data-raid-section={sectionKey}>
      <details className="raid-fold" open={open}>
        <summary>
          <h2 id={`raid-${sectionKey}-title`}>{title}</h2>
        </summary>
        {children}
      </details>
    </section>
  );
}

/** Tri de l'écran : ceux de la vue (`date`, `ref`), plus « par niveau » pour les risques (les autres sections suivent alors la date). */
type ScreenSort = RaidSort | 'level';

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
  const [sort, setSort] = useState<ScreenSort>('level');
  const def = ctx.method.definition;
  const simple = useSimpleScreen('raid');
  const state = useMemo(() => resolveRaidConfig(def), [def]);
  const view = useMemo(() => computeRaidOverview(def, state, ctx.items, { scope, sort: sort === 'level' ? 'date' : sort }), [def, state, ctx.items, scope, sort]);
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === ctx.project.id || x.entityKind.startsWith('access'));
  const [riskType, setRiskType] = useState<string | undefined>(undefined);
  const levels = useQuery(() => loadRiskLevels(ctx.project.id, riskType), [ctx.project.id, riskType], concerns);
  const writable = projectWritable(ctx.project);
  const today = useRaidToday();
  // Boutons « + Hypothèse », « + Problème » (D1) : seulement si le droit de créer est « oui » ; le risque se crée par le bouton de l'en-tête (D3, D-434).
  const create = useQuery(async () => writable && (await canWrite('items.create', ctx.project.id)), [ctx.project.id, writable], concerns);
  const reviewsWanted = (state.config?.riskReviews ?? []).length > 0 && levels.data?.status === 'ready';
  const side = useQuery(
    async () => (reviewsWanted ? { calendar: await loadReviewCalendar(ctx.project.id, today), canReview: writable && (await canWrite('items.update', ctx.project.id)) } : null),
    [ctx.project.id, reviewsWanted, writable, today],
    concerns,
  );
  // REG-04 : le nombre du lien vers le registre est celui du registre (décisions, jalons et visas), pas celui des seuls éléments.
  const hasDecisions = view.sections.some((x) => x.key === 'decisions' && x.configured);
  const registered = useQuery(
    async () => (hasDecisions ? (await call('decisions.register', { projectId: ctx.project.id })).entries.length : null),
    [ctx.project.id, hasDecisions, ctx.items],
    concerns,
  );
  const reviews = useMemo(
    () =>
      reviewsWanted && side.data
        ? computeRiskReviews(def, state.config, resolveRisksConfig(def).config, ctx.items, today, side.data.calendar?.calOf ?? null, side.data.calendar?.originOf)
        : null,
    [reviewsWanted, side.data, def, state.config, ctx.items, today],
  );
  const problemTypes = def.objectTypes.filter((t) => (state.config?.problems ?? []).some((p) => p.typeKey === t.key));
  const assumptionTypes = def.objectTypes.filter((t) => (state.config?.assumptions ?? []).some((p) => p.typeKey === t.key));
  // Mandat D-288, X-Q : colonne « Traitement » (liens `relates`) et gestes de chaîne, si la vue a des risques et un type à créer.
  const chainTypes = useMemo(() => treatmentTypes(def, state), [def, state]);
  const hasChains = view.sections.some((x) => x.key === 'risks' && x.configured) && chainTypes.actions.length + chainTypes.problems.length + assumptionTypes.length > 0;
  const treat = useQuery(() => (hasChains ? loadTreatments(ctx.project.id, writable) : Promise.resolve(null)), [ctx.project.id, hasChains, writable], concerns);
  const treatments = useMemo(() => (treat.data?.links ? computeTreatments(def, state, ctx.items, treat.data.links) : null), [treat.data, def, state, ctx.items]);
  const chainColumn = (key: RaidSection['key']) => treatmentColumn(ctx, key, treatments, treat.data, chainTypes, writable, state);
  // Audit US-035 : dépendances du projet (règle unique `portfolio.dependencies`), lues sans trace ; sans droit, rien n'est appelé.
  const deps = useQuery(() => loadDependencies(ctx.project.id, today), [ctx.project.id, today], (n) => n.length > 0);
  const dependencies = useMemo(() => (deps.data ? computeRaidDependencies(deps.data.edges, ctx.project.id, scope) : null), [deps.data, ctx.project.id, scope]);
  // D3 (REG-02) : sans la section « Actions » ; risques du plus grave au moins grave quand le tri est « par niveau » et le registre lu.
  const scores = levels.data?.status === 'ready' ? levels.data.scores : null;
  // D6 (D-479) : version simple — la section « Décisions » (rubrique à part) et les sections sans aucun élément ne sont pas montrées.
  const sections = useMemo(
    () =>
      view.sections
        .filter((x) => x.key !== 'actions' && !(simple && (x.key === 'decisions' || (x.key !== 'risks' && x.total === 0))))
        .map((x) => (x.key === 'risks' && sort === 'level' && scores ? { ...x, rows: byLevel(x.rows, scores) } : x)),
    [view.sections, sort, scores, simple],
  );
  const showDependencies = !simple || (dependencies?.total ?? 0) > 0;

  return (
    <div className="raid" data-raid="vue">
      {/* Audit du 18/12/2026 (REG-03) : le mot de spécialiste expliqué en une phrase ; les méthodes déjà publiées citent encore « RAID ». */}
      {simple ? (
        <p className="small muted" data-raid="intro">
          Ce qui pourrait mal tourner dans le projet, du plus grave au moins grave. Hypothèses, problèmes et dépendances : « Afficher les outils avancés », en bas du menu du projet.
        </p>
      ) : (
        <p className="small muted" data-raid="intro">
          Ce qui pourrait mal tourner (risques), ce que l’on suppose sans l’avoir vérifié (hypothèses), ce qui pose déjà problème et ce dont le projet dépend.
          Ancien nom de la rubrique : « RAID ».
        </p>
      )}
      <div className="raid-toolbar">
        <FormField label="Sélection" htmlFor="raid-scope">
          <select id="raid-scope" value={scope} onChange={(e) => setScope(e.target.value as RaidScope)}>
            <option value="open">Ouverts (ni terminés ni annulés)</option>
            <option value="all">Tous les statuts (y compris terminés et annulés)</option>
          </select>
        </FormField>
        <FormField label="Tri" htmlFor="raid-sort">
          <select id="raid-sort" value={sort} onChange={(e) => setSort(e.target.value as ScreenSort)}>
            <option value="level">Par niveau (les plus graves d’abord)</option>
            <option value="date">Par date (sans date à la fin)</option>
            <option value="ref">Par référence</option>
          </select>
        </FormField>
      </div>
      {view.issues.length > 0 && (
        <div className="banner banner-warning" role="status" data-raid="anomalies">
          <strong>Le bloc « modules.raid » de la méthode est invalide.</strong>
          <ul>
            {view.issues.map((i, k) => (
              <li key={k}>
                <code>{i.path}</code> : {i.message}
              </li>
            ))}
          </ul>
        </div>
      )}
      {sections.map((s) => {
        const count = <span className="muted small">({s.rows.length === s.total ? s.total : `${s.rows.length} sur ${s.total}`})</span>;
        if (s.key === 'risks') {
          const extra = joinExtra(RisksExtra(levels.data), chainColumn('risks'));
          const ready = levels.data?.status === 'ready' ? levels.data : null;
          return (
            <section key={s.key} className="raid-block" aria-labelledby="raid-risks-title" data-raid-section="risks">
              <h2 id="raid-risks-title">
                {s.label} {count}
              </h2>
              {s.note && <p className="small muted">{s.note}</p>}
              {levels.error && <ErrorBanner error={levels.error} title="Impossible de lire le registre des risques." />}
              {s.configured && <RisksNote levels={levels.data} />}
              {s.configured && <RiskList section={s} ctx={ctx} levels={levels.data} />}
              {s.configured && ready && s.rows.length > 0 && !simple && (
                <details className="raid-fold raid-fold-sub" data-raid="matrice-repliee">
                  <summary>Voir la matrice des risques (tableau de couleurs)</summary>
                  <RiskTypeChoice register={ready.register} onChange={setRiskType} />
                  <RaidRiskMatrix register={ready.register} rows={ready.rows} shownIds={s.rows.map((r) => r.id)} ctx={ctx} />
                </details>
              )}
              {s.configured && <TreatmentsNote data={treat.data} />}
              {s.configured && extra && s.rows.length > 0 && (
                <details className="raid-fold raid-fold-sub" data-raid="cotation-repliee">
                  <summary>Voir la cotation et le traitement de chaque risque</summary>
                  <RiskDetail section={s} ctx={ctx} extra={extra} />
                </details>
              )}
              {reviews && side.data && <RaidReviews ctx={ctx} reviews={reviews} today={today} canReview={side.data.canReview} />}
            </section>
          );
        }
        if (s.key === 'decisions') {
          // D-321, REG-04 (D-471) : un seul lieu pour toutes les décisions du projet (jalons, visas, réunions comprises) : le registre
          // (D-317). La section n'est plus qu'un bouton vers lui ; sans type de décision, la note de la vue le dit.
          return (
            <section key={s.key} className="raid-block" aria-labelledby="raid-decisions-title" data-raid-section="decisions">
              <h2 id="raid-decisions-title">{s.label}</h2>
              {s.configured ? (
                <p data-raid="decisions-registre">
                  <Button size="sm" onClick={() => ctx.showTab('decisions')}>
                    {typeof registered.data === 'number' ? `Voir les décisions (${registered.data})` : 'Voir les décisions'}
                  </Button>
                </p>
              ) : (
                s.note && <p className="small muted">{s.note}</p>
              )}
            </section>
          );
        }
        return (
          <Fragment key={s.key}>
            <FoldSection sectionKey={s.key} open={s.rows.length > 0} title={<>{s.label} {count}</>}>
              {s.note && <p className="small muted">{s.note}</p>}
              {(s.key === 'problems' || s.key === 'assumptions') && create.data === true && (
                <div className="raid-create">
                  {(s.key === 'problems' ? problemTypes : assumptionTypes).map((t) => (
                    <Button key={t.key} onClick={() => ctx.createItem(t.key)}>
                      {createLabel(t.label)}
                    </Button>
                  ))}
                </div>
              )}
              {s.configured && (
                <Rows
                  section={s}
                  ctx={ctx}
                  extra={chainColumn(s.key)}
                />
              )}
            </FoldSection>
            {s.key === 'problems' && showDependencies && <RaidDependenciesSection ctx={ctx} data={dependencies} loading={deps.loading} error={deps.error} denied={deps.data === null && !deps.loading && !deps.error} />}
          </Fragment>
        );
      })}
      {/* D6 : version simple sans section « Problèmes » (aucun problème) — les dépendances existantes restent montrées. */}
      {simple && showDependencies && !sections.some((x) => x.key === 'problems') && (
        <RaidDependenciesSection ctx={ctx} data={dependencies} loading={deps.loading} error={deps.error} denied={deps.data === null && !deps.loading && !deps.error} />
      )}
      {!simple && <p className="small muted">
        {plural(sections.reduce((n, s) => n + (s.key === 'decisions' ? 0 : s.rows.length), 0), 'élément affiché', 'éléments affichés')} ; chaque élément n’apparaît qu’une
        fois (ordre : risque, hypothèse, problème ; les décisions sont dans le registre). Les tâches se suivent dans « Tâches » ; celles qui traitent un risque se lisent aussi dans « Voir la cotation et le traitement ».
      </p>}
    </div>
  );
}
