/** WordprocessingML : lecture en blocs et réécriture d'un document pour l'éditeur de Project OS (D-288). Logique pure. */
import { PosError } from '../contracts/errors';
import {
  attr,
  cloneNode,
  decodeXml,
  elements,
  firstElement,
  innerText,
  rootElement,
  serializeNode,
  serializeXml,
  walk,
  type XmlDocument,
  type XmlElement,
  type XmlNode,
} from './xml';
import type { NativeBlock, NativeEditBlock, NativeLink } from '../contracts/api/documents';
import { controlsWithMarker, rereadValue, withoutSignature } from './missing-marker';
import { valueKey } from './sources';
import { nativeBlocksFromMarks, nativeBlockXml, nativeCellParagraphXml, NATIVE_SPACING, type NativeLang, type NativeRun, type NativeSegment } from './wordml-build';
import { TRANSPARENT } from './wordml-slots';
import { parseTag } from './wordml-render';
import { hasRevision } from './wordml-review';

/* ------------------------------------------------------------------ Édition dans Project OS (D-288, tranche Doc-A, ajout) */

/**
 * Lecture en blocs du corps d'un document Word, pour l'éditeur natif : le sous-ensemble écrit par `documentXmlOf` (titre,
 * intertitre, champ « libellé : valeur », paragraphe, tableau à une ligne d'en-tête) avec ses valeurs reliées (`pos:`). Règle
 * « sans perte ou verrouillé » : un bloc n'est modifiable que si sa réécriture par `nativeBlockXml` le rend identique hors du
 * texte saisi ; tout autre contenu (image, style, alignement, liste Word, révision, commentaire, champ calculé, lien, cellule
 * fusionnée, mise en forme partielle…) est un bloc verrouillé, gardé à l'octet, avec son motif. Fonctions pures.
 */
export type NativeParsed =
  | { kind: 'title' | 'heading'; segments: NativeSegment[]; lang?: NativeLang }
  | { kind: 'field'; label: string; segments: NativeSegment[]; lang?: NativeLang }
  /** `runs` : paragraphe libre mis en forme (aucune valeur reliée) ; `null` : texte sans mise en forme. */
  | { kind: 'text'; segments: NativeSegment[]; runs: NativeRun[] | null; lang?: NativeLang }
  /** `langs` (tranche word-langue) : langue du paragraphe de chaque cellule, ligne d'en-tête comprise (rang 0), si l'une en porte. */
  | { kind: 'table'; columns: string[]; rows: NativeSegment[][][]; element: XmlElement; langs?: (NativeLang | undefined)[][] }
  | { kind: 'locked'; reason: string; preview: string };

/** Bloc du corps : sa lecture et ses nœuds (l'élément principal `main`, plus signets et blancs qui l'accompagnent). */
export interface NativeBodyBlock {
  parsed: NativeParsed;
  main: XmlNode;
  nodes: XmlNode[];
}

export interface NativeBody {
  body: XmlElement;
  blocks: NativeBodyBlock[];
  /** Fin du corps gardée telle quelle (propriétés de section). */
  tail: XmlNode[];
}

interface RunInfo {
  text: string;
  b: boolean;
  i: boolean;
  u: boolean;
  sz: string | null;
  hl: boolean;
  /** Langue notée par Word (`w:lang` sérialisé), `null` sans langue (tranche word-langue). */
  lang: string | null;
  /** Clé de comparaison de cette langue (attributs triés, valeurs décodées) : même langue écrite dans un autre ordre = même clé. */
  langKey: string | null;
}

type Refusal = { reason: string };
const refuse = (reason: string): Refusal => ({ reason });
const isRefusal = (x: unknown): x is Refusal => typeof x === 'object' && x !== null && 'reason' in x;

