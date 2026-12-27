/**
 * Réunions passées « À clore » (constat UX-N12 de l'audit du 16/12/2026, D-422) : une réunion dont la date est passée et dont l'état est
 * encore ouvert (catégorie « à faire » ou « en cours ») porte le signal « À clore » dans la liste « Passées », et deux gestes directs :
 * « Marquer tenue » (état « terminé » du workflow) et « Annuler » (état « annulé »), par la transition ordinaire (`items.transition`,
 * mêmes conditions et même historique que depuis la fiche, comme `MarkHeldSuggestion`). Rien n'est changé d'office : seul le clic agit.
 * Plusieurs états cibles, un commentaire exigé ou une transition refusée : le geste ouvre la fiche (« Fiche et statut »).
 * Projet non modifiable (clos, archivé, en lecture seule) : ni signal, ni gestes (rien n'y serait faisable).
 */
import type { MeetingSummary, Participant } from '../../../core/contracts/api/meetings';
import type { StateCategory } from '../../../core/contracts/method';
import { findState, findWorkflow } from '../../../core/domain/method-model';
import { isDirectTransition } from '../../../core/domain/workflow';
import { call } from '../../api/client';
import { useState } from 'react';
import { plural } from '../../components/text';
import { markAllPresent } from './common';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { useRunner } from '../../components/use-runner';
import './past-meeting-close.css';

/** Vrai si la réunion est passée (date avant aujourd'hui) et encore ouverte : à marquer tenue ou annulée. */
export function meetingToClose(m: Pick<MeetingSummary, 'date' | 'category'>, today: string): boolean {
  return !!m.date && m.date < today && (m.category === 'todo' || m.category === 'active');
}

/** Gestes « Marquer tenue » / « Annuler » d'une réunion passée encore ouverte ; rendus sous sa ligne. */
export function PastMeetingClose({ m, ctx, writable }: { m: MeetingSummary; ctx: ProjectContext; writable: boolean }) {
  const item = m.item;
  const workflow = findWorkflow(ctx.method.definition, item.typeKey);
  const options = useQuery(() => (workflow && writable ? call('items.availableTransitions', { id: item.id }) : Promise.resolve([])), [item.id, item.rev, writable]);
  const { run, error, busy } = useRunner();
  // UX-03 (D-642) : refus parce que des présences manquent : la réponse courante, « tous présents », est proposée à côté.
  const [unknown, setUnknown] = useState<Participant[]>([]);
  const [target, setTarget] = useState('');
  const readUnknown = (to: string) =>
    call('meetings.get', { meetingId: item.id }).then(
      (d) => {
        setUnknown(d.participants.filter((p) => p.attendance === 'unknown'));
        setTarget(to);
      },
      () => setUnknown([]),
    );
  const closeWithAll = () =>
    run(async () => {
      // Relues à l'instant : une absence notée entre-temps ne devient jamais « présent ».
      const noted = await markAllPresent((await call('meetings.get', { meetingId: item.id })).participants);
      const { meeting } = await call('meetings.get', { meetingId: item.id });
      await call('items.transition', { id: item.id, rev: meeting.rev, to: target });
      setUnknown([]);
      return noted;
    }, (noted) => `${item.ref} : réunion tenue, ${plural(noted, 'présence notée', 'présences notées')}`);
  const gesture = (category: StateCategory, label: string, done: string) => {
    const targets = (options.data ?? []).filter((o) => workflow && findState(workflow, o.to)?.category === category);
    if (targets.length === 0) return null;
    const direct = targets.length === 1 && isDirectTransition(targets[0]!) ? targets[0]! : null;
    return (
      <Button
        size="sm"
        variant={category === 'done' ? 'secondary' : 'ghost'}
        disabled={busy}
        title={direct ? undefined : 'Ce changement demande une information ou une vérification : il se fait dans « Fiche et statut ».'}
        onClick={() =>
          direct ? void run(() => call('items.transition', { id: item.id, rev: item.rev, to: direct.to }), `${item.ref} : ${done}`, (e) => void (e.code === 'TRANSITION_BLOCKED' && category === 'done' && readUnknown(direct.to))) : ctx.openItem(item.id)
        }
      >
        {label}
        <span className="sr-only">{` ${item.ref}`}</span>
      </Button>
    );
  };
  const held = gesture('done', 'Marquer tenue', 'réunion tenue');
  const cancel = gesture('cancelled', 'Annuler', 'réunion annulée');
  if (!writable) return null;
  return (
    <div className="meetings-to-close" data-testid="meeting-to-close" data-meeting-ref={item.ref}>
      <span className="meetings-to-close-badge" title="La date est passée : marquez la réunion tenue ou annulez-la.">
        À clore
      </span>
      <span className="sr-only">Date passée, réunion encore « {(workflow && findState(workflow, item.state)?.label) ?? item.state} ».</span>
      {held}
      {cancel}
      <ErrorBanner error={error} />
      {unknown.length > 0 && (
        <Button size="sm" disabled={busy} onClick={() => void closeWithAll()} data-all-present>
          {unknown.length === 1 ? 'Noter la personne présente et marquer tenue' : 'Noter tout le monde présent et marquer tenue'}
        </Button>
      )}
    </div>
  );
}
