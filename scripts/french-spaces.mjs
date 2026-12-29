/**
 * UXI-19 (D-903) : une ponctuation double, un guillemet, « % » ou « € » ne passe jamais seul à la ligne. À la construction de l'interface, les
 * espaces ordinaires qui les précèdent (ou suivent « ) deviennent insécables dans les textes écrits entre les balises des écrans.
 *
 * Seuls ces textes changent : ni une donnée, ni une valeur, ni une chaîne du code, ni un champ de saisie. Le code source garde ses espaces
 * ordinaires, plus faciles à lire et à chercher.
 */
const NBSP = '\u00a0';
/** Éléments dont le texte est une valeur ou un exemple exact. */
const EXACT = new Set(['code', 'pre', 'kbd', 'option', 'textarea', 'style', 'script']);

export const tieText = (text) =>
  text
    .replace(/(?<=\S|^) (?=[:;?!»%€](?:\s|$|[.,)]))/g, NBSP)
    .replace(/« (?=\S|$)/g, `«${NBSP}`);

/** Rend le code avec ses textes d'écran corrigés, ou `null` si rien ne change. */
export function tieJsx(code, ast) {
  const edits = [];
  const walk = (node, exact) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach((n) => walk(n, exact));
    if (node.type === 'JSXText' && !exact) {
      const raw = code.slice(node.start, node.end);
      const tied = tieText(raw);
      if (tied !== raw) edits.push([node.start, node.end, tied]);
      return;
    }
    const inside = exact || (node.type === 'JSXElement' && EXACT.has(node.openingElement?.name?.name));
    for (const key in node) if (key !== 'parent') walk(node[key], inside);
  };
  walk(ast, false);
  if (edits.length === 0) return null;
  let out = code;
  for (const [start, end, text] of edits.sort((a, b) => b[0] - a[0])) out = out.slice(0, start) + text + out.slice(end);
  return out;
}

/** Extension de Vite ; chaque remplacement garde la longueur du texte : la carte des sources reste juste. */
export function frenchSpaces() {
  return {
    name: 'project-os-espaces-insecables',
    enforce: 'pre',
    transform(code, id) {
      if (!/\/src\/renderer\/.*\.tsx$/.test(id.replaceAll('\\', '/'))) return null;
      const tied = tieJsx(code, this.parse(code, { lang: 'tsx' }));
      return tied === null ? null : { code: tied, map: null };
    },
  };
}