const NATIVE_REASONS: Record<string, string> = {
  'w:ins': 'révisions (suivi des modifications)',
  'w:del': 'révisions (suivi des modifications)',
  'w:moveFrom': 'révisions (suivi des modifications)',
  'w:moveTo': 'révisions (suivi des modifications)',
  'w:delText': 'révisions (suivi des modifications)',
  'w:commentRangeStart': 'commentaire de relecture',
  'w:commentRangeEnd': 'commentaire de relecture',
  'w:commentReference': 'commentaire de relecture',
  'w:hyperlink': 'lien',
  'w:fldSimple': 'champ calculé (sommaire, numéro de page…)',
  'w:fldChar': 'champ calculé (sommaire, numéro de page…)',
  'w:instrText': 'champ calculé (sommaire, numéro de page…)',
  'w:drawing': 'image ou objet',
  'w:pict': 'image ou objet',
  'w:object': 'image ou objet',
  'w:footnoteReference': 'note de bas de page',
  'w:endnoteReference': 'note de fin',
  'w:smartTag': 'balisage particulier',
  'w:customXml': 'balisage particulier',
  'w:sym': 'symbole',
  // Relecture R2 : un signet peut être la cible d'un renvoi, une zone de permission protège un passage ; la réécriture d'un bloc
  // les perdrait. Gardés à l'octet dans un bloc verrouillé (ils ne sont transparents qu'entre les blocs du corps).
  'w:bookmarkStart': 'signet (cible possible d’un renvoi)',
  'w:bookmarkEnd': 'signet (cible possible d’un renvoi)',
  'w:permStart': 'zone de permission',
  'w:permEnd': 'zone de permission',
};
// Relance 2 de Doc-I : propriété propre seulement (un élément nommé `constructor` ou `__proto__` n'atteint jamais le prototype).
const reasonOf = (name: string) => (Object.hasOwn(NATIVE_REASONS, name) ? NATIVE_REASONS[name]! : `contenu non pris en charge (${name})`);
const offValue = (e: XmlElement) => ['0', 'false', 'off'].includes(attr(e, 'w:val') ?? '');
/**
 * Propriétés de caractère que l'écrivain natif sait réécrire (`nativeSegmentsXml`, `nativeBlockXml`) : toute autre (vérification,
 * variantes « complexes », police, couleur…) serait perdue par la réécriture : le paragraphe est verrouillé. La langue (`w:lang`,
 * tranche word-langue, constat de Doc-F) est réécrite telle quelle quand elle est la même sur tout le texte du paragraphe.
 */
const RUN_PROPS_ALLOWED = new Set(['w:b', 'w:i', 'w:u', 'w:sz', 'w:highlight', 'w:lang']);
/** Langue d'une liste de propriétés (`w:lang` sérialisé), `null` sans langue ; une seule, sans contenu, sinon `undefined` (refus). */
function langOf(rPr: XmlElement | undefined): string | null | undefined {
  const langs = rPr ? elements(rPr, 'w:lang') : [];
  if (langs.length === 0) return null;
  if (langs.length > 1 || langs[0]!.children.length > 0) return undefined;
  return serializeNode(langs[0]!);
}
/** Clé de comparaison d'une langue lue par `langOf` (attributs triés, valeurs décodées), `null` sans langue. */
function langKeyOf(rPr: XmlElement | undefined): string | null {
  const l = rPr ? firstElement(rPr, 'w:lang') : undefined;
  return l ? l.attrs.map((a) => `${a.name}=${decodeXml(a.raw)}`).sort().join('\u0000') : null;
}
const MIXED_LANGUAGES = 'plusieurs langues dans le paragraphe';
/** Nœuds qu'une réécriture peut laisser sans rien perdre (marques de vérification, cache de saut de page) ; tout autre nœud est lu ou verrouille. */
const NATIVE_DROPPABLE = new Set(['w:proofErr', 'w:lastRenderedPageBreak']);
/** Motif du verrouillage d'une propriété de caractère non réécrite, ou `null`. */
const runPropsRefusal = (rPr: XmlElement): Refusal | null =>
  elements(rPr).some((p) => !RUN_PROPS_ALLOWED.has(p.name))
    ? refuse('mise en forme de caractères (police, couleur, style…)')
    : langOf(rPr) === undefined
      ? refuse('langue notée de façon particulière')
      : null;

function readRun(r: XmlElement): RunInfo | Refusal {
  const info: RunInfo = { text: '', b: false, i: false, u: false, sz: null, hl: false, lang: null, langKey: null };
  for (const c of r.children) {
    if (c.type !== 'element') continue;
    if (c.name === 'w:rPr') {
      const refused = runPropsRefusal(c);
      if (refused) return refused;
      info.lang = langOf(c) ?? null;
      info.langKey = langKeyOf(c);
      for (const p of elements(c)) {
        if (p.name === 'w:b') info.b = !offValue(p);
        else if (p.name === 'w:i') info.i = !offValue(p);
        else if (p.name === 'w:u') {
          const v = attr(p, 'w:val') ?? 'single';
          if (v !== 'single' && v !== 'none') return refuse('soulignement particulier');
          info.u = v === 'single';
        } else if (p.name === 'w:sz') info.sz = attr(p, 'w:val') ?? null;
        else if (p.name === 'w:highlight') {
          const v = attr(p, 'w:val') ?? 'none';
          if (v !== 'yellow' && v !== 'none') return refuse('surlignage');
          info.hl = v === 'yellow';
        }
      }
    } else if (c.name === 'w:t') info.text += innerText(c);
    else if (c.name === 'w:tab') info.text += '\t';
    else if (c.name === 'w:br') {
      const type = attr(c, 'w:type');
      if (type && type !== 'textWrapping') return refuse('saut de page ou de colonne');
      info.text += '\n';
    } else if (c.name === 'w:cr') info.text += '\n';
    else if (NATIVE_DROPPABLE.has(c.name)) continue;
    else return refuse(reasonOf(c.name));
  }
  return info;
}

