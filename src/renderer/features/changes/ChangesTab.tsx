/**
 * Onglet « Changements » (BAO-15, UC-19) : chaque demande de changement (état, impacts), le cumul des impacts
 * approuvés et, à part, celui des demandes en attente ; les éléments que chaque demande concerne (lien
 * `changes.affects`) ; les dates réelles de fin des éléments terminés comparées au prévu.
 *
 * L'approbation reste la transition existante de la demande (geste humain) : cet onglet ne la fait jamais. « Approuvée »
 * = état de catégorie `done` (règle unique `core/changes/impacts.ts`). Les impacts sur le délai sont comptés en jours de
 * travail (proposition prudente en attendant la réponse du propriétaire, question 5 de la fiche BAO-15).
 */
import { stateOrder, type SortColumns } from '../../../core/domain/table-sort';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { MoreHelp } from '../../components/MoreHelp';
import { useMemo, useState } from 'react';
import { changeEffect, changeFollowUps, envelopeOutlook, sortChanges } from '../../../core/changes/follow-up';
import { resolveChangesConfig } from '../../../core/changes/config';
import { changeStatusWords, computeChangeImpacts, type ChangeRow, type ImpactTotal, type ImpactValue } from '../../../core/changes/impacts';
import type { Item, Link } from '../../../core/contracts/entities';
import { toIsoDate } from '../../../core/domain/dates';
import { canLinkTypes, projectWritable } from '../../../core/domain/project-writable';
import { plural } from '../../../core/domain/text';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { RegisterExportButton } from '../../components/print/RegisterExportButton';
import { useToast } from '../../components/toast';
import { Button, EmptyState, ErrorBanner, FormField, Spinner } from '../../components/ui';
import { MethodUpdateNote } from '../projects/MethodUpdateNote';
import type { ProjectContext } from '../types';
import { ActualEndsSection } from './ActualEndsSection';
import { ChangeAction, ChangeFigures, ChangeSigns } from './ChangeFollow';
import { BudgetReportSection } from './BudgetReportSection';
import { OptionsCompareSection, ReportSection } from './ReportSection';
import { days, signed } from './format';
import { AFFECTS_LINK, loadAffectsLinks, loadFollowLinks, loadTrashedTargets, readFailed } from './load';
import { budgetReportSetup, envelopeValueOf, money as moneyIn } from './report-budget';

export const UNSET_NOTE = 'Impacts non réglés pour cette méthode : les demandes sont listées, sans cumul. Le réglage se fait dans le Studio (onglet des types d’éléments, « Impacts des demandes de changement »).';
export const DELAY_UNIT_NOTE = 'Les impacts sur le délai sont comptés en jours de travail.';

function impactText(v: ImpactValue, unit: (n: number) => string): string {
  if (v.kind === 'unset') return 'non réglé';
  if (v.kind === 'empty') return 'non chiffré';
  return signed(v.value, unit);
}

function TotalLine({ label, total, unit, testId }: { label: string; total: ImpactTotal; unit: (n: number) => string; testId: string }) {
  return (
    <li data-total={testId}>
      <strong>{label} :</strong> <span data-value>{total.counted > 0 ? signed(total.total, unit) : unit(0)}</span>
      {total.negatives.length > 0 && (
        <span className="small" data-negatives>
          {' '}
          · à part, {plural(total.negatives.length, 'impact négatif', 'impacts négatifs')} ({signed(total.negativeTotal, unit)}, jamais reporté) : {total.negatives.map((r) => r.ref).join(', ')}
        </span>
      )}
      {total.unrated.length > 0 && (
        <span className="small text-warning" data-unrated>
          {' '}
          · non chiffré : {total.unrated.map((r) => r.ref).join(', ')}
        </span>
      )}
      {total.unset.length > 0 && (
        <span className="small muted" data-unset>
          {' '}
          · non réglé : {total.unset.map((r) => r.ref).join(', ')}
        </span>
      )}
    </li>
  );
}

