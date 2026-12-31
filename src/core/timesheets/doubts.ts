/**
 * Temps à vérifier avant d'enregistrer (D-1381) : plus d'une journée le même jour, ou un jour à venir. Dit, jamais refusé : une faute de frappe se
 * voit, une saisie voulue s'enregistre.
 */
import { dayLongName } from '../domain/calendar-weeks';
import { formatAmount } from '../finance/format';
import { unitKind } from './convert';

/** Temps d'une personne un jour donné, saisie comprise : un total par unité. */
export interface DayTime {
  day: string;
  totals: readonly { unit: string; total: number }[];
}

const MOST = { days: { max: 1, said: 'plus d’une journée' }, hours: { max: 24, said: 'plus de 24 heures' } } as const;

/** `entered` : les seuls jours où la personne vient de saisir. `null` : rien d'étonnant. */
export function timeDoubts(entered: readonly DayTime[], today: string): string | null {
  const said = [...entered]
    .sort((a, b) => a.day.localeCompare(b.day))
    .flatMap(({ day, totals }) => {
      const much = totals.flatMap(({ unit, total }) => {
        const kind = unitKind(unit);
        return kind !== null && total > MOST[kind].max ? [`${formatAmount(total)} ${unit}, ${MOST[kind].said}`] : [];
      });
      const why = [...much, ...(day > today && totals.some((t) => t.total > 0) ? ['jour à venir'] : [])];
      return why.length > 0 ? [`le ${dayLongName(day)} (${why.join(' ; ')})`] : [];
    });
  return said.length === 0 ? null : `À vérifier : ${said.join(', ')}. Vous pouvez enregistrer quand même.`;
}
