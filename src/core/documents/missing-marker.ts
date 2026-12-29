/**
 * Repère d'une valeur absente dans un document produit (NOV-01, point 5 de l'audit du 21/12/2026) — logique pure, seule écriture et
 * seule lecture du repère, pour tous les formats (Word, OpenDocument, RTF, Excel, PowerPoint).
 *
 * Ce que la personne lit : « À compléter : contexte », ou « À rédiger : contexte » pour une section à écrire dans le document. Des
 * mots ordinaires, que n'importe qui peut taper : le texte visible ne suffit donc pas à reconnaître le repère. Il est précédé d'une
 * **signature invisible** (24 signes sans largeur U+200C et U+200D) qui code une empreinte du texte visible :
 * - le même texte tapé par une personne n'a pas de signature : c'est sa saisie, jamais le repère ;
 * - un repère complété ou corrigé sur place (« À compléter : contexte, vu avec Paul ») ne correspond plus à son empreinte : c'est
 *   aussi sa saisie ; les signes restés devant sont retirés à la relecture (`withoutSignature`).
 * Une copie qui perdrait la signature serait lue comme une saisie, montrée en écart et jamais reprise d'office.
 *
 * Dans un classeur, la signature s'écrit avec U+200B et U+2060 (`sheetMissingMarker`) : essayé dans Excel 16 le 28/12/2026, U+200C ou
 * U+200D dans une case fait perdre leurs liens aux graphiques d'une feuille au nom à apostrophe courbe, et refuser le classeur suivant.
 * Les deux écritures se relisent partout.
 *
 * L'ancien repère « [Valeur absente : Projet — Contexte] », sans signature, reste reconnu : des documents déjà produits le portent.
 */
import type { EmptyChoice } from '../contracts/api/documents-sources';
import { xmlLineText } from './xml';

const ZERO = '\u200c';
const ONE = '\u200d';
/** Les mêmes signes, pour un classeur. */
const SHEET_ZERO = '\u200b';
const SHEET_ONE = '\u2060';
const SIGNS = `[${ZERO}${ONE}${SHEET_ZERO}${SHEET_ONE}]`;
const SIGNATURE_BITS = 24;

/** Libellé d'une section « à rédiger dans le document » (source `redaction.texte`), et son préfixe quand la section est nommée. */
export const REDACTION_LABEL = 'À rédiger dans le document';
export const REDACTION_PREFIX = 'À rédiger — ';
const TO_WRITE = 'À rédiger : ';
const TO_FILL = 'À compléter : ';

const LEGACY_RE = /^\[Valeur absente : .*\]$/s;
/** Espaces de tout genre : un éditeur peut mettre une espace insécable devant les deux-points. */
const anySpace = (t: string): string => t.replace(/ /g, '\\s');
const DASH = '—';
const SIGNED_RE = new RegExp(`^(${SIGNS}{${SIGNATURE_BITS}})((?:${anySpace(TO_FILL)}|${anySpace(TO_WRITE)}).*|${DASH})$`, 's');

const TO_WRITE_RE = new RegExp(`^${anySpace(TO_WRITE)}`);

/** Empreinte (FNV-1a repliée sur 24 bits) du texte visible, sans tenir compte du genre ni du nombre des espaces. */
function signatureOf(visible: string): string {
  const text = visible.normalize('NFC').replace(/\s+/g, ' ').trim();
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  const folded = ((h >>> SIGNATURE_BITS) ^ h) & 0xffffff;
  return [...folded.toString(2).padStart(SIGNATURE_BITS, '0')].map((b) => (b === '1' ? ONE : ZERO)).join('');
}

