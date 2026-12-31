/**
 * Dates tapées au clavier (D-1437), une fois pour tous les champs de date de l'application.
 *
 * Le champ de date du navigateur compte des chiffres et ignore les séparateurs. Une date tapée autrement qu'en deux, deux et quatre chiffres
 * y devient une tout autre date, acceptée sans rien dire : « 5/1/2027 » donne l'an 27, « 05/01/27 » aussi, « 2026-12-15 » l'an 61215. La
 * suite des touches est donc relue, et la date voulue posée dans le champ. Une année a aussi quatre chiffres au plus.
 *
 * Une suite qui n'est pas une date entière est laissée au champ. Un champ qui a sa propre date limite la garde.
 */
import { typedDate, withCentury } from '../../core/domain/typed-date';

const LAST: Readonly<Record<string, string>> = { date: '9999-12-31', month: '9999-12', 'datetime-local': '9999-12-31T23:59' };
const MODIFIERS = new Set(['Shift', 'CapsLock', 'NumLock', 'Control', 'Alt', 'AltGraph', 'Meta']);
/** Suite des touches dans un champ de date, relue au fil de la frappe. */
export function typedKeys(type: string, locale: string) {
  let text = '';
  /** Une touche a été reprise par Retour arrière ; `emptied` : à l'instant, et l'année du champ est donc vide. */
  let erased = false;
  let emptied = false;
  /** Date entière, posée dans le champ : la touche suivante en commence une autre. */
  let complete = false;
  /** Date commencée par l'année, posée puis reprise. Le champ n'attend plus que son année : un chiffre seul est donc la fin du jour. */
  let retaken = '';
  const clear = (): void => {
    text = retaken = '';
    erased = emptied = complete = false;
  };
  return {
    clear,
    /** Date à poser dans le champ à la place de cette touche, vide si elle n'existe pas ; `null` : la touche est pour le champ. */
    press(key: string): string | null {
      if (key === 'Backspace') {
        if (complete && /^\d{4}\D/.test(text)) [retaken, text] = [text.slice(0, -1), ''];
        else if (text === '') retaken = '';
        else text = text.slice(0, -1);
        erased = text !== '';
        emptied = true;
        complete = false;
        return null;
      }
      if (complete) clear();
      emptied = false;
      if (!/^[\d\-/.]$/.test(key)) {
        clear();
        return null;
      }
      text += key;
      const value = typedDate(type, text, { erased, locale });
      complete = value !== null || (!erased && /^\d{8}$/.test(text));
      return value;
    },
    /** Date à poser quand la personne quitte le champ, qui vaut alors `current` ; `null` : rien à changer. */
    leave(current: string): string | null {
      const keys = /^\d$/.test(text) ? retaken + text : text;
      return complete || emptied ? null : (typedDate(type, keys, { done: true, erased, locale }) ?? withCentury(current, keys));
    },
  };
}

const dateField = (target: EventTarget | null): HTMLInputElement | null => (target instanceof HTMLInputElement && LAST[target.type] !== undefined ? target : null);

/** Par l'accès d'origine du navigateur : React ne voit un changement que s'il ne l'a pas écrit lui-même. */
function put(field: HTMLInputElement, value: string): void {
  if (field.value === value && value !== '') return;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value);
  field.dispatchEvent(new Event('input', { bubbles: true }));
  field.dispatchEvent(new Event('change', { bubbles: true }));
}

export function watchDateFields(doc: Document): () => void {
  const locale = doc.defaultView?.navigator.language || 'fr-FR';
  let keys = typedKeys('', locale);
  const limit = (e: Event): void => {
    const field = dateField(e.target);
    if (field && !field.max) field.max = LAST[field.type]!;
  };
  /** La personne quitte le champ, ou en change une autre partie. */
  const finish = (target: EventTarget | null): void => {
    const field = dateField(target);
    const value = field && keys.leave(field.value);
    keys.clear();
    if (field && value !== null) put(field, value);
  };
  const onPointerDown = (e: Event): void => {
    finish(doc.activeElement);
    limit(e);
  };
  const onFocus = (e: Event): void => {
    keys = typedKeys(dateField(e.target)?.type ?? '', locale);
    limit(e);
  };
  const onFocusOut = (e: Event): void => finish(e.target);
  const onKeyDown = (e: KeyboardEvent): void => {
    const field = dateField(e.target);
    if (!field || field.readOnly || field.disabled || MODIFIERS.has(e.key)) return;
    if (e.key === 'Tab' || e.key === 'Enter') return finish(field);
    if (e.ctrlKey || e.metaKey || e.altKey) return keys.clear();
    const value = keys.press(e.key);
    if (value === null) return;
    e.preventDefault();
    put(field, value);
  };
  // `pointerover` : la limite est là avant le clic, qui choisit le jour, le mois ou l'année.
  const passive = { capture: true, passive: true } as const;
  doc.addEventListener('pointerover', limit, passive);
  doc.addEventListener('pointerdown', onPointerDown, passive);
  doc.addEventListener('focusin', onFocus, true);
  doc.addEventListener('focusout', onFocusOut, true);
  doc.addEventListener('keydown', onKeyDown, true);
  return () => {
    doc.removeEventListener('pointerover', limit, true);
    doc.removeEventListener('pointerdown', onPointerDown, true);
    doc.removeEventListener('focusin', onFocus, true);
    doc.removeEventListener('focusout', onFocusOut, true);
    doc.removeEventListener('keydown', onKeyDown, true);
  };
}
