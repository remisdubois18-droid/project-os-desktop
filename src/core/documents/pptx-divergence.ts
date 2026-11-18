/**
 * Repères de relecture des présentations PowerPoint (`.pptx`) — chantier FMT-PPTX (UC-28), logique pure.
 *
 * Pourquoi des caractères invisibles : l'essai de faisabilité (journal de `docs/chantiers/FMT-PPTX-ECARTS.md`, 2026-11-18)
 * a montré qu'un enregistrement par LibreOffice Impress 24.2 **perd** tout repère porté par la structure DrawingML :
 * attributs de run (`bmk`, `altLang`), champs `a:fld` d'un type inconnu, extensions `a:extLst`, info-bulles de lien,
 * texte de remplacement (`descr`, `title`), étiquettes `p:custDataLst` ; Impress fusionne aussi les runs de même mise en
 * forme et renomme les espaces réservés. Seul le **texte** est conservé à coup sûr. Le repère est donc écrit dans le
 * texte, en caractères d'étiquette Unicode (U+E0020 à U+E007F, « default ignorable » : jamais dessinés), dans deux runs
 * à part qui reprennent la mise en forme de la valeur :
 *
 * - début : U+E007B, puis l'étiquette `pos:…` (même syntaxe que les documents, `wordml.ts`) encodée en ASCII
 *   (`encodeURIComponent`) et décalée dans le bloc des étiquettes, puis U+E007F ;
 * - fin : U+E007D, la même étiquette, U+E007F.
 *
 * Un repère abîmé (début sans fin, fin sans début, étiquettes différentes, charge illisible) fait **refuser** la
 * relecture avec la valeur et la conduite : jamais une valeur devinée. Une valeur effacée avec ses deux repères n'est plus
 * relue (retrait réel). Les drapeaux emoji (étiquettes `a`–`z`, `0`–`9` terminées par U+E007F) ne sont jamais pris
 * pour un repère : un repère commence toujours par U+E007B ou U+E007D, que ces drapeaux n'emploient pas.
 *
 * Limites : conservation éprouvée avec LibreOffice Impress 24.2 sous Linux seulement (PowerPoint non essayé) ; les repères
 * suivent le texte copié (presse-papiers, couche de texte d'un PDF exporté) ; un texte collé à la frontière d'une valeur
 * peut tomber hors des repères.
 */
import { PosError } from '../contracts/errors';
import { el, elements, firstElement, innerText, rootElement, textNode, cloneNode, type XmlDocument, type XmlElement, type XmlNode } from './xml';
import { MISSING_MARKER_RE, parseTag, TAG_PREFIX, type ReadControl } from './wordml';

const TAG_BASE = 0xe0000;
const OPEN = 0xe007b;
const CLOSE = 0xe007d;
const END = 0xe007f;
const PAYLOAD_MIN = 0xe0020;
const PAYLOAD_MAX = 0xe007e;
/** Une étiquette encodée ne dépasse pas cette longueur (au-delà : repère illisible). */
const MAX_PAYLOAD = 4096;

/** Caractères d'un repère (pour vérifier qu'un texte n'en contient plus). */
export const PPTX_MARKER_CHARS = /[\u{E007B}\u{E007D}]/u;

/** Étiquette d'une valeur générée : valeur simple ou cellule d'une ligne de liste ; sinon aucun repère. */
export function markerTagOf(where: { slot: string; rowKey: string | null; column: string | null }): string | null {
  if (where.rowKey === null && where.column === null) return `${TAG_PREFIX}${where.slot}`;
  if (where.rowKey !== null && where.column !== null) return `${TAG_PREFIX}${where.slot}[${where.rowKey}].${where.column}`;
  return null;
}

function payload(tag: string): string {
  return [...encodeURIComponent(tag)].map((c) => String.fromCodePoint(TAG_BASE + c.charCodeAt(0))).join('');
}

/** Textes du repère de début et de fin d'une étiquette. */
export function valueMarkers(tag: string): [string, string] {
  const p = payload(tag);
  return [`${String.fromCodePoint(OPEN)}${p}${String.fromCodePoint(END)}`, `${String.fromCodePoint(CLOSE)}${p}${String.fromCodePoint(END)}`];
}

const markerRun = (text: string, from: XmlNode | undefined): XmlElement => {
  const rPr = from && from.type === 'element' ? firstElement(from, 'a:rPr') : undefined;
  return el('a:r', {}, [...(rPr ? [cloneNode(rPr)] : []), el('a:t', {}, [textNode(text)])]);
};

/**
 * Encadre les nœuds d'une valeur insérée (runs et sauts de ligne produits par le moteur DrawingML) par ses repères,
 * dans deux runs à part qui reprennent la mise en forme du premier et du dernier run de la valeur (modifié en place).
 */
export function markValueRuns(nodes: XmlNode[], where: { slot: string; rowKey: string | null; column: string | null }): void {
  const tag = markerTagOf(where);
  if (tag === null) return;
  const [open, close] = valueMarkers(tag);
  const runs = nodes.filter((n) => n.type === 'element' && n.name === 'a:r');
  nodes.unshift(markerRun(open, runs[0]));
  nodes.push(markerRun(close, runs[runs.length - 1]));
}

