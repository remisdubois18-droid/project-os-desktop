/**
 * Onglet « Recette » d'un projet (chantier BAO-14 étape 2 ; UC-16, UC-20 en partie) : campagnes et leurs résultats, anomalies
 * ouvertes par gravité, réserves ouvertes, bloquantes et levées avec leur origine (réunion, campagne), et « Préparer une
 * campagne » avec « Annuler ». Affiché seulement si le bloc `modules.quality` de la méthode est valide.
 *
 * Lectures : `ctx.items` (déjà lus par la page du projet, copie invitée comprise) ; `links.list` (origine « réunion », liens de la
 * matrice de traçabilité, étape 3) et
 * `phases.overview` (réserves texte des décisions de jalon, citées en lecture) ; écrire dépend du seul projet modifiable (V1 sans
 * comptes ni droits, D-428). AUCUNE transition n'est lancée ici : une réserve se lève dans sa fiche, par
 * la personne, selon le workflow de la méthode ; le logiciel n'écrit ni verdict, ni levée, ni signature.
 *
 * Étape 4, relance 1 (UC-25, D-274) : bouton « Procès-verbal » par campagne, montré seulement si la page fournit
 * `ctx.generateDocument` et si le projet s'écrit. Au clic, les modèles sont lus
 * (`documents.listTemplates`, puis `documents.getTemplate` du modèle proposé) et la fenêtre de génération
 * s'ouvre avec `pvDialogProps` : listes limitées à la campagne, calculées sur `ctx.items` (ce que le compte lit). Aucune valeur de
 * formulaire n'est préremplie ; aucun droit ni rôle changé.
 *
 * Mandat D-288, tranche X-Q (CH-TR, S23) : section « Exécutions en échec » (`FailedExecutions.tsx`, « Ouvrir une réserve ») ;
 * garde du procès-verbal au point d'entrée (`requestProcesVerbal`) : si la campagne a une réserve bloquante ouverte
 * (`pvBlockingReserves`), la fenêtre de génération ne s'ouvre pas, un panneau d'alerte le dit et offre le procès-verbal de refus ou
 * d'ajournement (même fenêtre, phrase du refus en tête). La décision reste en texte libre, écrite par la personne (Q21).
 */
import { useMemo, useState, type ReactNode } from 'react';
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import type { Item, Link, MilestoneDecision } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { formatDateFr } from '../../../core/domain/dates';
import { findType, findWorkflow, typesWithTrait } from '../../../core/domain/method-model';
import { projectWritable, readOnlyNote } from '../../../core/domain/project-writable';
import { qualityOverview, type AnomalyCounts, type CampaignSummary, type QualityOverview, type ReserveRow, type ReserveStatus } from '../../../core/quality/campaigns';
import { resolveQualityConfig, type QualityConfig } from '../../../core/quality/config';
import { failedExecutions, linkedReserveCounts, pvBlockingReserves } from '../../../core/quality/chains';
import { PV_LIBRARY_KEY, pvDialogProps, pvTemplateChoice } from '../../../core/quality/proces-verbal';
import { CHAIN_LINK_KIND } from '../../../core/raid/treatments';
import { call, atomicWhy, notSavedSentence, runAtomically, undoNotSavedSentence, withBatch, type Atomic } from '../../api/client';
import { useQuery } from '../../api/hooks';
import type { LinkedCall } from '../../components/linked-create';
import { useReserveFollow } from '../../components/reserve-follow';
import type { Permission } from '../../components/permissions';
import { plural } from '../../components/text';
import { Button, EmptyState } from '../../components/ui';
import { isCopy } from '../projects/copy-text';
import { StateBadge } from '../projects/StateBadge';
import type { GenerateDocumentRequest, ProjectContext } from '../types';
import { FailedExecutions, readChainRights } from './FailedExecutions';
import { TraceabilityMatrix } from './TraceabilityMatrix';
import { ALREADY_PREPARED, preparedTestIds, prepareCampaign, undoPreparation, type PrepareResult, type QualityCall, type UndoResult } from './prepare';

