/**
 * Listes à cocher d'une carte (T7a ; P3b pour la liste unique d'origine, UC-16 partiel). Une carte porte jusqu'à 20 listes,
 * chacune avec un titre ; chaque liste a ses cases (cocher, renommer, monter, descendre, retirer) et son champ « Nouvelle
 * case ». Lecture et écritures par `checklist.*` ; cocher n'est jamais une règle de clôture. Placé dans un fichier propre de
 * `features/projects` : `ItemEditor.tsx` ne garde qu'une ligne d'appel (`scripts/check-boundaries.mjs`).
 *
 * L6 — le panneau est monté avec `key={itemId}` par la fiche : aucun état (renommage en cours, confirmation) ne passe d'une
 * carte à l'autre. L5 — le focus est rendu à un contrôle visible après un retrait ou un déplacement.
 */
import { useEffect, useId, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { isCaseLate } from '../../../core/domain/checklist-cases';
import { CHECKLIST_MAX_LISTS } from '../../../core/domain/checklist-lists';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { CHECKLIST_MAX_ENTRIES, CHECKLIST_TEXT_MAX, type Checklist, type ChecklistEntry, type ChecklistList } from '../../../core/contracts/api/checklists';
import { ApiError, call, toApiError, withBatch } from '../../api/client';
import { missingTemplateLists, type ChecklistTemplate } from '../../../core/domain/checklist-templates';
import { useQuery } from '../../api/hooks';
import { SectionFold } from '../../components/SectionFold';
import { notAddedText, useAddQueue, type PushAdd } from '../../components/add-queue';
import { MoreHelp } from '../../components/MoreHelp';
import { PersonInput } from '../../components/PersonInput';
import { usePeople } from '../../components/people-context';
import { focusWhenReady } from '../../components/focus-when-ready';
import { Button, ErrorBanner } from '../../components/ui';
import { ChecklistCaseConvert } from './ChecklistCaseConvert';
import { NOTHING_ADDED, titlesPaste } from './tasks/add-titles';
import type { ConvertResult } from './views/case-convert-run';
import {
  ADD_CASE,
  ADD_CASE_WAIT,
  ADD_LIST,
  ADD_LIST_WAIT,
  CASE_DUE_LABEL,
  CASE_LATE,
  CASE_WHO_LABEL,
  CHECKLIST_DELETED,
  CONVERTED_NEUTRAL,
  CONVERT_BUTTON,
  CONVERT_OPEN,
  CHECKLIST_EMPTY_LEAD,
  CHECKLIST_EMPTY_TOGGLE,
  CHECKLIST_EMPTY_WHY,
  CHECKLIST_LIST_EMPTY,
  CHECKLIST_LIST_TITLE_MAX_LENGTH,
  CHECKLIST_TITLE,
  LISTS_LIMIT,
  LIST_CANCEL,
  LIST_SAVE,
  NEW_CASE_PLACEHOLDER,
  NEW_LIST_LABEL,
  NEW_LIST_PLACEHOLDER,
  caseCheckbox,
  caseDueField,
  caseWhoField,
  convertButtonName,
  convertOutcome,
  convertedOpen,
  convertedWith,
  caseMoveDown,
  caseMoveUp,
  caseRemoveButton,
  caseRenameButton,
  checklistCounter,
  listMoveDown,
  listMoveUp,
  listRemoveAsk,
  listRemoveButton,
  listRemoveConfirm,
  listRenameButton,
  listRenameField,
  newCaseLabel,
} from './checklist-text';
import './checklist.css';

type Run = (fn: () => Promise<unknown>, focusAfter?: FocusTarget) => Promise<boolean>;

/** Ce que chaque case sait de la fiche (T7b) : la date du jour donnée par l'écran, la conversion, l'ouverture d'une carte. */
interface CaseContext {
  projectId: string;
  today: string;
  canConvert: boolean;
  onConvert: (entry: ChecklistEntry) => void;
  onOpenItem?: ((id: string) => void) | undefined;
}
/** Contrôle qui reçoit le focus quand la relecture est arrivée (le contrôle qui l'avait a pu disparaître). */
type FocusTarget = { selector: string; fallback?: string };
/** Collage dans un champ « Nouvelle case » : il prend son tour dans la file de ce champ. */
type PasteCases = (e: ClipboardEvent<HTMLInputElement>, listId: string | null, push: PushAdd) => void;

function CaseDetails({ entry, editable, busy, run, ctx }: { entry: ChecklistEntry; editable: boolean; busy: boolean; run: Run; ctx: CaseContext }) {
  const people = usePeople();
  const [who, setWho] = useState(entry.assignee ?? '');
  const [due, setDue] = useState(entry.dueOn ?? '');
  // Un autre poste ou une relecture change la case : les champs suivent la valeur enregistrée.
  useEffect(() => setWho(entry.assignee ?? ''), [entry.assignee]);
  useEffect(() => setDue(entry.dueOn ?? ''), [entry.dueOn]);
  const late = isCaseLate(entry, ctx.today);
  const converted = useQuery<string | null>(
    () => (entry.convertedItemId ? call('items.get', { id: entry.convertedItemId }).then((i) => i?.ref ?? null) : Promise.resolve(null)),
    [entry.convertedItemId, ctx.projectId],
  );
  // « Au départ du champ » : l'enregistrement part quand la personne quitte le champ, jamais à chaque touche ni par un bouton par case.
  // Les champs ne sont jamais désactivés pendant un enregistrement (le champ qui a le focus le perdrait) : chaque enregistrement porte les
  // deux valeurs courantes, le dernier est donc complet.
  const save = (whoNow: string = who) => {
    const assignee = whoNow.trim() === '' ? null : whoNow.trim();
    const dueOn = due === '' ? null : due;
    if (assignee === entry.assignee && dueOn === entry.dueOn) return;
    void run(() => call('checklist.setDetails', { id: entry.id, assignee, dueOn }));
  };
  return (
    <div className="checklist-details" data-testid="checklist-case-details">
      {editable ? (
        <>
          <label htmlFor={`checklist-who-${entry.id}`} className="small">
            {CASE_WHO_LABEL}
          </label>
          <PersonInput
            id={`checklist-who-${entry.id}`}
            aria-label={caseWhoField(entry.text)}
            value={who}
            maxLength={200}
            choices={people}
            onChange={(v) => {
              // D-319 : une personne se choisit dans la liste (aucune frappe) : le choix s'enregistre aussitôt.
              setWho(v);
              save(v);
            }}
          />
          <label htmlFor={`checklist-due-${entry.id}`} className="small">
            {CASE_DUE_LABEL}
          </label>
          <input id={`checklist-due-${entry.id}`} type="date" aria-label={caseDueField(entry.text)} value={due} onChange={(e) => setDue(e.target.value)} onBlur={() => save()} />
        </>
      ) : (
        <>
          {entry.assignee !== null && (
            <span className="small">
              {CASE_WHO_LABEL} : {entry.assignee}
            </span>
          )}
          {entry.dueOn !== null && (
            <span className="small">
              {CASE_DUE_LABEL} {formatDateFr(entry.dueOn)}
            </span>
          )}
        </>
      )}
      {/* En retard : en mots, jamais la couleur seule ; une case cochée garde son échéance sans « En retard ». */}
      {late && (
        <span className="badge badge-late" data-testid="checklist-case-late">
          {CASE_LATE}
        </span>
      )}
      {entry.converted ? (
        <span className="small" data-testid="checklist-case-converted">
          {converted.data ? convertedWith(converted.data) : CONVERTED_NEUTRAL}
          {converted.data && ctx.onOpenItem && entry.convertedItemId && (
            <>
              {' '}
              <Button size="sm" variant="ghost" data-focus={`open-case-${entry.id}`} aria-label={convertedOpen(converted.data)} onClick={() => ctx.onOpenItem?.(entry.convertedItemId!)}>
                {CONVERT_OPEN}
              </Button>
            </>
          )}
        </span>
      ) : (
        editable &&
        ctx.canConvert && (
          <Button size="sm" variant="ghost" disabled={busy} data-focus={`convert-case-${entry.id}`} aria-label={convertButtonName(entry.text)} onClick={() => ctx.onConvert(entry)}>
            {CONVERT_BUTTON}
          </Button>
        )
      )}
    </div>
  );
}

function Entry({ entry, index, last, editable, busy, run, ctx }: { entry: ChecklistEntry; index: number; last: boolean; editable: boolean; busy: boolean; run: Run; ctx: CaseContext }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(entry.text);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => call('checklist.rename', { id: entry.id, text: value }), { selector: `[data-focus="rename-case-${entry.id}"]` })) setEditing(false);
  };
  const cancel = () => {
    setValue(entry.text);
    setEditing(false);
    window.setTimeout(() => document.querySelector<HTMLElement>(`[data-focus="rename-case-${entry.id}"]`)?.focus(), 0);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      cancel();
    }
  };
  return (
    <li data-checklist-entry={entry.text} className="checklist-entry">
      <input
        type="checkbox"
        checked={entry.done}
        disabled={!editable || busy}
        onChange={(e) => void run(() => call('checklist.toggle', { id: entry.id, done: e.target.checked }))}
        aria-label={caseCheckbox(entry.text)}
      />
      {editing ? (
        <form className="input-row" onSubmit={save} onKeyDown={onKey}>
          <label className="sr-only" htmlFor={`checklist-rename-${entry.id}`}>
            Texte de la case
          </label>
          <input id={`checklist-rename-${entry.id}`} value={value} onChange={(e) => setValue(e.target.value)} maxLength={CHECKLIST_TEXT_MAX} autoFocus />
          <Button data-shortcut="save" size="sm" variant="primary" type="submit" disabled={busy || !value.trim()}>
            Enregistrer
          </Button>
          <Button size="sm" variant="ghost" onClick={cancel}>
            Annuler
          </Button>
        </form>
      ) : (
        <>
          <span style={entry.done ? { textDecoration: 'line-through' } : undefined}>{entry.text}</span>
          {entry.done && entry.doneBy && <span className="small muted"> — {entry.doneBy}</span>}
          {editable && (
            <span className="checklist-tools">
              <Button size="sm" variant="ghost" disabled={busy} data-focus={`rename-case-${entry.id}`} onClick={() => setEditing(true)} aria-label={caseRenameButton(entry.text)}>
                Renommer
              </Button>
              <Button
                size="sm"
                disabled={busy || index === 0}
                data-focus={`case-up-${entry.id}`}
                onClick={() => void run(() => call('checklist.move', { id: entry.id, direction: 'up' }), { selector: `[data-focus="case-up-${entry.id}"]:not(:disabled)`, fallback: `[data-focus="case-down-${entry.id}"]:not(:disabled)` })}
                aria-label={caseMoveUp(entry.text)}
              >
                ↑
              </Button>
              <Button
                size="sm"
                disabled={busy || last}
                data-focus={`case-down-${entry.id}`}
                onClick={() => void run(() => call('checklist.move', { id: entry.id, direction: 'down' }), { selector: `[data-focus="case-down-${entry.id}"]:not(:disabled)`, fallback: `[data-focus="case-up-${entry.id}"]:not(:disabled)` })}
                aria-label={caseMoveDown(entry.text)}
              >
                ↓
              </Button>
              <Button
                size="sm"
                variant="danger"
                disabled={busy}
                onClick={() => void run(() => call('checklist.remove', { id: entry.id }), { selector: `[data-focus="new-case-${entry.listId}"]`, fallback: '[data-focus="new-list"]' })}
                aria-label={caseRemoveButton(entry.text)}
              >
                Retirer
              </Button>
            </span>
          )}
        </>
      )}
      {!editing && <CaseDetails entry={entry} editable={editable} busy={busy} run={run} ctx={ctx} />}
    </li>
  );
}

