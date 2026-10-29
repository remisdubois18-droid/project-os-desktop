/**
 * Ajout rapide d'une carte au bas d'une colonne du tableau (D1A, UC-16) : on tape le titre, Entrée crée la carte et le champ
 * reste ouvert pour la suivante. La carte est créée à l'état de départ du flux (aucune règle de la méthode n'est contournée) ;
 * pour une autre colonne, un changement d'état suit, sans position (la carte neuve est la dernière : elle arrive en bas). Les
 * deux écritures ne sont pas atomiques : si la seconde est refusée, la carte reste dans la première colonne et l'écran le dit.
 * Un type dont un champ est obligatoire passe par la fiche complète, titre déjà saisi.
 */
import { useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { ViewDef } from '../../../../core/contracts/method';
import { initialFieldValues, missingRequired } from '../../../../core/domain/fields';
import { findType } from '../../../../core/domain/method-model';
import { call, toApiError } from '../../../api/client';
import { Button } from '../../../components/ui';
import { useToast } from '../../../components/toast';
import type { ProjectContext } from '../../types';
import { addedNotPlaced } from './kanban-columns-messages';
import { addedInFirstColumn, needsFullSheet, QUICK_ADD_CANCEL, QUICK_ADD_FIELD, QUICK_ADD_FULL, QUICK_ADD_OPEN, QUICK_ADD_SUBMIT, QUICK_ADD_TYPE, titleTooLong } from './kanban-messages';

/** Même borne que `items.create` (contrat). */
const TITLE_MAX = 500;

export interface KanbanQuickAddProps {
  ctx: ProjectContext;
  view: ViewDef;
  /** Colonne où la carte doit arriver, son libellé, et la colonne de départ du flux avec son libellé. */
  state: string;
  stateLabel: string;
  initial: string;
  initialLabel: string;
  /** Noms affichés complets des deux colonnes quand elles sont renommées (D1B) ; sinon le libellé entre guillemets. */
  stateShown?: string | null;
  initialShown?: string | null;
  /** Tableau libre : colonne où ranger la carte créée (`board.placeCard`) ; `first` : c'est la première colonne, où elle arrive d'elle-même. */
  place?: { columnId: string; first: boolean };
  /** Copie partielle, projet clôturé ou archivé : rien n'est proposé. */
  readOnly: boolean;
  /** Pour l'essai de rendu statique : le champ est ouvert d'emblée. */
  defaultOpen?: boolean;
  /** Rappel après la création de la carte : `placed` dit si elle est dans la colonne visée (le tableau dit si le filtre la masque, ou si la limite est atteinte). */
  onCreated?: (item: Item, placed: boolean) => void;
  /**
   * Demande confirmation avant de créer la carte quand la colonne visée est déjà à sa limite (D2a) : rend `false` pour ne rien créer.
   * Trois chemins y échappent (limites écrites) : type à champ obligatoire (fiche complète), colonne autre que la première (créée
   * puis déplacée : la première colonne reçoit la carte le temps du geste), passage refusé (la carte reste dans la première colonne).
   */
  confirmBefore?: (title: string) => Promise<boolean>;
}

export function KanbanQuickAdd({ ctx, view, state, stateLabel, initial, initialLabel, stateShown, initialShown, place, readOnly, defaultOpen = false, onCreated, confirmBefore }: KanbanQuickAddProps) {
  const toast = useToast();
  const def = ctx.method.definition;
  const types = view.typeKeys.map((k) => findType(def, k)).filter((t): t is NonNullable<typeof t> => !!t);
  const [open, setOpen] = useState(defaultOpen);
  const [title, setTitle] = useState('');
  // Le type choisi appartient au tableau où il a été choisi : la page réutilise cet écran quand on passe à un autre tableau du même
  // projet, et le type d'un tableau n'est pas forcément dans l'autre.
  const [chosen, setChosen] = useState<{ viewKey: string; typeKey: string } | null>(null);
  const typeKey = chosen && chosen.viewKey === view.key && types.some((t) => t.key === chosen.typeKey) ? chosen.typeKey : (types[0]?.key ?? view.typeKeys[0]!);
  const [error, setError] = useState('');
  // Un titre à moitié saisi ne passe pas d'un tableau à l'autre.
  const [seenView, setSeenView] = useState(view.key);
  if (seenView !== view.key) {
    setSeenView(view.key);
    setOpen(defaultOpen);
    setTitle('');
    setError('');
    setChosen(null);
  }
  const id = `kanban-quick-${state}`;
  const openId = `${id}-open`;
  const busy = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  // Le formulaire disparaît avec son bouton : le focus revient à « + Ajouter une carte » (avant l'ouverture de la fiche, pour qu'elle
  // y revienne aussi à sa fermeture).
  const refocus = useRef(false);
  useLayoutEffect(() => {
    if (open || !refocus.current) return;
    refocus.current = false;
    document.getElementById(openId)?.focus();
  });
  if (readOnly) return null;

  const close = () => {
    refocus.current = true;
    setOpen(false);
    setTitle('');
    setError('');
  };

  const fullSheet = (message?: string) => {
    ctx.createItem(typeKey, title.trim() ? { title: title.trim() } : {});
    if (message) toast.info(message);
    close();
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    const text = title.trim();
    if (!text || busy.current) return;
    if (text.length > TITLE_MAX) {
      setError(titleTooLong(TITLE_MAX));
      return;
    }
    const type = findType(def, typeKey);
    if (type && missingRequired(type.fields, initialFieldValues(type.fields, {}).values).length > 0) {
      fullSheet(needsFullSheet(type.label));
      return;
    }
    if (confirmBefore) {
      busy.current = true;
      const ok = await confirmBefore(text).finally(() => (busy.current = false));
      if (!ok) return;
    }
    busy.current = true;
    setError('');
    let created: Item | null = null;
    try {
      created = await call('items.create', { projectId: ctx.project.id, typeKey, title: text });
      let placed = true;
      if (place && !place.first) {
        // Tableau libre : aucune étape n'est écrite, la carte est rangée dans la colonne visée.
        try {
          await call('board.placeCard', { itemId: created.id, viewKey: view.key, columnId: place.columnId });
        } catch (e) {
          const err = toApiError(e);
          placed = false;
          toast.error(addedNotPlaced(created.ref, stateLabel), err.reasons ?? [err.message]);
        }
      } else if (state !== initial) {
        try {
          await call('items.transition', { id: created.id, rev: created.rev, to: state });
        } catch {
          placed = false;
          // Les raisons sont celles de la méthode quand la condition existe ; un passage non déclaré n'a pas de raison à citer.
          const option = (await call('items.availableTransitions', { id: created.id }).catch(() => [])).find((o) => o.to === state);
          toast.error(addedInFirstColumn(created.ref, initialLabel, stateLabel, { first: initialShown, target: stateShown }), option && !option.allowed ? option.reasons : undefined);
        }
      }
      onCreated?.(created, placed);
      setTitle('');
      input.current?.focus();
    } catch (failure) {
      const err = toApiError(failure);
      setError(err.reasons?.[0] ?? err.message);
    } finally {
      busy.current = false;
    }
  };

  if (!open) {
    return (
      <Button id={openId} size="sm" variant="ghost" className="kanban-add" onClick={() => setOpen(true)}>
        {QUICK_ADD_OPEN}
      </Button>
    );
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    }
  };

  return (
    <form className="kanban-quick-add" onSubmit={(e) => void submit(e)} onKeyDown={onKeyDown} {...(place ? { 'data-column-id': state } : { 'data-state': state })}>
      {types.length > 1 && (
        <select aria-label={QUICK_ADD_TYPE} value={typeKey} onChange={(e) => setChosen({ viewKey: view.key, typeKey: e.target.value })}>
          {types.map((t) => (
            <option key={t.key} value={t.key}>
              {t.label}
            </option>
          ))}
        </select>
      )}
      <label htmlFor={id}>{QUICK_ADD_FIELD}</label>
      <input id={id} ref={input} type="text" value={title} autoFocus autoComplete="off" onChange={(e) => setTitle(e.target.value)} aria-invalid={error ? true : undefined} />
      {error && (
        <p className="kanban-quick-add-error small" role="alert">
          {error}
        </p>
      )}
      <div className="kanban-quick-add-actions">
        <Button type="submit" size="sm" variant="primary">
          {QUICK_ADD_SUBMIT}
        </Button>
        <Button size="sm" onClick={close}>
          {QUICK_ADD_CANCEL}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => fullSheet()}>
          {QUICK_ADD_FULL}
        </Button>
      </div>
    </form>
  );
}
