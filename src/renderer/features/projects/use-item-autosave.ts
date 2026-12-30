/**
 * Branche l'enregistrement automatique (`item-autosave.ts`) sur la fiche : état affiché, garde de sortie, fermeture de la fenêtre, et
 * gestes d'un champ (quitter, taper au clavier, choisir). D-478.
 */
import { useEffect, useMemo, useRef, useSyncExternalStore, type FocusEvent, type FormEvent, type KeyboardEvent } from 'react';
import type { Item } from '../../../core/contracts/entities';
import type { FieldDef, MethodDefinition } from '../../../core/contracts/method';
import { itemNames } from '../../../core/domain/fields';
import { findType } from '../../../core/domain/method-model';
import { typeForItem } from '../../../core/procurement/credit-notes';
import { call } from '../../api/client';
import { registerBeforeClose } from '../../components/before-close';
import { usePeople } from '../../components/people-context';
import { useToast } from '../../components/toast';
import { selfSaving } from '../../components/typing-ledger';
import { ItemAutosave, KEYBOARD_CHOICE_PAUSE_MS, LONG_TEXT_PAUSE_MS, type AutosaveSnapshot, type SendWhen } from './item-autosave';
import type { ItemKey } from './item-merge';
import { lostNotice } from './item-save-text';
import { touchesDates } from './tasks/late-successors';
import { useLateSuccessors } from './tasks/use-late-successors';

const NO_SNAPSHOT: AutosaveSnapshot = {
  item: null, values: new Map(), dirty: false, unsaved: new Map(), sending: false, savedAt: null, held: new Map(), conflicts: [], failure: null, pending: false, canUndo: false, undone: null, resets: new Map(),
};
const never = () => () => undefined;
const none = () => NO_SNAPSHOT;

/** Identifiant du contrôle d'un champ de la fiche. */
export function itemControlId(key: ItemKey): string {
  return key === 'title' ? 'item-title' : key === 'phase' ? 'item-phase' : `item-f-${key.slice('fields.'.length)}`;
}

/** Fenêtre qui contient un élément de la page. */
const dialogOf = (el: Element | null) => el?.closest('[role="dialog"]') ?? null;

export function useItemAutosave(projectId: string, itemId: string | null, method: MethodDefinition, items: readonly Item[], onSaved: ((item: Item) => void) | undefined): { engine: ItemAutosave | null; snapshot: AutosaveSnapshot } {
  const toast = useToast();
  const names = useMemo(() => itemNames(items), [items]);
  const sayLate = useLateSuccessors(projectId, method);
  const latest = useRef({ method, names, onSaved, toast, sayLate });
  latest.current = { method, names, onSaved, toast, sayLate };
  const engine = useMemo(() => {
    if (itemId === null) return null;
    const phaseLabel = (key: string | null) => latest.current.method.phases.find((p) => p.key === key)?.label ?? '';
    const typeOf = (item: Item) => {
      const type = findType(latest.current.method, item.typeKey);
      return type && typeForItem(latest.current.method, type, item.fields);
    };
    return new ItemAutosave({
      update: async (params) => {
        const saved = await call('items.update', selfSaving(params));
        if (touchesDates(latest.current.method, saved.typeKey, Object.keys(params.fields ?? {}))) latest.current.sayLate([saved.id]);
        return saved;
      },
      read: () => call('items.get', { id: itemId }),
      typeOf,
      phaseLabel,
      names: () => latest.current.names,
      onSaved: (item) => latest.current.onSaved?.(item),
      onLost: (item, lost, error) => {
        const notice = lostNotice(item, typeOf(item)!, lost, error, phaseLabel, latest.current.names);
        latest.current.toast.error(notice.title, notice.lines);
      },
    });
  }, [itemId]);
  useEffect(() => engine?.namesChanged(), [engine, names]);
  useEffect(() => {
    if (!engine) return undefined;
    // Le champ encore sous le curseur est enregistré avant la fermeture de la fenêtre (SAP-01), y compris juste après celle de la fiche.
    const unregister = registerBeforeClose(() => engine.flush());
    return () => {
      void engine.release().finally(unregister);
    };
  }, [engine]);
  const snapshot = useSyncExternalStore(engine?.subscribe ?? never, engine?.snapshot ?? none, engine?.snapshot ?? none);
  return { engine, snapshot };
}

/** Gestes à poser autour d'un champ, et moment où sa valeur part. Sans enregistrement automatique (création), rien. */
export function useFieldGestures(engine: ItemAutosave | null, unsaved: AutosaveSnapshot['unsaved']) {
  const people = usePeople();
  /** Champ où la personne se sert du clavier : une date tapée ou une liste parcourue aux flèches passe par des valeurs non voulues. */
  const keyed = useRef<ItemKey | null>(null);

  const unreadable = (key: ItemKey, target: EventTarget) => {
    if (target instanceof HTMLInputElement && (target.type === 'number' || target.type === 'date')) engine?.setUnreadable(key, target.validity.badInput);
  };
  const frame = (key: ItemKey) =>
    engine
      ? {
          // Verrouillage de l'espace (D-481) : une valeur déjà enregistrée n'a pas à être mise à l'abri ; les autres le sont.
          'data-typing-control': itemControlId(key),
          'data-typing-saving': unsaved.get(key) ?? 'saved',
          onKeyDown: (e: KeyboardEvent) => {
            if (!['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'Escape'].includes(e.key)) keyed.current = key;
          },
          onPointerDown: () => {
            keyed.current = null;
          },
          onInput: (e: FormEvent) => unreadable(key, e.target),
          onBlur: (e: FocusEvent) => {
            const to = e.relatedTarget as Element | null;
            if (to && e.currentTarget.contains(to)) return;
            keyed.current = null;
            unreadable(key, e.target);
            // Application passée à l'arrière-plan, ou petite fenêtre du champ (lien d'une description) : la saisie part, le champ reste tel quel.
            if (!document.hasFocus() || (to && dialogOf(to) !== dialogOf(e.currentTarget))) engine.commit(key);
            else engine.leave(key);
          },
        }
      : {};

  const whenOf = (key: ItemKey, def: FieldDef | null): SendWhen => {
    const typing = keyed.current === key;
    const choice: SendWhen = typing ? { pauseMs: KEYBOARD_CHOICE_PAUSE_MS } : 'now';
    if (key === 'phase') return choice;
    switch (def?.type) {
      case 'longtext':
        return { pauseMs: LONG_TEXT_PAUSE_MS };
      case 'boolean':
      case 'multienum':
      case 'people':
      case 'references':
      case 'file':
        return 'now';
      case 'enum':
      case 'reference':
        return choice;
      case 'person':
        return people ? choice : 'leave';
      case 'date':
        return typing ? 'leave' : 'now';
      default:
        return 'leave';
    }
  };
  return { frame, whenOf };
}
