/** WordprocessingML : lecture en blocs et réécriture d'un document pour l'éditeur de Project OS (D-288). Logique pure. */
import { PosError } from '../contracts/errors';
import {
  attr,
  cloneNode,
  decodeXml,
  el,
  elements,
  firstElement,
  innerText,
  parseXml,
  rootElement,
  serializeNode,
  serializeXml,
  walk,
  type XmlDocument,
  type XmlElement,
  type XmlNode,
} from './xml';
import type { NativeBlock, NativeEditBlock, NativeLink } from '../contracts/api/documents';
import { controlsWithMarker, isDashMarker, rereadValue, withoutSignature } from './missing-marker';
import { pageAddress } from './citations';
import { valueKey } from './sources';
import { charterStyleOf } from './charter-styles';
import { nativeBlocksFromMarks, nativeBlockXml, nativeCellParagraphXml, NATIVE_OUTLINE, NATIVE_SPACING, type NativeLang, type NativeRun, type NativeSegment } from './wordml-build';
import { TRANSPARENT } from './wordml-slots';
import { respanned } from './written-marks';
import { parseTag } from './wordml-render';
import { hasRevision } from './wordml-review';
import { RICH_LINK_REFUSAL } from '../domain/rich-text-links';
import type { NativeLevel, NativeRole } from '../contracts/api/documents';
import { NATIVE_LIMITS, type NativeAlign, type NativeTableLook } from '../contracts/api/documents-native';
import { NativeParts } from './wordml-parts';
import { alignedProps, alignOfJc, charteredLook, isPlainJc, jcOfAlign, languageOf, lookAtDepth, markedLook, ownLook, PAGE_BREAK_XML, readStyledParagraph, readUniformParagraph, styledParagraphXml, toggledBox, withLanguage, withResetSizes, type NativeLook, type StyledShape } from './wordml-look';
import { liveBlockXml, readLiveBlock, regroupLive, retagged, type NativeLive } from './wordml-live';
import type { LiveData, LiveResult, LiveSource } from '../contracts/api/documents-live';
import type { LiveSettings } from './wordml-parts';
import { dressTable, headLook, isOwnHead, putRunProp, readTableLook } from './wordml-table';
import { changedImageParagraph, imageParagraphXml, drawingIds, readImageParagraph, type NativeImage } from './wordml-image';

/* ------------------------------------------------------------------ Édition dans Project OS (D-288, tranche Doc-A, ajout) */

/**
 * Lecture en blocs du corps d'un document Word, pour l'éditeur natif : le sous-ensemble écrit par `documentXmlOf` (titre,
 * intertitre, champ « libellé : valeur », paragraphe, tableau à une ligne d'en-tête) avec ses valeurs reliées (`pos:`). Règle
 * « sans perte ou verrouillé » : un bloc n'est modifiable que si sa réécriture par `nativeBlockXml` le rend identique hors du
 * texte saisi ; tout autre contenu (image, style, alignement, liste Word, révision, commentaire, champ calculé, lien, cellule
 * fusionnée, mise en forme partielle…) est un bloc verrouillé, gardé à l'octet, avec son motif. Fonctions pures.
 */
export type NativeParsed =
  /** D-608 : `jc`, alignement écrit sur un paragraphe de la bibliothèque ; `align`, celui qui se voit sur un paragraphe à `look`. */
  /** `look` (D-590) : mise en forme gardée d'un paragraphe hors des formes de la bibliothèque ; `styled` : elle ne se voit pas à l'écran. */
  | { kind: 'title' | 'heading'; segments: NativeSegment[]; lang?: NativeLang; jc?: string; level?: NativeLevel; look?: NativeLook; align?: NativeAlign; styled?: true }
  | { kind: 'field'; label: string; segments: NativeSegment[]; lang?: NativeLang; jc?: string }
  /** `runs` : paragraphe libre mis en forme (aucune valeur reliée) ; `null` : texte sans mise en forme. */
  | { kind: 'text'; segments: NativeSegment[]; runs: NativeRun[] | null; lang?: NativeLang; jc?: string; align?: NativeAlign; role?: NativeRole; depth?: number; list?: string; look?: NativeLook; styled?: true }
  /** `langs` (tranche word-langue) : langue du paragraphe de chaque cellule, ligne d'en-tête comprise (rang 0), si l'une en porte. `looks` (D-590) : de même, mise en forme gardée d'une cellule. */
  | { kind: 'table'; columns: string[]; rows: NativeSegment[][][]; element: XmlElement; langs?: (NativeLang | undefined)[][]; looks?: (NativeLook | undefined)[][]; /** D-754 : aspect que l'éditeur montre et change. */ aspect?: NativeTableLook; /** D-1491 : taille commune à tout le texte d'un tableau réduit pour tenir dans la page. */ size?: TextSize }
  | { kind: 'divider'; page?: true }
  | NativeImage
  | NativeLive
  | { kind: 'locked'; reason: string; preview: string; tied?: string[] };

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
  /** D-590 : styles, listes et liens du document ; reçoit ceux que la réécriture ajoute. */
  parts: NativeParts;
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
const PARTICULAR_LANGUAGE = 'langue notée de façon particulière';
const LANGUAGE_REASONS: ReadonlySet<string> = new Set([MIXED_LANGUAGES, PARTICULAR_LANGUAGE]);
/** Nœuds qu'une réécriture peut laisser sans rien perdre (marques de vérification, cache de saut de page) ; tout autre nœud est lu ou verrouille. */
const NATIVE_DROPPABLE = new Set(['w:proofErr', 'w:lastRenderedPageBreak']);
/** Motif du verrouillage d'une propriété de caractère non réécrite, ou `null`. */
const runPropsRefusal = (rPr: XmlElement): Refusal | null =>
  elements(rPr).some((p) => !RUN_PROPS_ALLOWED.has(p.name))
    ? refuse('mise en forme de caractères (police, couleur, style…)')
    : langOf(rPr) === undefined
      ? refuse(PARTICULAR_LANGUAGE)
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

type NativeParagraph = Exclude<NativeParsed, { kind: 'table' | 'locked' | 'divider' | 'image' | 'live' }>;
const LINKED_FORM = 'mise en forme d’une valeur reliée';
const PARTICULAR_PARAGRAPH = 'mise en forme de paragraphe (style, alignement, retrait, liste…)';
const isCharterTitle = (e: XmlElement): boolean => e.name === 'w:pStyle' && attr(e, 'w:val') === charterStyleOf();

/** Lecture d'un paragraphe : genre, morceaux, passages ; ou motif du verrouillage. Le style de titre de la charte (D-691) ne va qu'à un titre. */
function readNativeParagraph(p: XmlElement): NativeParagraph | Refusal {
  const read = readPlainParagraph(p);
  const pPr = firstElement(p, 'w:pPr');
  if (isRefusal(read) || !pPr) return read;
  if (read.kind !== 'title' && elements(pPr).some(isCharterTitle)) return refuse(PARTICULAR_PARAGRAPH);
  // D-1515 : le niveau de plan ne va qu'au titre et à l'intertitre qui le portent ; absent d'un document d'avant, il est ajouté à la réécriture.
  const outline = elements(pPr, 'w:outlineLvl');
  return outline.every((e) => (read.kind === 'title' || read.kind === 'heading') && sameAttrs(e, { val: NATIVE_OUTLINE[read.kind] })) ? read : refuse(PARTICULAR_PARAGRAPH);
}

