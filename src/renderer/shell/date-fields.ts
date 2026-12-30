/**
 * Dates tapées au clavier (D-1437), une fois pour tous les champs de date de l'application.
 *
 * Le champ de date du navigateur compte des chiffres et ignore les séparateurs. Une date tapée autrement qu'en deux, deux et quatre chiffres
 * y devient une tout autre date, acceptée sans rien dire : « 5/1/2027 » donne l'an 27, « 05/01/27 » aussi, « 2026-12-15 » l'an 61215. La
 * suite des touches est donc relue, et la date voulue posée dans le champ. Une année a aussi quatre chiffres au plus.
 *
 * Une suite qui n'est pas une date entière est laissée au champ. Un champ qui a sa propre date limite la garde.
 */
const LAST: Readonly<Record<string, string>> = { date: '9999-12-31', month: '9999-12', 'datetime-local': '9999-12-31T23:59' };
const MODIFIERS = new Set(['Shift', 'CapsLock', 'NumLock', 'Control', 'Alt', 'AltGraph', 'Meta']);
/** Année d'un projet, et non des chiffres mal rangés. */
const likely = (year: string): boolean => /^(?:19|20|21)\d\d$/.test(year);

/** Ordre du jour et du mois dans les champs du poste. */
const dayFirst = (locale: string): boolean => {
  const order = new Intl.DateTimeFormat(locale).formatToParts(new Date(0)).map((p) => p.type);
  return order.indexOf('day') < order.indexOf('month');
};

/** Date entière ; vide si elle n'existe pas, comme dans le champ (« 31/02/2027 »). */
function real(year: string, month: string, day: string): string {
  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return Number(year) >= 1000 && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : '';
}

/**
 * Année à quatre chiffres. Retour arrière vide toute l'année dans le champ : la personne la retape en entier (« 202|2028 »), en deux chiffres
 * (« 202|28 »), ou reprend au chiffre effacé (« 202|8 »).
 */
function yearOf(digits: string): string {
  const last = digits.slice(-4);
  if (digits.length === 4 || digits.length > 5 || likely(last)) return last;
  return `${digits.length === 5 ? digits.slice(0, 2) : '20'}${digits.slice(-2)}`;
}

export interface TypedState {
  /** La personne quitte le champ. Avant cela, « 2026-1-2 » peut encore devenir le 25, et « 5/1/20 » l'année 2027. */
  done?: boolean;
  /** Une touche a été reprise par Retour arrière. */
  erased?: boolean;
  locale?: string;
}

/** Date que veut dire une suite de touches, vide si elle n'existe pas ; `null` si le champ la lit bien seul, ou si elle n'est pas entière. */
export function typedDate(type: string, typed: string, { done = false, erased = false, locale = 'fr-FR' }: TypedState = {}): string | null {
  if (type === 'month') {
    const m = /^(\d{4})[-/.](\d\d)$/.exec(typed);
    return m && real(m[1]!, m[2]!, '01').slice(0, 7);
  }
  if (type !== 'date') return null;
  const inOrder = (first: string, second: string, year: string) => (dayFirst(locale) ? real(year, second, first) : real(year, first, second));
  const yearFirst = (done ? /^(\d{4})([-/.])(\d\d?)\2(\d\d?)$/ : /^(\d{4})([-/.])(\d\d?)\2(\d\d)$/).exec(typed);
  if (yearFirst) return real(yearFirst[1]!, yearFirst[3]!, yearFirst[4]!);
  // Une année reprise en route n'est sûre qu'à la sortie du champ.
  if (erased && !done) return null;
  const digits = /^(\d\d)(\d\d)(\d{4,})$/.exec(typed);
  if (digits) {
    // « 20261215 » : l'an 1215 n'est pas celui d'un projet.
    const iso = typed.length === 8 && !likely(digits[3]!) && likely(typed.slice(0, 4)) ? real(typed.slice(0, 4), typed.slice(4, 6), typed.slice(6)) : '';
    return iso || (erased ? inOrder(digits[1]!, digits[2]!, yearOf(digits[3]!)) : null);
  }
  const parts = (erased ? /^(\d\d?)([-/.])(\d\d?)\2(\d{2,8})$/ : done ? /^(\d\d?)([-/.])(\d\d?)\2(\d{4}|\d\d)$/ : /^(\d\d?)([-/.])(\d\d?)\2(\d{4})$/).exec(typed);
  // « 05/01/27 » : le champ a bien lu le jour et le mois, seul le siècle manque (`withCentury`).
  if (!parts || (!erased && typed.length === 8 && parts[4]!.length === 2)) return null;
  return inOrder(parts[1]!, parts[3]!, yearOf(parts[4]!));
}

/** « 27 » tapé pour l'année donne l'an 27 : c'est 2027. `null` si l'année du champ n'est pas celle qui vient d'être tapée. */
export function withCentury(value: string, typed: string): string | null {
  const [, year, rest] = /^00(\d\d)(-.+)$/.exec(value) ?? [];
  return year !== undefined && typed.endsWith(year) ? `20${year}${rest!}` : null;
}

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
