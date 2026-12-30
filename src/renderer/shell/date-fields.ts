/**
 * Dates tapées au clavier (D-1437), une fois pour tous les champs de date de l'application.
 *
 * Le champ de date du navigateur compte des chiffres et ignore les séparateurs. Une date tapée autrement qu'en deux, deux et quatre chiffres
 * y devient une tout autre date, acceptée sans rien dire : « 5/1/2027 » donne l'an 27, « 05/01/27 » aussi, « 2026-12-15 » l'an 61215. La
 * suite des touches est donc relue, et la date voulue posée dans le champ. Une année a aussi quatre chiffres au plus.
 *
 * Une date que le champ comprend déjà n'est jamais touchée. Un champ qui a sa propre date limite la garde.
 */
const LAST: Readonly<Record<string, string>> = { date: '9999-12-31', month: '9999-12', 'datetime-local': '9999-12-31T23:59' };
const MODIFIERS = new Set(['Shift', 'CapsLock', 'NumLock']);
/** Date finie que le champ a comprise seul : la touche suivante en commence une autre. */
const UNDERSTOOD = /^(?:\d\d([-/.])\d\d\1\d{4}|\d{8})$/;

/** Ordre du jour et du mois dans les champs du poste. */
const dayFirst = (locale: string): boolean => {
  const order = new Intl.DateTimeFormat(locale).formatToParts(new Date(0)).map((p) => p.type);
  return order.indexOf('day') < order.indexOf('month');
};

/** Date qui existe, ou `null`. */
function real(year: string, month: string, day: string): string | null {
  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return Number(year) >= 1000 && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : null;
}

/**
 * Valeur voulue pour une suite de touches que le champ lirait de travers ; `null` s'il la lit bien, ou si ce n'est pas une date.
 * `done` : la personne quitte le champ. Avant cela, « 2026-1-2 » peut encore devenir le 25, et « 05/01/20 » l'année 2027.
 */
export function typedDate(type: string, typed: string, { done = false, locale = 'fr-FR' }: { done?: boolean; locale?: string } = {}): string | null {
  if (type === 'month') {
    const m = /^(\d{4})[-/.](\d\d)$/.exec(typed);
    return m && (real(m[1]!, m[2]!, '01')?.slice(0, 7) ?? null);
  }
  if (type !== 'date') return null;
  const yearFirst = (done ? /^(\d{4})([-/.])(\d\d?)\2(\d\d?)$/ : /^(\d{4})([-/.])(\d\d?)\2(\d\d|[4-9])$/).exec(typed);
  if (yearFirst) return real(yearFirst[1]!, yearFirst[3]!, yearFirst[4]!);
  const inOrder = /^(\d\d?)([-/.])(\d\d?)\2(\d{4}|\d\d)$/.exec(typed) ?? (done ? /^(\d\d)()(\d\d)(\d\d)$/.exec(typed) : null);
  if (!inOrder) return null;
  const [first, second, end] = [inOrder[1]!, inOrder[3]!, inOrder[4]!];
  if (end.length === 2 ? !done : first.length + second.length === 4) return null;
  const year = end.length === 2 ? `20${end}` : end;
  return dayFirst(locale) ? real(year, second, first) : real(year, first, second);
}

const dateField = (target: EventTarget | null): HTMLInputElement | null => (target instanceof HTMLInputElement && LAST[target.type] !== undefined ? target : null);

/** Par l'accès d'origine du navigateur : React ne voit un changement que s'il ne l'a pas écrit lui-même. */
function put(field: HTMLInputElement, value: string): void {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value);
  field.dispatchEvent(new Event('input', { bubbles: true }));
  field.dispatchEvent(new Event('change', { bubbles: true }));
}

export function watchDateFields(doc: Document): () => void {
  let typed = '';
  const locale = doc.defaultView?.navigator.language || 'fr-FR';
  const limit = (e: Event): void => {
    const field = dateField(e.target);
    if (field && !field.max) field.max = LAST[field.type]!;
  };
  /** La personne quitte le champ. Un champ vidé ou incomplet le reste. */
  const finish = (field: HTMLInputElement | null): void => {
    const value = field && typedDate(field.type, typed, { done: true, locale });
    typed = '';
    if (field && value && field.value !== '' && field.value !== value && !field.readOnly && !field.disabled) put(field, value);
  };
  const onPointerDown = (e: Event): void => {
    finish(e.target === doc.activeElement ? null : dateField(doc.activeElement));
    limit(e);
  };
  const onFocus = (e: Event): void => {
    typed = '';
    limit(e);
  };
  const onKeyDown = (e: KeyboardEvent): void => {
    const field = dateField(e.target);
    if (!field || MODIFIERS.has(e.key)) return;
    if (e.key === 'Tab' || e.key === 'Enter') return finish(field);
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
    if (plain && e.key === 'Backspace') return void (typed = typed.slice(0, -1));
    if (!plain || !/^[\d\-/.]$/.test(e.key)) return void (typed = '');
    typed = (UNDERSTOOD.test(typed) ? '' : typed) + e.key;
    const value = typedDate(field.type, typed, { locale });
    if (value === null || field.readOnly || field.disabled) return;
    typed = '';
    e.preventDefault();
    put(field, value);
  };
  // `pointerover` : la limite est là avant le clic, qui choisit le jour, le mois ou l'année.
  doc.addEventListener('pointerover', limit, { capture: true, passive: true });
  doc.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
  doc.addEventListener('focusin', onFocus, true);
  doc.addEventListener('keydown', onKeyDown, true);
  return () => {
    doc.removeEventListener('pointerover', limit, true);
    doc.removeEventListener('pointerdown', onPointerDown, true);
    doc.removeEventListener('focusin', onFocus, true);
    doc.removeEventListener('keydown', onKeyDown, true);
  };
}
