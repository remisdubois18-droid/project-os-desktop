/**
 * En-tête et pied de page d'un modèle Word écrits dans Project OS (D-678, D-754) : des lignes en trois places (gauche, centre, droite), avec du
 * texte, des données `{{…}}`, le numéro de page et un logo. Seul un en-tête écrit ici se relit pour être modifié : il se reconnaît parce que
 * sa réécriture donne exactement le même fichier. Un en-tête venu de Word est montré, gardé, et remplacé seulement si la personne le
 * demande. Logique pure : l'appelant donne le texte des parties et range celles qui changent.
 */
import type { RunningZone, TemplateRunning, TemplateRunningEdit } from '../contracts/api/documents-template-editor';
import { RUNNING_PAGE, RUNNING_PAGES } from '../contracts/api/documents-template-editor';
import { PosError } from '../contracts/errors';
import { MAIN_PART_NAME, W_NS } from './wordml-build';
import { drawingXml } from './wordml-image';
import { prefixOf, targetPart, type PartReader } from './wordml-parts';
import { readRunningText } from './wordml-review';
import { attr, el, elements, escapeXml, firstElement, innerText, parseXml, rootElement, serializeXml, walk, type XmlDocument, type XmlElement } from './xml';

type Kind = 'header' | 'footer';
const KINDS: readonly Kind[] = ['header', 'footer'];
const PLACES = ['left', 'center', 'right'] as const;
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const RELS_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const RELS_PART = `word/_rels/${MAIN_PART_NAME.slice('word/'.length)}.rels`;
const TYPES_PART = '[Content_Types].xml';
const LOGO_REL = 'rId1';
/** Hauteur d'un logo, et plus grande largeur, en millimètres. */
const LOGO = { height: 12, width: 60 } as const;
/** Écart avec le texte de la page, en vingtièmes de point : un logo ne touche pas la première ligne. */
const GAP = 160;
/** Numéros de dessin des logos, loin de ceux de la page. */
const LOGO_ID: Record<Kind, number> = { header: 900_001, footer: 900_002 };

const SEVERAL = 'Ce modèle a plusieurs parties, chacune avec son en-tête. Modifiez-les dans Word.';
const BY_PAGE = 'Ce modèle a des en-têtes différents selon les pages. Modifiez-les dans Word.';

export interface LogoFile {
  id: string;
  /** Nom de la partie dans le paquet (`word/media/…`). */
  part: string;
  mime: string;
  /** Points de l'image, pour ses proportions. */
  width: number;
  height: number;
}

export const isEmptyZone = (z: RunningZone): boolean => !z.logo && PLACES.every((p) => z[p].trim() === '');

/* ------------------------------------------------------------------ Écriture d'une partie */

const RPR = '<w:rPr><w:color w:val="595959"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>';
/** `MERGEFORMAT` : sans lui, Word recalcule le numéro dans la taille et la couleur ordinaires du document. */
const field = (code: string) => `<w:fldSimple w:instr=" ${code} \\* MERGEFORMAT "><w:r>${RPR}<w:t>1</w:t></w:r></w:fldSimple>`;
const cellXml = (text: string): string =>
  text
    .split(new RegExp(`(${RUNNING_PAGE}|${RUNNING_PAGES})`))
    .map((x) => (x === RUNNING_PAGE ? field('PAGE') : x === RUNNING_PAGES ? field('NUMPAGES') : x ? `<w:r>${RPR}<w:t xml:space="preserve">${escapeXml(x)}</w:t></w:r>` : ''))
    .join('');