function ListHead({ list, index, last, editable, busy, run, onAskRemove }: { list: ChecklistList; index: number; last: boolean; editable: boolean; busy: boolean; run: Run; onAskRemove: () => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(list.title);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => call('checklist.renameList', { id: list.id, title: value }), { selector: `[data-focus="rename-list-${list.id}"]` })) setEditing(false);
  };
  const cancel = () => {
    setValue(list.title);
    setEditing(false);
    window.setTimeout(() => document.querySelector<HTMLElement>(`[data-focus="rename-list-${list.id}"]`)?.focus(), 0);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      cancel();
    }
  };
  return (
    <div className="checklist-list-head">
      {editing ? (
        <form className="input-row" onSubmit={save} onKeyDown={onKey}>
          <label className="sr-only" htmlFor={`checklist-list-title-${list.id}`}>
            {listRenameField(list.title)}
          </label>
          <input id={`checklist-list-title-${list.id}`} value={value} onChange={(e) => setValue(e.target.value)} maxLength={CHECKLIST_LIST_TITLE_MAX_LENGTH} autoFocus />
          <Button size="sm" variant="primary" type="submit" disabled={busy || !value.trim()}>
            {LIST_SAVE}
          </Button>
          <Button size="sm" variant="ghost" onClick={cancel}>
            {LIST_CANCEL}
          </Button>
        </form>
      ) : (
        <>
          <h4>{list.title}</h4>
          <span className="small muted" data-testid="checklist-list-counter">
            {checklistCounter(list)}
          </span>
          {editable && (
            <span className="checklist-list-tools">
              <Button size="sm" variant="ghost" disabled={busy} data-focus={`rename-list-${list.id}`} onClick={() => setEditing(true)} aria-label={listRenameButton(list.title)}>
                Renommer
              </Button>
              <Button
                size="sm"
                disabled={busy || index === 0}
                data-focus={`list-up-${list.id}`}
                onClick={() => void run(() => call('checklist.moveList', { id: list.id, direction: 'up' }), { selector: `[data-focus="list-up-${list.id}"]:not(:disabled)`, fallback: `[data-focus="list-down-${list.id}"]:not(:disabled)` })}
                aria-label={listMoveUp(list.title)}
              >
                ↑
              </Button>
              <Button
                size="sm"
                disabled={busy || last}
                data-focus={`list-down-${list.id}`}
                onClick={() => void run(() => call('checklist.moveList', { id: list.id, direction: 'down' }), { selector: `[data-focus="list-down-${list.id}"]:not(:disabled)`, fallback: `[data-focus="list-up-${list.id}"]:not(:disabled)` })}
                aria-label={listMoveDown(list.title)}
              >
                ↓
              </Button>
              <Button size="sm" variant="danger" disabled={busy} data-focus={`remove-list-${list.id}`} onClick={onAskRemove} aria-label={listRemoveButton(list.title)}>
                Retirer
              </Button>
            </span>
          )}
        </>
      )}
    </div>
  );
}

