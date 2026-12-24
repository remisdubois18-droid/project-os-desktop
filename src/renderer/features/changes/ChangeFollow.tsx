/** Suivi d'une demande de changement (D-573) : chiffres de tête, puis urgence, réponse attendue, qui décide et actions sur chaque ligne. */
import { changeActionDraft, type ChangeEffect, type ChangeFollowUp, type EnvelopeOutlook } from '../../../core/changes/follow-up';
import type { ChangeRow } from '../../../core/changes/impacts';
import type { MethodDefinition } from '../../../core/contracts/method';
import { call } from '../../api/client';
import { KeyFigures, type KeyFigure } from '../../components/KeyFigures';
import { LinkedCreate, type LinkedCall } from '../../components/linked-create';
import { plural } from '../../components/text';
import { Badge } from '../../components/ui';
import { signed } from './format';

const writeCall: LinkedCall = (m, p) => call(m, p as never) as never;
const shortDays = (n: number) => `${n} j`;

/** Chiffres de tête : à décider, puis l'effet accepté et ce que les demandes en attente ajouteraient. */
export function changeFigures({ effect, envelope, money }: { effect: ChangeEffect; envelope: EnvelopeOutlook | null; money: (n: number) => string }): KeyFigure[] {
  const more = (n: number, unit: (n: number) => string) => (n === 0 ? undefined : `${signed(n, unit)} en attente`);
  return [
    { key: 'pending', label: 'À décider', value: effect.pending, ...(effect.late > 0 ? { note: `${effect.late} en retard`, tone: 'warning' as const } : {}) },
    { key: 'cost', label: 'Coût accepté', value: signed(effect.cost.approved, money), note: more(effect.cost.pending, money) },
    { key: 'delay', label: 'Délai accepté', value: signed(effect.delay.approved, shortDays), note: more(effect.delay.pending, shortDays) },
    ...(envelope === null ? [] : [{ key: 'envelope', label: 'Enveloppe', value: money(envelope.current), note: envelope.after === envelope.current ? undefined : `${money(envelope.after)} si tout est accepté et reporté` }]),
  ];
}

export function ChangeFigures(p: Parameters<typeof changeFigures>[0]) {
  return <KeyFigures figures={changeFigures(p)} label="Changements en bref" testId="changements" />;
}

export function ChangeSigns({ row, follow, onOpenItem }: { row: ChangeRow; follow: ChangeFollowUp | undefined; onOpenItem(id: string): void }) {
  if (!follow) return null;
  const pending = row.status === 'pending';
  const done = follow.actions.filter((a) => a.done).length;
  return (
    <div className="changes-signs small">
      {pending && follow.late > 0 && <Badge tone="warning">Réponse en retard de {plural(follow.late, 'jour', 'jours')}</Badge>}
      {pending && follow.soon !== null && <Badge tone="neutral">{follow.soon === 0 ? 'Réponse attendue aujourd’hui' : `Réponse attendue dans ${plural(follow.soon, 'jour', 'jours')}`}</Badge>}
      {pending && follow.urgency && (follow.urgency.top ? <strong>Urgence : {follow.urgency.label.toLocaleLowerCase('fr')}</strong> : <span className="muted">Urgence : {follow.urgency.label.toLocaleLowerCase('fr')}</span>)}
      {follow.decider && <span className="muted">Décide : {follow.decider}</span>}
      {pending && follow.age > 0 && <span className="muted">Demandée il y a {plural(follow.age, 'jour', 'jours')}</span>}
      {follow.actions.length > 0 && (
        <span className="muted">
          {plural(done, 'action terminée', 'actions terminées', 'Aucune action terminée')} sur {follow.actions.length} :{' '}
          {follow.actions.map((a, i) => (
            <span key={a.id}>
              {i > 0 && ', '}
              <button type="button" className="link-button" title={a.title} onClick={() => onOpenItem(a.id)}>
                {a.ref}
                <span className="sr-only"> {a.title}</span>
              </button>
            </span>
          ))}
        </span>
      )}
    </div>
  );
}

/** « Créer une action » sur une demande approuvée d'un projet modifiable. */
export function ChangeAction({ projectId, def, row, onOpenItem }: { projectId: string; def: MethodDefinition; row: ChangeRow; onOpenItem(id: string): void }) {
  const draft = changeActionDraft(def, row);
  if (!draft) return null;
  return <LinkedCreate label="Créer une action" ariaLabel={`Créer une action pour appliquer ${row.ref}`} sourceRef={row.ref} call={writeCall} onOpen={onOpenItem} input={() => ({ projectId, sourceId: row.id, draft })} />;
}
