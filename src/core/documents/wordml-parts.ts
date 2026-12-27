/**
 * Parties d'un document Word dont dépend la lecture d'un paragraphe (D-590) : styles, listes et adresses des liens. Lecture, et
 * ajouts demandés par l'éditeur (une liste, un lien) sans rien retirer ni réécrire de ce qui s'y trouve. Logique pure : l'appelant
 * donne le texte des parties et range celles qui changent.
 */
import type { NativePicture } from '../contracts/api/documents-native';
import { charterStyleOf } from './charter-styles';
import { MAIN_PART_NAME, W_NS } from './wordml-build';
import { attr, decodeXml, elements, escapeXml, firstElement, innerText, parseXml, rootElement, serializeXml, type XmlDocument, type XmlElement } from './xml';

const OFFICE_RELS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE_RELS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const MAIN_FOLDER = 'word/';
const RELS_PART = `${MAIN_FOLDER}_rels/${MAIN_PART_NAME.slice(MAIN_FOLDER.length)}.rels`;
const TYPES_PART = '[Content_Types].xml';
const NUMBERING_PART = `${MAIN_FOLDER}numbering.xml`;
const NUMBERING_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml';
const CHART_TYPE = 'application/vnd.openxmlformats-officedocument.drawingml.chart+xml';
/** Réglages des listes et graphiques du projet que porte la page (D-717) : rien de leurs données. */
const LIVE_NS = 'urn:projectos:page-live:1';
const LIVE_PART = 'customXml/projectos-live.xml';
const LEVELS = 9;
/** Marques (`w:nsid`) des deux définitions de liste écrites par Project OS : elles se reconnaissent à la relecture. */
const OWN_LIST = { bullet: '504F5331', number: '504F5332' } as const;
/** Chaîne de styles suivie au plus (un fichier fabriqué peut se citer en boucle). */
const STYLE_CHAIN = 20;

export type ListKind = 'bullet' | 'number';

/** Ce que dit un style de paragraphe, hérité compris. */
export interface ParagraphStyle {
  /** Nom du style en minuscules (`heading 1`, `title`, `quote`…). */
  name: string;
  /** Niveau de plan (0 à 8), `null` sans niveau. */
  outline: number | null;
  numId: string | null;
  ilvl: number;
  /** D-608 : alignement écrit dans le fichier (`w:jc`), réglages du document compris ; `null` : aucun. */
  jc: string | null;
}

/** Ce qui tient à jour un bloc du projet : le projet où il a été réglé, et ses réglages en JSON. */
export interface LiveSettings {
  projectId: string;
  source: string;
}

/** Lecture du texte d'une partie du paquet par son nom, `null` si elle n'existe pas. */
export type PartReader = (name: string) => string | null;
/** D-608 — image rangée dans le paquet : son repère (empreinte de ses octets) et son type ; `null` : absente, ou d'un type qui ne s'affiche pas. */
export type PictureReader = (name: string) => { id: string; mime: NativePicture['mime'] } | null;
/** D-608 — image à ajouter au paquet si une page la cite. `id` : empreinte de ses octets ; `part` : son nom dans le paquet. */
export interface OfferedPicture {
  id: string;
  part: string;
  mime: 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp';
}

const xmlDocument = (text: string): XmlDocument => parseXml(text);
const val = (e: XmlElement | undefined) => (e ? (attr(e, 'w:val') ?? null) : null);

/** Nom de partie visé par une relation de la partie principale. */
export function targetPart(target: string, folder = MAIN_FOLDER): string {
  if (target.startsWith('/')) return target.slice(1);
  const path = [...folder.split('/').filter(Boolean)];
  for (const step of target.split('/')) {
    if (step === '..') path.pop();
    else if (step !== '.' && step !== '') path.push(step);
  }
  return path.join('/');
}