/** Bouton d'ajout ; tant que le champ est vide, il est indisponible et dit pourquoi (DSA-21). */
function AddButton({ label, wait, empty }: { label: string; wait: string; empty: boolean }) {
  const whyId = useId();
  return (
    <>
      <Button size="sm" type="submit" disabled={empty} aria-describedby={empty ? whyId : undefined}>
        {label}
      </Button>
      {empty && (
        <span id={whyId} className="sr-only">
          {wait}
        </span>
      )}
    </>
  );
}

function ListSection({ itemId, list, index, last, editable, canAddCase, busy, run, onPaste, onNotAdded, begun, single, ctx }: { itemId: string; list: ChecklistList; index: number; last: boolean; editable: boolean; canAddCase: boolean; busy: boolean; run: Run; onPaste: PasteCases; onNotAdded: (texts: readonly string[]) => void; /** Texte déjà tapé dans le champ de la toute première case, qui disparaît quand la liste arrive. */ begun: string; single: boolean; ctx: CaseContext }) {
  const [text, setText] = useState(begun);
  const [asking, setAsking] = useState(false);
  const push = useAddQueue({ value: text, setValue: setText, notAdded: onNotAdded });
  const add = (e: FormEvent) => {
    e.preventDefault();
    const sent = text;
    if (sent.trim()) void push(sent, () => run(() => call('checklist.add', { itemId, text: sent, listId: list.id }), { selector: `[data-focus="new-case-${list.id}"]` }));
  };
  const cancelAsk = () => {
    setAsking(false);
    window.setTimeout(() => document.querySelector<HTMLElement>(`[data-focus="remove-list-${list.id}"]`)?.focus(), 0);
  };
  return (
    <section className="checklist-list" data-checklist-list={list.title} aria-label={`Liste « ${list.title} »`}>
      <ListHead list={list} index={index} last={last} editable={editable} busy={busy} run={run} onAskRemove={() => setAsking(true)} />
      {asking && (
        <div className="checklist-confirm" role="group" aria-label={listRemoveButton(list.title)} onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), cancelAsk())}>
          <span>{listRemoveAsk(list.title, list.total)}</span>
          <Button size="sm" variant="danger" disabled={busy} autoFocus onClick={() => void run(() => call('checklist.removeList', { id: list.id }), { selector: '[data-focus="new-list"]' })}>
            {listRemoveConfirm(list.title)}
          </Button>
          <Button size="sm" variant="ghost" onClick={cancelAsk}>
            {LIST_CANCEL}
          </Button>
        </div>
      )}
      {list.entries.length === 0 && <p className="small muted">{CHECKLIST_LIST_EMPTY}</p>}
      {list.entries.length > 0 && (
        <ul className="plain-list">
          {list.entries.map((entry, i) => (
            <Entry key={entry.id} entry={entry} index={i} last={i === list.entries.length - 1} editable={editable} busy={busy} run={run} ctx={ctx} />
          ))}
        </ul>
      )}
      {editable && canAddCase && (
        <form className="input-row" onSubmit={add}>
          <label className="sr-only" htmlFor={`checklist-new-${list.id}`}>
            {newCaseLabel(single ? null : list.title)}
          </label>
          <input id={`checklist-new-${list.id}`} data-focus={`new-case-${list.id}`} value={text} onChange={(e) => setText(e.target.value)} onPaste={(e) => onPaste(e, list.id, push)} maxLength={CHECKLIST_TEXT_MAX} placeholder={NEW_CASE_PLACEHOLDER} />
          <AddButton label={ADD_CASE} wait={ADD_CASE_WAIT} empty={!text.trim()} />
        </form>
      )}
    </section>
  );
}

