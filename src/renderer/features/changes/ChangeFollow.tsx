/** Suivi d'une demande de changement (D-573) : chiffres de tête, puis urgence, réponse attendue, qui décide et actions sur chaque ligne. */
import { changeActionDraft, type AxisEffect, type ChangeEffect, type ChangeFollowUp, type EnvelopeOutlook } from '../../../core/changes/follow-up';
import type { ChangeRow } from '../../../core/changes/impacts';
import type { Project } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { call } from '../../api/client';
import { useLateCount } from '../../components/late-days';
import { lateBy } from '../../../core/domain/late-days';
import { KeyFigures, type KeyFigure } from '../../components/KeyFigures';
import { LinkedCreate, linkedRights, type LinkedCall } from '../../components/linked-create';
import { plural } from '../../components/text';
import { Badge } from '../../components/ui';
import { signed } from './format';

const writeCall: LinkedCall = (m, p) => call(m, p as never) as never;
const shortDays = (n: number) => `${n} j`;

/** Chiffres de tête : à décider, puis l'effet accepté et ce que les demandes en attente ajouteraient. */
export function changeFigures({ effect, envelope, money }: { effect: ChangeEffect; envelope: EnvelopeOutlook | null; money: (n: number) => string }): KeyFigure[] {
  const axis = (key: string, label: string, a: AxisEffect | null, unit: (n: number) => string): KeyFigure[] => {
    if (!a) return [];
    const note = [a.pending === 0 ? '' : `${signed(a.pending, unit)} en attente`, a.unrated === 0 ? '' : plural(a.unrated, 'demande non chiffrée', 'demandes non chiffrées')].filter(Boolean).join(', ');
    return [{ key, label, value: signed(a.approved, unit), note: note || undefined }];
  };
  return [
    { key: 'pending', label: 'À décider', value: effect.pending, ...(effect.late > 0 ? { note: `${effect.late} en retard`, tone: 'warning' as const } : {}) },
    ...axis('cost', 'Coût accepté', effect.cost, money),
    ...axis('delay', 'Délai accepté', effect.delay, shortDays),
    ...(envelope === null || !effect.cost ? [] : [{ key: 'envelope', label: 'Enveloppe', value: money(envelope.current), note: envelope.after === envelope.current ? undefined : `${money(envelope.after)} si tout est accepté et reporté` }]),
  ];
}

export function ChangeFigures(p: Parameters<typeof changeFigures>[0]) {
  return <KeyFigures figures={changeFigures(p)} label="Changements en bref" testId="changements" />;
}

export function ChangeSigns({ row, follow, today, onOpenItem }: { row: ChangeRow; follow: ChangeFollowUp | undefined; today: string; onOpenItem(id: string): void }) {
  const count = useLateCount();
  if (!follow) return null;
  const pending = row.status === 'pending';
  const done = follow.actions.filter((a) => a.done).length;
  return (
    <div className="changes-signs small">
      {pending && follow.late > 0 && <Badge tone="warning">{lateBy('Réponse en retard', count(follow.due!, today, follow.owner))}</Badge>}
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

/** « Créer une action » sur une demande approuvée d'un projet modifiable ; reste monté après le geste pour garder sa confirmation et « Annuler ». */
export function ChangeAction({ project, def, row, offered, onOpenItem }: { project: Pick<Project, 'id' | 'teamRights'>; def: MethodDefinition; row: ChangeRow; offered: boolean; onOpenItem(id: string): void }) {
  const draft = changeActionDraft(def, row);
  if (!draft) return null;
  const rights = linkedRights(project, def, draft.typeKey);
  return <LinkedCreate label="Créer une action" offered={offered && rights.offered} undoNote={rights.undoNote} ariaLabel={`Créer une action pour appliquer ${row.ref}`} sourceRef={row.ref} call={writeCall} onOpen={onOpenItem} input={() => ({ projectId: project.id, sourceId: row.id, draft })} />;
}