export class NativeParts {
  private readonly rels: XmlDocument | null;
  private readonly numbering: XmlDocument | null;
  private readonly numberingName: string;
  private readonly styles = new Map<string, XmlElement>();
  private readonly nums = new Map<string, { formats: Map<number, string>; own: boolean }>();
  private readonly links = new Map<string, string>();
  private addedNumbering: XmlDocument | null = null;
  private newRels: { id: string; type: string; target: string; external: boolean }[] = [];
  private numberingTouched = false;
  private bulletNum: string | null = null;
  /** Relations « image » du document : partie visée. */
  private readonly images = new Map<string, string>();
  /** Relations d'images lues comme blocs, par empreinte. */
  private readonly shown = new Map<string, string>();
  /** Autres octets de ces mêmes images : leur dessin vectoriel, par exemple. */
  private readonly twins = new Set<string>();
  private readonly offered = new Map<string, OfferedPicture>();
  private readonly addedPictures = new Map<string, OfferedPicture>();
  private readonly dropped = new Set<string>();
  /** Relations « graphique » du document, et celles que montre un bloc du projet. */
  private readonly charts = new Map<string, string>();
  private readonly shownCharts = new Set<string>();
  /** Partie des réglages des blocs du projet ; Word lui donne un autre nom quand il enregistre. */
  private live: { relation: string; part: string; text: string } | null = null;
  private readonly settings = new Map<string, LiveSettings>();
  private newSettings: string | null = null;
  /** Parties ajoutées qui ont un type à elles. */
  private readonly added = new Map<string, { text: string; type: string }>();
  private readonly leaving = new Set<string>();
  private readonly docJc: string | null = null;
  /** Alignement d'un paragraphe sans style. */
  readonly defaultJc: string | null = null;

  constructor(private readonly read: PartReader = () => null, private readonly readPicture: PictureReader = () => null) {
    this.rels = this.parse(RELS_PART);
    const related = (kind: string): string | null => {
      const r = this.rels && elements(rootElement(this.rels)).find((e) => (attr(e, 'Type') ?? '').endsWith(`/${kind}`));
      return r ? targetPart(attr(r, 'Target') ?? '') : null;
    };
    for (const r of this.rels ? elements(rootElement(this.rels)) : []) {
      if ((attr(r, 'Type') ?? '').endsWith('/hyperlink') && attr(r, 'TargetMode') === 'External') this.links.set(attr(r, 'Id') ?? '', attr(r, 'Target') ?? '');
      if (/\/(?:image|hdphoto)$/.test(attr(r, 'Type') ?? '') && attr(r, 'TargetMode') !== 'External') this.images.set(attr(r, 'Id') ?? '', targetPart(attr(r, 'Target') ?? ''));
      if ((attr(r, 'Type') ?? '').endsWith('/chart') && attr(r, 'TargetMode') !== 'External') this.charts.set(attr(r, 'Id') ?? '', targetPart(attr(r, 'Target') ?? ''));
      if ((attr(r, 'Type') ?? '').endsWith('/customXml') && attr(r, 'TargetMode') !== 'External') this.readSettings(attr(r, 'Id') ?? '', targetPart(attr(r, 'Target') ?? ''));
    }
    const styles = related('styles');
    const doc = styles ? this.parse(styles) : null;
    for (const s of doc ? elements(rootElement(doc), 'w:style') : []) if (attr(s, 'w:type') === 'paragraph') this.styles.set(attr(s, 'w:styleId') ?? '', s);
    const inside = (e: XmlElement | undefined, name: string) => e && firstElement(e, name);
    this.docJc = val(inside(inside(inside(inside(doc ? rootElement(doc) : undefined, 'w:docDefaults'), 'w:pPrDefault'), 'w:pPr'), 'w:jc'));
    const usual = [...this.styles].find(([, s]) => ['1', 'true', 'on'].includes(attr(s, 'w:default') ?? ''));
    this.defaultJc = usual ? this.style(usual[0])!.jc : this.docJc;
    this.numberingName = related('numbering') ?? NUMBERING_PART;
    this.numbering = related('numbering') ? this.parse(this.numberingName) : null;
    if (this.numbering) this.readNumbering(this.numbering);
  }

