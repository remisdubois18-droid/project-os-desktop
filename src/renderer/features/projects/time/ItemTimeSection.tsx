/** « Temps » dans la fiche d'un élément (D-562, UC-18) : prévu, passé, reste ; démarrer le minuteur ; ajouter un temps. */
import { useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { formatAmount } from '../../../../core/finance/format';
import { tracksTime } from '../../../../core/timesheets/convert';
import { call, toApiError } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { ProgressBar } from '../../../components/progress-bar';
import { Sign } from '../../../components/icons';
import { SectionFold } from '../../../components/SectionFold';
import { useToast } from '../../../components/toast';
import { Button } from '../../../components/ui';
import { TimeDialog } from './TimeDialog';
import { useMyDay, writeMyDay } from './my-day-store';
import './time.css';

export function ItemTimeSection({ item, def, projectId, writable }: { item: Item; def: MethodDefinition; projectId: string; writable: boolean }) {
  return tracksTime(def, item.typeKey) ? <TimeBlock item={item} projectId={projectId} writable={writable} /> : null;
}

function TimeBlock({ item, projectId, writable }: { item: Item; projectId: string; writable: boolean }) {
  const toast = useToast();
  const summary = useQuery(() => call('timesheets.summary', { projectId }), [projectId, item.rev], (n) => n.some((x) => x.projectId === projectId && x.entityKind.startsWith('timesheet')));
  const day = useMyDay();
  const [adding, setAdding] = useState(false);
  const row = summary.data?.rows.find((r) => r.itemId === item.id);
  const unit = summary.data?.unit ?? '';
  const running = day.data?.timer ?? null;
  const amount = (n: number) => `${formatAmount(n)} ${unit}`;
  const facts = row
    ? [row.planned === null ? null : `Prévu ${amount(row.planned)}`, `Passé ${amount(row.actual)}`, row.remaining === null || row.planned === null ? null : `Reste ${amount(row.remaining)}`].filter(Boolean)
    : [];
  const over = !!row && row.planned !== null && row.planned > 0 && row.actual > row.planned;
  const start = () =>
    writeMyDay('myday.startTimer', { itemId: item.id }).catch((e: unknown) => toast.error('Le minuteur n’a pas démarré', [toApiError(e).message]));
  return (
    <section className="item-time" aria-labelledby="item-time-title" data-testid="item-time">
      <SectionFold filled={(!!row && (row.actual > 0 || (row.planned ?? 0) > 0)) || running?.itemId === item.id} heading={<h3 id="item-time-title">Temps passé</h3>}>
      {row && (
        <p className="item-time-facts">
          <span>{facts.join(' · ')}</span>
          {row.planned !== null && row.planned > 0 && <ProgressBar done={row.actual} counted={row.planned} />}
          {over && <span className="item-time-over">Plus que prévu : {amount(row.actual - row.planned!)} de plus</span>}
        </p>
      )}
      {writable && !item.deletedAt && (
        <div className="item-time-actions">
          {running?.itemId === item.id ? (
            <span role="status">
              <Sign kind="timer" /> Le minuteur tourne : arrêtez-le en haut de l’écran.
            </span>
          ) : (
            <Button size="sm" onClick={() => void start()}>
              <Sign kind="timer" /> Démarrer le minuteur
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
            Ajouter un temps
          </Button>
        </div>
      )}
      </SectionFold>
      {adding && <TimeDialog target={{ projectId, itemId: item.id, ref: item.ref, title: item.title }} onSaved={() => setAdding(false)} onClose={() => setAdding(false)} />}
    </section>
  );
}
