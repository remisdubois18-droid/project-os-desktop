/**
 * Message MIME d'un courriel Microsoft 365, pour l'écran (chantier CONN-M365-2). L'aperçu rend le message **exact**
 * remis à Graph, pièce jointe encodée comprise : des milliers de lignes de base64 pour un document. L'écran montre
 * les en-têtes, le texte et les en-têtes de la pièce ; le contenu encodé de la pièce est remplacé par une ligne qui le
 * dit. Rien d'autre n'est changé ; l'empreinte et l'envoi portent sur le message entier, jamais sur cette vue.
 */

/** Ligne mise à la place du contenu encodé d'une pièce jointe. */
export const MIME_ATTACHMENT_PLACEHOLDER = '[contenu de la pièce jointe, encodé en base64 : non affiché ici]';

/**
 * Vue lisible d'un message : chaque partie `Content-Disposition: attachment` garde ses en-têtes, son contenu est
 * remplacé par `MIME_ATTACHMENT_PLACEHOLDER`. Un message sans pièce (ou sans frontière lisible) est rendu tel quel.
 */
export function mimeForDisplay(message: string): string {
  const boundary = /^Content-Type: multipart\/mixed; boundary="([^"\r\n]+)"\r?$/m.exec(message)?.[1];
  if (!boundary) return message;
  const mark = `--${boundary}`;
  return message
    .split(mark)
    .map((part) => {
      const at = part.indexOf('\r\n\r\n');
      if (at < 0 || !/^Content-Disposition: attachment\b/m.test(part.slice(0, at))) return part;
      return `${part.slice(0, at)}\r\n\r\n${MIME_ATTACHMENT_PLACEHOLDER}\r\n`;
    })
    .join(mark);
}

/** Texte d'un message tel que la personne l'a écrit : la première partie `text/plain` en base64, décodée (UTF-8). */
export function mimeText(message: string): string | null {
  const boundary = /^Content-Type: multipart\/mixed; boundary="([^"\r\n]+)"\r?$/m.exec(message)?.[1];
  const part = boundary ? (message.split(`--${boundary}`)[1] ?? '') : message;
  const at = part.indexOf('\r\n\r\n');
  if (at < 0 || !/^Content-Transfer-Encoding: base64\r?$/m.test(part.slice(0, at))) return null;
  try {
    const bytes = Uint8Array.from(atob(part.slice(at + 4).replace(/\s+/g, '')), (c) => c.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}