  /** La page a reçu la charte de l'espace (D-691) : ses titres portent les styles que la charte a écrits. */
  get chartered(): boolean {
    return this.styles.has(charterStyleOf());
  }

  private parse(name: string): XmlDocument | null {
    const text = this.read(name);
    return text === null ? null : xmlDocument(text);
  }

  private readNumbering(doc: XmlDocument): void {
    const root = rootElement(doc);
    const abstracts = new Map(elements(root, 'w:abstractNum').map((a) => [attr(a, 'w:abstractNumId') ?? '', a]));
    for (const n of elements(root, 'w:num')) {
      const a = abstracts.get(val(firstElement(n, 'w:abstractNumId')) ?? '');
      if (!a) continue;
      const formats = new Map(elements(a, 'w:lvl').map((l) => [Number(attr(l, 'w:ilvl')), val(firstElement(l, 'w:numFmt')) ?? 'decimal']));
      const nsid = val(firstElement(a, 'w:nsid'));
      const own = nsid === OWN_LIST.bullet || nsid === OWN_LIST.number;
      const id = attr(n, 'w:numId') ?? '';
      this.nums.set(id, { formats, own });
      if (nsid === OWN_LIST.bullet) this.bulletNum ??= id;
    }
  }

  /** Style de paragraphe, propriétés héritées comprises ; `null` : style inconnu. */
  style(id: string): ParagraphStyle | null {
    const first = this.styles.get(id);
    if (!first) return null;
    const out: ParagraphStyle = { name: (val(firstElement(first, 'w:name')) ?? '').toLowerCase(), outline: null, numId: null, ilvl: 0, jc: null };
    let s: XmlElement | undefined = first;
    for (let i = 0; s && i < STYLE_CHAIN; i++) {
      const pPr = firstElement(s, 'w:pPr');
      const outline = pPr ? val(firstElement(pPr, 'w:outlineLvl')) : null;
      if (out.outline === null && outline !== null) out.outline = Number(outline);
      out.jc ??= pPr ? val(firstElement(pPr, 'w:jc')) : null;
      const numPr = pPr ? firstElement(pPr, 'w:numPr') : undefined;
      if (out.numId === null && numPr) {
        out.numId = val(firstElement(numPr, 'w:numId'));
        out.ilvl = Number(val(firstElement(numPr, 'w:ilvl')) ?? 0);
      }
      s = this.styles.get(val(firstElement(s, 'w:basedOn')) ?? '');
    }
    out.jc ??= this.docJc;
    return out;
  }

  /** D-608 : image visée par une relation, si elle peut être montrée. */
  picture(relation: string): { id: string; mime: NativePicture['mime'] } | null {
    const part = this.images.get(relation);
    const found = part === undefined ? null : this.readPicture(part);
    if (found) this.shown.set(relation, found.id);
    return found;
  }

  /** Relation citée par une image lue comme bloc, en plus de la sienne : elle part avec elle. */
  twin(relation: string): void {
    this.twins.add(relation);
  }

  /** La version de départ montre-t-elle cette image ? */
  shows(id: string): boolean {
    return [...this.shown.values()].includes(id);
  }

  /** Image proposée à la page sous ce repère ; elle n'entre dans le paquet que si un bloc la cite. */
  offer(reference: string, picture: OfferedPicture): void {
    this.offered.set(reference, picture);
  }

  /** Relation vers cette image, ajoutée au besoin ; `null` : repère inconnu. */
  pictureId(reference: string): string | null {
    const offered = this.offered.get(reference);
    const id = offered?.id ?? reference;
    for (const [relation, known] of this.shown) if (known === id) return relation;
    if (!offered) return null;
    const relation = this.addRelation('image', offered.part.slice(MAIN_FOLDER.length), false);
    this.shown.set(relation, id);
    this.addedPictures.set(relation, offered);
    return relation;
  }

  /** Images ajoutées au paquet, à écrire par l'appelant. */
  newPictures(): OfferedPicture[] {
    return [...this.addedPictures.values()];
  }

