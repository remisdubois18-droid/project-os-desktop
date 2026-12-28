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
 *   (`encodeURIComponent`) et décalée dans le bloc des étiquettes, puis `#` et le **sceau** de la génération (hexadécimal,
 *   tiré au hasard à chaque génération, relance 1, I2), le tout décalé, puis U+E007F ;
 * - fin : U+E007D, la même étiquette et le même sceau, U+E007F.
 *
 * Relance 1 : une présentation entière sans repère est refusée (B1 : produite avant FMT-PPTX, ou repères retirés ; jamais
 * « valeur retirée » pour chaque emplacement) ; un début rencontré dans un repère ouvert est un repère abîmé (I1 : la
 * génération n'imbrique jamais deux valeurs ; coût linéaire sur un fichier non fiable) ; une valeur dont le sceau n'est pas
 * celui des autres a été collée depuis une autre présentation : refusée (I2) ; les caractères de repère d'une valeur du
 * projet sont retirés à la pose (m2 : ni repère forgé, ni repère cassé).
 *
 * Un repère abîmé (début sans fin, fin sans début, étiquettes différentes, charge illisible) fait **refuser** la
 * relecture avec la valeur et la conduite : jamais une valeur devinée. Une valeur effacée avec ses deux repères n'est plus
 * relue (retrait réel). Les drapeaux emoji (étiquettes `a`–`z`, `0`–`9` terminées par U+E007F) ne sont jamais pris
 * pour un repère : un repère commence toujours par U+E007B ou U+E007D, que ces drapeaux n'emploient pas.
 *
 * PowerPoint 16 (essai du 28/12/2026) garde tous les repères, dans l'ordre, mais leur donne une largeur selon la police : `MARKER_FONT`.
 *
 * Limites : conservation éprouvée avec LibreOffice Impress 24.2 et PowerPoint 16 pour Windows (pas sur un Mac) ; les repères
 * suivent le texte copié dans l'éditeur du poste (presse-papiers) ; depuis FMT-PPTX2 (D-256), ils sont retirés de ce qui sort
 * de l'espace par le produit (PDF, aperçu, ancien format Office, copie d'un modèle) ; un texte collé à la frontière d'une
 * valeur peut tomber hors des repères.
 */
import { PosError } from '../contracts/errors';
import { el, elements, firstElement, innerText, rootElement, textNode, cloneNode, type XmlDocument, type XmlElement, type XmlNode } from './xml';
import { readValue } from './missing-marker';
import { parseTag, TAG_PREFIX, type ReadControl } from './wordml';

const TAG_BASE = 0xe0000;
const OPEN = 0xe007b;
const CLOSE = 0xe007d;
const END = 0xe007f;
const PAYLOAD_MIN = 0xe0020;
const PAYLOAD_MAX = 0xe007e;
/** Une étiquette encodée ne dépasse pas cette longueur (au-delà : repère illisible). */
const MAX_PAYLOAD = 4096;
/** Sceau d'une génération : hexadécimal minuscule (le `#` qui le précède n'apparaît jamais dans une étiquette encodée). */
const SEAL_RE = /^[0-9a-f]{8,32}$/;

/** Caractères d'un repère (pour vérifier qu'un texte n'en contient plus). */
export const PPTX_MARKER_CHARS = /[\u{E007B}\u{E007D}]/u;

/** Étiquette d'une valeur générée : valeur simple ou cellule d'une ligne de liste ; sinon aucun repère. */
export function markerTagOf(where: { slot: string; rowKey: string | null; column: string | null }): string | null {
  if (where.rowKey === null && where.column === null) return `${TAG_PREFIX}${where.slot}`;
  if (where.rowKey !== null && where.column !== null) return `${TAG_PREFIX}${where.slot}[${where.rowKey}].${where.column}`;
  return null;
}

function payload(tag: string): string {
  return shift(encodeURIComponent(tag));
}

const shift = (ascii: string) => [...ascii].map((c) => String.fromCodePoint(TAG_BASE + c.charCodeAt(0))).join('');

/** Textes du repère de début et de fin d'une étiquette, pour le sceau de la génération. */
export function valueMarkers(tag: string, seal: string): [string, string] {
  if (!SEAL_RE.test(seal)) throw new Error(`Sceau de repère invalide : ${seal}`);
  const p = `${payload(tag)}${shift(`#${seal}`)}`;
  return [`${String.fromCodePoint(OPEN)}${p}${String.fromCodePoint(END)}`, `${String.fromCodePoint(CLOSE)}${p}${String.fromCodePoint(END)}`];
}

