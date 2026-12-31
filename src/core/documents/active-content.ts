import { PosError } from '../contracts/errors';
import { decodeXml, depthExceeds, depthMessage, elementsMessage, parseXml, rawElementsExceed, rootElement, type XmlElement } from './xml';

/**
 * Contenu actif d'un paquet Office Open XML (écart EC-31, revue du moment C de I, C-I-6) : macros, objets incorporés
 * ou ActiveX, ressources externes chargées à l'ouverture. L'application n'exécute jamais ce contenu ; le traitement de
 * texte de l'utilisateur pourrait le faire à l'ouverture d'un document produit à partir du modèle. Logique pure : la
 * liste des parties et le texte des parties de relations et de types suffisent.
 */

export interface PackagePart {
  name: string;
  /** Texte décodé des parties analysées (`.rels` et `[Content_Types].xml` en OOXML, parties XML en ODF). */
  text?: string | undefined;
  /** Motif d'illisibilité (encodage non pris en charge) : la partie est signalée, son contenu n'est pas vérifiable. */
  error?: string | undefined;
}

const HYPERLINK = /\/relationships\/hyperlink$/;
/** Natures de contenu actif repérées par le type déclaré ou par le type de relation (M2R3-L-3). */
type ActiveKind = 'vba' | 'ole' | 'activeX' | 'macrosheet';
const ACTIVE_TYPES: [RegExp, ActiveKind][] = [
  [/macrosheet/i, 'macrosheet'],
  [/activeX/i, 'activeX'],
  [/vbaProject/i, 'vba'],
  [/oleObject/i, 'ole'],
];
const ACTIVE_RELATIONS: [RegExp, ActiveKind][] = [
  [/\/(oleObject|package)$/, 'ole'],
  [/\/(control|activeXControlBinary)$/, 'activeX'],
  [/\/vbaProject$/, 'vba'],
  [/\/(xlMacrosheet|xlIntlMacrosheet)$/, 'macrosheet'],
];
/** Graphique (`chart`, ou `chartex` pour les graphiques récents) : seule partie dont le classeur de chiffres est attendu. */
const CHART_TYPE = /[./](drawingml\.chart|ms-office\.chartex)\+xml$/i;
const CHART_DATA_RELATION = /\/package$/;
const asciiLowerCase = (s: string) => s.replace(/[A-Z]/g, (c) => c.toLowerCase());
/** Entrée désignée par un nom de partie (casse ASCII ignorée, règle de l'OPC). */
const partByName = (names: string[], name: string) => names.find((n) => n === name) ?? names.find((n) => asciiLowerCase(n) === asciiLowerCase(name));

/** Cible interne d'une relation, résolue depuis le dossier de la partie source (`dossier/_rels/partie.rels`). */
function resolveTarget(relsName: string, target: string): string {
  const t = target.trim().replace(/\\/g, '/');
  const base = t.startsWith('/') ? [] : relsName.replace(/(^|\/)_rels\/[^/]+$/i, '').split('/').filter(Boolean);
  for (const seg of t.split('#')[0]!.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') base.pop();
    else base.push(seg);
  }
  return base.join('/');
}

/** Partie de relations au sens de l'OPC : `*.rels` dans un dossier `_rels/`. */
const RELS_PART = /(^|\/)_rels\/[^/]*\.rels$/i;
const TYPE_LABELS: [RegExp, string][] = [
  [/\/attachedTemplate$/, 'modèle attaché'],
  [/\/oleObject$/, 'objet lié'],
  [/\/image$/, 'image liée'],
  [/\/frame$/, 'cadre'],
  [/\/subDocument$/, 'sous-document'],
  [/\/externalLinkPath$|\/externalLink$/, 'liaison externe'],
];
const OPC_RELS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const OPC_TYPES = 'http://schemas.openxmlformats.org/package/2006/content-types';

