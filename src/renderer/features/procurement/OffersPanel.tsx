/**
 * Onglet « Comparer les offres » (D-797, D-798) : les devis d'un même achat côte à côte, notés sur les critères de la personne, puis l'offre
 * retenue avec son motif. La matrice est une analyse ordinaire du projet ; son score ne retient jamais une offre à la place de quelqu'un.
 */
import { useId, useMemo, useState } from 'react';
import { MATRIX_AID_NOTE, scoreDecisionMatrix } from '../../../core/analyses/decision-matrix';
import { ANALYSIS_TITLE_MAX } from '../../../core/analyses/model';
import type { ProcurementConfig, ProcurementPieceRow, ProcurementSummary } from '../../../core/contracts/api/procurement';
import type { Item } from '../../../core/contracts/entities';
import { formatDateFr } from '../../../core/domain/dates';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { itemWritable, projectWritable } from '../../../core/domain/project-writable';
import { stateOrder, type SortColumns } from '../../../core/domain/table-sort';
import { formatMoney, roundAmount } from '../../../core/finance/format';
import { newComparison, OFFERS_MAX, OFFERS_MIN, offerComparisons, orderFromQuote, orderTypeFor, PRICE_NOTES_RULE, retainOffer, type OfferRecord } from '../../../core/procurement';
import { call, withBatch } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { rowGestureFocus } from '../../components/gesture-focus';
import { Dialog } from '../../components/gesture-dialog';
import { Money } from '../../components/money';
import { afterLeaveGuards } from '../../components/leave-guard';
import { MoreHelp } from '../../components/MoreHelp';
import { PageActions } from '../../components/page-actions';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { plural } from '../../components/text';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Spinner } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';

const scoreText = (score: number | null | undefined): string => (score === null || score === undefined ? '—' : `${score.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`);

type PanelProps = { ctx: ProjectContext; s: ProcurementSummary; config: ProcurementConfig };

