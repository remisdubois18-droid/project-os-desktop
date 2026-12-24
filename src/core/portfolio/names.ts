/** Noms uniques parmi ce qui n'est pas mis de côté : essais (D-576) et rapports (D-577). Même règle à l'écran et à l'enregistrement. */
import { foldText } from '../domain/text';

/** Phrase de refus si une autre fiche porte déjà ce nom, sans tenir compte des accents ni des majuscules. `what` : « Un rapport ». */
export function nameTaken(what: string, name: string, others: readonly { id: string; name: string }[], exceptId: string | null): string | undefined {
  const folded = foldText(name.trim());
  return others.some((o) => o.id !== exceptId && foldText(o.name.trim()) === folded) ? `${what} porte déjà le nom « ${name.trim()} ».` : undefined;
}