/** Partie analysée (texte décodé, déclaration de type externe tolérée) ; `null` et constat si elle est illisible. */
function parsedPart(p: PackagePart, add: (m: string) => void): XmlElement | null {
  if (p.error !== undefined) {
    add(`Partie illisible (${p.name} : ${p.error}) : son contenu actif n’est pas vérifiable.`);
    return null;
  }
  if (p.text === undefined || p.text.trim() === '') return null;
  if (rawElementsExceed(p.text)) throw sizeError(p.name);
  let root: XmlElement;
  try {
    root = rootElement(parseXml(p.text, { externalDoctype: true }));
  } catch (e) {
    add(`Partie illisible (${p.name} : ${e instanceof Error ? e.message : String(e)}) : son contenu actif n’est pas vérifiable.`);
    return null;
  }
  // Imbrication anormale : refus expliqué avant le parcours (M2R1-L-5), jamais une erreur interne.
  if (depthExceeds(root)) throw depthError(p.name);
  return root;
}

/** Refus d'un fichier dont une partie compte trop d'éléments pour être analysée (EC-49). */
export function sizeError(part: string): PosError {
  return new PosError('VALIDATION', `Ce fichier ne peut pas être analysé : la partie ${part} contient ${elementsMessage()}.`, { part });
}

/** Refus d'un fichier dont une partie est trop profondément imbriquée pour être analysée. */
export function depthError(part: string): PosError {
  return new PosError('VALIDATION', `Ce fichier ne peut pas être analysé : la partie ${part} contient des ${depthMessage()}.`, { part });
}

/**
 * Parcours d'une partie analysée avec les espaces de noms résolus (`{uri}local`, quel que soit le préfixe) et les
 * valeurs d'attributs décodées (entités comprises). Les versions 1.x des espaces de noms ODF sont ramenées à 1.0.
 */
function walkResolved(root: XmlElement, visit: (name: string, attrs: Map<string, string>, e: XmlElement, parent: XmlElement | null, path: string[]) => void): void {
  const norm = (uri: string) => uri.replace(/^(urn:oasis:names:tc:opendocument:xmlns:[\w-]+):1\.\d+$/, '$1:1.0');
  const go = (e: XmlElement, scope: Map<string, string>, parent: XmlElement | null, path: string[]) => {
    let ns = scope;
    for (const a of e.attrs) {
      if (a.name === 'xmlns' || a.name.startsWith('xmlns:')) {
        if (ns === scope) ns = new Map(scope);
        ns.set(a.name === 'xmlns' ? '' : a.name.slice(6), norm(decodeXml(a.raw)));
      }
    }
    const resolve = (qname: string, isAttr: boolean) => {
      const i = qname.indexOf(':');
      if (i < 0) return isAttr ? qname : `{${ns.get('') ?? ''}}${qname}`;
      return `{${ns.get(qname.slice(0, i)) ?? qname.slice(0, i)}}${qname.slice(i + 1)}`;
    };
    const name = resolve(e.name, false);
    const attrs = new Map(e.attrs.filter((a) => a.name !== 'xmlns' && !a.name.startsWith('xmlns:')).map((a) => [resolve(a.name, true), decodeXml(a.raw)]));
    visit(name, attrs, e, parent, path);
    const next = [...path, name];
    for (const c of e.children) if (c.type === 'element') go(c, ns, e, next);
  };
  go(root, new Map([['xml', 'http://www.w3.org/XML/1998/namespace']]), null, []);
}

/** Contenu actif d'un classeur rangé dans le paquet, d'après son nom de partie ; `null` : ce n'est pas un classeur qui se lit en entier. */
export type WorkbookInside = (name: string) => string[] | null;

/**
 * Constats lisibles, un par nature et par partie ; liste vide si le paquet n'a aucun contenu actif. Relations et types
 * de contenu lus sur le XML ANALYSÉ (espaces de noms résolus, entités décodées ; relance 2 de L, R1-L-9).
 */
