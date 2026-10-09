/**
 * Vue Kanban : colonnes = états du workflow configuré. Glisser une carte déclenche la même
 * transition contrôlée que depuis la fiche (conditions, commentaire obligatoire). Les valeurs calculées par un
 * module pour les types de la vue (niveau de risque, document à examiner : écarts EC-09, EC-16) s'affichent sur
 * les cartes.
 */
import { useRef, useState, type DragEvent } from 'react';
import type { Item, TransitionOption } from '../../../../core/contracts/entities';
import type { ViewDef } from '../../../../core/contracts/method';
import { displayValue } from '../../../../core/domain/fields';
import { findType, findWorkflow } from '../../../../core/domain/method-model';
import { moduleColumnsFor } from '../../../../core/domain/view-columns';
import { call, toApiError } from '../../../api/client';
import { Button, FormField, Modal } from '../../../components/ui';
import { useToast } from '../../../components/toast';
import { OverdueTag, overdueIds } from '../../../components/overdue';
import type { ProjectContext } from '../../types';
import { isCopy } from '../copy-text';
import { dateOf, refNumber, roleOf } from './common';
import { ModuleCellView, useModuleColumnValues } from './module-columns';

export function KanbanView({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  // Copie partielle (L5-3b) : lecture seule — pas de glisser-déposer ni d'ajout (aucune transition possible,
  // les éléments d'une copie ne portent pas d'état), pas d'appel aux règles des modules.
  const copy = isCopy(ctx.project);
  const toast = useToast();
  const workflow = findWorkflow(def, view.typeKeys[0]!);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [commentFor, setCommentFor] = useState<{ item: Item; option: TransitionOption } | null>(null);
  const [comment, setComment] = useState('');
  const boardRef = useRef<HTMLDivElement>(null);
  const computedDefs = moduleColumnsFor(def, view.typeKeys);
  const computed = useModuleColumnValues(
    ctx,
    copy ? [] : computedDefs.map((c) => c.key),
  );

  if (!workflow) return <p className="muted">Cette vue nécessite un workflow.</p>;
  const items = ctx.items.filter((i) => view.typeKeys.includes(i.typeKey)).sort((a, b) => refNumber(a.ref) - refNumber(b.ref));
  // Retard : règle du noyau (R1).
  const late = overdueIds(def, ctx.items);

  const move = async (item: Item, to: string, withComment?: string) => {
    if (copy || item.state === to) return;
    try {
      const options = await call('items.availableTransitions', { id: item.id });
      const option = options.find((o) => o.to === to);
      const target = workflow.states.find((s) => s.key === to)?.label ?? to;
      if (!option) {
        toast.error(`Passage vers « ${target} » non prévu`, ['Le workflow de la méthode ne prévoit pas cette transition.']);
        return;
      }
      if (!option.allowed) {
        toast.error(
          `${item.ref} ne peut pas passer à « ${target} »`,
          option.derogable ? [...option.reasons, 'Une dérogation justifiée est possible depuis la fiche de l’élément.'] : option.reasons,
        );
        return;
      }
      if (option.commentRequired && withComment === undefined) {
        setCommentFor({ item, option });
        setComment('');
        return;
      }
      await call('items.transition', { id: item.id, rev: item.rev, to, ...(withComment ? { comment: withComment } : {}) });
      toast.success(`${item.ref} → ${target}`);
      setCommentFor(null);
    } catch (e) {
      const err = toApiError(e);
      toast.error(err.message, err.reasons);
    }
  };

  const onDrop = (e: DragEvent, state: string) => {
    e.preventDefault();
    setOver(null);
    if (copy) return;
    const id = e.dataTransfer.getData('text/plain') || dragging;
    const item = items.find((i) => i.id === id);
    setDragging(null);
    if (item) void move(item, state);
  };

  /**
   * Pendant un glisser, défile automatiquement le tableau quand le pointeur approche de son bord gauche ou droit :
   * les colonnes hors écran restent atteignables (demande B-6). Plus le pointeur est près du bord, plus c'est rapide.
   */
  const autoScroll = (e: DragEvent<HTMLDivElement>) => {
    const el = boardRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    const r = el.getBoundingClientRect();
    const edge = Math.min(96, r.width / 4);
    if (e.clientX > r.right - edge) el.scrollLeft += 6 + Math.round((e.clientX - (r.right - edge)) / 3);
    else if (e.clientX < r.left + edge) el.scrollLeft -= 6 + Math.round((r.left + edge - e.clientX) / 3);
  };

  return (
    <div className="view kanban" data-view={view.key} ref={boardRef} onDragOver={autoScroll}>
      {workflow.states.map((s) => {
        const col = items.filter((i) => i.state === s.key);
        return (
          <section
            key={s.key}
            className={`kanban-col ${over === s.key ? 'drop-target' : ''} cat-${s.category}`}
            aria-label={`Colonne ${s.label}`}
            data-state={s.key}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(s.key);
            }}
            onDragLeave={() => setOver((o) => (o === s.key ? null : o))}
            onDrop={(e) => onDrop(e, s.key)}
          >
            <header className="kanban-col-header">
              <span>{s.label}</span>
              <span className="count">{col.length}</span>
            </header>
            {!copy && s.key === workflow.initial && view.typeKeys.length === 1 && (
              <Button size="sm" variant="ghost" className="kanban-add" onClick={() => ctx.createItem(view.typeKeys[0]!)}>
                + Ajouter
              </Button>
            )}
            <ul className="kanban-cards">
              {col.map((i) => {
                const type = findType(def, i.typeKey);
                const assignee = roleOf(def, i, 'assignee');
                const due = dateOf(def, i, 'due', 'date');
                const priorityField = type?.roles?.priority ? type.fields.find((f) => f.key === type.roles?.priority) : undefined;
                const priority = priorityField ? i.fields[priorityField.key] : undefined;
                return (
                  <li
                    key={i.id}
                    className={`kanban-card ${dragging === i.id ? 'dragging' : ''}${late.has(i.id) ? ' is-overdue' : ''}`}
                    draggable={!copy}
                    data-item-ref={i.ref}
                    onDragStart={(e) => {
                      if (copy) return;
                      e.dataTransfer.setData('text/plain', i.id);
                      e.dataTransfer.effectAllowed = 'move';
                      setDragging(i.id);
                    }}
                    onDragEnd={() => setDragging(null)}
                  >
                    <button type="button" className="kanban-card-open" onClick={() => ctx.openItem(i.id)}>
                      <span className="ref">{i.ref}</span>
                      <span className="kanban-card-title">{i.title}</span>
                    </button>
                    <div className="kanban-card-meta small muted">
                      {assignee ? <span>{String(assignee)}</span> : null}
                      {due ? <span>Échéance {displayValue({ key: 'd', label: 'd', type: 'date' }, due)}</span> : null}
                      {late.has(i.id) ? <OverdueTag compact /> : null}
                      {priority ? <span className={`prio prio-${String(priority)}`}>{displayValue(priorityField, priority)}</span> : null}
                      {computedDefs.map((c) => (
                        <ModuleCellView key={c.key} cell={computed.data?.[c.key]?.[i.id]} column={c.key} />
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {commentFor && (
        <Modal
          title={`${commentFor.item.ref} — ${commentFor.option.label}`}
          onClose={() => setCommentFor(null)}
          footer={
            <>
              <Button onClick={() => setCommentFor(null)}>Annuler</Button>
              <Button variant="primary" disabled={!comment.trim()} onClick={() => void move(commentFor.item, commentFor.option.to, comment.trim())}>
                Confirmer
              </Button>
            </>
          }
        >
          <FormField label="Commentaire obligatoire" htmlFor="kanban-comment" required>
            <textarea id="kanban-comment" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
          </FormField>
        </Modal>
      )}
    </div>
  );
}
