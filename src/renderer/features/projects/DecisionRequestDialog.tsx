/**
 * « Préparer la demande de décision… » (mandat D-288, EXT-A-5 ; D-290 Q19 : pas de suivi dans la V1, un message prêt à copier).
 * La personne qui pilote copie le message et le colle dans sa messagerie : Project OS n'envoie rien, n'écrit rien, ne garde aucune
 * trace. Lectures seules : `documents.get` (version courante et version validée de chaque document contrôlé au jalon, sous les droits
 * du compte ; un document illisible n'est jamais nommé) et, pour un document à visas, `docReview.list` (mêmes lectures que « Documents
 * à fournir », v4-suites D) ; copie : `communications.copy` (une lecture au sens des droits). Aucun appel
 * `phases.*`, d'envoi de courriel ni de connecteur. Le message vient du noyau (`milestoneDecisionRequest`, texte standard « Demande de
 * décision »). Le texte reste affiché et sélectionnable, même si la copie échoue.
 */
import { useMemo, useState } from 'react';
import {
  COMMUNICATION_VARIABLES,
  COMMUNICATION_FORMAT_LABELS,
  COMMUNICATION_FORMATS,
  frenchDate,
  milestoneDecisionRequest,
  type CommunicationFormat,
  type DecisionRequestDocument,
  type DecisionRequestMilestone,
  type DecisionRequestRole,
  type RenderedCommunication,
} from '../../../core/communications';
import type { DocumentDetail } from '../../../core/contracts/api/documents';
import type { CheckResult, ExpectedObligationView, Item, ProjectRoleView } from '../../../core/contracts/entities';
import { toIsoDate } from '../../../core/domain/dates';
import { interpretMethod } from '../../../core/domain/method-reader';
import { identicalCopyExtension } from '../../../core/documents/office-exports';
import { statusesAt, type CheckpointSelector, type EvidenceSources } from '../../../core/domain/obligations';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, Modal, Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';
import type { ProjectContext } from '../types';
import { evidenceWords, expectedDocumentRows, readEvidenceFacts } from './ExpectedDocuments';
import { useCurrentPerson } from './views/use-current-person';

/** Ce que l'écran du jalon sait déjà : le jalon, son décideur, ses délégataires et ses prérequis tels que le noyau les a rendus. */
export interface DecisionRequestTarget {
  milestone: DecisionRequestMilestone;
  /** Étape des documents attendus (`null` : fin du projet) et point de contrôle. */
  phaseKey: string | null;
  at: CheckpointSelector;
  decider: DecisionRequestRole;
  /** Délégataires prévus (jalon à approbation réservée) ; vide sinon. */
  delegates: readonly DecisionRequestRole[];
  /** Prérequis du jalon (`o.checks`, `p.checks` ou ceux de la clôture) : seuls les non remplis sont repris. */
  checks: readonly CheckResult[];
  /** Points obligatoires encore à décider avant le passage (sortie d'étape seulement). */
  missingPoints?: readonly { label: string }[];
  /** Autres manques que l'écran du jalon dit déjà hors des prérequis (clôture : étapes non passées, `PHASES_FIRST_NOTE`). */
  extraMissing?: readonly string[];
}

/** Consigne qui remplace le bouton quand personne n'est nommé au rôle décideur (Go MEP strict, D-289 Q3). */
export const NAME_DECIDER_NOTE = 'Nommez le décideur dans « Rôles du projet »';

/** Le décideur est-il nommé ? Sinon, aucune demande n'est préparée. */
export const deciderNamed = (r: { person: string | null } | null | undefined): boolean => !!r?.person?.trim();

/** « Points obligatoires à décider avant le passage : « Go MEP ». » : seule source de cette phrase (écran du jalon et message). */
export const missingPointsText = (points: readonly { label: string }[]): string => `Points obligatoires à décider avant le passage : ${points.map((p) => `« ${p.label} »`).join(', ')}.`;

/**
 * Ce qui manque : le texte des prérequis non remplis, tel que le noyau le rend au compte, les points obligatoires non décidés et les
 * autres manques que l'écran dit déjà (clôture : étapes non passées).
 */
export function missingTexts(target: Pick<DecisionRequestTarget, 'checks' | 'missingPoints' | 'extraMissing'>): string[] {
  const out = target.checks.filter((c) => !c.ok).map((c) => (c.detail ? `${c.message} : ${c.detail}` : c.message));
  const points = target.missingPoints ?? [];
  if (points.length > 0) out.push(missingPointsText(points));
  out.push(...(target.extraMissing ?? []));
  return out;
}

