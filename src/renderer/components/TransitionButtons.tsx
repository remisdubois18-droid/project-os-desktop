/**
 * Changements de statut proposés à côté d'une ligne (D-571, D-574), par la transition ordinaire (`items.transition` : mêmes conditions et
 * même historique que depuis la fiche). Un changement qui exige un commentaire ou une information absente ouvre la fiche. Rien n'est
 * changé sans clic.
 */
import type { Item, TransitionOption } from '../../core/contracts/entities';
import type { WorkflowDef } from '../../core/contracts/method';
import { findState } from '../../core/domain/method-model';
import { call } from '../api/client';
import { useQuery } from '../api/hooks';
import { transitionsOf } from '../api/transitions';
import { rowGestureFocus } from './gesture-focus';
import { Button, ErrorBanner } from './ui';
import { useRunner } from './use-runner';

export function TransitionButtons({
  item,
  openItem,
  targets,
  workflow,
}: {
  item: Pick<Item, 'id' | 'ref' | 'rev'>;
  openItem(id: string): void;
  /** Statuts proposés, dans l'ordre ; absent : tous ceux que la méthode permet. */
  targets?: readonly string[];
  /** Suivi du type : le message de réussite cite le statut atteint. */
  workflow: WorkflowDef | undefined;
}) {
  const q = useQuery(() => transitionsOf(item.id), [item.id, item.rev]);
  const { run, error, busy } = useRunner({ once: true });
  const all = q.data ?? [];
  const options = targets ? targets.map((t) => all.find((o) => o.to === t)).filter((o): o is TransitionOption => !!o) : all;
  return (
    <span className="transition-buttons">
      {options.map((o, i) => {
        const direct = o.allowed && !o.commentRequired && !o.warning;
        const pass = (button: HTMLElement) => {
          const end = rowGestureFocus(button);
          void run(() => call('items.transition', { id: item.id, rev: item.rev, to: o.to }), `${item.ref} : ${findState(workflow, o.to)?.label ?? o.label}`).then((done) => end(!!done));
        };
        return (
          <Button
            key={o.to}
            size="sm"
            variant={i === 0 ? 'secondary' : 'ghost'}
            disabled={busy}
            title={direct ? undefined : 'Ce changement demande un commentaire ou une information : il se fait sur la fiche.'}
            onClick={(e) => (direct ? pass(e.currentTarget) : openItem(item.id))}
          >
            {o.label}
            <span className="sr-only"> {item.ref}</span>
          </Button>
        );
      })}
      <ErrorBanner error={error ?? (q.failed ? q.error : null)} title={error ? 'Statut non changé.' : 'Statuts possibles non lus.'} />
    </span>
  );
}
