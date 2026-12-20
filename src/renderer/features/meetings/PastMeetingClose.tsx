/**
 * Réunions passées « À clore » (constat UX-N12 de l'audit du 16/12/2026, D-422) : une réunion dont la date est passée et dont l'état est
 * encore ouvert (catégorie « à faire » ou « en cours ») porte le signal « À clore » dans la liste « Passées », et deux gestes directs :
 * « Marquer tenue » (état « terminé » du workflow) et « Annuler » (état « annulé »), par la transition ordinaire (`items.transition`,
 * mêmes conditions et même historique que depuis la fiche, comme `MarkHeldSuggestion`). Rien n'est changé d'office : seul le clic agit.
 * Plusieurs états cibles, un commentaire exigé ou une transition refusée : le geste ouvre la fiche (« Fiche et statut »).
 * Projet non modifiable (clos, archivé, en lecture seule) : ni signal, ni gestes (rien n'y serait faisable).
 *
 * Audit du 18/12/2026, chantier D4 (PAR-05, REG-09) : les mêmes gestes sont offerts dans l'en-tête de la réunion ouverte dès le jour
 * de la réunion (« Clore la réunion », « Annuler la réunion », `MeetingCloseGestures`) ; aucun n'est bleu (D-434 : le bouton bleu de la
 * page Réunions est « Planifier une réunion ») ; la ligne « À clore » ne répète plus l'état « Planifiée » (pastille et phrase retirées).
 */
import type { MeetingSummary } from '../../../core/contracts/api/meetings';
import type { Item } from '../../../core/contracts/entities';
import type { StateCategory } from '../../../core/contracts/method';
import { findState, findWorkflow } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { useRunner } from './common';
import './past-meeting-close.css';

/** Vrai si la réunion est passée (date avant aujourd'hui) et encore ouverte : à marquer tenue ou annulée. */
export function meetingToClose(m: Pick<MeetingSummary, 'date' | 'category'>, today: string): boolean {
  return !!m.date && m.date < today && (m.category === 'todo' || m.category === 'active');
}

/**
 * D4 (PAR-05) : réunion qui peut être close depuis son en-tête — datée d'aujourd'hui ou d'avant, et encore ouverte. Une réunion sans date
 * ou à venir garde « Fiche et statut » (et la suggestion après publication du compte rendu, D-386).
 */
export function meetingClosableToday(m: { date: string | null; category: StateCategory | null }, today: string): boolean {
  return !!m.date && m.date <= today && (m.category === 'todo' || m.category === 'active');
}

/** Libellés des deux gestes : forme courte sous la ligne de la liste, forme longue dans l'en-tête de la réunion. */
const LABELS = {
  row: { done: 'Marquer tenue', cancelled: 'Annuler' },
  header: { done: 'Clore la réunion', cancelled: 'Annuler la réunion' },
} as const;

/**
 * Les deux gestes « tenue » et « annulée » d'une réunion ouverte, par la transition ordinaire. Gris tous deux (D-434). Un geste dont la
 * transition demande un commentaire, est refusée ou a plusieurs cibles ouvre la fiche, en le disant au survol.
 */
function CloseGestures({ item, ctx, writable, place }: { item: Item; ctx: ProjectContext; writable: boolean; place: keyof typeof LABELS }) {
  const workflow = findWorkflow(ctx.method.definition, item.typeKey);
  const options = useQuery(() => (workflow && writable ? call('items.availableTransitions', { id: item.id }) : Promise.resolve([])), [item.id, item.rev, writable]);
  const { run, error, busy } = useRunner();
  const gesture = (category: 'done' | 'cancelled', done: string) => {
    const targets = (options.data ?? []).filter((o) => workflow && findState(workflow, o.to)?.category === category);
    if (targets.length === 0) return null;
    const direct = targets.length === 1 && targets[0]!.allowed && !targets[0]!.commentRequired ? targets[0]! : null;
    return (
      <Button
        size="sm"
        // D1 (VIS-10, GES-04, audit du 18/12/2026) : bouton ordinaire — le seul bouton bleu de la page est « + Réunion ».
        variant="secondary"
        disabled={busy}
        data-close-gesture={category}
        title={direct ? undefined : 'Ce changement demande un commentaire ou une vérification : il se fait dans « Fiche et statut ».'}
        onClick={() =>
          direct ? void run(() => call('items.transition', { id: item.id, rev: item.rev, to: direct.to }), `${item.ref} : ${done}`) : ctx.openItem(item.id)
        }
      >
        {LABELS[place][category]}
        {place === 'row' && <span className="sr-only">{` ${item.ref}`}</span>}
      </Button>
    );
  };
  if (!writable) return null;
  const held = gesture('done', 'réunion tenue');
  const cancel = gesture('cancelled', 'réunion annulée');
  return (
    <>
      {held}
      {cancel}
      <ErrorBanner error={error} />
    </>
  );
}

/** Gestes « Marquer tenue » / « Annuler » d'une réunion passée encore ouverte ; rendus sous sa ligne. */
export function PastMeetingClose({ m, ctx, writable }: { m: MeetingSummary; ctx: ProjectContext; writable: boolean }) {
  if (!writable) return null;
  const item = m.item;
  const workflow = findWorkflow(ctx.method.definition, item.typeKey);
  const state = (workflow && findState(workflow, item.state)?.label) ?? item.state;
  return (
    <div className="meetings-to-close" data-testid="meeting-to-close" data-meeting-ref={item.ref}>
      <span className="meetings-to-close-badge" title={`Date passée, réunion encore « ${state} »`}>
        À clore
      </span>
      <CloseGestures item={item} ctx={ctx} writable={writable} place="row" />
    </div>
  );
}

/** D4 (PAR-05) : « Clore la réunion » et « Annuler la réunion » dans l'en-tête d'une réunion du jour ou passée, encore ouverte. */
export function MeetingCloseGestures({ item, ctx }: { item: Item; ctx: ProjectContext }) {
  return (
    <span className="meetings-close-gestures" data-testid="meeting-close-gestures">
      <CloseGestures item={item} ctx={ctx} writable place="header" />
    </span>
  );
}