export const RESERVE_STATUS_LABELS: Record<ReserveStatus, string> = { open: 'Ouvertes', blocked: 'Bloquantes', lifted: 'Levées', cancelled: 'Annulées' };
export const READ_ONLY_TEXT = 'Ce projet est en lecture : l’onglet montre la recette sans rien modifier.';
export const PARTIAL_TEXT = 'Copie partielle : les compteurs ne portent que sur les éléments visibles dans votre périmètre.';
export const LIFT_HINT = 'Une réserve se lève dans sa fiche, par une personne, selon les statuts de la méthode.';
export const ANOMALIES_ALL_CAMPAIGNS = 'Anomalies ouvertes sur ses cas de test (toutes campagnes)';
export const ANOMALIES_SCOPE_HINT =
  'La méthode relie une anomalie au cas de test, pas à une exécution : on ne sait pas dans quelle campagne elle a été ouverte. Une anomalie ouverte compte donc dans chaque campagne qui exécute son cas de test ; le total des anomalies ouvertes du projet, plus bas, la compte une seule fois.';

export const PV_BUTTON = 'Procès-verbal';
export const PV_READ_ERROR = 'Les modèles de documents n’ont pas pu être lus : la fenêtre de génération ne s’ouvre pas.';

/** Lecteur des modèles (à l'écran : appel direct, `screenPvRead` ; `null` : non lus, chez les essais). */
export type PvRead = <M extends 'documents.listTemplates' | 'documents.getTemplate'>(method: M, params: ApiParams<M>, projectId: string) => Promise<ApiResult<M> | null>;
const screenPvRead: PvRead = (method, params) => call(method, params);
/** Appels de la préparation d'une campagne (V1 sans comptes ni droits, D-428 : plus d'appel épinglé à un compte). */
const qualityCall: QualityCall = (m, p) => (call as unknown as (m: unknown, p: unknown) => Promise<never>)(m, p);

/**
 * Ouvre la fenêtre de génération du procès-verbal d'une campagne : modèles lus par `read`, modèle proposé (celui issu du
 * procès-verbal générique, s'il y en a un seul) et ses correspondances publiées (avertissement « signataires »), puis
 * `generate(pvDialogProps(…))`. Les listes viennent de `ctx.items` : jamais un élément que le compte ne lit pas.
 */
export async function openProcesVerbal(p: {
  ctx: Pick<ProjectContext, 'project' | 'method' | 'items'>;
  config: QualityConfig;
  campaign: Item;
  read: PvRead;
  generate: (request: GenerateDocumentRequest) => void;
  /**
   * Audit du 2026-12-16, FUN-N18 : prépare le modèle « Procès-verbal de recette » fourni quand l'espace n'en a pas encore de copie
   * publiée pour un type Document du projet (même geste que « Créer un livrable… »). Refus : `PvPrepareError` avec la phrase du geste,
   * la fenêtre ne s'ouvre pas (jamais un autre modèle proposé à sa place). Absent : comportement d'avant.
   */
  prepare?: ((docTypeKey: string) => Promise<{ ok: true } | { ok: false; message: string }>) | undefined;
  /** Réserves bloquantes ouvertes : seulement pour le procès-verbal de refus ou d'ajournement (phrase du refus en tête). */
  blocking?: readonly Item[];
}): Promise<void> {
  const def = p.ctx.method.definition;
  const projectId = p.ctx.project.id;
  let templates = (await p.read('documents.listTemplates', { projectId }, projectId)) ?? [];
  const docTypes = typesWithTrait(def, 'document').map((t) => t.key);
  let proposed = pvTemplateChoice(templates, docTypes);
  // Une copie restée en brouillon (association interrompue) est reprise par le même geste.
  if (!proposed && p.prepare && docTypes[0] && !templates.some((t) => t.publishedVersion !== null && isPvCopy(t))) {
    const prepared = await p.prepare(docTypes[0]);
    if (!prepared.ok) throw new PvPrepareError(prepared.message.replaceAll('« Créer ce livrable »', `« ${PV_BUTTON} »`));
    templates = (await p.read('documents.listTemplates', { projectId }, projectId)) ?? [];
    proposed = pvTemplateChoice(templates, docTypes);
  }
  // Jamais un autre modèle (la note de cadrage) proposé à la place du procès-verbal quand la préparation est offerte.
  if (!proposed && p.prepare && !templates.some((t) => t.publishedVersion !== null && isPvCopy(t))) throw new PvPrepareError(PV_NOT_READY);
  const detail = proposed ? await p.read('documents.getTemplate', { templateId: proposed }, projectId) : null;
  const published = detail?.versions.find((v) => v.status === 'published' && v.version === detail.publishedVersion);
  // Listes : les correspondances de toutes les versions publiées (une version plus ancienne, choisie dans la fenêtre, ne rouvre pas une liste).
  const listBindings = detail ? detail.versions.filter((v) => v.status === 'published').flatMap((v) => v.bindings) : null;
  p.generate(pvDialogProps({ def, config: p.config, items: p.ctx.items, campaign: p.campaign, templates, docTypes, bindings: published?.bindings ?? null, listBindings, blocking: p.blocking }));
}

