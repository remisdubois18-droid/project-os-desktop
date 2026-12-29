/**
 * Longues listes des écrans de suivi (VIT-06, D-1122) : même règle de tranches que les listes communes (`slices.tsx`), avec la fin de
 * tranche déjà rangée dans la ligne d'un tableau ou d'une liste. Les comptes, les tris et les exports portent toujours sur la liste entière.
 */
import { MoreButton, useSlices } from './slices';

export interface Slice<T> {
  /** Lignes à dessiner. */
  shown: readonly T[];
  /** Nombre de lignes pas encore dessinées. */
  rest: number;
  more(): void;
}

/** Une limite par `key` : donner le filtre ou le groupe quand un changement doit repartir de la première tranche. */
export function useSliced(): <T>(rows: readonly T[], key?: string) => Slice<T> {
  const slices = useSlices();
  return (rows, key = '') => {
    const limit = slices.limitOf(key);
    return { shown: rows.length > limit ? rows.slice(0, limit) : rows, rest: Math.max(0, rows.length - limit), more: () => slices.more(key) };
  };
}

type Rest = Pick<Slice<unknown>, 'rest' | 'more'>;

/** Dernière ligne d'un tableau coupé ; rien quand tout est affiché. */
export function MoreRow({ slice, what, span }: { slice: Rest; what: string; span: number }) {
  if (slice.rest === 0) return null;
  return (
    <tr data-more={what}>
      <td colSpan={span}>
        <MoreButton what={what} rest={slice.rest} onMore={slice.more} />
      </td>
    </tr>
  );
}

/** Dernière ligne d'une liste coupée. */
export function MoreItem({ slice, what }: { slice: Rest; what: string }) {
  if (slice.rest === 0) return null;
  return (
    <li data-more={what}>
      <MoreButton what={what} rest={slice.rest} onMore={slice.more} />
    </li>
  );
}
