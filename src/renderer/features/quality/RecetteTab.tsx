/**
 * Onglet « Recette » d'un projet (chantier BAO-14 étape 2 ; UC-16, UC-20 en partie) : campagnes et leurs résultats, anomalies
 * ouvertes par gravité, réserves ouvertes, bloquantes et levées avec leur origine (réunion, campagne), et « Préparer une
 * campagne » avec « Annuler ». Affiché seulement si le bloc `modules.quality` de la méthode est valide.
 *
 * Lectures : `ctx.items` (déjà lus par la page du projet, copie invitée comprise) ; `links.list` (origine « réunion », liens de la
 * matrice de traçabilité, étape 3) et
 * `phases.overview` (réserves texte des décisions de jalon, citées en lecture) par `callIfAllowed` ; droit d'écrire lu sans trace
 * par `decisionFor` (`items.create` pour préparer, `items.delete` pour annuler). Jamais un appel « pour voir ». AUCUNE transition n'est lancée ici : une réserve se lève dans sa fiche, par
 * la personne, selon le workflow de la méthode ; le logiciel n'écrit ni verdict, ni levée, ni signature.
 */
import { useMemo, useState, type ReactNode } from 'react';
import type { Item, Link, MilestoneDecision } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { findWorkflow } from '../../../core/domain/method-model';
import { projectWritable, readOnlyNote } from '../../../core/domain/project-writable';
import { qualityOverview, type AnomalyCounts, type CampaignSummary, type QualityOverview, type ReserveRow, type ReserveStatus } from '../../../core/quality/campaigns';
import { resolveQualityConfig, type QualityConfig } from '../../../core/quality/config';
import { callFor } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed, decisionFor, type Decision } from '../../components/permissions';
import { plural } from '../../components/text';
import { Button, EmptyState } from '../../components/ui';
import { isCopy } from '../projects/copy-text';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';
import { TraceabilityMatrix } from './TraceabilityMatrix';
import { ALREADY_PREPARED, preparedTestIds, prepareCampaign, undoPreparation, type PrepareResult, type QualityCall, type UndoResult } from './prepare';

export const RESERVE_STATUS_LABELS: Record<ReserveStatus, string> = { open: 'Ouvertes', blocked: 'Bloquantes', lifted: 'Levées', cancelled: 'Annulées' };
export const READ_ONLY_TEXT = 'Ce projet est en lecture : l’onglet montre la recette sans rien modifier.';
export const PARTIAL_TEXT = 'Copie partielle : les compteurs ne portent que sur les éléments visibles dans votre périmètre.';
export const LIFT_HINT = 'Une réserve se lève dans sa fiche, par une personne, selon les statuts de la méthode.';
export const ANOMALIES_ALL_CAMPAIGNS = 'Anomalies ouvertes sur ses cas de test (toutes campagnes)';
export const ANOMALIES_SCOPE_HINT =
  'La méthode relie une anomalie au cas de test, pas à une exécution : on ne sait pas dans quelle campagne elle a été ouverte. Une anomalie ouverte compte donc dans chaque campagne qui exécute son cas de test ; le total des anomalies ouvertes du projet, plus bas, la compte une seule fois.';

/** La méthode du projet a-t-elle un bloc `modules.quality` valide ? */
export function qualityAvailable(def: MethodDefinition): boolean {
  return resolveQualityConfig(def).config !== null;
}

function ItemLink({ ctx, item, id }: { ctx: Pick<ProjectContext, 'openItem'>; item: Pick<Item, 'ref' | 'title'> | undefined; id: string }) {
  if (!item) return <span className="muted">élément non visible</span>;
  return (
    <button type="button" className="link-button" onClick={() => ctx.openItem(id)} aria-label={`${item.ref} ${item.title} — ouvrir la fiche`}>
      <span className="ref">{item.ref}</span> {item.title}
    </button>
  );
}

function Severity({ counts }: { counts: AnomalyCounts }) {
  const shown = counts.bySeverity.filter((s) => s.count > 0);
  if (counts.open === 0) return <span className="muted">aucune</span>;
  return (
    <span>
      {counts.open}
      {shown.length > 0 && <span className="muted small"> ({shown.map((s) => `${s.label.toLowerCase()} : ${s.count}`).join(', ')})</span>}
    </span>
  );
}

