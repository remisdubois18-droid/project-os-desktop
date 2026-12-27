/** Contenu d'une case du réseau des tâches (D-744) : tout est en texte, un état se lit aussi par un mot ou un signe. */
import { Avatar } from '../../../components/Avatar';
import { BlockedTag, OverdueTag } from '../../../components/overdue';
import { formatDateFr } from '../../../../core/domain/dates';
import type { NetworkBox } from './network-model';
import * as N from './network-messages';

export const BOX_SIZE = { w: 236, h: 104 };

const boxClass = (b: NetworkBox): string =>
  ['network-box', b.critical && 'is-critical', b.cancelled && 'is-cancelled', b.done && 'is-done'].filter(Boolean).join(' ');

function State({ box: b }: { box: NetworkBox }) {
  if (b.blocked) return <BlockedTag label={b.blocked} />;
  if (b.late) return <OverdueTag compact due={b.end ?? undefined} who={b.person} />;
  return null;
}
const datesOf = (b: NetworkBox): string => (b.start === null || b.end === null ? N.NO_DATE : b.milestone || b.start === b.end ? formatDateFr(b.end) : `${formatDateFr(b.start)} – ${formatDateFr(b.end)}`);

export function NetworkBoxView({ box: b }: { box: NetworkBox }) {
  const hint = [`${b.ref} ${b.title}`, b.parent && N.inside(b.parent), b.alsoAfter.length > 0 && N.alsoAfter(b.alsoAfter)].filter(Boolean).join('\n');
  return (
    <div className={boxClass(b)} title={hint}>
      <span className="network-line">
        {b.milestone && <span className="network-diamond" aria-hidden="true" />}
        <span className="ref">{b.ref}</span>
        {b.milestone && <span className="sr-only">{N.MILESTONE}</span>}
        {b.critical && (
          <strong>
            <span aria-hidden="true">!</span>
            <span className="sr-only">{N.CRITICAL}</span>
          </strong>
        )}
        {b.alsoAfter.length > 0 && <span className="network-also">{N.alsoAfter(b.alsoAfter)}</span>}
        <State box={b} />
      </span>
      <span className="network-name">{b.title}</span>
      <span className="network-line network-foot">
        <span>
          {datesOf(b)}
          {b.days !== null && b.days > 0 && <span className="muted"> · {b.days} j</span>}
        </span>
        {b.person && (
          <span title={b.person}>
            <Avatar name={b.person} />
            <span className="sr-only">{b.person}</span>
          </span>
        )}
      </span>
      {b.percent > 0 && <span className="network-done" style={{ width: `${b.percent}%` }} aria-hidden="true" />}
    </div>
  );
}