interface ReadPart {
  info: RunInfo;
  /** Rang du morceau : -1 pour un texte fixe. */
  control: number;
}

function sameAttrs(e: XmlElement | undefined, want: Record<string, string>): boolean {
  const have = e ? e.attrs.filter((a) => !a.name.startsWith('xmlns')) : [];
  const keys = Object.keys(want);
  return have.length === keys.length && keys.every((k) => have.some((a) => a.name === `w:${k}` && decodeXml(a.raw) === want[k]));
}

/** Lecture d'un paragraphe : genre, morceaux, passages ; ou motif du verrouillage. */
function readNativeParagraph(p: XmlElement): Exclude<NativeParsed, { kind: 'table' | 'locked' }> | Refusal {
  let spacing: XmlElement | undefined;
  let markLang: string | null = null;
  const parts: ReadPart[] = [];
  /**
   * Langue de chaque run qui porte du texte (runs des contrôles compris). Un run vide n'en compte pas : la réécriture ne le garde pas
   * et sa langue ne s'applique à aucun caractère (relecture de la coordination).
   */
  const runLangs: RunInfo[] = [];
  const controls: { tag: string; alias: string | null; id: string | null; lang: string | null }[] = [];
  for (const c of p.children) {
    if (c.type !== 'element') continue;
    if (c.name === 'w:pPr') {
      for (const x of elements(c)) {
        if (x.name === 'w:spacing') spacing = x;
        // Propriétés de la marque de paragraphe : l'écrivain n'en écrit aucune, sauf la langue (word-langue) ; une liste vide se perd
        // sans rien perdre.
        else if (x.name === 'w:rPr') {
          const lang = langOf(x);
          if (lang === undefined || elements(x).length > (lang === null ? 0 : 1)) return refuse('mise en forme de la marque de paragraphe');
          markLang = lang;
        } else return refuse('mise en forme de paragraphe (style, alignement, retrait, liste…)');
      }
    } else if (c.name === 'w:r') {
      const info = readRun(c);
      if (isRefusal(info)) return info;
      parts.push({ info, control: -1 });
      if (info.text !== '') runLangs.push(info);
    } else if (c.name === 'w:sdt') {
      const pr = firstElement(c, 'w:sdtPr');
      const tagEl = pr ? firstElement(pr, 'w:tag') : undefined;
      const tag = tagEl ? decodeXml(attr(tagEl, 'w:val') ?? '') : '';
      if (!pr || !parseTag(tag)) return refuse('contrôle de contenu');
      if (elements(pr).some((x) => !['w:rPr', 'w:alias', 'w:tag', 'w:id'].includes(x.name))) return refuse('contrôle de contenu particulier');
      const prRun = firstElement(pr, 'w:rPr');
      const prRefused = prRun ? runPropsRefusal(prRun) : null;
      if (prRefused) return prRefused;
      const aliasEl = firstElement(pr, 'w:alias');
      const idEl = firstElement(pr, 'w:id');
      // Identifiant du contrôle (posé par la génération) : recopié à la réécriture.
      controls.push({ tag, alias: aliasEl ? decodeXml(attr(aliasEl, 'w:val') ?? '') : null, id: idEl ? decodeXml(attr(idEl, 'w:val') ?? '') : null, lang: langOf(prRun) ?? null });
      const content = firstElement(c, 'w:sdtContent');
      for (const r of content ? content.children : []) {
        if (r.type !== 'element' || NATIVE_DROPPABLE.has(r.name)) continue;
        if (r.name !== 'w:r') return refuse(reasonOf(r.name));
        const info = readRun(r);
        if (isRefusal(info)) return info;
        parts.push({ info, control: controls.length - 1 });
        if (info.text !== '') runLangs.push(info);
      }
      // Contrôle vide : il reste un morceau (texte vide).
      if (!parts.some((x) => x.control === controls.length - 1)) parts.push({ info: { text: '', b: false, i: false, u: false, sz: null, hl: false, lang: null, langKey: null }, control: controls.length - 1 });
    } else if (NATIVE_DROPPABLE.has(c.name)) continue;
    else return refuse(reasonOf(c.name));
  }
  // Tranche word-langue : une seule langue (ou aucune) pour tous les runs du texte, ceux des contrôles compris ; la réécriture la
  // recopie sur chaque run. Plusieurs langues : la réécriture ne saurait pas où va chacune, le paragraphe reste verrouillé. La langue
  // des propriétés d'un contrôle est gardée à part (`controlLang`). Paragraphe sans texte : le texte saisi prend la langue de la marque,
  // comme dans Word (une ligne vide écrite en anglais reste en anglais). Deux langues égales à l'ordre des attributs près n'en font
  // qu'une ; la première lue est réécrite.
  const textLangs = new Set(runLangs.map((r) => r.langKey));
  if (textLangs.size > 1) return refuse(MIXED_LANGUAGES);
  const textLang = runLangs.length > 0 ? runLangs[0]!.lang : markLang;
  const lang: { lang?: NativeLang } = textLang !== null || markLang !== null ? { lang: { text: textLang, mark: markLang } } : {};
  const visible = parts.filter((x) => x.info.text !== '');
  const linked = parts.some((x) => x.control >= 0);
  const segmentsOf = (from: ReadPart[]): NativeSegment[] => {
    const out: NativeSegment[] = [];
    let last = -2;
    for (const x of from) {
      const prev = out[out.length - 1];
      if (prev && x.control === last && (x.control >= 0 || prev.tag === null)) prev.text += x.info.text;
      else if (x.control >= 0) out.push({ text: x.info.text, tag: controls[x.control]!.tag, alias: controls[x.control]!.alias, marker: false, ...(controls[x.control]!.id !== null ? { id: controls[x.control]!.id! } : {}), ...(controls[x.control]!.lang !== null ? { controlLang: controls[x.control]!.lang! } : {}) });
      else if (x.info.text) out.push({ text: x.info.text, tag: null, alias: null, marker: false });
      last = x.control;
    }
    for (const s of out) if (s.tag !== null) Object.assign(s, rereadValue(s.text));
    return out;
  };
  // Surlignage : seulement le marqueur d'une valeur absente, dans son contrôle.
  const markers = controlsWithMarker(visible.map((x) => ({ control: x.control, text: x.info.text })));
  if (visible.some((x) => x.info.hl && !markers.has(x.control))) return refuse('surlignage');
  const all = (pred: (r: RunInfo) => boolean) => visible.every((x) => pred(x.info));
  const spacingIs = (want: Record<string, string> | null) => (want === null ? spacing === undefined : spacing !== undefined && sameAttrs(spacing, want));
  if (visible.length > 0 && all((r) => r.b && !r.i && !r.u && r.sz === '32')) {
    return spacingIs(NATIVE_SPACING.title) ? { kind: 'title', segments: segmentsOf(parts), ...lang } : refuse('espacement de paragraphe particulier');
  }
  if (visible.length > 0 && all((r) => r.b && !r.i && !r.u && r.sz === '26')) {
    return spacingIs(NATIVE_SPACING.heading) ? { kind: 'heading', segments: segmentsOf(parts), ...lang } : refuse('espacement de paragraphe particulier');
  }
  if (visible.length === 0) {
    if (spacingIs(NATIVE_SPACING.title)) return { kind: 'title', segments: segmentsOf(parts), ...lang };
    if (spacingIs(NATIVE_SPACING.heading)) return { kind: 'heading', segments: segmentsOf(parts), ...lang };
  }
  if (!spacingIs(null)) return refuse('espacement de paragraphe particulier');
  if (!all((r) => r.sz === null)) return refuse('taille de caractères particulière');
  const plain = (r: RunInfo) => !r.b && !r.i && !r.u;
  // Champ : libellé en gras terminé par « : », puis la valeur sans mise en forme.
  let k = 0;
  while (k < visible.length && visible[k]!.control < 0 && visible[k]!.info.b && !visible[k]!.info.i && !visible[k]!.info.u) k++;
  const label = visible.slice(0, k).map((x) => x.info.text).join('');
  if (k > 0 && label.endsWith(' : ') && visible.slice(k).every((x) => plain(x.info))) {
    const rest = parts.slice(parts.indexOf(visible[k - 1]!) + 1);
    return { kind: 'field', label: label.slice(0, -3), segments: segmentsOf(rest), ...lang };
  }
  if (linked) return all(plain) ? { kind: 'text', segments: segmentsOf(parts), runs: null, ...lang } : refuse('mise en forme d’une valeur reliée');
  if (all(plain)) return { kind: 'text', segments: segmentsOf(parts), runs: null, ...lang };
  const runs: NativeRun[] = [];
  for (const x of visible) {
    const formats = [x.info.b, x.info.i, x.info.u].filter(Boolean).length;
    if (formats > 1) return refuse('mise en forme combinée (gras et italique…)');
    const kind: NativeRun['kind'] = x.info.b ? 'strong' : x.info.i ? 'em' : x.info.u ? 'u' : 'text';
    const prev = runs[runs.length - 1];
    if (prev && prev.kind === kind) prev.text += x.info.text;
    else runs.push({ kind, text: x.info.text });
  }
  return { kind: 'text', segments: segmentsOf(parts), runs, ...lang };
}

