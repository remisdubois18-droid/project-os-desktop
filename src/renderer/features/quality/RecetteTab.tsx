/**
 * Onglet « Recette » d'un projet (chantier BAO-14 étape 2 ; UC-16, UC-20 en partie) : campagnes et leurs résultats, anomalies
 * ouvertes par gravité, réserves ouvertes, bloquantes et levées avec leur origine (réunion, campagne, livrable), et « Préparer une
 * campagne » avec « Annuler ». Affiché seulement si le bloc `modules.quality` de la méthode est valide.
 *
 * Lectures : `ctx.items` (déjà lus par la page du projet, copie invitée comprise) ; `links.list` (origines « réunion » et « livrable », liens de la
 * matrice de traçabilité, étape 3) et
 * `phases.overview` (réserves texte des décisions de jalon, citées en lecture) ; écrire dépend du seul projet modifiable.
 * Seul « Dérouler les tests » (`CampaignRun.tsx`, D-950) note un résultat, au clic de la personne. Pour le reste, aucune transition n'est lancée ici : une réserve se lève dans sa fiche, par
 * la personne, selon le workflow de la méthode ; le logiciel n'écrit ni verdict, ni levée, ni signature.
 *
 * Étape 4, relance 1 (UC-25, D-274) : bouton « Procès-verbal » par campagne, montré seulement si la page fournit
 * `ctx.generateDocument` et si le projet s'écrit. Au clic, les modèles sont lus
 * (`documents.listTemplates`, puis `documents.getTemplate` du modèle proposé) et la fenêtre de génération
 * s'ouvre avec `pvDialogProps` : listes limitées à la campagne, calculées sur `ctx.items`. Aucune valeur de
 * formulaire n'est préremplie.
 *
 * Mandat D-288, tranche X-Q (CH-TR, S23) : section « Exécutions en échec » (`FailedExecutions.tsx`, « Ouvrir une réserve ») ;
 * garde du procès-verbal au point d'entrée (`requestProcesVerbal`) : si la campagne a une réserve bloquante ouverte
 * (`pvBlockingReserves`), la fenêtre de génération ne s'ouvre pas, un panneau d'alerte le dit et offre le procès-verbal de refus ou
 * d'ajournement (même fenêtre, phrase du refus en tête). La décision reste en texte libre, écrite par la personne (Q21).
 */
import { stateOrder, type SortColumns } from '../../../core/domain/table-sort';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { formatDayOf } from '../../components/dates';
import { useMemo, useState, type ReactNode } from 'react';
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import type { Item, Link, MilestoneDecision, Project } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { formatDateFr } from '../../../core/domain/dates';
import { typesWithTrait } from '../../../core/domain/method-model';
import { itemRightNote, itemWritable, readOnlyNote, typesWritable } from '../../../core/domain/project-writable';
import { qualityOverview, testsToPlan, type AnomalyCounts, type CampaignSummary, type QualityOverview, type ReserveCounts, type ReserveRow, type ReserveStatus } from '../../../core/quality/campaigns';
import { RESERVE_STATUS_TONES, RESERVE_STATUS_WORDS } from '../../../core/visits/compute';
import { campaignListsLeftToFill } from '../../../core/documents/library-deliverables';
import { matrixShown } from '../../../core/quality/traceability';
import { resolveQualityConfig, type QualityConfig } from '../../../core/quality/config';
import { failedExecutions, linkedReserveCounts, pvBlockingReserves } from '../../../core/quality/chains';
import { PV_LIBRARY_KEY, pvDialogProps, pvTemplateChoice } from '../../../core/quality/proces-verbal';
import { CHAIN_LINK_KIND } from '../../../core/raid/treatments';
import { call, atomicWhy, notSavedSentence, runAtomically, undoNotSavedSentence, withBatch, type Atomic } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { RegisterExportButton } from '../../components/print/RegisterExportButton';
import type { LinkedCall } from '../../components/linked-create';
import { useReserveFollow } from '../../components/reserve-follow';
import { plural } from '../../components/text';
import { Badge, Button, EmptyState } from '../../components/ui';
import { MoreRow, useSliced } from '../../components/slice-row';
import { isCopy } from '../projects/copy-text';
import { MethodUpdateNote } from '../projects/MethodUpdateNote';
import type { GenerateDocumentRequest, PreparedTemplate, ProjectContext } from '../types';
import { CampaignRun, runLabel, type RunRequest } from './CampaignRun';
import { FailedExecutions } from './FailedExecutions';
import { OpenAnomalies } from './OpenAnomalies';
import { TraceabilityMatrix } from './TraceabilityMatrix';
import { ALREADY_PREPARED, preparedTestIds, prepareCampaign, undoPreparation, type PrepareResult, type QualityCall, type UndoResult } from './prepare';

