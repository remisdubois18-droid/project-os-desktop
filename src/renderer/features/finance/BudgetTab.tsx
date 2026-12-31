/**
 * Onglet « Budget » d'un projet (UC-18) : totaux prévu / commandé / payé, écarts, alertes de dépassement,
 * ventilations par catégorie et par état du cycle d'achat, et l'explication écrite de chaque calcul.
 * BAO-8 : section « Prévision » (coût final estimé, restes, écart, alertes de prévision), par année, par nature et colonnes
 * de prévision des lignes (`BudgetOutlookSection.tsx`) ; étape 4 : payé, commandé et reste à commander toujours montrés,
 * origine du coût final estimé et dépassement du payé au-delà du commandé sur chaque ligne. BAO-8, étape 2 : « Exporter… » du budget en PDF ou en Excel
 * (`BudgetExportButton.tsx`). BAO-8, étape 3 : section « Coût des ressources », totaux seulement (`BudgetOutlookResources.tsx`).
 * Relance 1 de 4a (D-271) : état du dépassement du payé, cause, coût et gestes de l'outil sur la ligne (`BudgetOverrunDialog.tsx`).
 * Étape 4d (D-271, réponse 14) : section « Dépassements » sous les alertes, repliée, historique lu à la demande (`BudgetOverrunSection.tsx`).
 * Sous-étape 4c-3 (D-274) : sous une ligne qui a des pièces d'achat liées, l'explication du module des achats et l'écart avec les montants saisis.
 */
import { vatOf } from '../../../core/vat';
import { VatSetting } from '../../components/vat/VatSetting';
import { FoldAlerts } from '../../components/fold-alerts';
import { OtherActions } from '../../components/OtherActions';
import { HowComputed } from '../../components/MoreHelp';
import { Fragment, useMemo } from 'react';
import type { BudgetAlert, BudgetAmounts, BudgetGroup, BudgetSummary } from '../../../core/contracts/api/finance';
import type { ChangeNotice } from '../../../core/contracts/entities';
import type { Issue } from '../../../core/contracts/errors';
import { formatMoney } from '../../../core/finance/format';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { linkedPiecesText } from '../../../core/finance/budget';
import { lineAlertText } from '../../../core/finance/budget-transfers';
import { budgetLineYearsText, plannedSplitSignal } from '../../../core/finance/budget-outlook';
import { BudgetOverrunActions, BudgetOverrunState } from './BudgetOverrunDialog';
import { BudgetOverrunSection } from './BudgetOverrunSection';
import { BudgetPiecesAlign } from './BudgetPiecesAlign';
import { BudgetCurveChart, BudgetReserveLine, BudgetTransferButton, BudgetTransfersSection } from './BudgetTransfers';
import { toIsoDate } from '../../../core/domain/dates';
import { findWorkflow } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, EmptyState, ErrorBanner, Spinner } from '../../components/ui';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { ItemMenu } from '../projects/item-menu/ItemMenu';
import { useItemChoice } from '../projects/item-menu/use-item-choice';
import { StateBadge } from '../projects/StateBadge';
import { budgetLineSorts } from './budget-line-sorts';
import { BudgetChart } from './BudgetChart';
import { BudgetExportButton } from './BudgetExportButton';
import { BudgetOutlookResources, resourcesAlerts } from './BudgetOutlookResources';
import { EarnedValueSection } from './EarnedValueSection';
import {
  BUDGET_NOT_TRACKED,
  BudgetHeadlineLine,
  BudgetOutlookNatures,
  BudgetOutlookSection,
  BudgetOutlookYears,
  OutlookAmount,
  budgetAlertLabel,
  estimateSourceLabel,
  hasLineDates,
  lineMeasures,
  outlookColumns,
} from './BudgetOutlookSection';
import { MethodUpdateNote } from '../projects/MethodUpdateNote';
import type { ProjectContext } from '../types';
import { paidOverrunAlertKind } from '../../../core/finance/budget-outlook';
import { plural } from '../../components/text';
import { PageActions } from '../../components/page-actions';
import { projectWritable } from '../../../core/domain/project-writable';
import './budget-tete.css';
import './finance-frise.css';