function readPlainParagraph(p: XmlElement): NativeParagraph | Refusal {
  let spacing: XmlElement | undefined;
  let markLang: string | null = null;
  let jc: string | undefined;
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
        if (isCharterTitle(x) || x.name === 'w:outlineLvl') continue;
        if (x.name === 'w:spacing') spacing = x;
        else if (x.name === 'w:jc' && isPlainJc(attr(x, 'w:val') ?? '')) jc = attr(x, 'w:val');
        // Propriétés de la marque de paragraphe : l'écrivain n'en écrit aucune, sauf la langue (word-langue) ; une liste vide se perd
        // sans rien perdre.
        else if (x.name === 'w:rPr') {
          const lang = langOf(x);
          if (lang === undefined || elements(x).length > (lang === null ? 0 : 1)) return refuse('mise en forme de la marque de paragraphe');
          markLang = lang;
        } else return refuse(PARTICULAR_PARAGRAPH);
      }
    } else if (c.name === 'w:r') {
      const info = readRun(c);
      if (isRefusal(info)) return info;
      parts.push({ info, control: -1 });
      if (info.text !== '') runLangs.push(info);
    } else if (c.name === 'w:sdt') {
      const pr = firstElement(c, 'w:sdtPr');
      const tagEl = pr ? firstElement(pr, 'w:tag') : undefined;
      const tag = tagEl ? (attr(tagEl, 'w:val') ?? '') : '';
      if (!pr || !parseTag(tag)) return refuse('contrôle de contenu');
      if (elements(pr).some((x) => !['w:rPr', 'w:alias', 'w:tag', 'w:id'].includes(x.name))) return refuse('contrôle de contenu particulier');
      const prRun = firstElement(pr, 'w:rPr');
      const prRefused = prRun ? runPropsRefusal(prRun) : null;
      if (prRefused) return prRefused;
      const aliasEl = firstElement(pr, 'w:alias');
      const idEl = firstElement(pr, 'w:id');
      // Identifiant du contrôle (posé par la génération) : recopié à la réécriture.
      controls.push({ tag, alias: aliasEl ? (attr(aliasEl, 'w:val') ?? '') : null, id: idEl ? (attr(idEl, 'w:val') ?? '') : null, lang: langOf(prRun) ?? null });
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
  const lang: { lang?: NativeLang; jc?: string } = { ...(textLang !== null || markLang !== null ? { lang: { text: textLang, mark: markLang } } : {}), ...(jc === undefined ? {} : { jc }) };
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
  /** Mise en forme d'un morceau, s'il n'en a qu'une au plus. */
  const formOf = (r: RunInfo): NativeRun['kind'] | null => ([r.b, r.i, r.u].filter(Boolean).length > 1 ? null : r.b ? 'strong' : r.i ? 'em' : r.u ? 'u' : 'text');
  const runsIn = (from: readonly ReadPart[]): NativeRun[] | null => {
    const out: NativeRun[] = [];
    for (const x of from) {
      const kind = formOf(x.info);
      if (kind === null) return null;
      const prev = out[out.length - 1];
      if (prev && prev.kind === kind) prev.text += x.info.text;
      else out.push({ kind, text: x.info.text });
    }
    return out;
  };
  /** D-1493 : valeurs reliées mises en forme (une description), avec leurs passages ; `null` : la réécriture en perdrait une. */
  const withForms = (from: ReadPart[]): NativeSegment[] | null => {
    const segments = segmentsOf(from);
    // Un contrôle donne toujours un morceau, dans l'ordre.
    const ranks = [...new Set(from.flatMap((x) => (x.control >= 0 ? [x.control] : [])))];
    for (const [n, s] of segments.filter((x) => x.tag !== null).entries()) {
      const runs = runsIn(visible.filter((x) => x.control === ranks[n]));
      if (runs?.every((r) => r.kind === 'text')) continue;
      if (!runs || s.marker || runs.map((r) => r.text).join('') !== s.text) return null;
      s.spans = runs;
    }
    return segments;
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
  /** Texte fixe sans mise en forme ; une valeur reliée peut avoir la sienne. */
  const usual = (x: ReadPart) => x.control >= 0 || plain(x.info);
  // Champ : libellé en gras terminé par « : », puis la valeur sans mise en forme.
  let k = 0;
  while (k < visible.length && visible[k]!.control < 0 && visible[k]!.info.b && !visible[k]!.info.i && !visible[k]!.info.u) k++;
  const label = visible.slice(0, k).map((x) => x.info.text).join('');
  if (k > 0 && label.endsWith(' : ') && visible.slice(k).every(usual)) {
    const segments = withForms(parts.slice(parts.indexOf(visible[k - 1]!) + 1));
    return segments ? { kind: 'field', label: label.slice(0, -3), segments, ...lang } : refuse(LINKED_FORM);
  }
  if (linked) {
    const segments = visible.every(usual) ? withForms(parts) : null;
    return segments ? { kind: 'text', segments, runs: null, ...lang } : refuse(LINKED_FORM);
  }
  if (all(plain)) return { kind: 'text', segments: segmentsOf(parts), runs: null, ...lang };
  const runs = runsIn(visible);
  if (!runs) return refuse('mise en forme combinée (gras et italique…)');
  return { kind: 'text', segments: segmentsOf(parts), runs, ...lang };
}

const MERGED_CELL = new Set(['w:gridSpan', 'w:vMerge', 'w:hMerge']);

type NativeTable = Extract<NativeParsed, { kind: 'table' }>;
/** Propriétés de taille d'un morceau de texte, avec leur valeur (`w:sz`, et `w:szCs` s'il y est). */
type TextSize = readonly (readonly [name: string, value: string])[];
const SIZES: ReadonlySet<string> = new Set(['w:sz', 'w:szCs']);

const runsOf = (e: XmlElement): XmlElement[] => {
  const found: XmlElement[] = [];
  walk(e, (x) => {
    if (x.name === 'w:r') found.push(x);
  });
  return found;
};

/** Taille que portent tous les morceaux de texte d'un tableau ; `null` si l'un d'eux n'en a pas ou en a une autre. */
function sharedSize(runs: readonly XmlElement[]): TextSize | null {
  const sizeOf = (r: XmlElement): TextSize => elements(firstElement(r, 'w:rPr') ?? r).flatMap((p) => (SIZES.has(p.name) ? [[p.name, attr(p, 'w:val') ?? ''] as const] : []));
  const first = runs[0] ? sizeOf(runs[0]) : [];
  const key = JSON.stringify(first);
  return first.some(([name, value]) => name === 'w:sz' && value !== '') && runs.every((r) => JSON.stringify(sizeOf(r)) === key) ? first : null;
}

/**
 * Tableau lu, ou motif de son verrouillage. D-1491 : la génération réduit d'une même taille tout le texte d'un tableau trop serré (D-1422) ;
 * il se lit alors sans cette taille, gardée à part et remise sur chaque case à la réécriture.
 */
function readNativeTable(tbl: XmlElement, parts: NativeParts): NativeTable | Refusal {
  const read = readTable(tbl, parts);
  const size = isRefusal(read) ? sharedSize(runsOf(tbl)) : null;
  if (!size) return read;
  const usual = cloneNode(tbl);
  for (const r of runsOf(usual)) for (const p of elements(r, 'w:rPr')) p.children = p.children.filter((c) => !(c.type === 'element' && SIZES.has(c.name)));
  const again = readTable(usual, parts);
  return isRefusal(again) ? read : { ...again, element: tbl, size };
}

/** Case réécrite, avec la taille commune à tout le tableau. */
function sized(xml: string, size: TextSize): XmlElement {
  const p = rootElement(parseXml(xml));
  for (const r of runsOf(p)) {
    let props = firstElement(r, 'w:rPr');
    if (!props) r.children.unshift((props = el('w:rPr')));
    for (const [name, value] of size) putRunProp(props, el(name, { 'w:val': value }));
  }
  return p;
}

function readTable(tbl: XmlElement, parts: NativeParts): NativeTable | Refusal {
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
  const looks: (NativeLook | undefined)[][] = [];
  let width = -1;
  for (const [n, tr] of rows.entries()) {
    const cells = cellsOf(tr);
    if (isRefusal(cells)) return cells;
    if (width >= 0 && cells.length !== width) return refuse('lignes de longueurs différentes');
    width = cells.length;
    const row: NativeSegment[][] = [];
    const rowLangs: (NativeLang | undefined)[] = [];
    const rowLooks: (NativeLook | undefined)[] = [];
    langs.push(rowLangs);
    looks.push(rowLooks);
    for (const [cp] of cells) {
      const read = readNativeCell(cp!, n === 0);
      if (isRefusal(read)) {
        // D-590 : cellule mise en forme dans Word, d'une seule façon pour tout son texte.
        const uniform = LANGUAGE_REASONS.has(read.reason) || cp!.children.some((x) => x.type === 'element' && x.name === 'w:sdt') ? read : readUniformParagraph(cp!, parts, reasonOf);
        if (isRefusal(uniform)) return read;
        rowLangs.push(undefined);
        rowLooks.push(uniform.look);
        if (n === 0) columns.push(uniform.text);
        else row.push(uniform.text ? [{ text: uniform.text, tag: null, alias: null, marker: false }] : []);
        continue;
      }
      rowLangs.push(read.lang);
      rowLooks.push(undefined);
      if (n === 0) columns.push(read.segments.map((s) => s.text).join(''));
      else row.push(read.segments);
    }
    if (n > 0) data.push(row);
  }
  if (width === 0) return refuse('tableau vide');
  const aspect = readTableLook(tbl, looks[0]!);
  return { kind: 'table', columns, rows: data, element: tbl, ...(aspect ? { aspect } : {}), ...(langs.some((r) => r.some((l) => l !== undefined)) ? { langs } : {}), ...(looks.some((r) => r.some((l) => l !== undefined)) ? { looks } : {}) };
}

/** Cellule d'un tableau de la bibliothèque : en-tête en gras sans valeur reliée, donnée sans mise en forme. */
function readNativeCell(p: XmlElement, header: boolean): { segments: NativeSegment[]; lang?: NativeLang } | Refusal {
  const read = readNativeParagraph(p);
  if (isRefusal(read)) return read;
  if (read.jc !== undefined) return refuse('mise en forme d’une cellule');
  if (header) {
    if (read.kind !== 'text' || read.segments.some((s) => s.tag !== null) || (read.runs !== null && read.runs.some((r) => r.kind !== 'strong'))) return refuse('ligne d’en-tête particulière');
    if (read.runs === null && read.segments.some((s) => s.text !== '')) return refuse('ligne d’en-tête particulière');
  } else if (read.kind !== 'text' || read.runs !== null) return refuse('mise en forme d’une cellule');
  return read;
}

/** D-590 : paragraphe hors des formes de la bibliothèque, lu avec sa mise en forme ; le motif d'origine si elle ne peut pas être gardée. */
function readStyled(p: XmlElement, parts: NativeParts): NativeParsed | Refusal {
  const read = readStyledParagraph(p, parts, reasonOf);
  if (isRefusal(read)) return read;
  const { shape, runs, look } = read;
  const aligned = read.align ? { align: read.align } : {};
  const styled = read.styled ? ({ styled: true } as const) : {};
  const text = runs.map((r) => r.text).join('');
  const segments: NativeSegment[] = text ? [{ text, tag: null, alias: null, marker: false }] : [];
  if (shape.kind === 'divider') return shape;
  if (shape.kind !== 'text') return { ...shape, segments, look, ...aligned, ...styled };
  return { ...shape, segments, runs, look, ...aligned, ...styled };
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

/**
 * Texte d'un passage verrouillé, une tabulation devant chaque cellule. `sheet` : une ligne de tableau reste sur une ligne, et une cellule
 * fusionnée compte pour toutes ses colonnes, comme l'attend un tableur. La lecture s'arrête passé `max` signes.
 */
function lockedLines(b: Pick<NativeBodyBlock, 'nodes'>, sheet: boolean, max = Infinity): { text: string; image: boolean } {
  const out: string[] = [];
  let length = 0;
  let image = false;
  const put = (t: string) => {
    if (t) out.push(t);
    length += t.length;
  };
  const visit = (x: XmlElement, cell: boolean) => {
    // Une zone de texte est écrite deux fois dans le fichier : `mc:Fallback` est la copie destinée aux anciens Word.
    if (length > max || x.name === 'w:delText' || x.name === 'w:pPr' || x.name === 'mc:Fallback') return;
    const line = sheet && cell ? ' ' : '\n';
    if (x.name === 'w:t') return put(innerText(x));
    if (x.name === 'w:tr' || x.name === 'w:br' || x.name === 'w:cr' || (x.name === 'w:p' && out[out.length - 1] !== '\t')) put(line);
    else if (x.name === 'w:tc') put(sheet && cell ? ' ' : '\t');
    else if (x.name === 'w:tab') put(' ');
    else if (x.name === 'w:noBreakHyphen') put('\u2011');
    else if (x.name === 'w:drawing' || x.name === 'w:pict' || x.name === 'w:object') image = true;
    for (const c of x.children) if (c.type === 'element') visit(c, cell || x.name === 'w:tc');
    if (x.name !== 'w:tc' || !sheet || cell) return;
    const props = firstElement(x, 'w:tcPr');
    const span = props && firstElement(props, 'w:gridSpan');
    if (span) put('\t'.repeat(Math.min(NATIVE_LIMITS.columns, Math.max(1, Number(attr(span, 'w:val')) || 1)) - 1));
  };
  for (const n of b.nodes) if (n.type === 'element') visit(n, false);
  return { text: out.join(''), image };
}

/** Texte entier d'un bloc verrouillé, pour un format ouvert (D-593) : une ligne par paragraphe ou par ligne de tableau. */
export function lockedFullText(b: Pick<NativeBodyBlock, 'nodes'>): string {
  const { text, image } = lockedLines(b, false);
  const lines = text.split('\n').map((l) => l.replace(/^\t/, '').split('\t').map((c) => c.trim()).join(' ; ')).filter(Boolean);
  return lines.join('\n') || (image ? '[image]' : '');
}

/** Écrit dans le texte même, pour être lu là où il est collé. */
const LOCKED_REST = '\n[La suite de ce passage est dans le document d’origine.]';
/** Texte d'un bloc verrouillé pour la copie (`full` du contrat) : cellules séparées par une tabulation. */
function lockedCopyText(b: Pick<NativeBodyBlock, 'nodes'>): string {
  const max = NATIVE_LIMITS.lockedText;
  const { text } = lockedLines(b, true, max);
  const lines = text.slice(0, max).split('\n').map((l) => (l.startsWith('\t') ? l.slice(1).split('\t').map((c) => c.replace(/\s+/g, ' ').trim()).join('\t') : l.trim()));
  return lines.filter((l) => l.trim()).join('\n') + (text.length > max ? LOCKED_REST : '');
}

/** Lecture du corps de la partie principale. Refus `VALIDATION` si la partie n'est pas un document Word. `parts` (D-590) : styles, listes et liens. */
export function readNativeBody(doc: XmlDocument, parts: NativeParts = new NativeParts()): NativeBody {
  const root = rootElement(doc);
  const body = root.name === 'w:document' ? firstElement(root, 'w:body') : undefined;
  if (!body) throw new PosError('VALIDATION', 'Ce fichier n’a pas le corps d’un document Word.');
  const blocks: NativeBodyBlock[] = [];
  let pending: XmlNode[] = [];
  const tailStart = body.children.findIndex((c) => c.type === 'element' && c.name === 'w:sectPr');
  const content = regroupLive(tailStart < 0 ? body.children : body.children.slice(0, tailStart));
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
      let r: NativeParsed | Refusal = readNativeParagraph(c);
      // Une langue que la forme simple ne sait pas garder ne l'est pas davantage ici : le motif reste dit.
      if (isRefusal(r) && !LANGUAGE_REASONS.has(r.reason)) r = readImageParagraph(c, parts) ?? readStyled(c, parts);
      parsed = isRefusal(r) ? { kind: 'locked', reason: r.reason, preview: lockedPreview(c) } : r;
    } else if (c.name === 'w:tbl') {
      const r = readNativeTable(c, parts);
      parsed = isRefusal(r) ? { kind: 'locked', reason: `Tableau : ${r.reason}`, preview: lockedPreview(c) } : r;
    } else {
      // Un repère à cheval sur le bord du bloc se casserait à la mise à jour : le bloc reste alors verrouillé.
      const live = c.name === 'w:sdt' && rangesOut([c], true).size === 0 ? readLiveBlock(c, parts) : null;
      parsed = live ?? { kind: 'locked', reason: c.name === 'w:sdt' ? 'contrôle de contenu' : reasonOf(c.name), preview: lockedPreview(c) };
    }
    blocks.push({ parsed, main: c, nodes: [...pending, c] });
    pending = [];
  }
  // Repère partagé par deux blocs, ou champ qui court sur plusieurs : ces blocs gardent leur ordre entre eux.
  const shared = new Map<string, NativeBodyBlock[]>();
  for (const b of blocks) if (b.parsed.kind === 'locked') for (const key of rangesOut([b.main], true)) shared.set(key, [...(shared.get(key) ?? []), b]);
  for (const [key, list] of shared) if (list.length > 1) for (const b of list) if (b.parsed.kind === 'locked') b.parsed.tied = [...(b.parsed.tied ?? []), key];
  const tail = tailStart < 0 ? pending : [...pending, ...body.children.slice(tailStart)];
  return { body, blocks, tail, parts };
}