  /**
   * Images retirées de la page : leur relation part avec elles. Rend le nom des parties que le document ne cite plus : l'appelant les
   * retire si aucune autre partie du paquet ne s'en sert. Une image effacée ne doit pas rester cachée dans le fichier.
   */
  dropPictures(documentXml: string): string[] {
    for (const relation of this.shownCharts) if (!documentXml.includes(`="${relation}"`)) this.dropPart(relation, this.charts.get(relation)!);
    for (const relation of [...this.shown.keys(), ...this.twins]) if (this.images.has(relation) && !documentXml.includes(`="${relation}"`)) this.dropped.add(relation);
    const kept = new Set([...this.images].filter(([relation]) => !this.dropped.has(relation)).map(([, part]) => part));
    const pictures = [...this.dropped].flatMap((relation) => this.images.get(relation) ?? []);
    return [...new Set([...pictures, ...this.leaving])].filter((part) => !kept.has(part));
  }

  /* ---------------------------------------------------------------- Listes et graphiques du projet (D-717, D-718) */

  /** Une partie étrangère illisible ne regarde pas les blocs du projet : elle est laissée telle quelle. */
  private quietly(name: string): XmlDocument | null {
    try {
      return this.parse(name);
    } catch {
      return null;
    }
  }

  private readSettings(relation: string, part: string): void {
    const doc = this.live ? null : this.quietly(part);
    const root = doc && rootElement(doc);
    if (!doc || !root?.attrs.some((a) => a.raw === LIVE_NS)) return;
    this.live = { relation, part, text: serializeXml(doc) };
    for (const b of elements(root)) this.settings.set(decodeXml(attr(b, 'id') ?? ''), { projectId: decodeXml(attr(b, 'project') ?? ''), source: innerText(b) });
  }

  liveSettings(id: string): LiveSettings | null {
    return this.settings.get(id) ?? null;
  }