function partXml(kind: Kind, z: RunningZone, width: number, logo: LogoFile | null): string {
  const root = kind === 'header' ? 'w:hdr' : 'w:ftr';
  const scale = logo ? Math.min(LOGO.height / logo.height, LOGO.width / logo.width) : 0;
  const drawing = logo ? `<w:r>${drawingXml({ width: logo.width * scale, height: logo.height * scale, alt: 'Logo' }, LOGO_REL, LOGO_ID[kind])}</w:r>${z.left ? `<w:r>${RPR}<w:t xml:space="preserve">  </w:t></w:r>` : ''}` : '';
  const tab = `<w:r>${RPR}<w:tab/></w:r>`;
  const tabs = `<w:tabs><w:tab w:val="center" w:pos="${Math.round(width / 2)}"/><w:tab w:val="right" w:pos="${width}"/></w:tabs>`;
  const lines = PLACES.map((p) => z[p].split('\n'));
  const count = Math.max(...lines.map((l) => l.length));
  const rows = Array.from({ length: count }, (_, i) => {
    const [left, center, right] = lines.map((l) => cellXml(l[i] ?? ''));
    const spacing = `<w:spacing w:before="${kind === 'footer' && i === 0 ? GAP : 0}" w:after="${kind === 'header' && i === count - 1 ? GAP : 0}"/>`;
    return `<w:p><w:pPr>${tabs}${spacing}</w:pPr>${i === 0 ? drawing : ''}${left}${tab}${center}${tab}${right}</w:p>`;
  });
  return `${HEAD}<${root} xmlns:w="${W_NS}">${rows.join('')}</${root}>`;
}
const partRelsXml = (logo: LogoFile): string => `${HEAD}<Relationships xmlns="${RELS_NS}"><Relationship Id="${LOGO_REL}" Type="${R_NS}/image" Target="${logo.part.slice('word/'.length)}"/></Relationships>`;

/* ------------------------------------------------------------------ Lecture */

const relsOf = (part: string): string => part.replace(/([^/]+)$/, '_rels/$1.rels');
const isType = (r: XmlElement, kind: string) => (attr(r, 'Type') ?? '').endsWith(`/${kind}`);

/** Largeur du texte de la page, en vingtièmes de point. */
function textWidth(sect: XmlElement | undefined): number {
  const size = Number(attr((sect && firstElement(sect, 'w:pgSz')) ?? el('x'), 'w:w') ?? 11906);
  const margins = (sect && firstElement(sect, 'w:pgMar')) ?? el('x');
  const width = size - Number(attr(margins, 'w:left') ?? 1417) - Number(attr(margins, 'w:right') ?? 1417);
  return Number.isFinite(width) && width > 1000 ? Math.round(width) : 9072;
}

/** Lignes d'un en-tête écrit ici ; `null` : il ne vient pas d'ici, ou a été retouché ailleurs. */
function zoneOf(kind: Kind, doc: XmlDocument, width: number, logo: LogoFile | null): RunningZone | null {
  const rows = elements(rootElement(doc));
  if (rows.length === 0 || rows.some((p) => p.name !== 'w:p')) return null;
  const lines: string[][] = [[], [], []];
  for (const p of rows) {
    const row = ['', '', ''];
    let at = 0;
    for (const c of elements(p)) {
      if (c.name === 'w:fldSimple') row[at] += /NUMPAGES/.test(attr(c, 'w:instr') ?? '') ? RUNNING_PAGES : RUNNING_PAGE;
      else if (firstElement(c, 'w:tab')) at++;
      else if (c.name === 'w:r') row[at] += elements(c, 'w:t').map(innerText).join('');
      if (at > 2) return null;
    }
    row.forEach((t, i) => lines[i]!.push(t));
  }
  // Une place s'arrête à sa dernière ligne écrite ; des lignes vides sous les trois places reviennent à la gauche.
  const shown = lines.map((l) => l.slice(0, Math.max(1, l.findLastIndex((t) => t !== '') + 1)));
  if (Math.max(...shown.map((l) => l.length)) < rows.length) shown[0] = lines[0]!;
  const cells = shown.map((l) => l.join('\n'));
  const zone = (left: string): RunningZone => ({ left, center: cells[1]!, right: cells[2]!, ...(logo ? { logo: logo.id } : {}) });
  // Les fichiers d'avant ce réglage s'ouvrent aussi.
  const plain = (d: XmlDocument) => serializeXml(d).replaceAll(' \\* MERGEFORMAT ', ' ');
  const same = (z: RunningZone) => plain(parseXml(partXml(kind, z, width, logo))) === plain(doc);
  // Deux espaces séparent le logo du texte.
  const made = zone(logo ? cells[0]!.replace(/^ {2}/, '') : cells[0]!);
  return same(made) ? made : null;
}

interface Opened {
  doc: XmlDocument;
  sect: XmlElement | undefined;
  rels: XmlDocument | null;
  refusal: string | null;
}

