/**
 * WordprocessingML : syntaxe des emplacements (`{{nom}}`, `{{liste.colonne}}`) et découpage d'un paragraphe Word, où un
 * emplacement est souvent coupé en plusieurs « runs ». Logique pure.
 */
import { PosError } from '../contracts/errors';
import { cloneNode, el, firstElement, innerText, textNode, xmlLineText, type XmlElement, type XmlNode } from './xml';

/* ------------------------------------------------------------------ Emplacements */

export const PLACEHOLDER_RE = /\{\{([^{}\u0000]*)\}\}/g;
/**
 * Grammaire d'un nom d'emplacement (B2) : une lettre (accentuée ou non, de tout alphabet), puis lettres, signes combinants,
 * chiffres ou « _ ». Écrite une seule fois ici : `parsePlaceholder`, `parseTag` et la liste des classeurs ODF la reprennent ;
 * le contrat (`slotName`, `contracts/api/documents.ts`) en garde une copie identique, comparée par un essai. Le nom est
 * ramené à la forme NFC (voir `parsePlaceholder`) ; espaces, tirets, ponctuation et signes invisibles restent refusés.
 */
export const SLOT_NAME_PATTERN = String.raw`\p{L}[\p{L}\p{M}\p{Nd}_]*`;
export const SLOT_NAME_RE = new RegExp(`^${SLOT_NAME_PATTERN}$`, 'u');
/** Fin de la phrase « attendu : … » d'un emplacement mal formé. */
export const SLOT_NAME_PHRASE = 'lettres (accentuées ou non), chiffres et « _ »';
export const TAG_PREFIX = 'pos:';

export interface PlaceholderName {
  slot: string;
  column: string | null;
}

/**
 * Analyse le contenu d'un `{{…}}` ; `null` si mal formé. Le nom est rendu en forme NFC : « é » combiné et « é »
 * précomposé sont un seul emplacement ; casse et accents, eux, ne fusionnent jamais deux emplacements.
 */
export function parsePlaceholder(inner: string): PlaceholderName | null {
  const parts = inner.trim().normalize('NFC').split('.');
  if (parts.length > 2 || !parts.every((p) => SLOT_NAME_RE.test(p))) return null;
  return { slot: parts[0]!, column: parts[1] ?? null };
}

export const EMPTY_LIST_TEXT = 'Aucun élément';
/** Première case d'un tableau sans ligne : rien à montrer, ou tableau que la personne remplit elle-même (D-1312). */
export const emptyListText = (list: { toFill?: true | undefined }): string => (list.toFill ? 'À compléter' : EMPTY_LIST_TEXT);

/* ------------------------------------------------------------------ Découpage d'un paragraphe */

/**
 * Caractères au plus d'un paragraphe examiné pour ses emplacements (relance 6 de la mission 2, M2R5-L-4) : l'examen
 * découpe le paragraphe caractère par caractère ; un paragraphe plus long (aucun modèle réel n'en approche) est refusé
 * avant ce découpage. Distinct de la troncature des textes lus d'un document ODF (`MAX_PARAGRAPH_CHARS` de `odf.ts`,
 * 1 000 000), qui reste en vigueur en deçà.
 */
export const MAX_EXAMINED_PARAGRAPH_CHARS = 2_000_000;

export function checkParagraphChars(p: XmlElement): void {
  const size = elementTextSize(p);
  if (size > MAX_EXAMINED_PARAGRAPH_CHARS) {
    throw new PosError(
      'VALIDATION',
      `Ce fichier ne peut pas être analysé : un paragraphe compte plus de ${MAX_EXAMINED_PARAGRAPH_CHARS.toLocaleString('fr-FR')} caractères. Découpez-le, puis importez une nouvelle version.`,
      { maxChars: MAX_EXAMINED_PARAGRAPH_CHARS },
    );
  }
}

/**
 * Texte d'un élément (nœuds de texte ; espaces ODF `text:s` développés, bornés à 1 000 comme à la lecture ; une
 * tabulation ou un saut de ligne pour un caractère), mesuré sans récursion : coût d'une ligne clonée.
 */
export function elementTextSize(e: XmlElement): number {
  let total = 0;
  const stack: XmlElement[] = [e];
  while (stack.length) {
    const x = stack.pop()!;
    for (const c of x.children) {
      if (c.type === 'text') total += c.raw.length;
      else if (c.type === 'element') {
        if (c.name === 'text:s') {
          const a = c.attrs.find((y) => y.name === 'text:c');
          total += Math.min(1000, Math.max(1, Number(a?.raw ?? '1') || 1));
        } else stack.push(c);
      }
    }
  }
  return total;
}

/** Éléments sans contenu visible que Word insère n'importe où (ils ne coupent pas un emplacement). */
export const TRANSPARENT = new Set(['w:proofErr', 'w:bookmarkStart', 'w:bookmarkEnd', 'w:permStart', 'w:permEnd', 'w:lastRenderedPageBreak']);

type Atom =
  | { t: 'c'; ch: string; run: XmlElement }
  /** Nœud à l'intérieur d'un run (tabulation, saut de ligne, dessin…). */
  | { t: 'rn'; node: XmlNode; run: XmlElement; transparent: boolean }
  /** Nœud de niveau paragraphe (propriétés, signets, liens, contrôles existants…). */
  | { t: 'pn'; node: XmlNode; transparent: boolean };

