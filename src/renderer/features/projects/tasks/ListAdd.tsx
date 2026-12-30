/** Ajouter des éléments depuis la liste, sans ouvrir de fiche (D-561) : un titre et Entrée, ou plusieurs lignes collées. */
import { useRef, useState, type FormEvent } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { ObjectTypeDef, ViewDef } from '../../../../core/contracts/method';
import { initialFieldValues, missingRequired } from '../../../../core/domain/fields';
import { presetFields, type GroupPreset } from '../../../../core/domain/list-display';
import { undoNotSavedSentence } from '../../../api/atomic';
import { toApiError, withBatch } from '../../../api/client';
import { refusalText } from '../../../api/refusal';
import { plural } from '../../../components/text';
import { useToast } from '../../../components/toast';
import { afterRefusal, screenOwner, type UndoOutcome } from '../../../components/undo/last-gestures';
import { Button } from '../../../components/ui';
import type { ProjectContext } from '../../types';
import { addedOutsideList } from '../views/kanban-filter-messages';
import { staysInView, viewStartFields } from '../views/use-view-condition';
import { publishCardCreated } from '../views/rules-events';
import { NOTHING_ADDED, titlesPaste, undoAdded } from './add-titles';
import { skippedLine } from './use-task-gestures';

export interface ListAddProps {
  ctx: ProjectContext;
  types: readonly ObjectTypeDef[];
  preset: GroupPreset;
  /** Vue où l'on ajoute : ce que sa condition exige est rempli d'office (D-597). */
  view: ViewDef;
  /** Identifiant du champ : un seul formulaire d'ajout ouvert à la fois. */
  id: string;
  onClose: () => void;
}

export function ListAdd({ ctx, types, preset, view, id, onClose }: ListAddProps) {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [typeKey, setTypeKey] = useState(types[0]?.key ?? '');
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const type = types.find((t) => t.key === typeKey) ?? types[0];
  if (!type) return null;
  const start = viewStartFields(ctx, view, type.key);
  const fields = { ...start, ...presetFields(type, preset, types, start) };

  const undo = async (made: readonly Item[]): Promise<UndoOutcome> => {
    try {
      const { removed, skipped } = await undoAdded(withBatch, made);
      if (removed > 0) toast.success([`C’est annulé : ${plural(removed, 'élément mis', 'éléments mis')} à la corbeille.`, skippedLine(skipped)].filter(Boolean).join(' '));
      else toast.error('Rien n’a été annulé', [skippedLine(skipped)]);
    } catch (e) {
      const err = toApiError(e);
      toast.error('Rien n’a été annulé', [undoNotSavedSentence(err.message)]);
      return afterRefusal(err);
    }
  };
  const add = async (titles: readonly string[]) => {
    if (titles.length === 0 || running.current) return;
    if (missingRequired(type.fields, { ...initialFieldValues(type.fields, {}).values, ...fields }).length > 0) {
      if (titles.length > 1) return toast.error(NOTHING_ADDED, [`« ${type.label} » demande d’autres informations : ajoutez une ligne à la fois.`]);
      ctx.createItem(type.key, { title: titles[0]!, fields, ...(preset.phase ? { phase: preset.phase } : {}) });
      if (preset.labelId) toast.info('Posez l’étiquette de ce groupe après avoir créé l’élément.');
      return onClose();
    }
    running.current = true;
    setBusy(true);
    try {
      const made = await withBatch(async (call) => {
        const items: Item[] = [];
        for (const t of titles) items.push(await call('items.create', { projectId: ctx.project.id, typeKey: type.key, title: t, fields, ...(preset.phase ? { phase: preset.phase } : {}) }));
        if (preset.labelId) await call('label.setOnCards', { projectId: ctx.project.id, labelId: preset.labelId, itemIds: items.map((i) => i.id), attached: true });
        return items;
      });
      for (const i of made) publishCardCreated(ctx.project.id, i.id);
      if (made.length > 1) toast.success(`${plural(made.length, 'élément ajouté', 'éléments ajoutés')}.`, { actions: [{ label: 'Annuler', run: () => undo(made) }], owner: screenOwner() });
      const hidden = made.filter((i) => !staysInView(ctx, view, i)).length;
      if (hidden > 0) toast.info(addedOutsideList(hidden));
      setTitle('');
      input.current?.focus();
    } catch (e) {
      toast.error(NOTHING_ADDED, [refusalText(toApiError(e))]);
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void add(title.trim() ? [title.trim()] : []);
  };
  return (
    <form
      className="list-add"
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        onClose();
      }}
    >
      {types.length > 1 && (
        <select aria-label="Quoi ajouter" value={type.key} onChange={(e) => setTypeKey(e.target.value)}>
          {types.map((t) => (
            <option key={t.key} value={t.key}>
              {t.label}
            </option>
          ))}
        </select>
      )}
      <label className="sr-only" htmlFor={id}>
        Nouvelle ligne : titre
      </label>
      <input
        id={id}
        ref={input}
        type="text"
        maxLength={500}
        autoFocus
        autoComplete="off"
        placeholder="Titre, puis Entrée"
        value={title}
        readOnly={busy}
        onChange={(e) => setTitle(e.target.value)}
        onPaste={(e) => {
          const read = titlesPaste(e);
          if (!read) return;
          e.preventDefault();
          if (running.current) toast.error(NOTHING_ADDED, ['Un ajout est en cours : collez de nouveau dans un instant.']);
          else if ('why' in read) toast.error(NOTHING_ADDED, [read.why]);
          else void add(read.lines);
        }}
      />
      <Button type="submit" size="sm" disabled={busy || !title.trim()}>
        Ajouter
      </Button>
      <Button size="sm" variant="ghost" onClick={onClose}>
        Fermer
      </Button>
    </form>
  );
}
