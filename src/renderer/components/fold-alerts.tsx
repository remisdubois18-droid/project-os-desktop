/**
 * V-19 (audit du 21/12/2026) : un bloc replié qui contient une alerte le dit sur sa ligne de titre, avec le nombre. Rien quand il n'y en
 * a pas. Commun au budget, au tableau de bord, au portefeuille et aux réglages des méthodes.
 *
 * Un encart qui calcule lui-même ses alertes les annonce au bloc qui le range (`useFoldAlerts`, dans un `FoldAlertsScope`) ; hors d'un
 * bloc repliable, l'annonce ne fait rien.
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { plural } from './text';
import { Badge } from './ui';

export function FoldAlerts({ count, danger = false, one = 'alerte', many = 'alertes' }: { count: number; danger?: boolean; one?: string; many?: string }) {
  if (count <= 0) return null;
  return (
    <>
      {' '}
      <span data-fold-alerts={count}>
        <Badge tone={danger ? 'danger' : 'warning'}>{plural(count, one, many)}</Badge>
      </span>
    </>
  );
}

interface Announced {
  count: number;
  danger: boolean;
}
type Announce = (id: string, alerts: Announced) => void;
const FoldAlertsContext = createContext<Announce | null>(null);

/** Total des alertes annoncées par les encarts d'un bloc replié. */
export function useFoldTally(): Announced & { announce: Announce } {
  const [byId, setById] = useState<Readonly<Record<string, Announced>>>({});
  const announce = useCallback<Announce>((id, alerts) => {
    setById((all) => {
      const before = all[id];
      return (before?.count ?? 0) === alerts.count && (before?.danger ?? false) === alerts.danger ? all : { ...all, [id]: alerts };
    });
  }, []);
  const all = Object.values(byId);
  return { count: all.reduce((n, a) => n + a.count, 0), danger: all.some((a) => a.count > 0 && a.danger), announce };
}

export function FoldAlertsScope({ announce, children }: { announce: Announce; children: ReactNode }) {
  return <FoldAlertsContext.Provider value={announce}>{children}</FoldAlertsContext.Provider>;
}

/** Annonce les alertes d'un encart au bloc replié qui le contient ; retirées quand l'encart disparaît. */
export function useFoldAlerts(id: string, count: number, danger = false): void {
  const announce = useContext(FoldAlertsContext);
  useEffect(() => {
    announce?.(id, { count, danger });
    return () => announce?.(id, { count: 0, danger: false });
  }, [announce, id, count, danger]);
}