/** Première lettre en minuscule, sauf un sigle (« DSI ») : le libellé suit « À compléter : ». */
export function lowerFirst(text: string): string {
  return /^\p{Lu}(?:$|[^\p{Lu}\p{N}])/u.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

/**
 * Nom de la donnée pour un lecteur, d'après le libellé de sa correspondance : « Projet — Contexte » → « contexte », « D-4 —
 * Décideur » → « décideur » (la ligne du tableau dit déjà D-4), « RS-1 — Lié : Action — Échéance » → « échéance »,
 * « remise.date_limite » (tableau sans correspondance) → « date limite ».
 */
function nameOf(label: string): string {
  let name = label;
  const dash = name.indexOf(' — ');
  if (dash >= 0) name = name.slice(dash + 3);
  name = name.replace(/^Lié : .*? — /s, '');
  const column = /^[\p{L}\p{M}\p{N}_]+\.([\p{L}\p{M}\p{N}_]+)$/u.exec(name);
  if (column) name = column[1]!;
  if (/^[\p{L}\p{M}\p{N}_]+$/u.test(name)) name = name.replace(/_/g, ' ');
  return lowerFirst(name.trim()) || label;
}

/** Texte visible du repère, sans sa signature. */
export function missingWords(label: string): string {
  const clean = xmlLineText(label).replace(/\s+/g, ' ').trim();
  if (clean === REDACTION_LABEL) return `${TO_WRITE}cette partie`;
  return clean.startsWith(REDACTION_PREFIX) ? TO_WRITE + nameOf(clean) : TO_FILL + nameOf(clean);
}

/** Nom d'une section « à rédiger », d'après son libellé (compte rendu de génération). */
export const redactionName = (label: string): string => (label.startsWith(REDACTION_PREFIX) ? nameOf(label) : lowerFirst(label));

/** Repère écrit dans le document à la place d'une valeur absente. */
export function missingMarker(label: string): string {
  const visible = missingWords(label);
  return signatureOf(visible) + visible;
}

const forSheet = (marker: string): string => marker.replaceAll(ZERO, SHEET_ZERO).replaceAll(ONE, SHEET_ONE);
/** Même repère, avec les signes qu'Excel supporte. */
export const sheetMissingMarker = (label: string): string => forSheet(missingMarker(label));

/** Sans choix, une case de liste reste vide : une mention par case noierait le tableau. */
export const LIST_EMPTY: EmptyChoice = 'blank';

/**
 * Ce qui s'écrit à la place d'une donnée vide (D-882). `mark` : « À compléter : … », surligné ; `blank` : rien ; `dash` : un tiret, signé comme
 * le repère, pour que la relecture ne le prenne pas pour une saisie.
 */
export function emptyText(label: string, how: EmptyChoice, sheet = false): string {
  if (how === 'blank') return '';
  const marker = how === 'dash' ? signatureOf(DASH) + DASH : missingMarker(label);
  return sheet ? forSheet(marker) : marker;
}

/** Vrai si le texte relu est encore le repère écrit par Project OS, ancien ou nouveau ; les espaces autour ne comptent pas. */
export function isMissingMarker(text: string): boolean {
  const t = text.trim();
  if (LEGACY_RE.test(t)) return true;
  const m = SIGNED_RE.exec(t);
  return m !== null && signatureOf(m[2]!) === m[1]!.replaceAll(SHEET_ZERO, ZERO).replaceAll(SHEET_ONE, ONE);
}

/** Tiret écrit pour une donnée vide : repère à la relecture, mais rien n'est à compléter. */
export const isDashMarker = (text: string): boolean => isMissingMarker(text) && withoutSignature(text.trim()) === DASH;

/** Saisie d'une personne, sans les signes d'une signature restés devant ou autour quand elle a remplacé le texte visible. */
export function withoutSignature(text: string): string {
  return text.replace(new RegExp(`^[${ZERO}${ONE}]+|${SIGNS}{8,}`, 'g'), '');
}

/** Texte relu d'une valeur : `null` si c'est encore le repère, sinon la saisie de la personne. */
export function readValue(raw: string): string | null {
  return isMissingMarker(raw) ? null : withoutSignature(raw);
}

/** Même lecture pour l'éditeur de Project OS, qui montre le repère : texte à garder, et s'il est encore le repère. */
export function rereadValue(raw: string): { text: string; marker: boolean } {
  const marker = isMissingMarker(raw);
  return { text: marker ? raw : withoutSignature(raw), marker };
}

/**
 * Rangs des contrôles qui portent encore le repère. Chaque contrôle est lu en entier : un éditeur peut l'avoir coupé en plusieurs
 * passages, autour de la signature invisible par exemple. Rang négatif : passage hors de tout contrôle.
 */
export function controlsWithMarker(runs: readonly { control: number; text: string }[]): Set<number> {
  const texts = new Map<number, string>();
  for (const r of runs) if (r.control >= 0) texts.set(r.control, (texts.get(r.control) ?? '') + r.text);
  return new Set([...texts].filter(([, text]) => isMissingMarker(text)).map(([control]) => control));
}

/** Repère d'une section « à rédiger » encore en place, ancien ou nouveau. */
export function isRedactionMarker(text: string): boolean {
  if (!isMissingMarker(text)) return false;
  const t = withoutSignature(text.trim());
  return TO_WRITE_RE.test(t) || t.startsWith(`[Valeur absente : ${REDACTION_PREFIX}`) || t === `[Valeur absente : ${REDACTION_LABEL}]`;
}

const REDACTION_START_RE = new RegExp(`${SIGNS}${anySpace(TO_WRITE)}|\\[Valeur absente : À rédiger`);
/** Vrai si un texte plus long (aperçu d'un passage verrouillé) contient le début d'un repère « à rédiger ». */
export const containsRedactionMarker = (text: string): boolean => REDACTION_START_RE.test(text);

/**
 * Ancien repère réécrit comme le nouveau, pour comparer deux versions d'un document : entre les deux, seule la façon de le dire a
 * changé. Tout autre texte est rendu tel quel.
 */
export function modernMarker(text: string): string {
  const m = /^\[Valeur absente : (.*)\]$/s.exec(text.trim());
  return m ? missingMarker(m[1]!) : text;
}