const MERGED_CELL = new Set(['w:gridSpan', 'w:vMerge', 'w:hMerge']);

function readNativeTable(tbl: XmlElement): Extract<NativeParsed, { kind: 'table' }> | Refusal {
  const rows: XmlElement[] = [];
  for (const c of tbl.children) {
    if (c.type !== 'element' || c.name === 'w:tblPr' || c.name === 'w:tblGrid' || NATIVE_DROPPABLE.has(c.name)) continue;
    if (c.name !== 'w:tr') return refuse(c.name === 'w:sdt' ? 'contrôle de contenu' : reasonOf(c.name));
    rows.push(c);
  }
  if (rows.length === 0) return refuse('tableau vide');
  const cellsOf = (tr: XmlElement): XmlElement[][] | Refusal => {
    const out: XmlElement[][] = [];
    for (const c of tr.children) {
      if (c.type !== 'element' || c.name === 'w:trPr' || NATIVE_DROPPABLE.has(c.name)) continue;
      if (c.name !== 'w:tc') return refuse(c.name === 'w:tblPrEx' ? 'mise en forme de tableau particulière' : reasonOf(c.name));
      const tcPr = firstElement(c, 'w:tcPr');
      if (tcPr && elements(tcPr).some((x) => MERGED_CELL.has(x.name))) return refuse('cellules fusionnées');
      const paragraphs: XmlElement[] = [];
      for (const x of c.children) {
        if (x.type !== 'element' || x.name === 'w:tcPr' || NATIVE_DROPPABLE.has(x.name)) continue;
        if (x.name === 'w:tbl') return refuse('tableau imbriqué');
        if (x.name !== 'w:p') return refuse(reasonOf(x.name));
        paragraphs.push(x);
      }
      if (paragraphs.length !== 1) return refuse('cellule de plusieurs paragraphes');
      out.push(paragraphs);
    }
    return out;
  };
  const columns: string[] = [];
  const data: NativeSegment[][][] = [];
  const langs: (NativeLang | undefined)[][] = [];
  let width = -1;
  for (const [n, tr] of rows.entries()) {
    const cells = cellsOf(tr);
    if (isRefusal(cells)) return cells;
    if (width >= 0 && cells.length !== width) return refuse('lignes de longueurs différentes');
    width = cells.length;
    const row: NativeSegment[][] = [];
    const rowLangs: (NativeLang | undefined)[] = [];
    langs.push(rowLangs);
    for (const [cp] of cells) {
      const read = readNativeParagraph(cp!);
      if (isRefusal(read)) return read;
      rowLangs.push(read.lang);
      if (n === 0) {
        // En-tête : texte en gras, sans valeur reliée.
        if (read.kind !== 'text' || read.segments.some((s) => s.tag !== null) || (read.runs !== null && read.runs.some((r) => r.kind !== 'strong'))) return refuse('ligne d’en-tête particulière');
        if (read.runs === null && read.segments.some((s) => s.text !== '')) return refuse('ligne d’en-tête particulière');
        columns.push(read.segments.map((s) => s.text).join(''));
      } else {
        if (read.kind !== 'text' || read.runs !== null) return refuse('mise en forme d’une cellule');
        row.push(read.segments);
      }
    }
    if (n > 0) data.push(row);
  }
  if (width === 0) return refuse('tableau vide');
  return { kind: 'table', columns, rows: data, element: tbl, ...(langs.some((r) => r.some((l) => l !== undefined)) ? { langs } : {}) };
}

