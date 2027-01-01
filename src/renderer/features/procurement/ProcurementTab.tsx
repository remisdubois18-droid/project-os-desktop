/**
 * Onglet « Marchés et achats » d'un projet (UC-18, BAO-10) : par marché, montants, avenants, commandé, facturé, reste
 * sous le plafond, préavis, pièces liées et explications ; alertes. Lecture par `call`. Création d'un avenant ou d'une pièce depuis un marché par la fiche
 * d'élément existante, référence préremplie (`ctx.createItem`). Projet clos, archivé ou copie reçue : aucun bouton de
 * création (`projectWritable`).
 */
import { VAT_BASIS_LABELS, vatOf } from '../../../core/vat';
import { VatSetting } from '../../components/vat/VatSetting';
import { useMemo, useState, type ReactNode } from 'react';
import { lineDueLabel } from '../../../core/reminders/due-label';
import type { ProcurementContractRow, ProcurementExplanation, ProcurementPieceRow, ProcurementSummary, PieceKind } from '../../../core/contracts/api/procurement';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { typesWritable } from '../../../core/domain/project-writable';
import { hasSampleOptions } from '../../../core/domain/sample-options';
import { stateOrder, type SortColumns } from '../../../core/domain/table-sort';
import { calendarFor } from '../../../core/domain/workcal-resolve';
import { calendarsForProject } from '../../../core/domain/workcal-lent';
import { CREDIT_LABEL, payableInvoiceTypes, paymentMention, piecesWithoutReadableContract, resolveProcurementConfig } from '../../../core/procurement';
import { assigneeOf, reminderWork } from '../../../core/reminders/compute';
import { useQuery } from '../../api/hooks';
import { call } from '../../api/client';
import { RegisterExportButton } from '../../components/print/RegisterExportButton';
import { MoreCards, MoreItem, MoreRow, useSliced } from '../../components/slice-row';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { plural } from '../../components/text';
import { Button, EmptyState, ErrorBanner, Spinner } from '../../components/ui';
import { MethodUpdateNote } from '../projects/MethodUpdateNote';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';
import { RegisterTabs } from '../projects/RegisterTabs';
import { lateDays } from '../../../core/domain/late-days';
import { useLateCount } from '../../components/late-days';
import { MoreHelp } from '../../components/MoreHelp';
import { PageActions } from '../../components/page-actions';
import type { ProcurementConfig } from '../../../core/contracts/api/procurement';
import { PickSuppliersDialog } from './PickSuppliersDialog';
import { EquipmentPanel } from './EquipmentPanel';
import { InvoicesPanel } from './InvoicesPanel';
import { Money } from '../../components/money';
import { OffersPanel } from './OffersPanel';
import { OrdersPanel } from './OrdersPanel';
import { ProcurementAlerts, alertsTitle } from './ProcurementAlerts';

export const KIND_LABELS: Record<PieceKind, string> = { quote: 'Devis', order: 'Commande', invoice: 'Facture' };
const natureOf = (p: Pick<ProcurementPieceRow, 'kind' | 'credit'>): string => (p.credit ? CREDIT_LABEL : KIND_LABELS[p.kind]);

export function useProcurement(ctx: ProjectContext) {
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === ctx.project.id);
  return useQuery(() => call('procurement.summary', { projectId: ctx.project.id }), [ctx.project.id], concerns);
}

/** « dans N jours de travail » : compte unique des rappels (`reminderWork`), jours de la personne responsable ou de l'équipe. */
function useNoticeText(ctx: ProjectContext) {
  const wc = useQuery(() => call('workcal.get', {}), []);
  const countLate = useLateCount();
  return (c: ProcurementContractRow, today: string): string | null => {
    if (!c.noticeDeadline || c.noticeDaysLeft === null) return null;
    const state = wc.data;
    const item = ctx.items.find((i) => i.id === c.id);
    if (state && item) {
      const cal = calendarFor(assigneeOf(ctx.method.definition, item), calendarsForProject(state, ctx.project.id), { asOf: today }).calendar;
      const w = reminderWork(cal, today, c.noticeDeadline);
      if (w && !w.late) return lineDueLabel({ days: c.noticeDaysLeft, work: w });
    }
    const d = c.noticeDaysLeft;
    if (d >= 0) return `dans ${plural(d, 'jour', 'jours')} du calendrier`;
    const late = countLate(c.noticeDeadline, today, item ? assigneeOf(ctx.method.definition, item) : null);
    return late.days > 0 ? `passée depuis ${lateDays(late)}` : 'passée';
  };
}

