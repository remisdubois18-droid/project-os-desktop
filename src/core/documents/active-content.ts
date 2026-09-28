import { decodeXml, parseXml, rootElement, type XmlElement } from './xml';

/**
 * Contenu actif d'un paquet Office Open XML (écart EC-31, revue du moment C de I, C-I-6) : macros, objets incorporés
 * ou ActiveX, ressources externes chargées à l'ouverture. L'application n'exécute jamais ce contenu ; le traitement de
 * texte de l'utilisateur pourrait le faire à l'ouverture d'un document produit à partir du modèle. Logique pure : la
 * liste des parties et le texte des parties de relations et de types suffisent.
 */

export interface PackagePart {
  name: string;
  /** Texte des parties `.rels` et `[Content_Types].xml` ; ignoré pour les autres. */
  text?: string | undefined;
}

const HYPERLINK = /\/relationships\/hyperlink$/;
const TYPE_LABELS: [RegExp, string][] = [
  [/\/attachedTemplate$/, 'modèle attaché'],
  [/\/oleObject$/, 'objet lié'],
  [/\/image$/, 'image liée'],
  [/\/frame$/, 'cadre'],
  [/\/subDocument$/, 'sous-document'],
  [/\/externalLinkPath$|\/externalLink$/, 'liaison externe'],
];

