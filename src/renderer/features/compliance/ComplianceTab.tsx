/**
 * Onglet « Exigences et preuves » (D-799, D-800 ; UC-16, UC-25) : ce que chaque exigence a comme preuve valable et jusqu'à quand, puis toutes les
 * preuves, assurances comprises. Accepter, renouveler et noter un contrôle se font d'ici ; rien n'est accepté sans un clic d'une personne.
 */
import { useMemo, useState } from 'react';
import {
  CHECK_LABELS,
  complianceFigures,
  complianceOverview,
  COVER_LABELS,
  heldText,
  PROOF_STATUS_LABELS,
  proofPreset,
  renewalPreset,
  resolveComplianceConfig,
  type CheckStatus,
  type ComplianceConfig,
  type CoverStatus,
  type ProofRow,
  type ProofStatus,
  type RequirementRow,
} from '../../../core/compliance';
import type { Item } from '../../../core/contracts/entities';
import { deliverableMove } from '../../../core/deliverables/follow-up';
import { toIsoDate } from '../../../core/domain/dates';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import type { SortColumns } from '../../../core/domain/table-sort';
import { itemWritable } from '../../../core/domain/project-writable';
import { call } from '../../api/client';
import { LateNote } from '../../components/overdue';
import { formatDate } from '../../components/dates';
import { rowGestureFocus } from '../../components/gesture-focus';
import { KeyFigures } from '../../components/KeyFigures';
import { useLateCount } from '../../components/late-days';
import { MoreHelp } from '../../components/MoreHelp';
import { PageActions } from '../../components/page-actions';
import { RegisterExportButton } from '../../components/print/RegisterExportButton';
import { SpaceCard } from '../../components/SpaceCard';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { plural } from '../../components/text';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Tabs } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import type { ProjectContext } from '../types';
import { CheckDialog } from './CheckDialog';

const PROOF_TONES: Record<ProofStatus, string> = { valid: 'success', soon: 'warning', expired: 'danger', awaited: 'info', later: 'info', replaced: 'neutral', dropped: 'neutral' };
const COVER_TONES: Record<CoverStatus, string> = { covered: 'success', soon: 'warning', partial: 'warning', expired: 'danger', none: 'warning', dropped: 'neutral' };
const CHECK_TONES: Record<CheckStatus, string> = { none: 'neutral', ok: 'success', soon: 'warning', late: 'late' };

/** Ce que compare chaque titre (D-1543). Une situation se range par ce qu'elle demande : ce qui manque ou a pris fin d'abord. */
const COVER_ORDER: readonly CoverStatus[] = ['expired', 'none', 'partial', 'soon', 'covered', 'dropped'];
const PROOF_ORDER: readonly ProofStatus[] = ['expired', 'soon', 'awaited', 'later', 'valid', 'replaced', 'dropped'];
/** Sans limite : après toutes les dates. */
const NO_END = '9999-12-31';
const REQUIREMENT_SORTS: SortColumns<RequirementRow> = {
  ref: { value: (r) => r.ref },
  cover: { value: (r) => [COVER_ORDER.indexOf(r.cover), r.until ?? NO_END] },
  check: { value: (r) => (r.check === 'none' ? null : r.nextCheck) },
};
const PROOF_SORTS: SortColumns<ProofRow> = {
  ref: { value: (p) => p.ref },
  end: { value: (p) => p.end ?? (p.status === 'awaited' ? null : NO_END) },
  status: { value: (p) => PROOF_ORDER.indexOf(p.status) },
};

const daysText = (n: number) => (n === 0 ? 'dernier jour' : `encore ${plural(n, 'jour', 'jours')}`);
const needsWork = (r: RequirementRow) => r.cover !== 'dropped' && (r.cover !== 'covered' || r.check === 'soon' || r.check === 'late');
const proofNeedsWork = (p: ProofRow) => p.status === 'soon' || p.status === 'expired' || p.status === 'awaited';