function open(read: PartReader): Opened {
  const doc = parseXml(read(MAIN_PART_NAME) ?? '');
  const sections: XmlElement[] = [];
  walk(rootElement(doc), (e) => {
    if (e.name === 'w:sectPrChange') return false;
    if (e.name === 'w:sectPr') sections.push(e);
    return undefined;
  });
  const relsText = read(RELS_PART);
  const sect = sections.at(-1);
  const byPage = sect && elements(sect).some((e) => /^w:(header|footer)Reference$/.test(e.name) && (attr(e, 'w:type') ?? 'default') !== 'default');
  const settings = read('word/settings.xml') ?? '';
  return { doc, sect, rels: relsText === null ? null : parseXml(relsText), refusal: sections.length > 1 ? SEVERAL : byPage || /<w:evenAndOddHeaders(?![^>]*"(?:0|false|off)")/.test(settings) ? BY_PAGE : null };
}

/** Première page à part ; Word sait aussi écrire le réglage éteint (`w:val="0"`). */
const firstApart = (sect: XmlElement | undefined): boolean => {
  const e = sect && firstElement(sect, 'w:titlePg');
  return !!e && !/^(0|false|off)$/.test(attr(e, 'w:val') ?? '1');
};
const referenceOf = (sect: XmlElement | undefined, kind: Kind) => sect && elements(sect, `w:${kind}Reference`).find((e) => (attr(e, 'w:type') ?? 'default') === 'default');
const relationOf = (rels: XmlDocument | null, id: string | undefined) => (rels && id !== undefined ? elements(rootElement(rels)).find((r) => attr(r, 'Id') === id) : undefined);

/** Partie de l'image que cet en-tête ou ce pied montre comme logo. */
function logoPart(read: PartReader, part: string): string | null {
  const text = read(relsOf(part));
  const image = text === null ? undefined : elements(rootElement(parseXml(text))).find((r) => isType(r, 'image') && attr(r, 'Id') === LOGO_REL);
  return image ? targetPart(attr(image, 'Target') ?? '') : null;
}

/** Logo d'une page à imprimer, aussi dans un document généré, dont les données de l'en-tête sont déjà écrites. */
export function runningLogo(read: PartReader): { kind: Kind; part: string; skipFirst: boolean } | null {
  const { sect, rels, refusal } = open(read);
  if (refusal) return null;
  for (const kind of KINDS) {
    const relation = relationOf(rels, attr(referenceOf(sect, kind) ?? el('x'), 'r:id'));
    const logo = relation && logoPart(read, targetPart(attr(relation, 'Target') ?? ''));
    if (logo) return { kind, part: logo, skipFirst: firstApart(sect) };
  }
  return null;
}

/** En-tête et pied de la page. `logoAt` : image rangée sous ce nom de partie. */
export function readRunning(read: PartReader, logoAt: (part: string) => LogoFile | null): TemplateRunning {
  const { sect, rels, refusal } = open(read);
  const out: TemplateRunning = { header: null, footer: null, skipFirst: firstApart(sect), refusal };
  const width = textWidth(sect);
  for (const kind of KINDS) {
    const relation = relationOf(rels, attr(referenceOf(sect, kind) ?? el('x'), 'r:id'));
    const part = relation && targetPart(attr(relation, 'Target') ?? '');
    const text = part ? read(part) : null;
    if (!part || text === null) continue;
    const doc = parseXml(text);
    const logo = logoPart(read, part);
    out[kind] = zoneOf(kind, doc, width, logo === null ? null : logoAt(logo));
    if (!out[kind]) {
      const lines = readRunningText(doc).map((l) => l.map((x) => (x.kind === 'text' ? x.text : x.kind === 'page' ? RUNNING_PAGE : RUNNING_PAGES)).join(''));
      out[`${kind}Elsewhere`] = lines.join('\n') || 'Sans texte (une image, par exemple).';
    }
  }
  return out;
}

/* ------------------------------------------------------------------ Modification d'un paquet */

/** Éléments de `w:sectPr` qui suivent `w:titlePg`. */
const AFTER_TITLE = new Set(['w:textDirection', 'w:bidi', 'w:rtlGutter', 'w:docGrid', 'w:printerSettings', 'w:sectPrChange']);

/**
 * Parties à écrire (`null` : à retirer) pour cet en-tête et ce pied. Une clé absente de `edit` ne change rien. `names` : parties du paquet ;
 * `logoOf` : logo connu par son empreinte.
 */
