/**
 * Fenêtre « Étiquettes » d'une carte du tableau (D2a, UC-37) : poser et enlever les étiquettes du projet (cases à cocher),
 * en créer une (nom et couleur nommée par écrit), renommer, recolorer et retirer. Rendue **une fois au niveau du tableau**
 * (comme la fenêtre de D1A) pour que ses touches ne remontent pas jusqu'au clavier de la carte. Le focus revient au bouton
 * de la carte à la fermeture (`Modal`). Projet qui ne se modifie pas : aucune commande.
 */
import { useState, type FormEvent } from 'react';
import type { Project } from '../../../../core/contracts/entities';
import { hasTeamRight, teamRightNote } from '../../../../core/domain/project-writable';
import type { LabelState } from '../../../../core/contracts/api/labels';
import { cardsWithLabel, displayColor, labelsOfItem, validateLabelName, type LabelRecord } from '../../../../core/domain/labels';
import { withBatch, call, toApiError } from '../../../api/client';
import { Button, FormField, Modal } from '../../../components/ui';
import './kanban-labels.css';
import { KanbanColorChoice } from './KanbanColorChoice';
import { KanbanLabelChip } from './KanbanLabelChips';
import { publishLabelPosed } from './rules-events';
import {
  CREATE_ONLY,
  LABELS_CLOSE,
  LABELS_PICK_FROM_CARD,
  LABELS_PROJECT_TITLE,
  LABELS_LIST_TITLE,
  LABELS_NONE,
  LABEL_CANCEL,
  LABEL_EDIT,
  LABEL_REMOVE,
  LABEL_SAVE,
  NEW_LABEL,
  NEW_LABEL_FIELD,
  REMOVE_CONFIRM,
  attachedAnnounce,
  createAndAttach,
  detachedAnnounce,
  editTitle,
  labelsDialogTitle,
  removeAsk,
} from './kanban-labels-messages';

export interface KanbanLabelsDialogProps {
  /** La carte dont on pose les étiquettes ; absente (menu du tableau, TL2) : on gère les étiquettes du projet, sans en poser. */
  item?: { id: string; ref: string };
  projectId: string;
  state: LabelState;
  /** Créer, poser et gérer les étiquettes. */
  /** Poser une étiquette sur la carte. */
  canEdit: boolean;
  /** Renommer et supprimer les étiquettes du projet (en créer une est ouvert à qui modifie quelque chose) : rubrique Pilotage dans un projet partagé (D-535). */
  project: Pick<Project, 'teamRights'>;
  onClose: () => void;
  /** État à jour rendu par un appel : le tableau l'adopte tout de suite. */
  onState: (state: LabelState) => void;
  /** Phrase pour la zone d'état du tableau. */
  onAnnounce?: (text: string) => void;
  /** Pour l'essai de rendu statique : modification ou retrait ouverts d'emblée sur cette étiquette. */
  initialEdit?: string;
  initialRemove?: string;
}

