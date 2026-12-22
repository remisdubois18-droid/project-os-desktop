/**
 * Onglet « RAID » d'un projet (BAO-11 ; UC-17, UC-15 ; audit US-035) : risques, hypothèses, problèmes, dépendances, décisions et
 * actions en un seul endroit,
 * calculés par la fonction pure `computeRaidOverview` sur les éléments déjà chargés du projet. Les niveaux des risques
 * viennent de `risks.register` (aucune seconde règle), lu par `call` ; registre non lu : la section le dit.
 *
 * Audit US-020 (FUN-10) : un seul lieu pour les risques. L'ancien onglet « Risques » est fusionné ici : la section « Risques » porte la
 * matrice probabilité × impact (`RaidRiskMatrix`, mêmes risques que la liste), les colonnes de cotation et de traitement du registre (au choix, ERG-12),
 * et le bouton « Nouvel élément » du type de risque.
 */
import { Fragment, useEffect, useMemo, useState } from 'react';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { formatDateFr } from '../../../core/domain/dates';
import { findWorkflow, typesWithTrait } from '../../../core/domain/method-model';
import { computeDecisions, computeRaidDependencies, computeRaidOverview, countMissingAmong, computeRiskReviews, resolveRaidConfig, type RaidRow, type RaidScope, type RaidSection, type RaidSort } from '../../../core/raid';
import { useQuery } from '../../api/hooks';
import { plural } from '../../components/text';
import { SmallWindowGroup } from '../../components/SmallWindowGroup';
import { Button, ErrorBanner, FormField, Spinner } from '../../components/ui';
import { projectWritable } from '../../../core/domain/project-writable';
import { StateBadge } from '../projects/StateBadge';
import { canWrite, loadDecisionLinks, loadDependencies, loadReviewCalendar, loadRiskLevels, loadTreatments, msUntilMidnight, raidToday, type RiskLevels } from './raid-data';
import { treatmentColumn, TreatmentsNote } from './RaidTreatments';
import { computeTreatments, treatmentTypes } from '../../../core/raid/treatments';
import { decisionColumns } from './RaidDecisions';
import { ColumnChooser, shownColumnKeys, useColumnChoice, type RaidColumn } from './RaidColumns';
import { LevelTag, RaidRiskMatrix, RiskTypeChoice } from './RaidRiskMatrix';
import { RaidReviews } from './RaidReviews';
import { RaidDependenciesSection } from './RaidDependencies';
import { resolveRisksConfig } from '../../../core/risks/config';
import type { ProjectContext } from '../types';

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
    { key: 'state', label: 'État', cell: (r) => <StateBadge workflow={findWorkflow(ctx.method.definition, r.typeKey)} state={r.state} /> },
    ...(mixed ? [{ key: 'type', label: 'Type', cell: (r: RaidRow) => r.typeLabel }] : []),
    { key: 'assignee', label: 'Personne en charge', cell: (r) => r.assignee ?? NONE },
    { key: 'date', label: 'Date', cell: (r) => (r.date ? formatDateFr(r.date) : NONE) },
    ...columnsOf('extra', p.extra),
    ...risk.rest,
  ];
}

