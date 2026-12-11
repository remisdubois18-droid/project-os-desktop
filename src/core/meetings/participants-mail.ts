/**
 * Mandat D-288, suites-cr (D-310 Q6) : geste « Ajouter les participants » de l'envoi d'un compte rendu. Les adresses connues
 * des participants s'ajoutent aux destinataires déjà saisis (sans doublon, casse ignorée) ; ceux qui n'ont pas d'adresse sont
 * dits en mots. Aucune adresse n'est exigée : un participant sans adresse reste valable partout. Pur, sans DOM.
 */
import type { Participant } from '../contracts/api/meetings';

export interface ParticipantsAdded {
  /** Texte du champ « Destinataires » après l'ajout (adresses séparées par « , »). */
  text: string;
  /** Adresses nouvelles ajoutées (déjà présentes : non comptées). */
  added: number;
  /** Participants dont l'adresse figurait déjà parmi les destinataires. */
  already: number;
  /** Noms des participants sans adresse, dans l'ordre de la liste. */
  without: string[];
}

const split = (text: string): string[] =>
  text
    .split(/[,;\n]/)
    .map((x) => x.trim())
    .filter(Boolean);

export function addParticipantAddresses(current: string, participants: readonly Pick<Participant, 'name' | 'email'>[]): ParticipantsAdded {
  const list = split(current);
  const seen = new Set(list.map((a) => a.toLocaleLowerCase('fr')));
  let added = 0;
  let already = 0;
  const without: string[] = [];
  for (const p of participants) {
    const email = p.email?.trim();
    if (!email) {
      without.push(p.name);
      continue;
    }
    const key = email.toLocaleLowerCase('fr');
    if (seen.has(key)) {
      already += 1;
      continue;
    }
    seen.add(key);
    list.push(email);
    added += 1;
  }
  return { text: list.join(', '), added, already, without };
}

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** Ce qui est dit à la personne après le geste. */
export function participantsAddedMessage(r: ParticipantsAdded, total: number): string {
  if (total === 0) return 'Cette réunion n’a aucun participant.';
  const parts: string[] = [];
  parts.push(r.added > 0 ? `${plural(r.added, 'adresse ajoutée', 'adresses ajoutées')} aux destinataires.` : 'Aucune adresse ajoutée.');
  if (r.already > 0) parts.push(`${plural(r.already, 'adresse figurait', 'adresses figuraient')} déjà parmi les destinataires.`);
  if (r.without.length > 0) {
    parts.push(r.without.length === 1 ? `1 participant n’a pas d’adresse : ${r.without[0]}.` : `${r.without.length} participants n’ont pas d’adresse : ${r.without.join(', ')}.`);
  }
  return parts.join(' ');
}