export function KanbanLabelsDialog({ item, projectId, state, canEdit, project, onClose, onState, onAnnounce, initialEdit, initialRemove }: KanbanLabelsDialogProps) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState('bleu');
  const [editing, setEditing] = useState<string | null>(initialEdit ?? null);
  const [editName, setEditName] = useState(() => state.labels.find((l) => l.id === initialEdit)?.name ?? '');
  const [editColor, setEditColor] = useState(() => state.labels.find((l) => l.id === initialEdit)?.color ?? 'bleu');
  const canManage = canEdit && hasTeamRight(project, 'pilotage');
  const removeNote = teamRightNote(project, 'pilotage', 'delete');
  const [removing, setRemoving] = useState<string | null>(initialRemove ?? null);
  const mine = new Set(item ? labelsOfItem(state.labels, state.assignments, item.id).map((l) => l.id) : []);

  /** Un appel à la fois ; l'erreur est dite en français dans la fenêtre. */
  const run = async (fn: () => Promise<LabelState>): Promise<LabelState | null> => {
    if (busy) return null;
    setBusy(true);
    setError('');
    try {
      const next = await fn();
      onState(next);
      return next;
    } catch (e) {
      const err = toApiError(e);
      setError(err.reasons?.[0] ?? err.message);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (label: LabelRecord, on: boolean) => {
    if (!item) return;
    const next = await run(() => call(on ? 'label.attach' : 'label.detach', { itemId: item.id, labelId: label.id }));
    if (next && on) publishLabelPosed(projectId, item.id, label.id); // T12a : les règles « l'étiquette est posée » se réveillent (geste de la personne)
    if (next) onAnnounce?.((on ? attachedAnnounce : detachedAnnounce)(item.ref, label.name));
  };

  const create = async (e: FormEvent) => {
    e.preventDefault();
    const check = validateLabelName(name, state.labels);
    if (!check.ok) {
      setError(check.message);
      return;
    }
    // Créer puis poser sur la carte ouverte : un seul lot (DATA-01, D-351) ; un refus de la pose n'écrit pas non plus l'étiquette.
    let made: LabelRecord | undefined;
    const attach = !!item;
    const next = await run(() =>
      withBatch(async (c) => {
        const created = await c('label.create', { projectId, name: check.name, color });
        made = created.labels.find((l) => l.name === check.name && !state.labels.some((o) => o.id === l.id));
        if (!(attach && item && made)) return created;
        try {
          return await c('label.attach', { itemId: item.id, labelId: made.id });
        } catch (e) {
          // Le lot est annulé : l'étiquette n'est pas créée non plus, et c'est dit.
          const err = toApiError(e);
          throw new Error(`${(err.reasons?.[0] ?? err.message).replace(/[.\s]+$/, '')}. L’étiquette n’a pas été créée.`);
        }
      }),
    );
    if (!next) return;
    setName('');
    const posed = made as LabelRecord | undefined;
    if (attach && item && posed) {
      publishLabelPosed(projectId, item.id, posed.id);
      onAnnounce?.(attachedAnnounce(item.ref, posed.name));
    }
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const label = state.labels.find((l) => l.id === editing);
    if (!label) return;
    const check = validateLabelName(editName, state.labels.filter((l) => l.id !== label.id));
    if (!check.ok) {
      setError(check.message);
      return;
    }
    const next = await run(() => call('label.update', { projectId, id: label.id, name: check.name, color: editColor }));
    if (next) setEditing(null);
  };

  const removed = state.labels.find((l) => l.id === removing);
  const confirmRemove = async () => {
    if (!removed) return;
    const next = await run(() => call('label.remove', { projectId, id: removed.id }));
    if (next) setRemoving(null);
  };

  return (
    <Modal
      title={item ? labelsDialogTitle(item.ref) : LABELS_PROJECT_TITLE}
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={onClose}>
          {LABELS_CLOSE}
        </Button>
      }
    >
      {state.labels.length === 0 ? (
        <p className="muted" data-testid="labels-none">
          {LABELS_NONE}
        </p>
      ) : (
        <ul className="kanban-labels-list" aria-label={LABELS_LIST_TITLE}>
          {state.labels.map((l) => (
            <li key={l.id} className="kanban-labels-row" data-label-row={l.name}>
              {item ? (
                <label className="kanban-labels-pick">
                  <input type="checkbox" data-label-id={l.id} checked={mine.has(l.id)} disabled={!canEdit || busy} onChange={(e) => void toggle(l, e.target.checked)} />
                  <KanbanLabelChip label={l} />
                </label>
              ) : (
                <span className="kanban-labels-pick">
                  <KanbanLabelChip label={l} />
                </span>
              )}
              {canManage && (
                <span className="kanban-labels-actions">
                  <Button size="sm" data-testid="label-edit" aria-label={`${LABEL_EDIT} « ${l.name} »`} onClick={() => (setEditing(l.id), setEditName(l.name), setEditColor(displayColor(l.color)), setRemoving(null), setError(''))}>
                    {LABEL_EDIT}
                  </Button>
                  <Button size="sm" variant="ghost" data-testid="label-remove" title={removeNote ?? undefined} disabled={!!removeNote} aria-label={`${LABEL_REMOVE.replace('…', '')} « ${l.name} »`} onClick={() => (setRemoving(l.id), setEditing(null), setError(''))}>
                    {LABEL_REMOVE}
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {removed && (
        <div className="kanban-labels-confirm" data-testid="label-remove-confirm">
          <p>{removeAsk(removed.name, cardsWithLabel(state.assignments, removed.id))}</p>
          <div className="kanban-labels-actions">
            <Button variant="danger" size="sm" disabled={busy} onClick={() => void confirmRemove()}>
              {REMOVE_CONFIRM}
            </Button>
            <Button size="sm" onClick={() => setRemoving(null)}>
              {LABEL_CANCEL}
            </Button>
          </div>
        </div>
      )}

      {editing && state.labels.some((l) => l.id === editing) && (
        <form className="kanban-labels-edit" onSubmit={(e) => void save(e)}>
          <h3>{editTitle(state.labels.find((l) => l.id === editing)!.name)}</h3>
          <FormField label={NEW_LABEL_FIELD} htmlFor="kanban-label-edit-name">
            <input id="kanban-label-edit-name" type="text" value={editName} autoComplete="off" onChange={(e) => setEditName(e.target.value)} />
          </FormField>
          <KanbanColorChoice name="kanban-label-edit-color" value={editColor} onChange={(c) => setEditColor(c!)} />
          <div className="kanban-labels-actions">
            <Button type="submit" variant="primary" size="sm" disabled={busy}>
              {LABEL_SAVE}
            </Button>
            <Button size="sm" onClick={() => setEditing(null)}>
              {LABEL_CANCEL}
            </Button>
          </div>
        </form>
      )}

      {canEdit && (
        <form className="kanban-labels-new" onSubmit={(e) => void create(e)}>
          <h3>{NEW_LABEL}</h3>
          <FormField label={NEW_LABEL_FIELD} htmlFor="kanban-label-new-name">
            <input id="kanban-label-new-name" type="text" value={name} autoComplete="off" onChange={(e) => setName(e.target.value)} />
          </FormField>
          <KanbanColorChoice name="kanban-label-new-color" value={color} onChange={(c) => setColor(c!)} />
          <div className="kanban-labels-actions">
            <Button type="submit" variant="primary" size="sm" disabled={busy || !name.trim()} data-testid="label-create">
              {item ? createAndAttach(item.ref) : CREATE_ONLY}
            </Button>
          </div>
        </form>
      )}

      {!item && (
        <p className="muted small" data-testid="labels-pick-from-card">
          {LABELS_PICK_FROM_CARD}
        </p>
      )}

      {error && (
        <p className="kanban-labels-error small" role="alert" data-testid="labels-error">
          {error}
        </p>
      )}
    </Modal>
  );
}
