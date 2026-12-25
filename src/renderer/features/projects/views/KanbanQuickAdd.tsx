/**
 * Ajout rapide d'une carte au bas d'une colonne du tableau (D1A, UC-16) : on tape le titre, Entrée crée la carte et le champ
 * reste ouvert pour la suivante. K-LIBRE : la carte est créée à l'étape de départ de son type (aucune règle de la méthode n'est
 * contournée), puis rangée dans la colonne où l'on a ajouté (`board.placeCard`) ; l'étape n'est jamais écrite par le tableau
 * (D-66). Les deux écritures vont ensemble (lot de l'écran, DATA-01, D-314) : si la seconde est refusée, aucune carte n'est créée
 * et l'écran dit pourquoi. Un type dont un champ est obligatoire passe par la fiche complète, titre déjà saisi.
 */
import { useLayoutEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { ObjectTypeDef, ViewDef } from '../../../../core/contracts/method';
import type { AxisChange } from '../../../../core/domain/board-axes';
import { isMultiLinePaste, normalizePaste } from '../../../../core/domain/board-paste';
import { initialFieldValues, missingRequired } from '../../../../core/domain/fields';
import { boardLabelOf } from '../../../../core/domain/project-boards';
import { findType, findWorkflow } from '../../../../core/domain/method-model';
import { call, toApiError, withBatch } from '../../../api/client';
import { refusalText } from '../../../api/refusal';
import { Button } from '../../../components/ui';
import { useToast } from '../../../components/toast';
import { hasItemRight } from '../../../../core/domain/project-writable';
import type { ProjectContext } from '../../types';
import { publishChanges, writeChanges } from './kanban-grid';
import { KanbanPasteDialog } from './KanbanPasteDialog';
import { addedNotOnTop } from './kanban-menu-messages';
import { FULL_SHEET_BOARD, FULL_SHEET_GROUP, PASTE_IN_GROUP, PASTE_TOP_FORM, pasteLimit, pasteNeedsSheet, pasteRefusal } from './kanban-paste-messages';
import { viewStartFields } from './use-view-condition';
import { usePasteCards, type PasteCall } from './use-paste-cards';
import { publishCardCreated } from './rules-events';
import { needsFullSheet, QUICK_ADD_CANCEL, QUICK_ADD_FIELD, QUICK_ADD_FULL, QUICK_ADD_OPEN, QUICK_ADD_SUBMIT, QUICK_ADD_TYPE, titleTooLong } from './kanban-messages';

/** Même borne que `items.create` (contrat). */
const TITLE_MAX = 500;

export interface KanbanQuickAddProps {
  ctx: ProjectContext;
  view: ViewDef;
  /** Colonne où la carte doit arriver (son identifiant, `''` : colonne provisoire) et son libellé. */
  state: string;
  stateLabel: string;
  /** Colonne où ranger la carte créée (`board.placeCard`) ; `first` : c'est la première colonne, où elle arrive d'elle-même. Absent : colonne provisoire, ou repli. */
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
  /**
   * TL2 : `top` est le formulaire d'ajout **en tête** de colonne (le même composant, au-dessus des cartes). Il n'a pas de bouton
   * d'ouverture : `open` le commande, `onClose` le ferme (le tableau rend le focus au bouton « Menu » de la colonne).
   */
  at?: 'top';
  open?: boolean;
  onClose?: () => void;
  /** Rang qui met une carte en tête de la colonne entière (cartes masquées par un filtre comprises) ; `null` : colonne sans carte classée. */
  rankAtTop?: () => string | null;
  /** T5b, collage : cartes de la colonne qui comptent dans sa limite, et sa limite (absente : aucune) — dites dans l'aperçu, jamais un refus. */
  limitCounts?: { counted: number; limit: number };
  /** T5b : combien de cartes créées le filtre actif masque (dit dans le résultat du collage). */
  countHidden?: (items: Item[]) => number;
  /** Tableau regroupé (D-550) : case où l'on ajoute, et ce que la carte reçoit pour y entrer, selon son type. */
  group?: { cell: string; typeKeys: readonly string[]; changes: (typeKey: string) => { ok: true; changes: AxisChange[] } | { ok: false; reason: string } };
  /** T5b : rappel après un collage (cartes créées, rangées ou non). */
  onPasted?: (items: Item[]) => void;
}

export function KanbanQuickAdd({ ctx, view, state, stateLabel, place, readOnly, defaultOpen = false, onCreated, confirmBefore, at, open: openProp, onClose, rankAtTop, limitCounts, countHidden, onPasted, group }: KanbanQuickAddProps) {
  const top = at === 'top';
  const toast = useToast();
  const def = ctx.method.definition;
  const types = (group?.typeKeys ?? view.typeKeys).map((k) => findType(def, k)).filter((t): t is NonNullable<typeof t> => !!t && hasItemRight(ctx.project, def, t.key));
  const [openState, setOpenState] = useState(defaultOpen);
  const open = top ? openProp === true : openState;
  const setOpen = (value: boolean) => (top ? (value ? undefined : onClose?.()) : setOpenState(value));
  const [title, setTitle] = useState('');
  // Le type choisi appartient au tableau où il a été choisi : la page réutilise cet écran quand on passe à un autre tableau du même
  // projet, et le type d'un tableau n'est pas forcément dans l'autre.
  const [chosen, setChosen] = useState<{ viewKey: string; typeKey: string } | null>(null);
  const typeKey = chosen && chosen.viewKey === view.key && types.some((t) => t.key === chosen.typeKey) ? chosen.typeKey : (types[0]?.key ?? view.typeKeys[0]!);
  // Ce que la condition de la vue exige (D-597) : la carte reste sous les yeux.
  const own = viewStartFields(ctx, view, typeKey);
  // T5b : coller plusieurs lignes ouvre un aperçu (50 cartes et 500 signes par ligne au plus ; rien n'est coupé en silence).
  const boardLabel = boardLabelOf(view);
  const paste = usePasteCards(call as unknown as PasteCall, { projectId: ctx.project.id, typeKey, viewKey: view.key, place, labelId: boardLabel, fields: own }, (outcome) => onPasted?.(outcome.created));
  const [error, setError] = useState('');
  // Un titre à moitié saisi ne passe pas d'un tableau à l'autre.
  const [seenView, setSeenView] = useState(view.key);
  if (seenView !== view.key) {
    setSeenView(view.key);
    setOpenState(defaultOpen);
    setTitle('');
    setError('');
    setChosen(null);
    paste.close();
  }
  const id = top ? `kanban-quick-top-${state}` : `kanban-quick-${group ? encodeURIComponent(group.cell) : state}`;
  const openId = `${id}-open`;
  const busy = useRef(false);
  // Valeur du champ lue de façon synchrone : après un envoi réussi elle est vidée tout de suite, avant que l'état React
  // (`setTitle('')`) soit réaffiché ; sinon une seconde touche Entrée très proche relirait l'ancien titre et créerait une
  // seconde carte (garde `busy` déjà levée).
  const titleNow = useRef(title);
  titleNow.current = title;
  const input = useRef<HTMLInputElement>(null);
  // Le formulaire disparaît avec son bouton : le focus revient à « + Ajouter une carte » (avant l'ouverture de la fiche, pour qu'elle
  // y revienne aussi à sa fermeture).
  const refocus = useRef(false);
  useLayoutEffect(() => {
    if (open || !refocus.current) return;
    refocus.current = false;
    document.getElementById(openId)?.focus();
  });
  if (readOnly || types.length === 0) return null;

  const close = () => {
    if (!top) refocus.current = true;
    setOpen(false);
    setTitle('');
    setError('');
  };

  const missing = (type: ObjectTypeDef) => missingRequired(type.fields, { ...initialFieldValues(type.fields, {}).values, ...own }, { state: findWorkflow(def, type.key)?.initial ?? null }).length > 0;

  const fullSheet = (message?: string) => {
    const wanted = group?.changes(typeKey);
    const fields = Object.assign({}, own, ...(wanted?.ok ? wanted.changes.map((c) => c.fields ?? {}) : []));
    ctx.createItem(typeKey, { ...(title.trim() ? { title: title.trim() } : {}), ...(Object.keys(fields).length > 0 ? { fields } : {}) });
    const rest = wanted?.ok === true && wanted.changes.some((c) => c.attach !== undefined || c.phase !== undefined);
    const lines = [message, rest ? FULL_SHEET_GROUP : undefined, boardLabel !== null ? FULL_SHEET_BOARD : undefined].filter(Boolean).join(' ');
    if (lines) toast.info(lines);
    close();
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    const text = titleNow.current.trim();
    if (!text || busy.current) return;
    if (text.length > TITLE_MAX) {
      setError(titleTooLong(TITLE_MAX));
      return;
    }
    const type = findType(def, typeKey);
    if (type && missing(type)) {
      fullSheet(needsFullSheet(type.label));
      return;
    }
    const wanted = group?.changes(typeKey);
    if (wanted && !wanted.ok) {
      setError(wanted.reason);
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
      // En tête : le rang est calculé avant la création, sur la colonne telle qu'elle est (la carte neuve n'y est pas encore).
      let topRank: string | null = null;
      let topRankFailed = false;
      if (top && place) {
        try {
          topRank = rankAtTop?.() ?? null;
        } catch {
          topRankFailed = true;
        }
      }
      // Lot (DATA-01, D-314) : créer et ranger vont ensemble ; un rangement refusé n'écrit rien, la phrase dit pourquoi.
      created = await withBatch(async (inBatch) => {
        let made = (await inBatch('items.create', { projectId: ctx.project.id, typeKey, title: text, ...(Object.keys(own).length > 0 ? { fields: own } : {}) })) as Item;
        if (wanted) made = await writeChanges(inBatch, made, wanted.changes);
        if (boardLabel !== null) await inBatch('label.attach', { itemId: made.id, labelId: boardLabel });
        if (top && place) {
          // Colonne sans carte classée, ou rang non calculé : rien à placer en tête (la carte arrive en bas, et c'est dit).
          if (place.first) {
            if (topRank && !topRankFailed) await inBatch('items.reorder', { id: made.id, rank: topRank });
          } else await inBatch('board.placeCard', { itemId: made.id, viewKey: view.key, columnId: place.columnId, ...(topRank && !topRankFailed ? { rank: topRank } : {}) });
        } else if (place && !place.first) {
          // Aucune étape n'est écrite : la carte garde l'étape de départ de son type, elle est rangée dans la colonne visée.
          await inBatch('board.placeCard', { itemId: made.id, viewKey: view.key, columnId: place.columnId });
        }
        return made;
      });
      if (top && place && topRankFailed) toast.error(addedNotOnTop(created.ref, stateLabel), []);
      publishCardCreated(ctx.project.id, created.id); // T12a : la carte est créée et rangée — les règles de la personne se réveillent
      if (wanted) publishChanges(ctx.project.id, created.id, wanted.changes);
      onCreated?.(created, true);
      titleNow.current = '';
      setTitle('');
      input.current?.focus();
    } catch (failure) {
      setError(refusalText(toApiError(failure)));
    } finally {
      busy.current = false;
    }
  };

  if (!open) {
    if (top) return null;
    return (
      <Button id={openId} size="sm" variant="ghost" className="kanban-add" onClick={() => setOpen(true)}>
        {QUICK_ADD_OPEN}
      </Button>
    );
  }

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text/plain');
    if (!isMultiLinePaste(text)) return;
    e.preventDefault();
    if (top) {
      setError(PASTE_TOP_FORM);
      return;
    }
    if (group) {
      setError(PASTE_IN_GROUP);
      return;
    }
    const type = findType(def, typeKey);
    if (type && missing(type)) {
      setError(pasteNeedsSheet(type.label));
      return;
    }
    const result = normalizePaste(text);
    if (!result.ok) {
      setError(pasteRefusal(result.refusal));
      return;
    }
    setError('');
    paste.open(result.lines);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    }
  };

  const phase = paste.phase;
  const limitNote = limitCounts && phase?.kind === 'preview' && limitCounts.counted + phase.lines.length > limitCounts.limit ? pasteLimit(stateLabel, limitCounts.counted, limitCounts.limit, phase.lines.length) : null;

  return (
    <>
    <form className="kanban-quick-add" {...(top ? { 'data-position': 'top' } : {})} onSubmit={(e) => void submit(e)} onKeyDown={onKeyDown} data-column-id={state}>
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
      <input id={id} ref={input} type="text" value={title} autoFocus autoComplete="off" onChange={(e) => setTitle(e.target.value)} onPaste={onPaste} aria-invalid={error ? true : undefined} />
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
    {phase && (
      <KanbanPasteDialog
        phase={phase}
        columnLabel={stateLabel}
        limitNote={limitNote}
        hiddenCount={phase.kind === 'done' ? (countHidden?.(phase.outcome.created) ?? 0) : 0}
        onCreate={() => void paste.create()}
        onStop={paste.stop}
        onClose={paste.close}
      />
    )}
    </>
  );
}
