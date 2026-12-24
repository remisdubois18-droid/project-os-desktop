/**
 * « Modifier rapidement » (D-552), sans React : n'écrit que ce que la personne a changé, sur la carte telle qu'elle est maintenant. Un
 * champ changé ailleurs pendant la saisie n'est jamais écrasé en silence : la fenêtre dit sa nouvelle valeur, et un second
 * enregistrement garde celle de la personne.
 */
import type { Item } from '../../../../core/contracts/entities';
import type { FieldDef } from '../../../../core/contracts/method';
import { displayValue } from '../../../../core/domain/fields';
import type { Atomic, CallFn } from '../../../api/atomic';

export const TITLE = 'title';

export interface TypedValue {
  value: string;
  /** Valeur de la carte quand la personne a commencé à changer ce champ, ou qu'elle a lue depuis dans le message. */
  base: string;
}
export type Typed = Readonly<Record<string, TypedValue>>;

/** Valeur d'un champ de la fenêtre, telle qu'elle s'y écrit ; `TITLE` : le titre. */
export function valueOf(item: Pick<Item, 'title' | 'fields'>, key: string): string {
  if (key === TITLE) return item.title;
  const v = item.fields[key];
  return typeof v === 'string' ? v : '';
}

/** `changed` : champs changés ailleurs, avec leur valeur d'aujourd'hui ; rien n'est écrit. */
export function saveQuickEdit(batch: Atomic<CallFn>, id: string, typed: Typed): Promise<{ changed: { key: string; now: string }[] }> {
  return batch(async (call) => {
    const now = await call('items.get', { id });
    const mine = Object.entries(typed).filter(([key, t]) => t.value !== valueOf(now, key));
    const changed = mine.filter(([key, t]) => t.base !== valueOf(now, key)).map(([key]) => ({ key, now: valueOf(now, key) }));
    if (changed.length > 0 || mine.length === 0) return { changed };
    const fields = Object.fromEntries(mine.filter(([key]) => key !== TITLE).map(([key, t]) => [key, t.value || null]));
    const title = mine.find(([key]) => key === TITLE)?.[1].value;
    await call('items.update', { id, rev: now.rev, ...(title !== undefined ? { title } : {}), ...(Object.keys(fields).length > 0 ? { fields } : {}) });
    return { changed };
  });
}

/** Phrase d'un champ changé ailleurs. */
export const changedElsewhere = (field: FieldDef | null, now: string): string =>
  `« ${field?.label ?? 'Titre'} » a changé pendant votre saisie : ${now === '' ? 'plus de valeur' : `« ${field ? displayValue(field, now) : now} »`}.`;
export const SAVE_AGAIN = 'Enregistrez de nouveau pour garder votre valeur.';
