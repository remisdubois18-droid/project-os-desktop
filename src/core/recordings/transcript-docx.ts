/**
 * Lecteur pur d'une transcription Teams téléchargée en Word (`.docx`) — US-041, décision D-355. Le fichier Word lui-même
 * (archive) est ouvert par l'appelant, qui fournit le texte XML du corps du document : ici, aucune lecture de disque.
 *
 * Deux présentations Teams reconnues (hypothèse : modèles relevés dans les téléchargements Teams courants, jamais
 * vérifiés sur un fichier réel du poste de rémis) :
 * - récente : un paragraphe « Nom   0:03 » (nom, blancs, instant m:ss ou h:mm:ss), puis le texte dit ;
 * - ancienne : « 0:0:0.0 --> 0:0:5.680 », puis le nom sur sa ligne, puis le texte dit.
 * Les lignes d'avant le premier repère (titre, date, durée de la séance) forment un passage « sans repère de temps »,
 * comme pour un `.txt`. Les avis « … started transcription » ou « … a démarré la transcription » sont écartés quand ils
 * nomment une personne qui parle dans le fichier ou précèdent le premier repère. Repères gardés : la plus longue suite
 * d'instants qui ne reculent pas, sur des lignes dont le début peut être un nom. Un document Word sans aucun repère est gardé en un seul passage, sans locuteur.
 */
import type { TranscriptionSegment } from '../providers/catalog';
import { paragraphTexts } from '../documents/wordml';
import { XmlError, depthExceeds, parseXml, rawElementsExceed, rootElement } from '../documents/xml';

/** Refus du lecteur Word : le message est dit tel quel à la personne. */
export class DocxTranscriptError extends Error {}

/** Paragraphes (texte brut) du corps d'un document Word ; refus si le XML est illisible ou anormal. */
export function docxParagraphs(documentXml: string, maxChars = Number.POSITIVE_INFINITY): string[] {
  if (rawElementsExceed(documentXml)) throw new DocxTranscriptError('Le document Word est anormalement volumineux : rien n’a été importé.');
  let doc;
  try {
    doc = parseXml(documentXml);
  } catch (e) {
    if (e instanceof XmlError) throw new DocxTranscriptError('Le document Word est endommagé (texte illisible) : rien n’a été importé.');
    throw e;
  }
  if (depthExceeds(rootElement(doc))) throw new DocxTranscriptError('Le document Word est anormal (imbrication trop profonde) : rien n’a été importé.');
  const paragraphs = paragraphTexts(doc);
  // Borne avant toute lecture des passages : le lecteur commun refusera de toute façon au-delà de 500 000 caractères.
  if (paragraphs.reduce((n, p) => n + p.length, 0) > maxChars) throw new DocxTranscriptError(`Le texte dépasse ${maxChars.toLocaleString('fr-FR')} caractères : rien n’a été importé.`);
  return paragraphs;
}

/** Instant « m:ss » ou « h:mm:ss » (présentation récente) ; `null` s'il est illisible. */
function shortStamp(s: string): number | null {
  const parts = s.split(':');
  if (parts.length < 2 || parts.length > 3) return null;
  const n = parts.map(Number);
  if (n.some((x) => !Number.isInteger(x) || x < 0)) return null;
  const [h, m, sec] = parts.length === 3 ? n : [0, n[0]!, n[1]!];
  if (parts.length === 3 && m! > 59) return null;
  if (sec! > 59 || parts[parts.length - 1]!.length !== 2) return null;
  return ((h! * 60 + m!) * 60 + sec!) * 1000;
}

/** Instant « h:m:s.fff » (présentation ancienne, chiffres non complétés) ; `null` s'il est illisible. */
function longStamp(s: string): number | null {
  const m = /^(\d{1,3}):(\d{1,2}):(\d{1,2})(?:[.,](\d{1,7}))?$/.exec(s);
  if (!m) return null;
  const [h, mi, se] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mi > 59 || se > 59) return null;
  const ms = m[4] ? Math.round(Number(`0.${m[4]}`) * 1000) : 0;
  return ((h * 60 + mi) * 60 + se) * 1000 + ms;
}

/** « Nom   0:03 » : un nom, des blancs, puis l'instant en bout de ligne. */
const SPEAKER_LINE = /^(\S.{0,119}?)[ \t\u00a0]+(\d{1,3}:\d{2}(?::\d{2})?)$/;
const OLD_TIMING = /^(\S+)\s*-->\s*(\S+)$/;
/** Avis de Teams : « Nom started transcription », « Nom a démarré la transcription »… ; le nom est capturé. */
const NOTICE = /^(.{1,120}?)\s(?:started|stopped) transcription\.?$|^(.{1,120}?)\sa (?:commencé|démarré|arrêté) la transcription\.?$/i;
/** Petits mots admis en minuscules dans un nom (« de la Fontaine », « van Dam »). */
const NAME_PARTICLES = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'di', 'da', 'do', 'dos', 'del', 'della', 'van', 'von', 'der', 'den', 'ten', 'ter', 'bin', 'ben', 'el', 'al', 'y', 'e']);

