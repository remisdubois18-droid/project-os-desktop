/**
 * « Clore le sprint » (D-710 ; UC-16) : ce qui est fait, ce qui ne l'est pas, et où vont les éléments non finis. Les champs que la méthode demande
 * pour terminer le sprint se remplissent ici. Quand le sprint ne peut pas être terminé, la raison est dite et le report seul reste possible.
 */
import { useState } from 'react';
import type { AgileConfig } from '../../../core/agile/config';
import { nextSprint, openSprints, sumPoints, unfinishedIn } from '../../../core/agile/plan';
import type { AgileSummary, SprintTotals } from '../../../core/agile/sprints';
import type { FieldValues, Item, TransitionOption } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { itemWritable } from '../../../core/domain/project-writable';
import { referenceChoices } from '../../../core/domain/reference-choices';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { QueryView } from '../../components/query-state';
import { plural } from '../../components/text';
import { Button, FormField, Modal } from '../../components/ui';
import { TransitionAskFields, useTransitionAnswers } from '../projects/transition-ask';
import { doneTarget } from '../projects/tasks/task-gestures';
import type { ProjectContext } from '../types';
import { pointsText, sprintName } from './agile-texts';
import type { Destination } from './sprint-run';
import { useSprintClose } from './use-sprint-close';

export interface CloseSprintDialogProps {
  ctx: ProjectContext;
  config: AgileConfig;
  summary: AgileSummary;
  sprint: SprintTotals;
  onClose: () => void;
}

export function CloseSprintDialog(p: CloseSprintDialogProps) {
  const { ctx, sprint } = p;
  const options = useQuery(() => (sprint.finished ? Promise.resolve([]) : call('items.availableTransitions', { id: sprint.id })), [sprint.id, sprint.finished], (n) => n.some((x) => x.entityKind === 'item' && x.projectId === ctx.project.id));
  const item = ctx.items.find((i) => i.id === sprint.id);
  if (!item) return null;
  if (!options.data)
    return (
      <Modal title={`Clore « ${sprint.title} »`} onClose={p.onClose}>
        <QueryView q={options} what="les statuts du sprint">{() => null}</QueryView>
      </Modal>
    );
  return <Content {...p} item={item} options={options.data} />;
}

