/**
 * Audit du 18/12/2026, chantier D2 (PIL-02, VIS-03) : les encarts du tableau de bord qui n'ont rien à montrer sont masqués
 * (`DashboardCard` `empty`) et nommés sur une seule ligne « Rien à signaler : … », au lieu d'occuper chacun une case presque
 * blanche. Chaque encart masqué se déclare ici ; le tableau de bord lit la liste. Hors d'un tableau de bord (aucun
 * fournisseur), rien n'est déclaré.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

interface QuietCards {
  set(id: string, title: string, quiet: boolean): void;
}

const QuietCardsContext = createContext<QuietCards | null>(null);

/** Déclare l'encart `id` comme « rien à signaler » tant que `quiet` est vrai. */
export function useDeclareQuiet(id: string, title: string, quiet: boolean): void {
  const ctx = useContext(QuietCardsContext);
  useEffect(() => {
    if (!ctx || !quiet) return undefined;
    ctx.set(id, title, true);
    return () => ctx.set(id, title, false);
  }, [ctx, id, title, quiet]);
}

/**
 * Fournisseur : garde les encarts déclarés vides et les rend, dans l'ordre de la page, à `children(titres)`. L'ordre suit la
 * place des encarts dans `root` (attribut `data-cockpit`) ; sans racine, l'ordre des déclarations.
 */
export function QuietCardsProvider({ root, children }: { root: () => HTMLElement | null; children: (titles: string[]) => ReactNode }) {
  const [quiet, setQuiet] = useState<ReadonlyMap<string, string>>(new Map());
  const set = useCallback((id: string, title: string, on: boolean) => {
    setQuiet((prev) => {
      if (on ? prev.get(id) === title : !prev.has(id)) return prev;
      const next = new Map(prev);
      if (on) next.set(id, title);
      else next.delete(id);
      return next;
    });
  }, []);
  const value = useMemo(() => ({ set }), [set]);
  const el = root();
  const order = el ? [...el.querySelectorAll<HTMLElement>('[data-cockpit]')].map((n) => n.dataset.cockpit ?? '') : [];
  const rank = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
  const titles = [...quiet.entries()].sort((a, b) => rank(a[0]) - rank(b[0])).map(([, t]) => t);
  return <QuietCardsContext.Provider value={value}>{children(titles)}</QuietCardsContext.Provider>;
}

/** Phrase de la ligne : « Rien à signaler : Blocages, Météo du projet. » (vide : aucune ligne). */
export function quietLineText(titles: readonly string[]): string {
  return titles.length === 0 ? '' : `Rien à signaler : ${titles.join(', ')}.`;
}