/** Document lu pour la demande, avec l'élément qui le porte (lien « Ouvrir le document ») ; jamais un élément que le compte ne lit pas. */
export interface ReadDocument extends DecisionRequestDocument {
  itemId: string | null;
  /** Bouton exact de la fiche pour la version à transmettre (« Exporter une copie (.docx)… ») ; `null` sans version intacte. */
  exportLabel: string | null;
}

/**
 * Documents contrôlés à ce jalon (`statusesAt` sur `expectedDocumentRows`) et version de chacun, lue par `documents.get` sous les
 * droits du compte. Lecture refusée (`FORBIDDEN`) : document marqué illisible (ni libellé, ni référence, ni version dans la liste) ;
 * autre échec (panne) : référence citée, version non lue. Seule méthode appelée.
 *
 * Porteur cité : le même que « Documents à fournir », sans seconde règle (mandat D-288, v4-suites D, CH-12) : les faits des pièces
 * et des visas sont lus par `readEvidenceFacts` de l'écran (mêmes lectures : `documents.get`, `docReview.list`), jugés avec les rôles
 * du projet, puis `providedIds[0] ?? openCarrierIds[0]` à tous les niveaux. La fiche lue pour les faits sert aussi à la version
 * citée (aucun second `documents.get`, ni un second refus). `roles` absent (appelant qui ne les passe pas encore) : un document à visas porté par
 * plusieurs éléments n'est attribué à aucun (choix prudent, jamais un porteur différent de l'écran) ; aux autres niveaux, la règle
 * de l'écran s'applique.
 */
export async function readDecisionDocuments(
  ctx: Pick<ProjectContext, 'method' | 'items'>,
  views: readonly ExpectedObligationView[] | undefined,
  target: Pick<DecisionRequestTarget, 'phaseKey' | 'at'>,
  roleLabel: (key: string) => string,
  roles?: readonly Pick<ProjectRoleView, 'key' | 'label' | 'person' | 'accountId'>[],
): Promise<ReadDocument[]> {
  const model = interpretMethod(ctx.method.definition);
  // Mêmes faits et mêmes rôles que « Documents à fournir » (rôle sans personne : non attribué, comme l'écran).
  const details = new Map<string, Pick<DocumentDetail, 'currentVersion' | 'lastValidatedVersion' | 'versions'>>();
  const failures = new Map<string, unknown>();
  const documents = await readEvidenceFacts(model, ctx.items, target.phaseKey, { details, failures });
  const sources: EvidenceSources = {
    documents,
    role: (key) => {
      const r = roles?.find((x) => x.key === key);
      return { key, label: r?.label ?? roleLabel(key), person: r?.person ?? null, accountId: r?.accountId ?? null };
    },
  };
  const rows = statusesAt(expectedDocumentRows(model, ctx.items, views, target.phaseKey, sources), target.at);
  const itemOf = (id: string | undefined): Item | undefined => (id ? ctx.items.find((i) => i.id === id && !i.deletedAt) : undefined);
  const out: ReadDocument[] = [];
  for (const s of rows) {
    const label = s.obligation.deliverable.label;
    const evidence = evidenceWords(s, roleLabel);
    if (!roles && s.evidence.level === 'visa' && s.providedIds.length === 0 && s.openCarrierIds.length > 1) {
      out.push({ label, evidence, carrier: null, itemId: null, exportLabel: null, several: true });
      continue;
    }
    // Règle de l'écran (`ExpectedDocuments`), à tous les niveaux.
    const carrier = itemOf(s.providedIds[0] ?? s.openCarrierIds[0]);
    if (!carrier) {
      out.push({ label, evidence, carrier: null, itemId: null, exportLabel: null });
      continue;
    }
    // Élément d'une sorte sans fichier géré : rien à lire, il est cité sans version (jamais déclaré illisible).
    const managed = ctx.method.definition.objectTypes.find((t) => t.key === carrier.typeKey)?.traits.includes('document') ?? false;
    if (!managed) {
      out.push({ label, evidence, carrier: { ref: carrier.ref, currentVersion: null, validatedVersion: null, managed: false }, itemId: carrier.id, exportLabel: null });
      continue;
    }
    try {
      // Fiche déjà lue (ou déjà refusée) pour les faits : aucun second appel.
      if (failures.has(carrier.id)) throw failures.get(carrier.id);
      const detail = details.get(carrier.id) ?? (await call('documents.get', { documentId: carrier.id }));
      const current = detail.versions.find((v) => v.version === detail.currentVersion);
      const extension = current?.intact ? identicalCopyExtension(current.fileName) : null;
      out.push({
        label,
        evidence,
        carrier: { ref: carrier.ref, currentVersion: detail.currentVersion, validatedVersion: detail.lastValidatedVersion },
        itemId: carrier.id,
        // Même libellé que le bouton de la fiche (`ExportCopyAction`), proposé seulement pour une version intacte.
        exportLabel: current?.intact ? (extension ? `Exporter une copie (${extension})…` : 'Exporter une copie…') : null,
      });
    } catch (e) {
      if (toApiError(e).code === 'FORBIDDEN') out.push({ label, evidence, carrier: null, itemId: null, exportLabel: null, unreadable: true });
      else out.push({ label, evidence, carrier: { ref: carrier.ref, currentVersion: null, validatedVersion: null, readFailed: true }, itemId: carrier.id, exportLabel: null });
    }
  }
  return out;
}