/** Texte montré pour un bloc verrouillé (borné). */
function lockedPreview(e: XmlElement): string {
  const texts: string[] = [];
  let image = false;
  walk(e, (x) => {
    if (x.name === 'w:t') texts.push(innerText(x));
    if (x.name === 'w:delText') return false;
    if (x.name === 'w:drawing' || x.name === 'w:pict' || x.name === 'w:object') image = true;
    return undefined;
  });
  const t = texts.join('').replace(/\s+/g, ' ').trim();
  const shown = t.length > 300 ? `${t.slice(0, 300)}…` : t;
  return shown || (image ? '[image]' : '');
}

/** Lecture du corps de la partie principale. Refus `VALIDATION` si la partie n'est pas un document Word. */
export function readNativeBody(doc: XmlDocument): NativeBody {
  const root = rootElement(doc);
  const body = root.name === 'w:document' ? firstElement(root, 'w:body') : undefined;
  if (!body) throw new PosError('VALIDATION', 'Ce fichier n’a pas le corps d’un document Word.');
  const blocks: NativeBodyBlock[] = [];
  let pending: XmlNode[] = [];
  const tailStart = body.children.findIndex((c) => c.type === 'element' && c.name === 'w:sectPr');
  const content = tailStart < 0 ? body.children : body.children.slice(0, tailStart);
  for (const c of content) {
    if (c.type !== 'element' || TRANSPARENT.has(c.name)) {
      const last = blocks[blocks.length - 1];
      if (last) last.nodes.push(c);
      else pending.push(c);
      continue;
    }
    let parsed: NativeParsed;
    // D-288 (Doc-I) : un bloc qui porte une révision suivie (même dans les propriétés d'une ligne ou d'une cellule) est verrouillé et
    // le dit ; elle n'est jamais acceptée ni rejetée par une réécriture.
    if (hasRevision(c)) parsed = { kind: 'locked', reason: NATIVE_REASONS['w:ins']!, preview: lockedPreview(c) };
    else if (c.name === 'w:p') {
      const r = readNativeParagraph(c);
      parsed = isRefusal(r) ? { kind: 'locked', reason: r.reason, preview: lockedPreview(c) } : r;
    } else if (c.name === 'w:tbl') {
      const r = readNativeTable(c);
      parsed = isRefusal(r) ? { kind: 'locked', reason: `Tableau : ${r.reason}`, preview: lockedPreview(c) } : r;
    } else {
      parsed = { kind: 'locked', reason: c.name === 'w:sdt' ? 'contrôle de contenu' : reasonOf(c.name), preview: lockedPreview(c) };
    }
    blocks.push({ parsed, main: c, nodes: [...pending, c] });
    pending = [];
  }
  const tail = tailStart < 0 ? pending : [...pending, ...body.children.slice(tailStart)];
  return { body, blocks, tail };
}

