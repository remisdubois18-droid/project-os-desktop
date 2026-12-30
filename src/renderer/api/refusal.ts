/**
 * Ce qu'un refus dit à la personne, en une seule façon pour les annonces et les fenêtres : le message, puis ce qui le précise (problèmes
 * champ par champ, puis raisons), sans rien répéter. « Certaines valeurs sont invalides. » n'aide pas à corriger : quand un seul
 * problème est nommé, il prend sa place.
 */
interface Refused {
  message: string;
  issues?: readonly { message: string }[];
  reasons?: readonly string[];
}

const VAGUE = 'Certaines valeurs sont invalides.';

export function refusal(e: Refused): { title: string; lines: string[] } {
  const lines = [...new Set([...(e.issues ?? []).map((i) => i.message), ...(e.reasons ?? [])])].filter((l) => l !== e.message);
  return e.message === VAGUE && lines.length === 1 ? { title: lines[0]!, lines: [] } : { title: e.message, lines };
}

/** La même chose en une phrase, pour une fenêtre ou un lecteur d'écran. */
export function refusalText(refused: Refused): string {
  const { title, lines } = refusal(refused);
  return [title, ...lines].join(' ');
}

/** Un autre membre de l'équipe porte déjà ce nom : la personne peut le garder, en le sachant (D-1211). */
export const saysSharedName = (e: { details?: unknown }): boolean => (e.details as { reason?: unknown } | undefined)?.reason === 'shared_name';
