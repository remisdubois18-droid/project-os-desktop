/**
 * « Enregistrer la décision prise en séance » (constat FUN-N20 de l'audit du 16/12/2026, D-422). Depuis un point de l'ordre du jour
 * qui traite une décision déjà inscrite (élément de trait `decision` encore ouvert), la personne enregistre que la décision a été prise
 * pendant la réunion : date de la décision (préremplie avec le jour de la réunion, rôle « date » du type quand la méthode en a un),
 * passage à l'état « terminé » du workflow par la transition ordinaire de la méthode (`items.transition` : mêmes conditions, même
 * historique ; aucune nouvelle version de méthode), puis lien « décision prise en réunion » (`decided_in`, décision → réunion), celui
 * que pose déjà l'acceptation d'une proposition et que lit le registre unique des décisions (D-317). Le brouillon du compte rendu la
 * reprend dans « Décisions et actions validées » (`decidedHere` du noyau). Rien n'est fait sans le clic de la personne. Les écritures
 * (date, champs exigés comme « Décideur », état, lien) forment un seul lot : un refus n'en laisse aucune (`decide-in-session.ts`).
 */
import { changeField } from '../../../core/domain/field-rules';
import { useState } from 'react';
import type { AgendaPoint } from '../../../core/contracts/api/meetings';
import type { FieldValue, FieldValues, Item } from '../../../core/contracts/entities';
import { isEmpty } from '../../../core/domain/fields';
import { findState, findType, findWorkflow, roleField } from '../../../core/domain/method-model';
import { futureDecisionWarning } from '../../../core/decisions/future-date';
import { DECIDED_IN } from '../../../core/raid/decisions';
import { toIsoDate } from '../../../core/domain/dates';
import { atomicWhy, call, notSavedSentence, withBatch } from '../../api/client';
import { FieldInput } from '../../components/FieldInput';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import type { ProjectContext } from '../types';
import { fieldsToAsk, recordDecisionInSession, remainingReasons } from './decide-in-session';
import { useRunner } from '../../components/use-runner';

/** Décision ouverte traitée par le point : élément de trait `decision` dont l'état n'est ni terminé ni annulé ; sinon `null`. */
export function pendingDecisionOf(ctx: Pick<ProjectContext, 'method' | 'items'>, point: Pick<AgendaPoint, 'itemId'>): Item | null {
  const item = point.itemId ? ctx.items.find((i) => i.id === point.itemId && !i.deletedAt) : undefined;
  if (!item) return null;
  const def = ctx.method.definition;
  if (!findType(def, item.typeKey)?.traits.includes('decision')) return null;
  const category = item.state ? findState(findWorkflow(def, item.typeKey), item.state)?.category : null;
  return category === 'done' || category === 'cancelled' ? null : item;
}

/** Décision du point déjà enregistrée prise dans cette réunion (lien `decided_in` vers elle). */
function useDecidedHere(projectId: string, itemId: string | null, meetingId: string) {
  return useQuery(
    () => (itemId ? call('links.list', { projectId, itemId, kind: DECIDED_IN }) : Promise.resolve([])),
    [projectId, itemId, meetingId],
  );
}

export function DecideInSession({ point, ctx, meetingDate, editable }: { point: AgendaPoint; ctx: ProjectContext; meetingDate: string | null; editable: boolean }) {
  const linked = point.itemId ? ctx.items.find((i) => i.id === point.itemId) : undefined;
  const isDecision = !!linked && !!findType(ctx.method.definition, linked.typeKey)?.traits.includes('decision');
  const links = useDecidedHere(ctx.project.id, isDecision ? point.itemId : null, point.meetingId);
  const [open, setOpen] = useState(false);
  if (!isDecision || !linked) return null;
  const here = (links.data ?? []).some((l) => l.fromId === linked.id && l.toId === point.meetingId);
  const pending = pendingDecisionOf(ctx, point);
  const category = linked.state ? findState(findWorkflow(ctx.method.definition, linked.typeKey), linked.state)?.category : null;
  // Enregistrée seulement si la décision est terminée et liée à cette réunion (un lien seul, décision rouverte, ne suffit pas).
  if (here && category === 'done')
    return (
      <span className="small" data-decided-here={linked.ref}>
        Décision {linked.ref} enregistrée prise en séance.
      </span>
    );
  if (!pending || !editable) return null;
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)} data-decide-in-session={linked.ref}>
        Enregistrer la décision prise en séance
        <span className="sr-only">{` (${linked.ref})`}</span>
      </Button>
      {open && <DecideDialog decision={pending} meetingId={point.meetingId} ctx={ctx} meetingDate={meetingDate} onClose={() => setOpen(false)} onDone={() => { setOpen(false); links.reload(); }} />}
    </>
  );
}