/** Seule police essayée où PowerPoint ne donne aucune largeur à ces caractères ; ailleurs, chaque repère laisse un grand blanc. */
const MARKER_FONT = 'Segoe UI Emoji';
/** Enfants de `a:rPr` que le schéma place après la police d'Asie. */
const AFTER_EA = new Set(['a:cs', 'a:sym', 'a:hlinkClick', 'a:hlinkMouseOver', 'a:rtl', 'a:extLst']);

/** Mise en forme de la valeur ; seule la police d'Asie change, pour qu'un texte tapé contre le repère garde la sienne. */
const markerRun = (text: string, from: XmlNode | undefined): XmlElement => {
  const own = from && from.type === 'element' ? firstElement(from, 'a:rPr') : undefined;
  const rPr = own ? (cloneNode(own) as XmlElement) : el('a:rPr');
  const kept = rPr.children.filter((c) => c.type !== 'element' || c.name !== 'a:ea');
  const at = kept.findIndex((c) => c.type === 'element' && AFTER_EA.has(c.name));
  kept.splice(at < 0 ? kept.length : at, 0, el('a:ea', { typeface: MARKER_FONT }));
  rPr.children = kept;
  return el('a:r', {}, [rPr, el('a:t', {}, [textNode(text)])]);
};

/**
 * Encadre les nœuds d'une valeur insérée (runs et sauts de ligne produits par le moteur DrawingML) par ses repères,
 * dans deux runs à part qui reprennent la mise en forme du premier et du dernier run de la valeur (modifié en place).
 * Les repères (complets ou partiels) d'une valeur du projet sont retirés de son texte d'abord (m2). Rend le nombre de
 * caractères ajoutés (longueur des deux repères), que le moteur compte dans son budget (m1).
 */
export function markValueRuns(nodes: XmlNode[], where: { slot: string; rowKey: string | null; column: string | null }, seal: string): number {
  for (const n of nodes) {
    if (n.type !== 'element' || n.name !== 'a:r') continue;
    const t = firstElement(n, 'a:t');
    if (!t) continue;
    const text = innerText(t);
    const clean = stripMarkers(text);
    if (clean !== text) t.children = [textNode(clean)];
  }
  const tag = markerTagOf(where);
  if (tag === null) return 0;
  const [open, close] = valueMarkers(tag, seal);
  const runs = nodes.filter((n) => n.type === 'element' && n.name === 'a:r');
  nodes.unshift(markerRun(open, runs[0]));
  nodes.push(markerRun(close, runs[runs.length - 1]));
  return open.length + close.length;
}

/** Nœuds au moins ajoutés par les deux repères d'une valeur (deux runs : `a:r`, `a:rPr`, `a:ea`, `a:t`, texte), pour le plan du rendu (m1). */
export const MARKER_PLAN_NODES = 10;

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
  /** `cut` : repère coupé ou illisible ; `foreign` : valeur collée depuis une autre présentation ; `none` : aucun repère. */
  cause: 'cut' | 'foreign' | 'none';
}

function damaged(where: string, slot: string | null): PosError {
  const what = slot ? `la valeur « ${slot} »` : 'une valeur';
  return new PosError(
    'VALIDATION',
    `${where} : les repères de ${what} ont été coupés dans l’éditeur (début ou fin effacé, ou recopié à moitié) ; ses limites ne sont plus sûres et aucune valeur n’est comparée, pour ne pas inventer d’écart. Régénérez le document depuis le modèle, ou comparez-le aux données dans son éditeur.`,
    { where, slot, cause: 'cut' } satisfies DamagedMarker,
  );
}

function foreign(where: string, slot: string): PosError {
  return new PosError(
    'VALIDATION',
    `${where} : la valeur « ${slot} » porte les repères d’une autre présentation générée (collée depuis un autre document) ; ce n’est pas une valeur de ce document et aucune valeur n’est comparée, pour ne pas inventer d’écart. Retirez la valeur collée et saisissez-la, ou régénérez le document depuis le modèle.`,
    { where, slot, cause: 'foreign' } satisfies DamagedMarker,
  );
}

function noMarkers(): PosError {
  return new PosError(
    'VALIDATION',
    'Aucun repère dans cette présentation : elle a été produite avant la relecture des présentations, ou l’éditeur a retiré les repères ; aucune valeur n’est comparée, pour ne pas dire « retirée » une valeur qui est peut-être là. Régénérez-la depuis le modèle pour reprendre la relecture, ou comparez-la aux données dans son éditeur.',
    { where: 'Présentation', slot: null, cause: 'none' } satisfies DamagedMarker,
  );
}

