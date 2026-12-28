/**
 * « Réunions à tenir » d'une étape, ou de la fin du projet (SM-20, UC-20, UC-22, §7 ; D-139 Q-FOURNI, ARB-I-09, ARB-R-05). Calculé à la
 * lecture depuis la méthode du projet et ses éléments : rien n'est stocké. La méthode crée d'office celles qu'elle choisit, avec une date proposée
 * que l'écran rappelle tant que personne ne l'a changée (D-768) ; « Planifier cette
 * réunion » crée l'élément qui la porte. Une réunion est « tenue » quand un élément qui la porte est dans un état de catégorie « fait » :
 * une réunion annulée, la coche du tableau et l'archivage d'une carte ne comptent jamais.
 */
import { useState } from 'react';
import { findType, typesWithTrait } from '../../../core/domain/method-model';
import { interpretMethod } from '../../../core/domain/method-reader';
import type { ExpectedObligationView, Item } from '../../../core/contracts/entities';
import type { MethodModel } from '../../../core/domain/method-reader';
import { becameRequiredText, meetingObligationsFromViews, meetingStatuses, type MeetingStatus } from '../../../core/domain/obligations';
import { projectWritable } from '../../../core/domain/project-writable';
import { withBatch, call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner } from '../../components/ui';
import { useToast } from '../../components/toast';
import { formatDate } from '../../components/dates';
import type { ProjectContext } from '../types';

const OBLIGATION_LABELS = { required: 'Obligatoire', optional: 'Facultative' } as const;

/** Réunions attendues à montrer pour une étape : l'obligation EFFECTIVE du noyau (SM-26) quand la vue la donne, la méthode seule sinon. */
export function expectedMeetingRows(model: MethodModel, items: readonly Item[], views: readonly ExpectedObligationView[] | undefined, phaseKey: string | null): MeetingStatus[] {
  const statuses = views ? meetingStatuses(model, items, undefined, meetingObligationsFromViews(model, views)) : meetingStatuses(model, items);
  return statuses.filter((s) => s.obligation.meeting.phase === phaseKey);
}

/** « Obligatoire » ou « Facultative » selon l'obligation effective, jamais la valeur de la méthode seule. */
export const meetingObligationWord = (required: boolean): string => OBLIGATION_LABELS[required ? 'required' : 'optional'];

/** Où cette réunion est contrôlée, en toutes lettres. */
function whereChecked(s: MeetingStatus, pointLabel: (id: string) => string): string {
  const c = s.obligation.checkpoint;
  switch (c.kind) {
    case 'point':
      return `demandée pour « ${pointLabel(c.pointId!)} »`;
    case 'exit':
      return 'contrôlée à la sortie de l’étape';
    case 'closure':
      return 'contrôlée à la clôture du projet';
    case 'reminder':
      return 'cette étape n’a pas de point de validation : un rappel, rien n’empêche le passage';
  }
}

