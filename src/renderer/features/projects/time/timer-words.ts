/** Ce que l'application propose et dit d'un minuteur en cours (D-562) : une seule fois pour tous les écrans. Fonctions pures. */
import { MINUTES_MAX, minutesText } from '../../../../core/domain/quick-add';
import { unitKind } from '../../../../core/timesheets/convert';

/** Une journée comptée plus longue que ceci vient sans doute d'un minuteur oublié. */
const LONG_MINUTES = 10 * 60;

/** Durée préremplie à l'arrêt, et le conseil qui va avec ; jamais une valeur que la fenêtre refuserait. `unit` nulle : pas encore lue. */
export function timerStart(minutes: number, unit: string | null): { text: string; advice: string | null } {
  const ran = `Le minuteur tourne depuis ${minutesText(minutes)}.`;
  if (unit !== null && unitKind(unit) === null) return { text: '', advice: `${ran} Ce projet compte en « ${unit} » : écrivez le nombre à ajouter.` };
  if (minutes > MINUTES_MAX) return { text: '', advice: `${ran} Écrivez le temps vraiment passé, 24 heures au plus.` };
  return { text: minutesText(minutes), advice: minutes >= LONG_MINUTES ? `${ran} L’avez-vous oublié ? Corrigez la durée avant d’enregistrer.` : null };
}
