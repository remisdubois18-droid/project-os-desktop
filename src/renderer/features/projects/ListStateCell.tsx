/**
 * Statut cliquable dans la Liste (audit du 18/12/2026, PAR-06) : la pastille du statut ouvre un petit menu des statuts possibles, comme le
 * glisser du Kanban, sans ouvrir la fiche. Les passages viennent du noyau (`items.availableTransitions`, lus quand la souris ou le clavier
 * arrive sur la pastille) : un passage refusé est grisé avec ses raisons ; un passage qui demande un commentaire ouvre la petite fenêtre du
 * Kanban (mêmes libellés que la fiche) ; une exception justifiée se fait dans la fiche (« Ouvrir la fiche », en bas du menu).
 * Projet en lecture (clos, archivé, copie) ou élément sans statut : la pastille reste un simple texte.
 */
import { useRef, useState } from 'react';
import type { Item, TransitionOption } from '../../../core/contracts/entities';
import type { WorkflowDef } from '../../../core/contracts/method';
import { findState } from '../../../core/domain/method-model';
import { call, toApiError } from '../../api/client';
import { MenuButton, type MenuEntry } from '../../components/Menu';
import { useToast } from '../../components/toast';
import { StateBadge } from './StateBadge';
import { publishStatusReached } from './status-repeat/status-events';
import { KanbanTransitionDialog } from './views/KanbanTransitionDialog';
import './item-sheet.css';

export const LIST_STATE_LOADING = 'Lecture des statuts possibles…';
export const LIST_STATE_NONE = 'Aucun autre statut possible.';
export const LIST_STATE_OPEN = 'Ouvrir la fiche';
export const LIST_STATE_BUSY = 'Enregistrement du statut en cours.';
/** Nom du bouton : il commence par le texte visible (le statut), règle d'accessibilité « label-content-name-mismatch ». */
export const listStateLabel = (ref: string, state: string): string => `${state} : changer le statut de ${ref}`;

/** Entrées du menu (fonction pure, essais) : un passage par statut, la raison d'un refus, puis « Ouvrir la fiche ». */
export function listStateEntries(options: readonly TransitionOption[] | null, failed: string | null, run: (t: TransitionOption) => void, open: () => void, busy = false): MenuEntry[] {
  const entries: MenuEntry[] = [];
  if (failed !== null) entries.push({ key: 'failed', label: failed, disabled: 'Ouvrez la fiche pour changer le statut.', onSelect: () => undefined });
  else if (options === null) entries.push({ key: 'loading', label: LIST_STATE_LOADING, disabled: 'Patientez un instant.', onSelect: () => undefined });
  else if (options.length === 0) entries.push({ key: 'none', label: LIST_STATE_NONE, disabled: 'La méthode du projet ne prévoit pas d’autre statut à partir de celui-ci.', onSelect: () => undefined });
  for (const t of options ?? []) {
    entries.push({
      key: t.to,
      label: t.label,
      testId: `list-state-to-${t.to}`,
      ...(busy ? { disabled: LIST_STATE_BUSY } : t.allowed ? {} : { disabled: t.reasons.join(' ') || 'Ce passage n’est pas possible.' }),
      onSelect: () => run(t),
    });
  }
  entries.push({ key: 'open', label: LIST_STATE_OPEN, separatorBefore: true, testId: 'list-state-open', onSelect: open });
  return entries;
}

export function ListStateCell({ item, workflow, readOnly, onOpen }: { item: Item; workflow: WorkflowDef | undefined; readOnly: boolean; onOpen: () => void }) {
  const state = findState(workflow, item.state);
  if (!workflow || !state || readOnly || item.deletedAt || item.copy) return <StateBadge workflow={workflow} state={item.state} />;
  return <ListStateMenu item={item} workflow={workflow} stateLabel={state.label} onOpen={onOpen} />;
}

function ListStateMenu({ item, workflow, stateLabel, onOpen }: { item: Item; workflow: WorkflowDef; stateLabel: string; onOpen: () => void }) {
  const toast = useToast();
  const [loaded, setLoaded] = useState<{ rev: number; options: TransitionOption[] | null; failed: string | null } | null>(null);
  const [comment, setComment] = useState<TransitionOption | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cell = useRef<HTMLSpanElement>(null);
  const current = loaded !== null && loaded.rev === item.rev ? loaded : null;
  /** Le focus était sur l'entrée « Lecture… », remplacée à l'arrivée des statuts : il passe à la première entrée du menu. */
  const refocus = () =>
    window.requestAnimationFrame(() => {
      const active = document.activeElement;
      if (!active || active === document.body || !active.isConnected) cell.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    });
  // Lecture au survol, à l'arrivée du focus, au clic et aux touches du bouton (ouverture du menu, même après un changement de statut).
  const load = () => {
    if (current !== null) return;
    const rev = item.rev;
    setLoaded({ rev, options: null, failed: null });
    call('items.availableTransitions', { id: item.id }).then(
      (options) => {
        setLoaded({ rev, options, failed: null });
        refocus();
      },
      (e) => {
        setLoaded({ rev, options: null, failed: toApiError(e).message });
        refocus();
      },
    );
  };
  const write = async (t: TransitionOption, text?: string) => {
    setBusy(true);
    setError(null);
    try {
      const r = await call('items.transition', { id: item.id, rev: item.rev, to: t.to, ...(text ? { comment: text } : {}) });
      toast.success(`${r.ref} : ${findState(workflow, r.state)?.label ?? r.state}`);
      publishStatusReached({ projectId: r.projectId, itemId: r.id, state: r.state });
      setComment(null);
    } catch (e) {
      const message = toApiError(e).message;
      if (comment) setError(message);
      else toast.error(`« ${t.label} » n’a pas été enregistré`, [message]);
    } finally {
      setBusy(false);
      setLoaded(null);
    }
  };
  const run = (t: TransitionOption) => {
    if (busy) return;
    if (t.commentRequired) {
      setError(null);
      setComment(t);
    } else void write(t);
  };
  const to = comment ? findState(workflow, comment.to)?.label ?? comment.to : '';
  return (
    <span className="list-state-cell" ref={cell} onPointerEnter={load} onFocus={load} onPointerDownCapture={load} onKeyDownCapture={load}>
      <MenuButton
        size="sm"
        floating
        testId="list-state-button"
        ariaLabel={listStateLabel(item.ref, stateLabel)}
        label={
          <>
            <StateBadge workflow={workflow} state={item.state} />
            <span aria-hidden="true" className="list-state-caret">
              ▾
            </span>
          </>
        }
        entries={listStateEntries(current?.options ?? null, current?.failed ?? null, run, onOpen, busy)}
      />
      {comment && (
        <KanbanTransitionDialog
          kind="comment"
          cardRef={item.ref}
          fromLabel={stateLabel}
          toLabel={to}
          optionLabel={comment.label}
          columnLabel=""
          reasons={[]}
          derogable={false}
          busy={busy}
          error={error}
          onSubmit={(text) => void write(comment, text)}
          onDerogate={() => undefined}
          onClose={() => setComment(null)}
        />
      )}
    </span>
  );
}