function StatusCell({ ctx, row }: { ctx: ProjectContext; row: ChangeRow }) {
  const { label, note } = changeStatusWords(ctx.method.definition, row);
  return (
    <td>
      {label}
      {note && <span className="small muted"> ({note})</span>}
    </td>
  );
}

function AffectsCell({
  ctx,
  row,
  links,
  writable,
}: {
  ctx: ProjectContext;
  row: ChangeRow;
  links: Link[];
  writable: boolean;
}) {
  const toast = useToast();
  const [target, setTarget] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const mine = links.filter((l) => l.fromId === row.id);
  const linked = new Set(mine.map((l) => l.toId));
  const byId = new Map(ctx.items.map((i) => [i.id, i]));
  const changeTypes = new Set(ctx.method.definition.objectTypes.filter((t) => t.traits.includes('change')).map((t) => t.key));
  const mayLink = (i: Item | undefined) => !i || canLinkTypes(ctx.project, ctx.method.definition, row.typeKey, i.typeKey);
  const candidates = ctx.items.filter((i) => mayLink(i) && !changeTypes.has(i.typeKey) && !linked.has(i.id));
  const run = async (f: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setError(null);
    try {
      await f();
      toast.success(done);
      setTarget('');
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div data-affects={row.ref}>
      <ErrorBanner error={error} />
      {mine.length === 0 ? (
        <span className="muted small">aucun</span>
      ) : (
        <ul className="changes-affects">
          {mine.map((l) => {
            const it: Item | undefined = byId.get(l.toId);
            return (
              <li key={l.id} data-affected={it?.ref ?? l.toId}>
                {it ? (
                  <button type="button" className="link-button" onClick={() => ctx.openItem(it.id)}>
                    <span className="ref">{it.ref}</span> {it.title}
                  </button>
                ) : (
                  <span className="muted">(élément non lisible)</span>
                )}
                {writable && mayLink(it) && (
                  <Button size="sm" variant="ghost" disabled={busy} aria-label={`Délier ${it?.ref ?? 'l’élément'} de ${row.ref}`} onClick={() => void run(() => call('links.delete', { id: l.id }), 'Lien retiré')}>
                    Délier
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {writable && candidates.length > 0 && (
        <div className="changes-link-form">
          <label className="sr-only" htmlFor={`changes-target-${row.id}`}>
            Élément concerné par {row.ref}
          </label>
          <select id={`changes-target-${row.id}`} value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">Choisir…</option>
            {candidates.map((i) => (
              <option key={i.id} value={i.id}>
                {i.ref} — {i.title}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            disabled={busy || !target}
            aria-label={`Lier à ${row.ref}`}
            onClick={() => void run(() => call('links.create', { projectId: ctx.project.id, fromId: row.id, toId: target, kind: AFFECTS_LINK }), 'Élément lié à la demande')}
          >
            Lier
          </Button>
        </div>
      )}
    </div>
  );
}

export function ChangesTab({ ctx }: { ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const state = resolveChangesConfig(def);
  const impacts = useMemo(() => computeChangeImpacts(def, resolveChangesConfig(def).config, ctx.items), [def, ctx.items]);
  // Devise du budget de la méthode (étape 4, demande 4 réglée) : lue par la seule aide du report au budget.
  const currency = budgetReportSetup(def, ctx.project.fields).currency;
  const money = (n: number) => moneyIn(n, currency);
  const concerns = (n: { projectId: string | null }[]) => n.some((x) => x.projectId === ctx.project.id);
  const links = useQuery(() => loadAffectsLinks(ctx.project.id), [ctx.project.id], concerns);
  const actionLinks = useQuery(() => loadFollowLinks(ctx.project.id), [ctx.project.id], concerns);
  // Une ligne supprimée garde sa trace : sa référence et son type restent dits, au lieu d'un élément inconnu.
  const trashed = useQuery(() => loadTrashedTargets(ctx.project.id), [ctx.project.id, 'corbeille'], concerns).data ?? [];
  const today = toIsoDate(new Date());
  const follow = useMemo(() => changeFollowUps(def, resolveChangesConfig(def).config, impacts.rows, ctx.items, actionLinks.data ?? [], today), [def, impacts, ctx.items, actionLinks.data, today]);
  const [status, setStatus] = useState<'' | ChangeRow['status']>('');
  const rows = sortChanges(impacts.rows, follow).filter((r) => !status || r.status === status);
  const envelope = envelopeValueOf(budgetReportSetup(def, ctx.project.fields), ctx.project);
  const outlook = typeof envelope === 'number' && actionLinks.data ? envelopeOutlook(impacts, envelope, actionLinks.data, [...ctx.items, ...trashed], budgetReportSetup(def, ctx.project.fields).lineTypeKeys) : null;
  const writable = projectWritable(ctx.project, 'decisions');
  const linksFailed = readFailed(links);
  // Ce que compare chaque titre (D-1544).
  const impact = (v: ImpactValue) => (v.kind === 'value' ? v.value : null);
  const sorts: SortColumns<ChangeRow> = {
    ref: { value: (r) => r.ref },
    state: { value: (r) => stateOrder(def, r.typeKey, r.state) },
    delay: { value: (r) => impact(r.delay), first: -1 },
    cost: { value: (r) => impact(r.cost), first: -1 },
    ...(linksFailed ? {} : { affects: { value: (r: ChangeRow) => links.data?.filter((l) => l.fromId === r.id).length || null, first: -1 as const } }),
  };
  const sort = useTableSort(`changes ${ctx.project.id}`, rows, sorts);
  // V-20 (audit du 21/12/2026) : sans aucune demande, une phrase et son geste ; cumuls, comparaison et reports paraissent avec la première
  // demande. Le suivi du budget reste montré dès qu'il existe une ligne budgétaire (écart au budget initial).
  const none = impacts.rows.length === 0;
  const changeType = def.objectTypes.find((t) => t.traits.includes('change'));
  const lineTypes = budgetReportSetup(def, ctx.project.fields).lineTypeKeys;
  const hasBudgetLines = ctx.items.some((i) => lineTypes.has(i.typeKey));
  return (
    <div className="changes-tab">
      <MethodUpdateNote ctx={ctx} screen="changes" />
      <section className="card" aria-labelledby="changes-title">
        <h2 id="changes-title">Demandes de changement</h2>
        <MoreHelp lead={none ? undefined : 'Une demande s’approuve sur sa fiche.'}>
          {none && state.config && <p>Dès la première demande : cumul des délais et des coûts, comparaison de deux options, report au planning et au budget.</p>}
          <p>
            L’approbation d’une demande se fait sur sa fiche (transition de son statut). Une demande est comptée « approuvée » quand son statut est de catégorie « terminé » ; les demandes
            refusées ou annulées ne comptent pas. {DELAY_UNIT_NOTE}
          </p>
        </MoreHelp>
        {state.config === null && state.source === 'none' && (
          <p className="banner banner-info" role="note" data-changes="non-regle">
            {UNSET_NOTE}
          </p>
        )}
        {state.issues.length > 0 && (
          <div className="banner banner-error" role="alert" data-changes="bloc-invalide">
            <strong>Réglage des impacts invalide pour cette méthode :</strong>
            <ul>
              {state.issues.map((i, n) => (
                <li key={n}>{i.message}</li>
              ))}
            </ul>
          </div>
        )}
        {state.config && !none && <ChangeFigures effect={changeEffect(impacts, follow)} envelope={outlook} money={money} />}
        {state.config && !none && (
          <details className="changes-totals" data-changes="cumul">
            <summary>Détail du cumul</summary>
            <h3>Cumul des demandes approuvées</h3>
            <ul>
              <TotalLine label="Délai" total={impacts.approved.delay} unit={days} testId="approuve-delai" />
              <TotalLine label="Coût" total={impacts.approved.cost} unit={money} testId="approuve-cout" />
            </ul>
            <h3>En attente (non comptées dans le cumul)</h3>
            <ul>
              <TotalLine label="Délai" total={impacts.pending.delay} unit={days} testId="attente-delai" />
              <TotalLine label="Coût" total={impacts.pending.cost} unit={money} testId="attente-cout" />
            </ul>
          </details>
        )}
        {links.error && <ErrorBanner error={links.error} />}
        {actionLinks.failed && <ErrorBanner error={actionLinks.error} title="Actions reliées et reports non lus." />}
        {none ? (
          <EmptyState
            title="Aucune demande de changement dans ce projet."
            action={writable && changeType ? <Button onClick={() => ctx.createItem(changeType.key)}>Créer une demande de changement</Button> : undefined}
          />
        ) : (
          <>
          <div className="changes-tools">
          {(status || new Set(impacts.rows.map((r) => r.status)).size > 1) && (
            <FormField label="Montrer" htmlFor="changes-status">
              <select id="changes-status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
                <option value="">Toutes les demandes</option>
                <option value="pending">En attente</option>
                <option value="approved">Approuvées</option>
                <option value="excluded">Refusées ou annulées</option>
                {impacts.rows.some((r) => r.status === 'unknown') && <option value="unknown">Statut inconnu</option>}
              </select>
            </FormField>
          )}
          <RegisterExportButton register="changes" project={ctx.project} />
          </div>
          {rows.length === 0 && <p className="muted">Aucune demande dans ce cas.</p>}
          <div className="table-wrap" hidden={rows.length === 0}>
            <table className="table changes-list">
              <caption className="sr-only">Demandes de changement du projet</caption>
              <thead>
                <tr>
                  <SortTh by={sort} id="ref">Demande</SortTh>
                  <SortTh by={sort} id="state">Statut</SortTh>
                  <SortTh by={sort} id="delay">Impact sur le délai</SortTh>
                  <SortTh by={sort} id="cost">Impact sur le coût</SortTh>
                  {!linksFailed && <SortTh by={sort} id="affects">Éléments concernés</SortTh>}
                </tr>
              </thead>
              <tbody>
                {sort.rows.map((row) => (
                  <tr key={row.id} data-change-ref={row.ref} data-status={row.status}>
                    <td>
                      <button type="button" className="link-button" onClick={() => ctx.openItem(row.id)}>
                        <span className="ref">{row.ref}</span> {row.title}
                      </button>
                      <ChangeSigns row={row} follow={follow.get(row.id)} today={toIsoDate(new Date())} onOpenItem={ctx.openItem} />
                      {writable && row.status === 'approved' && actionLinks.data && <ChangeAction project={ctx.project} def={def} row={row} offered={!follow.get(row.id)?.actions.length} onOpenItem={ctx.openItem} />}
                    </td>
                    <StatusCell ctx={ctx} row={row} />
                    <td data-col="delai">{impactText(row.delay, days)}</td>
                    <td data-col="cout">{impactText(row.cost, money)}</td>
                    {!linksFailed && <td>{links.data === undefined ? <Spinner /> : <AffectsCell ctx={ctx} row={row} links={links.data} writable={writable} />}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>
      {state.config && !none && <OptionsCompareSection ctx={ctx} rows={impacts.rows} affects={linksFailed ? null : links.data} trashed={trashed} />}
      {state.config && !none && <ReportSection ctx={ctx} rows={impacts.rows} affects={linksFailed ? null : links.data} trashed={trashed} />}
      {state.config && (!none || hasBudgetLines) && <BudgetReportSection ctx={ctx} rows={impacts.rows} trashed={trashed} />}
      <ActualEndsSection ctx={ctx} />
    </div>
  );
}