/**
 * Repères qui s'ouvrent à un endroit et se ferment à un autre (champ calculé, signet, commentaire, zone de permission) : ceux dont la
 * fin vient avant le début, et avec `open` ceux qui restent ouverts. Word dit endommagé un fichier où une fin passe devant son début.
 */
const RANGE = /^w:(bookmark|commentRange|perm|moveFromRange|moveToRange)(Start|End)$/;
const rangeHalf = (e: XmlElement): { start: boolean; id: string; other: string } | null => {
  const m = RANGE.exec(e.name);
  const id = (half: string) => `${m![1]}${half} ${attr(e, 'w:id') ?? ''}`;
  return m && { start: m[2] === 'Start', id: id(m[2]!), other: id(m[2] === 'Start' ? 'End' : 'Start') };
};
function rangesOut(nodes: readonly XmlNode[], open = false): Set<string> {
  const opened = new Map<string, number>();
  const out = new Set<string>();
  const step = (key: string, by: number) => {
    const n = (opened.get(key) ?? 0) + by;
    if (n < 0) out.add(key);
    opened.set(key, Math.max(0, n));
  };
  // Un nœud écrit par Project OS (`raw`) ne porte que des repères ouverts et fermés dans le même paragraphe.
  for (const n of nodes) {
    if (n.type !== 'element') continue;
    walk({ type: 'element', name: '', attrs: [], children: [n] }, (e) => {
      const m = RANGE.exec(e.name);
      if (m) step(`${m[1]} ${attr(e, 'w:id') ?? ''}`, m[2] === 'Start' ? 1 : -1);
      else if (e.name === 'w:fldChar') {
        const type = attr(e, 'w:fldCharType');
        if (type === 'begin' || type === 'end') step('field', type === 'begin' ? 1 : -1);
      }
    });
  }
  if (open) for (const [key, n] of opened) if (n > 0) out.add(key);
  return out;
}