export function editRunning(read: PartReader, names: readonly string[], edit: TemplateRunningEdit, logoOf: (id: string) => LogoFile | null): Map<string, string | null> {
  const opened = open(read);
  if (opened.refusal) throw new PosError('VALIDATION', `${opened.refusal} Rien n’a été enregistré.`);
  const { doc } = opened;
  const rels = opened.rels ?? parseXml(`${HEAD}<Relationships xmlns="${RELS_NS}"/>`);
  const types = parseXml(read(TYPES_PART) ?? '');
  const [relsRoot, typesRoot] = [rootElement(rels), rootElement(types)];
  const out = new Map<string, string | null>();
  let { sect } = opened;
  if (!sect) {
    sect = el('w:sectPr');
    firstElement(rootElement(doc), 'w:body')!.children.push(sect);
  }
  const width = textWidth(sect);
  const taken = new Set(names.map((n) => n.toLowerCase()));
  const without = (root: XmlElement, gone: (e: XmlElement) => boolean) => { root.children = root.children.filter((c) => c.type !== 'element' || !gone(c)); };
  const partIs = (o: XmlElement, part: string) => (attr(o, 'PartName') ?? '').toLowerCase() === `/${part}`.toLowerCase();

  for (const kind of KINDS) {
    const zone = edit[kind];
    if (zone === undefined) continue;
    const was = referenceOf(sect, kind);
    const id = was && attr(was, 'r:id');
    const relation = relationOf(rels, id);
    if (was) without(sect, (e) => e === was);
    if (relation) {
      without(relsRoot, (e) => e === relation);
      const part = targetPart(attr(relation, 'Target') ?? '');
      if (!elements(relsRoot).some((r) => targetPart(attr(r, 'Target') ?? '') === part)) {
        out.set(part, null);
        if (taken.has(relsOf(part).toLowerCase())) out.set(relsOf(part), null);
        taken.delete(part.toLowerCase());
        without(typesRoot, (o) => partIs(o, part));
      }
    }
    if (!zone || isEmptyZone(zone)) continue;
    const logo = zone.logo ? logoOf(zone.logo) : null;
    if (zone.logo && !logo) throw new PosError('VALIDATION', 'Le logo est introuvable : choisissez-le de nouveau. Rien n’a été enregistré.');
    let n = 1;
    while (taken.has(`word/${kind}${n}.xml`)) n++;
    const part = `word/${kind}${n}.xml`;
    taken.add(part);
    out.set(part, partXml(kind, zone, width, logo));
    if (logo) {
      out.set(relsOf(part), partRelsXml(logo));
      const extension = logo.part.slice(logo.part.lastIndexOf('.') + 1);
      const known = elements(typesRoot, `${prefixOf(typesRoot)}Default`).some((d) => (attr(d, 'Extension') ?? '').toLowerCase() === extension);
      if (!known) typesRoot.children.unshift(el(`${prefixOf(typesRoot)}Default`, { Extension: extension, ContentType: logo.mime }));
    }
    typesRoot.children.push(el(`${prefixOf(typesRoot)}Override`, { PartName: `/${part}`, ContentType: `application/vnd.openxmlformats-officedocument.wordprocessingml.${kind}+xml` }));
    const used = new Set(elements(relsRoot).map((r) => attr(r, 'Id')));
    let k = elements(relsRoot).length + 1;
    while (used.has(`rId${k}`)) k++;
    relsRoot.children.push(el(`${prefixOf(relsRoot)}Relationship`, { Id: `rId${k}`, Type: `${R_NS}/${kind}`, Target: `${kind}${n}.xml` }));
    sect.children.unshift(el(`w:${kind}Reference`, { 'xmlns:r': R_NS, 'w:type': 'default', 'r:id': `rId${k}` }));
  }
  if (firstApart(sect) !== edit.skipFirst) {
    without(sect, (e) => e.name === 'w:titlePg');
    if (edit.skipFirst) {
      const at = sect.children.findIndex((c) => c.type === 'element' && AFTER_TITLE.has(c.name));
      sect.children.splice(at < 0 ? sect.children.length : at, 0, el('w:titlePg'));
    }
  }
  out.set(MAIN_PART_NAME, serializeXml(doc));
  out.set(RELS_PART, serializeXml(rels));
  out.set(TYPES_PART, serializeXml(types));
  return out;
}