/**
 * Vrai si le texte peut être un nom affiché par Teams : pas de ponctuation de phrase en fin (un point d'initiale est
 * admis), et, s'il compte plusieurs mots, aucun mot courant en minuscules hors particules (« rendez-vous à » n'est pas
 * un nom). Un seul mot (adresse, identifiant) est admis tel quel.
 */
function plausibleName(name: string): boolean {
  if (/[,;:!?…]$/.test(name)) return false;
  const words = name.split(/\s+/);
  if (words.length === 1) return true;
  return words.every((w) => !/^[a-zà-öø-ÿ]/.test(w) || NAME_PARTICLES.has(w));
}

interface Open {
  startMs: number;
  endMs: number | null;
  speaker: string | null;
  text: string[];
  /** Présentation ancienne : la ligne qui suit l'horodatage est le nom, si un texte la suit. */
  awaitingSpeaker: boolean;
}

type Line = { text: string; start?: number; end?: number; speaker?: string; old?: boolean };

/**
 * Indices des repères gardés : la plus longue suite d'instants qui ne reculent pas (une phrase dite qui finit par une
 * heure, ou une date d'en-tête, est écartée au lieu d'avaler les vrais repères qui suivent). Égalité : le plus tôt.
 */
function keptStamps(cands: { i: number; at: number }[]): Set<number> {
  const tails: number[] = [];
  const prev: number[] = new Array(cands.length).fill(-1);
  for (let k = 0; k < cands.length; k++) {
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cands[tails[mid]!]!.at <= cands[k]!.at) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0) prev[k] = tails[lo - 1]!;
    tails[lo] = k;
  }
  const kept = new Set<number>();
  for (let k = tails.length ? tails[tails.length - 1]! : -1; k >= 0; k = prev[k]!) kept.add(cands[k]!.i);
  return kept;
}

/**
 * Passages d'une transcription Teams à partir des paragraphes du document Word. Retourne `[]` si le document ne contient
 * aucun texte. Les passages sont dans l'ordre du document (le lecteur commun les range ensuite par début).
 */
export function parseTeamsDocxParagraphs(paragraphs: string[]): TranscriptionSegment[] {
  const lines: Line[] = paragraphs
    .flatMap((p) => p.split(/\r\n?|\n/))
    .map((l) => l.replace(/[\u200b\u200e\u200f]/g, '').trim())
    .filter((l) => l !== '')
    .map((text) => {
      const old = OLD_TIMING.exec(text);
      const start = old ? longStamp(old[1]!) : null;
      const end = old ? longStamp(old[2]!) : null;
      if (start !== null && end !== null && end >= start) return { text, start, end, old: true };
      const sp = SPEAKER_LINE.exec(text);
      const at = sp ? shortStamp(sp[2]!) : null;
      const name = sp?.[1]!.trim();
      if (at !== null && name && plausibleName(name)) return { text, start: at, speaker: name };
      return { text };
    });
  const kept = keptStamps(lines.flatMap((l, i) => (l.start === undefined ? [] : [{ i, at: l.start }])));
  const speakers = new Set(lines.filter((l, i) => kept.has(i) && l.speaker).map((l) => l.speaker!.toLowerCase()));
  // Avis de Teams écarté seulement s'il nomme une personne qui parle dans le fichier, ou s'il est avant le premier repère.
  const isNotice = (text: string, beforeFirst: boolean) => {
    const m = NOTICE.exec(text);
    if (!m) return false;
    return beforeFirst || speakers.has((m[1] ?? m[2] ?? '').trim().toLowerCase());
  };
  const before: string[] = [];
  const opened: Open[] = [];
  lines.forEach((l, i) => {
    if (kept.has(i)) {
      opened.push({ startMs: l.start!, endMs: l.old ? l.end! : null, speaker: l.speaker ?? null, text: [], awaitingSpeaker: !!l.old });
      return;
    }
    if (isNotice(l.text, opened.length === 0)) return;
    const cur = opened[opened.length - 1];
    if (!cur) before.push(l.text);
    else cur.text.push(l.text);
  });
  const out: TranscriptionSegment[] = [];
  if (!opened.length) {
    const text = before.join('\n').trim();
    return text ? [{ startMs: 0, endMs: 0, text, speaker: null }] : [];
  }
  const head = before.join('\n').trim();
  if (head) out.push({ startMs: 0, endMs: 0, text: head, speaker: null });
  opened.forEach((o, i) => {
    let { speaker, text } = o;
    // Présentation ancienne : la première ligne est le nom si un texte la suit et si elle peut être un nom.
    if (o.awaitingSpeaker && text.length >= 2 && text[0]!.length <= 120 && plausibleName(text[0]!)) {
      speaker = text[0]!;
      text = text.slice(1);
    }
    const next = opened[i + 1];
    const endMs = o.endMs ?? (next ? Math.max(o.startMs, next.startMs) : o.startMs);
    const joined = text.join('\n').trim();
    if (joined) out.push({ startMs: o.startMs, endMs, text: joined, speaker });
  });
  return out;
}
