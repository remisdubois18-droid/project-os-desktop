/**
 * Courriel ordinaire (`.eml`, RFC 5322 et 2045) recomposé à partir d'un message déjà lu (D-1398) : un message Outlook joint à un
 * autre n'est pas un fichier, il lui faut une forme que l'ordinateur sache ouvrir. Logique pure ; tout est écrit en base64, rien
 * du message d'origine ne peut donc ajouter un en-tête ou une partie.
 */
import { OUTLOOK_ABSENT, type MailSummary } from './mail';

/** Pièce à remettre dans le courriel ; `outlook` : message déjà recomposé par `composeEml`. */
export interface EmlPiece {
  name: string;
  type: string;
  /** `null` : le message d'origine ne la portait pas ; elle garde son nom, sans contenu. */
  content: Uint8Array | null;
  outlook: boolean;
}

const LINE = '\r\n';
const encoder = new TextEncoder();

function base64(bytes: Uint8Array): string {
  const out: string[] = [];
  // Multiple de trois octets : chaque morceau se colle au suivant.
  for (let k = 0; k < bytes.length; k += 57) out.push(btoa(String.fromCharCode(...bytes.subarray(k, k + 57))));
  return out.join(LINE);
}

/** Texte d'en-tête en mots codés (RFC 2047), sans couper un signe. */
function words(text: string): string {
  const out: string[] = [];
  let piece = '';
  for (const c of text.replace(/\s+/g, ' ')) {
    if (encoder.encode(piece + c).length > 45) {
      out.push(piece);
      piece = '';
    }
    piece += c;
  }
  if (piece) out.push(piece);
  return out.map((p) => `=?utf-8?B?${base64(encoder.encode(p))}?=`).join(`${LINE} `);
}

/** « Nom <adresse>, Nom <adresse> » : les noms sont codés, les adresses restent lisibles. */
function people(list: string): string {
  return list
    .split(/(<[\w.!#$%&'*+/=?^`{|}~@-]+>)/)
    .map((part, i) => {
      if (i % 2) return part;
      const next = i > 0 && /^\s*,/.test(part);
      const name = (next ? part.replace(/^\s*,/, '') : part).trim();
      return `${next ? `,${LINE} ` : ''}${name ? words(name) + (i > 0 && !next ? '' : ' ') : ''}`;
    })
    .join('')
    .trim();
}

const safeType = (type: string): string => (/^[\w.+-]{1,60}\/[\w.+-]{1,100}$/.test(type) && !/^(?:message|multipart)\//i.test(type) ? type : 'application/octet-stream');

function concat(parts: readonly (string | Uint8Array)[]): Uint8Array {
  const bytes = parts.map((p) => (typeof p === 'string' ? encoder.encode(p) : p));
  const out = new Uint8Array(bytes.reduce((n, b) => n + b.length, 0));
  let at = 0;
  for (const b of bytes) {
    out.set(b, at);
    at += b.length;
  }
  return out;
}

/** `depth` : rang de l'imbrication, qui distingue les séparations d'un message de celles du message qu'il contient. */
export function composeEml(m: Pick<MailSummary, 'from' | 'to' | 'cc' | 'date' | 'subject' | 'text'> & { html: string | null }, pieces: readonly EmlPiece[], depth: number): Uint8Array {
  const boundary = `=_message_${depth}`;
  const time = Date.parse(m.date);
  const headers = [
    m.from && `From: ${people(m.from)}`,
    m.to && `To: ${people(m.to)}`,
    m.cc && `Cc: ${people(m.cc)}`,
    Number.isFinite(time) && `Date: ${new Date(time).toUTCString().replace('GMT', '+0000')}`,
    `Subject: ${words(m.subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
  ].filter((h) => h !== false && h !== '');
  const body = m.html ?? m.text;
  const parts: (string | Uint8Array)[] = [
    `${headers.join(LINE)}${LINE}${LINE}--${boundary}${LINE}Content-Type: text/${m.html === null ? 'plain' : 'html'}; charset=utf-8${LINE}Content-Transfer-Encoding: base64${LINE}${LINE}${base64(encoder.encode(body))}${LINE}`,
  ];
  for (const p of pieces) {
    const name = `filename*=utf-8''${encodeURIComponent(p.name.replace(/\p{Surrogate}/gu, '\ufffd')).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`;
    const type = p.content ? (p.outlook ? 'message/rfc822' : safeType(p.type)) : `message/external-body; access-type=${p.outlook ? OUTLOOK_ABSENT : 'x-absent'}`;
    const head = `--${boundary}${LINE}Content-Type: ${type}${LINE}Content-Disposition: attachment; ${name}${LINE}`;
    // Après les en-têtes de la partie, ceux du contenu manquant (RFC 2046) : son type seul.
    if (!p.content) parts.push(`${head}${LINE}Content-Type: ${safeType(p.type)}${LINE}${LINE}`);
    else if (p.outlook) parts.push(`${head}${LINE}`, p.content, LINE);
    else parts.push(`${head}Content-Transfer-Encoding: base64${LINE}${LINE}${base64(p.content)}${LINE}`);
  }
  parts.push(`--${boundary}--${LINE}`);
  return concat(parts);
}
