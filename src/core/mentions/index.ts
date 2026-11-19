/**
 * Mentions « @Nom » dans le texte d'un commentaire (BAO-21, étape 1 ; UC-16, UC-37). Fonctions pures, sans état : le commentaire
 * reste du texte simple, rien de nouveau n'est gardé ; une mention se **reconnaît** à la lecture, par la liste des personnes que
 * l'écran connaît.
 *
 * Règles (rien n'est deviné) :
 * - une mention commence par « @ » qui n'est pas collé à un mot (lettre, chiffre, `_`, `.`, `-`, `+` juste avant : adresse de
 *   courriel, ignorée) ;
 * - le nom qui suit est **exactement** le nom d'une personne ou un de ses alias confirmés (`sameName` : espaces de bord retirés,
 *   rien d'autre ; ni casse, ni accents, ni `normalizeLabel`, qui sert à proposer une fusion, jamais à désigner) ;
 * - le nom n'est pas suivi d'une lettre, d'un chiffre, de `_` ou de `-` (« @Lucienne » ne mentionne pas Lucie) ;
 * - quand plusieurs noms conviennent, le **plus long** l'emporte (« @Jean Martin » plutôt que « @Jean ») ; si ce nom le plus long
 *   désigne plusieurs personnes (homonymes, alias égal au nom d'un autre), aucune mention n'est comptée.
 * Un nom avec des espaces se reconnaît par la liste, jamais par une règle de ponctuation.
 */
import { normalizeName, sameName } from '../domain/workcal-resolve';

/** Personne connue de l'écran : son nom et ses autres écritures confirmées (alias). */
export interface MentionPerson {
  name: string;
  aliases?: readonly string[];
}

/** Mention reconnue : de « @ » (`start`) à la fin du nom (`end`, exclu), le nom tel qu'écrit et l'indice de la personne. */
export interface Mention {
  start: number;
  end: number;
  written: string;
  person: number;
}

const WORD_BEFORE = /[\p{L}\p{N}_.+-]/u;
const WORD_AFTER = /[\p{L}\p{N}_-]/u;

/** Écritures reconnues, par personne : nom puis alias, espaces de bord retirés, vides écartés. */
function spellings(people: readonly MentionPerson[]): { text: string; person: number }[] {
  const out: { text: string; person: number }[] = [];
  people.forEach((p, person) => {
    for (const raw of [p.name, ...(p.aliases ?? [])]) {
      const text = normalizeName(raw);
      if (text !== '') out.push({ text, person });
    }
  });
  return out;
}

/** Mentions reconnues dans `text`, dans l'ordre du texte. */
export function findMentions(text: string, people: readonly MentionPerson[]): Mention[] {
  const names = spellings(people);
  if (names.length === 0) return [];
  const out: Mention[] = [];
  let i = 0;
  while (i < text.length) {
    const at = text.indexOf('@', i);
    if (at < 0) break;
    i = at + 1;
    if (at > 0 && WORD_BEFORE.test(text[at - 1]!)) continue;
    let best = 0;
    let persons = new Set<number>();
    for (const n of names) {
      const end = at + 1 + n.text.length;
      if (!sameName(text.slice(at + 1, end), n.text)) continue;
      if (end < text.length && WORD_AFTER.test(text[end]!)) continue;
      if (n.text.length > best) {
        best = n.text.length;
        persons = new Set([n.person]);
      } else if (n.text.length === best) persons.add(n.person);
    }
    if (best === 0 || persons.size !== 1) continue;
    const end = at + 1 + best;
    out.push({ start: at, end, written: text.slice(at + 1, end), person: [...persons][0]! });
    i = end;
  }
  return out;
}

/** Morceau d'affichage : texte ordinaire, ou mention (« @Nom » compris) avec l'indice de la personne. */
export interface MentionSegment {
  text: string;
  mention: { person: number } | null;
}

/** Le texte découpé en morceaux ordinaires et mentions ; leur concaténation redonne le texte exact. */
export function mentionSegments(text: string, people: readonly MentionPerson[]): MentionSegment[] {
  const out: MentionSegment[] = [];
  let pos = 0;
  for (const m of findMentions(text, people)) {
    if (m.start > pos) out.push({ text: text.slice(pos, m.start), mention: null });
    out.push({ text: text.slice(m.start, m.end), mention: { person: m.person } });
    pos = m.end;
  }
  if (pos < text.length || out.length === 0) out.push({ text: text.slice(pos), mention: null });
  return out;
}

/** Indices distincts des personnes mentionnées, dans l'ordre de première mention. */
export function mentionedPeople(text: string, people: readonly MentionPerson[]): number[] {
  return [...new Set(findMentions(text, people).map((m) => m.person))];
}