/** Retire les repères d'un texte (texte de recherche, notes, aide à la relecture). */
export function stripMarkers(text: string): string {
  if (!PPTX_MARKER_CHARS.test(text)) return text;
  let out = '';
  const cps = [...text];
  for (let i = 0; i < cps.length; i++) {
    const cp = cps[i]!.codePointAt(0)!;
    if (cp === OPEN || cp === CLOSE) {
      let j = i + 1;
      while (j < cps.length && j - i <= MAX_PAYLOAD) {
        const c = cps[j]!.codePointAt(0)!;
        if (c === END || c < PAYLOAD_MIN || c > PAYLOAD_MAX) break;
        j++;
      }
      // Repère complet ou abîmé : retiré jusqu'à sa marque de fin (incluse) ou jusqu'au premier caractère ordinaire.
      i = j < cps.length && cps[j]!.codePointAt(0) === END ? j : j - 1;
      continue;
    }
    out += cps[i];
  }
  return out;
}

/**
 * Retire les repères d'une partie DrawingML (modèle qui serait une présentation produite, réimportée) : sans cela, une
 * ancienne valeur serait relue comme une valeur du nouveau document. Rend le nombre de textes modifiés.
 */
export function stripPartMarkers(doc: XmlDocument): number {
  let changed = 0;
  const visit = (e: XmlElement) => {
    for (const c of elements(e)) {
      if (c.name === 'a:t') {
        const t = innerText(c);
        const s = stripMarkers(t);
        if (s !== t) {
          c.children = [textNode(s)];
          changed++;
        }
      } else visit(c);
    }
  };
  visit(rootElement(doc));
  return changed;
}

/** Texte d'un paragraphe DrawingML, sauts de ligne compris (même lecture que `drawingParagraphText`). */
function paragraphText(p: XmlElement): string {
  return elements(p)
    .map((c) => (c.name === 'a:r' || c.name === 'a:fld' ? innerText(firstElement(c, 'a:t') ?? el('x')) : c.name === 'a:br' ? '\n' : ''))
    .join('');
}

function textBodies(e: XmlElement, out: XmlElement[] = []): XmlElement[] {
  for (const c of elements(e)) {
    if (c.name === 'p:txBody' || c.name === 'a:txBody') out.push(c);
    else textBodies(c, out);
  }
  return out;
}

/**
 * Repère abîmé, porté par les détails de l'erreur de relecture : type du domaine en attendant un champ du contrat
 * (`DivergenceReport`, demande de FMT-PPTX à PLAN-PDF, qui tient `core/contracts/api/documents.ts`).
 */
export interface DamagedMarker {
  /** Partie de la présentation (« Diapositive 2 », « Notes de l’orateur (partie notesSlide1.xml, n° 1) »). */
  where: string;
  /** Emplacement de la valeur concernée, s'il est lisible. */
  slot: string | null;
}

function damaged(where: string, slot: string | null): PosError {
  const what = slot ? `la valeur « ${slot} »` : 'une valeur';
  return new PosError(
    'VALIDATION',
    `${where} : les repères de ${what} ont été coupés dans l’éditeur (début ou fin effacé, ou recopié à moitié) ; ses limites ne sont plus sûres et aucune valeur n’est comparée, pour ne pas inventer d’écart. Régénérez le document depuis le modèle, ou comparez-le aux données dans son éditeur.`,
    { where, slot } satisfies DamagedMarker,
  );
}

const slotOf = (tag: string) => {
  const p = parseTag(tag);
  return p ? p.slot : null;
};

/**
 * Valeurs repérées d'une partie DrawingML (diapositive, notes, disposition, masque), dans l'ordre du texte. Un repère
 * abîmé fait refuser la relecture (`PosError`, avec la partie `where` et la valeur) ; une partie sans repère ne rend rien.
 */
export function readDrawingMarkers(doc: XmlDocument, where: string): ReadControl[] {
  const out: ReadControl[] = [];
  for (const body of textBodies(rootElement(doc))) {
    const text = elements(body, 'a:p').map(paragraphText).join('\n');
    if (!PPTX_MARKER_CHARS.test(text)) continue;
    const cps = [...text];
    const open: { tag: string; text: string }[] = [];
    for (let i = 0; i < cps.length; i++) {
      const cp = cps[i]!.codePointAt(0)!;
      if (cp !== OPEN && cp !== CLOSE) {
        for (const o of open) o.text += cps[i];
        continue;
      }
      let encoded = '';
      let j = i + 1;
      for (; j < cps.length && encoded.length <= MAX_PAYLOAD; j++) {
        const c = cps[j]!.codePointAt(0)!;
        if (c < PAYLOAD_MIN || c > PAYLOAD_MAX) break;
        encoded += String.fromCharCode(c - TAG_BASE);
      }
      const top = open[open.length - 1];
      if (j >= cps.length || cps[j]!.codePointAt(0) !== END) throw damaged(where, top ? slotOf(top.tag) : null);
      let tag: string;
      try {
        tag = decodeURIComponent(encoded);
      } catch {
        throw damaged(where, top ? slotOf(top.tag) : null);
      }
      const parsed = parseTag(tag);
      if (!parsed || parsed.kind === 'empty') throw damaged(where, top ? slotOf(top.tag) : null);
      i = j;
      if (cp === OPEN) {
        open.push({ tag, text: '' });
        continue;
      }
      if (!top || top.tag !== tag) throw damaged(where, top ? slotOf(top.tag) : parsed.slot);
      open.pop();
      // Fins de ligne finales retirées (Entrée tapée en fin de valeur), comme pour les signets ODF.
      let end = top.text.length;
      while (end > 0 && top.text[end - 1] === '\n') end--;
      const raw = top.text.slice(0, end);
      out.push({ tag, parsed, raw, text: MISSING_MARKER_RE.test(raw.trim()) ? null : raw });
    }
    if (open.length) throw damaged(where, slotOf(open[open.length - 1]!.tag));
  }
  return out;
}
