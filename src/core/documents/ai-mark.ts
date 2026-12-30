/**
 * Marque « ce fichier contient du texte écrit par une IA » (D-1249), logique pure.
 *
 * Deux propriétés de document, lues par Office, LibreOffice et les lecteurs PDF : le type d'origine de l'IPTC, fait pour les machines,
 * et la même chose en clair. Un fichier la reçoit quand son texte reprend un passage écrit par une IA ; un passage que la personne a
 * entièrement récrit ne compte plus. Un fichier déjà marqué garde sa marque : le passage peut venir d'un autre ordinateur, inconnu ici.
 * Chaque module qui garde de tels passages les annonce dans le registre `AiTexts`.
 */
import { attr, decodeXml, el, elements, parseXml, rootElement, serializeXml, textNode, type XmlElement } from './xml';

/** IPTC, « Composite including generative AI elements » : un ensemble dont un élément au moins vient d'une IA. */
export const AI_SOURCE_TYPE = 'http://cv.iptc.org/newscodes/digitalsourcetype/compositeSynthetic';
export const AI_MARK_PROPERTIES: readonly { name: string; value: string }[] = [
  { name: 'DigitalSourceType', value: AI_SOURCE_TYPE },
  { name: 'Contenu IA', value: 'Contient du texte écrit par une IA (Project OS)' },
];
/** Vrai pour la marque telle que Project OS l'écrit : elle ne dit rien d'une personne. */
export const isAiMark = (name: string | undefined, value: string): boolean => AI_MARK_PROPERTIES.some((p) => p.name === name && p.value === value);

/* ------------------------------------------------------------------ Passages connus */

export const AI_TEXTS_SERVICE = 'documents.aiTexts';
/** Passages écrits par une IA et gardés dans l'Espace de travail, annoncés par chaque module qui en garde. */
export class AiTexts {
  private readonly sources = new Map<string, () => string[]>();
  add(key: string, source: () => string[]): void {
    this.sources.set(key, source);
  }
  all(): string[] {
    return [...this.sources.values()].flatMap((source) => source());
  }
}

/**
 * Longueur, en lettres et chiffres, à partir de laquelle un passage se reconnaît ; au-delà de la seconde, seul son début compte. Plus court,
 * il serait trouvé dans un texte que personne n'a demandé à une IA (« Merci de votre retour rapide ») : une phrase courte se reconnaît avec
 * celles qui la suivent.
 */
const PASSAGE_MIN = 32;
const PASSAGE_MAX = 80;

/** Lettres et chiffres seuls : ni la mise en forme, ni les espaces, ni la ponctuation n'empêchent de reconnaître une phrase. */
const lettersOf = (text: string): string => text.normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '');

/** Reconnaît, dans un texte réduit par `plainOf`, une phrase de ces passages ; `null` : aucun passage assez long. */
export function passageFinder(texts: readonly string[]): ((plain: string) => boolean) | null {
  const byStart = new Map<string, Set<string>>();
  for (const text of texts) {
    const sentences = text.split(/[\r\n]+|(?<=[.!?…])\s+/u);
    for (const [i, sentence] of sentences.entries()) {
      // Un seul mot (adresse, identifiant) n'est pas une phrase.
      if (!/\S\s+\S/u.test(sentence)) continue;
      let key = lettersOf(sentence);
      for (let next = i + 1; key.length < PASSAGE_MIN && next < sentences.length; next++) key += lettersOf(sentences[next]!);
      if (key.length < PASSAGE_MIN) continue;
      key = key.slice(0, PASSAGE_MAX);
      const start = key.slice(0, PASSAGE_MIN);
      const known = byStart.get(start);
      if (known) known.add(key);
      else byStart.set(start, new Set([key]));
    }
  }
  if (byStart.size === 0) return null;
  return (plain) => {
    for (let i = 0; i + PASSAGE_MIN <= plain.length; i++) {
      const known = byStart.get(plain.slice(i, i + PASSAGE_MIN));
      if (known && [...known].some((key) => plain.startsWith(key, i))) return true;
    }
    return false;
  };
}

/** Texte d'un XML ou d'une page HTML, réduit à ses lettres et chiffres. */
export function plainOf(markup: string): string {
  const text = markup.split(/<style\b[^>]*>[\s\S]*?<\/style\b[^>]*>|<script\b[^>]*>[\s\S]*?<\/script\b[^>]*>/i).join('').split(/<[^>]*>/).join('');
  return lettersOf(decodeXml(text).replace(/&nbsp;/g, ' '));
}

/* ------------------------------------------------------------------ Paquets Office et OpenDocument */

/** Parties d'un paquet, en texte ; `null` : absente. */
export type PartReader = (name: string) => string | null;

const TYPES = '[Content_Types].xml';
const ROOT_RELS = '_rels/.rels';
const CUSTOM = 'docProps/custom.xml';
const CUSTOM_TYPE = 'application/vnd.openxmlformats-officedocument.custom-properties+xml';
const CUSTOM_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/custom-properties';
const CUSTOM_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/custom-properties';
const VT_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes';
const CUSTOM_FMTID = '{D5CDD505-2E9C-101B-9397-08002B2CF9AE}';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

/** Parties dont le texte est celui du document (ni thème, ni styles, ni réglages). */
export const isAiReadPart = (name: string): boolean => name === 'content.xml' || (/^(word|xl|ppt)\/.+\.xml$/i.test(name) && !/\/(theme|styles|settings|fontTable|webSettings)/i.test(name));