/** Clé d'écart d'une valeur reliée (même règle que `documents.divergences`). */
export function nativeLinkKey(tag: string): string {
  const p = parseTag(tag);
  if (!p) return tag;
  return p.kind === 'scalar' ? p.slot : p.kind === 'cell' ? valueKey(p.slot, p.rowKey, p.column) : `${p.slot}[]`;
}

const segText = (segments: readonly NativeSegment[]) => segments.map((s) => s.text).join('');
const linksOf = (segments: readonly NativeSegment[]): NativeLink[] => segments.filter((s) => s.tag !== null).map((s) => ({ key: nativeLinkKey(s.tag!), text: s.text, missing: s.marker }));

/** Blocs rendus par `documents.readNative`. */
export function nativeApiBlocks(body: NativeBody): NativeBlock[] {
  return body.blocks.map(({ parsed: b }): NativeBlock => {
    switch (b.kind) {
      case 'title':
      case 'heading':
        return { kind: b.kind, text: segText(b.segments), links: linksOf(b.segments) };
      case 'field':
        return { kind: 'field', label: b.label, text: segText(b.segments), links: linksOf(b.segments) };
      case 'text':
        return { kind: 'text', text: segText(b.segments), links: linksOf(b.segments), spans: b.runs ?? (segText(b.segments) ? [{ kind: 'text', text: segText(b.segments) }] : []) };
      case 'table':
        return { kind: 'table', columns: b.columns, rows: b.rows.map((r) => ({ cells: r.map(segText), links: r.map(linksOf) })) };
      case 'locked':
        return { kind: 'locked', reason: b.reason, preview: b.preview };
    }
  });
}

/**
 * Morceaux d'un bloc modifié, recalés sur ceux de la version de départ : une valeur reliée garde son lien (contrôle `pos:`) tant que
 * le texte fixe qui l'entoure est retrouvé inchangé, dans l'ordre ; sinon le bloc devient un texte fixe (le lien est retiré, jamais
 * deviné). Un marqueur de valeur absente reste marqueur s'il n'a pas été remplacé.
 */
