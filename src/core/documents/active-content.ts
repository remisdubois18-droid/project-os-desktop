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

/* ------------------------------------------------------------------ Paquets ODF (lot FMT-1) */

/** Parties d'un paquet ODF dont le texte est lu pour repérer le contenu actif. */
export const ODF_ACTIVE_CONTENT_PARTS = /^(content|styles)\.xml$|^META-INF\/manifest\.xml$/;

/** Fichiers d'index des bibliothèques de macros (présents même vides) : pas du code. */
const ODF_LIBRARY_INDEX = /(^|\/)(script|dialog)-l[cb]\.xml$|\.xlb$/i;

function hrefs(text: string, element: string): string[] {
  return [...text.matchAll(new RegExp(`<${element}(?=[\\s/>])[^>]*>`, 'g'))].map((m) => attr(m[0], 'xlink:href') ?? '').filter(Boolean);
}

/** Cible interne au paquet (`Pictures/…`, `./Object 1`) ou externe (chargée à l'ouverture). */
const internalHref = (href: string) => !/^[a-z][a-z0-9+.-]*:/i.test(href) && !href.startsWith('/') && !href.startsWith('../') && !href.startsWith('\\\\');

/**
 * Contenu actif d'un paquet ODF (`.odt`, `.ott`…) : macros (Basic, scripts, macros liées à des événements ou à des
 * liens), objets incorporés, applets et greffons, ressources externes chargées à l'ouverture (images et objets liés,
 * sections liées, liaisons DDE). Mêmes principes que pour l'Office Open XML : rien n'est exécuté ; constats lisibles.
 */
export function findOdfActiveContent(parts: PackagePart[]): string[] {
  const found: string[] = [];
  const names = parts.map((p) => p.name);
  const macros = names.filter((n) => /^(Basic|Scripts|Dialogs)\//.test(n) && !n.endsWith('/') && !ODF_LIBRARY_INDEX.test(n));
  if (macros.length) found.push(`Macros (${macros.join(', ')}) : du code que le traitement de texte peut exécuter.`);
  const texts = parts.filter((p) => ODF_ACTIVE_CONTENT_PARTS.test(p.name) && p.text);
  for (const p of texts) {
    const text = p.text!;
    if (/<(script|office):event-listener\b/.test(text)) found.push(`Macro liée à un événement (${p.name}).`);
    const scriptLinks = [...text.matchAll(/xlink:href\s*=\s*["']((vnd\.sun\.star\.script|macro):[^"']*)["']/gi)].map((m) => m[1]!);
    if (scriptLinks.length) found.push(`Lien qui lance une macro (${[...new Set(scriptLinks)].join(', ')}).`);
    for (const h of hrefs(text, 'draw:object-ole')) found.push(`Objet OLE incorporé (${h}) : il peut contenir un programme ou un autre fichier.`);
    for (const h of hrefs(text, 'draw:object')) {
      found.push(internalHref(h) ? `Objet incorporé (${h}) : il peut contenir un programme ou un autre fichier.` : `Ressource externe chargée à l’ouverture (objet lié : ${h}).`);
    }
    for (const tag of ['draw:applet', 'draw:plugin']) if (new RegExp(`<${tag}(?=[\\s/>])`).test(text)) found.push(`${tag === 'draw:applet' ? 'Applet' : 'Greffon'} incorporé (${p.name}).`);
    for (const h of hrefs(text, 'draw:image')) if (!internalHref(h)) found.push(`Ressource externe chargée à l’ouverture (image liée : ${h}).`);
    for (const h of hrefs(text, 'text:section-source')) found.push(`Ressource externe chargée à l’ouverture (section liée : ${h}).`);
    if (/<(office:dde-source|text:dde-connection-decl)\b/.test(text)) found.push(`Liaison DDE (${p.name}) : mise à jour depuis un autre programme.`);
  }
  return found;
}