function DecideDialog({ decision, meetingId, ctx, meetingDate, onClose, onDone }: { decision: Item; meetingId: string; ctx: ProjectContext; meetingDate: string | null; onClose: () => void; onDone: () => void }) {
  const def = ctx.method.definition;
  const workflow = findWorkflow(def, decision.typeKey);
  const dateField = roleField(findType(def, decision.typeKey), 'date');
  const options = useQuery(() => call('items.availableTransitions', { id: decision.id }), [decision.id, decision.rev]);
  const targets = (options.data ?? []).filter((o) => workflow && findState(workflow, o.to)?.category === 'done');
  const [to, setTo] = useState<string>('');
  const [date, setDate] = useState(meetingDate ?? toIsoDate(new Date()));
  const [extra, setExtra] = useState<Record<string, FieldValue>>({});
  const [comment, setComment] = useState('');
  const { run, error, busy } = useRunner();
  const chosen = targets.find((t) => t.to === to) ?? targets[0];
  const typeFields = findType(def, decision.typeKey)?.fields ?? [];
  const asked = chosen ? fieldsToAsk(def, decision, chosen.to, dateField?.key, extra, chosen.unmet) : [];
  const values: FieldValues = { ...(dateField && date ? { [dateField.key]: date } : {}), ...Object.fromEntries(asked.filter((f) => !isEmpty(extra[f.key])).map((f) => [f.key, extra[f.key] ?? null])) };
  const remaining = chosen ? remainingReasons(def, decision, chosen.to, values, chosen.unmet) : [];
  // Refus que le dialogue ne peut pas lever (autre condition que les champs demandés) : la fiche est proposée.
  const blocked = chosen ? remainingReasons(def, decision, chosen.to, { ...values, ...Object.fromEntries(asked.map((f) => [f.key, isEmpty(values[f.key]) ? '…' : values[f.key] ?? null])) }, chosen.unmet) : [];
  const later = futureDecisionWarning(def, { typeKey: decision.typeKey, fields: values }, toIsoDate(new Date()));
  const save = async () => {
    if (!chosen) return;
    const ok = await run(async () => {
      try {
        // Un seul lot (DATA-01, D-314) : date et champs demandés, changement d'état et lien enregistrés ensemble ou pas du tout.
        return await withBatch((c) => recordDecisionInSession(c, { projectId: ctx.project.id, decision, meetingId, to: chosen.to, values, comment }));
      } catch (e) {
        throw new Error(notSavedSentence(atomicWhy(e)));
      }
    }, `${decision.ref} : décision prise en séance`);
    if (ok) onDone();
  };
  const commentRequired = !!chosen?.commentRequired;
  return (
    <Modal
      title="Enregistrer la décision prise en séance"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" disabled={busy || !chosen || remaining.length > 0 || (commentRequired && !comment.trim())} onClick={() => void save()}>
            Enregistrer la décision prise en séance
          </Button>
        </>
      }
    >
      <p>
        <span className="ref">{decision.ref}</span> {decision.title}
      </p>
      <p className="muted small">
        La décision passe à l’état choisi, la réunion est notée comme lieu de la décision (registre des décisions) et le compte rendu la
        reprend dans « Décisions et actions validées ».
      </p>
      {options.data && targets.length === 0 && (
        <p role="status">
          La méthode ne prévoit pas de passage direct de cette décision à un état « prise ». Changez son état dans sa fiche.{' '}
          <Button size="sm" onClick={() => ctx.openItem(decision.id)}>
            Ouvrir {decision.ref}
          </Button>
        </p>
      )}
      {targets.length > 1 && (
        <FormField label="État de la décision" htmlFor="decide-session-state">
          <select id="decide-session-state" value={chosen?.to ?? ''} onChange={(e) => setTo(e.target.value)}>
            {targets.map((t) => (
              <option key={t.to} value={t.to}>
                {findState(workflow!, t.to)?.label ?? t.label}
              </option>
            ))}
          </select>
        </FormField>
      )}
      {targets.length === 1 && chosen && <p className="small">Nouvel état : « {findState(workflow!, chosen.to)?.label ?? chosen.label} ».</p>}
      {dateField && (
        <FormField label={dateField.label} htmlFor="decide-session-date">
          <input id="decide-session-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} data-autofocus />
        </FormField>
      )}
      {later && (
        <p className="banner banner-warning small" role="status">
          {later}
        </p>
      )}
      {asked.map((f) => (
        <FormField key={f.key} label={`${f.label} (exigé par la méthode)`} htmlFor={`decide-session-${f.key}`}>
          <FieldInput def={f} id={`decide-session-${f.key}`} value={extra[f.key]} siblings={{ ...decision.fields, ...extra }} onChange={(v) => setExtra(changeField(typeFields, extra, f.key, v))} />
        </FormField>
      ))}
      {commentRequired && (
        <FormField label="Commentaire (exigé par la méthode)" htmlFor="decide-session-comment">
          <textarea id="decide-session-comment" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} />
        </FormField>
      )}
      {chosen && blocked.length > 0 && (
        <p className="small" data-decide-blocked>
          {blocked.join(' ')}{' '}
          <Button size="sm" onClick={() => ctx.openItem(decision.id)}>
            Ouvrir {decision.ref}
          </Button>
        </p>
      )}
      <ErrorBanner error={error} />
    </Modal>
  );
}
