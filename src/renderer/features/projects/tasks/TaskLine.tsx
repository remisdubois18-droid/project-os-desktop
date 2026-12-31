/** Une tâche sur une ligne (D-560) : sa case, son titre qui ouvre la fiche, son statut, qui s'en occupe et pour quand. */
import type { ReactNode } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { findState, findType, findWorkflow } from '../../../../core/domain/method-model';
import { dueDate } from '../../../../core/domain/work-due';
import { Avatar } from '../../../components/Avatar';
import { nearDay } from '../../../components/dates';
import { LateWords, overdueIds } from '../../../components/overdue';
import { StateBadge } from '../StateBadge';
import { canCheck, isChecked } from './task-gestures';
import './tasks.css';

/** Case ronde « terminée » ; rien pour un type qui n'a pas de statut terminé. */
export function TaskCheck({ item, def, disabled, onCheck }: { item: Item; def: MethodDefinition; disabled?: boolean | undefined; onCheck: (item: Item, done: boolean) => void }) {
  if (!canCheck(def, item)) return null;
  return <input type="checkbox" className="task-check" aria-label={`Terminer ${item.ref}`} checked={isChecked(def, item)} disabled={disabled} onChange={(e) => onCheck(item, e.target.checked)} />;
}

export function TaskLine({ item, def, onOpen, onCheck, children }: { item: Item; def: MethodDefinition; onOpen?: ((id: string) => void) | undefined; onCheck?: ((item: Item, done: boolean) => void) | undefined; children?: ReactNode }) {
  const type = findType(def, item.typeKey);
  const text = (key: string | undefined) => (key && typeof item.fields[key] === 'string' ? (item.fields[key] as string) : '');
  const person = text(type?.roles?.assignee);
  const due = dueDate(def, item);
  const late = overdueIds(def, [item]).has(item.id);
  const state = findState(findWorkflow(def, item.typeKey), item.state);
  const name = `${item.ref} « ${item.title} »`;
  return (
    <li className={`task-line${state?.category === 'done' || state?.category === 'cancelled' ? ' is-closed' : ''}`} data-item-ref={item.ref}>
      {onCheck ? <TaskCheck item={item} def={def} onCheck={onCheck} /> : null}
      {onOpen ? (
        <button type="button" className="link-button task-line-name" onClick={() => onOpen(item.id)}>
          {name}
        </button>
      ) : (
        <span className="task-line-name">{name}</span>
      )}
      {state && <StateBadge workflow={findWorkflow(def, item.typeKey)} state={item.state} />}
      {due && <span className={late ? 'badge badge-late' : 'task-line-due'}>{late ? <LateWords due={due} who={person || null} projectId={item.projectId} short /> : nearDay(due)}</span>}
      {person && (
        <span className="task-line-person" title={person}>
          <Avatar name={person} />
          <span className="sr-only">{person}</span>
        </span>
      )}
      {children}
    </li>
  );
}
