/**
 * Onglet « Marchés et achats » d'un projet (UC-18, BAO-10) : par marché, montants, avenants, commandé, facturé, reste
 * sous le plafond, préavis, pièces liées et explications ; alertes. Lecture par `callIfAllowed` : un compte sans le droit
 * ne fait aucun appel (aucun refus inscrit au Journal). Création d'un avenant ou d'une pièce depuis un marché par la fiche
 * d'élément existante, référence préremplie (`ctx.createItem`). Projet clos, archivé ou copie reçue : aucun bouton de
 * création (`projectWritable`).
 */
import type { ProcurementContractRow, ProcurementExplanation, ProcurementSummary, PieceKind } from '../../../core/contracts/api/procurement';
import type { ChangeNotice } from '../../../core/contracts/entities';
import type { WorkcalState } from '../../../core/contracts/api/workcal';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { projectWritable } from '../../../core/domain/project-writable';
import { hasSampleOptions } from '../../../core/domain/sample-options';
import { calendarFor } from '../../../core/domain/workcal-resolve';
import { calendarsForProject } from '../../../core/domain/workcal-lent';
import { formatAmount } from '../../../core/finance/format';
import { payableInvoiceTypes, paymentMention, piecesWithoutReadableContract } from '../../../core/procurement';
import { assigneeOf, reminderWork } from '../../../core/reminders/compute';
import { useQuery } from '../../api/hooks';
import { callIfAllowed, permissionFor } from '../../components/permissions';
import { plural } from '../../components/text';
import { Button, EmptyState, ErrorBanner, Spinner } from '../../components/ui';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';
import { RegisterTabs } from '../projects/RegisterTabs';

export const KIND_LABELS: Record<PieceKind, string> = { quote: 'Devis', order: 'Commande', invoice: 'Facture' };

export function Money({ value, currency }: { value: number | null; currency: string }) {
  if (value === null) return <span className="muted">—</span>;
  return (
    <span className={value < 0 ? 'finance-negative' : undefined}>
      {formatAmount(value)} {currency}
    </span>
  );
}

/** Lecture du résumé, seulement si le droit est acquis (sinon `null`, sans appel). */
export function useProcurement(ctx: ProjectContext) {
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === ctx.project.id);
  return useQuery(() => callIfAllowed('procurement.summary', { projectId: ctx.project.id }, ctx.project.id), [ctx.project.id], concerns);
}