function useOverview(ctx: ProjectContext) {
  const def = ctx.method.definition;
  const state = useMemo(() => resolveComplianceConfig(def), [def]);
  const today = toIsoDate(new Date());
  const overview = useMemo(() => (state.config ? complianceOverview(def, state.config, ctx.items, today) : null), [def, state, ctx.items, today]);
  return { state, today, overview };
}

function ItemLink({ ctx, row }: { ctx: ProjectContext; row: { id: string; ref: string; title: string } }) {
  return (
    <button type="button" className="link-button" onClick={() => ctx.openItem(row.id)}>
      <span className="ref">{row.ref}</span> {row.title}
    </button>
  );
}

function Requirements({ ctx, rows, config, items, onCheck }: { ctx: ProjectContext; rows: readonly RequirementRow[]; config: ComplianceConfig; items: ReadonlyMap<string, Item>; onCheck: (row: RequirementRow, button: HTMLElement) => void }) {
  const def = ctx.method.definition;
  const countLate = useLateCount();
  const today = toIsoDate(new Date());
  const req = config.requirements!;
  const checks = !!(req.nextCheckField || req.lastCheckField);
  const provable = config.proofs.filter((p) => p.requirementField && itemWritable(ctx.project, def, p.typeKey));
  const sort = useTableSort(`requirements ${ctx.project.id}`, rows, REQUIREMENT_SORTS);
  const mayCheck = checks && itemWritable(ctx.project, def, req.typeKey);
  return (
    <div className="table-wrap">
      <table className="table compliance-table">
        <caption className="sr-only">Exigences du projet</caption>
        <thead>
          <tr>
            <SortTh by={sort} id="ref">Exigence</SortTh>
            <SortTh by={sort} id="cover">Preuve valable</SortTh>
            {checks && <SortTh by={sort} id="check">Contrôle</SortTh>}
            {(provable.length > 0 || mayCheck) && <th scope="col">Gestes</th>}
          </tr>
        </thead>
        <tbody>
          {sort.rows.map((r) => (
            <tr key={r.id} data-requirement={r.ref} data-cover={r.cover}>
              <td>
                <ItemLink ctx={ctx} row={r} />
                <div className="compliance-note">
                  {r.stateLabel && <span>{r.stateLabel}</span>}
                  {r.owner && <span>Responsable : {r.owner}</span>}
                </div>
              </td>
              <td>
                <Badge tone={COVER_TONES[r.cover]}>{COVER_LABELS[r.cover]}</Badge>
                {heldText(r) && <span className="compliance-date">{heldText(r)}</span>}
                {(r.cover === 'covered' || r.cover === 'soon') && <span className="compliance-date">{r.until ? `jusqu’au ${formatDate(r.until)}` : 'sans limite'}</span>}
                {r.proofs.length > 0 && (
                  <ul className="compliance-proofs" aria-label={`Preuves de ${r.ref}`}>
                    {r.proofs.map((p) => (
                      <li key={p.id}>
                        <button type="button" className="link-button" onClick={() => ctx.openItem(p.id)}>
                          {p.ref} {p.title}
                        </button>{' '}
                        <span className={p.status === 'expired' ? 'compliance-late' : 'muted'}>({PROOF_STATUS_LABELS[p.status].toLowerCase()})</span>
                      </li>
                    ))}
                  </ul>
                )}
              </td>
              {checks && (
                <td>
                  {r.check === 'none' ? (
                    <span className="muted">{r.lastCheck ? 'Pas d’autre contrôle prévu' : '—'}</span>
                  ) : (
                    <>
                      <Badge tone={CHECK_TONES[r.check]}>{CHECK_LABELS[r.check]}</Badge>
                      <span className="compliance-date">le {formatDate(r.nextCheck!)}</span>
                      {r.check === 'late' && <LateNote late={countLate(r.nextCheck!, today, r.owner)} />}
                    </>
                  )}
                  {r.lastCheck && <div className="small muted">Dernier : {formatDate(r.lastCheck)}</div>}
                </td>
              )}
              {(provable.length > 0 || mayCheck) && (
                <td>
                  {r.cover !== 'dropped' && (
                    <div className="compliance-gestures">
                      {provable.map((p) => (
                        <Button key={p.typeKey} size="sm" aria-label={`Ajouter une preuve à ${r.ref}${provable.length > 1 ? ` : ${findType(def, p.typeKey)!.label}` : ''}`} onClick={() => ctx.createItem(p.typeKey, proofPreset(def, p, r.id, r.proofs, r.needed) ?? {})}>
                          {provable.length > 1 ? `+ ${findType(def, p.typeKey)!.label}` : 'Ajouter une preuve'}
                        </Button>
                      ))}
                      {mayCheck && items.has(r.id) && (
                        <Button size="sm" variant="ghost" aria-label={`Contrôle fait : ${r.ref}`} onClick={(e) => onCheck(r, e.currentTarget)}>
                          Contrôle fait…
                        </Button>
                      )}
                    </div>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Proofs({ ctx, rows, config, items, today }: { ctx: ProjectContext; rows: readonly ProofRow[]; config: ComplianceConfig; items: ReadonlyMap<string, Item>; today: string }) {
  const def = ctx.method.definition;
  const { run, error, busy } = useRunner({ once: true });
  const writable = config.proofs.some((p) => itemWritable(ctx.project, def, p.typeKey));
  const sort = useTableSort(`proofs ${ctx.project.id}`, rows, PROOF_SORTS);
  const refs = (ids: readonly string[]) => ids.flatMap((id) => items.get(id)?.ref ?? []).join(', ');
  const accept = (p: ProofRow) => {
    const item = items.get(p.id);
    const to = findWorkflow(def, p.typeKey)?.states.find((s) => s.category === 'done');
    const move = item && to && p.status === 'awaited' ? deliverableMove(def, item, to.key) : 'none';
    if (!item || !to || move === 'none') return null;
    return (
      <Button
        size="sm"
        disabled={busy}
        aria-label={`Accepter ${p.ref}`}
        onClick={(e) => {
          // Un commentaire, une condition ou un passage réservé : la fiche le demande et le dit.
          if (move !== 'direct' || findWorkflow(def, p.typeKey)?.transitions?.some((t) => t.roles?.length || t.otherPerson)) return ctx.openItem(p.id);
          const end = rowGestureFocus(e.currentTarget);
          void run(() => call('items.transition', { id: item.id, rev: item.rev, to: to.key }), `${p.ref} est acceptée.`).then((done) => end(!!done));
        }}
      >
        Accepter
      </Button>
    );
  };
  return (
    <>
      <ErrorBanner error={error} title="Preuve non acceptée." />
      <div className="table-wrap">
        <table className="table compliance-table">
          <caption className="sr-only">Preuves du projet</caption>
          <thead>
            <tr>
              <SortTh by={sort} id="ref">Preuve</SortTh>
              <SortTh by={sort} id="end">Validité</SortTh>
              <SortTh by={sort} id="status">Situation</SortTh>
              {writable && <th scope="col">Gestes</th>}
            </tr>
          </thead>
          <tbody>
            {sort.rows.map((p) => {
              const item = items.get(p.id);
              const renewal = item && !p.successor && !p.renewal && (p.status === 'soon' || p.status === 'expired' || (p.status === 'valid' && p.end)) ? renewalPreset(def, config, item, today, (id) => items.get(id)?.deletedAt === null) : null;
              return (
                <tr key={p.id} data-proof={p.ref} data-status={p.status}>
                  <td>
                    <ItemLink ctx={ctx} row={p} />
                    <div className="compliance-note">
                      {p.requirementIds.length > 0 && refs(p.requirementIds) && <span>Pour {refs(p.requirementIds)}</span>}
                      {p.owner && <span>Responsable : {p.owner}</span>}
                      {p.files > 0 && <span>{plural(p.files, 'fichier', 'fichiers')}</span>}
                    </div>
                  </td>
                  <td>
                    {p.end ? formatDate(p.end) : p.status === 'awaited' ? <span className="muted">—</span> : 'Sans limite'}
                    {p.start && <div className="small muted">Depuis le {formatDate(p.start)}</div>}
                  </td>
                  <td>
                    <Badge tone={PROOF_TONES[p.status]}>{PROOF_STATUS_LABELS[p.status]}</Badge>
                    <div className="compliance-note">
                      {p.status === 'soon' && <span className="compliance-late">{daysText(p.daysLeft!)}</span>}
                      {p.status === 'awaited' && p.due && <span>pour le {formatDate(p.due)}</span>}
                      {p.successor && <span>{p.status === 'replaced' ? `Remplacée par ${p.successor.ref}` : `${p.successor.ref} prendra la suite`}</span>}
                      {p.renewal && (
                        <button type="button" className="link-button" onClick={() => ctx.openItem(p.renewal!.id)}>
                          Renouvellement en cours : {p.renewal.ref}
                        </button>
                      )}
                    </div>
                  </td>
                  {writable && (
                    <td>
                      {itemWritable(ctx.project, def, p.typeKey) && (
                        <div className="compliance-gestures">
                          {accept(p)}
                          {renewal && (
                            <Button size="sm" variant={p.status === 'valid' ? 'ghost' : 'secondary'} aria-label={`Renouveler ${p.ref}`} onClick={() => ctx.createItem(p.typeKey, renewal)}>
                              Renouveler…
                            </Button>
                          )}
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function ComplianceTab({ ctx }: { ctx: ProjectContext }) {
  const { state, today, overview: o } = useOverview(ctx);
  const [tab, setTab] = useState<'requirements' | 'proofs'>('requirements');
  const [show, setShow] = useState<'' | 'todo'>('');
  const [check, setCheck] = useState<{ row: RequirementRow; rev: number; end: (saved: boolean) => void } | null>(null);
  const items = useMemo(() => new Map(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  const config = state.config;
  if (!config || !o) {
    return (
      <div className="banner banner-error" role="alert">
        <strong>Réglage des exigences et des preuves à corriger dans la méthode :</strong>
        <ul>
          {state.issues.map((i, n) => (
            <li key={n}>{i.message}</li>
          ))}
        </ul>
      </div>
    );
  }
  const def = ctx.method.definition;
  const req = config.requirements;
  const newReq = req && itemWritable(ctx.project, def, req.typeKey);
  const newProofs = config.proofs.filter((p) => itemWritable(ctx.project, def, p.typeKey));
  const requirements = show === 'todo' ? o.requirements.filter(needsWork) : o.requirements;
  const proofs = show === 'todo' ? o.proofs.filter(proofNeedsWork) : o.proofs;
  const shown = req ? tab : 'proofs';
  const none = shown === 'requirements' ? 'Aucune exigence dans ce cas.' : 'Aucune preuve dans ce cas.';
  const count = shown === 'requirements' ? requirements.length : proofs.length;
  const total = o.requirements.length + o.proofs.length;
  const name = (typeKey: string) => findType(def, typeKey)!.label;
  const body =
    count === 0 ? (
      <p className="muted">{none}</p>
    ) : shown === 'requirements' ? (
      <Requirements ctx={ctx} rows={requirements} config={config} items={items} onCheck={(row, button) => setCheck({ row, rev: items.get(row.id)!.rev, end: rowGestureFocus(button) })} />
    ) : (
      <Proofs ctx={ctx} rows={proofs} config={config} items={items} today={today} />
    );
  return (
    <section className="compliance-tab" aria-labelledby="compliance-title">
      <h2 id="compliance-title" className="sr-only">
        Exigences et preuves
      </h2>
      <PageActions>
        {newReq && (
          <Button variant="primary" data-shortcut="new" onClick={() => ctx.createItem(req.typeKey)}>
            + {name(req.typeKey)}
          </Button>
        )}
        {newProofs.map((p, i) => (
          <Button key={p.typeKey} variant={!newReq && i === 0 ? 'primary' : 'secondary'} data-shortcut={!newReq && i === 0 ? 'new' : undefined} onClick={() => ctx.createItem(p.typeKey)}>
            + {name(p.typeKey)}
          </Button>
        ))}
        {total > 0 && <RegisterExportButton register="compliance" project={ctx.project} />}
      </PageActions>
      <MoreHelp lead="Une preuve compte une fois acceptée, jusqu’à son dernier jour de validité.">
        <p>
          Une assurance ou une habilitation se suit seule, sans exigence. « Renouveler… » prépare la preuve suivante : l’ancienne reste valable jusqu’à sa fin. Une preuve
          valable ne dit pas que l’exigence est respectée : cela reste à une personne de le vérifier.
        </p>
        {config.requirements?.proofsNeededField && (
          <p>Une exigence peut demander plusieurs preuves valables en même temps. Une preuve et celle qui la remplace comptent pour une seule.</p>
        )}
      </MoreHelp>
      {total === 0 ? (
        <EmptyState title={req ? 'Aucune exigence ni preuve dans ce projet.' : 'Aucune preuve dans ce projet.'}>Notez ce que le projet doit respecter, et les certificats ou les assurances à tenir à jour.</EmptyState>
      ) : (
        <>
          <KeyFigures figures={complianceFigures(o)} label="Exigences et preuves en bref" testId="exigences" />
          <div className="compliance-head">
            <FormField label="Montrer" htmlFor="compliance-show">
              <select id="compliance-show" value={show} onChange={(e) => setShow(e.target.value as '' | 'todo')}>
                <option value="">Tout</option>
                <option value="todo">Ce qui demande un geste</option>
              </select>
            </FormField>
          </div>
          {req ? (
            <Tabs
              tabs={[
                { key: 'requirements', label: `Par exigence (${o.requirements.length})` },
                { key: 'proofs', label: `Toutes les preuves (${o.proofs.length})` },
              ]}
              active={tab}
              onChange={setTab}
              label="Exigences ou preuves"
            >
              {body}
            </Tabs>
          ) : (
            body
          )}
        </>
      )}
      {check && (
        <CheckDialog
          row={check.row}
          rev={check.rev}
          config={config}
          today={today}
          onClose={(saved) => {
            setCheck(null);
            if (saved) check.end(true);
          }}
        />
      )}
    </section>
  );
}

/** Encart du tableau de bord : les chiffres de l'onglet, puis ce qui est échu et ce qui le sera. */
export function ComplianceCard({ ctx }: { ctx: ProjectContext }) {
  const { overview: o } = useOverview(ctx);
  const day = (d: string | null) => (d ? ` (${formatDate(d)})` : '');
  const lines = o
    ? [
        ...o.proofs.filter((p) => p.status === 'expired').map((p) => ({ id: p.id, text: `${p.title} : échue${day(p.end)}`, danger: true })),
        ...o.requirements.filter((r) => r.check === 'late').map((r) => ({ id: r.id, text: `${r.title} : contrôle en retard${day(r.nextCheck)}` })),
        ...o.proofs.filter((p) => p.status === 'soon').map((p) => ({ id: p.id, text: `${p.title} : à renouveler${day(p.end)}` })),
        ...o.requirements.filter((r) => r.check === 'soon').map((r) => ({ id: r.id, text: `${r.title} : contrôle à faire${day(r.nextCheck)}` })),
      ]
    : [];
  return (
    <SpaceCard
      title="Exigences et preuves"
      testId="exigences"
      figures={o ? complianceFigures(o) : []}
      lines={lines}
      nothing={!!o && o.requirements.length + o.proofs.length === 0}
      empty={o ? 'Rien à renouveler ni à contrôler bientôt.' : 'Réglage de la méthode à corriger dans le Studio.'}
      more="Voir les exigences et les preuves"
      onOpen={ctx.openItem}
      onMore={() => ctx.showTab('compliance')}
    />
  );
}