/** Le modèle de procès-verbal n'a pas pu être préparé (FUN-N18) : la phrase du geste est dite près du bouton. */
export class PvPrepareError extends Error {}
const isPvCopy = (t: { originRef: string | null }) => t.originRef === PV_LIBRARY_KEY || (t.originRef ?? '').startsWith(`${PV_LIBRARY_KEY} `);
export const PV_NOT_READY =
  'Aucun modèle « Procès-verbal de recette » n’est prêt pour ce projet : dans « Modèles de documents », ajoutez-le depuis la bibliothèque, associez-le au type Document de la méthode et publiez-le, puis relancez « Procès-verbal ». Rien n’a été généré.';

export const PV_REFUSED_TITLE = 'Procès-verbal favorable refusé.';
/** Liens non lus (droit absent ou lecture en échec) : la garde ne voit pas les réserves reliées seulement par lien ; dit près du bouton. */
export const PV_NO_LINKS =
  'Les liens de ce projet ne sont pas lus (droit absent ou lecture en échec) : une réserve bloquante reliée seulement par un lien n’est pas comptée avant le procès-verbal.';
export const PV_REFUSAL_BUTTON = 'Procès-verbal de refus ou d’ajournement';
export const PV_REFUSED_HINT =
  'Levez chaque réserve dans sa fiche, selon les statuts de la méthode, puis demandez de nouveau le procès-verbal ; ou générez un procès-verbal de refus ou d’ajournement : la décision reste à écrire par la personne.';

/**
 * Garde du procès-verbal au point d'entrée (mandat D-288, X-Q ; S23) : une réserve bloquante ouverte de la campagne (règle unique
 * `pvBlockingReserves`, sur les éléments et les liens que le compte lit) → `refuse(campagne, réserves)` et rien d'autre ; sinon la
 * fenêtre s'ouvre comme avant (`openProcesVerbal`).
 */
export async function requestProcesVerbal(p: {
  ctx: Pick<ProjectContext, 'project' | 'method' | 'items'>;
  config: QualityConfig;
  campaign: Item;
  links: readonly Link[];
  read: PvRead;
  generate: (request: GenerateDocumentRequest) => void;
  refuse: (campaign: Item, blocking: Item[]) => void;
  prepare?: ((docTypeKey: string) => Promise<{ ok: true } | { ok: false; message: string }>) | undefined;
}): Promise<'opened' | 'refused'> {
  const blocking = pvBlockingReserves(p.ctx.method.definition, p.config, p.ctx.items, p.campaign.id, p.links);
  if (blocking.length > 0) {
    p.refuse(p.campaign, blocking);
    return 'refused';
  }
  await openProcesVerbal({ ctx: p.ctx, config: p.config, campaign: p.campaign, read: p.read, generate: p.generate, prepare: p.prepare });
  return 'opened';
}

/** Panneau du refus (`role=alert`) : réserves bloquantes nommées, geste « procès-verbal de refus ou d'ajournement » s'il est offert. */
export function PvRefusal(p: { ctx: Pick<ProjectContext, 'openItem'>; campaign: Item; reserves: Item[]; partial: boolean; onRefusalPv: (() => void) | null; onClose: () => void }) {
  return (
    <div className="banner banner-warning quality-refusal" role="alert" data-quality="pv-refus">
      <p>
        <strong>{PV_REFUSED_TITLE}</strong> La campagne {p.campaign.ref} — {p.campaign.title} a {plural(p.reserves.length, 'réserve bloquante ouverte', 'réserves bloquantes ouvertes')} :
      </p>
      <ul className="quality-refs">
        {p.reserves.map((r) => (
          <li key={r.id}>
            <ItemLink ctx={p.ctx} item={r} id={r.id} />
          </li>
        ))}
      </ul>
      {p.partial && <p className="small">{PARTIAL_TEXT}</p>}
      <p className="small">{PV_REFUSED_HINT}</p>
      <p>
        {p.onRefusalPv && (
          <Button onClick={p.onRefusalPv} data-quality="pv-refus-geste">
            {PV_REFUSAL_BUTTON}
          </Button>
        )}{' '}
        <Button onClick={p.onClose}>Fermer</Button>
      </p>
    </div>
  );
}

