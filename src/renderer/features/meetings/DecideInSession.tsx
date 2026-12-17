/**
 * « Enregistrer la décision prise en séance » (constat FUN-N20 de l'audit du 16/12/2026, D-398). Depuis un point de l'ordre du jour
 * qui traite une décision déjà inscrite (élément de trait `decision` encore ouvert), la personne enregistre que la décision a été prise
 * pendant la réunion : date de la décision (préremplie avec le jour de la réunion, rôle « date » du type quand la méthode en a un),
 * passage à l'état « terminé » du workflow par la transition ordinaire de la méthode (`items.transition` : mêmes conditions, même
 * historique ; aucune nouvelle version de méthode), puis lien « décision prise en réunion » (`decided_in`, décision → réunion), celui
 * que pose déjà l'acceptation d'une proposition et que lit le registre unique des décisions (D-317). Le brouillon du compte rendu la
 * reprend dans « Décisions et actions validées » (`decidedHere` du noyau). Rien n'est fait sans le clic de la personne.
 */
import { useState } from 'react';
import type { AgendaPoint } from '../../../core/contracts/api/meetings';
import type { Item } from '../../../core/contracts/entities';
import { findState, findType, findWorkflow, roleField } from '../../../core/domain/method-model';
import { DECIDED_IN } from '../../../core/raid/decisions';
import { toIsoDate } from '../../../core/domain/dates';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import type { ProjectContext } from '../types';
import { useRunner } from './common';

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
  if (here)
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
  const [comment, setComment] = useState('');
  const { run, error, busy } = useRunner();
  const chosen = targets.find((t) => t.to === to) ?? targets[0];
  const save = async () => {
    if (!chosen) return;
    const ok = await run(async () => {
      let item = decision;
      // 1. Date de la décision (rôle « date » du type), si elle change.
      if (dateField && date && item.fields[dateField.key] !== date) item = await call('items.update', { id: item.id, rev: item.rev, fields: { [dateField.key]: date } });
      // 2. Passage à l'état « terminé » par la transition ordinaire (conditions de la méthode relues après la date).
      const now = await call('items.availableTransitions', { id: item.id });
      const option = now.find((o) => o.to === chosen.to);
      if (!option?.allowed) throw new Error(option?.reasons.join(' ') || 'Ce changement d’état n’est pas permis pour l’instant.');
      item = await call('items.transition', { id: item.id, rev: item.rev, to: chosen.to, ...(comment.trim() ? { comment: comment.trim() } : {}) });
      // 3. Réunion mémorisée : lien « décision prise en réunion », lu par le registre des décisions et le compte rendu.
      await call('links.create', { projectId: ctx.project.id, fromId: item.id, toId: meetingId, kind: DECIDED_IN });
      return item;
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
          <Button variant="primary" disabled={busy || !chosen || (commentRequired && !comment.trim())} onClick={() => void save()}>
            Enregistrer la décision prise en séance
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Annuler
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
      {commentRequired && (
        <FormField label="Commentaire (exigé par la méthode)" htmlFor="decide-session-comment">
          <textarea id="decide-session-comment" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} />
        </FormField>
      )}
      {chosen && !chosen.allowed && chosen.reasons.length > 0 && <p className="small">{chosen.reasons.join(' ')}</p>}
      <ErrorBanner error={error} />
    </Modal>
  );
}