export function alignSegments(previous: readonly NativeSegment[], text: string): NativeSegment[] {
  const literal = (raw: string, t = withoutSignature(raw)): NativeSegment[] => (t ? [{ text: t, tag: null, alias: null, marker: false }] : []);
  if (previous.map((s) => s.text).join('') === text) return previous.map((s) => ({ ...s }));
  if (!previous.some((s) => s.tag !== null)) return literal(text);
  const linked = (s: NativeSegment, t: string): NativeSegment => ({ ...s, ...rereadValue(t) });
  const out: NativeSegment[] = [];
  let pos = 0;
  let pending: NativeSegment[] = [];
  const flush = (end: number): boolean => {
    const gap = text.slice(pos, end);
    if (pending.length === 0) return gap === '';
    if (pending.length === 1) out.push(linked(pending[0]!, gap));
    else if (gap === pending.map((s) => s.text).join('')) out.push(...pending.map((s) => ({ ...s })));
    else return false;
    pending = [];
    return true;
  };
  for (let i = 0; i < previous.length; i++) {
    const s = previous[i]!;
    if (s.tag !== null) {
      pending.push(s);
      continue;
    }
    if (!s.text) continue;
    const at = pending.length === 0 ? (text.startsWith(s.text, pos) ? pos : -1) : i === previous.length - 1 ? (text.endsWith(s.text) && text.length - s.text.length >= pos ? text.length - s.text.length : -1) : text.indexOf(s.text, pos);
    if (at < 0 || !flush(at)) return literal(text);
    out.push({ ...s });
    pos = at + s.text.length;
  }
  if (!flush(text.length)) return literal(text);
  return out;
}

const raw = (xml: string): XmlNode => ({ type: 'raw', raw: xml });

/** Tableau modifié : propriétés et grille gardées ; chaque ligne reprise garde ses propriétés, une ligne nouvelle copie la forme de la dernière. */
function rewriteNativeTable(table: XmlElement, columns: string[], rows: { source: number | null; cells: NativeSegment[][] }[], langs: readonly (NativeLang | undefined)[][] = []): XmlElement {
  const out = cloneNode(table);
  const trs = out.children.filter((c): c is XmlElement => c.type === 'element' && c.name === 'w:tr');
  const header = trs[0]!;
  const model = trs[trs.length - 1]!;
  // Tranche word-langue : chaque cellule garde la langue de la cellule d'origine (une ligne nouvelle, celle de la ligne copiée).
  const fill = (tr: XmlElement, cells: NativeSegment[][], isHeader: boolean): XmlElement => {
    const row = cloneNode(tr);
    const rowLangs = langs[trs.indexOf(tr)] ?? [];
    let i = 0;
    for (const tc of row.children) {
      if (tc.type !== 'element' || tc.name !== 'w:tc') continue;
      const tcPr = firstElement(tc, 'w:tcPr');
      tc.children = [...(tcPr ? [tcPr] : []), raw(nativeCellParagraphXml(cells[i] ?? [], isHeader, rowLangs[i]))];
      i++;
    }
    return row;
  };
  const literal = (t: string): NativeSegment[] => (t ? [{ text: t, tag: null, alias: null, marker: false }] : []);
  const newRows = [fill(header, columns.map(literal), true), ...rows.map((r) => fill(r.source === null ? model : trs[r.source + 1]!, r.cells, false))];
  const firstRow = out.children.indexOf(header);
  out.children = [...out.children.slice(0, firstRow).filter((c) => !(c.type === 'element' && c.name === 'w:tr')), ...newRows];
  return out;
}

/** Refus d'une demande d'enregistrement mal formée (rien n'est écrit). */
const badEdit = (message: string) => new PosError('VALIDATION', `${message} Rien n’a été enregistré : rouvrez le document dans l’éditeur.`);

/**
 * Nouveau corps à partir des blocs envoyés par l'écran et du corps de la version de départ. Un bloc `keep` reprend les nœuds de
 * départ à l'octet ; un bloc modifié est réécrit (ses valeurs reliées recalées par `alignSegments`) ; un bloc nouveau est écrit
 * sans valeur reliée. Chaque bloc verrouillé doit être gardé une fois ; un rang n'est repris qu'une fois.
 */
