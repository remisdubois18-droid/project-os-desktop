/**
 * EDITEUR — balayage des sources de l'éditeur riche : aucun HTML écrit ni lu, aucun paquet Lexical qui lit du HTML ou un format
 * caché, aucun lien posé par un attribut. Même forme que `t7-texte-riche-balayage.test.ts`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = 'src/renderer/components/rich-editor';
function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}
const SOURCES = [...filesUnder(DIR).filter((f) => /\.(ts|tsx)$/.test(f)), 'src/core/domain/rich-text-links.ts'].filter((f) => existsSync(f));
const allSources = (dir: string): string[] => filesUnder(dir).filter((f) => /\.(ts|tsx|mts|mjs)$/.test(f));

describe('EDITEUR : aucun HTML écrit ni lu dans l’éditeur riche', () => {
  it('le dossier de l’éditeur existe et porte la conversion', () => {
    expect(SOURCES).toContain(join(DIR, 'marks-lexical.ts'));
    expect(SOURCES).toContain(join(DIR, 'marks-text.ts'));
  });
  for (const f of SOURCES) {
    it(f, () => {
      const src = readFileSync(f, 'utf8');
      expect(src).not.toMatch(/dangerouslySetInnerHTML|innerHTML|insertAdjacentHTML|outerHTML|document\.write|<a\s|<img\s|createElement\(\s*['"](a|img|script|iframe|object|embed)['"]/);
      expect(src).not.toMatch(/DOMParser|\$generateNodesFromDOM|\$generateHtmlFromNodes|\$insertDataTransferFor|\$insertGeneratedNodes/);
      // Presse-papiers et dépôt : le seul type lu ou écrit est `text/plain`, écrit en toutes lettres à l'appel.
      expect(src).not.toMatch(/getData\((?!'text\/plain'\))/);
      expect(src).not.toMatch(/setData\((?!'text\/plain', )/);
      expect(src).not.toMatch(/clipboardData\.(items|files|types)|dataTransfer\.(items|files)|navigator\.clipboard/);
      expect(src).not.toMatch(/['"]text\/html['"]|application\/x-lexical-editor/);
      // Aucun attribut d'adresse posé dans la page : ni en JSX, ni par le DOM. (Lire `url.href` ou comparer deux adresses reste permis.)
      expect(src).not.toMatch(/\bhref=["'{]|setAttribute\(\s*['"](href|src|xlink:href|action|formaction)['"]|\.(href|src)\s*=(?!=)|\bwindow\.open\b|location\.(assign|replace)/);
      expect(src).not.toMatch(/from ['"]@lexical\/(markdown|html|yjs|clipboard|link|react)(\/[^'"]*)?['"]/);
      expect(src).not.toMatch(/process\.env|import\.meta\.env/);
    });
  }
});

describe('EDITEUR : paquets Lexical interdits, dans tout le dépôt', () => {
  it('aucun import de @lexical/markdown, @lexical/html, @lexical/yjs ni @lexical/clipboard dans src/', () => {
    for (const f of allSources('src')) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/['"]@lexical\/(markdown|html|yjs|clipboard)(\/[^'"]*)?['"]/);
    }
  });
  it('Lexical n’est importé que par le dossier de l’éditeur', () => {
    for (const f of allSources('src')) {
      if (f.replace(/\\/g, '/').startsWith(DIR)) continue;
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/from ['"](lexical|@lexical\/[^'"]+)['"]/);
    }
  });
  it('seuls quatre paquets Lexical sont déclarés, en version exacte, hors des dépendances d’exécution', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { dependencies?: Record<string, string>; devDependencies: Record<string, string> };
    const declared = Object.entries(pkg.devDependencies).filter(([name]) => name === 'lexical' || name.startsWith('@lexical/'));
    expect(declared.map(([name]) => name).sort()).toEqual(['@lexical/history', '@lexical/list', '@lexical/rich-text', 'lexical']);
    // OPS-R02 : version lue dans package.json, exacte et commune aux quatre paquets (jamais un numéro recopié ici).
    const versions = new Set(declared.map(([, version]) => version));
    expect(versions.size).toBe(1);
    expect([...versions][0]).toMatch(/^\d+\.\d+\.\d+$/);
    expect(Object.keys(pkg.dependencies ?? {}).filter((name) => name.includes('lexical'))).toEqual([]);
  });
});