function Content({ ctx, config, summary, sprint, onClose, item, options }: CloseSprintDialogProps & { item: Item; options: TransitionOption[] }) {
  const def: MethodDefinition = ctx.method.definition;
  const type = findType(def, item.typeKey)!;
  const flow = findWorkflow(def, item.typeKey);
  const gesture = useSprintClose(ctx.project.id, def, config);
  const open = unfinishedIn(def, config, ctx.items, sprint.id);
  // Le passage lu à l'ouverture reste celui de la fenêtre : la saisie des champs demandés s'y rapporte.
  const to = sprint.finished ? null : doneTarget(def, item, options, true);
  const option = options.find((o) => o.to === to) ?? null;
  const closable = option?.allowed === true;
  const answers = useTransitionAnswers(flow, type, item, closable ? option : null);
  const [comment, setComment] = useState('');

  const others = openSprints(summary).filter((s) => s.id !== sprint.id);
  const following = others.find((s) => s.category === 'todo') ?? others[0];
  const canCreate = itemWritable(ctx.project, def, config.sprintType);
  const [where, setWhere] = useState<Destination['kind']>(following ? 'sprint' : 'backlog');
  const [chosen, setChosen] = useState(following?.id ?? '');
  const [draft, setDraft] = useState(() => nextSprint(def, config, summary, sprint));
  const { start, due } = type.roles ?? {};
  const setDate = (key: string, value: string) => setDraft({ ...draft, fields: { ...draft.fields, [key]: value || null } as FieldValues });
  const target = others.find((s) => s.id === chosen);
  const dateOf = (key: string | undefined) => (key && typeof draft.fields[key] === 'string' ? (draft.fields[key] as string) : '');
  const reversed = where === 'new' && dateOf(start) !== '' && dateOf(due) !== '' && dateOf(due) < dateOf(start);
  const placed = open.length === 0 || (where === 'sprint' ? !!target : where === 'new' ? draft.title.trim() !== '' && !reversed : true);
  const answered = !answers.incomplete && (!option?.commentRequired || comment.trim() !== '');
  const ready = placed && !gesture.busy && (closable ? answered : open.length > 0);

  const run = () => {
    const destination: Destination = where === 'sprint' && target ? { kind: 'sprint', id: target.id } : where === 'new' ? { kind: 'new', title: draft.title.trim(), fields: draft.fields } : { kind: 'backlog' };
    const said = where === 'sprint' && target ? `« ${target.title} »` : 'le carnet';
    void gesture
      .run({ sprintId: sprint.id, shownIds: open.map((i) => i.id), to: closable ? to : null, answers: closable ? { comment: comment.trim() || undefined, fields: answers.fields } : undefined, destination }, said)
      .then((ok) => ok && onClose());
  };
  const radio = (kind: Destination['kind'], label: string) => (
    <label className="checkbox">
      <input type="radio" name="sprint-close-where" checked={where === kind} onChange={() => setWhere(kind)} />
      {label}
    </label>
  );
  const doneItems = sprint.items.length - open.length;
  return (
    <Modal
      title={sprint.finished ? `Reporter ce qui reste de « ${sprint.title} »` : `Clore « ${sprint.title} »`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={!ready} aria-busy={gesture.busy} onClick={run}>
            {closable ? 'Clore le sprint' : sprint.finished ? 'Reporter' : 'Reporter sans clore'}
          </Button>
        </>
      }
    >
      <p data-agile="cloture-bilan">
        {plural(doneItems, 'élément fini', 'éléments finis', 'Aucun élément fini')} ({pointsText(sprint.completed, config.unit)}),{' '}
        {plural(open.length, 'non fini', 'non finis', 'aucun non fini')}
        {open.length > 0 && <> ({pointsText(sumPoints(config, open), config.unit)})</>}.
      </p>
      {!closable && !sprint.finished && (
        <div className="banner banner-warning" role="note" data-agile="cloture-refusee">
          <strong>Ce sprint ne peut pas encore être terminé.</strong>{' '}
          {option ? option.reasons.join(' ') : 'La méthode ne prévoit pas de le terminer depuis son statut actuel.'}{' '}
          <button
            type="button"
            className="link-button"
            onClick={() => {
              onClose();
              ctx.openItem(sprint.id);
            }}
          >
            Ouvrir la fiche du sprint
          </button>
        </div>
      )}
      {open.length > 0 && (
        <>
          <ul className="agile-items agile-close-items">
            {open.map((i) => (
              <li key={i.id}>
                <span className="ref">{i.ref}</span> {i.title}
              </li>
            ))}
          </ul>
          <fieldset className="agile-close-where">
            <legend>{open.length > 1 ? 'Où vont les éléments non finis ?' : 'Où va l’élément non fini ?'}</legend>
            {others.length > 0 && radio('sprint', 'Dans un sprint déjà prévu')}
            {where === 'sprint' && (
              <FormField label="Sprint" htmlFor="sprint-close-target">
                <select id="sprint-close-target" value={chosen} onChange={(e) => setChosen(e.target.value)}>
                  {!target && <option value="">Choisir…</option>}
                  {others.map((s) => (
                    <option key={s.id} value={s.id}>
                      {sprintName(s)}
                    </option>
                  ))}
                </select>
              </FormField>
            )}
            {canCreate && radio('new', 'Dans un nouveau sprint')}
            {where === 'new' && (
              <div className="agile-close-new">
                <FormField label={type.titleLabel ?? 'Nom du sprint'} htmlFor="sprint-close-title" required>
                  <input id="sprint-close-title" type="text" maxLength={500} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
                </FormField>
                {start && (
                  <FormField label={type.fields.find((f) => f.key === start)?.label ?? 'Début'} htmlFor="sprint-close-start">
                    <input id="sprint-close-start" type="date" value={dateOf(start)} onChange={(e) => setDate(start, e.target.value)} />
                  </FormField>
                )}
                {due && (
                  <FormField label={type.fields.find((f) => f.key === due)?.label ?? 'Fin'} htmlFor="sprint-close-end" error={reversed ? 'La fin précède le début.' : undefined}>
                    <input id="sprint-close-end" type="date" value={dateOf(due)} onChange={(e) => setDate(due, e.target.value)} />
                  </FormField>
                )}
              </div>
            )}
            {radio('backlog', 'Au carnet, hors sprint')}
          </fieldset>
          <p className="muted small">{open.length > 1 ? 'Leur' : 'Son'} statut ne change pas. Le sprint garde le compte de ce qu’il n’a pas fini.</p>
        </>
      )}
      {closable && (
        <>
          <TransitionAskFields type={type} answers={answers} idPrefix="sprint-close-f" referenceOptions={(refType) => referenceChoices(ctx.items, refType, item.id)} />
          {option?.commentRequired && (
            <FormField label="Motif" htmlFor="sprint-close-comment" required hint="Ce statut demande un motif, gardé dans l’historique.">
              <textarea id="sprint-close-comment" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
            </FormField>
          )}
        </>
      )}
      {gesture.error && (
        <p className="error small" role="alert">
          {gesture.error}
        </p>
      )}
    </Modal>
  );
}
