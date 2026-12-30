/**
 * Section « Réutiliser cette carte » de la fiche (T5a, UC-16, UC-37) : « Copier la carte ». La copie reprend le titre, les champs saisis,
 * les étiquettes et la liste à cocher (cases décochées) ; elle ne change ni la carte d'origine, ni une étape, ni la clôture (D-66). Elle
 * est rangée juste sous son original dans le premier tableau du projet qui contient le type de la carte (limite écrite : la fiche ne
 * connaît pas le tableau d'où elle a été ouverte) ; sans tableau lisible elle n'est pas rangée et la phrase le dit.
 * Absente : carte supprimée, copie reçue, projet en lecture seule (clos, archivé). Carte archivée : la
 * phrase dit de la restaurer d'abord. Le focus revient au bouton « Copier la carte » après la copie.
 * T5b : « Garder comme modèle de carte » (un modèle de carte garde le titre, les champs saisis, les noms d'étiquettes et les cases ; il appartient
 * au projet) ; le focus revient au bouton après l'enregistrement.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import './views/kanban-select.css';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { useQuery } from '../../api/hooks';
import { Sign } from '../../components/icons';
import { Button, FormField, Modal } from '../../components/ui';
import { MoreHelp } from '../../components/MoreHelp';
import { call, toApiError } from '../../api/client';
import { asNew } from '../../../core/domain/happened-fields';
import { cleanLine } from '../../../core/domain/board-paste';
import { TEMPLATE_TITLE_MAX } from '../../../core/domain/board-templates';
import { copyRecipe } from '../../../core/domain/card-copy';
import { isCreditNote } from '../../../core/procurement/credit-notes';
import { isCopy } from './copy-text';
import { planCopyPlacements, readCopySource, type CopyCall } from './views/card-copy-run';
import { SAVE_BUSY, SAVE_BUTTON, SAVE_CANCEL, SAVE_CONFIRM, SAVE_DONE, SAVE_EMPTY, SAVE_FIELD, SAVE_SAVE_FIRST, SAVE_TITLE, SAVE_TOO_LONG, saveFailed } from './views/kanban-template-messages';
import { COPY_ARCHIVED, COPY_BUSY, COPY_BUTTON, COPY_CLOSE, COPY_DATES, COPY_HELP, COPY_SAVE_FIRST, COPY_STEPS, OPEN_COPY, REUSE_HELP_TOGGLE, REUSE_TITLE, copyOutcome, openCopyName } from './views/kanban-card-copy-messages';
import { KanbanLimitConfirm } from './views/KanbanLimitDialog';
import { copyLimit } from './views/kanban-select-messages';
import { copyCards, useCopyBoard } from './views/use-card-copy';
import { useLimitGuard } from './views/use-limit-guard';
import { TRANSFER_ENTRY, TransferDialog } from './transfer/TransferDialog';
import { mergeableType } from '../../../core/merge/item-merge';
import { MERGE_CARD_ENTRY, MergeWithDialog } from './merge/MergeDialog';
import { KEEP_TASK_ENTRY, KeepTaskDialog } from './task-templates/KeepTaskDialog';
import { useArchiveState } from './views/use-archive-state';
import { itemWritable } from '../../../core/domain/project-writable';

export function CardReuse({ item, def, projectId, items, dirty, onOpenItem }: { item: Item; def: MethodDefinition; projectId: string; items: Item[]; dirty: boolean; onOpenItem?: ((id: string) => void) | undefined }) {
  const type = def.objectTypes.find((t) => t.key === item.typeKey);
  const project = useQuery(() => call('projects.get', { id: projectId }).then((d) => d?.project ?? null), [projectId]);
  const writable = !item.deletedAt && project.data != null && !isCopy(project.data) && itemWritable(project.data, def, item.typeKey);
  const board = useCopyBoard(projectId, def, item.typeKey, items, writable);
  const archive = useArchiveState({ projectId, viewKey: board.viewKey ?? undefined, readOnly: true, copy: false, skip: !writable || board.viewKey === null });
  const guard = useLimitGuard();
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [merging, setMerging] = useState(false);
  const [keeping, setKeeping] = useState(false);
  const actions = useRef<HTMLDivElement>(null);
  const focusCopy = () => actions.current?.querySelector<HTMLElement>('[data-testid="card-reuse-copy"]')?.focus();
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<{ text: string; copyId: string | null; ref: string } | null>(null);
  // D-360 : le bouton est désactivé pendant la copie ; le focus lui est rendu une fois réactivé (après le rendu), pas sur un
  // délai fixe qui, sur un poste chargé, tombait encore sur le bouton désactivé (focus perdu).
  const refocusCopy = useRef(false);
  useEffect(() => {
    if (busy || !refocusCopy.current) return;
    refocusCopy.current = false;
    focusCopy();
  }, [busy]);
  if (!writable || !type) return null;

  const archived = archive.archivedCards.has(item.id);
  const hasSteps = !!type.workflow;
  const copy = async () => {
    setBusy(true);
    setOutcome(null);
    try {
      const plan = board.input ? planCopyPlacements(board.input, [item.id]) : null;
      if (plan && plan.overLimit.length > 0 && !(await guard.ask(copyLimit(plan.overLimit.map((o) => ({ column: o.label, count: o.count, limit: o.limit })))))) return;
      const [result] = await copyCards([{ item: asNew(def, item), type }], plan);
      if (!result) return;
      const text = copyOutcome(result, { placementWanted: plan !== null, hidden: false }).text;
      setOutcome({ text, copyId: result.item?.id ?? null, ref: result.item?.ref ?? '' });
    } catch (e) {
      setOutcome({ text: e instanceof Error ? e.message : 'L’élément n’a pas été copié.', copyId: null, ref: '' });
    } finally {
      refocusCopy.current = true;
      setBusy(false);
    }
  };
  const focusSave = () => actions.current?.querySelector<HTMLElement>('[data-testid="card-reuse-save"]')?.focus();
  /** Enregistre le modèle : la recette de la carte (la même que la copie). Rend la phrase de résultat. */
  const saveTemplate = async (name: string): Promise<string> => {
    if (isCreditNote(item.fields)) throw new Error('Un avoir ne devient pas un modèle : il s’ajoute depuis sa facture, dans « Achats ».');
    const source = await readCopySource(call as unknown as CopyCall, item, type);
    const recipe = copyRecipe(asNew(def, item), type, source.labels.map((l) => l.name), source.entries);
    const labelNames = [...new Set(recipe.labelNames.map(cleanLine).filter((n) => n !== ''))];
    const entries = recipe.entries.map(cleanLine).filter((t) => t !== '');
    await call('board.saveTemplate', { projectId, typeKey: recipe.typeKey, title: name, fields: recipe.fields as never, labelNames, entries });
    return SAVE_DONE;
  };
  const openCopy = () => {
    if (!outcome?.copyId || !onOpenItem) return;
    // La fiche d'origine est remplacée : la nouvelle prend le clavier sur sa fenêtre (D-886).
    onOpenItem(outcome.copyId);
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
        onSave={() => {
          setSaveMessage('');
          setSaveOpen(true);
        }}
        saveMessage={saveMessage}
        onTransfer={() => setLeaving(true)}
        onKeep={type.traits.includes('meeting') ? undefined : () => setKeeping(true)}
        onMerge={mergeableType(def, item.typeKey) && itemWritable(project.data!, def, item.typeKey, 'delete') ? () => setMerging(true) : undefined}
        onOpenCopy={onOpenItem ? openCopy : undefined}
        onClose={() => {
          setOutcome(null);
          focusCopy();
        }}
      />
      {saveOpen && (
        <SaveTemplateDialog
          initialName={item.title}
          save={saveTemplate}
          onDone={(message) => {
            setSaveOpen(false);
            setSaveMessage(message);
            window.setTimeout(focusSave, 0);
          }}
          onCancel={() => {
            setSaveOpen(false);
            window.setTimeout(focusSave, 0);
          }}
        />
      )}
      {keeping && <KeepTaskDialog item={item} onClose={() => setKeeping(false)} />}
      {leaving && <TransferDialog projectId={projectId} itemIds={[item.id]} openMoved onClose={() => setLeaving(false)} />}
      {merging && <MergeWithDialog item={item} items={items} onClose={() => setMerging(false)} onMerged={(id) => id !== item.id && onOpenItem?.(id)} />}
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
  /** T5b : « Garder comme modèle de carte » et sa phrase de résultat. */
  onSave: () => void;
  saveMessage?: string | undefined;
  /** D-716 : modèle pour tous les projets, avec les sous-éléments. */
  onKeep?: (() => void) | undefined;
  /** D-637 : copier ou déplacer vers un autre projet. */
  onTransfer?: (() => void) | undefined;
  /** D-681 : fusionner avec un élément en double. */
  onMerge?: (() => void) | undefined;
}