export function findActiveContent(parts: PackagePart[], inside: WorkbookInside = () => null): string[] {
  const found: string[] = [];
  const add = (m: string) => {
    if (!found.includes(m)) found.push(m);
  };
  const names = parts.map((p) => p.name);
  /**
   * Nature active d'une partie repérée par son type déclaré ou par le type de la relation qui la désigne, quel que soit
   * son chemin (relance 4 de la mission 2, M2R3-L-3 ; DOCX compris, EC-31).
   */
  const kinds = new Map<string, Set<ActiveKind>>();
  const mark = (name: string, kind: ActiveKind) => {
    if (!kinds.has(name)) kinds.set(name, new Set());
    kinds.get(name)!.add(kind);
  };
  /** Parties d'une nature active par leur type déclaré, et parties déclarées comme graphiques. */
  const declared = new Set<string>();
  const charts = new Set<string>();
  /** Partie désignée par une relation → partie qui la désigne et type de la relation. */
  const citedBy = new Map<string, { from: string; type: string }[]>();
  let macroType = false;
  const typesPart = parts.find((p) => p.name === '[Content_Types].xml');
  const types = typesPart ? parsedPart(typesPart, add) : null;
  if (types) {
    const overridden = new Set<string>();
    const defaults: [string, ActiveKind][] = [];
    walkResolved(types, (name, attrs) => {
      if (name !== `{${OPC_TYPES}}Default` && name !== `{${OPC_TYPES}}Override`) return;
      const type = attrs.get('ContentType') ?? '';
      if (/macroEnabled/i.test(type)) macroType = true;
      const kind = ACTIVE_TYPES.find(([re]) => re.test(type))?.[1];
      if (name === `{${OPC_TYPES}}Override`) {
        const part = partByName(names, (attrs.get('PartName') ?? '').replace(/^\//, ''));
        if (part) {
          overridden.add(part);
          if (CHART_TYPE.test(type.trim())) charts.add(part);
          if (kind) {
            declared.add(part);
            mark(part, kind);
          }
        }
      } else if (kind) defaults.push([asciiLowerCase(attrs.get('Extension') ?? ''), kind]);
    });
    for (const n of names) {
      if (overridden.has(n)) continue;
      const ext = asciiLowerCase(n.slice(n.lastIndexOf('.') + 1));
      for (const [e, kind] of defaults) {
        if (e !== ext) continue;
        declared.add(n);
        mark(n, kind);
      }
    }
  }
  const relsRoots: { name: string; root: XmlElement }[] = [];
  for (const p of parts.filter((x) => RELS_PART.test(x.name))) {
    const root = parsedPart(p, add);
    if (!root) continue;
    relsRoots.push({ name: p.name, root });
    walkResolved(root, (name, attrs) => {
      if (name !== `{${OPC_RELS}}Relationship` || (attrs.get('TargetMode') ?? '').trim() === 'External') return;
      const type = (attrs.get('Type') ?? '').trim();
      const kind = ACTIVE_RELATIONS.find(([re]) => re.test(type))?.[1];
      const target = kind ? partByName(names, resolveTarget(p.name, attrs.get('Target') ?? '')) : undefined;
      if (!kind || !target) return;
      mark(target, kind);
      const cited = { from: p.name.replace(/_rels\/([^/]+)\.rels$/i, '$1'), type };
      const known = citedBy.get(target);
      if (known) known.push(cited);
      else citedBy.set(target, [cited]);
    });
  }
  const byKind = (kind: ActiveKind) => [...kinds].filter(([, k]) => k.has(kind)).map(([n]) => n);
  const macros = [...new Set([...names.filter((n) => /(^|\/)vba[A-Za-z]*\.(bin|xml)$/i.test(n)), ...byKind('vba')])];
  if (macros.length || macroType) {
    add(`Macros (${macros.length ? macros.join(', ') : 'type de document « prenant en charge les macros »'}) : du code que l’application qui ouvre le fichier peut exécuter.`);
  }
  /** Tableau de chiffres rangé derrière un graphique par Office : rien d'autre ne le désigne, et son contenu a été lu sans rien d'actif (D-1494). */
  const isChartData = (n: string): boolean => {
    const from = citedBy.get(n) ?? [];
    return /\.xlsx$/i.test(n) && !declared.has(n) && from.length > 0 && from.every((x) => CHART_DATA_RELATION.test(x.type) && charts.has(x.from)) && inside(n)?.length === 0;
  };
  for (const n of new Set([...names.filter((x) => /^(word|xl|ppt)\/embeddings\//i.test(x)), ...byKind('ole')])) if (!isChartData(n)) add(`Objet incorporé (${n}) : il peut contenir un programme ou un autre fichier.`);
  for (const n of [...names.filter((x) => /^(word|xl|ppt)\/activeX\//i.test(x) && !/\.rels$/i.test(x)), ...byKind('activeX')]) add(`Contrôle ActiveX (${n}).`);
  for (const n of byKind('macrosheet')) add(`Feuille de macros Excel 4.0 (${n}) : du code que le tableur peut exécuter.`);
  // Classeurs (mission 2 de L) : feuilles de macros Excel 4.0, modèle de données, liaisons, connexions, formules DDE.
  for (const n of names.filter((x) => /^xl\/macrosheets\/[^/]+\.xml$/i.test(x))) add(`Feuille de macros Excel 4.0 (${n}) : du code que le tableur peut exécuter.`);
  for (const n of names.filter((x) => /^xl\/model\//i.test(x))) add(`Modèle de données (${n}) : il peut se connecter à des sources de données externes.`);
  // Contenu des parties XML transmises (relance 1 de la mission 2, M2-L-3 et M2-L-4) : repéré sur le contenu, quel que
  // soit le nom de la partie (une feuille ou une liaison peut être rangée ailleurs que sous son nom usuel).
  // Seuls les `*.rels` d'un dossier `_rels/` sont des parties de relations (OPC) ; toute autre partie transmise, même
  // nommée `.rels`, est analysée sur son contenu (M2R2-L-1).
  for (const p of parts.filter((x) => (x.text !== undefined || x.error !== undefined) && !RELS_PART.test(x.name) && x.name !== '[Content_Types].xml')) {
    const root = parsedPart(p, add);
    if (root) scanOoxmlPart(p.name, root, add);
  }
  for (const { root } of relsRoots) {
    walkResolved(root, (name, attrs) => {
      if (name !== `{${OPC_RELS}}Relationship` || (attrs.get('TargetMode') ?? '').trim() !== 'External') return;
      const type = (attrs.get('Type') ?? '').trim();
      if (HYPERLINK.test(type)) return; // lien cliquable : jamais chargé à l'ouverture
      const label = TYPE_LABELS.find(([re]) => re.test(type))?.[1] ?? 'ressource externe';
      add(`Ressource externe chargée à l’ouverture (${label} : ${attrs.get('Target') ?? '?'}).`);
    });
  }
  return found;
}

/** Espaces de noms SpreadsheetML, DrawingML et PresentationML (transitoires et stricts). */
const SML = new Set(['http://schemas.openxmlformats.org/spreadsheetml/2006/main', 'http://purl.oclc.org/ooxml/spreadsheetml/main']);
const DML = new Set(['http://schemas.openxmlformats.org/drawingml/2006/main', 'http://purl.oclc.org/ooxml/drawingml/main']);
const PML = new Set(['http://schemas.openxmlformats.org/presentationml/2006/main', 'http://purl.oclc.org/ooxml/presentationml/main']);
/** `{espace}nom` → [espace, nom local]. */
const split = (name: string): [string, string] => {
  const i = name.indexOf('}');
  return [name.slice(1, i), name.slice(i + 1)];
};
/** Actions PowerPoint de navigation (diapositive, diaporama personnalisé, aucune action) : pas du contenu actif. */
const NAVIGATION_ACTION = /^ppaction:\/\/(hlinkshowjump|hlinksldjump|customshow|noaction)(\?|$)/i;
/** Fonctions qui lisent une adresse (`WEBSERVICE`) ou appellent du code (`RTD`, `CALL`, `REGISTER.ID`). */
const EXTERNAL_FUNCTION = /\b(?:WEBSERVICE|RTD|CALL|REGISTER\.ID)\s*\(/i;
const DDE_NAME = /[A-Za-z0-9_.]/;

/**
 * Formule qui lit un autre programme (DDE : `appli|sujet!élément`, noms éventuellement entre apostrophes) ou une
 * adresse, ou qui appelle du code. Analyse par découpe en temps linéaire (relance 2 de la mission 2, M2R1-L-2) : pour
 * chaque `|`, nom de l'application relu à rebours, puis premier `!` ou `'` qui suit (table précalculée), sans motif à
 * quantificateurs imbriqués.
 */
export function externalFormula(formula: string): boolean {
  if (EXTERNAL_FUNCTION.test(formula)) return true;
  if (!formula.includes('|')) return false;
  const n = formula.length;
  // Premier `!` ou `'` à partir de chaque position (n si aucun).
  const stop = new Int32Array(n + 1);
  stop[n] = n;
  for (let i = n - 1; i >= 0; i--) stop[i] = formula[i] === '!' || formula[i] === "'" ? i : stop[i + 1]!;
  for (let i = formula.indexOf('|'); i >= 0; i = formula.indexOf('|', i + 1)) {
    let j = i - 1;
    if (formula[j] === "'") j--;
    let k = j;
    while (k >= 0 && DDE_NAME.test(formula[k]!)) k--;
    if (k === j) continue; // pas de nom d'application
    // Début du nom : début de la formule ou séparateur (une apostrophe ouvrante en est un).
    if (k >= 0 && /[A-Za-z0-9_."]/.test(formula[k]!)) continue;
    let m = i + 1;
    if (formula[m] === "'") m++;
    const p = stop[Math.min(m, n)]!;
    if (p < n && (formula[p] === '!' || (formula[p] === "'" && formula[p + 1] === '!'))) return true;
  }
  return false;
}

/**
 * Partie XML d'un paquet OOXML. Classeurs : liaisons externes (DDE, OLE), connexions de données, formules et noms
 * définis qui lisent une source externe. Présentations : actions qui lancent un programme, une macro ou un objet
 * (`ppaction://` hors navigation, au clic comme au survol), contrôles ActiveX (`p:control`).
 */
function scanOoxmlPart(part: string, root: XmlElement, add: (m: string) => void): void {
  walkResolved(root, (name, attrs, e) => {
    const [ns, local] = split(name);
    if (SML.has(ns)) {
      if (local === 'ddeLink') add(`Liaison DDE (${part} : ${attrs.get('ddeService') ?? '?'}|${attrs.get('ddeTopic') ?? '?'}) : mise à jour depuis un autre programme.`);
      if (local === 'oleLink') add(`Liaison OLE (${part}${attrs.get('progId') ? ` : ${attrs.get('progId')}` : ''}) : mise à jour depuis un autre programme.`);
      if (local === 'connection') {
        const inner = e.children.filter((c): c is XmlElement => c.type === 'element').map((c) => c.name.replace(/^.*:/, ''));
        add(`Connexion de données (${part} : ${attrs.get('name') ?? attrs.get('id') ?? '?'}${inner.length ? `, ${inner.join(', ')}` : ''}) : le tableur peut lire une source externe à l’ouverture ou à l’actualisation.`);
      }
      if (local === 'f' || local === 'definedName') {
        const formula = e.children.map((c) => (c.type === 'text' ? decodeXml(c.raw) : '')).join('');
        if (externalFormula(formula)) {
          const where = local === 'definedName' ? `${part}, nom « ${attrs.get('name') ?? '?'} »` : part;
          add(`Formule qui lit une source externe (${where} : =${formula.slice(0, 120)}).`);
        }
      }
    }
    // Tout élément DrawingML qui porte une action (`hlinkClick`, `hlinkHover`, `hlinkMouseOver` d'un texte… : M2R1-L-3).
    if (DML.has(ns) && attrs.has('action')) {
      const action = (attrs.get('action') ?? '').trim();
      if (/^ppaction:\/\//i.test(action) && !NAVIGATION_ACTION.test(action)) {
        add(`Action qui lance un programme, une macro ou un objet (${part} : ${action.slice(0, 120)}) : la présentation peut l’exécuter au clic ou au survol.`);
      }
    }
    if (PML.has(ns) && local === 'control') add(`Contrôle ActiveX (${part}${attrs.get('name') ? ` : ${attrs.get('name')}` : ''}).`);
  });
}

/* ------------------------------------------------------------------ Paquets ODF (lot FMT-1, relance 1) */

/** Parties d'un paquet ODF dont le texte est analysé pour repérer le contenu actif : toutes les parties XML. */
/** Parties XML d'un paquet ODF, ou document à plat entier (`.fodt`, `.fods`, `.fodp`, `.fodg` : mission 3 de L). */
export const ODF_ACTIVE_CONTENT_PARTS = /\.(xml|fodt|fods|fodp|fodg)$/i;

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
  xforms: 'http://www.w3.org/2002/xforms',
  library: 'http://openoffice.org/2000/library',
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
const OBJECTS = new Set([q('draw', 'object'), q('draw', 'object-ole')]);

/**
 * Adresse interne au paquet : relative, sans schéma, et qui ne sort pas du paquet une fois `\` ramené à `/` et les
 * segments `.` et `..` résolus (`Pictures/../../x` sort du paquet : externe ; relance 2, R1-L-2).
 */
export function internalHref(href: string): boolean {
  const h = href.trim().replace(/\\/g, '/');
  if (h === '' || h.startsWith('#')) return true;
  if (/^[a-z][a-z0-9+.-]*:/i.test(h) || h.startsWith('/')) return false;
  let depth = 0;
  for (const seg of h.split('#')[0]!.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      if (--depth < 0) return false;
    } else depth++;
  }
  return true;
}
const scriptValue = (v: string) => /^\s*(vnd\.sun\.star\.script|macro):/i.test(v);
/** Valeur d'attribut d'un formulaire qui désigne une ressource hors du paquet (réseau, fichier, chemin absolu). */
const externalAddress = (v: string) => /^\s*((https?|s?ftp|file|smb|webdav|davs?|ldaps?|jdbc|sdbc):|\/\/|\\\\|[a-z]:[\\/])/i.test(v);

/**
 * Contenu actif d'un paquet ODF (`.odt`, `.ott`…), sur le XML ANALYSÉ par `xml.ts` (espaces de noms résolus quel que
 * soit le préfixe et ramenés à la version 1.0, entités décodées, déclaration de type sans sous-ensemble interne
 * tolérée) : macros (bibliothèques Basic ou scripts, script en ligne, macros liées à un événement, lancées par un
 * lien, un clic `text:execute-macro` ou toute valeur `vnd.sun.star.script:`/`macro:`), objets incorporés (par lien ou
 * données en ligne), applets et greffons, parties chiffrées, et TOUTE adresse externe hors lien cliquable (images,
 * images de fond ou de remplissage, cadres flottants, objets, sections et tableaux liés, modèle attaché), ressources
 * des formulaires (adresses externes, sources de données, instances XForms), liaisons DDE. Une partie XML illisible
 * est signalée : son contenu actif n'est pas vérifiable ; une partie vide ne l'est pas. Rien n'est exécuté.
 */
export function findOdfActiveContent(parts: PackagePart[]): string[] {
  const found: string[] = [];
  const add = (m: string) => {
    if (!found.includes(m)) found.push(m);
  };
  const macros = parts.map((p) => p.name).filter((n) => /^(Basic|Scripts|Dialogs)\//.test(n) && !n.endsWith('/') && !ODF_LIBRARY_INDEX.test(n));
  if (macros.length) add(`Macros (${macros.join(', ')}) : du code que l’application qui ouvre le fichier peut exécuter.`);
  for (const p of parts) {
    if (!ODF_ACTIVE_CONTENT_PARTS.test(p.name)) continue;
    const root = parsedPart(p, add);
    if (root) scanOdfPart(p.name, root, add);
  }
  return found;
}

function scanOdfPart(part: string, root: XmlElement, add: (m: string) => void): void {
  walkResolved(root, (name, attrs, e, parent, path) => {
    const inForms = path.includes(q('office', 'forms'));
    const href = attrs.get(q('xlink', 'href'))?.trim();

    if (EVENT_LISTENERS.has(name)) add(`Macro liée à un événement (${part}${attrs.get(q('script', 'event-name')) ? ` : ${attrs.get(q('script', 'event-name'))}` : ''}).`);
    if (name === q('office', 'script')) add(`Script en ligne (${part}${attrs.get(q('script', 'language')) ? ` : ${attrs.get(q('script', 'language'))}` : ''}) : du code que l’application qui ouvre le fichier peut exécuter.`);
    if (name === q('text', 'execute-macro')) add(`Macro lancée par un clic (${part}${attrs.get(q('text', 'name')) ? ` : ${attrs.get(q('text', 'name'))}` : ''}).`);
    // Bibliothèque de macros ou de boîtes de dialogue liée (chargée hors du document, variables de chemin comprises) : R2-L-6.
    if (name === q('library', 'library') && attrs.get(q('library', 'link'))?.trim() === 'true') {
      add(`Bibliothèque de macros liée hors du document (${part} : ${attrs.get(q('library', 'name')) ?? '?'}${href ? ` → ${href}` : ''}).`);
    }
    if (name === q('draw', 'applet')) add(`Applet incorporé (${part}).`);
    if (name === q('draw', 'plugin')) add(`Greffon incorporé (${part}).`);
    if (DDE.has(name)) add(`Liaison DDE (${part}) : mise à jour depuis un autre programme.`);
    // Classeurs ODF (mission 2 de L) : plages liées à une base de données, formules qui lisent une source externe.
    if (name === q('table', 'database-source-sql') || name === q('table', 'database-source-query') || name === q('table', 'database-source-table')) {
      add(`Connexion de données (${part} : base « ${attrs.get(q('table', 'database-name')) ?? '?'} ») : le tableur peut lire une source externe.`);
    }
    const formula = attrs.get(q('table', 'formula'));
    if (formula && /\b(DDE|WEBSERVICE)\s*\(/i.test(formula)) add(`Formule qui lit une source externe (${part} : ${formula.slice(0, 120)}).`);
    if (name === q('manifest', 'encryption-data')) {
      const path = parent ? decodeXml(parent.attrs.find((a) => a.name.endsWith(':full-path'))?.raw ?? '') : '';
      add(`Partie chiffrée (${path || part}) : son contenu n’est pas vérifiable.`);
    }
    if (OBJECTS.has(name) && !href) add(`Objet incorporé en ligne (${part}, ${e.name}) : il peut contenir un programme ou un autre fichier.`);
    if (name === q('xforms', 'instance') && attrs.get('src')?.trim()) add(`Instance XForms chargée à l’ouverture (${attrs.get('src')!.trim()}).`);
    if (name === q('form', 'form') && attrs.get(q('form', 'datasource'))?.trim()) add(`Formulaire lié à une source de données (${attrs.get(q('form', 'datasource'))!.trim()}).`);
    // Toute valeur qui lance une macro (menus, barres d'outils, liens, propriétés), quel que soit l'attribut.
    for (const v of attrs.values()) if (scriptValue(v)) add(`Lien qui lance une macro (${v.trim()}).`);
    const formImage = attrs.get(q('form', 'image-data'))?.trim();
    if (formImage && !internalHref(formImage)) add(`Ressource externe chargée à l’ouverture (image de formulaire : ${formImage}).`);
    if (inForms && name !== q('xforms', 'instance')) {
      for (const [k, v] of attrs) {
        if (k === q('xlink', 'href') || k === q('form', 'image-data') || k === q('form', 'datasource') || !externalAddress(v)) continue;
        add(`Ressource externe d’un formulaire (${e.name} : ${v.trim()}).`);
      }
    }
    if (href && !scriptValue(href)) {
      if (name === q('meta', 'template')) add(`Ressource externe chargée à l’ouverture (modèle attaché : ${href}).`);
      else if (OBJECTS.has(name) && internalHref(href)) {
        add(`${name === q('draw', 'object-ole') ? 'Objet OLE incorporé' : 'Objet incorporé'} (${href}) : il peut contenir un programme ou un autre fichier.`);
      } else if (name === q('draw', 'floating-frame') && internalHref(href)) add(`Cadre flottant incorporé (${href}).`);
      else if (!HYPERLINKS.has(name) && !internalHref(href)) {
        add(`Ressource externe chargée à l’ouverture (${LINKED_LABELS[name] ?? `adresse externe de ${e.name}`} : ${href}).`);
      }
    }
  });
}
