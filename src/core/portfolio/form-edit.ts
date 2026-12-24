/**
 * Modification d'une fiche pendant qu'elle change ailleurs (coupures-4, coupuv-6, relecture de la version 2) — pur. Seuls les champs que la
 * personne a touchés partent ; un champ touché des deux côtés est signalé avec sa valeur du moment, jamais écrasé sans le dire.
 */

/** Champs changés ici et ailleurs, vers deux valeurs différentes, avec celle qui est enregistrée. */
export type Clashes<T> = Partial<Record<keyof T, string>>;

export interface FormEdit<T> {
  /** Champs à enregistrer : ceux que la personne a changés. */
  patch: Partial<T>;
  clashes: Clashes<T>;
}

const text = (value: unknown): string => JSON.stringify(value ?? null);

/**
 * `opened` : à l'ouverture de la fenêtre ; `typed` : ce qui est saisi ; `current` : ce qui est enregistré maintenant. `together` : champs
 * qui n'ont de sens qu'ensemble (un montant et sa devise) ; en toucher un, c'est répondre de tous.
 */
export function formEdit<T extends object>(opened: T, typed: T, current: T, together: readonly (keyof T)[] = []): FormEdit<T> {
  const keys = Object.keys(typed) as (keyof T)[];
  const differs = (a: T, b: T, k: keyof T) => text(a[k]) !== text(b[k]);
  const group = together.some((k) => differs(typed, opened, k)) ? together : [];
  const touched = keys.filter((k) => group.includes(k) || differs(typed, opened, k));
  return {
    patch: Object.fromEntries(touched.map((k) => [k, typed[k]])) as Partial<T>,
    clashes: Object.fromEntries(touched.filter((k) => differs(current, opened, k) && differs(current, typed, k)).map((k) => [k, text(current[k])])) as Clashes<T>,
  };
}

/** Vrai si chaque conflit a déjà été montré avec cette même valeur : le second « Enregistrer » vaut alors accord. */
export const clashesSeen = <T>(clashes: Clashes<T>, seen: Clashes<T>): boolean => (Object.keys(clashes) as (keyof T)[]).every((k) => seen[k] === clashes[k]);