export function applyNativeEdits(base: NativeBody, edits: readonly NativeEditBlock[]): XmlNode[] {
  const used = new Set<number>();
  const take = (from: number): NativeBodyBlock => {
    const b = base.blocks[from];
    if (!b) throw badEdit('Un bloc renvoie à un passage absent de la version de départ.');
    if (used.has(from)) throw badEdit('Un même passage de la version de départ est repris deux fois.');
    used.add(from);
    return b;
  };
  const replaceMain = (b: NativeBodyBlock, nodes: XmlNode[]) => b.nodes.flatMap((n) => (n === b.main ? nodes : [n]));
  // Tranche word-langue : un paragraphe repris garde sa langue (texte et marque) ; un paragraphe nouveau n'en porte aucune.
  const langFrom = (b: NativeBodyBlock | null): { lang?: NativeLang } => (b && b.parsed.kind !== 'table' && b.parsed.kind !== 'locked' && b.parsed.lang ? { lang: b.parsed.lang } : {});
  const segmentsFrom = (b: NativeBodyBlock): NativeSegment[] => {
    if (b.parsed.kind === 'table') throw badEdit('Un tableau ne devient pas un paragraphe.');
    if (b.parsed.kind === 'locked') throw badEdit('Un passage verrouillé ne se modifie pas dans Project OS.');
    return b.parsed.segments;
  };
  const out: XmlNode[] = [];
  for (const e of edits) {
    if (e.kind === 'keep') {
      out.push(...take(e.from).nodes);
      continue;
    }
    const from = e.from === undefined ? null : take(e.from);
    const emit = (xml: string) => out.push(...(from ? replaceMain(from, [raw(xml)]) : [raw(xml)]));
    switch (e.kind) {
      case 'title':
      case 'heading':
        emit(nativeBlockXml({ kind: e.kind, segments: alignSegments(from ? segmentsFrom(from) : [], e.text), ...langFrom(from) }));
        break;
      case 'field':
        emit(nativeBlockXml({ kind: 'field', label: e.label, segments: alignSegments(from ? segmentsFrom(from) : [], e.text), ...langFrom(from) }));
        break;
      case 'text': {
        const previous = from ? segmentsFrom(from) : [];
        if (e.marks) {
          if (previous.some((s) => s.tag !== null)) throw badEdit('Un paragraphe qui porte une valeur reliée se modifie en texte simple.');
          emit(nativeBlocksFromMarks(e.text).map((b) => nativeBlockXml({ ...b, ...langFrom(from) })).join(''));
        } else emit(nativeBlockXml({ kind: 'text', segments: alignSegments(previous, e.text), ...langFrom(from) }));
        break;
      }
      case 'table': {
        if (e.rows.some((r) => r.cells.length !== e.columns.length)) throw badEdit('Une ligne du tableau n’a pas le nombre de colonnes de son en-tête.');
        if (!from) {
          emit(nativeBlockXml({ kind: 'table', columns: e.columns, rows: e.rows.map((r) => r.cells.map((c) => alignSegments([], c))) }));
          break;
        }
        if (from.parsed.kind !== 'table') throw badEdit('Seul un tableau devient un tableau.');
        const t = from.parsed;
        if (e.columns.length !== t.columns.length) throw badEdit('Le nombre de colonnes d’un tableau ne change pas dans Project OS.');
        const rowsUsed = new Set<number>();
        const rows = e.rows.map((r) => {
          if (r.from === undefined) return { source: null, cells: r.cells.map((c) => alignSegments([], c)) };
          if (!t.rows[r.from] || rowsUsed.has(r.from)) throw badEdit('Une ligne du tableau renvoie à une ligne absente ou déjà reprise.');
          rowsUsed.add(r.from);
          const prev = t.rows[r.from]!;
          return { source: r.from, cells: r.cells.map((c, i) => alignSegments(prev[i] ?? [], c)) };
        });
        out.push(...replaceMain(from, [rewriteNativeTable(t.element, e.columns, rows, t.langs)]));
        break;
      }
    }
  }
  base.blocks.forEach((b, i) => {
    if (b.parsed.kind === 'locked' && !used.has(i)) throw badEdit('Un passage verrouillé (hors de ce que Project OS modifie) doit être gardé.');
  });
  // Un corps compte au moins un paragraphe (exigence de Word).
  if (!out.some((n) => n.type === 'raw' || (n.type === 'element' && (n.name === 'w:p' || n.name === 'w:tbl')))) out.push(raw('<w:p></w:p>'));
  return out;
}

/** Partie principale réécrite : racine, déclarations et propriétés de section gardées ; corps remplacé. */
export function nativeDocumentXml(doc: XmlDocument, base: NativeBody, content: XmlNode[]): string {
  base.body.children = [...content, ...base.tail];
  return serializeXml(doc);
}