export function NotConfigured({ what, text, issues, testId }: { what: string; text: string; issues: Issue[]; testId: string }) {
  return (
    <div data-finance={testId}>
      <EmptyState title={`La méthode de ce projet ne règle pas : ${what.toLowerCase()}`}>
        <p>{text}</p>
        {issues.length > 0 && (
          <ul>
            {issues.map((i, k) => (
              <li key={k}>{i.message}</li>
            ))}
          </ul>
        )}
      </EmptyState>
    </div>
  );
}

function Amount({ value, currency }: { value: number | null; currency: string }) {
  if (value === null) return <span className="muted">—</span>;
  return (
    <span className={value < 0 ? 'finance-negative' : undefined}>
      {`${formatMoney(value)}\u00a0${currency}`}
    </span>
  );
}

function GroupTable({ title, groups, summary, testId }: { title: string; groups: BudgetGroup[]; summary: BudgetSummary; testId: string }) {
  const measures = summary.measures.filter((m) => m.available);
  return (
    <section className="finance-block" aria-labelledby={`finance-${testId}-title`} data-finance={testId}>
      <h2 id={`finance-${testId}-title`}>{title}</h2>
      {groups.length === 0 ? (
        <p className="muted small">Aucune ligne.</p>
      ) : (
        <div className="table-wrap">
          <table aria-label={title} className="table">
            <thead>
              <tr>
                <th scope="col">{title.replace('Par ', '').replace(/^./, (c) => c.toUpperCase())}</th>
                <th scope="col">Lignes</th>
                {measures.map((m) => (
                  <th scope="col" key={m.key} className="finance-num">
                    {m.label}
                  </th>
                ))}
                <th scope="col">Alerte</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.key}>
                  <th scope="row">{g.label}</th>
                  <td>{g.count}</td>
                  {measures.map((m) => (
                    <td key={m.key} className="finance-num">
                      <Amount value={g.totals[m.key as keyof BudgetAmounts]} currency={summary.currency} />
                    </td>
                  ))}
                  <td>{g.overrun ? <span className="finance-flag finance-flag-danger">Dépassement</span> : <span className="muted small">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

const NO_LINES: BudgetSummary['lines'] = [];

/** Éléments dont parle une alerte ou une remarque, par leur référence. */
function ItemLinks({ ctx, ids }: { ctx: ProjectContext; ids: readonly string[] | undefined }) {
  return (ids ?? []).map((id) => {
    const item = ctx.items.find((i) => i.id === id);
    return (
      item && (
        <Fragment key={id}>
          {' '}
          <button type="button" className="link-button small" title={item.title} onClick={() => ctx.openItem(id)}>
            {item.ref}
          </button>
        </Fragment>
      )
    );
  });
}

function AlertList({ ctx, alerts }: { ctx: ProjectContext; alerts: readonly BudgetAlert[] }) {
  return (
    <ul className="finance-alerts">
      {alerts.map((a, k) => (
        <li key={k} className={`finance-alert-${a.level}`}>
          <span className={`finance-flag finance-flag-${a.level}`}>{budgetAlertLabel(a)}</span> {a.message}
          {a.itemId && (
            <>
              {' '}
              <button type="button" className="link-button small" onClick={() => ctx.openItem(a.itemId!)}>
                Ouvrir la fiche
              </button>
            </>
          )}
          <ItemLinks ctx={ctx} ids={a.itemIds} />
        </li>
      ))}
    </ul>
  );
}

/** Ce que le budget ne compte pas, sans que ce soit une alerte (D-1456, D-1460). */
function Remarks({ ctx, summary }: { ctx: ProjectContext; summary: BudgetSummary }) {
  return (summary.remarks ?? []).map((r, k) => (
    <p key={k} className="muted small" data-finance="remarque">
      {r.message}
      <ItemLinks ctx={ctx} ids={r.itemIds} />
    </p>
  ));
}

export function BudgetTab({ ctx }: { ctx: ProjectContext }) {
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === ctx.project.id);
  const q = useQuery(() => call('finance.budget', { projectId: ctx.project.id }), [ctx.project.id], concerns);
  const s = q.data;
  // Lignes triées par leurs titres et choisies par leurs cases (D-1540, D-1542) ; la vue d'un autre projet repart de son ordre.
  const sorts = useMemo(() => budgetLineSorts(ctx.method.definition, s), [ctx.method.definition, s]);
  const lines = useTableSort(`budget ${ctx.project.id}`, s?.lines ?? NO_LINES, sorts);
  const lineIds = lines.rows.map((l) => l.id);
  const owner = { project: ctx.project, def: ctx.method.definition, items: ctx.items ?? [] };
  const choice = useItemChoice([owner], lineIds);
  if (q.error) return <ErrorBanner error={q.error} title="Impossible de calculer le budget." />;
  if (!s) return <Spinner />;
  if (!s.configured) return <NotConfigured what="Budget" text={s.explanations[0]?.text ?? ''} issues={s.issues} testId="budget-non-configure" />;

  const def = ctx.method.definition;
  const writable = projectWritable(ctx.project, 'budget');
  const overrunDeps = { def, cfgs: resolveFinanceConfig(def).config?.budget?.types ?? [], vat: vatOf(ctx.project.fields) };
  // NOV-12 : où se saisit l'enveloppe — la section de la fiche projet qui porte son champ (« Fiche projet › Cadrage »).
  const envelopeField = resolveFinanceConfig(def).config?.budget?.envelopeField;
  const envelopeSection = envelopeField ? def.projectForm?.sections.find((x) => x.fields.includes(envelopeField)) : undefined;
  const envelopeWhere = envelopeSection ? `Fiche projet › ${envelopeSection.label}` : 'Fiche projet';
  const explanation = (key: string) => s.explanations.find((e) => e.key === key);
  // Dépassements du payé déjà vus : sortis des alertes, toujours listés plus bas.
  const seenOverruns = s.lines.filter((l) => !l.excluded && l.paidOverrun && !paidOverrunAlertKind(l.paidOverrun)).length;
  const kpis = [
    ...s.measures.filter((m) => m.available).map((m) => ({ key: m.key, label: `Total ${m.label.toLowerCase()}`, value: s.totals[m.key] })),
    ...(['committed', 'actual'] as const)
      .filter((m) => explanation(`variance_${m}`))
      .map((m) => ({ key: `variance_${m}`, label: explanation(`variance_${m}`)!.label, value: s.variances[m] })),
  ];
  // BAO-8, étape 4 (D-269) : un montant que la méthode ne suit pas reste montré, « — » avec sa raison.
  const untracked = s.outlook ? s.measures.filter((m) => !m.available) : [];
  const lineAmounts = lineMeasures(s);
  const others = s.explanations.filter((e) => !kpis.some((k) => k.key === e.key));
  const o = s.outlook;
  const lineCols = outlookColumns(s);
  const showYear = hasLineDates(s);
  // Sous-étape 4c-2 : signal de la répartition (« Répartition illisible », écart d'une répartition supérieure au prévu), sur la ligne non annulée.
  const splitSignal = (l: (typeof s.lines)[number]) => (l.excluded ? null : plannedSplitSignal(l, (n) => `${formatMoney(n)} ${s.currency}`));
  // Sous-étape 4c-3 (D-274, réponse 5) : sous la ligne, l'explication des pièces d'achat liées et l'écart avec les montants saisis ; jamais une alerte.
  const pieces = (l: (typeof s.lines)[number]) => linkedPiecesText(l, (n) => `${formatMoney(n)} ${s.currency}`);
  // D-1509 : une colonne où aucune ligne n'a rien à dire ne prend pas la place des montants.
  const showAlert = s.lines.some((l) => splitSignal(l) || (!l.excluded && (lineAlertText(l) || l.paidOverrun)));
  const showCategory = s.lines.some((l) => l.budgetCategoryLabel);
  const showNature = !!o?.natureConfigured && s.lines.some((l) => l.natureLabel);
  const showSource = !!o && s.lines.some((l) => estimateSourceLabel(l));
  // Colonnes du tableau « Lignes » (la rangée des pièces s'étend sous la ligne, après la référence).
  const lineColumnCount = 3 + (showAlert ? 1 : 0) + (showCategory ? 1 : 0) + (showYear ? 1 : 0) + (showNature ? 1 : 0) + lineAmounts.length + lineCols.length + (showSource ? 1 : 0);

  // Audit de simplicité (S3, règle « rien de vide ») : sans aucune ligne, ni totaux à 0 €, ni prévision, ni formule ; une phrase
  // et le bouton de création.
  if (s.lines.length === 0)
    return (
      <div className="finance">
        {writable && (
          <PageActions>
            {s.types.map((t, i) => (
              <Button key={t.typeKey} variant={i === 0 ? 'primary' : 'secondary'} data-shortcut={i === 0 ? 'new' : undefined} onClick={() => ctx.createItem(t.typeKey)}>
                + {t.label}
              </Button>
            ))}
          </PageActions>
        )}
        <VatSetting project={ctx.project} def={ctx.method.definition} items={ctx.items} />
        {/* Même place dans l'arbre que plus bas : la dernière ligne retirée, son geste reste annulable. */}
        <Fragment key="bar">{choice.bar}</Fragment>
        <ItemMenu key="menu" owners={[owner]} onOpen={(i) => ctx.openItem(i.id)} />
        <div data-finance="lignes">
          <EmptyState title="Aucune ligne budgétaire">Les totaux et la prévision paraissent dès la première ligne.</EmptyState>
          {s.alerts.length > 0 && <AlertList ctx={ctx} alerts={s.alerts} />}
          <Remarks ctx={ctx} summary={s} />
        </div>
      </div>
    );

  const foldedAlerts = [...(s.outlook?.alerts ?? []), ...resourcesAlerts(s)];
  return (
    <div className="finance">
      {writable && (
        <PageActions>
          {/* S2 (audit de simplicité) : un seul bouton plein, le premier type ; les autres en boutons ordinaires. */}
          {s.types.map((t, i) => (
            <Button key={t.typeKey} variant={i === 0 ? 'primary' : 'secondary'} data-shortcut={i === 0 ? 'new' : undefined} onClick={() => ctx.createItem(t.typeKey)}>
              + {t.label}
            </Button>
          ))}
        </PageActions>
      )}
      <div className="finance-toolbar">
        {writable && <BudgetTransferButton ctx={ctx} summary={s} />}
        <BudgetExportButton projectId={ctx.project.id} projectName={ctx.project.name} projectCode={ctx.project.code ?? null} />
        <VatSetting project={ctx.project} def={ctx.method.definition} items={ctx.items} />
      </div>
      <MethodUpdateNote ctx={ctx} screen="budget" />

      {/* Audit du 21/12/2026 (NOV-12) : une phrase en tête (enveloppe, montants, reste disponible), puis les alertes et les lignes ;
          les indicateurs, la prévision, les graphiques et les ventilations sont rangés sous « Détail des calculs », replié. */}
      <BudgetHeadlineLine summary={s} onEnterEnvelope={writable ? () => ctx.showTab('sheet') : undefined} where={envelopeWhere} />
      <BudgetReserveLine ctx={ctx} summary={s} />

      <section className={`finance-block ${s.alerts.some((a) => a.level === 'danger') ? 'finance-block-danger' : ''}`} aria-labelledby="finance-alerts-title" data-finance="alertes">
        <h2 id="finance-alerts-title">Alertes ({s.alerts.length})</h2>
        {s.alerts.length === 0 ? (
          <p className="muted small">{seenOverruns === 0 ? 'Aucun dépassement.' : `Aucune alerte nouvelle ; ${plural(seenOverruns, 'dépassement déjà vu', 'dépassements déjà vus')}, plus bas.`}</p>
        ) : (
          <AlertList ctx={ctx} alerts={s.alerts} />
        )}
        <Remarks ctx={ctx} summary={s} />
      </section>

      <BudgetOverrunSection projectId={ctx.project.id} summary={s} def={def} onOpenItem={ctx.openItem} />

      <Fragment key="bar">{choice.bar}</Fragment>
      <section className="finance-block" aria-labelledby="finance-lines-title" data-finance="lignes">
        <h2 id="finance-lines-title">Lignes ({s.lines.length})</h2>
        {s.lines.length === 0 ? (
          <p className="muted small">Aucune ligne budgétaire.</p>
        ) : (
          <div className="table-wrap" data-item-menu="">
            <table aria-label="Lignes du budget" {...choice.table} className={`table ${choice.table.className ?? ''}`.trim()}>
              <thead>
                <tr>
                  <SortTh by={lines} id="ref" lead={choice.all(lineIds)}>Réf.</SortTh>
                  <SortTh by={lines} id="title" className="col-title">Objet</SortTh>
                  {showAlert && <SortTh by={lines} id="alert">Alerte</SortTh>}
                  <SortTh by={lines} id="state">Statut</SortTh>
                  {showCategory && <SortTh by={lines} id="category">Catégorie</SortTh>}
                  {showYear && <SortTh by={lines} id="year">Année</SortTh>}
                  {showNature && <SortTh by={lines} id="nature">Nature</SortTh>}
                  {lineAmounts.map((m) => (
                    <SortTh key={m.key} by={lines} id={m.key} className="finance-num">
                      {m.label}
                    </SortTh>
                  ))}
                  {lineCols.map((c) => (
                    <SortTh key={c.key} by={lines} id={c.key} className="finance-num">
                      {c.label}
                    </SortTh>
                  ))}
                  {showSource && (
                    <SortTh by={lines} id="source" className="finance-origin-col">
                      Origine du coût final estimé
                    </SortTh>
                  )}
                </tr>
              </thead>
              <tbody>
                {lines.rows.map((l) => (
                  <Fragment key={l.id}>
                  <tr data-item-ref={l.ref} data-item-id={l.id} className={[l.excluded && 'finance-excluded', choice.chosen(l.id) && 'is-chosen'].filter(Boolean).join(' ') || undefined}>
                    <td className="ref">
                      {choice.one(l.id, lineIds)}
                      {l.ref}
                    </td>
                    <td>
                      <button type="button" className="link-button" onClick={() => ctx.openItem(l.id)}>
                        {l.title}
                      </button>
                      {l.excluded && <span className="small muted"> (exclue des totaux)</span>}
                    </td>
                    {/* D-517 : l'alerte suit l'objet ; en dernière colonne, elle sortait de la fenêtre. */}
                    {showAlert && <td className="finance-alert-cell">
                      {splitSignal(l) && (
                        <span className="finance-flag finance-flag-warning" data-finance="repartition">
                          {splitSignal(l)}
                        </span>
                      )}
                      {splitSignal(l) && !l.excluded && (lineAlertText(l) || l.paidOverrun) && ' '}
                      {!l.excluded && lineAlertText(l) && <span className="finance-flag finance-flag-danger">{lineAlertText(l)}</span>}
                      {!l.excluded && l.paidOverrun && (
                        <>
                          {lineAlertText(l) && ' '}
                          <BudgetOverrunState line={l} currency={s.currency} />
                          <BudgetOverrunActions line={l} currency={s.currency} canWrite={writable} deps={overrunDeps} onDone={q.reload} />
                        </>
                      )}
                      {!splitSignal(l) && (l.excluded || (!lineAlertText(l) && !l.paidOverrun)) && <span className="muted small">—</span>}
                    </td>}
                    <td>
                      <StateBadge workflow={findWorkflow(def, l.typeKey)} state={l.state} />
                    </td>
                    {showCategory && <td>{l.budgetCategoryLabel ?? <span className="muted">—</span>}</td>}
                    {showYear && <td>{budgetLineYearsText(l) ?? <span className="muted">—</span>}</td>}
                    {showNature && <td>{l.natureLabel ?? <span className="muted">—</span>}</td>}
                    {lineAmounts.map((m) => (
                      <td key={m.key} className="finance-num" data-finance-col={m.key}>
                        <OutlookAmount value={l[m.key]} currency={s.currency} reason={m.available ? undefined : BUDGET_NOT_TRACKED} />
                        {/* D-571 : le prévu d'avant les virements, seulement quand un virement l'a changé. */}
                        {m.key === 'planned' && l.transferred ? (
                          <span className="small muted finance-initial">
                            au départ {formatMoney(l.initialPlanned ?? 0)} {s.currency}
                          </span>
                        ) : null}
                      </td>
                    ))}
                    {lineCols.map((c) => (
                      <td key={c.key} className="finance-num" data-finance-col={c.key}>
                        <OutlookAmount value={l[c.lineKey]} currency={s.currency} reason={c.key !== 'forecast' && l[c.lineKey] === null ? BUDGET_NOT_TRACKED : undefined} />
                      </td>
                    ))}
                    {showSource && <td className="small" data-finance-col="estimateSource">{estimateSourceLabel(l) ?? <span className="muted">—</span>}</td>}
                  </tr>
                  {(pieces(l)?.explanation || pieces(l)?.gap) && (
                    <tr data-pieces-of={l.ref} className={l.excluded ? 'finance-excluded' : undefined}>
                      <td />
                      <td colSpan={lineColumnCount - 1}>
                        {pieces(l)!.explanation && (
                          <p className="small muted finance-how" data-finance="pieces">
                            {pieces(l)!.explanation}
                          </p>
                        )}
                        {pieces(l)!.gap && (
                          <p className="small" data-finance="ecart-pieces">
                            {pieces(l)!.gap}
                          </p>
                        )}
                        <BudgetPiecesAlign line={l} {...overrunDeps} canWrite={writable} onDone={q.reload} />
                      </td>
                    </tr>
                  )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ItemMenu key="menu" owners={[owner]} onOpen={(i) => ctx.openItem(i.id)} />

      <BudgetTransfersSection ctx={ctx} summary={s} writable={writable} />

      <details className="finance-block finance-details" data-finance="detail-calculs">
        <summary>
          Détail des calculs : indicateurs, prévision, graphiques et ventilations
          {/* V-19 : les alertes de prévision et du coût des ressources sont dans ce bloc, replié. */}
          <FoldAlerts count={foldedAlerts.length} danger={foldedAlerts.some((a) => a.level === 'danger')} />
        </summary>
        <div className="finance-kpis">
          {kpis.map((k) => (
            <section key={k.key} className="finance-kpi" aria-labelledby={`finance-kpi-${k.key}`} data-finance={`total-${k.key}`}>
              <h2 id={`finance-kpi-${k.key}`}>{k.label}</h2>
              <p className="finance-kpi-value">
                <Amount value={k.value} currency={s.currency} />
              </p>
              <HowComputed>{explanation(k.key)?.text}</HowComputed>
            </section>
          ))}
          {untracked.map((m) => (
            <section key={m.key} className="finance-kpi" aria-labelledby={`finance-kpi-${m.key}`} data-finance={`total-${m.key}`}>
              <h2 id={`finance-kpi-${m.key}`}>Total {m.label.toLowerCase()}</h2>
              <p className="finance-kpi-value">
                <OutlookAmount value={null} currency={s.currency} reason={BUDGET_NOT_TRACKED} />
              </p>
              <p className="small muted finance-how">{BUDGET_NOT_TRACKED} : aucun type de ligne ne désigne ce montant.</p>
            </section>
          ))}
        </div>

        <BudgetOutlookSection summary={s} />
        <BudgetOutlookResources summary={s} />
        <EarnedValueSection projectId={ctx.project.id} />

        <BudgetCurveChart summary={s} today={toIsoDate(new Date())} />
        <BudgetChart summary={s} />

        <BudgetOutlookYears summary={s} />

        <div className="finance-grid">
          {s.byCategory.length > 0 && <GroupTable title="Par catégorie" groups={s.byCategory} summary={s} testId="par-categorie" />}
          <GroupTable title="Par statut" groups={s.byState} summary={s} testId="par-etat" />
          <BudgetOutlookNatures summary={s} />
        </div>

        {others.length > 0 && (
          <section className="finance-block" aria-label="Comment ces résultats sont calculés" data-finance="explications">
            <OtherActions label="Comment ces résultats sont calculés">
              <ul className="finance-explain">
                {others.map((e) => (
                  <li key={e.key}>
                    <strong>{e.label} :</strong> {e.text}
                  </li>
                ))}
              </ul>
            </OtherActions>
          </section>
        )}
      </details>
    </div>
  );
}