function CampaignsTable({ ctx, overview, byId }: { ctx: Pick<ProjectContext, 'openItem'>; overview: QualityOverview; byId: Map<string, Item> }) {
  if (overview.campaigns.length === 0) return <p className="muted">Aucune campagne visible.</p>;
  return (
    <div className="table-wrap">
      <table className="table quality-table" data-quality="campagnes">
        <caption className="sr-only">Campagnes de recette et leurs résultats</caption>
        <thead>
          <tr>
            <th scope="col">Campagne</th>
            <th scope="col">État</th>
            <th scope="col">Fin</th>
            <th scope="col">Réussis</th>
            <th scope="col">En échec</th>
            <th scope="col">À exécuter</th>
            <th scope="col">Abandonnés</th>
            <th scope="col">{overview.anomalyScope === 'tests' ? ANOMALIES_ALL_CAMPAIGNS : 'Anomalies ouvertes'}</th>
            <th scope="col">Réserves ouvertes</th>
          </tr>
        </thead>
        <tbody>
          {overview.campaigns.map((c: CampaignSummary) => (
            <tr key={c.id} data-campaign={c.ref}>
              <th scope="row">
                <ItemLink ctx={ctx} item={byId.get(c.id)} id={c.id} />
              </th>
              <td>{c.stateLabel ?? '—'}</td>
              <td>{c.end ?? '—'}</td>
              <td data-count="passed">{c.executions.passed}</td>
              <td data-count="failed">{c.executions.failed}</td>
              <td data-count="todo">{c.executions.todo}</td>
              <td data-count="cancelled">{c.executions.cancelled}</td>
              <td>
                <Severity counts={c.anomalies} />
              </td>
              <td data-count="reserves">{c.reserves.open + c.reserves.blocked}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {overview.anomalyScope === 'tests' && (
        <p className="small muted" data-quality="portee-anomalies">
          {ANOMALIES_SCOPE_HINT}
        </p>
      )}
    </div>
  );
}

function ReservesTable({ ctx, rows, byId, def }: { ctx: Pick<ProjectContext, 'openItem'>; rows: ReserveRow[]; byId: Map<string, Item>; def: MethodDefinition }) {
  if (rows.length === 0) return <p className="muted">Aucune réserve visible.</p>;
  return (
    <div className="table-wrap">
      <table className="table quality-table" data-quality="reserves">
        <caption className="sr-only">Réserves suivies jusqu’à leur levée</caption>
        <thead>
          <tr>
            <th scope="col">Réserve</th>
            <th scope="col">État</th>
            <th scope="col">Saisie par</th>
            <th scope="col">Origine</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const item = byId.get(r.id);
            return (
              <tr key={r.id} data-reserve={r.ref} data-status={r.status}>
                <th scope="row">
                  <ItemLink ctx={ctx} item={item} id={r.id} />
                </th>
                <td>{item ? <StateBadge workflow={findWorkflow(def, item.typeKey)} state={item.state} /> : r.stateLabel}</td>
                <td>{r.createdBy}</td>
                <td>
                  {r.campaignId && (
                    <span>
                      Campagne <ItemLink ctx={ctx} item={byId.get(r.campaignId)} id={r.campaignId} />
                    </span>
                  )}
                  {r.meetingIds.map((m) => (
                    <span key={m}>
                      {' '}Réunion <ItemLink ctx={ctx} item={byId.get(m)} id={m} />
                    </span>
                  ))}
                  {!r.campaignId && r.meetingIds.length === 0 && <span className="muted">—</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Réserves texte des décisions de jalon (UC-20), citées en lecture : elles restent où elles sont (question 1 de la fiche). */
function MilestoneReserves({ decisions }: { decisions: MilestoneDecision[] }) {
  const withReserves = decisions.filter((d) => d.reserves && d.reserves.trim() !== '');
  if (withReserves.length === 0) return null;
  return (
    <section className="quality-block" aria-labelledby="quality-milestones-title">
      <h2 id="quality-milestones-title">Réserves des décisions de jalon</h2>
      <p className="small muted">Texte libre d’une décision « validé avec réserves », cité tel quel. Pour suivre une de ces réserves jusqu’à sa levée, créez une réserve.</p>
      <ul>
        {withReserves.map((d) => (
          <li key={d.id}>
            <blockquote className="quality-quote">{d.reserves}</blockquote>
            <span className="small muted">
              {d.decidedBy}, {d.decidedAt.slice(0, 10)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Compte rendu de « Préparer » et de « Annuler ». « Annuler » n'est montré qu'avec le droit `items.delete` acquis. */
export function PrepareOutcome({ done, undone, busy, canUndo, onUndo }: { done: PrepareResult | null; undone: UndoResult | null; busy: boolean; canUndo: boolean; onUndo: () => void }) {
  return (
    <div role="status" aria-live="polite">
      {done && (
        <p>
          {plural(done.created.length, 'exécution créée', 'exécutions créées', 'Aucune exécution créée')}
          {done.created.length > 0 && ` : ${done.created.map((i) => i.ref).join(', ')}`}.{' '}
          {done.skipped.length > 0 && <span data-quality="deja-prepares">{`${done.skipped.join(', ')} : ${ALREADY_PREPARED}${done.skipped.length > 1 ? 's' : ''}.`} </span>}
          {done.error && <span className="quality-error">{done.error}</span>}{' '}
          {done.created.length > 0 && canUndo && (
            <Button disabled={busy} onClick={onUndo}>
              Annuler
            </Button>
          )}
        </p>
      )}
      {undone && (
        <p>
          {plural(undone.removed.length, 'exécution mise à la corbeille', 'exécutions mises à la corbeille', 'Aucune exécution retirée')}.
          {undone.kept.map((k) => ` ${k.ref} : ${k.why}.`).join('')}
          {undone.error && <span className="quality-error"> {undone.error}</span>}
        </p>
      )}
    </div>
  );
}

/** « Préparer une campagne » : une exécution par cas de test choisi ; « Annuler » met les exécutions créées à la corbeille. */
export function PreparePanel(p: { projectId: string; config: QualityConfig; campaigns: Item[]; tests: Item[]; executions: Item[]; decision: Decision; deleteDecision: Decision; call: QualityCall }) {
  const { projectId, config, campaigns, tests, executions, decision, deleteDecision, call } = p;
  const [campaignId, setCampaignId] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<PrepareResult | null>(null);
  const [undone, setUndone] = useState<UndoResult | null>(null);
  if (decision.permission !== 'yes' || !config.executions) return null;
  const campaign = campaigns.find((c) => c.id === campaignId);
  // Cas de test qui ont déjà une exécution dans la campagne choisie : non cochables, dit à côté.
  const already = preparedTestIds(config, executions, campaignId);
  const toCreate = chosen.filter((id) => !already.has(id));
  const prepare = async () => {
    setBusy(true);
    setUndone(null);
    const r = await prepareCampaign(call, decision, { projectId, config, campaignId, tests: tests.filter((t) => chosen.includes(t.id)), executions });
    setDone(r);
    setChosen([]);
    setBusy(false);
  };
  const undo = async () => {
    if (!done) return;
    setBusy(true);
    setUndone(await undoPreparation(call, deleteDecision, done.created));
    setDone(null);
    setBusy(false);
  };
  return (
    <section className="quality-block" aria-labelledby="quality-prepare-title" data-quality="preparer">
      <h2 id="quality-prepare-title">Préparer une campagne</h2>
      {campaigns.length === 0 || tests.length === 0 ? (
        <p className="muted small">Créez d’abord une campagne et des cas de test.</p>
      ) : (
        <>
          <div className="studio-label">
            <label htmlFor="quality-prepare-campaign">Campagne</label>
            <select id="quality-prepare-campaign" value={campaignId} onChange={(e) => setCampaignId(e.target.value)}>
              <option value="">— choisir —</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.ref} — {c.title}
                </option>
              ))}
            </select>
          </div>
          <fieldset className="quality-tests">
            <legend>Cas de test à exécuter</legend>
            {tests.map((t) => (
              <label key={t.id} className="quality-check">
                <input type="checkbox" disabled={already.has(t.id)} checked={chosen.includes(t.id) && !already.has(t.id)} onChange={(e) => setChosen(e.target.checked ? [...chosen, t.id] : chosen.filter((x) => x !== t.id))} /> {t.ref} — {t.title}
                {already.has(t.id) && <span className="muted small"> ({ALREADY_PREPARED})</span>}
              </label>
            ))}
          </fieldset>
          <Button variant="primary" disabled={busy || !campaign || toCreate.length === 0} onClick={() => void prepare()}>
            Préparer {plural(toCreate.length, 'exécution', 'exécutions', 'les exécutions')}
          </Button>
        </>
      )}
      <PrepareOutcome done={done} undone={undone} busy={busy} canUndo={deleteDecision.permission === 'yes'} onUndo={() => void undo()} />
    </section>
  );
}

export function RecetteView(p: {
  ctx: Pick<ProjectContext, 'openItem' | 'items' | 'project'>;
  def: MethodDefinition;
  config: QualityConfig;
  overview: QualityOverview;
  decisions: MilestoneDecision[];
  links?: readonly Link[];
  prepare: ReactNode;
}) {
  const { ctx, def, config, overview } = p;
  const byId = useMemo(() => new Map(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  const writable = projectWritable(ctx.project);
  const note = readOnlyNote(ctx.project);
  return (
    <div className="quality" data-quality="onglet">
      {isCopy(ctx.project) && <p className="banner banner-info">{PARTIAL_TEXT}</p>}
      {!writable && <p className="banner banner-info">{note ?? READ_ONLY_TEXT}</p>}
      {config.campaigns && (
        <section className="quality-block" aria-labelledby="quality-campaigns-title">
          <h2 id="quality-campaigns-title">Campagnes</h2>
          <CampaignsTable ctx={ctx} overview={overview} byId={byId} />
        </section>
      )}
      {config.anomalies && (
        <section className="quality-block" aria-labelledby="quality-anomalies-title" data-quality="anomalies">
          <h2 id="quality-anomalies-title">Anomalies ouvertes</h2>
          {overview.anomalies.open === 0 ? (
            <p className="muted">Aucune anomalie ouverte.</p>
          ) : (
            <ul className="quality-inline">
              {overview.anomalies.bySeverity.map((s) => (
                <li key={s.key ?? '-'} data-severity={s.key ?? ''}>
                  {s.label} : <strong>{s.count}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {config.reserves && (
        <section className="quality-block" aria-labelledby="quality-reserves-title" data-quality="bloc-reserves">
          <h2 id="quality-reserves-title">Réserves</h2>
          <ul className="quality-inline" aria-label="Réserves par état">
            {(['open', 'blocked', 'lifted'] as const).map((s) => (
              <li key={s} data-reserves={s}>
                {RESERVE_STATUS_LABELS[s]} : <strong>{overview.reserveCounts[s]}</strong>
              </li>
            ))}
            {overview.reserveCounts.cancelled > 0 && (
              <li data-reserves="cancelled">
                {RESERVE_STATUS_LABELS.cancelled} : <strong>{overview.reserveCounts.cancelled}</strong>
              </li>
            )}
          </ul>
          <p className="small muted">{LIFT_HINT}</p>
          <ReservesTable ctx={ctx} rows={overview.reserves} byId={byId} def={def} />
        </section>
      )}
      <MilestoneReserves decisions={p.decisions} />
      {config.requirements && config.tests && <TraceabilityMatrix ctx={ctx} def={def} config={config} items={ctx.items} links={p.links ?? []} />}
      {writable && p.prepare}
    </div>
  );
}

export function RecetteTab({ ctx }: { ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const config = resolveQualityConfig(def).config;
  const projectId = ctx.project.id;
  const writable = projectWritable(ctx.project);
  const concerns = (n: { projectId?: string | null }[]) => n.some((x) => x.projectId === projectId);
  const links = useQuery(() => callIfAllowed('links.list', { projectId }, projectId), [projectId], concerns);
  const hasPhases = (def.phases?.length ?? 0) > 0;
  const phases = useQuery(() => (hasPhases && !isCopy(ctx.project) ? callIfAllowed('phases.overview', { projectId }, projectId) : Promise.resolve(null)), [projectId, hasPhases], concerns);
  // Dépendances complètes : le type des exécutions (une méthode republiée peut l'ajouter ou le retirer) relance la lecture du droit.
  const execType = config?.executions?.typeKey ?? null;
  const decision = useQuery<Decision>(() => (writable && execType ? decisionFor('items.create', projectId) : Promise.resolve({ permission: 'no', account: undefined })), [projectId, writable, execType]);
  const deleteDecision = useQuery<Decision>(() => (writable && execType ? decisionFor('items.delete', projectId) : Promise.resolve({ permission: 'no', account: undefined })), [projectId, writable, execType]);
  const overview = useMemo(() => (config ? qualityOverview(def, config, ctx.items, links.data ?? []) : null), [def, config, ctx.items, links.data]);
  if (!config || !overview) return <EmptyState title="Recette non configurée">La méthode du projet ne déclare pas de bloc « Recette et qualité » valide.</EmptyState>;
  const d = decision.data;
  const call: QualityCall = (m, p) => (callFor as (a: unknown, m: unknown, p: unknown) => Promise<never>)(d?.account, m, p);
  const ofType = (key: string | undefined) => (key ? ctx.items.filter((i) => i.typeKey === key) : []);
  const del: Decision = deleteDecision.data ?? { permission: 'no', account: undefined };
  const prepare = d ? (
    <PreparePanel projectId={projectId} config={config} campaigns={ofType(config.campaigns?.typeKey)} tests={ofType(config.tests?.typeKey)} executions={ofType(config.executions?.typeKey)} decision={d} deleteDecision={del} call={call} />
  ) : null;
  return <RecetteView ctx={ctx} def={def} config={config} overview={overview} decisions={phases.data?.decisions ?? []} links={links.data ?? []} prepare={prepare} />;
}
