/** Contenu d'une case du réseau des tâches (D-744) : tout est en texte, un état se lit aussi par un mot ou un signe. Trois présentations au choix (D-757). */
import { Avatar } from '../../../components/Avatar';
import { Sign } from '../../../components/icons';
import { BlockedTag, OverdueTag } from '../../../components/overdue';
import { formatDateFr } from '../../../../core/domain/dates';
import type { ScheduledTask } from '../../../../core/domain/critical-path';
import { decimalText } from '../../../../core/domain/text';
import type { Look } from '../../../shell/looks';
import type { NetworkBox } from './network-model';
import * as N from './network-messages';

export type NetworkLook = Look<'network'>;
export const BOX_SIZE: Record<NetworkLook, { w: number; h: number }> = { card: { w: 236, h: 104 }, compact: { w: 236, h: 48 }, detail: { w: 250, h: 116 } };

const boxClass = (b: NetworkBox, look: NetworkLook): string =>
  ['network-box', look !== 'card' && `network-box--${look}`, b.critical && 'is-critical', b.cancelled && 'is-cancelled', b.done && 'is-done', b.blocked ? 'is-blocked' : b.late && 'is-late'].filter(Boolean).join(' ');

function State({ box: b }: { box: NetworkBox }) {
  if (b.blocked) return <BlockedTag label={b.blocked} />;
  if (b.late) return <OverdueTag compact due={b.end ?? undefined} who={b.person} />;
  return null;
}
/** Le même état réduit à un signe ; le mot reste lu. */
function StateSign({ box: b }: { box: NetworkBox }) {
  const [kind, text] = b.blocked ? (['blocked', b.blocked] as const) : b.late ? (['late', N.LATE] as const) : b.done ? (['yes', N.DONE] as const) : [null, ''];
  if (!kind) return null;
  return (
    <span className="network-state" title={text}>
      <Sign kind={kind} />
      <span className="sr-only">{text}</span>
    </span>
  );
}
const datesOf = (b: NetworkBox): string => (b.start === null || b.end === null ? N.NO_DATE : b.milestone || b.start === b.end ? formatDateFr(b.end) : `${formatDateFr(b.start)} – ${formatDateFr(b.end)}`);
/** Jour et mois : l'année est dans l'info-bulle et dans la liste sous le dessin. */
const dayOf = (iso: string | null | undefined): string => (iso ? formatDateFr(iso).slice(0, 5) : '—');

function Cells({ of }: { of: readonly (readonly [label: string, value: string])[] }) {
  return (
    <span className="network-cells">
      {of.map(([label, value]) => (
        <span key={label}>
          <span className="network-cell-label">{label}</span> {value}
        </span>
      ))}
    </span>
  );
}

/** `plan` : calcul du planning pour cette tâche, que seule la case détaillée montre. */
export function NetworkBoxView({ box: b, look = 'card', plan }: { box: NetworkBox; look?: NetworkLook; plan?: ScheduledTask | undefined }) {
  const hint = [`${b.ref} ${b.title}`, look !== 'card' && datesOf(b), look !== 'card' && b.person, look !== 'card' && b.percent > 0 && N.progress(b.percent), b.parent && N.inside(b.parent), b.alsoAfter.length > 0 && N.alsoAfter(b.alsoAfter)].filter(Boolean).join('\n');
  const mark = (
    <>
      {b.milestone && <span className="network-diamond" aria-hidden="true" />}
      <span className={look === 'card' ? 'ref' : 'network-ref'}>{b.ref}</span>
      {b.milestone && <span className="sr-only">{N.MILESTONE}</span>}
      {b.critical && (
        <strong>
          <span aria-hidden="true">!</span>
          <span className="sr-only">{N.CRITICAL}</span>
        </strong>
      )}
    </>
  );
  const bar = b.percent > 0 && <span className="network-done" style={{ width: `${b.percent}%` }} aria-hidden="true" />;
  if (look !== 'card') {
    const line = (
      <span className="network-line">
        {mark}
        <span className="network-name">{b.title}</span>
        {b.alsoAfter.length > 0 && (
          <span className="network-also">
            <span aria-hidden="true">{N.alsoAfterShort(b.alsoAfter.length)}</span>
            <span className="sr-only">{N.alsoAfter(b.alsoAfter)}</span>
          </span>
        )}
        <StateSign box={b} />
        <span className="sr-only">{[look === 'compact' && datesOf(b), b.person, b.percent > 0 && N.progress(b.percent)].filter(Boolean).join(', ')}</span>
      </span>
    );
    return (
      <div className={boxClass(b, look)} title={hint}>
        {look === 'detail' && <Cells of={[[N.EARLY_START, dayOf(plan?.earlyStart ?? b.start)], [N.DURATION, b.days === null ? '—' : `${decimalText(b.days)} j`], [N.EARLY_FINISH, dayOf(plan?.earlyFinish ?? b.end)]]} />}
        {line}
        {look === 'detail' && <Cells of={[[N.LATE_START, dayOf(plan?.lateStart)], [N.FLOAT, plan ? `${decimalText(plan.totalFloat)} j` : '—'], [N.LATE_FINISH, dayOf(plan?.lateFinish)]]} />}
        {bar}
      </div>
    );
  }
  return (
    <div className={boxClass(b, look)} title={hint}>
      <span className="network-line">
        {mark}
        {b.alsoAfter.length > 0 && <span className="network-also">{N.alsoAfter(b.alsoAfter)}</span>}
        <State box={b} />
      </span>
      <span className="network-name">{b.title}</span>
      <span className="network-line network-foot">
        <span>
          {datesOf(b)}
          {b.days !== null && b.days > 0 && <span className="muted"> · {decimalText(b.days)} j</span>}
        </span>
        {b.person && (
          <span title={b.person}>
            <Avatar name={b.person} />
            <span className="sr-only">{b.person}</span>
          </span>
        )}
      </span>
      {bar}
    </div>
  );
}