/** Comptes des réserves, dits comme dans « Réserves et visites » : une réserve bloquante est aussi à lever (D-1513). */
export function reserveFigures(c: ReserveCounts): { key: ReserveStatus; label: string; value: number }[] {
  return [
    { key: 'open', label: 'À lever', value: c.open + c.blocked },
    { key: 'blocked', label: 'Dont bloquantes', value: c.blocked },
    { key: 'lifted', label: 'Levées', value: c.lifted },
    ...(c.cancelled > 0 ? [{ key: 'cancelled' as const, label: 'Annulées', value: c.cancelled }] : []),
  ];
}
export const READ_ONLY_TEXT = 'Ce projet est en lecture : la rubrique montre la recette sans rien modifier.';
export const PARTIAL_TEXT = 'Copie partielle : les compteurs ne portent que sur les éléments de cette copie.';
export const LIFT_HINT = 'Une réserve se lève dans sa fiche, par une personne, selon les statuts de la méthode.';
export const ANOMALIES_ALL_CAMPAIGNS = 'Anomalies ouvertes sur ses cas de test (toutes campagnes)';
export const ANOMALIES_SCOPE_HINT =
  'La méthode relie une anomalie au cas de test, pas à une exécution : on ne sait pas dans quelle campagne elle a été ouverte. Une anomalie ouverte compte donc dans chaque campagne qui exécute son cas de test ; le total des anomalies ouvertes du projet, plus bas, la compte une seule fois.';
/** Certaines anomalies disent leur exécution, d'autres non (D-1496). */
export const ANOMALIES_MIXED_HINT = 'Une anomalie sans exécution compte dans chaque campagne qui exécute son cas de test. Pour la compter dans une seule campagne, choisissez l’exécution dans sa fiche.';

export const PV_BUTTON = 'Procès-verbal';
export const PV_READ_ERROR = 'Les modèles de documents n’ont pas pu être lus : la fenêtre de génération ne s’ouvre pas.';

/** Lecteur des modèles (à l'écran : appel direct, `screenPvRead`). */
export type PvRead = <M extends 'documents.listTemplates' | 'documents.getTemplate'>(method: M, params: ApiParams<M>, projectId: string) => Promise<ApiResult<M>>;
const screenPvRead: PvRead = (method, params) => call(method, params);
/** Appels de la préparation d'une campagne. */
const qualityCall: QualityCall = (m, p) => (call as unknown as (m: unknown, p: unknown) => Promise<never>)(m, p);