/** Affichage pur de la section (essai de rendu statique) : états « archivée », « à enregistrer d'abord », « en cours », message de résultat. */
export function CardReuseView({ archived, hasSteps, dirty, busy, outcome, actionsRef, onCopy, onOpenCopy, onClose, onSave, saveMessage, onKeep, onTransfer, onMerge }: CardReuseViewProps) {
  return (
    <section className="card-reuse" data-testid="card-reuse" aria-labelledby="card-reuse-title">
      <h3 id="card-reuse-title">{REUSE_TITLE}</h3>
      {archived ? (
        <p className="small" data-testid="card-reuse-archived">
          {COPY_ARCHIVED}
        </p>
      ) : (
        <>
          {/* Reste de UX-N08 : l'explication est repliée, les gestes restent visibles ; le bouton « Copier » la cite toujours (aria-describedby). */}
          <MoreHelp label={REUSE_HELP_TOGGLE} testId="card-reuse-more">
            <p className="small muted" id="card-reuse-help">
              {COPY_HELP} {COPY_DATES}
              {hasSteps ? ` ${COPY_STEPS}` : ''}
            </p>
          </MoreHelp>
          <div className="card-reuse-actions" ref={actionsRef ?? null}>
            <Button onClick={onCopy} disabled={dirty || busy} aria-describedby={dirty ? 'card-reuse-why' : 'card-reuse-help'} {...(busy ? { 'aria-busy': true } : {})} data-testid="card-reuse-copy">
              {busy ? COPY_BUSY : COPY_BUTTON}
            </Button>
            <Button onClick={onSave} disabled={dirty || busy} aria-describedby={dirty ? 'card-reuse-save-why' : 'card-reuse-help'} data-testid="card-reuse-save">
              {SAVE_BUTTON}
            </Button>
            {onKeep && (
              <Button onClick={onKeep} disabled={dirty || busy} aria-describedby={dirty ? 'card-reuse-save-why' : undefined} data-testid="card-reuse-keep">
                {KEEP_TASK_ENTRY}
              </Button>
            )}
            {onTransfer && (
              <Button onClick={onTransfer} disabled={dirty || busy} aria-describedby={dirty ? 'card-reuse-why' : undefined} data-testid="card-reuse-transfer">
                {TRANSFER_ENTRY}
              </Button>
            )}
            {onMerge && (
              <Button onClick={onMerge} disabled={dirty || busy} aria-describedby={dirty ? 'card-reuse-why' : undefined} data-testid="card-reuse-merge">
                {MERGE_CARD_ENTRY}
              </Button>
            )}
          </div>
          {dirty && (
            <p className="small" id="card-reuse-save-why" data-testid="card-reuse-save-why">
              {SAVE_SAVE_FIRST}
            </p>
          )}
          {dirty && (
            <p className="small" id="card-reuse-why" data-testid="card-reuse-why">
              {COPY_SAVE_FIRST}
            </p>
          )}
        </>
      )}
      {saveMessage && (
        <p className="small" role="status" data-testid="card-reuse-save-status">
          {saveMessage}
        </p>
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
              <Sign kind="no" />
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

/** Petite fenêtre « Garder comme modèle de carte » : un seul champ, le nom (titre de la future carte), prérempli avec le titre de la carte. */
export function SaveTemplateDialog({ initialName, save, onDone, onCancel }: { initialName: string; save: (name: string) => Promise<string>; onDone: (message: string) => void; onCancel: () => void }) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const text = cleanLine(name);
    if (busy) return;
    if (text === '') return setError(SAVE_EMPTY);
    if (text.length > TEMPLATE_TITLE_MAX) return setError(SAVE_TOO_LONG);
    setError('');
    setBusy(true);
    try {
      onDone(await save(text));
    } catch (e) {
      setError(saveFailed(toApiError(e).message));
      setBusy(false);
    }
  };
  return (
    <Modal
      title={SAVE_TITLE}
      onClose={onCancel}
      footer={
        <>
          <Button onClick={onCancel}>{SAVE_CANCEL}</Button>
          <Button variant="primary" onClick={() => void submit()} disabled={busy} {...(busy ? { 'aria-busy': true } : {})} data-testid="save-template-confirm">
            {busy ? SAVE_BUSY : SAVE_CONFIRM}
          </Button>
        </>
      }
    >
      <div data-testid="save-template-dialog">
        <FormField label={SAVE_FIELD} htmlFor="save-template-name">
          <input id="save-template-name" type="text" value={name} autoComplete="off" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), void submit())} aria-invalid={error ? true : undefined} />
        </FormField>
        {error && (
          <p role="alert" className="small">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
