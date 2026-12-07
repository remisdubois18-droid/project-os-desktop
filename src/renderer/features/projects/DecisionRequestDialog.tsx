/**
 * « Préparer la demande de décision… » (mandat D-288, EXT-A-5 ; D-290 Q19 : pas de suivi dans la V1, un message prêt à copier).
 * La personne qui pilote copie le message et le colle dans sa messagerie : Project OS n'envoie rien, n'écrit rien, ne garde aucune
 * trace. Lectures seules : `documents.get` (version courante et version validée de chaque document contrôlé au jalon, sous les droits
 * du compte ; un document illisible n'est jamais nommé) ; copie : `communications.copy` (une lecture au sens des droits). Aucun appel
 * `phases.*`, d'envoi de courriel ni de connecteur. Le message vient du noyau (`milestoneDecisionRequest`, texte standard « Demande de
 * décision »). Le texte reste affiché et sélectionnable, même si la copie échoue.
 */
import { useMemo, useState } from 'react';
import {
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
import type { CheckResult, ExpectedObligationView, Item } from '../../../core/contracts/entities';
import { toIsoDate } from '../../../core/domain/dates';
import { interpretMethod } from '../../../core/domain/method-reader';
import { providesDeliverable, statusesAt, type CheckpointSelector } from '../../../core/domain/obligations';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, Modal, Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';
import type { ProjectContext } from '../types';
import { evidenceWords, expectedDocumentRows } from './ExpectedDocuments';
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
}

/** Consigne qui remplace le bouton quand personne n'est nommé au rôle décideur (Go MEP strict, D-289 Q3). */
export const NAME_DECIDER_NOTE = 'Nommez le décideur dans « Rôles du projet »';

/** Le décideur est-il nommé ? Sinon, aucune demande n'est préparée. */
export const deciderNamed = (r: { person: string | null } | null | undefined): boolean => !!r?.person?.trim();

/** Ce qui manque : le texte des prérequis non remplis, tel que le noyau le rend au compte, et les points obligatoires non décidés. */
export function missingTexts(target: Pick<DecisionRequestTarget, 'checks' | 'missingPoints'>): string[] {
  const out = target.checks.filter((c) => !c.ok).map((c) => (c.detail ? `${c.message} : ${c.detail}` : c.message));
  const points = target.missingPoints ?? [];
  if (points.length > 0) out.push(`Points obligatoires à décider avant le passage : ${points.map((p) => `« ${p.label} »`).join(', ')}.`);
  return out;
}

/** Document lu pour la demande, avec l'élément qui le porte (lien « Ouvrir le document ») ; jamais un élément que le compte ne lit pas. */
export interface ReadDocument extends DecisionRequestDocument {
  itemId: string | null;
}

/**
 * Documents contrôlés à ce jalon (`statusesAt` sur `expectedDocumentRows`) et version de chacun, lue par `documents.get` sous les
 * droits du compte. Lecture refusée ou en échec : document marqué illisible (le message ne le nomme pas). Seule méthode appelée.
 */
export async function readDecisionDocuments(
  ctx: Pick<ProjectContext, 'method' | 'items'>,
  views: readonly ExpectedObligationView[] | undefined,
  target: Pick<DecisionRequestTarget, 'phaseKey' | 'at'>,
  roleLabel: (key: string) => string,
): Promise<ReadDocument[]> {
  const model = interpretMethod(ctx.method.definition);
  const rows = statusesAt(expectedDocumentRows(model, ctx.items, views, target.phaseKey), target.at);
  const itemOf = (id: string | undefined): Item | undefined => (id ? ctx.items.find((i) => i.id === id && !i.deletedAt) : undefined);
  const out: ReadDocument[] = [];
  for (const s of rows) {
    const label = s.obligation.deliverable.label;
    const evidence = evidenceWords(s, roleLabel);
    // Même porteur que l'écran « Documents à fournir » : celui qui fournit, sinon un porteur « fait », sinon un porteur en cours.
    const d = s.obligation.deliverable;
    const carrier = itemOf(s.providedIds[0] ?? s.openCarrierIds.find((id) => { const i = itemOf(id); return !!i && providesDeliverable(ctx.method.definition, d, i); }) ?? s.openCarrierIds[0]);
    if (!carrier) {
      out.push({ label, evidence, carrier: null, itemId: null });
      continue;
    }
    // Élément d'une sorte sans fichier géré : rien à lire, il est cité sans version (jamais déclaré illisible).
    const managed = ctx.method.definition.objectTypes.find((t) => t.key === carrier.typeKey)?.traits.includes('document') ?? false;
    if (!managed) {
      out.push({ label, evidence, carrier: { ref: carrier.ref, currentVersion: null, validatedVersion: null, managed: false }, itemId: carrier.id });
      continue;
    }
    try {
      const detail = await call('documents.get', { documentId: carrier.id });
      out.push({ label, evidence, carrier: { ref: carrier.ref, currentVersion: detail.currentVersion, validatedVersion: detail.lastValidatedVersion }, itemId: carrier.id });
    } catch {
      // Lecture refusée ou en échec : jamais nommé.
      out.push({ label, evidence, carrier: null, itemId: null, unreadable: true });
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
  const attachable = documents.filter((d) => d.itemId && d.carrier && d.carrier.currentVersion !== null);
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
        <div className="comm-preview" data-decision-request="preview" aria-label="Aperçu de la demande de décision" style={{ userSelect: 'text' }}>
          <p className="comm-subject">Objet : {rendered.subject}</p>
          <pre>{format === 'teams' ? rendered.text : rendered.body}</pre>
        </div>
      )}
      {attachable.length > 0 && (
        <div className="small" data-decision-request="attach">
          <p>
            Pour joindre la version à transmettre, ouvrez le document puis utilisez « Exporter une copie (.docx)… » sur la ligne de cette version.
          </p>
          <ul>
            {attachable.map((d) => (
              <li key={d.itemId}>
                <button type="button" className="link-button" onClick={() => onOpenDocument(d.itemId!)} aria-label={`Ouvrir le document ${d.carrier!.ref} « ${d.label} »`}>
                  Ouvrir le document
                </button>{' '}
                {d.carrier!.ref} « {d.label} » — version {d.carrier!.currentVersion}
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
  onClose,
}: {
  ctx: ProjectContext;
  target: DecisionRequestTarget;
  views: readonly ExpectedObligationView[] | undefined;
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
  const docs = useQuery(() => readDecisionDocuments(ctx, views, target, roleLabel), [itemsKey, ctx.project.rev, viewsKey]);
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
