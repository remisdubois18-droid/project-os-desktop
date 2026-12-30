/**
 * Dates tapées au clavier (D-1437), une fois pour tous les champs de date de l'application.
 *
 * - Une année a quatre chiffres. Sans limite, le champ en accepte six.
 * - Une date commencée par l'année (« 2026-12-15 », comme dans un nom de fichier) est comprise. Le champ range d'office les deux premiers
 *   chiffres dans le jour ou le mois : il gardait une tout autre date, l'an 61215, ou 1215 une fois l'année limitée à quatre chiffres.
 *
 * Un champ qui a sa propre date limite la garde. Rien d'autre n'est lu : une date tapée dans l'ordre du champ n'est jamais touchée.
 */
const LAST: Readonly<Record<string, string>> = { date: '9999-12-31', month: '9999-12', 'datetime-local': '9999-12-31T23:59' };
const YEAR_FIRST: Readonly<Record<string, RegExp>> = { date: /^(\d{4})([-/.])(\d\d)\2(\d\d)$/, month: /^(\d{4})([-/.])(\d\d)$/ };
const MODIFIERS = new Set(['Shift', 'CapsLock', 'NumLock']);

/** Valeur du champ pour une saisie commencée par l'année ; `null` si ce n'en est pas une, ou si ce jour n'existe pas. */
export function yearFirstValue(type: string, typed: string): string | null {
  const m = YEAR_FIRST[type]?.exec(typed);
  if (!m) return null;
  const [year, month, day] = [m[1]!, m[3]!, m[4]];
  const date = new Date(`${year}-${month}-${day ?? '01'}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.getUTCMonth() + 1 !== Number(month) || Number(year) < 1000) return null;
  return day ? `${year}-${month}-${day}` : `${year}-${month}`;
}

const dateField = (target: EventTarget | null): HTMLInputElement | null => (target instanceof HTMLInputElement && LAST[target.type] !== undefined ? target : null);

export function watchDateFields(doc: Document): () => void {
  let typed = '';
  const limit = (e: Event): void => {
    const field = dateField(e.target);
    if (field && !field.max) field.max = LAST[field.type]!;
  };
  const restart = (e: Event): void => {
    typed = '';
    limit(e);
  };
  const onKeyDown = (e: KeyboardEvent): void => {
    const field = dateField(e.target);
    if (!field || MODIFIERS.has(e.key)) return;
    if (!/^[\d\-/.]$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey) return void (typed = '');
    typed += e.key;
    const value = yearFirstValue(field.type, typed);
    if (value === null || field.readOnly || field.disabled) return;
    typed = '';
    e.preventDefault();
    // Par l'accès d'origine du navigateur : React ne voit un changement que s'il ne l'a pas écrit lui-même.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
  };
  // `pointerover` : la limite est là avant le clic, qui choisit le jour, le mois ou l'année.
  doc.addEventListener('pointerover', limit, { capture: true, passive: true });
  doc.addEventListener('pointerdown', restart, { capture: true, passive: true });
  doc.addEventListener('focusin', restart, true);
  doc.addEventListener('keydown', onKeyDown, true);
  return () => {
    doc.removeEventListener('pointerover', limit, true);
    doc.removeEventListener('pointerdown', restart, true);
    doc.removeEventListener('focusin', restart, true);
    doc.removeEventListener('keydown', onKeyDown, true);
  };
}