export function ChecklistPanel({
  itemId,
  projectId,
  deleted,
  readOnly = false,
  convert,
  today: todayProp,
  template,
}: {
  /** Modèle de listes du type (bloc `modules.checklists` de la méthode, audit US-037) ; absent : aucune proposition. */
  template?: ChecklistTemplate | null | undefined;
  itemId: string;
  projectId: string;
  deleted: boolean;
  /** Fiche en consultation : les cases se lisent, sans leurs commandes ; la raison est dite une fois, en tête de la fiche. */
  readOnly?: boolean;
  /** La carte, la méthode et les cartes du projet : nécessaires pour « Créer une carte » ; absent, aucune conversion. */
  convert?: { item: Item; def: MethodDefinition; items: Item[]; onOpenItem?: ((id: string) => void) | undefined } | undefined;
  /** Date du jour AAAA-MM-JJ ; absente, celle du poste (les essais passent une date fixe). */
  today?: string | undefined;
}) {
  const list = useQuery<Checklist>(
    () => call('checklist.list', { itemId }),
    [itemId],
    (n) => n.some((x) => x.entityId === itemId || x.projectId === projectId),
  );
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [notAdded, setNotAdded] = useState('');
  const [busy, setBusy] = useState(false);
  const pendingFocus = useRef<FocusTarget | null>(null);
  const stopFocus = useRef<() => void>(() => undefined);
  const editable = !deleted && !readOnly;
  const today = todayProp ?? toIsoDate(new Date());
  const [converting, setConverting] = useState<ChecklistEntry | null>(null);
  const [convertMessage, setConvertMessage] = useState('');
  const canConvert = !!convert && editable;
  const onConvertDone = (entry: ChecklistEntry, result: ConvertResult) => {
    setConverting(null);
    setConvertMessage(convertOutcome({ itemRef: result.item?.ref ?? null, placed: result.placed, marked: result.marked, failures: result.failures }));
    pendingFocus.current = { selector: `[data-focus="open-case-${entry.id}"]`, fallback: `[data-focus="convert-case-${entry.id}"]` };
    list.reload();
  };
  const ctx: CaseContext = { projectId, today, canConvert, onConvert: setConverting, onOpenItem: convert?.onOpenItem };

  // L5 : une fois la relecture arrivée, le focus va au contrôle demandé (ou à son remplaçant) dès qu'il est visible. Certains contrôles
  // n'apparaissent qu'un instant après la relecture (la référence d'une carte créée se résout par un appel) : on réessaie un court moment.
  useEffect(() => {
    const target = pendingFocus.current;
    if (!target || busy || list.loading) return;
    pendingFocus.current = null;
    // La suite d'essais continue même si une relecture change `list.data` entre-temps ; elle ne s'arrête qu'au démontage du panneau.
    stopFocus.current();
    stopFocus.current = focusWhenReady(
      (attempt) => document.querySelector<HTMLElement>(target.selector) ?? (attempt >= 6 && target.fallback ? document.querySelector<HTMLElement>(target.fallback) : null),
    );
  }, [list.data, list.loading, busy]);
  useEffect(() => () => stopFocus.current(), []);

  const run: Run = async (fn, focusAfter) => {
    setBusy(true);
    setError(null);
    setNotAdded('');
    try {
      await fn();
      if (focusAfter) pendingFocus.current = focusAfter;
      list.reload();
      return true;
    } catch (e) {
      setError(toApiError(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const onNotAdded = (texts: readonly string[]) => setNotAdded(notAddedText(texts));
  // Le champ de la toute première case s'efface quand la liste arrive : ce qui y était écrit passe dans celui de la liste (`begun`).
  const listed = (list.data?.lists.length ?? 0) > 0;
  const pushFirst = useAddQueue({ value: text, setValue: (t) => (t !== '' && listed ? onNotAdded([t]) : setText(t)), notAdded: onNotAdded });
  useEffect(() => {
    if (listed) setText('');
  }, [listed]);
  const addFirst = (e: FormEvent) => {
    e.preventDefault();
    const sent = text;
    if (sent.trim()) void pushFirst(sent, () => run(() => call('checklist.add', { itemId, text: sent }), { selector: '[data-focus^="new-case-"]' }));
  };
  const pushList = useAddQueue({ value: title, setValue: setTitle, notAdded: onNotAdded });
  const addList = (e: FormEvent) => {
    e.preventDefault();
    const sent = title;
    if (sent.trim()) void pushList(sent, () => run(() => call('checklist.addList', { itemId, title: sent }), { selector: '[data-focus="new-list"]' }));
  };

  const data = list.data;
  const lists = data?.lists ?? [];
  // Plusieurs lignes collées : une case par ligne, toutes ou aucune.
  const onPaste: PasteCases = (e, listId, push) => {
    const read = titlesPaste(e, CHECKLIST_MAX_ENTRIES - (data?.total ?? 0));
    if (!read) return;
    e.preventDefault();
    if ('why' in read) return setError(new ApiError('VALIDATION', `${NOTHING_ADDED}. ${read.why}`));
    // Refusé : ce qui était tapé avant le collage revient dans le champ.
    void push(e.currentTarget.value, () =>
      run(
        () =>
          withBatch(async (inBatch) => {
            for (const line of read.lines) await inBatch('checklist.add', { itemId, text: line, ...(listId === null ? {} : { listId }) });
          }),
        { selector: listId === null ? '[data-focus^="new-case-"]' : `[data-focus="new-case-${listId}"]` },
      ),
    );
  };
  const canAddList = editable && lists.length < CHECKLIST_MAX_LISTS;
  // Audit US-037 : listes du modèle encore absentes, ajoutées en une seule écriture (tout ou rien) ; une liste présente n'est jamais doublée.
  const missing = template && data ? missingTemplateLists(template, lists.map((l) => l.title)) : [];
  const missingCases = missing.reduce((n, l) => n + l.entries.length, 0);
  const fitsTemplate = lists.length + missing.length <= CHECKLIST_MAX_LISTS && (data?.total ?? 0) + missingCases <= CHECKLIST_MAX_ENTRIES;
  const addTemplate = () =>
    run(() =>
      withBatch(async (inBatch) => {
        for (const l of missing) {
          const after = await inBatch('checklist.addList', { itemId, title: l.title });
          const created = after.lists.find((x) => x.title.trim().toLocaleLowerCase('fr') === l.title.trim().toLocaleLowerCase('fr') && !lists.some((y) => y.id === x.id));
          if (!created) throw new Error(`La liste « ${l.title} » n’a pas été retrouvée après sa création.`);
          for (const entry of l.entries) await inBatch('checklist.add', { itemId, text: entry, listId: created.id });
        }
      }),
    );
  return (
    <section data-testid="checklist-block" aria-labelledby={`checklist-h-${itemId}`}>
      <SectionFold
        filled={lists.length > 0 || (editable && missing.length > 0) || !!(list.error ?? error)}
        heading={
          <h3 id={`checklist-h-${itemId}`}>
            {CHECKLIST_TITLE}{' '}
            {data && (
              <span className="small muted" data-testid="checklist-counter">
                {checklistCounter(data)}
              </span>
            )}
          </h3>
        }
      >
      <ErrorBanner error={list.error ?? error} />
      {notAdded && (
        <p className="small error" role="alert">
          {notAdded}
        </p>
      )}
      {editable && missing.length > 0 && (
        <div className="checklist-template" data-testid="checklist-template">
          <p className="small">
            La méthode prévoit {missing.length > 1 ? `${missing.length} listes` : 'une liste'} pour cet élément : {missing.map((l) => `« ${l.title} »`).join(', ')} ({missingCases}{' '}
            {missingCases > 1 ? 'cases' : 'case'}).
          </p>
          {fitsTemplate ? (
            <Button size="sm" disabled={busy} onClick={() => void addTemplate()}>
              {lists.length === 0 ? 'Ajouter les listes de la méthode' : 'Ajouter les listes manquantes de la méthode'}
            </Button>
          ) : (
            <p className="small muted">Les listes de la méthode ne tiennent plus sur cet élément (20 listes et 200 cases au plus) : ajoutez-les à la main.</p>
          )}
        </div>
      )}
      {data && lists.length === 0 && (
        <MoreHelp lead={CHECKLIST_EMPTY_LEAD} label={CHECKLIST_EMPTY_TOGGLE} testId="checklist-empty">
          <p>{CHECKLIST_EMPTY_WHY}</p>
        </MoreHelp>
      )}
      {data && lists.length === 0 && editable && (
        <form className="input-row" onSubmit={addFirst}>
          <label className="sr-only" htmlFor={`checklist-new-${itemId}`}>
            Nouvelle case
          </label>
          <input id={`checklist-new-${itemId}`} value={text} onChange={(e) => setText(e.target.value)} onPaste={(e) => onPaste(e, null, pushFirst)} maxLength={CHECKLIST_TEXT_MAX} placeholder={NEW_CASE_PLACEHOLDER} />
          <AddButton label={ADD_CASE} wait={ADD_CASE_WAIT} empty={!text.trim()} />
        </form>
      )}
      {lists.map((l, i) => (
        <ListSection key={l.id} itemId={itemId} list={l} index={i} last={i === lists.length - 1} editable={editable} canAddCase={(data?.total ?? 0) < CHECKLIST_MAX_ENTRIES} busy={busy} run={run} onPaste={onPaste} onNotAdded={onNotAdded} begun={i === 0 ? text : ''} single={lists.length === 1} ctx={ctx} />
      ))}
      {convertMessage && (
        <p className="small" role="status" data-testid="convert-status">
          {convertMessage}
        </p>
      )}
      {deleted && <p className="small muted">{CHECKLIST_DELETED}</p>}
      {canAddList && (
        <form className="input-row" onSubmit={addList}>
          <label className="sr-only" htmlFor={`checklist-new-list-${itemId}`}>
            {NEW_LIST_LABEL}
          </label>
          <input id={`checklist-new-list-${itemId}`} data-focus="new-list" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={CHECKLIST_LIST_TITLE_MAX_LENGTH} placeholder={NEW_LIST_PLACEHOLDER} />
          <AddButton label={ADD_LIST} wait={ADD_LIST_WAIT} empty={!title.trim()} />
        </form>
      )}
      {editable && lists.length >= CHECKLIST_MAX_LISTS && <p className="small muted">{LISTS_LIMIT}</p>}
      </SectionFold>
      {converting && convert && (
        <ChecklistCaseConvert
          entry={{ id: converting.id, text: converting.text, assignee: converting.assignee, dueOn: converting.dueOn }}
          item={convert.item}
          def={convert.def}
          items={convert.items}
          projectId={projectId}
          today={today}
          onClose={() => setConverting(null)}
          onDone={(r) => onConvertDone(converting, r)}
        />
      )}
    </section>
  );
}