function Figure({ label, value, currency, how, testId }: { label: string; value: number | null; currency: string | null; how: ProcurementExplanation | undefined; testId: string }) {
  return (
    <div className="procurement-figure" data-procurement={testId}>
      <dt>{label}</dt>
      <dd>{currency === null ? (value === null ? <span className="muted">—</span> : `${String(value).replace('.', ',')} %`) : <Money value={value} currency={currency} />}</dd>
      {how && <dd className="small muted finance-how">{how.text}</dd>}
    </div>
  );
}

/** FUN-N25 : remarque près d'une procédure encore égale à une valeur d'exemple de la méthode. */
export const SAMPLE_VALUE_NOTE = 'valeur d’exemple : renommez-la dans le Studio, rubrique Méthodes';

/** Vrai si la procédure du marché est une valeur d'exemple de la méthode (options « Procédure 1, 2, 3 » non renommées). */
function sampleProcedure(def: ProjectContext['method']['definition'], c: ProcurementContractRow): boolean {
  const key = c.procedure?.key;
  if (!key) return false;
  const field = findType(def, c.typeKey)?.fields.find((f) => f.type === 'enum' && (f.options ?? []).some((o) => o.key === key));
  return field !== undefined && hasSampleOptions(field);
}

type PieceLine = Pick<ProcurementPieceRow, 'id' | 'ref' | 'title' | 'typeKey' | 'state' | 'amount' | 'excluded'> & { nature: string; note: string };
/** Ce que compare chaque titre des pièces d'un marché (D-1543). */
const pieceSorts = (def: ProjectContext['method']['definition']): SortColumns<PieceLine> => ({
  ref: { value: (r) => r.ref },
  nature: { value: (r) => r.nature },
  title: { value: (r) => r.title },
  state: { value: (r) => stateOrder(def, r.typeKey, r.state) },
  amount: { value: (r) => r.amount, first: -1 },
  note: { value: (r) => r.note },
});