export function atomsOf(p: XmlElement): Atom[] {
  checkParagraphChars(p);
  const atoms: Atom[] = [];
  for (const c of p.children) {
    if (c.type === 'element' && c.name === 'w:r') {
      for (const rc of c.children) {
        if (rc.type === 'element' && rc.name === 'w:rPr') continue;
        if (rc.type === 'element' && rc.name === 'w:t') {
          for (const ch of innerText(rc)) atoms.push({ t: 'c', ch, run: c });
        } else if (rc.type === 'element') {
          atoms.push({ t: 'rn', node: rc, run: c, transparent: TRANSPARENT.has(rc.name) });
        }
      }
    } else {
      atoms.push({ t: 'pn', node: c, transparent: c.type !== 'element' || TRANSPARENT.has(c.name) });
    }
  }
  return atoms;
}

export interface Match {
  inner: string;
  name: PlaceholderName | null;
  from: number; // premier atome
  to: number; // dernier atome (inclus)
}

export function matchesOf(atoms: Atom[]): Match[] {
  let str = '';
  const posToAtom: number[] = [];
  atoms.forEach((a, i) => {
    if (a.t === 'c') {
      str += a.ch;
      posToAtom.push(i);
    } else if (!a.transparent) {
      str += '\u0000';
      posToAtom.push(i);
    }
  });
  if (!str.includes('{{')) return [];
  const out: Match[] = [];
  for (const m of str.matchAll(PLACEHOLDER_RE)) {
    const s = m.index;
    const e = s + m[0].length - 1;
    out.push({ inner: m[1]!, name: parsePlaceholder(m[1]!), from: posToAtom[s]!, to: posToAtom[e]! });
  }
  return out;
}

/** Texte brut d'un paragraphe (tabulations et sauts de ligne compris). */
export function paragraphText(p: XmlElement): string {
  return atomsOf(p)
    .map((a) => (a.t === 'c' ? a.ch : a.t === 'rn' && a.node.type === 'element' ? (a.node.name === 'w:tab' ? '\t' : a.node.name === 'w:br' || a.node.name === 'w:cr' ? '\n' : '') : ''))
    .join('');
}

function runProps(run: XmlElement): XmlElement | undefined {
  return firstElement(run, 'w:rPr');
}

/** Contenu textuel d'un run : lignes séparées par `w:br`, tabulations par `w:tab`. */
export function textChildren(text: string): XmlNode[] {
  const out: XmlNode[] = [];
  xmlLineText(text).split('\n').forEach((line, i) => {
    if (i > 0) out.push(el('w:br'));
    line.split('\t').forEach((chunk, j) => {
      if (j > 0) out.push(el('w:tab'));
      if (chunk !== '') out.push(el('w:t', { 'xml:space': 'preserve' }, [textNode(chunk)]));
    });
  });
  return out;
}

export function makeRun(rPr: XmlElement | undefined, children: XmlNode[]): XmlElement {
  return el('w:r', {}, [...(rPr ? [cloneNode(rPr)] : []), ...children]);
}

/**
 * Reconstruit un paragraphe en remplaçant chaque emplacement par les nœuds fournis par `replace`
 * (`null` : emplacement laissé tel quel). Le paragraphe n'est pas modifié s'il n'a aucun emplacement.
 */
export function rewriteParagraph(p: XmlElement, replace: (m: Match, rPr: XmlElement | undefined) => XmlNode[] | null): void {
  const atoms = atomsOf(p);
  const matches = matchesOf(atoms);
  if (matches.length === 0) return;
  const out: XmlNode[] = [];
  let current: { run: XmlElement; children: XmlNode[]; text: string } | null = null;
  const flush = () => {
    if (!current) return;
    const kids: XmlNode[] = [];
    // Regroupe les caractères consécutifs en un seul w:t.
    kids.push(...current.children);
    if (current.text) kids.push(el('w:t', { 'xml:space': 'preserve' }, [textNode(current.text)]));
    out.push(makeRun(runProps(current.run), kids));
    current = null;
  };
  const pushRunAtom = (run: XmlElement, node: XmlNode | null, ch: string | null) => {
    if (!current || current.run !== run) {
      flush();
      current = { run, children: [], text: '' };
    }
    if (ch !== null) current.text += ch;
    else if (node) {
      if (current.text) {
        current.children.push(el('w:t', { 'xml:space': 'preserve' }, [textNode(current.text)]));
        current.text = '';
      }
      current.children.push(node);
    }
  };
  let mi = 0;
  for (let i = 0; i < atoms.length; i++) {
    const m = matches[mi];
    if (m && i === m.from) {
      const a = atoms[i]!;
      const rPr = a.t === 'c' ? runProps(a.run) : undefined;
      const replacement = replace(m, rPr);
      const deferred: XmlNode[] = [];
      if (replacement === null) {
        // Laissé tel quel : réémis à l'identique (texte du paragraphe inchangé).
        for (let k = m.from; k <= m.to; k++) {
          const b = atoms[k]!;
          if (b.t === 'c') pushRunAtom(b.run, null, b.ch);
          else if (b.t === 'rn') pushRunAtom(b.run, b.node, null);
          else {
            flush();
            out.push(b.node);
          }
        }
      } else {
        flush();
        for (let k = m.from; k <= m.to; k++) {
          const b = atoms[k]!;
          if (b.t === 'pn') deferred.push(b.node);
          else if (b.t === 'rn' && b.transparent && b.node.type === 'element' && b.node.name !== 'w:lastRenderedPageBreak') deferred.push(b.node);
        }
        out.push(...replacement, ...deferred);
      }
      i = m.to;
      mi++;
      continue;
    }
    const a = atoms[i]!;
    if (a.t === 'c') pushRunAtom(a.run, null, a.ch);
    else if (a.t === 'rn') pushRunAtom(a.run, a.node, null);
    else {
      flush();
      out.push(a.node);
    }
  }
  flush();
  p.children = out;
}