/** Tableau d'une section : référence, titre, puis les colonnes données. */
function Rows({ section, ctx, columns, shown }: { section: RaidSection; ctx: ProjectContext; columns: RaidColumn[]; shown: ReadonlySet<string> }) {
  if (section.rows.length === 0) return <p className="muted small">Aucun élément dans cette sélection.</p>;
  const visible = columns.filter((c) => shown.has(c.key));
  return (
    <div className="table-wrap">
      <table aria-label={section.label} className="table raid-table">
        <thead>
          <tr>
            <th scope="col">Réf.</th>
            <th scope="col">Titre</th>
            {visible.map((c) => (
              <th scope="col" key={c.key}>
                {c.label}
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
              <td>{r.title}</td>
              {visible.map((c) => (
                <td key={c.key}>{c.cell(r, shown)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Risques : mêmes lignes, avec le choix des colonnes (cinq au plus à l'ouverture). */
function RiskRows({ section, ctx, columns }: { section: RaidSection; ctx: ProjectContext; columns: RaidColumn[] }) {
  const [choice, setChoice] = useColumnChoice();
  const shown = shownColumnKeys(columns, choice);
  return (
    <>
      {section.rows.length > 0 && <ColumnChooser columns={columns} shown={shown} choice={choice} onChange={setChoice} />}
      <Rows section={section} ctx={ctx} columns={columns} shown={shown} />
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
        // La criticité accompagne le niveau tant que sa colonne n'est pas affichée : la valeur reste lisible à l'ouverture.
        cell: (r, shown) => {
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
      { key: 'probability', label: reg.matrix?.probabilityLabel ?? 'Probabilité', cell: (r) => levels.rows.get(r.id)?.probability?.label ?? NONE },
      { key: 'impact', label: reg.matrix?.impactLabel ?? 'Impact', cell: (r) => levels.rows.get(r.id)?.impact?.label ?? NONE },
      { key: 'score', label: levels.scoreLabel, cell: (r) => levels.scores.get(r.id) ?? NONE },
      ...reg.treatmentColumns.map((c) => ({
        key: `field:${c.key}`,
        label: c.label,
        cell: (r: RaidRow) => {
          const v = levels.rows.get(r.id)?.treatment.find((t) => t.key === c.key)?.value;
          return v ? <span className="risks-treatment">{v}</span> : NONE;
        },
      })),
    ],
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
  const [sort, setSort] = useState<RaidSort>('date');
  const def = ctx.method.definition;
  const state = useMemo(() => resolveRaidConfig(def), [def]);
  const view = useMemo(() => computeRaidOverview(def, state, ctx.items, { scope, sort }), [def, state, ctx.items, scope, sort]);
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === ctx.project.id || x.entityKind.startsWith('access'));
  const [riskType, setRiskType] = useState<string | undefined>(undefined);
  const levels = useQuery(() => loadRiskLevels(ctx.project.id, riskType), [ctx.project.id, riskType], concerns);
  const writable = projectWritable(ctx.project);
  const today = useRaidToday();
  // Bouton « Nouvel élément » : seulement si le droit de créer est « oui » (un Observateur ne le voit pas, rien n'est appelé).
  const create = useQuery(async () => writable && (await canWrite('items.create', ctx.project.id)), [ctx.project.id, writable], concerns);
  const reviewsWanted = (state.config?.riskReviews ?? []).length > 0 && levels.data?.status === 'ready';
  const side = useQuery(
    async () => (reviewsWanted ? { calendar: await loadReviewCalendar(ctx.project.id, today), canReview: writable && (await canWrite('items.update', ctx.project.id)) } : null),
    [ctx.project.id, reviewsWanted, writable, today],
    concerns,
  );
  const hasDecisions = view.sections.some((x) => x.key === 'decisions' && x.configured);
  const links = useQuery(
    async () =>
      hasDecisions
        ? {
            links: await loadDecisionLinks(ctx.project.id),
            create: writable && (await canWrite('links.create', ctx.project.id)),
            remove: writable && (await canWrite('links.delete', ctx.project.id)),
          }
        : null,
    [ctx.project.id, hasDecisions, writable],
    concerns,
  );
  const decisions = useMemo(() => (links.data ? computeDecisions(def, state.config, ctx.items, links.data.links) : null), [links.data, def, state.config, ctx.items]);
  const reviews = useMemo(
    () =>
      reviewsWanted && side.data
        ? computeRiskReviews(def, state.config, resolveRisksConfig(def).config, ctx.items, today, side.data.calendar?.calOf ?? null, side.data.calendar?.originOf)
        : null,
    [reviewsWanted, side.data, def, state.config, ctx.items, today],
  );
  const problemTypes = def.objectTypes.filter((t) => (state.config?.problems ?? []).some((p) => p.typeKey === t.key));
  const assumptionTypes = def.objectTypes.filter((t) => (state.config?.assumptions ?? []).some((p) => p.typeKey === t.key));
  const riskTypes = typesWithTrait(def, 'risk');
  // Mandat D-288, X-Q : colonne « Traitement » (liens `relates`) et gestes de chaîne, si la vue a des risques et un type à créer.
  const chainTypes = useMemo(() => treatmentTypes(def, state), [def, state]);
  const hasChains = view.sections.some((x) => x.key === 'risks' && x.configured) && chainTypes.actions.length + chainTypes.problems.length + assumptionTypes.length > 0;
  const treat = useQuery(() => (hasChains ? loadTreatments(ctx.project.id, writable) : Promise.resolve(null)), [ctx.project.id, hasChains, writable], concerns);
  const treatments = useMemo(() => (treat.data?.links ? computeTreatments(def, state, ctx.items, treat.data.links) : null), [treat.data, def, state, ctx.items]);
  const chainColumn = (key: RaidSection['key']) => treatmentColumn(ctx, key, treatments, treat.data, chainTypes, writable, state);
  // Audit US-035 : dépendances du projet (règle unique `portfolio.dependencies`), lues sans trace ; sans droit, rien n'est appelé.
  const deps = useQuery(() => loadDependencies(ctx.project.id, today), [ctx.project.id, today], (n) => n.length > 0);
  const dependencies = useMemo(() => (deps.data ? computeRaidDependencies(deps.data.edges, ctx.project.id, scope) : null), [deps.data, ctx.project.id, scope]);

  return (
    <div className="raid" data-raid="vue">
      <SmallWindowGroup label="Sélection et tri" testId="raid-tools">
      <div className="raid-toolbar">
        <FormField label="Sélection" htmlFor="raid-scope">
          <select id="raid-scope" value={scope} onChange={(e) => setScope(e.target.value as RaidScope)}>
            <option value="open">Ouverts (à faire et en cours)</option>
            <option value="all">Tous les états (y compris terminés et annulés)</option>
          </select>
        </FormField>
        <FormField label="Tri" htmlFor="raid-sort">
          <select id="raid-sort" value={sort} onChange={(e) => setSort(e.target.value as RaidSort)}>
            <option value="date">Par date (sans date à la fin)</option>
            <option value="ref">Par référence</option>
          </select>
        </FormField>
      </div>
      </SmallWindowGroup>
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
      {view.sections.map((s) => (
        <Fragment key={s.key}>
        <section className="raid-block" aria-labelledby={`raid-${s.key}-title`} data-raid-section={s.key}>
          <h2 id={`raid-${s.key}-title`}>
            {s.label} <span className="muted small">({s.rows.length === s.total ? s.total : `${s.rows.length} sur ${s.total}`})</span>
          </h2>
          {s.note && <p className="small muted">{s.note}</p>}
          {(s.key === 'problems' || s.key === 'assumptions') && create.data === true && (
            <div className="raid-create">
              {(s.key === 'problems' ? problemTypes : assumptionTypes).map((t) => (
                <Button key={t.key} onClick={() => ctx.createItem(t.key)}>
                  Nouvel élément : {t.label}
                </Button>
              ))}
            </div>
          )}
          {s.key === 'risks' && create.data === true && (
            <div className="raid-create">
              {riskTypes.map((t) => (
                <Button key={t.key} onClick={() => ctx.createItem(t.key)}>
                  Nouvel élément : {t.label}
                </Button>
              ))}
            </div>
          )}
          {s.key === 'risks' && levels.error && <ErrorBanner error={levels.error} title="Impossible de lire le registre des risques." />}
          {s.key === 'risks' && s.configured && <RisksNote levels={levels.data} />}
          {s.key === 'risks' && s.configured && levels.data?.status === 'ready' && (
            <>
              <RiskTypeChoice register={levels.data.register} onChange={setRiskType} />
              <RaidRiskMatrix register={levels.data.register} rows={levels.data.rows} shownIds={s.rows.map((r) => r.id)} ctx={ctx} />
            </>
          )}
          {s.key === 'risks' && s.configured && <TreatmentsNote data={treat.data} />}
          {s.key === 'decisions' && s.configured && (
            // D-321 : un seul lieu pour toutes les décisions du projet (jalons, visas, réunions comprises) : le registre (D-317).
            <p className="small" data-raid="decisions-registre">
              Cette section ne montre que les décisions saisies comme éléments. Toutes les décisions du projet, jalons et visas compris, sont dans le registre.{' '}
              <Button size="sm" variant="ghost" onClick={() => ctx.showTab('decisions')}>
                Ouvrir le registre des décisions
              </Button>
            </p>
          )}
          {s.key === 'decisions' && decisions && (
            <p className="small muted" data-raid="decisions-note">
              {(() => {
                const missing = countMissingAmong(decisions, s.rows.map((r) => r.id));
                return missing > 0 ? `${plural(missing, 'décision affichée sans', 'décisions affichées sans')} « ${decisions.reasonLabel} » (ouvertes et prises ; une décision abandonnée n’est pas signalée). ` : '';
              })()}
              {!decisions.linksRead && 'Votre compte ne peut pas lire les liens de ce projet : la réunion de chaque décision n’est pas affichée.'}
            </p>
          )}
          {s.configured &&
            (s.key === 'risks' ? (
              <RiskRows section={s} ctx={ctx} columns={sectionColumns(s, ctx, { lead: chainColumn('risks'), levels: levels.data })} />
            ) : (
              (() => {
                const columns = sectionColumns(s, ctx, s.key === 'decisions' ? { extra: decisions && links.data ? decisionColumns(ctx, decisions, links.data) : undefined } : { lead: chainColumn(s.key) });
                return <Rows section={s} ctx={ctx} columns={columns} shown={new Set(columns.map((c) => c.key))} />;
              })()
            ))}
          {s.key === 'risks' && reviews && side.data && <RaidReviews ctx={ctx} reviews={reviews} today={today} canReview={side.data.canReview} />}
        </section>
        {s.key === 'problems' && <RaidDependenciesSection ctx={ctx} data={dependencies} loading={deps.loading} error={deps.error} denied={deps.data === null && !deps.loading && !deps.error} />}
        </Fragment>
      ))}
      <p className="small muted">
        {plural(view.sections.reduce((n, s) => n + s.rows.length, 0), 'élément affiché', 'éléments affichés')} ; chaque élément n’apparaît qu’une fois (ordre : risque, hypothèse, problème,
        décision, action).
      </p>
    </div>
  );
}
