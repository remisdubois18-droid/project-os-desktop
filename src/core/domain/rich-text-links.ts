/**
 * Adresse sûre d'un lien d'une description (EDITEUR, D-258) : UNE seule règle, pure, pour le découpage du texte riche, l'éditeur et
 * le processus principal qui ouvre le lien. Aucune importation, aucun accès au poste.
 *
 * Permis : `https://…`, `http://…` (liaison non chiffrée, signalée) et `mailto:nom@domaine` (forme stricte). Tout le reste est refusé :
 * `javascript:`, `file:`, `data:`, `vbscript:`, `blob:`, `about:`, `ftp:`, `smb:`, `//hôte`, adresse relative…
 *
 * La chaîne BRUTE est jugée avant toute lecture d'adresse : ni barre oblique inverse, ni blanc, ni caractère de contrôle, 2 048
 * signes au plus, le schéma écrit exactement (`https://`, casse ignorée), aucun identifiant devant l'hôte (`https://banque.fr@autre.fr`
 * afficherait un hôte et en ouvrirait un autre). La forme normalisée est celle que le système ouvrira : nom de domaine en minuscules,
 * lettres accentuées ou sosies écrites `xn--…`, parenthèses et accent grave codés (la grammaire des liens ne les accepte pas).
 */

/** Longueur maximale d'une adresse, brute comme normalisée. */
export const RICH_LINK_MAX = 2048;
/** Le refus, dit en clair à la personne. */
export const RICH_LINK_REFUSAL = 'Seules les adresses https://, http:// et mailto: sont permises.';

export interface SafeRichLink {
  /** Forme normalisée : la seule qui soit écrite dans le texte, montrée à la confirmation et ouverte. */
  href: string;
  /** Ce que la confirmation montre en premier : l'hôte réel (avec son port s'il est écrit), ou l'adresse de courriel. */
  shown: string;
  kind: 'web' | 'mail';
  /** Vrai pour `http://` : l'adresse n'est pas chiffrée. */
  insecure: boolean;
}

// Barre oblique inverse, blancs, et la classe des caractères de contrôle de `rich-text.ts` (C0, DEL, C1, marques de direction).
const FORBIDDEN_RAW = /[\\\s\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/;
const WEB = /^(https|http):\/\/([^/?#]+)/i;
const MAIL = /^mailto:([A-Za-z0-9._+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)$/;
const ENCODED: Record<string, string> = { '(': '%28', ')': '%29', '`': '%60' };

/** L'adresse jugée : sa forme normalisée si elle est sûre, `null` sinon. */
export function safeRichLink(raw: string): SafeRichLink | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > RICH_LINK_MAX || FORBIDDEN_RAW.test(raw)) return null;
  const mail = MAIL.exec(raw);
  if (mail) return { href: raw, shown: mail[1]!, kind: 'mail', insecure: false };
  const web = WEB.exec(raw);
  if (!web) return null;
  const protocol = `${web[1]!.toLowerCase()}:`;
  // Aucun identifiant devant l'hôte, même vide : un « @ » dans cette partie n'a pas d'usage honnête dans un lien.
  if (web[2]!.includes('@')) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== protocol || !url.hostname || url.username || url.password) return null;
  const href = url.href.replace(/[()`]/g, (c) => ENCODED[c]!);
  if (href.length > RICH_LINK_MAX || FORBIDDEN_RAW.test(href)) return null;
  return { href, shown: url.host, kind: 'web', insecure: protocol === 'http:' };
}