/**
 * Ouvre la fenêtre de génération du procès-verbal d'une campagne : modèles lus par `read`, modèle proposé (celui issu du
 * procès-verbal générique, s'il y en a un seul) et ses correspondances publiées (avertissement « signataires »), puis
 * `generate(pvDialogProps(…))`. Les listes viennent de `ctx.items`.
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
  prepare?: ((docTypeKey: string) => Promise<PreparedTemplate>) | undefined;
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
  // D-1312 : une copie préparée avant cette décision laisse vides les listes que la méthode sait remplir. Une copie complète passe devant
  // elle ; sans copie complète, le même geste en prépare une. L'ancienne n'est ni modifiée ni retirée.
  if (p.prepare && docTypes[0]) {
    const copies = templates.filter((t) => t.publishedVersion !== null && !!t.typeKey && docTypes.includes(t.typeKey) && isPvCopy(t));
    const read = await Promise.all(copies.map((t) => p.read('documents.getTemplate', { templateId: t.id }, projectId)));
    const leftToFill = read.filter((t) => t && campaignListsLeftToFill(t.versions.find((v) => v.version === t.publishedVersion)?.bindings ?? [], def));
    const complete = copies.filter((c) => !leftToFill.some((t) => t!.id === c.id));
    if (leftToFill.length > 0 && complete.length === 0) {
      // Le même type de document que la copie d'avant : la nouvelle prend sa place.
      const prepared = await p.prepare(leftToFill[0]!.typeKey ?? docTypes[0]);
      if (prepared.ok && prepared.templateId) {
        templates = (await p.read('documents.listTemplates', { projectId }, projectId)) ?? [];
        proposed = prepared.templateId;
      }
    } else if (leftToFill.length > 0 && complete.length === 1) proposed = complete[0]!.id;
  }
  const detail = proposed ? await p.read('documents.getTemplate', { templateId: proposed }, projectId) : null;
  const published = detail?.versions.find((v) => v.status === 'published' && v.version === detail.publishedVersion);
  // Listes : les correspondances de toutes les versions publiées (une version plus ancienne, choisie dans la fenêtre, ne rouvre pas une liste).
  const listBindings = detail ? detail.versions.filter((v) => v.status === 'published').flatMap((v) => v.bindings) : null;
  p.generate(pvDialogProps({ def, config: p.config, items: p.ctx.items, campaign: p.campaign, templates, docTypes, bindings: published?.bindings ?? null, listBindings, blocking: p.blocking, chosen: proposed }));
}

/** Le modèle de procès-verbal n'a pas pu être préparé (FUN-N18) : la phrase du geste est dite près du bouton. */
export class PvPrepareError extends Error {}
const isPvCopy = (t: { originRef: string | null }) => t.originRef === PV_LIBRARY_KEY || (t.originRef ?? '').startsWith(`${PV_LIBRARY_KEY} `);
export const PV_NOT_READY =
  'Aucun modèle « Procès-verbal de recette » n’est prêt pour ce projet : dans « Modèles de documents », ajoutez-le depuis la bibliothèque, associez-le au type Document de la méthode et publiez-le, puis relancez « Procès-verbal ». Rien n’a été généré.';

export const PV_REFUSED_TITLE = 'Procès-verbal favorable refusé.';
/** Lecture des liens en échec : la garde ne voit pas les réserves reliées seulement par lien ; dit près du bouton. */
export const PV_NO_LINKS =
  'Les liens de ce projet n’ont pas pu être lus : une réserve bloquante reliée seulement par un lien n’est pas comptée avant le procès-verbal.';
export const PV_REFUSAL_BUTTON = 'Procès-verbal de refus ou d’ajournement';
export const PV_REFUSED_HINT =
  'Levez chaque réserve dans sa fiche, selon les statuts de la méthode, puis demandez de nouveau le procès-verbal ; ou générez un procès-verbal de refus ou d’ajournement : la décision reste à écrire par la personne.';

/**
 * Garde du procès-verbal au point d'entrée (mandat D-288, X-Q ; S23) : une réserve bloquante ouverte de la campagne (règle unique
 * `pvBlockingReserves`, sur les éléments et les liens lus) → `refuse(campagne, réserves)` et rien d'autre ; sinon la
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
  prepare?: ((docTypeKey: string) => Promise<PreparedTemplate>) | undefined;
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

/** Ce que compare chaque titre des campagnes (D-1544). */
const campaignSorts = (def: MethodDefinition, config: QualityConfig, items: readonly Item[], links: readonly Link[], byId: ReadonlyMap<string, Item>): SortColumns<CampaignSummary> => {
  const count = (key: 'passed' | 'failed' | 'todo' | 'cancelled') => ({ value: (c: CampaignSummary) => c.executions[key], first: -1 as const });
  return {
    ref: { value: (c) => c.ref },
    state: { value: (c) => stateOrder(def, byId.get(c.id)?.typeKey ?? '', byId.get(c.id)?.state ?? null) },
    end: { value: (c) => c.end },
    passed: count('passed'),
    failed: count('failed'),
    todo: count('todo'),
    cancelled: count('cancelled'),
    anomalies: { value: (c) => c.anomalies.open, first: -1 },
    reserves: {
      value: (c) => {
        const linked = linkedReserveCounts(def, config, items, c.id, links);
        return c.reserves.open + c.reserves.blocked + linked.open + linked.blocked;
      },
      first: -1,
    },
  };
};

