/**
 * « Documents à fournir » d'une étape, ou de la fin du projet (SM-17, UC-20, UC-22, §17 ; D-139 Q-FOURNI, ARB-R-05). Calculé à la lecture
 * depuis la méthode du projet et les éléments que le compte lit : rien n'est stocké, rien n'est créé d'office ; « Créer ce document »
 * crée l'élément qui le porte. Un document est « fourni » quand un élément qui le porte est dans un état de catégorie « fait » :
 * « Abandonné », « Annulé », la coche du tableau et l'archivage d'une carte ne comptent jamais (ARB-I-09).
 */
import { useState } from 'react';
import { interpretMethod } from '../../../core/domain/method-reader';
import type { Item } from '../../../core/contracts/entities';
import type { ExpectedObligationView } from '../../../core/contracts/entities';
import type { MethodModel } from '../../../core/domain/method-reader';
import { becameRequiredText, deliverableObligationsFromViews, deliverableStatuses, type DeliverableStatus } from '../../../core/domain/obligations';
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
export function expectedDocumentRows(model: MethodModel, items: readonly Item[], views: readonly ExpectedObligationView[] | undefined, phaseKey: string | null): DeliverableStatus[] {
  const statuses = views ? deliverableStatuses(model, items, undefined, deliverableObligationsFromViews(model, views)) : deliverableStatuses(model, items);
  return statuses.filter((s) => s.obligation.deliverable.phase === phaseKey);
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
  const rows = overview.loading && !overview.data ? [] : expectedDocumentRows(model, ctx.items, views, phaseKey);
  if (rows.length === 0) return null;
  const pointLabel = (id: string) => model.phases.flatMap((p) => p.points).find((p) => p.id === id)?.label ?? 'point de validation';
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
          return (
            <li key={d.id} className="cockpit-entry" data-expected-document={s.provided ? 'provided' : 'missing'}>
              <span>
                <strong>{d.label}</strong>{' '}
                <Badge tone={s.obligation.required ? 'warning' : 'neutral'}>{obligationWord(s.obligation.required)}</Badge>
                {s.obligation.rule?.since && becameRequiredText({ required: s.obligation.required, becameRequiredOn: s.obligation.rule.since }, 'devenu') ? (
                  <span className="small muted"> — {becameRequiredText({ required: s.obligation.required, becameRequiredOn: s.obligation.rule.since }, 'devenu')}</span>
                ) : null}
                {s.obligation.categoryLabel ? <span className="small muted"> — {s.obligation.categoryLabel}</span> : null}
                <span className="small muted"> — {whereChecked(s, pointLabel)}</span>
              </span>{' '}
              {s.provided ? (
                <span className="small">
                  Fourni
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
