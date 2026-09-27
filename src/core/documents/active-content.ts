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
