/**
 * Compte d'un retard à l'écran (D-620) : le choix de la personne et les jours de travail sont lus une fois par le cadre de l'Espace de
 * travail ; chaque écran demande son nombre ici, avec la personne responsable. Les mots viennent de `core/domain/late-days.ts`.
 */
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { toIsoDate } from '../../core/domain/dates';
import { calendarLate, DEFAULT_LATE_UNIT, type LateCounter, type LateUnit } from '../../core/domain/late-days';
import { lateCounterFrom } from '../../core/reminders/late';
import { call } from '../api/client';
import { useQuery } from '../api/hooks';

interface LateSetting {
  unit: LateUnit;
  count: LateCounter;
}
/** Hors du cadre de l'Espace de travail, aucun jour de travail n'est lu : jours du calendrier. */
const LateDaysContext = createContext<LateSetting>({ unit: DEFAULT_LATE_UNIT, count: calendarLate });

/** Pendant la lecture : « En retard », sans un nombre qui changerait aussitôt. */
const notYet: LateCounter = () => ({ days: 0, unit: 'work' });

/** `unit` : le choix gardé ; `undefined` tant qu'il n'est pas lu. */
export function LateDaysProvider({ unit, children }: { unit: LateUnit | undefined; children: ReactNode }) {
  // Un projet reçu, rendu ou repris change aussi les jours portés.
  const days = useQuery(() => call('workcal.get', {}), [], (n) => n.some((x) => x.action.startsWith('workcal.') || x.entityKind === 'workspace' || x.entityKind === 'project'));
  const { data, failed } = days;
  const today = toIsoDate(new Date());
  const value = useMemo((): LateSetting => {
    const reading = unit === undefined || (unit === 'work' && !data && !failed);
    return { unit: unit ?? DEFAULT_LATE_UNIT, count: reading ? notYet : lateCounterFrom(unit, data ?? null, today) };
  }, [unit, data, failed, today]);
  return <LateDaysContext.Provider value={value}>{children}</LateDaysContext.Provider>;
}

/** Écrans d'un projet : ses retards comptent avec les jours de ce projet, sans le redire à chaque ligne. */
export function ProjectLateDays({ projectId, children }: { projectId: string; children: ReactNode }) {
  const { unit, count } = useContext(LateDaysContext);
  const value = useMemo((): LateSetting => ({ unit, count: (due, today, who, project = projectId) => count(due, today, who, project) }), [unit, count, projectId]);
  return <LateDaysContext.Provider value={value}>{children}</LateDaysContext.Provider>;
}

/** Nombre de jours de retard, d'après le choix de la personne. */
export const useLateCount = (): LateCounter => useContext(LateDaysContext).count;
/** Choix de la personne, pour une ligne dont le compte est déjà fait (rappels, messages). */
export const useLateUnit = (): LateUnit => useContext(LateDaysContext).unit;