export function ContractCard({ c, s, ctx, writable, notice }: { c: ProcurementContractRow; s: ProcurementSummary; ctx: ProjectContext; writable: boolean; notice: string | null }) {
  const how = (k: string) => c.explanations.find((e) => e.key === k);
  const amendments = s.amendments.filter((a) => a.contractId === c.id);
  const pieces = s.pieces.filter((p) => p.contractId === c.id);
  const alerts = s.alerts.filter((a) => a.itemId === c.id);
  const def = ctx.method.definition;
  const payable = payableInvoiceTypes(def);
  // Remarque d'une pièce : sans commande liée, devis non suivi, et (étape 4) mention de paiement d'une facture.
  const pieceNote = (p: (typeof pieces)[number]) =>
    [p.pending ? 'Pas encore passée' : '', p.withoutOrder ? 'Sans commande liée' : p.followed === false ? 'Non suivi d’une commande' : '', paymentMention(p, payable) ?? ''].filter(Boolean).join(' · ');
  const cut = useSliced();
  const all: PieceLine[] = [...amendments.map((a) => ({ ...a, nature: 'Avenant', note: a.pending ? 'Pas encore signé' : '' })), ...pieces.map((p) => ({ ...p, nature: natureOf(p), note: pieceNote(p) }))];
  const sorts = useMemo(() => pieceSorts(def), [def]);
  const sort = useTableSort(`market-pieces ${c.id}`, all, sorts);
  const rows = cut(sort.rows, 'pieces');
  const flags = cut(alerts, 'alertes');
  return (
    <section className={`finance-block procurement-contract ${alerts.some((a) => a.level === 'danger') ? 'finance-block-danger' : ''}`} data-procurement="marche" data-item-ref={c.ref} aria-labelledby={`procurement-${c.id}`}>
      <h2 id={`procurement-${c.id}`}>
        <span className="ref">{c.ref}</span>{' '}
        <button type="button" className="link-button" onClick={() => ctx.openItem(c.id)}>
          {c.title}
        </button>{' '}
        <StateBadge workflow={findWorkflow(def, c.typeKey)} state={c.state} />
        {c.excluded && <span className="small muted"> (annulé : sans alerte)</span>}
      </h2>
      <p className="small">
        {c.number && <>N° {c.number} · </>}
        {c.supplier && <>Fournisseur : {c.supplier.itemId ? <button type="button" className="link-button" onClick={() => ctx.openItem(c.supplier!.itemId!)}>{c.supplier.label}</button> : c.supplier.label} · </>}
        {c.procedure && <>Procédure : {c.procedure.label}{sampleProcedure(def, c) ? <span className="muted" data-procurement="valeur-exemple"> ({SAMPLE_VALUE_NOTE})</span> : null} · </>}
        {c.start && <>Du {formatDateFr(c.start)} </>}
        {c.end && <>au {formatDateFr(c.end)}</>}
      </p>
      {c.noticeDeadline && (
        <p className="small" data-procurement="preavis">
          Date limite de préavis : <strong>{formatDateFr(c.noticeDeadline)}</strong>
          {c.open && notice ? ` (${notice})` : ''}
        </p>
      )}
      <dl className="procurement-figures">
        <Figure label="Montant initial" value={c.initial} currency={s.currency} how={how('initial')} testId="initial" />
        <Figure label={`Avenants (${c.amendmentsCount})`} value={c.amendmentsTotal} currency={s.currency} how={how('amendments')} testId="avenants" />
        {c.amendmentsPendingCount > 0 && <Figure label={`Avenants pas encore signés (${c.amendmentsPendingCount})`} value={c.amendmentsPending} currency={s.currency} how={undefined} testId="avenants-en-attente" />}
        <Figure label="Montant actuel" value={c.current} currency={s.currency} how={how('current')} testId="actuel" />
        <Figure label="Part des avenants" value={c.amendmentShare} currency={null} how={how('amendment_share')} testId="part-avenants" />
        <Figure label="Commandé" value={c.ordered} currency={s.currency} how={how('ordered')} testId="commande" />
        {c.pending > 0 && <Figure label="Commandes pas encore passées" value={c.pending} currency={s.currency} how={undefined} testId="en-attente" />}
        <Figure label="Facturé" value={c.invoiced} currency={s.currency} how={how('invoiced')} testId="facture" />
        <Figure label={c.capSource === 'ceiling' ? 'Reste sous le plafond' : 'Reste sous le montant actuel'} value={c.remaining} currency={s.currency} how={how('remaining')} testId="reste" />
        {c.quotesPending !== null && (
          <div className="procurement-figure" data-procurement="devis-non-suivis">
            <dt>Devis non suivis</dt>
            <dd>{c.quotesPending}</dd>
            {how('quotes_pending') && <dd className="small muted finance-how">{how('quotes_pending')!.text}</dd>}
          </div>
        )}
      </dl>
      {alerts.length > 0 && (
        <ul className="finance-alerts" data-procurement="alertes-marche">
          {flags.shown.map((a, k) => (
            <li key={k} className={`finance-alert-${a.level}`}>
              <span className={`finance-flag finance-flag-${a.level}`}>{a.level === 'danger' ? 'Alerte' : 'Attention'}</span> {a.message}
            </li>
          ))}
          <MoreItem slice={flags} what="alertes" />
        </ul>
      )}
      {writable && !c.excluded && (
        <div className="finance-toolbar">
          {s.types.amendments.map((t) => (
            <Button key={t.typeKey} size="sm" onClick={() => ctx.createItem(t.typeKey, { fields: { [t.contractField]: c.id } })}>
              + {t.label}
            </Button>
          ))}
          {s.types.pieces
            .filter((t) => t.contractField)
            .map((t) => (
              <Button key={t.typeKey} size="sm" onClick={() => ctx.createItem(t.typeKey, { fields: { [t.contractField!]: c.id } })}>
                + {t.label}
              </Button>
            ))}
        </div>
      )}
      {amendments.length + pieces.length > 0 && (
        <div className="table-wrap">
          <table aria-label="Pièces du marché" className="table" data-procurement="pieces-marche">
            <thead>
              <tr>
                <SortTh by={sort} id="ref">Réf.</SortTh>
                <SortTh by={sort} id="nature">Nature</SortTh>
                <SortTh by={sort} id="title">Objet</SortTh>
                <SortTh by={sort} id="state">Statut</SortTh>
                <SortTh by={sort} id="amount" className="finance-num">
                  Montant
                </SortTh>
                <SortTh by={sort} id="note">Remarque</SortTh>
              </tr>
            </thead>
            <tbody>
              {rows.shown.map((r) => (
                <tr key={r.id} data-item-ref={r.ref} className={r.excluded ? 'finance-excluded' : undefined}>
                  <td className="ref">{r.ref}</td>
                  <td>{r.nature}</td>
                  <td>
                    <button type="button" className="link-button" onClick={() => ctx.openItem(r.id)}>
                      {r.title}
                    </button>
                    {r.excluded && <span className="small muted"> (annulé : exclu)</span>}
                  </td>
                  <td>
                    <StateBadge workflow={findWorkflow(def, r.typeKey)} state={r.state} />
                  </td>
                  <td className="finance-num">
                    <Money value={r.amount} currency={s.currency} />
                  </td>
                  <td className="small">{r.note || <span className="muted">—</span>}</td>
                </tr>
              ))}
              <MoreRow slice={rows} what="pièces" span={6} />
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** Onglets que la méthode règle (D-773 à D-777) : sans réglage, l'écran reste celui des marchés. */
function followUpTabs(config: ProcurementConfig | null): { key: string; label: string; Panel: typeof OrdersPanel }[] {
  const pieces = config?.pieces ?? [];
  return [
    ...(pieces.some((p) => p.kind === 'quote') ? [{ key: 'offres', label: 'Comparer les offres', Panel: OffersPanel }] : []),
    ...(pieces.some((p) => p.kind === 'order' && p.pendingStates) || (config?.orderLines ?? []).length > 0 ? [{ key: 'commandes', label: 'Commandes et réceptions', Panel: OrdersPanel }] : []),
    ...(pieces.some((p) => p.kind === 'invoice' && (p.dueField || p.approvedStates)) ? [{ key: 'factures', label: 'Factures', Panel: InvoicesPanel }] : []),
    ...((config?.equipment ?? []).length > 0 ? [{ key: 'materiel', label: 'Matériel', Panel: EquipmentPanel }] : []),
  ];
}

/** Rubrique « Marchés et achats » ; D-363 : la vue liste des marchés de la méthode (« Registre des marchés ») y est un onglet. */
export function ProcurementTab({ ctx }: { ctx: ProjectContext }) {
  const q = useProcurement(ctx);
  const def = ctx.method.definition;
  const config = useMemo(() => resolveProcurementConfig(def).config, [def]);
  const loaded = (render: (s: ProcurementSummary) => ReactNode) => {
    if (q.error) return <ErrorBanner error={q.error} title="Impossible de calculer les marchés et achats." />;
    return q.data === undefined ? <Spinner /> : render(q.data);
  };
  return (
    <RegisterTabs
      ctx={ctx}
      holder="procurement"
      mainLabel="Suivi des marchés"
      label="Marchés et achats du projet"
      extra={followUpTabs(config).map(({ key, label, Panel }) => ({
        key,
        label,
        render: () =>
          loaded((s) => (
            <>
              <MethodUpdateNote ctx={ctx} screen="procurement" />
              <Panel ctx={ctx} s={s} config={config!} />
            </>
          )),
      }))}
    >
      {loaded((s) => (
        <>
          <MethodUpdateNote ctx={ctx} screen="procurement" />
          <ProcurementScreen ctx={ctx} s={s} />
        </>
      ))}
    </RegisterTabs>
  );
}

function ProcurementScreen({ ctx, s }: { ctx: ProjectContext; s: ProcurementSummary }) {
  const noticeText = useNoticeText(ctx);
  const [picking, setPicking] = useState(false);
  const cut = useSliced();
  if (!s.configured) {
    return (
      <div data-procurement="non-configure">
        <EmptyState title="La méthode de ce projet ne suit pas les marchés et achats">
          <p>{s.explanations[0]?.text}</p>
          {s.issues.length > 0 && (
            <ul>
              {s.issues.map((i, k) => (
                <li key={k}>{i.message}</li>
              ))}
            </ul>
          )}
        </EmptyState>
      </div>
    );
  }
  const writable = typesWritable(ctx.project, ctx.method.definition, [...s.types.contracts, ...s.types.suppliers, ...s.types.pieces].map((t) => t.typeKey));
  const today = s.today || toIsoDate(new Date());
  const outside = piecesWithoutReadableContract(s);
  const supplierType = s.types.suppliers[0]?.typeKey;
  const vat = vatOf(ctx.project.fields);
  const onContracts = new Set(s.contracts.map((c) => c.id));
  const others = s.alerts.filter((a) => !onContracts.has(a.itemId));
  const [contracts, loose] = [cut(s.contracts, 'marches'), cut(outside, 'hors-marche')];
  return (
    <div className="finance procurement" data-procurement="onglet">
      <PageActions>
        {writable && (
          <>
          {/* S2 (audit de simplicité) : un seul bouton plein, le premier type ; les autres en boutons ordinaires. */}
          {[...s.types.contracts, ...s.types.suppliers].map((t, i) => (
            <Button key={t.typeKey} variant={i === 0 ? 'primary' : 'secondary'} data-shortcut={i === 0 ? 'new' : undefined} onClick={() => ctx.createItem(t.typeKey)}>
              + {t.label}
            </Button>
          ))}
          {supplierType !== undefined && <Button onClick={() => setPicking(true)}>Choisir dans l’annuaire…</Button>}
          {s.types.pieces
            .filter((t) => !t.contractField)
            .map((t) => (
              <Button key={t.typeKey} onClick={() => ctx.createItem(t.typeKey)}>
                + {t.label}
              </Button>
            ))}
          </>
        )}
        {s.contracts.length + s.amendments.length + s.pieces.length > 0 && <RegisterExportButton register="procurement" project={ctx.project} />}
      </PageActions>
      {picking && supplierType !== undefined && <PickSuppliersDialog projectId={ctx.project.id} typeKey={supplierType} present={s.suppliers} onClose={() => setPicking(false)} />}
      <VatSetting project={ctx.project} def={ctx.method.definition} items={ctx.items} />
      <MoreHelp lead="Une alerte de seuil est à vérifier par une personne.">
      <p>
        {vat ? `Montants en ${VAT_BASIS_LABELS[vat.tracked]}, convertis avec le taux de TVA de chaque fiche. Les paiements et les accords sont en TTC.` : 'Montants additionnés tels que saisis (aucune conversion HT ou TTC).'} Les seuils et ratios sont ceux saisis par la méthode : une alerte de seuil est « à vérifier par une personne ».
        {!s.budgetLinked && ' Les montants ne sont pas comparés au budget : la méthode de ce projet ne relie pas les commandes et les factures à une ligne budgétaire.'}
      </p>
      <ul className="finance-explain" data-procurement="explications">
        {s.explanations.map((e) => (
          <li key={e.key}>
            <strong>{e.label} :</strong> {e.text}
          </li>
        ))}
      </ul>
      </MoreHelp>
      {s.alerts.length > 0 && (
      <section className={`finance-block ${s.alerts.some((a) => a.level === 'danger') ? 'finance-block-danger' : ''}`} aria-labelledby="procurement-alerts-title" data-procurement="alertes">
        <h2 id="procurement-alerts-title">{alertsTitle(s.alerts)}</h2>
        <ProcurementAlerts alerts={s.alerts} openItem={ctx.openItem} />
      </section>
      )}
      {s.contracts.length === 0 ? (
        <EmptyState title="Aucun marché ni contrat dans ce projet">Les alertes et les montants paraissent dès le premier marché.</EmptyState>
      ) : (
        <>
          {contracts.shown.map((c) => (
            <ContractCard key={c.id} c={c} s={s} ctx={ctx} writable={writable} notice={noticeText(c, today)} />
          ))}
          <MoreCards slice={contracts} what="marchés" rows='[data-procurement="marche"]' />
        </>
      )}
      {outside.length > 0 && (
        <section className="finance-block" data-procurement="hors-marche" aria-labelledby="procurement-outside-title">
          <h2 id="procurement-outside-title">Pièces sans marché lisible ({outside.length})</h2>
          <ul>
            {loose.shown.map((p) => (
              <li key={p.id}>
                <span className="ref">{p.ref}</span> {natureOf(p)} —{' '}
                <button type="button" className="link-button" onClick={() => ctx.openItem(p.id)}>
                  {p.title}
                </button>{' '}
                <Money value={p.amount} currency={s.currency} />
              </li>
            ))}
            <MoreItem slice={loose} what="pièces" />
          </ul>
        </section>
      )}
      {others.length > 0 && <p className="small muted">{plural(others.length, 'alerte porte', 'alertes portent')} sur une pièce : voir la liste des alertes.</p>}
    </div>
  );
}