function attr(tag: string, name: string): string | null {
  const m = new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`).exec(tag);
  return m ? (m[2] ?? m[3] ?? '') : null;
}

/** Constats lisibles, un par nature et par partie ; liste vide si le paquet n'a aucun contenu actif. */
export function findActiveContent(parts: PackagePart[]): string[] {
  const found: string[] = [];
  const names = parts.map((p) => p.name);
  const macros = names.filter((n) => /(^|\/)vba[A-Za-z]*\.(bin|xml)$/i.test(n));
  const types = parts.find((p) => p.name === '[Content_Types].xml')?.text ?? '';
  if (macros.length || /macroEnabled/i.test(types)) {
    found.push(`Macros (${macros.length ? macros.join(', ') : 'type de document « prenant en charge les macros »'}) : du code que le traitement de texte peut exécuter.`);
  }
  for (const n of names.filter((x) => /^word\/embeddings\//i.test(x))) found.push(`Objet incorporé (${n}) : il peut contenir un programme ou un autre fichier.`);
  for (const n of names.filter((x) => /^word\/activeX\//i.test(x) && !/\.rels$/i.test(x))) found.push(`Contrôle ActiveX (${n}).`);
  for (const p of parts.filter((x) => /\.rels$/i.test(x.name) && x.text)) {
    for (const m of p.text!.matchAll(/<Relationship\b[^>]*>/g)) {
      const tag = m[0];
      if (attr(tag, 'TargetMode') !== 'External') continue;
      const type = attr(tag, 'Type') ?? '';
      if (HYPERLINK.test(type)) continue; // lien cliquable : jamais chargé à l'ouverture
      const label = TYPE_LABELS.find(([re]) => re.test(type))?.[1] ?? 'ressource externe';
      found.push(`Ressource externe chargée à l’ouverture (${label} : ${attr(tag, 'Target') ?? '?'}).`);
    }
  }
  return found;
}

/* ------------------------------------------------------------------ Paquets ODF (lot FMT-1, relance 1) */

/** Parties d'un paquet ODF dont le texte est analysé pour repérer le contenu actif : toutes les parties XML. */
export const ODF_ACTIVE_CONTENT_PARTS = /\.xml$/i;

/** Fichiers d'index des bibliothèques de macros (présents même vides) : pas du code. */
const ODF_LIBRARY_INDEX = /(^|\/)(script|dialog)-l[cb]\.xml$|\.xlb$/i;

const NS = {
  xlink: 'http://www.w3.org/1999/xlink',
  office: 'urn:oasis:names:tc:opendocument:xmlns:office:1.0',
  text: 'urn:oasis:names:tc:opendocument:xmlns:text:1.0',
  draw: 'urn:oasis:names:tc:opendocument:xmlns:drawing:1.0',
  style: 'urn:oasis:names:tc:opendocument:xmlns:style:1.0',
  form: 'urn:oasis:names:tc:opendocument:xmlns:form:1.0',
  script: 'urn:oasis:names:tc:opendocument:xmlns:script:1.0',
  presentation: 'urn:oasis:names:tc:opendocument:xmlns:presentation:1.0',
  table: 'urn:oasis:names:tc:opendocument:xmlns:table:1.0',
  meta: 'urn:oasis:names:tc:opendocument:xmlns:meta:1.0',
  manifest: 'urn:oasis:names:tc:opendocument:xmlns:manifest:1.0',
} as const;

/** Nom qualifié résolu : `{espace de noms}nom local`. */
const q = (ns: keyof typeof NS, local: string) => `{${NS[ns]}}${local}`;

/** Éléments dont l'adresse est un lien cliquable (jamais chargé à l'ouverture), sauf s'il lance une macro. */
const HYPERLINKS = new Set([q('text', 'a'), q('draw', 'a')]);

/** Libellés des éléments qui chargent leur adresse à l'ouverture. */
const LINKED_LABELS: Record<string, string> = {
  [q('draw', 'image')]: 'image liée',
  [q('style', 'background-image')]: 'image de fond liée',
  [q('draw', 'fill-image')]: 'image de remplissage liée',
  [q('draw', 'floating-frame')]: 'cadre flottant',
  [q('draw', 'object')]: 'objet lié',
  [q('draw', 'object-ole')]: 'objet OLE lié',
  [q('text', 'section-source')]: 'section liée',
  [q('table', 'table-source')]: 'tableau lié',
  [q('meta', 'template')]: 'modèle attaché',
  [q('form', 'button')]: 'bouton de formulaire',
  [q('form', 'form')]: 'formulaire',
};

const DDE = new Set([q('office', 'dde-source'), q('text', 'dde-connection-decl'), q('table', 'dde-link')]);
const EVENT_LISTENERS = new Set([q('script', 'event-listener'), q('presentation', 'event-listener')]);

/** Adresse interne au paquet (`Pictures/…`, `./Object 1`, `#repère`) ; toute autre est externe. */
const internalHref = (href: string) => !/^[a-z][a-z0-9+.-]*:/i.test(href) && !href.startsWith('/') && !href.startsWith('../') && !href.startsWith('\\') && !href.startsWith('//');
const scriptHref = (href: string) => /^(vnd\.sun\.star\.script|macro):/i.test(href.trim());

/**
 * Contenu actif d'un paquet ODF (`.odt`, `.ott`…), sur le XML ANALYSÉ par `xml.ts` (espaces de noms résolus quel que
 * soit le préfixe, entités décodées) : macros (bibliothèques Basic ou scripts, script en ligne, macros liées à des
 * événements ou lancées par un lien), objets incorporés, applets et greffons, parties chiffrées, et TOUTE adresse
 * externe hors lien cliquable (images, images de fond ou de remplissage, cadres flottants, objets, sections et
 * tableaux liés, boutons et formulaires, images de formulaire, modèle attaché), liaisons DDE. Une partie XML illisible
 * (déclaration de type refusée, XML mal formé) est signalée : son contenu actif n'est pas vérifiable. Rien n'est
 * exécuté ; mêmes principes que pour l'Office Open XML.
 */
export function findOdfActiveContent(parts: PackagePart[]): string[] {
  const found: string[] = [];
  const add = (m: string) => {
    if (!found.includes(m)) found.push(m);
  };
  const macros = parts.map((p) => p.name).filter((n) => /^(Basic|Scripts|Dialogs)\//.test(n) && !n.endsWith('/') && !ODF_LIBRARY_INDEX.test(n));
  if (macros.length) add(`Macros (${macros.join(', ')}) : du code que le traitement de texte peut exécuter.`);
  for (const p of parts) {
    if (!ODF_ACTIVE_CONTENT_PARTS.test(p.name) || p.text === undefined) continue;
    let root: XmlElement;
    try {
      root = rootElement(parseXml(p.text));
    } catch (e) {
      add(`Partie illisible (${p.name} : ${e instanceof Error ? e.message : String(e)}) : son contenu actif n’est pas vérifiable.`);
      continue;
    }
    scanOdfPart(p.name, root, add);
  }
  return found;
}

function scanOdfPart(part: string, root: XmlElement, add: (m: string) => void): void {
  const visit = (e: XmlElement, scope: Map<string, string>, parent: XmlElement | null) => {
    let ns = scope;
    for (const a of e.attrs) {
      if (a.name === 'xmlns' || a.name.startsWith('xmlns:')) {
        if (ns === scope) ns = new Map(scope);
        ns.set(a.name === 'xmlns' ? '' : a.name.slice(6), decodeXml(a.raw));
      }
    }
    const resolve = (qname: string, isAttr: boolean) => {
      const i = qname.indexOf(':');
      if (i < 0) return isAttr ? qname : `{${ns.get('') ?? ''}}${qname}`;
      return `{${ns.get(qname.slice(0, i)) ?? qname.slice(0, i)}}${qname.slice(i + 1)}`;
    };
    const name = resolve(e.name, false);
    const attrs = new Map(e.attrs.filter((a) => !a.name.startsWith('xmlns')).map((a) => [resolve(a.name, true), decodeXml(a.raw)]));
    const href = attrs.get(q('xlink', 'href'))?.trim();

    if (EVENT_LISTENERS.has(name)) add(`Macro liée à un événement (${part}${attrs.get(q('script', 'event-name')) ? ` : ${attrs.get(q('script', 'event-name'))}` : ''}).`);
    if (name === q('office', 'script')) add(`Script en ligne (${part}${attrs.get(q('script', 'language')) ? ` : ${attrs.get(q('script', 'language'))}` : ''}) : du code que le traitement de texte peut exécuter.`);
    if (name === q('draw', 'applet')) add(`Applet incorporé (${part}).`);
    if (name === q('draw', 'plugin')) add(`Greffon incorporé (${part}).`);
    if (DDE.has(name)) add(`Liaison DDE (${part}) : mise à jour depuis un autre programme.`);
    if (name === q('manifest', 'encryption-data')) {
      const path = parent ? decodeXml(parent.attrs.find((a) => resolve(a.name, true) === q('manifest', 'full-path'))?.raw ?? '') : '';
      add(`Partie chiffrée (${path || part}) : son contenu n’est pas vérifiable.`);
    }
    const formImage = attrs.get(q('form', 'image-data'))?.trim();
    if (formImage && !internalHref(formImage)) add(`Ressource externe chargée à l’ouverture (image de formulaire : ${formImage}).`);
    if (href) {
      if (scriptHref(href)) add(`Lien qui lance une macro (${href}).`);
      else if (name === q('meta', 'template')) add(`Ressource externe chargée à l’ouverture (modèle attaché : ${href}).`);
      else if ((name === q('draw', 'object') || name === q('draw', 'object-ole')) && internalHref(href)) {
        add(`${name === q('draw', 'object-ole') ? 'Objet OLE incorporé' : 'Objet incorporé'} (${href}) : il peut contenir un programme ou un autre fichier.`);
      } else if (name === q('draw', 'floating-frame') && internalHref(href)) add(`Cadre flottant incorporé (${href}).`);
      else if (!HYPERLINKS.has(name) && !internalHref(href)) {
        add(`Ressource externe chargée à l’ouverture (${LINKED_LABELS[name] ?? `adresse externe de ${e.name}`} : ${href}).`);
      }
    }
    for (const c of e.children) if (c.type === 'element') visit(c, ns, e);
  };
  visit(root, new Map([['xml', 'http://www.w3.org/XML/1998/namespace']]), null);
}