export function OffersPanel({ ctx, s, config }: PanelProps) {
  const def = ctx.method.definition;
  const project = ctx.project;
  const quotes = useMemo(() => s.pieces.filter((p) => p.kind === 'quote'), [s.pieces]);
  const view = useQuery(
    () => call('analysis.list', { projectId: project.id, includeArchived: false }),
    [project.id],
    (n) => n.some((x) => x.entityKind === 'analysis' || x.entityKind === 'workspace' || x.entityKind === 'project'),
  );
  const [chosen, setChosen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const pickId = useId();
  if (!view.data) return view.error ? <ErrorBanner error={view.error} title="Comparaisons non lues." /> : <Spinner />;
  const list = offerComparisons(view.data, new Set(quotes.map((q) => q.id)));
  const record = list.find((r) => r.id === chosen) ?? list[0];
  // La comparaison affichée reste la même si une autre, plus récente, arrive d'ailleurs.
  if (record && chosen !== record.id) setChosen(record.id);
  const canWrite = projectWritable(project, 'pilotage');
  const open = quotes.filter((q) => !q.excluded);
  const canCreate = canWrite && open.length >= OFFERS_MIN;
  const quoteType = s.types.pieces.find((t) => t.kind === 'quote' && itemWritable(project, def, t.typeKey));
  return (
    <section className="finance procurement" data-procurement="offres" aria-label="Comparer les offres">
      <PageActions>
        {canCreate && (
          <Button variant="primary" onClick={() => afterLeaveGuards(() => setCreating(true))}>
            Comparer des offres…
          </Button>
        )}
        {quoteType && (
          <Button variant={canCreate ? 'secondary' : 'primary'} data-shortcut="new" onClick={() => ctx.createItem(quoteType.typeKey)}>
            + {quoteType.label}
          </Button>
        )}
      </PageActions>
      <MoreHelp lead={MATRIX_AID_NOTE}>
        <p>
          Chaque offre est un devis du projet. Donnez un poids à chaque critère, puis une note à chaque offre. « Retenir… » note votre choix et son motif. Les règles d’achat de
          votre organisation restent à vérifier par vous.
        </p>
      </MoreHelp>
      {!record ? (
        <EmptyState title="Aucune comparaison dans ce projet">
          {open.length >= OFFERS_MIN ? `${plural(open.length, 'devis peut', 'devis peuvent')} être comparés.` : 'Ajoutez au moins deux devis : chacun est une offre à comparer.'}
        </EmptyState>
      ) : (
        <>
          {list.length > 1 && (
            <FormField label="Comparaison" htmlFor={pickId}>
              <select id={pickId} value={record.id} onChange={(e) => {
                const id = e.target.value;
                afterLeaveGuards(() => setChosen(id));
              }}>
                {list.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </FormField>
          )}
          <OffersTable ctx={ctx} s={s} config={config} quotes={quotes} record={record} />
          {ctx.renderAnalysis?.(ctx, record, canWrite)}
        </>
      )}
      {creating && <NewComparisonDialog ctx={ctx} s={s} quotes={open} onClose={(id) => (setCreating(false), id && setChosen(id))} />}
    </section>
  );
}

function OffersTable({ ctx, s, config, quotes, record }: PanelProps & { quotes: readonly ProcurementPieceRow[]; record: OfferRecord }) {
  const def = ctx.method.definition;
  const [asked, setAsked] = useState<{ record: OfferRecord; quote: ProcurementPieceRow; others: ProcurementPieceRow[]; items: Item[]; end: (saved: boolean) => void } | null>(null);
  const byId = new Map(quotes.map((q) => [q.id, q]));
  const items = new Map(ctx.items.map((i) => [i.id, i]));
  const offers = record.data.options.flatMap((o) => byId.get(o.id) ?? []);
  const missing = record.data.options.length - offers.length;
  const score = new Map(scoreDecisionMatrix(record.data).rows.map((r) => [r.id, r]));
  const live = offers.filter((q) => !q.excluded);
  const amounts = live.flatMap((q) => (q.amount === null ? [] : [q.amount]));
  const lowest = amounts.length > 1 ? Math.min(...amounts) : null;
  const reasonKey = (q: ProcurementPieceRow) => config.pieces?.find((p) => p.typeKey === q.typeKey)?.choiceReasonField;
  const done = (q: ProcurementPieceRow) => findWorkflow(def, q.typeKey)?.states.find((x) => x.key === q.state)?.category === 'done';
  const reasonOf = (q: ProcurementPieceRow) => {
    const key = reasonKey(q);
    const v = key ? items.get(q.id)?.fields[key] : null;
    return typeof v === 'string' && v.trim() !== '' ? v : null;
  };
  const retained = (q: ProcurementPieceRow) => !q.excluded && (q.followed === true || (done(q) && (reasonOf(q) !== null || !reasonKey(q))));
  const settled = live.some(retained);
  // Ce que compare chaque titre (D-1543).
  const sorts: SortColumns<ProcurementPieceRow> = {
    ref: { value: (q) => q.ref },
    state: { value: (q) => stateOrder(def, q.typeKey, q.state) },
    amount: { value: (q) => q.amount, first: -1 },
    score: { value: (q) => score.get(q.id)?.score, first: -1 },
    rank: { value: (q) => score.get(q.id)?.rank },
  };
  const sort = useTableSort(`offers ${record.id}`, offers, sorts);
  const writable = offers.some((q) => itemWritable(ctx.project, def, q.typeKey));
  return (
    <div className="table-wrap">
      <table className="table" aria-label="Offres comparées">
        <thead>
          <tr>
            <SortTh by={sort} id="ref">Offre</SortTh>
            <SortTh by={sort} id="state">Statut</SortTh>
            <SortTh by={sort} id="amount" className="finance-num">Montant</SortTh>
            <SortTh by={sort} id="score" className="finance-num">Score</SortTh>
            <SortTh by={sort} id="rank">Rang proposé</SortTh>
            <th scope="col">Choix</th>
          </tr>
        </thead>
        <tbody>
          {sort.rows.map((q) => {
            const r = score.get(q.id);
            const over = lowest !== null && q.amount !== null && !q.excluded ? roundAmount(q.amount - lowest) : 0;
            const reason = reasonOf(q);
            const won = retained(q);
            return (
              <tr key={q.id} data-offer={q.ref} data-retained={won} className={q.excluded ? 'finance-excluded' : undefined}>
                <td>
                  <button type="button" className="link-button" onClick={() => ctx.openItem(q.id)}>
                    <span className="ref">{q.ref}</span> {q.title}
                  </button>
                  <div className="small muted">
                    {q.supplier?.label ?? 'Fournisseur non indiqué'}
                    {q.date && ` · ${formatDateFr(q.date)}`}
                  </div>
                </td>
                <td>
                  <StateBadge workflow={findWorkflow(def, q.typeKey)} state={q.state} />
                </td>
                <td className="finance-num">
                  <Money value={q.amount} currency={s.currency} />
                  {over > 0 && <div className="small muted">+ {formatMoney(over)} {s.currency}</div>}
                  {over === 0 && lowest !== null && q.amount === lowest && !q.excluded && <div className="small muted">la moins chère</div>}
                </td>
                <td className="finance-num">{scoreText(r?.score)}</td>
                <td>{r?.rank ? `${r.rank}${r.tied ? ' (à égalité)' : ''}` : <span className="muted">{r?.status === 'incomplete' ? 'Notes à compléter' : '—'}</span>}</td>
                <td>
                  {won && <Badge tone="success">Offre retenue</Badge>}
                  {q.excluded && <Badge tone="neutral">Écartée</Badge>}
                  {reason && <div className="small procurement-reason">{reason}</div>}
                  {writable && !settled && !q.excluded && items.has(q.id) && itemWritable(ctx.project, def, q.typeKey) && (
                    <Button
                      size="sm"
                      aria-label={`Retenir ${q.ref}`}
                      onClick={(e) => setAsked({ record, quote: q, others: live.filter((x) => x.id !== q.id), items: [...items.values()].filter((i) => byId.has(i.id)), end: rowGestureFocus(e.currentTarget) })}
                    >
                      Retenir…
                    </Button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {missing > 0 && <p className="small muted">{plural(missing, 'option de la matrice n’est pas', 'options de la matrice ne sont pas')} un devis du projet.</p>}
      {asked && (
        <RetainDialog
          ctx={ctx}
          s={s}
          config={config}
          {...asked}
          onClose={(saved) => {
            setAsked(null);
            if (saved) asked.end(true);
          }}
        />
      )}
    </div>
  );
}

function NewComparisonDialog({ ctx, s, quotes, onClose }: { ctx: ProjectContext; s: ProcurementSummary; quotes: readonly ProcurementPieceRow[]; onClose: (id: string | null) => void }) {
  const id = useId();
  const runner = useRunner({ once: true });
  const [title, setTitle] = useState('Comparaison des offres');
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(quotes.length <= 5 ? quotes.map((q) => q.id) : []));
  const [criteria, setCriteria] = useState('');
  const contract = new Map(s.contracts.map((c) => [c.id, `${c.ref} ${c.title}`]));
  const chosen = quotes.filter((q) => picked.has(q.id));
  const create = async () => {
    const made = await runner.run(() => call('analysis.create', { projectId: ctx.project.id, kind: 'decision_matrix', title: title.trim(), data: newComparison(chosen, criteria.split(/\r?\n/)) }), 'Comparaison créée.');
    if (made) onClose(made.id);
  };
  return (
    <Dialog title="Comparer des offres" submit="Créer la comparaison" ready={title.trim() !== '' && chosen.length >= OFFERS_MIN && chosen.length <= OFFERS_MAX} runner={runner} onSubmit={() => void create()} onClose={() => onClose(null)}>
      <FormField label="Titre" htmlFor={`${id}-title`} required>
        <input id={`${id}-title`} value={title} maxLength={ANALYSIS_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} data-autofocus="" />
      </FormField>
      <fieldset className="procurement-pick-offers">
        <legend>Devis à comparer</legend>
        <ul className="procurement-pick">
          {quotes.map((q) => (
            <li key={q.id}>
              <label className="check">
                <input
                  type="checkbox"
                  checked={picked.has(q.id)}
                  onChange={(e) => {
                    const next = new Set(picked);
                    if (e.target.checked) next.add(q.id);
                    else next.delete(q.id);
                    setPicked(next);
                  }}
                />{' '}
                {q.ref} {q.title}
                <span className="small muted">
                  {' '}
                  {[q.supplier?.label, q.amount !== null ? `${formatMoney(q.amount)} ${s.currency}` : 'sans montant', q.contractId && contract.get(q.contractId)].filter(Boolean).join(' · ')}
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      {chosen.length < OFFERS_MIN && <p className="small muted">Cochez au moins deux devis.</p>}
      {chosen.length > OFFERS_MAX && <p className="small muted">{OFFERS_MAX} devis au plus.</p>}
      <FormField label="Vos critères, en plus du prix" htmlFor={`${id}-criteria`} hint="Un par ligne. Exemples : qualité, délai de livraison, service après-vente.">
        <textarea id={`${id}-criteria`} rows={4} value={criteria} onChange={(e) => setCriteria(e.target.value)} />
      </FormField>
      <p className="small muted">Le prix est noté d’après les montants. {PRICE_NOTES_RULE} Vous pouvez changer chaque note et chaque poids.</p>
    </Dialog>
  );
}

function RetainDialog({ ctx, s, config, quote, others, items, onClose }: PanelProps & { quote: ProcurementPieceRow; others: readonly ProcurementPieceRow[]; items: readonly Item[]; onClose: (saved: boolean) => void }) {
  const id = useId();
  const def = ctx.method.definition;
  const runner = useRunner({ once: true });
  const [reason, setReason] = useState('');
  const [drop, setDrop] = useState(true);
  const orderType = orderTypeFor(def, config, quote.typeKey);
  const mayOrder = !!orderType && itemWritable(ctx.project, def, orderType.typeKey);
  const [order, setOrder] = useState(true);
  const itemOf = (q: ProcurementPieceRow) => items.find((i) => i.id === q.id);
  const winner = itemOf(quote)!;
  const losers = others.filter((q) => q.followed !== true && itemWritable(ctx.project, def, q.typeKey)).flatMap((q) => itemOf(q) ?? []);
  const save = async () => {
    const done = await runner.run(
      () => withBatch((c) => retainOffer(c, def, config, { winner, losers: drop ? losers : [], reason, order: mayOrder && order })),
      (r) => [`${quote.ref} est retenue.`, r.order ? `Commande ${r.order.ref} préparée.` : '', r.left.length > 0 ? `À écarter depuis leur fiche : ${r.left.join(', ')}.` : ''].filter(Boolean).join(' '),
    );
    if (done) onClose(true);
  };
  const preview = mayOrder ? orderFromQuote(def, config, winner) : null;
  return (
    <Dialog title={`Retenir ${quote.ref}`} submit="Retenir cette offre" ready={reason.trim() !== ''} runner={runner} onSubmit={() => void save()} onClose={() => onClose(false)}>
      <p>
        <strong>{quote.title}</strong>
        {quote.supplier && `, ${quote.supplier.label}`} : <Money value={quote.amount} currency={s.currency} />
      </p>
      <FormField label="Pourquoi cette offre ?" htmlFor={`${id}-reason`} required hint="Ce motif reste écrit dans la fiche du devis.">
        <textarea id={`${id}-reason`} rows={3} maxLength={1900} value={reason} onChange={(e) => setReason(e.target.value)} data-autofocus="" />
      </FormField>
      {losers.length > 0 && (
        <div>
          <label className="check">
            <input type="checkbox" checked={drop} onChange={(e) => setDrop(e.target.checked)} /> Écarter {losers.length > 1 ? 'les autres offres' : 'l’autre offre'} ({losers.map((l) => l.ref).join(', ')})
          </label>
        </div>
      )}
      {preview && (
        <div>
          <label className="check">
            <input type="checkbox" checked={order} onChange={(e) => setOrder(e.target.checked)} /> Préparer : {findType(def, preview.typeKey)!.label.toLowerCase()}, avec le même fournisseur et le même montant
          </label>
        </div>
      )}
    </Dialog>
  );
}