export function ExpectedMeetings({ ctx, phaseKey }: { ctx: ProjectContext; phaseKey: string | null }) {
  const toast = useToast();
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [dates, setDates] = useState<Record<string, string>>({});
  const model = interpretMethod(ctx.method.definition);
  const overview = useQuery(() => call('phases.overview', { projectId: ctx.project.id }), [ctx.project.id, ctx.project.rev], (n) => n.some((x) => x.projectId === ctx.project.id));
  const views = overview.data?.expected?.meetings;
  const rows = !overview.data ? [] : expectedMeetingRows(model, ctx.items, views, phaseKey);
  if (rows.length === 0) return null;
  const def = ctx.method.definition;
  const pointLabel = (id: string) => model.phases.flatMap((p) => p.points).find((p) => p.id === id)?.label ?? 'point de validation';
  const roleLabel = (key: string) => (def.projectRoles ?? []).find((r) => r.key === key)?.label;
  const itemOf = (id: string) => ctx.items.find((i) => i.id === id);
  const writable = projectWritable(ctx.project, 'reunions');
  const kind = typesWithTrait(def, 'meeting')[0];
  const dateKey = kind ? findType(def, kind.key)?.roles?.date : undefined;
  /** Date proposée à la création d'office, tant que la réunion la garde. */
  const proposed = (item: Item): string | null => overview.data?.auto?.proposedDates.find((p) => p.itemId === item.id && dateKey !== undefined && item.fields[dateKey] === p.date)?.date ?? null;

  const plan = async (s: MeetingStatus) => {
    const m = s.obligation.meeting;
    if (!kind) return;
    setBusy(m.id);
    setError(null);
    try {
      const date = dates[m.id];
      // Un seul lot (DATA-01, D-351) : la réunion naît avec son type, ou n'est pas créée.
      const item = await withBatch(async (c) => {
        const made = await c('items.create', { projectId: ctx.project.id, typeKey: kind.key, title: m.label, methodElement: m.id, ...(dateKey && date ? { fields: { [dateKey]: date } } : {}) });
        // Le type de réunion cité par la méthode est repris ; sans lui, le type par défaut du module s'applique.
        if (m.meetingType) await c('meetings.setMeetingType', { meetingId: made.id, meetingType: m.meetingType });
        return made;
      });
      toast.success(`Réunion « ${m.label} » planifiée`);
      ctx.openItem(item.id);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(null);
    }
  };

  const title = phaseKey === null ? 'Réunions à tenir à la fin du projet' : 'Réunions à tenir';
  return (
    <section aria-label={title} data-expected-meetings>
      <h3>{title}</h3>
      <ErrorBanner error={error} />
      <ul className="cockpit-list">
        {rows.map((s) => {
          const m = s.obligation.meeting;
          // Une réunion annulée ne sera jamais tenue : elle n'est pas montrée comme en cours, et la réunion peut être planifiée de nouveau.
          const carrier = itemOf(s.heldIds[0] ?? s.openCarrierIds[0] ?? '');
          const roles = (m.roles ?? []).map(roleLabel).filter((x): x is string => !!x);
          return (
            <li key={m.id} className="cockpit-entry" data-expected-meeting={s.held ? 'held' : 'missing'}>
              <span>
                <strong>{m.label}</strong> <Badge tone={s.obligation.required ? 'warning' : 'neutral'}>{meetingObligationWord(s.obligation.required)}</Badge>
                {s.obligation.rule?.since && becameRequiredText({ required: s.obligation.required, becameRequiredOn: s.obligation.rule.since }, 'devenue') ? (
                  <span className="small muted"> — {becameRequiredText({ required: s.obligation.required, becameRequiredOn: s.obligation.rule.since }, 'devenue')}</span>
                ) : null}
                <span className="small muted"> — {whereChecked(s, pointLabel)}</span>
                {m.objective ? <span className="small muted"> — {m.objective}</span> : null}
                {roles.length > 0 ? <span className="small muted"> — rôles attendus : {roles.join(', ')}</span> : null}
              </span>{' '}
              {s.held ? (
                <span className="small">
                  Tenue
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
                  À tenir : une réunion est planifiée, pas encore tenue —{' '}
                  <button type="button" className="link-button" onClick={() => ctx.openItem(carrier.id)}>
                    {carrier.ref} {carrier.title}
                  </button>
                  {proposed(carrier) && <span data-proposed-date> — date proposée par la méthode : {formatDate(proposed(carrier))}, à vérifier</span>}
                </span>
              ) : (
                <>
                  <span className="small">À tenir </span>
                  {writable && kind && (
                    <>
                      {dateKey && (
                        <input
                          type="date"
                          aria-label={`Date de la réunion « ${m.label} »`}
                          value={dates[m.id] ?? ''}
                          onChange={(e) => setDates((d) => ({ ...d, [m.id]: e.target.value }))}
                        />
                      )}{' '}
                      <Button size="sm" disabled={busy === m.id} onClick={() => void plan(s)}>
                        Planifier cette réunion
                      </Button>
                    </>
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