/** Copie par le processus principal ; `null` si la copie a réussi, sinon l'erreur à afficher (le texte reste à l'écran). */
export async function copyDecisionRequest(projectId: string, rendered: RenderedCommunication): Promise<{ ok: true; withHtml: boolean } | { ok: false; error: ApiError }> {
  try {
    const r = await call('communications.copy', { projectId, text: rendered.text, ...(rendered.html ? { html: rendered.html } : {}) });
    return { ok: true, withHtml: r.withHtml };
  } catch (e) {
    return { ok: false, error: toApiError(e) };
  }
}

/** Aperçu et copie : destinataire, format, objet et corps (texte sélectionnable), bouton « Copier », documents à joindre. */
export function DecisionRequestView({
  recipient,
  rendered,
  format,
  onFormat,
  onCopy,
  copying,
  error,
  documents,
  onOpenDocument,
}: {
  recipient: string;
  rendered: RenderedCommunication | null;
  format: CommunicationFormat;
  onFormat: (f: CommunicationFormat) => void;
  onCopy: () => void;
  copying: boolean;
  error: ApiError | null;
  documents: readonly ReadDocument[];
  onOpenDocument: (itemId: string) => void;
}) {
  const attachable = documents.filter((d) => d.itemId && d.carrier && d.carrier.currentVersion !== null && d.exportLabel);
  const toComplete = rendered ? [...rendered.missing.map((n) => COMMUNICATION_VARIABLES.find((v) => v.name === n)?.label ?? n), ...rendered.unknown.map((u) => `« ${u} » (valeur inconnue)`)] : [];
  return (
    <div data-decision-request>
      <p data-decision-request="recipient">
        Destinataire : <strong>{recipient}</strong>.{' '}
        <span className="small muted">Project OS ne connaît que son nom : choisissez son adresse dans votre messagerie. Rien n’est envoyé ni enregistré.</span>
      </p>
      <fieldset className="comm-formats">
        <legend>Format de copie</legend>
        {COMMUNICATION_FORMATS.map((f) => (
          <label key={f}>
            <input type="radio" name="decision-request-format" checked={format === f} onChange={() => onFormat(f)} /> {COMMUNICATION_FORMAT_LABELS[f]}
          </label>
        ))}
      </fieldset>
      <ErrorBanner error={error} />
      {rendered === null ? (
        <Spinner />
      ) : (
        <>
          {toComplete.length > 0 && (
            <p className="comm-missing" role="note" data-decision-request="a-completer">
              À compléter dans le texte copié : {toComplete.join(', ')}.
            </p>
          )}
          {/* Aperçu fidèle au texte copié, comme l'onglet « Communications » : objet seulement au format mail. */}
          <div className="comm-preview" data-decision-request="preview" aria-label="Aperçu de la demande de décision" style={{ userSelect: 'text' }}>
            {rendered.html !== null ? (
              // HTML produit par le noyau : tout texte saisi y est échappé, aucune balise active.
              <div dangerouslySetInnerHTML={{ __html: rendered.html }} />
            ) : (
              <>
                {format === 'mail' && rendered.subject && <p className="comm-subject">Objet : {rendered.subject}</p>}
                <pre>{format === 'teams' ? rendered.text : rendered.body}</pre>
              </>
            )}
          </div>
        </>
      )}
      {attachable.length > 0 && (
        <div className="small" data-decision-request="attach">
          <p>Pour joindre la version à transmettre, ouvrez le document puis utilisez le bouton indiqué sur la ligne de cette version.</p>
          <ul>
            {attachable.map((d) => (
              <li key={d.itemId}>
                <button type="button" className="link-button" onClick={() => onOpenDocument(d.itemId!)} aria-label={`Ouvrir le document ${d.carrier!.ref} « ${d.label} »`}>
                  Ouvrir le document
                </button>{' '}
                {d.carrier!.ref} « {d.label} » — version {d.carrier!.currentVersion} : « {d.exportLabel} »
              </li>
            ))}
          </ul>
        </div>
      )}
      <p>
        <Button variant="primary" onClick={onCopy} disabled={copying || rendered === null}>
          Copier
        </Button>
      </p>
    </div>
  );
}