/** Parties à écrire pour marquer un paquet Office ; `null` : déjà marqué, ou paquet d'une forme que l'on ne complète pas. */
export function ooxmlMark(read: PartReader): Record<string, string> | null {
  const types = read(TYPES);
  const rels = read(ROOT_RELS);
  if (types === null || rels === null) return null;
  const typesDoc = parseXml(types);
  const relsDoc = parseXml(rels);
  const typesRoot = rootElement(typesDoc);
  const relsRoot = rootElement(relsDoc);
  const linked = elements(relsRoot).find((r) => attr(r, 'Type') === CUSTOM_REL);
  const existing = read(CUSTOM);
  // Forme « stricte », préfixes inattendus ou propriétés rangées ailleurs : le fichier reste comme il est.
  if (typesRoot.name !== 'Types' || relsRoot.name !== 'Relationships' || rels.includes('purl.oclc.org/ooxml')) return null;
  if (linked ? attr(linked, 'Target')?.replace(/^\//, '') !== CUSTOM || existing === null : existing !== null) return null;

  const customDoc = parseXml(existing ?? `${HEAD}<Properties xmlns="${CUSTOM_NS}" xmlns:vt="${VT_NS}"/>`);
  const customRoot = rootElement(customDoc);
  if (customRoot.name !== 'Properties' || attr(customRoot, 'xmlns:vt') !== VT_NS) return null;
  const props = elements(customRoot, 'property');
  const missing = AI_MARK_PROPERTIES.filter((m) => !props.some((p) => attr(p, 'name')?.toLowerCase() === m.name.toLowerCase()));
  if (missing.length === 0) return null;
  let pid = Math.max(1, ...props.map((p) => Number(attr(p, 'pid')) || 1));
  for (const m of missing) customRoot.children.push(el('property', { fmtid: CUSTOM_FMTID, pid: String(++pid), name: m.name }, [el('vt:lpwstr', {}, [textNode(m.value)])]));
  const out: Record<string, string> = { [CUSTOM]: serializeXml(customDoc) };
  if (!elements(typesRoot, 'Override').some((o) => attr(o, 'PartName')?.toLowerCase() === `/${CUSTOM.toLowerCase()}`)) {
    typesRoot.children.push(el('Override', { PartName: `/${CUSTOM}`, ContentType: CUSTOM_TYPE }));
    out[TYPES] = serializeXml(typesDoc);
  }
  if (!linked) {
    const ids = new Set(elements(relsRoot).map((r) => attr(r, 'Id')));
    let id = 'rIdMarqueIa';
    while (ids.has(id)) id += '1';
    relsRoot.children.push(el('Relationship', { Id: id, Type: CUSTOM_REL, Target: CUSTOM }));
    out[ROOT_RELS] = serializeXml(relsDoc);
  }
  return out;
}

const META = 'meta.xml';
const MANIFEST = 'META-INF/manifest.xml';
const OFFICE_NS = 'urn:oasis:names:tc:opendocument:xmlns:office:1.0';
const META_NS = 'urn:oasis:names:tc:opendocument:xmlns:meta:1.0';

/** Même chose pour un paquet OpenDocument (propriétés de la personne, dans `meta.xml`). */
export function odfMark(read: PartReader): Record<string, string> | null {
  const manifest = read(MANIFEST);
  if (manifest === null) return null;
  const existing = read(META);
  const metaDoc = parseXml(existing ?? `<?xml version="1.0" encoding="UTF-8"?>\n<office:document-meta xmlns:office="${OFFICE_NS}" xmlns:meta="${META_NS}" office:version="1.3"><office:meta/></office:document-meta>`);
  const root = rootElement(metaDoc);
  if (root.name !== 'office:document-meta') return null;
  let meta = elements(root, 'office:meta')[0];
  if (!meta) root.children.push((meta = el('office:meta')));
  const has = (m: { name: string }) => elements(meta as XmlElement, 'meta:user-defined').some((p) => attr(p, 'meta:name') === m.name);
  const missing = AI_MARK_PROPERTIES.filter((m) => !has(m));
  if (missing.length === 0) return null;
  if (attr(root, 'xmlns:meta') === undefined) root.attrs.push({ name: 'xmlns:meta', raw: META_NS });
  for (const m of missing) meta.children.push(el('meta:user-defined', { 'meta:name': m.name }, [textNode(m.value)]));
  const out: Record<string, string> = { [META]: serializeXml(metaDoc) };
  if (existing === null) {
    const manifestDoc = parseXml(manifest, { externalDoctype: true });
    const manifestRoot = rootElement(manifestDoc);
    if (manifestRoot.name !== 'manifest:manifest') return null;
    if (!elements(manifestRoot, 'manifest:file-entry').some((f) => attr(f, 'manifest:full-path') === META)) {
      manifestRoot.children.push(el('manifest:file-entry', { 'manifest:full-path': META, 'manifest:media-type': 'text/xml' }));
      out[MANIFEST] = serializeXml(manifestDoc);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ PDF */

/** Métadonnées XMP d'un PDF : la marque, là où les outils la cherchent, et son titre pour que les lecteurs le montrent toujours. */
export function aiXmp(title: string | null): string {
  const rdf = [
    `<Iptc4xmpExt:DigitalSourceType>${AI_SOURCE_TYPE}</Iptc4xmpExt:DigitalSourceType>`,
    ...(title === null ? [] : [`<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${serializeText(title)}</rdf:li></rdf:Alt></dc:title>`]),
  ];
  return [
    '<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?>',
    '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    `<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/">${rdf.join('')}</rdf:Description>`,
    '</rdf:RDF></x:xmpmeta>',
    '<?xpacket end="r"?>',
  ].join('\n');
}
const serializeText = (text: string): string => textNode(text).raw;
