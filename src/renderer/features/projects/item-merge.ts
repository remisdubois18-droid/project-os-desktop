/**
 * Saisie d'une fiche face à une modification faite ailleurs (RCI-01, audit du 21/12/2026 ; enregistrement champ par champ, D-478).
 * Chaque champ touché garde la valeur lue au premier changement (`base`). Un champ qui a aussi changé ailleurs depuis, avec une autre
 * valeur que la saisie, est un conflit (y compris une saisie revenue à la valeur de départ) : il est nommé, et rien ne l'écrase sans
 * l'accord de la personne. Les autres champs suivent la version à jour. Fonctions pures, sans écran.
 */
import type { FieldValue, Item } from '../../../core/contracts/entities';
import type { ObjectTypeDef } from '../../../core/contracts/method';
import { displayValue, normalizeFieldValue, type ItemNames } from '../../../core/domain/fields';

/** Champ d'une fiche : `title`, `phase` ou `fields.<clé>` (mêmes chemins que les anomalies de la partie locale). */
export type ItemKey = string;
export type ItemContent = Pick<Item, 'rev' | 'title' | 'phase' | 'fields'>;

const FIELD = 'fields.';
export const fieldKeyOf = (key: ItemKey): string | null => (key.startsWith(FIELD) ? key.slice(FIELD.length) : null);
const defOf = (type: ObjectTypeDef, key: ItemKey) => type.fields.find((f) => `${FIELD}${f.key}` === key);

/** Valeur enregistrée d'un champ ; `null` quand il est vide. */
export function savedValue(item: ItemContent, key: ItemKey): FieldValue {
  if (key === 'title') return item.title;
  if (key === 'phase') return item.phase ?? null;
  return item.fields[fieldKeyOf(key) ?? key] ?? null;
}

/** Valeur telle que la partie locale l'enregistrerait (espaces de bord retirés, vide = `null`) ; une valeur refusée reste telle quelle. */
export function normalValue(type: ObjectTypeDef, key: ItemKey, value: FieldValue | undefined): FieldValue {
  if (key === 'title') return String(value ?? '').trim();
  if (key === 'phase') return value || null;
  const def = defOf(type, key);
  if (!def) return value ?? null;
  const r = normalizeFieldValue(def, value);
  return r.issue ? (value ?? null) : r.value;
}

/** Même valeur une fois enregistrée ; l'ordre des cases cochées ne compte pas. */
export function sameValue(type: ObjectTypeDef, key: ItemKey, a: FieldValue | undefined, b: FieldValue | undefined): boolean {
  const text = (v: FieldValue | undefined) => {
    const n = normalValue(type, key, v);
    return JSON.stringify(Array.isArray(n) ? [...n].sort() : n);
  };
  return text(a) === text(b);
}

/** Libellé d'un champ de la fiche. */
export function keyLabel(type: ObjectTypeDef, key: ItemKey): string {
  if (key === 'title') return type.titleLabel ?? 'Titre';
  if (key === 'phase') return 'Étape';
  return defOf(type, key)?.label ?? key;
}

export interface EditConflict {
  key: ItemKey;
  label: string;
  /** Valeur de la version à jour, lisible. */
  theirs: string;
  /** Valeur saisie dans la fiche, lisible. */
  mine: string;
}

/** Valeur lisible dans un bandeau : « vide », ou entre guillemets, coupée au-delà de 80 signes (description longue). */
const SHOWN_MAX = 80;
const flat = (s: string) => s.replace(/\s+/g, ' ').trim();
const shown = (s: string) => {
  const t = flat(s);
  if (t === '') return 'vide';
  return `« ${t.length > SHOWN_MAX ? `${t.slice(0, SHOWN_MAX - 1)}…` : t} »`;
};

/** Deux longs textes qui commencent pareil : chacun se montre à partir d'un mot avant leur première différence, sinon ils se liraient identiques. */
const BEFORE = 20;
function fromDifference(a: string, b: string): [string, string] {
  const [x, y] = [flat(a), flat(b)];
  let same = 0;
  while (same < x.length && x[same] === y[same]) same += 1;
  if (Math.max(x.length, y.length) <= SHOWN_MAX || same <= BEFORE) return [shown(a), shown(b)];
  const start = x.lastIndexOf(' ', same - BEFORE) + 1;
  const cut = (t: string) => {
    const rest = t.slice(start);
    return `« ${start > 0 ? '…' : ''}${rest.length > SHOWN_MAX ? `${rest.slice(0, SHOWN_MAX - 1)}…` : rest} »`;
  };
  return [cut(x), cut(y)];
}

/** Valeur lisible d'un champ : « vide », « aucune étape », ou entre guillemets. `names` : éléments du projet, pour nommer un élément lié. */
export function shownValue(type: ObjectTypeDef, key: ItemKey, value: FieldValue, phaseLabel: (key: string | null) => string, names?: ItemNames): string {
  if (key === 'title') return shown(String(value ?? ''));
  if (key === 'phase') {
    const label = phaseLabel(typeof value === 'string' ? value : null);
    return label.trim() === '' ? 'aucune étape' : shown(label);
  }
  return shown(displayValue(defOf(type, key), value, names));
}

/** Champ changé des deux côtés, avec deux valeurs différentes. */
export function inConflict(type: ObjectTypeDef, item: ItemContent, key: ItemKey, base: FieldValue, mine: FieldValue): boolean {
  const theirs = savedValue(item, key);
  return !sameValue(type, key, base, theirs) && !sameValue(type, key, theirs, mine);
}

export function conflictOf(type: ObjectTypeDef, item: ItemContent, key: ItemKey, mine: FieldValue, phaseLabel: (key: string | null) => string, names?: ItemNames): EditConflict {
  const their = savedValue(item, key);
  const label = keyLabel(type, key);
  if (key === 'phase') return { key, label, theirs: shownValue(type, key, their, phaseLabel), mine: shownValue(type, key, mine, phaseLabel) };
  const text = (v: FieldValue) => (key === 'title' ? String(v ?? '') : displayValue(defOf(type, key), v, names));
  const [theirs, ours] = fromDifference(text(their), text(mine));
  return { key, label, theirs, mine: ours };
}

export const CHANGED_ELSEWHERE_TITLE = 'Cet élément a été modifié ailleurs pendant votre saisie.';
export const CONFLICT_INTRO = 'Rien n’est remplacé sans votre accord. Choisissez la valeur à garder :';
export const KEEP_MINE = 'Garder ma saisie';
export const TAKE_THEIRS = 'Prendre la version à jour';

/** Une ligne par conflit : « Échéance : version à jour « 28/02/2027 », votre saisie « 10/01/2027 » ». */
export function conflictLine(c: EditConflict): string {
  return `${c.label} : version à jour ${c.theirs}, votre saisie ${c.mine}`;
}
