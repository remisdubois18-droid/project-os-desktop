/** Fenêtre « Affichage » (D-551) : regroupements, contenu des cartes, et affichages gardés sous un nom. Chaque choix se voit aussitôt. */
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import type { BoardSavedView, BoardViewConfig } from '../../../../core/contracts/api/boards';
import type { AxisChoice } from '../../../../core/domain/board-axes';
import { CARD_DETAILS, EXTRA_FIELDS_MAX, sameDisplay, type BoardDisplay, type CardDetail, type FieldChoice } from '../../../../core/domain/board-display';
import { VIEWS_PER_BOARD_MAX, VIEW_NAME_MAX, validateViewName } from '../../../../core/domain/board-look';
import { call, toApiError } from '../../../api/client';
import { Button, FormField, Modal } from '../../../components/ui';
import './kanban-look.css';

export const DISPLAY_BUTTON = 'Affichage';

export const DETAIL_LABEL: Record<CardDetail, string> = {
  cover: 'Couverture',
  labels: 'Étiquettes',
  ref: 'Référence',
  type: 'Type',
  due: 'Échéance',
  priority: 'Priorité',
  person: 'Responsable',
  checklist: 'Cases à cocher',
  counts: 'Description, commentaires, pièces jointes',
  since: 'Jours dans le statut actuel',
};

export interface KanbanDisplayDialogProps {
  projectId: string;
  viewKey: string;
  display: BoardDisplay;
  onChange: (next: BoardDisplay) => void;
  /** Affichage de départ, choisi par la méthode ou celui de l'application. */
  start: BoardDisplay;
  axes: readonly AxisChoice[];
  fields: readonly FieldChoice[];
  sums: readonly FieldChoice[];
  /** Le tableau a des statuts : la carte peut dire depuis quand elle y est. */
  hasStates: boolean;
  views: readonly BoardSavedView[];
  /** Affichage et filtre en cours, tels qu'ils seraient gardés. */
  config: BoardViewConfig;
  /** Garder, renommer ou supprimer un affichage : projet modifiable. */
  canSave: boolean;
  /** Pourquoi « Supprimer » un affichage est grisé ; `null` : permis. */
  removeNote?: string | null;
  onApply: (view: BoardSavedView) => void;
  onClose: () => void;
}