/** Fenêtre « Demande de décision » : rien n'est écrit, rien n'est envoyé. */
export function DecisionRequestDialog({
  ctx,
  target,
  views,
  roles,
  onClose,
}: {
  ctx: ProjectContext;
  target: DecisionRequestTarget;
  views: readonly ExpectedObligationView[] | undefined;
  /** Rôles du projet déjà lus par l'écran du jalon (`phases.overview.roles`, v4-suites D) : aucune lecture de plus. */
  roles?: readonly ProjectRoleView[] | undefined;
  onClose: () => void;
}) {
  const toast = useToast();
  const [format, setFormat] = useState<CommunicationFormat>('mail');
  const [error, setError] = useState<ApiError | null>(null);
  const [copying, setCopying] = useState(false);
  const me = useCurrentPerson();
  const roleLabel = (key: string) => (ctx.method.definition.projectRoles ?? []).find((r) => r.key === key)?.label ?? key;
  const itemsKey = ctx.items.map((i) => `${i.id}:${i.rev}`).join(',');
  const viewsKey = (views ?? []).map((v) => `${v.id}:${v.required}:${v.checkpoint.kind}:${v.checkpoint.pointId ?? ''}`).join(',');
  const rolesKey = roles ? roles.map((r) => `${r.key}:${r.person ?? ''}:${r.accountId ?? ''}`).join(',') : null;
  const docs = useQuery(() => readDecisionDocuments(ctx, views, target, roleLabel, roles), [itemsKey, ctx.project.rev, viewsKey, rolesKey]);
  const project = ctx.project.code ? `${ctx.project.code} — ${ctx.project.name}` : ctx.project.name;
  const rendered = useMemo(
    () =>
      docs.data
        ? milestoneDecisionRequest(
            { project, date: frenchDate(toIsoDate(new Date())), author: me.me, milestone: target.milestone, decider: target.decider, delegates: target.delegates, documents: docs.data, missing: missingTexts(target) },
            format,
          )
        : null,
    [docs.data, format, me.me, project, target],
  );
  const copy = async () => {
    if (!rendered) return;
    setCopying(true);
    setError(null);
    const r = await copyDecisionRequest(ctx.project.id, rendered);
    setCopying(false);
    if (r.ok) toast.success(r.withHtml ? 'Copié avec mise en forme : collez dans Word' : `Copié au format « ${COMMUNICATION_FORMAT_LABELS[format]} » : collez-le dans votre messagerie`);
    else setError(r.error);
  };
  return (
    <Modal title="Demande de décision" onClose={onClose} wide footer={<Button onClick={onClose}>Fermer</Button>}>
      <DecisionRequestView
        recipient={target.decider.person ?? ''}
        rendered={rendered}
        format={format}
        onFormat={setFormat}
        onCopy={() => void copy()}
        copying={copying}
        error={error ?? docs.error ?? null}
        documents={docs.data ?? []}
        onOpenDocument={(id) => {
          onClose();
          ctx.openItem(id);
        }}
      />
    </Modal>
  );
}

/** Bouton « Préparer la demande de décision… », ou la consigne quand personne n'est nommé au rôle décideur. */
export function DecisionRequestButton({ decider, onOpen, label }: { decider: { label: string; person: string | null } | null | undefined; onOpen: () => void; label: string }) {
  if (!decider) return null;
  if (!deciderNamed(decider))
    return (
      <p className="small" data-decision-request="name-decider" role="note">
        {NAME_DECIDER_NOTE} (rôle « {decider.label} ») pour préparer la demande de décision.
      </p>
    );
  return (
    <Button size="sm" onClick={onOpen} aria-label={label}>
      Préparer la demande de décision…
    </Button>
  );
}
