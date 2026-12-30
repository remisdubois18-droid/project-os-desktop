/**
 * Adresses écrites dans un texte brut (D-1390, commentaires) : où elles commencent et finissent, et où elles mènent. Rien n'est jugé ici : une
 * adresse de site passe par `safeRichLink`, la règle du processus principal qui l'ouvre ; un lien de fiche par `readItemLink` (D-1105). Ce
 * qu'elles refusent reste du texte. Une adresse de courriel ne devient pas un lien.
 */
import { LINK_SCHEME, readItemLink } from '../ui/launch-request';
import { safeRichLink } from './rich-text-links';

export type TextLink = { kind: 'web'; /** Adresse réelle, celle que la confirmation montre. */ href: string } | { kind: 'item'; projectId: string; itemId: string };
export type TextPart = { text: string; link: TextLink | null };

/** Une adresse va jusqu'au premier blanc, chevron ou guillemet. */
const ADDRESS = new RegExp(`(?<![\\p{L}\\p{N}_])(?:https?|${LINK_SCHEME})://[^\\s<>"«»“”]+`, 'giu');
/** Ponctuation de la phrase, jamais la fin d'une adresse. */
const AFTER = /[.,;:!?…'’*_]$/u;
const CLOSING: Readonly<Record<string, string>> = { ')': '(', ']': '[', '}': '{' };

/** L'adresse sans la ponctuation qui la suit ; une parenthèse fermante lui reste si l'adresse l'a ouverte. */
function trimmed(raw: string): string {
  let end = raw.length;
  const count = (sign: string): number => raw.slice(0, end).split(sign).length - 1;
  for (; end > 0; end -= 1) {
    const last = raw[end - 1]!;
    const opening = CLOSING[last];
    if (opening !== undefined ? count(last) <= count(opening) : !AFTER.test(last)) break;
  }
  return raw.slice(0, end);
}

function linkOf(address: string): TextLink | null {
  const item = readItemLink(address);
  if (item) return { kind: 'item', projectId: item.projectId, itemId: item.itemId };
  const web = safeRichLink(address);
  return web?.kind === 'web' ? { kind: 'web', href: web.href } : null;
}

/** Le texte découpé ; mis bout à bout, les morceaux le redonnent en entier. */
export function textParts(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let done = 0;
  for (const found of text.matchAll(ADDRESS)) {
    const address = trimmed(found[0]);
    const link = linkOf(address);
    if (!link) continue;
    if (found.index > done) parts.push({ text: text.slice(done, found.index), link: null });
    parts.push({ text: address, link });
    done = found.index + address.length;
  }
  if (done < text.length || parts.length === 0) parts.push({ text: text.slice(done), link: null });
  return parts;
}