/** Clé d'écart d'une valeur reliée (même règle que `documents.divergences`). */
export function nativeLinkKey(tag: string): string {
  const p = parseTag(tag);
  if (!p) return tag;
  return p.kind === 'scalar' ? p.slot : p.kind === 'cell' ? valueKey(p.slot, p.rowKey, p.column) : `${p.slot}[]`;
}

const segText = (segments: readonly NativeSegment[]) => segments.map((s) => s.text).join('');
function linksOf(segments: readonly NativeSegment[]): NativeLink[] {
  const whole = segText(segments);
  const out: NativeLink[] = [];
  let start = 0;
  let after = 0;
  for (const s of segments) {
    if (s.tag !== null) {
      // Le même texte, écrit à la main, peut précéder la valeur : sa place est alors dite.
      out.push({ key: nativeLinkKey(s.tag), text: s.text, missing: s.marker && !isDashMarker(s.text), ...(whole.indexOf(s.text, after) === start ? {} : { at: start }), ...(s.spans ? { spans: s.spans } : {}) });
      after = start + s.text.length;
    }
    start += s.text.length;
  }
  return out;
}

/** Blocs rendus par `documents.readNative`. `projectId` : projet du document, sans lequel aucun bloc du projet ne se met à jour. */
export function nativeApiBlocks(body: NativeBody, projectId: string | null = null): NativeBlock[] {
  const aligned = (b: Extract<NativeParsed, { kind: 'title' | 'heading' | 'text' }>): { align?: NativeAlign } => {
    const align = b.look ? b.align : alignOfJc(b.jc ?? body.parts.defaultJc);
    return align ? { align } : {};
  };
  return body.blocks.map((block): NativeBlock => {
    const { parsed: b } = block;
    switch (b.kind) {
      case 'title':
      case 'heading':
        return { kind: b.kind, text: segText(b.segments), links: linksOf(b.segments), ...(b.level ? { level: b.level } : {}), ...aligned(b), ...(b.styled ? { styled: true } : {}) };
      case 'field':
        return { kind: 'field', label: b.label, text: segText(b.segments), links: linksOf(b.segments) };
      case 'text':
        return { kind: 'text', text: segText(b.segments), links: linksOf(b.segments), spans: b.runs ?? (segText(b.segments) ? [{ kind: 'text', text: segText(b.segments) }] : []), ...(b.role ? { role: b.role } : {}), ...(b.depth ? { depth: b.depth } : {}), ...(b.list ? { list: b.list } : {}), ...aligned(b), ...(b.styled ? { styled: true } : {}) };
      case 'table':
        return { kind: 'table', columns: b.columns, rows: b.rows.map((r) => ({ cells: r.map(segText), links: r.map(linksOf) })), ...(b.aspect ? { look: b.aspect } : {}), ...(b.looks?.some((r, n) => r.some((l) => l && !(n === 0 && isOwnHead(l)))) ? { styled: true } : {}) };
      case 'divider':
        return { kind: 'divider', ...(b.page ? { page: true } : {}) };
      case 'image':
        return b;
      case 'live':
        return { kind: 'live', source: b.source, data: b.data, ...(b.source && b.projectId !== projectId ? { elsewhere: true } : {}) };
      case 'locked': {
        const full = lockedCopyText(block);
        return { kind: 'locked', reason: b.reason, preview: b.preview, ...(b.tied ? { tied: b.tied } : {}), ...(full && full !== b.preview ? { full } : {}) };
      }
    }
  });
}