  /** Réglages des seuls blocs que porte la page après l'écriture. */
  setLiveSettings(blocks: ReadonlyMap<string, LiveSettings>): void {
    if (blocks.size === 0) {
      if (this.live) this.dropPart(this.live.relation, this.live.part);
      return;
    }
    const inside = [...blocks].map(([id, b]) => `<block id="${escapeXml(id)}" project="${escapeXml(b.projectId)}">${escapeXml(b.source)}</block>`).join('');
    this.newSettings = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<live xmlns="${LIVE_NS}">${inside}</live>`;
    if (!this.live) this.addRelation('customXml', `../${LIVE_PART}`, false);
  }

  /** Graphique d'un bloc du projet ; il part avec lui. */
  chart(relation: string): XmlDocument | null {
    const part = this.charts.get(relation);
    const doc = part === undefined ? null : this.quietly(part);
    if (doc) this.shownCharts.add(relation);
    return doc;
  }

  /** Relation vers un graphique nouveau. */
  addChart(text: string): string {
    let n = 1;
    while (this.added.has(`${MAIN_FOLDER}charts/chart${n}.xml`) || this.read(`${MAIN_FOLDER}charts/chart${n}.xml`) !== null) n++;
    this.added.set(`${MAIN_FOLDER}charts/chart${n}.xml`, { text, type: CHART_TYPE });
    return this.addRelation('chart', `charts/chart${n}.xml`, false);
  }

  /** Une partie s'en va avec celles qu'elle est seule à citer (couleurs, styles, classeur que Word a pu lui joindre). */
  private dropPart(relation: string, part: string): void {
    this.dropped.add(relation);
    const at = part.lastIndexOf('/') + 1;
    const own = `${part.slice(0, at)}_rels/${part.slice(at)}.rels`;
    const rels = this.quietly(own);
    this.leaving.add(part);
    if (!rels) return;
    this.leaving.add(own);
    for (const r of elements(rootElement(rels))) if (attr(r, 'TargetMode') !== 'External') this.leaving.add(targetPart(attr(r, 'Target') ?? '', part.slice(0, at)));
  }

  /** Genre d'une liste à une profondeur ; `null` : liste inconnue ou sans repère visible. */
  list(numId: string, depth: number): { kind: ListKind; own: boolean } | null {
    const n = this.nums.get(numId);
    const format = n?.formats.get(depth);
    if (!n || format === undefined || format === 'none') return null;
    return { kind: format === 'bullet' ? 'bullet' : 'number', own: n.own };
  }

  /** Adresse visée par une relation « lien » du document. */
  linkTarget(id: string): string | null {
    return this.links.get(id) ?? null;
  }

  /** Relation vers cette adresse, ajoutée si le document n'en a pas. */
  linkId(href: string): string {
    for (const [id, target] of this.links) if (target === href) return id;
    const id = this.addRelation('hyperlink', href, true);
    this.links.set(id, href);
    return id;
  }

  /** Liste à puces de Project OS : une seule par document. */
  bullets(): string {
    this.bulletNum ??= this.addList('bullet');
    return this.bulletNum;
  }

  /** Nouvelle liste numérotée, qui commence à 1. */
  numbers(): string {
    return this.addList('number');
  }

  private addRelation(kind: string, target: string, external: boolean): string {
    const used = new Set([...(this.rels ? elements(rootElement(this.rels)).map((r) => attr(r, 'Id')) : []), ...this.newRels.map((r) => r.id)]);
    let n = used.size + 1;
    while (used.has(`rId${n}`)) n++;
    this.newRels.push({ id: `rId${n}`, type: `${OFFICE_RELS}/${kind}`, target, external });
    return `rId${n}`;
  }

  private addList(kind: ListKind): string {
    let doc = this.numbering ?? this.addedNumbering;
    if (!doc) {
      doc = this.addedNumbering = xmlDocument(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:numbering xmlns:w="${W_NS}"/>`);
      this.addRelation('numbering', this.numberingName.slice(MAIN_FOLDER.length), false);
    }
    this.numberingTouched = true;
    const root = rootElement(doc);
    const free = (name: string, key: string) => String(Math.max(0, ...elements(root, name).map((e) => Number(attr(e, key)) || 0)) + 1);
    let abstract = elements(root, 'w:abstractNum').find((a) => val(firstElement(a, 'w:nsid')) === OWN_LIST[kind]);
    if (!abstract) {
      abstract = rootElement(xmlDocument(abstractXml(kind, free('w:abstractNum', 'w:abstractNumId'))));
      // Le schéma veut toutes les définitions avant les listes qui les citent.
      const at = root.children.findIndex((c) => c.type === 'element' && c.name !== 'w:numPicBullet' && c.name !== 'w:abstractNum');
      root.children.splice(at < 0 ? root.children.length : at, 0, abstract);
    }
    const numId = free('w:num', 'w:numId');
    const restart = kind === 'number' ? Array.from({ length: LEVELS }, (_, i) => `<w:lvlOverride w:ilvl="${i}"><w:startOverride w:val="1"/></w:lvlOverride>`).join('') : '';
    const num = rootElement(xmlDocument(`<w:num w:numId="${numId}"><w:abstractNumId w:val="${attr(abstract, 'w:abstractNumId')}"/>${restart}</w:num>`));
    const last = root.children.map((c) => c.type === 'element' && (c.name === 'w:num' || c.name === 'w:abstractNum')).lastIndexOf(true);
    root.children.splice(last + 1, 0, num);
    this.nums.set(numId, { formats: new Map(Array.from({ length: LEVELS }, (_, i) => [i, kind === 'bullet' ? 'bullet' : 'decimal'])), own: true });
    return numId;
  }

  /** Parties ajoutées ou complétées depuis la lecture ; vide si rien n'a été demandé. */
  changes(): { name: string; text: string }[] {
    const out: { name: string; text: string }[] = [];
    const numbering = this.numbering ?? this.addedNumbering;
    if (this.numberingTouched && numbering) out.push({ name: this.numberingName, text: serializeXml(numbering) });
    for (const [name, { text }] of this.added) out.push({ name, text });
    const settings = this.newSettings !== null && this.newSettings !== this.live?.text ? { name: this.live?.part ?? LIVE_PART, text: this.newSettings } : null;
    if (settings) out.push(settings);
    if (this.addedNumbering || this.addedPictures.size > 0 || this.added.size > 0 || this.leaving.size > 0 || (settings && !this.live)) {
      const types = xmlDocument(this.read(TYPES_PART) ?? '');
      const root = rootElement(types);
      const prefix = prefixOf(root);
      for (const p of this.addedPictures.values()) {
        const extension = p.part.slice(p.part.lastIndexOf('.') + 1);
        const known = elements(root, `${prefix}Default`).some((d) => (attr(d, 'Extension') ?? '').toLowerCase() === extension);
        // Les types par extension viennent avant ceux des parties.
        if (!known) root.children.unshift({ type: 'element', name: `${prefix}Default`, attrs: [{ name: 'Extension', raw: extension }, { name: 'ContentType', raw: p.mime }], children: [] });
      }
      const name = `/${this.numberingName}`;
      if (this.addedNumbering && !elements(root, `${prefix}Override`).some((o) => (attr(o, 'PartName') ?? '').toLowerCase() === name.toLowerCase())) {
        root.children.push({ type: 'element', name: `${prefix}Override`, attrs: [{ name: 'PartName', raw: name }, { name: 'ContentType', raw: NUMBERING_TYPE }], children: [] });
      }
      const own = (part: string, type: string) => root.children.push({ type: 'element', name: `${prefix}Override`, attrs: [{ name: 'PartName', raw: `/${part}` }, { name: 'ContentType', raw: type }], children: [] });
      for (const [part, { type }] of this.added) own(part, type);
      if (settings && !this.live) own(LIVE_PART, 'application/xml');
      const leaving = new Set([...this.leaving].map((part) => `/${part}`.toLowerCase()));
      root.children = root.children.filter((c) => c.type !== 'element' || !leaving.has((attr(c, 'PartName') ?? '').toLowerCase()));
      out.push({ name: TYPES_PART, text: serializeXml(types) });
    }
    if (this.newRels.length > 0 || this.dropped.size > 0) {
      const rels = this.rels ?? xmlDocument(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="${PACKAGE_RELS}"/>`);
      const root = rootElement(rels);
      root.children = root.children.filter((c) => c.type !== 'element' || !this.dropped.has(attr(c, 'Id') ?? ''));
      for (const r of this.newRels) {
        root.children.push({
          type: 'element',
          name: `${prefixOf(root)}Relationship`,
          attrs: [{ name: 'Id', raw: r.id }, { name: 'Type', raw: r.type }, { name: 'Target', raw: escapeXml(r.target) }, ...(r.external ? [{ name: 'TargetMode', raw: 'External' }] : [])],
          children: [],
        });
      }
      out.push({ name: RELS_PART, text: serializeXml(rels) });
    }
    return out;
  }
}

/** Préfixe des balises d'une partie (`ct:`) : ce qu'on y ajoute porte le même, sinon Word ne le reconnaît pas. */
export const prefixOf = (root: XmlElement): string => root.name.slice(0, root.name.indexOf(':') + 1);

const BULLETS = ['•', '–', '▪'];
const NUMBER_FORMATS = ['decimal', 'lowerLetter', 'lowerRoman'];

function abstractXml(kind: ListKind, id: string): string {
  const levels = Array.from({ length: LEVELS }, (_, i) => {
    const mark = kind === 'bullet' ? `<w:numFmt w:val="bullet"/><w:lvlText w:val="${BULLETS[i % 3]}"/>` : `<w:numFmt w:val="${NUMBER_FORMATS[i % 3]}"/><w:lvlText w:val="%${i + 1}."/>`;
    return `<w:lvl w:ilvl="${i}"><w:start w:val="1"/>${mark}<w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${360 * (i + 1)}" w:hanging="360"/></w:pPr></w:lvl>`;
  }).join('');
  return `<w:abstractNum w:abstractNumId="${id}"><w:nsid w:val="${OWN_LIST[kind]}"/><w:multiLevelType w:val="hybridMultilevel"/>${levels}</w:abstractNum>`;
}