export function KanbanDisplayDialog({ projectId, viewKey, display, onChange, start, axes, fields, sums, hasStates, views, config, canSave, removeNote = null, onApply, onClose }: KanbanDisplayDialogProps) {
  const id = useId();
  const set = (patch: Partial<BoardDisplay>) => onChange({ ...display, ...patch });
  const axisOptions = (other: string | null) =>
    axes
      .filter((a) => a.key !== other)
      .map((a) => (
        <option key={a.key} value={a.key}>
          {a.label}
        </option>
      ));
  return (
    <Modal
      title="Affichage du tableau"
      onClose={onClose}
      footer={
        <>
          <Button disabled={sameDisplay(display, start)} data-testid="kanban-display-reset" onClick={() => onChange(start)}>
            Revenir à l’affichage de départ
          </Button>
          <Button variant="primary" onClick={onClose}>
            Fermer
          </Button>
        </>
      }
    >
      <div className="kanban-form">
        <p className="small muted">Ces choix changent ce que vous voyez, jamais les cartes.</p>
        <FormField label="Lignes" htmlFor={`${id}-lanes`}>
          <select id={`${id}-lanes`} data-testid="kanban-display-lanes" value={display.lanes ?? ''} onChange={(e) => set({ lanes: e.target.value || null })}>
            <option value="">Aucune</option>
            {axisOptions(display.columns)}
          </select>
        </FormField>
        <FormField label="Colonnes" htmlFor={`${id}-columns`}>
          <select id={`${id}-columns`} data-testid="kanban-display-columns" value={display.columns ?? ''} onChange={(e) => set({ columns: e.target.value || null })}>
            <option value="">Celles du tableau</option>
            {axisOptions(display.lanes)}
          </select>
        </FormField>
        {(display.lanes || display.columns) && (
          <label className="kanban-form-check">
            <input type="checkbox" checked={display.hideEmpty} onChange={(e) => set({ hideEmpty: e.target.checked })} />
            Cacher les groupes sans carte
          </label>
        )}
        <fieldset className="kanban-form-choices">
          <legend>Sur les cartes</legend>
          {CARD_DETAILS.filter((d) => d !== 'since' || hasStates).map((d) => (
            <label key={d}>
              <input type="checkbox" data-detail={d} checked={!display.hidden.includes(d)} onChange={(e) => set({ hidden: e.target.checked ? display.hidden.filter((x) => x !== d) : [...display.hidden, d] })} />
              {axes.find((a) => a.key === d)?.label ?? DETAIL_LABEL[d]}
            </label>
          ))}
          <label>
            <input type="checkbox" data-testid="kanban-display-compact" checked={display.compact} onChange={(e) => set({ compact: e.target.checked })} />
            Cartes serrées
          </label>
        </fieldset>
        {fields.length > 0 && (
          <details className="kanban-form-more" open={display.fields.length > 0}>
            <summary>Autres champs ({EXTRA_FIELDS_MAX} au plus)</summary>
            <div className="kanban-form-choices">
              {fields.map((f) => {
                const on = display.fields.includes(f.key);
                return (
                  <label key={f.key}>
                    <input type="checkbox" data-extra-field={f.key} checked={on} disabled={!on && display.fields.length >= EXTRA_FIELDS_MAX} onChange={(e) => set({ fields: e.target.checked ? [...display.fields, f.key] : display.fields.filter((k) => k !== f.key) })} />
                    {f.label}
                  </label>
                );
              })}
            </div>
          </details>
        )}
        {sums.length > 0 && (
          <FormField label="Total en tête de colonne" htmlFor={`${id}-sum`}>
            <select id={`${id}-sum`} data-testid="kanban-display-sum" value={display.sum ?? ''} onChange={(e) => set({ sum: e.target.value || null })}>
              <option value="">Aucun</option>
              {sums.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>
          </FormField>
        )}
        {(canSave || views.length > 0) && <SavedViews projectId={projectId} viewKey={viewKey} views={views} config={config} canSave={canSave} removeNote={removeNote} onApply={onApply} />}
      </div>
    </Modal>
  );
}

function SavedViews({ projectId, viewKey, views, config, canSave, removeNote, onApply }: Pick<KanbanDisplayDialogProps, 'projectId' | 'viewKey' | 'views' | 'config' | 'canSave' | 'onApply'> & { removeNote: string | null }) {
  const id = useId();
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const box = useRef<HTMLElement>(null);
  /** Le bouton pressé vient d'être remplacé : le focus va à ce qui prend sa place dans la ligne, sinon au bas de la partie. */
  const goTo = (viewId: string, target: string) =>
    requestAnimationFrame(() => (box.current?.querySelector<HTMLElement>(`[data-view-id="${viewId}"] ${target}`) ?? box.current?.querySelector<HTMLElement>('ul button, input'))?.focus());
  const endEdit = (viewId: string) => {
    setEditing(null);
    goTo(viewId, '[data-gesture="rename"]');
  };
  const keep = (viewId: string) => {
    setRemoving(null);
    goTo(viewId, '[data-gesture="remove"]');
  };
  /** Vue supprimée : sa ligne part à la relecture ; le focus va à une autre vue, sinon au nom à donner. */
  const afterRemove = (viewId: string) => {
    setRemoving(null);
    const at = views.findIndex((v) => v.id === viewId);
    const near = views[at + 1] ?? views[at - 1];
    if (near) goTo(near.id, '[data-gesture="remove"]');
    else requestAnimationFrame(() => box.current?.querySelector<HTMLElement>('input[type="text"]')?.focus());
  };
  /** Échap ne quitte que le renommage ou la question, pas la fenêtre. */
  const onEscape = (leave: () => void) => (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    leave();
  };
  const run = async (write: () => Promise<unknown>, after?: () => void) => {
    setBusy(true);
    setError('');
    try {
      await write();
      after?.();
    } catch (e) {
      const err = toApiError(e);
      setError(err.reasons?.[0] ?? err.message);
    } finally {
      setBusy(false);
    }
  };
  const save = (raw: string, view?: BoardSavedView) => {
    const check = validateViewName(raw, views.filter((v) => v.id !== view?.id));
    if (!check.ok) return setError(check.message);
    void run(
      () => call('board.saveView', { projectId, viewKey, ...(view ? { id: view.id } : {}), name: check.name, config: view ? view.config : config }),
      () => (view ? endEdit(view.id) : setName('')),
    );
  };
  const start = views.find((v) => v.isDefault)?.id ?? '';
  return (
    <section ref={box} className="kanban-views-edit" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>Vues enregistrées</h3>
      <p className="small muted">Une vue enregistrée retient aussi le filtre en cours.</p>
      {views.length > 0 && (
        <ul>
          {views.map((v) => (
            <li key={v.id} data-view-id={v.id} {...(editing?.id === v.id ? { onKeyDown: onEscape(() => endEdit(v.id)) } : removing === v.id ? { onKeyDown: onEscape(() => keep(v.id)) } : {})}>
              {editing?.id === v.id ? (
                <input aria-label={`Nouveau nom de « ${v.name} »`} value={editing.name} maxLength={VIEW_NAME_MAX} autoFocus onChange={(e) => setEditing({ id: v.id, name: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && save(editing.name, v)} />
              ) : (
                <span>{v.name}</span>
              )}
              <span className="kanban-views-actions">
                {editing?.id === v.id ? (
                  <>
                    <Button size="sm" variant="primary" disabled={busy} onClick={() => save(editing.name, v)}>
                      Enregistrer
                    </Button>
                    <Button size="sm" onClick={() => endEdit(v.id)}>
                      Annuler
                    </Button>
                  </>
                ) : removing === v.id ? (
                  <span className="kanban-views-actions" role="group" aria-label="Supprimer cette vue ?" tabIndex={-1} data-gesture="confirm">
                    <span className="small">Supprimer cette vue ?</span>
                    <Button size="sm" variant="danger" disabled={busy} data-testid="kanban-view-remove-confirm" onClick={() => void run(() => call('board.removeView', { projectId, viewKey, id: v.id }), () => afterRemove(v.id))}>
                      Supprimer
                    </Button>
                    <Button size="sm" onClick={() => keep(v.id)}>
                      Annuler
                    </Button>
                  </span>
                ) : (
                  <>
                    <Button size="sm" aria-label={`Afficher « ${v.name} »`} onClick={() => onApply(v)}>
                      Afficher
                    </Button>
                    {canSave && (
                      <>
                        <Button size="sm" variant="ghost" disabled={busy} aria-label={`Remplacer « ${v.name} » par ce qui est à l’écran`} onClick={() => void run(() => call('board.saveView', { projectId, viewKey, id: v.id, name: v.name, config }))}>
                          Remplacer
                        </Button>
                        <Button size="sm" variant="ghost" data-gesture="rename" aria-label={`Renommer « ${v.name} »`} onClick={() => setEditing({ id: v.id, name: v.name })}>
                          Renommer
                        </Button>
                        <Button size="sm" variant="ghost" disabled={!!removeNote} title={removeNote ?? undefined} data-gesture="remove" aria-label={`Supprimer « ${v.name} »`} onClick={() => { setRemoving(v.id); goTo(v.id, '[data-gesture="confirm"]'); }}>
                          Supprimer
                        </Button>
                      </>
                    )}
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {canSave && views.length < VIEWS_PER_BOARD_MAX && (
        <form
          className="kanban-views-new"
          onSubmit={(e) => {
            e.preventDefault();
            save(name);
          }}
        >
          <FormField label="Enregistrer cette vue sous le nom" htmlFor={`${id}-name`}>
            <input id={`${id}-name`} data-testid="kanban-view-name" type="text" value={name} maxLength={VIEW_NAME_MAX} autoComplete="off" onChange={(e) => setName(e.target.value)} />
          </FormField>
          <Button type="submit" disabled={busy || name.trim() === ''} data-testid="kanban-view-save">
            Enregistrer la vue
          </Button>
        </form>
      )}
      {canSave && views.length > 0 && (
        <FormField label="À l’ouverture de l’application, afficher" htmlFor={`${id}-start`}>
          <select id={`${id}-start`} data-testid="kanban-view-default" value={start} disabled={busy} onChange={(e) => void run(() => call('board.setDefaultView', { projectId, viewKey, id: e.target.value || null }))}>
            <option value="">Le dernier affichage utilisé</option>
            {views.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </FormField>
      )}
      {error && (
        <p className="kanban-form-error small" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

/** Affichages gardés, à choisir d'un clic au-dessus du tableau. */
export function KanbanViewsRow({ views, current, onApply }: { views: readonly BoardSavedView[]; current: string | null; onApply: (view: BoardSavedView) => void }) {
  if (views.length === 0) return null;
  return (
    <div className="kanban-views" role="group" aria-label="Vues enregistrées" data-testid="kanban-views">
      {views.map((v) => (
        <button key={v.id} type="button" aria-pressed={v.id === current} onClick={() => onApply(v)}>
          {v.name}
        </button>
      ))}
    </div>
  );
}
