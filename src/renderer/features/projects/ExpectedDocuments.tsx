/**
 * « Documents à fournir » d'une étape, ou de la fin du projet (SM-17, UC-20, UC-22, §17 ; D-139 Q-FOURNI, ARB-R-05). Calculé à la lecture
 * depuis la méthode du projet et les éléments que le compte lit : rien n'est stocké, rien n'est créé d'office ; « Créer ce document »
 * crée l'élément qui le porte. Un document est « fourni » quand un élément qui le porte est dans un état de catégorie « fait » :
 * « Abandonné », « Annulé », la coche du tableau et l'archivage d'une carte ne comptent jamais (ARB-I-09). Quand la méthode exige
 * davantage (mandat D-288, L2.4 : pièce, version identifiée, visas nominatifs), la ligne dit ce qui manque et où le fournir, par la
 * même règle que le passage (`carrierEvidence`), sur les faits que le compte lit.
 */
import { useState } from 'react';
import { interpretMethod } from '../../../core/domain/method-reader';
import type { Item } from '../../../core/contracts/entities';
import type { ExpectedObligationView } from '../../../core/contracts/entities';
import type { MethodModel } from '../../../core/domain/method-reader';
import {
  becameRequiredText,
  deliverableObligationsFromViews,
  deliverableStatuses,
  EVIDENCE_LABELS,
  evidenceFactsOf,
  evidenceOf,
  needsDocumentFacts,
  needsVisaFacts,
  VISA_TARGET_LABELS,
  type DeliverableStatus,
  type DocumentEvidenceFacts,
  type EvidenceGapKind,
  type EvidenceSources,
} from '../../../core/domain/obligations';
import { projectWritable } from '../../../core/domain/project-writable';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner } from '../../components/ui';
import { useToast } from '../../components/toast';
import type { ProjectContext } from '../types';

const OBLIGATION_LABELS = { required: 'Obligatoire', optional: 'Facultatif' } as const;

/**
 * Documents attendus à montrer pour une étape. Avec la vue du noyau (`phases.overview.expected`, SM-26) : l'obligation EFFECTIVE, celle que lit le passage
 * d'étape (règles de la méthode, éléments tranchés au changement de version). Sans elle (réponse d'une version plus ancienne) : la méthode seule.
 */
export function expectedDocumentRows(model: MethodModel, items: readonly Item[], views: readonly ExpectedObligationView[] | undefined, phaseKey: string | null, sources?: EvidenceSources): DeliverableStatus[] {
  const statuses = deliverableStatuses(model, items, undefined, views ? deliverableObligationsFromViews(model, views) : undefined, sources);
  return statuses.filter((s) => s.obligation.deliverable.phase === phaseKey);
}

/**
 * Où fournir ce qui manque (mandat D-288, L2.4-h) : une phrase par sorte de manque, dans l'ordre du geste. La fiche du document porte
 * ses versions et l'encart « Visas » ; les rôles se nomment dans « Rôles du projet » de cet onglet.
 */
const WHERE: Record<EvidenceGapKind, string> = {
  unreadable: 'demandez à une personne qui lit ce document de vérifier la pièce',
  file: 'déposez le fichier dans la fiche du document',
  state: 'passez le document à un état « fait » depuis sa fiche',
  validation: 'repassez le document à un état « fait » après le dépôt du fichier',
  review: 'examinez la dernière version puis validez-la depuis la fiche du document',
  role: 'nommez la personne dans « Rôles du projet »',
  visa: 'ouvrez un circuit de visa sur cette version dans la fiche du document (encart « Visas »)',
};
export function whereToProvide(kinds: readonly EvidenceGapKind[]): string {
  return [...new Set(kinds)].map((k) => WHERE[k]).join(' ; ');
}

/** Niveau de preuve exigé, en toutes lettres (« Visas nominatifs (Sponsor) sur la version courante »). */
export function evidenceWords(s: DeliverableStatus, roleLabel: (key: string) => string): string {
  const e = evidenceOf(s.obligation.deliverable);
  if (e.level !== 'visa') return EVIDENCE_LABELS[e.level];
  return `${EVIDENCE_LABELS.visa} (${e.visaRoles.map(roleLabel).join(', ')}) ${VISA_TARGET_LABELS[e.visaOf]}`;
}

