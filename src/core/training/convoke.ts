/** Convoquer à une session (D-1114) : le texte proposé, le moment pour l'agenda et ce qui se note. Fonctions pures. */
import { formatDateFr } from '../domain/dates';
import type { SessionRow } from './compute';
import type { TrainingConfig } from './config';

/** Personnes à convoquer : inscrites à une session à venir, dont la date est fixée. */
export const toConvoke = (s: SessionRow) => (s.cancelled || s.past || !s.date ? [] : s.registrations.filter((r) => r.status === 'registered'));

export function convocationText(course: string, s: SessionRow): { subject: string; body: string } {
  const day = !s.date ? null : s.end ? `du ${formatDateFr(s.date)} au ${formatDateFr(s.end)}` : `le ${formatDateFr(s.date)}`;
  const facts = [day && `Quand : ${day}${s.hours ? `, ${s.hours}` : ''}`, s.place && `Où : ${s.place}`, s.trainer && `Qui forme : ${s.trainer}`].filter(Boolean);
  return {
    subject: `Convocation : ${course}`.slice(0, 200),
    body: `Bonjour,\n\nVotre place est retenue pour la formation « ${course} ».\n\n${facts.join('\n')}\n\nSi vous ne pouvez pas venir, merci de répondre à ce message.`,
  };
}

/** Ce qui s'écrit une fois le message parti ; `null` : la méthode n'a pas de champ pour le garder. */
export function calledFields(config: TrainingConfig, today: string, email: string): Record<string, string> | null {
  const { emailField, calledField } = config.registrations;
  const fields = { ...(emailField ? { [emailField]: email } : {}), ...(calledField ? { [calledField]: today } : {}) };
  return Object.keys(fields).length > 0 ? fields : null;
}