/**
 * Morceaux d'un bloc modifié, recalés sur ceux de la version de départ : une valeur reliée garde son lien (contrôle `pos:`) tant que
 * le texte fixe qui l'entoure est retrouvé inchangé, dans l'ordre ; sinon le bloc devient un texte fixe (le lien est retiré, jamais
 * deviné). Un marqueur de valeur absente reste marqueur s'il n'a pas été remplacé. Une valeur devenue celle de la donnée (« Mettre à jour
 * depuis les données ») en prend aussi la mise en forme (`data`, D-1493) ; sinon, ce qui n'a pas changé garde la sienne.
 */
export function alignSegments(previous: readonly NativeSegment[], text: string, data: LinkedData | null = null): NativeSegment[] {
  const literal = (raw: string, t = withoutSignature(raw)): NativeSegment[] => (t ? [{ text: t, tag: null, alias: null, marker: false }] : []);
  if (previous.map((s) => s.text).join('') === text) return previous.map((s) => ({ ...s }));
  if (!previous.some((s) => s.tag !== null)) return literal(text);
  const linked = ({ spans, ...s }: NativeSegment, t: string): NativeSegment => {
    const value = rereadValue(t);
    if (value.marker || value.text === '') return { ...s, ...value };
    const now = value.text === s.text ? undefined : data?.(nativeLinkKey(s.tag!));
    if (now?.text === value.text) return { ...s, ...value, ...(now.spans ? { spans: [...now.spans] } : {}) };
    return { ...s, ...value, ...(spans ? { spans: respanned(spans, value.text, (text): NativeRun => ({ kind: 'text', text })) } : {}) };
  };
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

/** Total des largeurs de la grille réparti sur ses colonnes : les colonnes gardées restent en proportion. */
function rewriteGrid(table: XmlElement, columnsFrom: readonly (number | null)[]): number[] {
  const grid = firstElement(table, 'w:tblGrid');
  const before = grid ? elements(grid, 'w:gridCol').map((c) => Number(attr(c, 'w:w')) || 0) : [];
  const total = before.reduce((a, b) => a + b, 0) || 9000;
  const wanted = columnsFrom.map((f) => (f === null ? 0 : (before[f] ?? 0)) || total / Math.max(1, before.length));
  const sum = wanted.reduce((a, b) => a + b, 0);
  const widths = wanted.map((w) => Math.floor((w * total) / sum));
  if (grid) grid.children = widths.map((w): XmlElement => ({ type: 'element', name: 'w:gridCol', attrs: [{ name: 'w:w', raw: String(w) }], children: [] }));
  return widths;
}

/**
 * Tableau modifié : propriétés gardées ; chaque ligne reprise garde ses propriétés, une ligne nouvelle copie la forme de la dernière.
 * D-590 : une colonne nouvelle copie la forme de sa voisine ; la grille n'est réécrite que si les colonnes changent.
 */
function rewriteNativeTable(t: NativeTable, columns: string[], rows: { source: number | null; cells: NativeSegment[][] }[], columnsFrom: readonly (number | null)[] | null, parts: NativeParts, wanted: NativeTableLook | undefined): XmlElement {
  const out = cloneNode(t.element);
  const trs = out.children.filter((c): c is XmlElement => c.type === 'element' && c.name === 'w:tr');
  const header = trs[0]!;
  const model = trs[trs.length - 1]!;
  const widths = columnsFrom ? rewriteGrid(out, columnsFrom) : null;
  /** Colonne dont une cellule prend la forme : la sienne, sinon la plus proche avant elle, sinon la première. */
  const shapeColumn = (i: number): number => {
    if (!columnsFrom) return i;
    for (let k = i; k >= 0; k--) if (columnsFrom[k] !== null) return columnsFrom[k]!;
    return 0;
  };
  // Tranche word-langue : chaque cellule garde la langue de la cellule d'origine (une ligne nouvelle, celle de la ligne copiée).
  const fill = (tr: XmlElement, cells: NativeSegment[][], isHeader: boolean, copied = false): XmlElement => {
    const row = cloneNode(tr);
    const at = trs.indexOf(tr);
    // Une ligne ajoutée sous un tableau réduit à son en-tête ne revient pas en haut de chaque page.
    if (!isHeader && at === 0) for (const p of elements(row, 'w:trPr')) p.children = p.children.filter((c) => !(c.type === 'element' && c.name === 'w:tblHeader'));
    const tcs = elements(row, 'w:tc');
    const written = columns.map((_, i): XmlElement => {
      const source = shapeColumn(i);
      const tcPr = cloneNode(tcs[source]!).children.find((c): c is XmlElement => c.type === 'element' && c.name === 'w:tcPr');
      const tcW = tcPr && firstElement(tcPr, 'w:tcW');
      if (widths && tcW) tcW.attrs = [{ name: 'w:w', raw: String(widths[i]) }, { name: 'w:type', raw: 'dxa' }];
      // Une ligne ajoutée sous un tableau réduit à son en-tête n'en prend pas le fond.
      if (tcPr && !isHeader && at === 0) tcPr.children = tcPr.children.filter((c) => !(c.type === 'element' && c.name === 'w:shd'));
      const look = isHeader && wanted ? headLook(t.looks?.[at]?.[source], t.aspect ?? {}, wanted) : t.looks?.[at]?.[source];
      // Une ligne ajoutée sous un tableau réduit à son en-tête ne prend pas le gras de l'en-tête.
      const shown = look && (at > 0 || isHeader) ? look : undefined;
      // Une ligne ou une colonne ajoutée ne répète pas les signets de celle dont elle prend la forme.
      const added = columnsFrom?.[i] === null || copied;
      const own = shown && added ? { ...shown, lead: '', trail: '' } : shown;
      const text = cells[i] ?? [];
      const xml = own ? styledParagraphXml([{ kind: 'text', text: segText(text) }], own, parts) : nativeCellParagraphXml(text, isHeader, t.langs?.[at]?.[source]);
      return { type: 'element', name: 'w:tc', attrs: tcs[source]!.attrs, children: [...(tcPr ? [tcPr] : []), t.size ? sized(xml, t.size) : raw(xml)] };
    });
    const first = row.children.indexOf(tcs[0]!);
    row.children = [...row.children.slice(0, first), ...written, ...row.children.slice(first).filter((c) => !(c.type === 'element' && c.name === 'w:tc'))];
    return row;
  };
  const literal = (text: string): NativeSegment[] => (text ? [{ text, tag: null, alias: null, marker: false }] : []);
  const newRows = [fill(header, columns.map(literal), true), ...rows.map((r) => fill(r.source === null ? model : trs[r.source + 1]!, r.cells, false, r.source === null))];
  const firstRow = out.children.indexOf(header);
  out.children = [...out.children.slice(0, firstRow).filter((c) => !(c.type === 'element' && c.name === 'w:tr')), ...newRows];
  // Colonnes ajoutées, retirées ou déplacées : leurs parts viennent d'être recalculées, seules celles que la personne demande s'écrivent.
  if (wanted) dressTable(out, { ...t.aspect, ...(columnsFrom ? { widths: readTableLook(out, [])?.widths ?? [] } : {}) }, { ...wanted, ...(columnsFrom && !wanted.widths ? { widths: readTableLook(out, [])?.widths ?? [] } : {}) });
  return out;
}

/** Refus d'une demande d'enregistrement mal formée (rien n'est écrit). */
const badEdit = (message: string) => new PosError('VALIDATION', `${message} Rien n’a été enregistré : rouvrez le document dans l’éditeur.`);

/** Rôle demandé d'un paragraphe : retrait compris, là où il a un sens. */
const roleShape = (e: { role?: NativeRole | undefined; depth?: number | undefined }): Extract<StyledShape, { kind: 'text' }> => ({
  kind: 'text',
  ...(e.role ? { role: e.role } : {}),
  ...(e.depth && e.role && LIST_ROLES.has(e.role) ? { depth: e.depth } : {}),
});
const LIST_ROLES: ReadonlySet<NativeRole> = new Set(['bullet', 'number', 'todo', 'done']);
/** Une case cochée et une case à cocher ont la même mise en forme. */
const formOf = (role: NativeRole | undefined) => (role === 'done' ? 'todo' : role);

/** « Note : » en gras puis du texte se relirait comme un champ, au libellé figé : le blanc final du passage en gras passe hors du gras. */
function notAField(runs: readonly NativeRun[]): readonly NativeRun[] {
  const [first, ...rest] = runs;
  if (first?.kind !== 'strong' || first.plus?.length || !first.text.endsWith(' : ')) return runs;
  const next = rest[0];
  const head = { ...first, text: first.text.slice(0, -1) };
  return next?.kind === 'text' ? [head, { ...next, text: ` ${next.text}` }, ...rest.slice(1)] : [head, { kind: 'text', text: ' ' }, ...rest];
}

/** Passages reçus de l'écran : adresse d'un lien rejugée, texte d'un lien sur une ligne. */
function safeRuns(spans: readonly NativeRun[]): NativeRun[] {
  return spans.map((s) => {
    if (s.kind !== 'link') return s;
    const href = pageAddress(s.href ?? '');
    if (!href) throw badEdit(`Un lien n’a pas une adresse permise. ${RICH_LINK_REFUSAL}`);
    return { ...s, href, text: s.text.replace(/\n/g, ' ') };
  });
}

/**
 * Nouveau corps à partir des blocs envoyés par l'écran et du corps de la version de départ. Un bloc `keep` reprend les nœuds de
 * départ à l'octet ; un bloc modifié est réécrit (ses valeurs reliées recalées par `alignSegments`) ; un bloc nouveau est écrit
 * sans valeur reliée. Chaque bloc verrouillé doit être gardé une fois ; un rang n'est repris qu'une fois.
 *
 * D-590 : un bloc réécrit garde sa mise en forme (`NativeLook`) tant qu'il ne change pas de genre ; un bloc nouveau prend celle du
 * bloc cité par `like`, sinon celle de Project OS. Les listes et liens nouveaux sont demandés à `base.parts`, dont l'appelant range
 * les changements dans le paquet (`parts.changes()`).
 */
/** Données du projet au moment d'écrire la page (D-717). `newId` : repère d'un bloc nouveau, unique d'un document à l'autre. */
export interface LiveWrite {
  projectId: string;
  newId: () => string;
  data: (source: LiveSource) => LiveResult;
}

/** Ce que la donnée d'une valeur reliée écrirait aujourd'hui ; appelé seulement pour une valeur changée. */
export type LinkedData = (key: string) => { text: string | null; spans?: readonly NativeRun[] } | undefined;

export function applyNativeEdits(base: NativeBody, edits: readonly NativeEditBlock[], live: LiveWrite | null = null, data: LinkedData | null = null): XmlNode[] {
  const { parts } = base;
  const used = new Set<number>();
  const take = (from: number): NativeBodyBlock => {
    const b = base.blocks[from];
    if (!b) throw badEdit('Un bloc renvoie à un passage absent de la version de départ.');
    if (used.has(from)) throw badEdit('Un même passage de la version de départ est repris deux fois.');
    used.add(from);
    return b;
  };
  // Un bloc supprimé laisse à leur place les repères posés autour de lui : ils appartiennent souvent au titre suivant.
  const kept = new Set(edits.flatMap((e) => ('from' in e && e.from !== undefined ? [e.from] : [])));
  const orphans = (from: number): XmlNode[] => {
    const left: XmlNode[] = [];
    for (let i = from; i < base.blocks.length && !kept.has(i); i++) left.push(...base.blocks[i]!.nodes.filter((n) => n.type === 'element' && RANGE.test(n.name)));
    return left;
  };
  const withOrphans = (from: number, nodes: XmlNode[]): XmlNode[] => [...nodes, ...orphans(from + 1)];
  const replaceMain = (b: NativeBodyBlock, nodes: XmlNode[]) => withOrphans(base.blocks.indexOf(b), b.nodes.flatMap((n) => (n === b.main ? nodes : [n])));
  // Tranche word-langue : un paragraphe repris garde sa langue (texte et marque) ; un paragraphe nouveau n'en porte aucune.
  const langFrom = (b: NativeBodyBlock | null): { lang?: NativeLang } => {
    if (!b || !('segments' in b.parsed)) return {};
    if (b.parsed.lang) return { lang: b.parsed.lang };
    const lang = 'look' in b.parsed && b.parsed.look ? languageOf(b.parsed.look) : null;
    return lang ? { lang: { text: lang, mark: null } } : {};
  };
  const segmentsFrom = (b: NativeBodyBlock): NativeSegment[] => {
    if (b.parsed.kind === 'table') throw badEdit('Un tableau ne devient pas un paragraphe.');
    if (b.parsed.kind === 'locked') throw badEdit('Un passage verrouillé ne se modifie pas dans Project OS.');
    return b.parsed.kind === 'divider' || b.parsed.kind === 'image' || b.parsed.kind === 'live' ? [] : b.parsed.segments;
  };
  /** Liste numérotée en cours : ses éléments voisins, même ajoutés, se suivent ; tout autre bloc l'interrompt. */
  let numbering: string | null = null;
  const listOf = (shape: StyledShape): string => {
    if (shape.kind !== 'text' || (shape.role !== 'bullet' && shape.role !== 'number')) return '';
    return shape.role === 'bullet' ? parts.bullets() : (numbering ??= parts.numbers());
  };
  /** D-608 : alignement voulu d'un paragraphe de la bibliothèque ; celui du fichier est gardé tel quel s'il ne change pas. */
  const jcFrom = (b: NativeBodyBlock | null, want: NativeAlign | undefined): { jc?: string } => {
    const own = b && 'jc' in b.parsed ? b.parsed.jc : undefined;
    const usual = alignOfJc(parts.defaultJc);
    if (want === (own === undefined ? usual : alignOfJc(own)) || (!b && !want)) return own === undefined ? {} : { jc: own };
    return want === usual ? {} : { jc: jcOfAlign(want) };
  };
  let nextDrawing: (() => number) | null = null;
  /** Paragraphe écrit avec la mise en forme de `source` si le genre est le même, sinon avec celle de Project OS. */
  const styledXml = (shape: StyledShape, runs: readonly NativeRun[], from: NativeBodyBlock | null, like: number | undefined, align: NativeAlign | undefined): string => {
    /** Un paragraphe nouveau sans alignement demandé suit les réglages du fichier. */
    const placed = (bare: NativeLook): NativeLook => {
      const look = charteredLook(shape, bare, parts);
      return from || like !== undefined || align ? { ...look, pPr: alignedProps(look.pPr, align, parts) } : look;
    };
    const source = from ?? (like === undefined ? null : (base.blocks[like] ?? null));
    const p = source?.parsed;
    if (p && (p.kind === 'title' || p.kind === 'heading' || p.kind === 'text') && p.look && p.kind === shape.kind) {
      const same = shape.kind === 'text' ? p.kind === 'text' && formOf(p.role) === formOf(shape.role) : shape.kind === 'title' || (p.kind === 'heading' && p.level === shape.level);
      if (same) {
        const { box: own, ...rest } = from && p.kind === 'text' && p.runs ? withResetSizes(p.look, p.runs, runs) : p.look;
        const depth = shape.kind === 'text' ? (shape.depth ?? 0) : 0;
        const moved = shape.kind === 'text' && p.kind === 'text' && (p.depth ?? 0) !== depth;
        const listed = LISTED.has(formOf(shape.kind === 'text' ? shape.role : undefined));
        const shifted = moved && listed ? lookAtDepth(rest, depth, parts) : null;
        const canonical = ownLook(shape, moved && listed && !shifted ? listOf(shape) : '');
        const box = shape.kind === 'text' && p.kind === 'text' && p.role === shape.role ? own : ((own && shape.kind === 'text' && toggledBox(own, shape.role === 'done')) ?? canonical.box);
        const look: NativeLook = { ...(shifted ?? (moved ? { ...rest, pPr: canonical.pPr } : rest)), ...(box ? { box } : {}) };
        // Signets et case de départ appartiennent au bloc repris, jamais à un bloc qui prend seulement sa mise en forme.
        const kept = from ? look : { ...look, lead: '', trail: '', ...(canonical.box ? { box: canonical.box } : {}) };
        if (shape.kind === 'text' && shape.role === 'number' && p.kind === 'text' && p.list && (!moved || shifted)) numbering = p.list;
        return styledParagraphXml(shape.kind === 'text' ? notAField(runs) : runs, shape.kind === 'text' && runs.length === 0 ? markedLook(placed(kept)) : placed(kept), parts);
      }
    }
    const marks = p && from && 'look' in p && p.look ? { lead: p.look.lead, trail: p.look.trail } : {};
    return styledParagraphXml(shape.kind === 'text' ? notAField(runs) : runs, placed({ ...withLanguage(ownLook(shape, listOf(shape)), langFrom(from).lang?.text ?? null, langFrom(from).lang?.mark ?? null), ...marks }), parts);
  };
  /** Réglages des blocs du projet que la page porte encore. */
  const settings = new Map<string, LiveSettings>();
  const drawing = () => (nextDrawing ??= drawingIds(base.body.children))();
  /** Repère libre : une copie faite dans Word porte celui de l'original, et leurs réglages se confondraient. */
  const freeId = (id: string): string => (settings.has(id) ? freeId(`${id}b`) : id);
  const liveNode = (wanted: string, source: LiveSource, projectId: string, data: LiveData): XmlNode => {
    const id = freeId(wanted);
    settings.set(id, { projectId, source: JSON.stringify(source) });
    return raw(liveBlockXml(id, data, parts, drawing));
  };
  /** Bloc du projet gardé avec ses données. */
  const keptLive = (b: NativeBodyBlock, { id: own, source, projectId }: NativeLive): XmlNode[] => {
    const id = freeId(own);
    if (source) settings.set(id, { projectId: projectId!, source: JSON.stringify(source) });
    return id === own ? withOrphans(base.blocks.indexOf(b), b.nodes) : replaceMain(b, [retagged(b.main as XmlElement, id)]);
  };
  const out: XmlNode[] = orphans(0);
  /** Tableau réécrit : celui du fichier dont il tient la place. */
  const rewritten = new Map<XmlNode, XmlNode>();
  for (const e of edits) {
    const listed = e.kind === 'keep' ? base.blocks[e.from]?.parsed : e.kind === 'text' ? e : null;
    if (!(listed && 'role' in listed && listed.role && LIST_ROLES.has(listed.role))) numbering = null;
    if (e.kind === 'keep') {
      if (listed && 'list' in listed && listed.list) numbering = listed.list;
      const b = take(e.from);
      const { parsed } = b;
      // D-717 : un bloc du projet gardé prend les données du moment ; il garde les siennes si elles ne se lisent pas.
      const now = parsed.kind === 'live' && parsed.source && live && parsed.projectId === live.projectId ? live.data(parsed.source) : null;
      if (parsed.kind === 'live' && now && 'data' in now) out.push(...replaceMain(b, [liveNode(parsed.id, parsed.source!, live!.projectId, now.data)]));
      else if (parsed.kind === 'live') out.push(...keptLive(b, parsed));
      else out.push(...withOrphans(e.from, b.nodes));
      continue;
    }
    if (e.kind === 'divider') {
      out.push(raw(e.page ? PAGE_BREAK_XML : styledParagraphXml([], ownLook({ kind: 'divider' }), parts)));
      continue;
    }
    const from = e.from === undefined ? null : take(e.from);
    const emit = (xml: string) => out.push(...(from ? replaceMain(from, [raw(xml)]) : [raw(xml)]));
    const lookAt = (b: NativeBodyBlock | null | undefined) => (b && 'look' in b.parsed ? b.parsed.look : undefined);
    const look = lookAt(from) ?? ('like' in e && e.like !== undefined && !from ? lookAt(base.blocks[e.like]) : undefined);
    const literal = (text: string): NativeRun[] => [{ kind: 'text', text }];
    switch (e.kind) {
      case 'title':
      case 'heading': {
        const previous = from ? segmentsFrom(from) : [];
        const segments = alignSegments(previous, e.text, data);
        const linked = segments.some((s) => s.tag !== null);
        if (!linked && (e.level || look || (parts.chartered && e.kind === 'heading'))) emit(styledXml(e.kind === 'title' ? { kind: 'title' } : { kind: 'heading', level: e.level ?? 1 }, literal(segText(segments)), from, e.like, e.align));
        else emit(nativeBlockXml({ kind: e.kind, segments, ...langFrom(from), ...jcFrom(from, e.align), ...(e.kind === 'title' && parts.chartered ? { style: charterStyleOf() } : {}) }));
        break;
      }
      case 'field':
        emit(nativeBlockXml({ kind: 'field', label: e.label, segments: alignSegments(from ? segmentsFrom(from) : [], e.text, data), ...langFrom(from), ...(from && 'jc' in from.parsed && from.parsed.jc ? { jc: from.parsed.jc } : {}) }));
        break;
      case 'text': {
        const previous = from ? segmentsFrom(from) : [];
        const linked = previous.some((s) => s.tag !== null);
        if (linked && (e.marks || e.spans || e.role)) throw badEdit('Un paragraphe qui porte une valeur reliée se modifie en texte simple.');
        if (e.spans || e.role || (look && !e.marks)) emit(styledXml(roleShape(e), safeRuns(e.spans ?? literal(e.text)), from, e.like, e.align));
        else if (e.marks) emit(nativeBlocksFromMarks(e.text).map((b) => (look && b.kind === 'rich' ? styledXml({ kind: 'text' }, b.runs, from, e.like, e.align) : nativeBlockXml({ ...b, ...langFrom(from), ...jcFrom(from, e.align) }))).join(''));
        else emit(nativeBlockXml({ kind: 'text', segments: alignSegments(previous, e.text, data), ...langFrom(from), ...jcFrom(from, e.align) }));
        break;
      }
      case 'image': {
        if (from && from.parsed.kind !== 'image') throw badEdit('Une image ne prend la place que d’une image.');
        if (from?.parsed.kind === 'image' && from.parsed.picture === e.picture) {
          out.push(...replaceMain(from, [changedImageParagraph(from.main as XmlElement, from.parsed, e, parts)]));
          break;
        }
        const relation = parts.pictureId(e.picture);
        if (!relation) throw badEdit('Une image de la page n’a pas été reçue.');
        emit(imageParagraphXml(e, relation, drawing(), parts));
        break;
      }
      case 'live': {
        if (!live) throw badEdit('Une liste ou un graphique du projet se place dans une page du projet, pas dans un modèle.');
        if (from && from.parsed.kind !== 'live') throw badEdit('Une liste ou un graphique du projet ne prend la place que d’un autre.');
        const now = live.data(e.source);
        const same = from?.parsed.kind === 'live' && from.parsed.projectId === live.projectId && JSON.stringify(from.parsed.source) === JSON.stringify(e.source);
        if (same && !('data' in now)) {
          out.push(...keptLive(from, from.parsed as NativeLive));
          break;
        }
        const data: LiveData = 'data' in now ? now.data : { title: e.source.kind === 'list' ? e.source.title : e.source.chart.title, body: { kind: 'empty', text: now.problem }, notes: [], asOf: null };
        const node = liveNode(from?.parsed.kind === 'live' ? from.parsed.id : live.newId(), e.source, live.projectId, data);
        out.push(...(from ? replaceMain(from, [node]) : [node]));
        break;
      }
      case 'table': {
        if (e.rows.some((r) => r.cells.length !== e.columns.length)) throw badEdit('Une ligne du tableau n’a pas le nombre de colonnes de son en-tête.');
        if (!from) {
          const xml = nativeBlockXml({ kind: 'table', columns: e.columns, rows: e.rows.map((r) => r.cells.map((c) => alignSegments([], c))) });
          // La ligne vide écrite d'office après un tableau n'est remise que si rien ne suit (`spacedTables`).
          const made = xml.slice(0, xml.lastIndexOf(TABLE_END) + TABLE_END.length);
          const read = e.look && Object.keys(e.look).length > 0 ? readNativeTable(rootElement(parseXml(made)), parts) : null;
          if (read && !isRefusal(read)) out.push(rewriteNativeTable(read, e.columns, read.rows.map((cells, source) => ({ source, cells })), null, parts, e.look));
          else emit(made);
          break;
        }
        if (from.parsed.kind !== 'table') throw badEdit('Seul un tableau devient un tableau.');
        const t = from.parsed;
        const columnsFrom = e.columnsFrom ?? null;
        if (columnsFrom ? columnsFrom.length !== e.columns.length : e.columns.length !== t.columns.length) throw badEdit('Les colonnes du tableau ne correspondent pas à celles de la version de départ.');
        const taken = (columnsFrom ?? []).filter((c) => c !== null);
        if (taken.some((c) => c >= t.columns.length) || new Set(taken).size !== taken.length) throw badEdit('Une colonne du tableau renvoie à une colonne absente ou déjà reprise.');
        const column = (i: number) => (columnsFrom ? columnsFrom[i]! : i);
        const rowsUsed = new Set<number>();
        const rows = e.rows.map((r) => {
          if (r.from === undefined) return { source: null, cells: r.cells.map((c) => alignSegments([], c)) };
          if (!t.rows[r.from] || rowsUsed.has(r.from)) throw badEdit('Une ligne du tableau renvoie à une ligne absente ou déjà reprise.');
          rowsUsed.add(r.from);
          const prev = t.rows[r.from]!;
          return { source: r.from, cells: r.cells.map((c, i) => alignSegments(column(i) === null ? [] : (prev[column(i)!] ?? []), c, data)) };
        });
        const changed = columnsFrom && (columnsFrom.length !== t.columns.length || columnsFrom.some((c, i) => c !== i));
        const table = rewriteNativeTable(t, e.columns, rows, changed ? columnsFrom : null, parts, e.look);
        rewritten.set(table, from.main);
        out.push(...replaceMain(from, [table]));
        break;
      }
    }
  }
  base.blocks.forEach((b, i) => {
    if (b.parsed.kind === 'locked' && !used.has(i)) throw badEdit('Un passage verrouillé (hors de ce que Project OS modifie) doit être gardé.');
  });
  parts.setLiveSettings(settings);
  // Un corps compte au moins un paragraphe (exigence de Word).
  if (!out.some((n) => n.type === 'raw' || (n.type === 'element' && (n.name === 'w:p' || n.name === 'w:tbl')))) out.push(raw('<w:p></w:p>'));
  const written = settledRanges(spacedTables(out, base.body.children, rewritten), base.body.children);
  const before = rangesOut(base.body.children);
  if ([...rangesOut(written)].some((key) => !before.has(key))) throw badEdit('Deux passages verrouillés qui vont ensemble (un sommaire, un signet) ont changé d’ordre : remettez-les dans l’ordre du fichier.');
  return written;
}
const TABLE_END = '</w:tbl>';

/** Word réunit deux tableaux qui se touchent, et veut un paragraphe après le dernier : une ligne vide y est mise, sauf là où le fichier était déjà ainsi. */
function spacedTables(nodes: readonly XmlNode[], original: readonly XmlNode[], rewritten: ReadonlyMap<XmlNode, XmlNode>): XmlNode[] {
  const isTable = (n: XmlNode | undefined) => !!n && (n.type === 'raw' ? n.raw.endsWith(TABLE_END) : n.type === 'element' && n.name === 'w:tbl');
  const solid = (list: readonly XmlNode[]) => list.filter((n) => (n.type === 'raw' ? n.raw.trim() !== '' : n.type === 'element' && !TRANSPARENT.has(n.name) && n.name !== 'w:sectPr'));
  const started = solid(original);
  const order = solid(nodes);
  const after = new Set<XmlNode>();
  order.forEach((n, i) => {
    const next = order[i + 1];
    if (!isTable(n) || (next && !isTable(next))) return;
    const at = started.indexOf(rewritten.get(n) ?? n);
    if (at < 0 || started[at + 1] !== (next && (rewritten.get(next) ?? next))) after.add(n);
  });
  return after.size === 0 ? [...nodes] : nodes.flatMap((n) => (after.has(n) ? [n, raw('<w:p></w:p>')] : [n]));
}
const LISTED: ReadonlySet<NativeRole | undefined> = new Set(['bullet', 'number']);

/**
 * D-590 : un bloc déplacé emporte les repères posés entre les paragraphes (signet, zone de permission). Une fin passée devant son début
 * est remise juste après lui, un début passé derrière sa fin juste avant elle ; une fin sans début disparaît. Les repères écrits dans
 * un paragraphe ne bougent pas : c'est leur voisin qui s'aligne.
 */
function settledRanges(nodes: XmlNode[], original: readonly XmlNode[]): XmlNode[] {
  const placesIn = (list: readonly XmlNode[]) => {
    const places = new Map<string, number>();
    list.forEach((n, i) => {
      if (n.type === 'element') walk({ type: 'element', name: '', attrs: [], children: [n] }, (e) => void (rangeHalf(e) && places.set(rangeHalf(e)!.id, i)));
    });
    return places;
  };
  const places = placesIn(nodes);
  const before = placesIn(original);
  const after = new Map<number, XmlNode[]>();
  const ahead = new Map<number, XmlNode[]>();
  const gone = new Set<number>();
  nodes.forEach((n, i) => {
    const half = n.type === 'element' ? rangeHalf(n) : null;
    if (!half) return;
    const other = places.get(half.other);
    if (half.start) {
      // Début et fin tous deux entre les paragraphes : c'est la fin qui bouge.
      if (other === undefined || other > i || rangeHalf(nodes[other] as XmlElement)) return;
      ahead.set(other, [...(ahead.get(other) ?? []), n]);
    } else if (other === undefined) {
      if (!before.has(half.other)) return;
    } else if (other > i) after.set(other, [...(after.get(other) ?? []), n]);
    else return;
    gone.add(i);
  });
  return gone.size === 0 ? nodes : nodes.flatMap((n, i) => [...(ahead.get(i) ?? []), ...(gone.has(i) ? [] : [n]), ...(after.get(i) ?? [])]);
}

/** Partie principale réécrite : racine, déclarations et propriétés de section gardées ; corps remplacé. */
export function nativeDocumentXml(doc: XmlDocument, base: NativeBody, content: XmlNode[]): string {
  base.body.children = [...content, ...base.tail];
  return serializeXml(doc);
}