/** « dans N jours de travail » : compte unique des rappels (`reminderWork`), jours de la personne responsable ou de l'équipe. */
function useNoticeText(ctx: ProjectContext) {
  const wc = useQuery(() => callIfAllowed('workcal.get', {}), []);
  return (c: ProcurementContractRow, today: string): string | null => {
    if (!c.noticeDeadline || c.noticeDaysLeft === null) return null;
    const state = wc.data as WorkcalState | null | undefined;
    const item = ctx.items.find((i) => i.id === c.id);
    if (state && item) {
      const cal = calendarFor(assigneeOf(ctx.method.definition, item), calendarsForProject(state, ctx.project.id), { asOf: today }).calendar;
      const w = reminderWork(cal, today, c.noticeDeadline);
      if (w) return w.late ? `passée${w.count ? ` depuis ${plural(w.count, 'jour de travail', 'jours de travail')}` : ''}` : `dans ${plural(w.count, 'jour de travail', 'jours de travail')}`;
    }
    const d = c.noticeDaysLeft;
    return d < 0 ? `passée depuis ${plural(-d, 'jour', 'jours')}` : `dans ${plural(d, 'jour', 'jours')} du calendrier`;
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

export function ContractCard({ c, s, ctx, writable, notice }: { c: ProcurementContractRow; s: ProcurementSummary; ctx: ProjectContext; writable: boolean; notice: string | null }) {
  const how = (k: string) => c.explanations.find((e) => e.key === k);
  const amendments = s.amendments.filter((a) => a.contractId === c.id);
  const pieces = s.pieces.filter((p) => p.contractId === c.id);
  const alerts = s.alerts.filter((a) => a.itemId === c.id);
  const def = ctx.method.definition;
  const payable = payableInvoiceTypes(def);
  // Remarque d'une pièce : sans commande liée, devis non suivi, et (étape 4) mention de paiement d'une facture.
  const pieceNote = (p: (typeof pieces)[number]) =>
    [p.withoutOrder ? 'Sans commande liée' : p.followed === false ? 'Non suivi d’une commande' : '', paymentMention(p, payable) ?? ''].filter(Boolean).join(' · ');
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
        {c.supplier && <>Titulaire : {c.supplier.itemId ? <button type="button" className="link-button" onClick={() => ctx.openItem(c.supplier!.itemId!)}>{c.supplier.label}</button> : c.supplier.label} · </>}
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
        <Figure label="Montant actuel" value={c.current} currency={s.currency} how={how('current')} testId="actuel" />
        <Figure label="Part des avenants" value={c.amendmentShare} currency={null} how={how('amendment_share')} testId="part-avenants" />
        <Figure label="Commandé" value={c.ordered} currency={s.currency} how={how('ordered')} testId="commande" />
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
          {alerts.map((a, k) => (
            <li key={k} className={`finance-alert-${a.level}`}>
              <span className={`finance-flag finance-flag-${a.level}`}>{a.level === 'danger' ? 'Alerte' : 'Attention'}</span> {a.message}
            </li>
          ))}
        </ul>
      )}
      {writable && !c.excluded && (
        <div className="finance-toolbar">
          {s.types.amendments.map((t) => (
            <Button key={t.typeKey} size="sm" onClick={() => ctx.createItem(t.typeKey, { fields: { [t.contractField]: c.id } })}>
              Ajouter : {t.label}
            </Button>
          ))}
          {s.types.pieces
            .filter((t) => t.contractField)
            .map((t) => (
              <Button key={t.typeKey} size="sm" onClick={() => ctx.createItem(t.typeKey, { fields: { [t.contractField!]: c.id } })}>
                Ajouter : {t.label}
              </Button>
            ))}
        </div>
      )}
      {amendments.length + pieces.length > 0 && (
        <div className="table-wrap">
          <table className="table" data-procurement="pieces-marche">
            <thead>
              <tr>
                <th scope="col">Réf.</th>
                <th scope="col">Nature</th>
                <th scope="col">Objet</th>
                <th scope="col">État</th>
                <th scope="col" className="finance-num">
                  Montant
                </th>
                <th scope="col">Remarque</th>
              </tr>
            </thead>
            <tbody>
              {[...amendments.map((a) => ({ ...a, nature: 'Avenant', note: '' })), ...pieces.map((p) => ({ ...p, nature: KIND_LABELS[p.kind], note: pieceNote(p) }))].map((r) => (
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
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** Rubrique « Marchés et achats » ; D-363 : la vue liste des marchés de la méthode (« Registre des marchés ») y est un onglet. */
export function ProcurementTab({ ctx }: { ctx: ProjectContext }) {
  return (
    <RegisterTabs ctx={ctx} holder="procurement" mainLabel="Suivi des marchés" label="Marchés et achats du projet">
      <ProcurementScreen ctx={ctx} />
    </RegisterTabs>
  );
}

function ProcurementScreen({ ctx }: { ctx: ProjectContext }) {
  const q = useProcurement(ctx);
  const noticeText = useNoticeText(ctx);
  // Droit de créer (`items.create`) lu sans appel « pour voir » ; « selon le type » (`partial`) vaut refus : aucun bouton.
  const createRight = useQuery(() => permissionFor('items.create', ctx.project.id), [ctx.project.id]);
  if (q.error) return <ErrorBanner error={q.error} title="Impossible de calculer les marchés et achats." />;
  if (q.data === undefined) return <Spinner />;
  const s = q.data;
  if (s === null) {
    return (
      <div data-procurement="sans-droit">
        <EmptyState title="Marchés et achats : lecture non accordée">
          <p>Votre rôle ne permet pas de lire les marchés et achats de ce projet (groupe « Budget et charge »).</p>
        </EmptyState>
      </div>
    );
  }
  if (!s.configured) {
    return (
      <div data-procurement="non-configure">
        <EmptyState title="Marchés et achats : module non configuré pour cette méthode">
          <p>{s.explanations[0]?.text}</p>
          {s.issues.length > 0 && (
            <ul>
              {s.issues.map((i, k) => (
                <li key={k}>
                  {i.path ? <code>{i.path}</code> : null} {i.message}
                </li>
              ))}
            </ul>
          )}
        </EmptyState>
      </div>
    );
  }
  const writable = projectWritable(ctx.project) && createRight.data === 'yes';
  const today = s.today || toIsoDate(new Date());
  const outside = piecesWithoutReadableContract(s);
  const others = s.alerts.filter((a) => !s.contracts.some((c) => c.id === a.itemId));
  return (
    <div className="finance procurement" data-procurement="onglet">
      <div className="finance-toolbar">
        {writable &&
          // S2 (audit de simplicité) : un seul bouton bleu, le premier type ; les autres en boutons ordinaires.
          [...s.types.contracts, ...s.types.suppliers].map((t, i) => (
            <Button key={t.typeKey} variant={i === 0 ? 'primary' : 'secondary'} onClick={() => ctx.createItem(t.typeKey)}>
              Nouvel élément : {t.label}
            </Button>
          ))}
        {writable &&
          s.types.pieces
            .filter((t) => !t.contractField)
            .map((t) => (
              <Button key={t.typeKey} onClick={() => ctx.createItem(t.typeKey)}>
                Nouvel élément : {t.label}
              </Button>
            ))}
      </div>
      <p className="small muted">
        Le registre des marchés (liste, impression, export) est l’onglet voisin quand la méthode le prévoit. Montants additionnés tels que saisis (aucune
        conversion HT ou TTC). Les seuils et ratios sont ceux saisis par la méthode : une alerte de seuil est « à vérifier par une personne ».
        {!s.budgetLinked && ' Les montants ne sont pas comparés au budget : la méthode de ce projet ne relie pas les commandes et les factures à une ligne budgétaire.'}
      </p>
      <section className={`finance-block ${s.alerts.some((a) => a.level === 'danger') ? 'finance-block-danger' : ''}`} aria-labelledby="procurement-alerts-title" data-procurement="alertes">
        <h2 id="procurement-alerts-title">Alertes ({s.alerts.length})</h2>
        {s.alerts.length === 0 ? (
          <p className="muted small">Aucune alerte.</p>
        ) : (
          <ul className="finance-alerts">
            {s.alerts.map((a, k) => (
              <li key={k} className={`finance-alert-${a.level}`}>
                <span className={`finance-flag finance-flag-${a.level}`}>{a.level === 'danger' ? 'Alerte' : 'Attention'}</span> {a.message}{' '}
                <button type="button" className="link-button small" onClick={() => ctx.openItem(a.itemId)}>
                  Ouvrir la fiche
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {s.contracts.length === 0 ? (
        <p className="muted">Aucun marché ni contrat dans ce projet.</p>
      ) : (
        s.contracts.map((c) => <ContractCard key={c.id} c={c} s={s} ctx={ctx} writable={writable} notice={noticeText(c, today)} />)
      )}
      {outside.length > 0 && (
        <section className="finance-block" data-procurement="hors-marche" aria-labelledby="procurement-outside-title">
          <h2 id="procurement-outside-title">Pièces sans marché lisible ({outside.length})</h2>
          <ul>
            {outside.map((p) => (
              <li key={p.id}>
                <span className="ref">{p.ref}</span> {KIND_LABELS[p.kind]} —{' '}
                <button type="button" className="link-button" onClick={() => ctx.openItem(p.id)}>
                  {p.title}
                </button>{' '}
                <Money value={p.amount} currency={s.currency} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {others.length > 0 && <p className="small muted">{plural(others.length, 'alerte porte', 'alertes portent')} sur une pièce : voir la liste des alertes.</p>}
      <section className="finance-block" aria-labelledby="procurement-explain-title" data-procurement="explications">
        <h2 id="procurement-explain-title">Comment ces résultats sont calculés</h2>
        <ul className="finance-explain">
          {s.explanations.map((e) => (
            <li key={e.key}>
              <strong>{e.label} :</strong> {e.text}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
