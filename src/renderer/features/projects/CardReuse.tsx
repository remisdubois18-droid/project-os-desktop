/**
 * Section « Réutiliser cette carte » de la fiche (T5a, UC-16, UC-37) : « Copier la carte ». La copie reprend le titre, les champs saisis,
 * les étiquettes et la liste à cocher (cases décochées) ; elle ne change ni la carte d'origine, ni une étape, ni la clôture (D-66). Elle
 * est rangée juste sous son original dans le premier tableau du projet qui contient le type de la carte (limite écrite : la fiche ne
 * connaît pas le tableau d'où elle a été ouverte) ; sans tableau lisible elle n'est pas rangée et la phrase le dit.
 * Absente : carte supprimée, copie reçue, projet en lecture seule (clos, archivé), compte sans droit de créer. Carte archivée : la
 * phrase dit de la restaurer d'abord. Le focus revient au bouton « Copier la carte » après la copie.
 */
import { useRef, useState, type RefObject } from 'react';
import './views/kanban-select.css';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { useQuery } from '../../api/hooks';
import { callIfAllowed } from '../../components/permissions';
import { Button } from '../../components/ui';
import { isCopy } from './copy-text';
import { planCopyPlacements } from './views/card-copy-run';
import { COPY_ARCHIVED, COPY_BUSY, COPY_BUTTON, COPY_CLOSE, COPY_DATES, COPY_HELP, COPY_SAVE_FIRST, COPY_STEPS, OPEN_COPY, REUSE_TITLE, copyOutcome, openCopyName } from './views/kanban-card-copy-messages';
import { KanbanLimitConfirm } from './views/KanbanLimitDialog';
import { copyLimit } from './views/kanban-select-messages';
import { copyCards, useCopyBoard, useCopyRights } from './views/use-card-copy';
import { useLimitGuard } from './views/use-limit-guard';
import { useArchiveState } from './views/use-archive-state';

export function CardReuse({ item, def, projectId, items, dirty, onOpenItem }: { item: Item; def: MethodDefinition; projectId: string; items: Item[]; dirty: boolean; onOpenItem?: ((id: string) => void) | undefined }) {
  const type = def.objectTypes.find((t) => t.key === item.typeKey);
  const project = useQuery(() => callIfAllowed('projects.get', { id: projectId }, projectId).then((d) => d?.project ?? null), [projectId]);
  const writable = !item.deletedAt && project.data != null && !isCopy(project.data) && project.data.status === 'active';
  const rights = useCopyRights(projectId, !writable);
  const board = useCopyBoard(projectId, def, item.typeKey, items, writable && rights.create);
  const archive = useArchiveState({ projectId, viewKey: board.viewKey ?? undefined, readOnly: true, copy: false, skip: !writable || board.viewKey === null });
  const guard = useLimitGuard();
  const actions = useRef<HTMLDivElement>(null);
  const focusCopy = () => actions.current?.querySelector<HTMLElement>('[data-testid="card-reuse-copy"]')?.focus();
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<{ text: string; copyId: string | null; ref: string } | null>(null);
  if (!writable || !rights.ready || !rights.create || !type) return null;

  const archived = archive.archivedCards.has(item.id);
  const hasSteps = !!type.workflow;
  const copy = async () => {
    setBusy(true);
    setOutcome(null);
    try {
      const plan = board.input ? planCopyPlacements(board.input, [item.id]) : null;
      if (plan && plan.overLimit.length > 0 && !(await guard.ask(copyLimit(plan.overLimit.map((o) => ({ column: o.label, count: o.count, limit: o.limit })))))) return;
      const [result] = await copyCards([{ item, type }], plan, rights.rights);
      if (!result) return;
      const text = copyOutcome(result, { placementWanted: plan !== null, hidden: false }).text;
      setOutcome({ text, copyId: result.item?.id ?? null, ref: result.item?.ref ?? '' });
    } catch (e) {
      setOutcome({ text: e instanceof Error ? e.message : 'La carte n’a pas été copiée.', copyId: null, ref: '' });
    } finally {
      setBusy(false);
      window.setTimeout(focusCopy, 0);
    }
  };
  const openCopy = () => {
    if (!outcome?.copyId || !onOpenItem) return;
    onOpenItem(outcome.copyId);
    // La fiche d'origine est remplacée : le focus va au titre de la nouvelle fiche, dès qu'il existe.
    let tries = 0;
    const attempt = () => {
      const title = document.getElementById('item-title');
      if (title) title.focus();
      else if (++tries < 30) window.setTimeout(attempt, 50);
    };
    window.setTimeout(attempt, 50);
  };
  return (
    <>
      <CardReuseView
        archived={archived}
        hasSteps={hasSteps}
        dirty={dirty}
        busy={busy}
        outcome={outcome}
        actionsRef={actions}
        onCopy={() => void copy()}
        onOpenCopy={onOpenItem ? openCopy : undefined}
        onClose={() => {
          setOutcome(null);
          focusCopy();
        }}
      />
      {guard.pending !== null && <KanbanLimitConfirm sentence={guard.pending} onConfirm={() => guard.answer(true)} onCancel={() => guard.answer(false)} />}
    </>
  );
}

export interface CardReuseViewProps {
  archived: boolean;
  hasSteps: boolean;
  dirty: boolean;
  busy: boolean;
  outcome: { text: string; copyId: string | null; ref: string } | null;
  actionsRef?: RefObject<HTMLDivElement | null> | undefined;
  onCopy: () => void;
  onOpenCopy?: (() => void) | undefined;
  onClose: () => void;
}

/** Affichage pur de la section (essai de rendu statique) : états « archivée », « à enregistrer d'abord », « en cours », message de résultat. */
export function CardReuseView({ archived, hasSteps, dirty, busy, outcome, actionsRef, onCopy, onOpenCopy, onClose }: CardReuseViewProps) {
  return (
    <section className="card-reuse" data-testid="card-reuse" aria-labelledby="card-reuse-title">
      <h3 id="card-reuse-title">{REUSE_TITLE}</h3>
      {archived ? (
        <p className="small" data-testid="card-reuse-archived">
          {COPY_ARCHIVED}
        </p>
      ) : (
        <>
          <p className="small muted" id="card-reuse-help">
            {COPY_HELP} {COPY_DATES}
            {hasSteps ? ` ${COPY_STEPS}` : ''}
          </p>
          <div className="card-reuse-actions" ref={actionsRef ?? null}>
            <Button onClick={onCopy} disabled={dirty || busy} aria-describedby={dirty ? 'card-reuse-why' : 'card-reuse-help'} {...(busy ? { 'aria-busy': true } : {})} data-testid="card-reuse-copy">
              {busy ? COPY_BUSY : COPY_BUTTON}
            </Button>
          </div>
          {dirty && (
            <p className="small" id="card-reuse-why" data-testid="card-reuse-why">
              {COPY_SAVE_FIRST}
            </p>
          )}
        </>
      )}
      <div role="status" aria-live="polite" data-testid="card-reuse-status">
        {outcome && (
          <div className="card-reuse-message">
            <p>{outcome.text}</p>
            {outcome.copyId && onOpenCopy && (
              <Button size="sm" onClick={onOpenCopy} aria-label={openCopyName(outcome.ref)} data-testid="card-reuse-open">
                {OPEN_COPY}
              </Button>
            )}
            <Button size="sm" onClick={onClose} aria-label={COPY_CLOSE} data-testid="card-reuse-close">
              ×
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