const slotOf = (tag: string) => {
  const p = parseTag(tag);
  return p ? p.slot : null;
};

type SealedControl = ReadControl & { seal: string; where: string };

/** Lecture d'une partie avec le sceau de chaque valeur ; une seule valeur ouverte à la fois (I1 : coût linéaire). */
function readPart(doc: XmlDocument, where: string): SealedControl[] {
  const out: SealedControl[] = [];
  for (const body of textBodies(rootElement(doc))) {
    const text = elements(body, 'a:p').map(paragraphText).join('\n');
    if (!PPTX_MARKER_CHARS.test(text)) continue;
    const cps = [...text];
    let open: { tag: string; seal: string; text: string[] } | null = null;
    for (let i = 0; i < cps.length; i++) {
      const cp = cps[i]!.codePointAt(0)!;
      if (cp !== OPEN && cp !== CLOSE) {
        if (open) open.text.push(cps[i]!);
        continue;
      }
      let encoded = '';
      let j = i + 1;
      for (; j < cps.length && encoded.length <= MAX_PAYLOAD; j++) {
        const c = cps[j]!.codePointAt(0)!;
        if (c < PAYLOAD_MIN || c > PAYLOAD_MAX) break;
        encoded += String.fromCharCode(c - TAG_BASE);
      }
      const top = open;
      const fail = (slot: string | null = top ? slotOf(top.tag) : null) => damaged(where, slot);
      if (j >= cps.length || cps[j]!.codePointAt(0) !== END) throw fail();
      const hash = encoded.indexOf('#');
      const seal = hash < 0 ? '' : encoded.slice(hash + 1);
      if (!SEAL_RE.test(seal)) throw fail();
      let tag: string;
      try {
        tag = decodeURIComponent(encoded.slice(0, hash));
      } catch {
        throw fail();
      }
      const parsed = parseTag(tag);
      if (!parsed || parsed.kind === 'empty') throw fail();
      i = j;
      if (cp === OPEN) {
        // La génération n'imbrique jamais deux valeurs : un début dans un repère ouvert est un repère abîmé (I1).
        if (top) throw fail();
        open = { tag, seal, text: [] };
        continue;
      }
      if (!top || top.tag !== tag || top.seal !== seal) throw fail(top ? slotOf(top.tag) : parsed.slot);
      open = null;
      // Fins de ligne finales retirées (Entrée tapée en fin de valeur), comme pour les signets ODF.
      let end = top.text.length;
      while (end > 0 && top.text[end - 1] === '\n') end--;
      const raw = top.text.slice(0, end).join('');
      out.push({ tag, parsed, raw, text: readValue(raw), seal, where });
    }
    if (open) throw damaged(where, slotOf(open.tag));
  }
  return out;
}

const unsealed = ({ seal: _s, where: _w, ...c }: SealedControl): ReadControl => c;

/**
 * Valeurs repérées d'une partie DrawingML (diapositive, notes, disposition, masque), dans l'ordre du texte. Un repère
 * abîmé fait refuser la relecture (`PosError`, avec la partie `where` et la valeur) ; une partie sans repère ne rend rien
 * (une présentation entière sans repère est refusée par `readPresentationMarkers`).
 */
export function readDrawingMarkers(doc: XmlDocument, where: string): ReadControl[] {
  return readPart(doc, where).map(unsealed);
}

/**
 * Valeurs repérées de toutes les parties de texte d'une présentation. Refus (`PosError`, jamais une valeur devinée) :
 * repère abîmé ; aucun repère dans toute la présentation (B1) ; valeurs de sceaux différents (I2 : la valeur du sceau le
 * moins représenté a été collée depuis une autre présentation).
 */
export function readPresentationMarkers(parts: { doc: XmlDocument; where: string }[]): ReadControl[] {
  const all = parts.flatMap((p) => readPart(p.doc, p.where));
  if (all.length === 0) throw noMarkers();
  const bySeal = new Map<string, SealedControl[]>();
  for (const c of all) {
    const group = bySeal.get(c.seal);
    if (group) group.push(c);
    else bySeal.set(c.seal, [c]);
  }
  if (bySeal.size > 1) {
    const stray = [...bySeal.values()].sort((a, b) => a.length - b.length)[0]![0]!;
    throw foreign(stray.where, stray.parsed.slot);
  }
  return all.map(unsealed);
}