function CampaignsTable(p: { ctx: Pick<ProjectContext, 'openItem' | 'items'>; def: MethodDefinition; config: QualityConfig; links: readonly Link[]; overview: QualityOverview; byId: Map<string, Item>; pv: PvAction | null; onRun?: ((r: RunRequest) => void) | undefined }) {
  const { ctx, overview, byId, pv, onRun } = p;
  const sorts = useMemo(() => campaignSorts(p.def, p.config, ctx.items, p.links, byId), [p.def, p.config, ctx.items, p.links, byId]);
  const sort = useTableSort(`campaigns ${ctx.items[0]?.projectId ?? ''}`, overview.campaigns, sorts);
  const rows = useSliced()(sort.rows);
  if (overview.campaigns.length === 0) return <p className="muted">Aucune campagne visible.</p>;
  return (
    <div className="table-wrap">
      <table className="table quality-table" data-quality="campagnes">
        <caption className="sr-only">Campagnes de recette et leurs résultats</caption>
        <thead>
          <tr>
            <SortTh by={sort} id="ref">Campagne</SortTh>
            <SortTh by={sort} id="state">État</SortTh>
            <SortTh by={sort} id="end">Fin</SortTh>
            <SortTh by={sort} id="passed">Réussis</SortTh>
            <SortTh by={sort} id="failed">En échec</SortTh>
            <SortTh by={sort} id="todo">À exécuter</SortTh>
            <SortTh by={sort} id="cancelled">Abandonnés</SortTh>
            <SortTh by={sort} id="anomalies">{overview.anomalyScope === 'tests' ? ANOMALIES_ALL_CAMPAIGNS : 'Anomalies ouvertes'}</SortTh>
            <SortTh by={sort} id="reserves">Réserves ouvertes</SortTh>
          </tr>
        </thead>
        <tbody>
          {rows.shown.map((c: CampaignSummary) => (
            <tr key={c.id} data-campaign={c.ref}>
              <th scope="row">
                <ItemLink ctx={ctx} item={byId.get(c.id)} id={c.id} />
                {((onRun && c.executions.total > 0) || (pv && byId.has(c.id))) && (
                  <div className="quality-run">
                    {onRun && c.executions.total > 0 && (
                      <Button size="sm" onClick={() => onRun({ campaignId: c.id })} aria-label={`${runLabel(c.executions)} de la campagne ${c.ref} — ${c.title}`} data-quality="derouler-campagne">
                        {runLabel(c.executions)}
                      </Button>
                    )}
                    {pv && byId.has(c.id) && (
                      <Button size="sm" disabled={pv.busy} onClick={() => pv.open(byId.get(c.id)!)} aria-label={`${PV_BUTTON} de la campagne ${c.ref} — ${c.title}`} data-quality="proces-verbal">
                        {PV_BUTTON}
                      </Button>
                    )}
                  </div>
                )}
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
            </tr>
          ))}
          <MoreRow slice={rows} what="campagnes" span={9} />
        </tbody>
      </table>
      {(overview.anomalyScope === 'tests' || overview.anomalyScope === 'mixed') && (
        <p className="small muted" data-quality="portee-anomalies">
          {overview.anomalyScope === 'tests' ? ANOMALIES_SCOPE_HINT : ANOMALIES_MIXED_HINT}
        </p>
      )}
    </div>
  );
}

