/**
 * Contrôles propres à la clôture d'une réunion (UC-30, UC-31) : ce que les conditions de transition du noyau ne voient
 * pas parce que les participants ne sont pas des objets du noyau. Les autres contrôles (décisions non finalisées,
 * actions sans responsable ou échéance, réserves bloquantes) sont des conditions `linked` de la méthode, pas du code.
 */
import type { Participant } from '../contracts/api/meetings';
import type { WorkflowDef } from '../contracts/method';

/** Noms des participants dont la présence n'est pas qualifiée (« inconnue »), dans l'ordre de la liste. */
export function unqualifiedAttendees(participants: Pick<Participant, 'name' | 'attendance'>[]): string[] {
  return participants.filter((p) => p.attendance === 'unknown').map((p) => p.name);
}

/** Motif de refus lisible, ou `null` si toutes les présences sont qualifiées. */
export function unqualifiedAttendanceReason(names: string[]): string | null {
  if (names.length === 0) return null;
  return `${names.length === 1 ? 'La présence de ce participant n’est pas qualifiée' : `La présence de ces ${names.length} participants n’est pas qualifiée`} : ${names.join(', ')}. Indiquez présent, excusé ou absent avant de tenir la réunion.`;
}

/** Vrai si une transition du workflow entre ces deux états est déclarée dérogeable (même règle que les autres contrôles). */
export function isDerogableTransition(workflow: WorkflowDef | undefined, from: string, to: string): boolean {
  return (workflow?.transitions ?? []).some((t) => t.to === to && (t.from === '*' || t.from.includes(from)) && t.derogable === true);
}