/** « Obligatoire » ou « Facultatif » selon l'obligation effective, jamais la valeur de la méthode seule. */
export const obligationWord = (required: boolean): string => OBLIGATION_LABELS[required ? 'required' : 'optional'];

/** Où ce document est contrôlé, en toutes lettres. */
function whereChecked(s: DeliverableStatus, pointLabel: (id: string) => string): string {
  const c = s.obligation.checkpoint;
  switch (c.kind) {
    case 'point':
      return `demandé pour « ${pointLabel(c.pointId!)} »`;
    case 'exit':
      return 'contrôlé à la sortie de l’étape';
    case 'closure':
      return 'contrôlé à la clôture du projet';
    case 'reminder':
      return 'cette étape n’a pas de point de validation : un rappel, rien n’empêche le passage';
  }
}

export function ExpectedDocuments({ ctx, phaseKey }: { ctx: ProjectContext; phaseKey: string | null }) {
  const toast = useToast();
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const model = interpretMethod(ctx.method.definition);
  // L'obligation effective vient du noyau : l'écran et le passage d'étape disent la même chose (D4 de SM-22).
  const overview = useQuery(() => call('phases.overview', { projectId: ctx.project.id }), [ctx.project.id, ctx.project.rev], (n) => n.some((x) => x.projectId === ctx.project.id));
  const views = overview.data?.expected?.documents;
  // Preuve exigée au jalon (mandat D-288, L2.4-h) : faits lus par l'API sous les droits du compte (fiche du document, circuits de
  // visa), seulement pour un document qui exige plus qu'une déclaration ; une pièce que le compte ne lit pas reste « non vérifiable ».
  const wanted = model.deliverables.filter((d) => d.phase === phaseKey && needsDocumentFacts(d));
  const carriers = ctx.items.filter((i) => !i.deletedAt && wanted.some((d) => d.id === i.methodElement && d.typeKey === i.typeKey));
  const factsKey = carriers.map((i) => `${i.id}:${i.rev}`).join(',');
  const facts = useQuery(
    async () => {
      const out = new Map<string, DocumentEvidenceFacts>();
      for (const i of carriers) {
        const visas = wanted.some((d) => d.id === i.methodElement && needsVisaFacts(d));
        try {
          const detail = await call('documents.get', { documentId: i.id });
          let circuits: Awaited<ReturnType<typeof readCircuits>> | undefined;
          if (visas) circuits = await readCircuits(i.id);
          out.set(i.id, evidenceFactsOf(detail, circuits));
        } catch {
          // Pièce illisible pour ce compte (ou pas encore de fichier géré) : aucun fait, la preuve n'est pas faite.
        }
      }
      return out;
    },
    [factsKey, ctx.project.rev],
    (n) => n.some((x) => x.projectId === ctx.project.id),
  );
  const roles = overview.data?.roles ?? [];
  const sources: EvidenceSources | undefined = wanted.length > 0 && facts.data
    ? {
        documents: facts.data,
        role: (key) => {
          const r = roles.find((x) => x.key === key);
          return { key, label: r?.label ?? roleLabel(key), person: r?.person ?? null, accountId: r?.accountId ?? null };
        },
      }
    : undefined;
  const checking = wanted.length > 0 && !facts.data;
  const rows = overview.loading && !overview.data ? [] : expectedDocumentRows(model, ctx.items, views, phaseKey, sources);
  if (rows.length === 0) return null;
  const pointLabel = (id: string) => model.phases.flatMap((p) => p.points).find((p) => p.id === id)?.label ?? 'point de validation';
  function roleLabel(key: string): string {
    return (ctx.method.definition.projectRoles ?? []).find((r) => r.key === key)?.label ?? key;
  }
  const itemOf = (id: string) => ctx.items.find((i) => i.id === id);
  const writable = projectWritable(ctx.project);

  const create = async (s: DeliverableStatus) => {
    const d = s.obligation.deliverable;
    setBusy(d.id);
    setError(null);
    try {
      const item = await call('items.create', { projectId: ctx.project.id, typeKey: d.typeKey, title: d.label, methodElement: d.id });
      toast.success(`Document « ${d.label} » créé`);
      ctx.openItem(item.id);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-label={phaseKey === null ? 'Documents à fournir à la fin du projet' : 'Documents à fournir'} data-expected-documents>
      <h3>{phaseKey === null ? 'Documents à fournir à la fin du projet' : 'Documents à fournir'}</h3>
      <ErrorBanner error={error} />
      <ul className="cockpit-list">
        {rows.map((s) => {
          const d = s.obligation.deliverable;
          // Un porteur « Abandonné » ou « Annulé » ne fournira jamais le document : il n'est pas montré comme en cours, et le document peut être recréé.
          const carrier = itemOf(s.providedIds[0] ?? s.openCarrierIds[0] ?? '');
          const level = s.evidence.level;
          const gaps = s.evidence.gaps;
          return (
            <li key={d.id} className="cockpit-entry" data-expected-document={s.provided ? 'provided' : 'missing'} data-evidence-level={level}>
              <span>
                <strong>{d.label}</strong>{' '}
                <Badge tone={s.obligation.required ? 'warning' : 'neutral'}>{obligationWord(s.obligation.required)}</Badge>
                {s.obligation.rule?.since && becameRequiredText({ required: s.obligation.required, becameRequiredOn: s.obligation.rule.since }, 'devenu') ? (
                  <span className="small muted"> — {becameRequiredText({ required: s.obligation.required, becameRequiredOn: s.obligation.rule.since }, 'devenu')}</span>
                ) : null}
                {s.obligation.categoryLabel ? <span className="small muted"> — {s.obligation.categoryLabel}</span> : null}
                <span className="small muted"> — {whereChecked(s, pointLabel)}</span>
                {level !== 'state' ? <span className="small muted" data-evidence-required> — preuve exigée : {evidenceWords(s, roleLabel)}</span> : null}
              </span>{' '}
              {s.provided ? (
                <span className="small">
                  Fourni
                  {s.evidence.proof?.version != null ? ` (version ${s.evidence.proof.version})` : ''}
                  {carrier ? (
                    <>
                      {' '}
                      :{' '}
                      <button type="button" className="link-button" onClick={() => ctx.openItem(carrier.id)}>
                        {carrier.ref} {carrier.title}
                      </button>
                    </>
                  ) : null}
                </span>
              ) : carrier && level !== 'state' ? (
                <span className="small" data-evidence-gaps>
                  {checking ? (
                    'À fournir : vérification de la pièce en cours…'
                  ) : (
                    <>
                      À fournir : {gaps.map((g) => g.text).join(' ; ') || 'preuve non faite'}. Où : {whereToProvide(gaps.map((g) => g.kind))} —{' '}
                    </>
                  )}
                  <button type="button" className="link-button" onClick={() => ctx.openItem(carrier.id)}>
                    {carrier.ref} {carrier.title}
                  </button>
                </span>
              ) : carrier ? (
                <span className="small">
                  À fournir : un élément existe, pas encore réussi —{' '}
                  <button type="button" className="link-button" onClick={() => ctx.openItem(carrier.id)}>
                    {carrier.ref} {carrier.title}
                  </button>
                </span>
              ) : (
                <>
                  <span className="small">À fournir </span>
                  {writable && (
                    <Button size="sm" disabled={busy === d.id} onClick={() => void create(s)}>
                      Créer ce document
                    </Button>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Circuits de visa d'un document, lus sous les droits du compte ; refus : aucun circuit lu (la preuve des visas n'est pas faite). */
async function readCircuits(documentId: string) {
  try {
    return (await call('docReview.list', { documentId })).circuits;
  } catch {
    return undefined;
  }
}