/** La méthode du projet a-t-elle un bloc `modules.quality` valide ? */
export function qualityAvailable(def: MethodDefinition): boolean {
  return resolveQualityConfig(def).config !== null;
}

/**
 * Audit du 18/12/2026 (REG-08) : types que crée le bouton principal de la page Recette (en-tête du projet, `createTypes`), dans
 * l'ordre : campagne d'abord, puis cas de test, anomalie, réserve. Types absents de la méthode écartés.
 */
export function qualityCreateTypes(def: MethodDefinition): string[] {
  const config = resolveQualityConfig(def).config;
  if (!config) return [];
  return [config.campaigns?.typeKey, config.tests?.typeKey, config.anomalies?.typeKey, config.reserves?.typeKey].filter((k): k is string => !!k && !!findType(def, k));
}

/** Campagne et cas de test encore absents du projet, à créer avant de préparer une campagne (REG-08). */
export function missingToCreate(def: MethodDefinition, config: QualityConfig, items: readonly Item[]): { typeKey: string; label: string }[] {
  return [config.campaigns?.typeKey, config.tests?.typeKey]
    .filter((k): k is string => !!k && !items.some((i) => i.typeKey === k))
    .map((k) => ({ typeKey: k, label: findType(def, k)?.label ?? k }));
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

/** Bouton « Procès-verbal » d'une campagne (`null` : non offert). */
export interface PvAction {
  /** Vrai pendant une ouverture, et tant que les liens (comptés par la garde) sont en cours de lecture. */
  busy: boolean;
  open: (campaign: Item) => void;
  /** « Procès-verbal de refus ou d'ajournement » (X-Q) : la fenêtre, avec la phrase du refus en tête. */
  openRefusal?: (campaign: Item, blocking: Item[]) => void;
}

/** Réserves de la campagne connues seulement par lien (X-Q) : dites à côté du compte, par la règle de la garde (`linkedReserveCounts`). */
function LinkedReserves({ counts }: { counts: { open: number; blocked: number } }) {
  const n = counts.open + counts.blocked;
  if (n === 0) return null;
  return (
    <>
      {' '}
      <span className="small" data-count="reserves-liens">
        + {plural(n, 'reliée par lien', 'reliées par lien')}
        {counts.blocked > 0 && `, dont ${plural(counts.blocked, 'bloquante', 'bloquantes')}`}
      </span>
    </>
  );
}

function CampaignsTable(p: { ctx: Pick<ProjectContext, 'openItem' | 'items'>; def: MethodDefinition; config: QualityConfig; links: readonly Link[]; overview: QualityOverview; byId: Map<string, Item>; pv: PvAction | null }) {
  const { ctx, overview, byId, pv } = p;
  if (overview.campaigns.length === 0) return <p className="muted">Aucune campagne visible.</p>;
  return (
    <div className="table-wrap">
      <table className="table quality-table" data-quality="campagnes">
        <caption className="sr-only">Campagnes de recette et leurs résultats</caption>
        <thead>
          <tr>
            <th scope="col">Campagne</th>
            <th scope="col">Statut</th>
            <th scope="col">Fin</th>
            <th scope="col">Réussis</th>
            <th scope="col">En échec</th>
            <th scope="col">À exécuter</th>
            <th scope="col">Abandonnés</th>
            <th scope="col">{overview.anomalyScope === 'tests' ? ANOMALIES_ALL_CAMPAIGNS : 'Anomalies ouvertes'}</th>
            <th scope="col">Réserves ouvertes</th>
            {pv && <th scope="col">Procès-verbal</th>}
          </tr>
        </thead>
        <tbody>
          {overview.campaigns.map((c: CampaignSummary) => (
            <tr key={c.id} data-campaign={c.ref}>
              <th scope="row">
                <ItemLink ctx={ctx} item={byId.get(c.id)} id={c.id} />
              </th>
              <td>{c.stateLabel ?? '—'}</td>
              <td>{c.end ? formatDateFr(c.end) : '—'}</td>
              <td data-count="passed">{c.executions.passed}</td>
              <td data-count="failed">{c.executions.failed}</td>
              <td data-count="todo">{c.executions.todo}</td>
              <td data-count="cancelled">{c.executions.cancelled}</td>
              <td>
                <Severity counts={c.anomalies} />
              </td>
              <td>
                <span data-count="reserves">{c.reserves.open + c.reserves.blocked}</span>
                <LinkedReserves counts={linkedReserveCounts(p.def, p.config, ctx.items, c.id, p.links)} />
              </td>
              {pv && (
                <td>
                  {byId.has(c.id) && (
                    <Button disabled={pv.busy} onClick={() => pv.open(byId.get(c.id)!)} aria-label={`${PV_BUTTON} de la campagne ${c.ref} — ${c.title}`} data-quality="proces-verbal">
                      {PV_BUTTON}
                    </Button>
                  )}
                </td>
              )}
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
            <th scope="col">Statut</th>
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

export const MILESTONE_RESERVES_TEXT = 'Texte libre d’une décision « validé avec réserves », cité tel quel.';
export const MILESTONE_FOLLOW_HINT =
  '« Suivre ces réserves… » fait de chaque ligne une réserve suivie jusqu’à sa levée, avec une action au tableau reliée à elle et à la décision.';

/**
 * Réserves texte des décisions de jalon (UC-20), citées en lecture. Mandat D-288, CH-RD : sous chacune, les réserves suivies, leurs
 * actions reliées et « Suivre ces réserves… » (`follow`) ; méthode non éligible : le motif (`reason`).
 */
function MilestoneReserves({
  decisions,
  follow,
  reason,
  writable,
}: {
  decisions: MilestoneDecision[];
  follow?: ((d: MilestoneDecision) => ReactNode) | undefined;
  reason?: string | null | undefined;
  /** Projet modifiable : l'aide du bouton n'est dite que s'il peut être offert. */
  writable: boolean;
}) {
  const withReserves = decisions.filter((d) => d.reserves && d.reserves.trim() !== '');
  if (withReserves.length === 0) return null;
  return (
    <section className="quality-block" aria-labelledby="quality-milestones-title" data-quality="reserves-jalons">
      <h2 id="quality-milestones-title">Réserves des décisions de jalon</h2>
      <p className="small muted">
        {MILESTONE_RESERVES_TEXT}
        {reason ? ` ${reason}` : writable ? ` ${MILESTONE_FOLLOW_HINT}` : ''}
      </p>
      <ul>
        {withReserves.map((d) => (
          <li key={d.id}>
            <blockquote className="quality-quote">{d.reserves}</blockquote>
            <span className="small muted">
              {d.decidedBy}, {d.decidedAt.slice(0, 10)}
            </span>
            {follow?.(d)}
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
export function PreparePanel(p: {
  projectId: string;
  config: QualityConfig;
  campaigns: Item[];
  tests: Item[];
  executions: Item[];
  decision: { permission: Permission };
  deleteDecision: { permission: Permission };
  call: QualityCall;
  /**
   * Audit du 18/12/2026 (REG-08) : ce qui manque (campagne, cas de test) se crée d'ici, par le formulaire de création de la page
   * (`ctx.createItem`) ; absent (projet en lecture, essai) : seule la phrase est dite.
   */
  create?: { typeKey: string; label: string }[];
  onCreate?: (typeKey: string) => void;
}) {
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
    const chosenTests = tests.filter((t) => chosen.includes(t.id));
    try {
      // Un seul lot (DATA-01, D-351) : toutes les exécutions sont créées, ou aucune (droit déjà lu : le panneau n'est montré qu'avec lui).
      const { result: r, rolledBack, why } = await runAtomically(
        withBatch as unknown as Atomic<QualityCall>,
        call,
        (c) => prepareCampaign(c, decision, { projectId, config, campaignId, tests: chosenTests, executions }),
        (x) => x.error === null,
      );
      setDone(rolledBack ? { created: [], skipped: r.skipped, error: r.error ? `${r.error} Rien n’a été créé.` : notSavedSentence(why ?? 'échec inattendu') } : r);
      setChosen([]);
    } catch (e) {
      setDone({ created: [], skipped: [], error: notSavedSentence(atomicWhy(e)) });
    } finally {
      setBusy(false);
    }
  };
  const undo = async () => {
    if (!done) return;
    setBusy(true);
    try {
      // « Annuler » aussi en un lot : une coupure ne retire rien à moitié ; refusé, « Annuler » reste offert. Sans droit : aucun lot ouvert.
      const u =
        deleteDecision.permission !== 'yes'
          ? await undoPreparation(call, deleteDecision, done.created)
          : await runAtomically(withBatch as unknown as Atomic<QualityCall>, call, (c) => undoPreparation(c, deleteDecision, done.created), (x) => x.error === null).then(({ result, rolledBack, why }) =>
              rolledBack ? { removed: [], kept: [], error: `${result.error ?? notSavedSentence(why ?? 'échec inattendu')} Rien n’a été retiré.` } : result,
            );
      setUndone(u);
      if (u.removed.length > 0 || u.error === null) setDone(null);
    } catch (e) {
      setUndone({ removed: [], kept: [], error: undoNotSavedSentence(atomicWhy(e)) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="quality-block" aria-labelledby="quality-prepare-title" data-quality="preparer">
      <h2 id="quality-prepare-title">Préparer une campagne</h2>
      {campaigns.length === 0 || tests.length === 0 ? (
        <>
          <p className="muted small">Créez d’abord une campagne et des cas de test.</p>
          {p.onCreate && (p.create ?? []).length > 0 && (
            <p className="small quality-create-links" data-quality="creer">
              {(p.create ?? []).map((c) => (
                <button key={c.typeKey} type="button" className="link-button" onClick={() => p.onCreate!(c.typeKey)}>
                  + {c.label}
                </button>
              ))}
            </p>
          )}
        </>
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
  /** Bouton « Procès-verbal » par campagne ; absent ou `null` : non offert. */
  pv?: PvAction | null;
  pvError?: string | null;
  /** Panneau du refus du procès-verbal (X-Q), dit sous le tableau des campagnes. */
  refusal?: ReactNode;
  /** Liens non lus (X-Q) : la phrase `PV_NO_LINKS` près du bouton « Procès-verbal ». */
  linksUnread?: boolean;
  /** Section « Exécutions en échec » (X-Q). */
  failed?: ReactNode;
  /** Réserves suivies d'une décision de jalon et « Suivre ces réserves… » (CH-RD). */
  follow?: ((d: MilestoneDecision) => ReactNode) | undefined;
  /** Méthode non éligible au suivi (CH-RD) : le motif, dit sous le titre des réserves de jalon. */
  followReason?: string | null | undefined;
  /** Fenêtre « Suivre ces réserves ? » ouverte (CH-RD), ou rien. */
  followDialog?: ReactNode;
}) {
  const { ctx, def, config, overview } = p;
  const byId = useMemo(() => new Map(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  const writable = projectWritable(ctx.project);
  const note = readOnlyNote(ctx.project);
  // Audit de simplicité (S3, « rien de vide ») : un bloc sans rien à montrer n'est pas affiché ; une recette encore vide tient en une
  // phrase, au-dessus de « Préparer une campagne ».
  const rc = overview.reserveCounts;
  const hasReserves = overview.reserves.length > 0 || rc.open + rc.blocked + rc.lifted + rc.cancelled > 0;
  const showCampaigns = overview.campaigns.length > 0 || !!p.refusal || !!p.pvError;
  const showAnomalies = overview.anomalies.open > 0;
  const nothingYet = !showCampaigns && !showAnomalies && !hasReserves;
  return (
    <div className="quality" data-quality="onglet">
      {nothingYet && (
        <p className="muted" data-quality="vide">
          Aucune campagne, anomalie ni réserve pour l’instant.
        </p>
      )}
      {isCopy(ctx.project) && <p className="banner banner-info">{PARTIAL_TEXT}</p>}
      {!writable && <p className="banner banner-info">{note ?? READ_ONLY_TEXT}</p>}
      {config.campaigns && showCampaigns && (
        <section className="quality-block" aria-labelledby="quality-campaigns-title">
          <h2 id="quality-campaigns-title">Campagnes</h2>
          <CampaignsTable ctx={ctx} def={def} config={config} links={p.links ?? []} overview={overview} byId={byId} pv={writable ? (p.pv ?? null) : null} />
          {writable && p.pv && p.linksUnread && (
            <p className="small muted" data-quality="pv-sans-liens">
              {PV_NO_LINKS}
            </p>
          )}
          {p.pvError && (
            <p className="quality-error" role="alert">
              {p.pvError}
            </p>
          )}
          {p.refusal}
        </section>
      )}
      {p.failed}
      {config.anomalies && showAnomalies && (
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
      {config.reserves && hasReserves && (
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
      <MilestoneReserves decisions={p.decisions} follow={p.follow} reason={p.followReason} writable={writable} />
      {config.requirements && config.tests && <TraceabilityMatrix ctx={ctx} def={def} config={config} items={ctx.items} links={p.links ?? []} />}
      {writable && p.prepare}
      {p.followDialog}
    </div>
  );
}

export function RecetteTab({ ctx }: { ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const config = resolveQualityConfig(def).config;
  const projectId = ctx.project.id;
  const writable = projectWritable(ctx.project);
  const concerns = (n: { projectId?: string | null }[]) => n.some((x) => x.projectId === projectId);
  const links = useQuery(() => call('links.list', { projectId }), [projectId], concerns);
  const hasPhases = (def.phases?.length ?? 0) > 0;
  const phases = useQuery(() => (hasPhases && !isCopy(ctx.project) ? call('phases.overview', { projectId }) : Promise.resolve(null)), [projectId, hasPhases], concerns);
  // Dépendances complètes : le type des exécutions (une méthode republiée peut l'ajouter ou le retirer) relance la lecture du droit.
  const execType = config?.executions?.typeKey ?? null;
  // V1 sans comptes ni droits (D-428) : préparer et annuler ne dépendent que du projet modifiable et du type des exécutions.
  const prepareRight: { permission: Permission } = { permission: writable && execType ? 'yes' : 'no' };
  const [pvBusy, setPvBusy] = useState(false);
  const [pvError, setPvError] = useState<string | null>(null);
  const overview = useMemo(() => (config ? qualityOverview(def, config, ctx.items, links.data ?? []) : null), [def, config, ctx.items, links.data]);
  // Mandat D-288, X-Q : exécutions en échec visibles ; droits de lier lus seulement s'il en existe une et si le projet s'écrit.
  const failed = useMemo(() => (config ? failedExecutions(def, config, ctx.items, links.data ?? null) : []), [def, config, ctx.items, links.data]);
  const hasFailed = failed.length > 0;
  const reserveType = config?.reserves?.typeKey ?? null;
  const chain = useQuery(() => (hasFailed && writable && reserveType && execType ? readChainRights(projectId) : Promise.resolve(null)), [projectId, hasFailed, writable, reserveType, execType]);
  const [refusedId, setRefusedId] = useState<string | null>(null);
  // Mandat D-288, CH-RD : réserves des décisions de jalon suivies une à une ; droits lus à l'ouverture de la fenêtre seulement.
  const follow = useReserveFollow({ def, project: ctx.project, items: ctx.items, openItem: ctx.openItem });
  if (!config || !overview) return <EmptyState title="Recette non configurée">La méthode du projet ne déclare pas de bloc « Recette et qualité » valide.</EmptyState>;
  const d = prepareRight;
  const ofType = (key: string | undefined) => (key ? ctx.items.filter((i) => i.typeKey === key) : []);
  const prepare = (
    <PreparePanel
      projectId={projectId}
      config={config}
      campaigns={ofType(config.campaigns?.typeKey)}
      tests={ofType(config.tests?.typeKey)}
      executions={ofType(config.executions?.typeKey)}
      decision={d}
      deleteDecision={d}
      call={qualityCall}
      create={missingToCreate(def, config, ctx.items)}
      {...(writable && !isCopy(ctx.project) ? { onCreate: (typeKey: string) => ctx.createItem(typeKey) } : {})}
    />
  );
  const generate = ctx.generateDocument;
  // FUN-N18 : modèle « Procès-verbal de recette » fourni préparé à la demande, par le geste de « Créer un livrable… » (droits lus sans trace).
  const prepareTemplate = ctx.prepareDocumentTemplate;
  const preparePv = prepareTemplate ? (docTypeKey: string) => prepareTemplate(def, PV_LIBRARY_KEY, docTypeKey) : undefined;
  // Garde du procès-verbal (X-Q) : le bouton attend la lecture des liens ; liens refusés ou en échec : la page le dit (`PV_NO_LINKS`).
  const linksPending = links.data === undefined && !links.error;
  const linksUnread = links.data === null || (links.data === undefined && !!links.error);
  const pv: PvAction | null =
    generate && writable
      ? {
          busy: pvBusy || linksPending,
          open: (campaign) => {
            setPvBusy(true);
            setPvError(null);
            setRefusedId(null);
            requestProcesVerbal({ ctx, config, campaign, links: links.data ?? [], read: screenPvRead, generate, refuse: (c) => setRefusedId(c.id), prepare: preparePv })
              .catch((e: unknown) => setPvError(e instanceof PvPrepareError ? e.message : PV_READ_ERROR))
              .finally(() => setPvBusy(false));
          },
          openRefusal: (campaign, blocking) => {
            setPvBusy(true);
            setPvError(null);
            openProcesVerbal({ ctx, config, campaign, read: screenPvRead, generate, blocking, prepare: preparePv })
              .catch((e: unknown) => setPvError(e instanceof PvPrepareError ? e.message : PV_READ_ERROR))
              .finally(() => setPvBusy(false));
          },
        }
      : null;
  // Panneau du refus : recalculé à chaque rendu (une réserve levée dans sa fiche le fait disparaître).
  const refusedCampaign = refusedId ? ctx.items.find((i) => i.id === refusedId) : undefined;
  const blocking = refusedCampaign && pv ? pvBlockingReserves(def, config, ctx.items, refusedCampaign.id, links.data ?? []) : [];
  const refusal =
    refusedCampaign && blocking.length > 0 ? (
      <PvRefusal
        ctx={ctx}
        campaign={refusedCampaign}
        reserves={blocking}
        partial={isCopy(ctx.project)}
        onClose={() => setRefusedId(null)}
        onRefusalPv={pv?.openRefusal ? () => pv.openRefusal!(refusedCampaign, blocking) : null}
      />
    ) : null;
  const chainRights = chain.data as { link?: string; unlink?: string } | null | undefined;
  const canCreate = writable && d?.permission === 'yes' && chainRights?.link === 'yes';
  const failedSection = (
    <FailedExecutions
      ctx={ctx}
      def={def}
      config={config}
      failed={failed}
      linksRead={links.data === undefined ? null : links.data !== null}
      canCreate={canCreate}
      canUndo={canCreate && d.permission === 'yes' && chainRights?.unlink === 'yes'}
      call={qualityCall as unknown as LinkedCall}
      partial={isCopy(ctx.project) ? PARTIAL_TEXT : null}
    />
  );
  // Actions reliées à une réserve (lien simple, un sens ou l'autre), parmi les éléments lus : dites dans le résumé.
  const liveById = new Map(ctx.items.filter((i) => !i.deletedAt).map((i) => [i.id, i]));
  const actionKeys = new Set(typesWithTrait(def, 'action').map((t) => t.key));
  const actionsOf = (reserveId: string): Item[] =>
    (links.data ?? [])
      .filter((l) => l.kind === CHAIN_LINK_KIND && (l.fromId === reserveId || l.toId === reserveId))
      .map((l) => liveById.get(l.fromId === reserveId ? l.toId : l.fromId))
      .filter((i): i is Item => !!i && actionKeys.has(i.typeKey) && i.typeKey !== reserveType);
  return (
    <RecetteView
      ctx={ctx}
      def={def}
      config={config}
      overview={overview}
      decisions={phases.data?.decisions ?? []}
      links={links.data ?? []}
      prepare={prepare}
      pv={pv}
      pvError={pvError}
      linksUnread={linksUnread}
      refusal={refusal}
      failed={failedSection}
      follow={(d) => follow.summary(d, actionsOf)}
      followReason={follow.reason}
      followDialog={follow.dialog}
    />
  );
}