/** Ce que compare chaque titre des réserves (D-1544). État : ce qui bloque d'abord. */
const RESERVE_ORDER: readonly ReserveStatus[] = ['blocked', 'open', 'lifted', 'cancelled'];
const reserveSorts = (byId: ReadonlyMap<string, Item>): SortColumns<ReserveRow> => ({
  ref: { value: (r) => r.ref },
  status: { value: (r) => RESERVE_ORDER.indexOf(r.status) },
  by: { value: (r) => r.createdBy },
  from: { value: (r) => [r.campaignId, ...r.meetingIds, ...r.deliverableIds].flatMap((id) => (id ? (byId.get(id)?.ref ?? []) : [])) },
});

function ReservesTable({ ctx, rows, byId }: { ctx: Pick<ProjectContext, 'openItem'>; rows: ReserveRow[]; byId: Map<string, Item> }) {
  const sorts = useMemo(() => reserveSorts(byId), [byId]);
  const sort = useTableSort(`recette-reserves ${rows[0] ? (byId.get(rows[0].id)?.projectId ?? '') : ''}`, rows, sorts);
  const cut = useSliced()(sort.rows);
  if (rows.length === 0) return <p className="muted">Aucune réserve visible.</p>;
  return (
    <div className="table-wrap">
      <table className="table quality-table" data-quality="reserves">
        <caption className="sr-only">Réserves suivies jusqu’à leur levée</caption>
        <thead>
          <tr>
            <SortTh by={sort} id="ref">Réserve</SortTh>
            <SortTh by={sort} id="status">État</SortTh>
            <SortTh by={sort} id="by">Saisie par</SortTh>
            <SortTh by={sort} id="from">Origine</SortTh>
          </tr>
        </thead>
        <tbody>
          {cut.shown.map((r) => {
            const item = byId.get(r.id);
            return (
              <tr key={r.id} data-reserve={r.ref} data-status={r.status}>
                <th scope="row">
                  <ItemLink ctx={ctx} item={item} id={r.id} />
                </th>
                <td><Badge tone={RESERVE_STATUS_TONES[r.status]} title={`Statut de la fiche : ${r.stateLabel}`}>{RESERVE_STATUS_WORDS[r.status]}</Badge></td>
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
                  {r.deliverableIds.map((d) => (
                    <span key={d}>
                      {' '}Livrable <ItemLink ctx={ctx} item={byId.get(d)} id={d} />
                    </span>
                  ))}
                  {!r.campaignId && r.meetingIds.length + r.deliverableIds.length === 0 && <span className="muted">—</span>}
                </td>
              </tr>
            );
          })}
          <MoreRow slice={cut} what="réserves" span={4} />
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
              {d.decidedBy}, {formatDayOf(d.decidedAt)}
            </span>
            {follow?.(d)}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Compte rendu de « Préparer » et de « Annuler ». */
export function PrepareOutcome({ done, undone, busy, onUndo, undoNote, onRun }: { done: PrepareResult | null; undone: UndoResult | null; busy: boolean; onUndo: () => void; undoNote?: string | null | undefined; onRun?: (() => void) | undefined }) {
  return (
    <div role="status" aria-live="polite">
      {done && (
        <p>
          {plural(done.created.length, 'exécution créée', 'exécutions créées', 'Aucune exécution créée')}
          {done.created.length > 0 && ` : ${done.created.map((i) => i.ref).join(', ')}`}.{' '}
          {done.skipped.length > 0 && <span data-quality="deja-prepares">{`${done.skipped.join(', ')} : ${ALREADY_PREPARED}${done.skipped.length > 1 ? 's' : ''}.`} </span>}
          {done.error && <span className="quality-error">{done.error}</span>}{' '}
          {done.created.length > 0 && onRun && (
            <Button disabled={busy} onClick={onRun}>
              Dérouler les tests
            </Button>
          )}{' '}
          {done.created.length > 0 && (
            <Button disabled={busy || !!undoNote} title={undoNote ?? undefined} onClick={onUndo}>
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
export function PreparePanel(p: { projectId: string; config: QualityConfig; campaigns: Item[]; tests: Item[]; /** Cas de test abandonnés, laissés de côté. */ abandoned?: number; executions: Item[]; call: QualityCall; undoNote?: string | null | undefined; onRun?: ((r: RunRequest) => void) | undefined }) {
  const { projectId, config, campaigns, tests, executions, call } = p;
  const [campaignId, setCampaignId] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<PrepareResult | null>(null);
  const [undone, setUndone] = useState<UndoResult | null>(null);
  if (!config.executions) return null;
  const prepared = done?.created[0]?.fields[config.executions.campaignField];
  const campaign = campaigns.find((c) => c.id === campaignId);
  // Cas de test qui ont déjà une exécution dans la campagne choisie : non cochables, dit à côté.
  const already = preparedTestIds(config, executions, campaignId);
  const toCreate = chosen.filter((id) => !already.has(id));
  const prepare = async () => {
    setBusy(true);
    setUndone(null);
    const chosenTests = tests.filter((t) => chosen.includes(t.id));
    try {
      // Un seul lot (DATA-01, D-351) : toutes les exécutions sont créées, ou aucune.
      const { result: r, rolledBack, why } = await runAtomically(
        withBatch as unknown as Atomic<QualityCall>,
        call,
        (c) => prepareCampaign(c, { projectId, config, campaignId, tests: chosenTests, executions }),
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
      // « Annuler » aussi en un lot : une coupure ne retire rien à moitié ; refusé, « Annuler » reste offert.
      const { result, rolledBack, why } = await runAtomically(withBatch as unknown as Atomic<QualityCall>, call, (c) => undoPreparation(c, done.created), (x) => x.error === null);
      const u: UndoResult = rolledBack ? { removed: [], kept: [], error: `${result.error ?? notSavedSentence(why ?? 'échec inattendu')} Rien n’a été retiré.` } : result;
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
          {!!p.abandoned && <p className="muted small">{plural(p.abandoned, 'cas de test abandonné n’est pas proposé', 'cas de test abandonnés ne sont pas proposés')}.</p>}
          <Button disabled={busy || !campaign || toCreate.length === 0} onClick={() => void prepare()}>
            Préparer {plural(toCreate.length, 'exécution', 'exécutions', 'les exécutions')}
          </Button>
        </>
      )}
      <PrepareOutcome done={done} undone={undone} busy={busy} onUndo={() => void undo()} undoNote={p.undoNote} onRun={p.onRun && typeof prepared === 'string' ? () => p.onRun!({ campaignId: prepared }) : undefined} />
    </section>
  );
}

/** Page vide : seulement ce que la méthode suit dans sa recette (MA-02). */
export function nothingText(config: QualityConfig): string {
  const followed = [config.campaigns && 'campagne', config.anomalies && 'anomalie ouverte', config.reserves && 'réserve'].filter((x): x is string => !!x);
  if (followed.length === 0) return 'Rien à montrer pour l’instant';
  const last = followed.pop()!;
  return `Aucune ${followed.length > 0 ? `${followed.join(', ')} ni ${last}` : last} pour l’instant`;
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
  /** « Dérouler les tests » d'une campagne (D-950) ; absent : non offert. */
  onRun?: ((r: RunRequest) => void) | undefined;
  /** Fenêtre « Dérouler les tests » ouverte, ou rien. */
  runDialog?: ReactNode;
  /** Section « Exécutions en échec » (X-Q). */
  failed?: ReactNode;
  /** Réserves suivies d'une décision de jalon et « Suivre ces réserves… » (CH-RD). */
  follow?: ((d: MilestoneDecision) => ReactNode) | undefined;
  /** Méthode non éligible au suivi (CH-RD) : le motif, dit sous le titre des réserves de jalon. */
  followReason?: string | null | undefined;
  /** Bouton « Exporter… » de la rubrique (D-636). */
  exporter?: ReactNode;
  /** Ce qu'une version plus récente de la méthode ajoute à la recette (D-870). */
  newer?: ReactNode;
  /** Fenêtre « Suivre ces réserves ? » ouverte (CH-RD), ou rien. */
  followDialog?: ReactNode;
}) {
  const { ctx, def, config, overview } = p;
  const byId = useMemo(() => new Map(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  const writable = qualityWritable(ctx.project, def, config);
  const note = readOnlyNote(ctx.project) ?? qualityNote(ctx.project, def, config);
  // Audit de simplicité (S3, « rien de vide ») : un bloc sans rien à montrer n'est pas affiché ; une recette encore vide tient en une
  // phrase, au-dessus de « Préparer une campagne ».
  const rc = overview.reserveCounts;
  const hasReserves = overview.reserves.length > 0 || rc.open + rc.blocked + rc.lifted + rc.cancelled > 0;
  const showCampaigns = overview.campaigns.length > 0 || !!p.refusal || !!p.pvError;
  const showAnomalies = overview.anomalies.open > 0;
  const nothingYet = !showCampaigns && !showAnomalies && !hasReserves;
  const showMatrix = matrixShown(config, ctx.items);
  return (
    <div className="quality" data-quality="onglet">
      {p.newer}
      {p.exporter}
      {nothingYet && !showMatrix && (
        <div data-quality="vide">
          <EmptyState title={nothingText(config)} />
        </div>
      )}
      {isCopy(ctx.project) && <p className="banner banner-info">{PARTIAL_TEXT}</p>}
      {!writable && <p className="banner banner-info">{note ?? READ_ONLY_TEXT}</p>}
      {config.campaigns && showCampaigns && (
        <section className="quality-block" aria-labelledby="quality-campaigns-title">
          <h2 id="quality-campaigns-title">Campagnes</h2>
          <CampaignsTable ctx={ctx} def={def} config={config} links={p.links ?? []} overview={overview} byId={byId} pv={writable ? (p.pv ?? null) : null} onRun={p.onRun} />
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
      {config.anomalies && showAnomalies && <OpenAnomalies ctx={ctx} def={def} counts={overview.anomalies} rows={overview.openAnomalies} />}
      {config.reserves && hasReserves && (
        <section className="quality-block" aria-labelledby="quality-reserves-title" data-quality="bloc-reserves">
          <h2 id="quality-reserves-title">Réserves</h2>
          <ul className="quality-inline" aria-label="Réserves par état">
            {reserveFigures(rc).map((f) => (
              <li key={f.key} data-reserves={f.key}>
                {f.label} : <strong>{f.value}</strong>
              </li>
            ))}
          </ul>
          <p className="small muted">{LIFT_HINT}</p>
          <ReservesTable ctx={ctx} rows={overview.reserves} byId={byId} />
        </section>
      )}
      <MilestoneReserves decisions={p.decisions} follow={p.follow} reason={p.followReason} writable={writable} />
      {showMatrix && <TraceabilityMatrix ctx={ctx} def={def} config={config} items={ctx.items} links={p.links ?? []} />}
      {writable && p.prepare}
      {p.followDialog}
      {p.runDialog}
    </div>
  );
}

/** Ce qui se crée depuis « Recette » (D-1289) : la campagne d'abord, puis ce que la page liste, selon la méthode. */
export function recetteCreateTypes(def: MethodDefinition): string[] {
  const c = resolveQualityConfig(def).config;
  return [c?.campaigns, c?.tests, c?.requirements, c?.reserves, c?.anomalies].flatMap((role) => (role ? [role.typeKey] : []));
}

/** Droits sur les types d'éléments de la recette, dans un projet partagé (D-535). */
const qualityTypes = (config: QualityConfig | null): string[] => Object.values(config ?? {}).flatMap((role) => (role ? [role.typeKey] : []));
const qualityWritable = (project: Project, def: MethodDefinition, config: QualityConfig | null): boolean => typesWritable(project, def, qualityTypes(config));
const qualityNote = (project: Project, def: MethodDefinition, config: QualityConfig | null): string | null =>
  project.status !== 'active' || qualityWritable(project, def, config) ? null : itemRightNote(project, def, qualityTypes(config)[0] ?? '');

export function RecetteTab({ ctx }: { ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const config = resolveQualityConfig(def).config;
  const projectId = ctx.project.id;
  const writable = qualityWritable(ctx.project, def, config);
  const concerns = (n: { projectId?: string | null }[]) => n.some((x) => x.projectId === projectId);
  const links = useQuery(() => call('links.list', { projectId }), [projectId], concerns);
  const hasPhases = (def.phases?.length ?? 0) > 0;
  const phases = useQuery(() => (hasPhases && !isCopy(ctx.project) ? call('phases.overview', { projectId }) : Promise.resolve(null)), [projectId, hasPhases], concerns);
  const [pvBusy, setPvBusy] = useState(false);
  const [pvError, setPvError] = useState<string | null>(null);
  const overview = useMemo(() => (config ? qualityOverview(def, config, ctx.items, links.data ?? []) : null), [def, config, ctx.items, links.data]);
  // Mandat D-288, X-Q : exécutions en échec visibles.
  const failed = useMemo(() => (config ? failedExecutions(def, config, ctx.items, links.data ?? null) : []), [def, config, ctx.items, links.data]);
  const [running, setRunning] = useState<RunRequest | null>(null);
  const reserveType = config?.reserves?.typeKey ?? null;
  const [refusedId, setRefusedId] = useState<string | null>(null);
  // Mandat D-288, CH-RD : réserves des décisions de jalon suivies une à une.
  const follow = useReserveFollow({ def, project: ctx.project, items: ctx.items, openItem: ctx.openItem });
  if (!config || !overview) return <EmptyState title="Recette non configurée">La méthode du projet ne déclare pas de bloc « Recette et qualité » valide.</EmptyState>;
  const ofType = (key: string | undefined) => (key ? ctx.items.filter((i) => i.typeKey === key) : []);
  // Noter un résultat ne demande que le droit sur les exécutions (projet partagé, D-535).
  const onRun = config.executions && itemWritable(ctx.project, def, config.executions.typeKey) ? setRunning : undefined;
  const allTests = ofType(config.tests?.typeKey);
  const prepare = (
    <PreparePanel projectId={projectId} config={config} campaigns={ofType(config.campaigns?.typeKey)} tests={testsToPlan(def, config, allTests)} abandoned={allTests.length - testsToPlan(def, config, allTests).length} executions={ofType(config.executions?.typeKey)} call={qualityCall} undoNote={config.executions ? itemRightNote(ctx.project, def, config.executions.typeKey, 'delete') : null} onRun={onRun} />
  );
  const generate = ctx.generateDocument;
  // FUN-N18 : modèle « Procès-verbal de recette » fourni préparé à la demande, par le geste de « Créer un livrable… » .
  const prepareTemplate = ctx.prepareDocumentTemplate;
  const preparePv = prepareTemplate ? (docTypeKey: string) => prepareTemplate(def, PV_LIBRARY_KEY, docTypeKey) : undefined;
  // Garde du procès-verbal (X-Q) : le bouton attend la lecture des liens ; lecture en échec : la page le dit (`PV_NO_LINKS`).
  const linksPending = links.data === undefined && !links.error;
  const linksUnread = links.data === undefined && !!links.error;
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
  const failedSection = (
    <FailedExecutions
      ctx={ctx}
      def={def}
      config={config}
      failed={failed}
      linksRead={linksPending ? null : !linksUnread}
      canCreate={writable}
      onRun={onRun}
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
  const listed = new Set([config.campaigns, config.executions, config.anomalies, config.reserves, config.requirements, ...(config.requirements ? [config.tests] : [])].flatMap((role) => (role ? [role.typeKey] : [])));
  const hasContent = ctx.items.some((i) => !i.deletedAt && listed.has(i.typeKey));
  return (
    <RecetteView
      ctx={ctx}
      def={def}
      newer={<MethodUpdateNote ctx={ctx} screen="quality" />}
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
      onRun={onRun}
      runDialog={running && onRun && <CampaignRun ctx={ctx} config={config} request={running} onClose={() => setRunning(null)} />}
      exporter={hasContent && <RegisterExportButton register="quality" project={ctx.project} />}
    />
  );
}
