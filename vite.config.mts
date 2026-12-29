import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { fileURLToPath } from 'node:url';
import { frenchSpaces } from './scripts/french-spaces.mjs';

/**
 * Politique de contenu de l'application construite : la source du serveur de développement (`ws://localhost:5173`,
 * rechargement à chaud) n'est gardée qu'en développement (revue de l'ADR-N8, ADRN8-15). Échec explicite si la politique
 * de `src/renderer/index.html` ne la contient plus sous cette forme (les deux restent alignées).
 */
const DEV_CONNECT_SOURCE = ' ws://localhost:5173';
const productionCsp: Plugin = {
  name: 'project-os-production-csp',
  apply: 'build',
  transformIndexHtml(html) {
    if (!html.includes(`connect-src 'self'${DEV_CONNECT_SOURCE};`)) throw new Error('Politique de contenu : source de développement introuvable dans index.html.');
    return html.replace(DEV_CONNECT_SOURCE, '');
  },
};

/**
 * Écrans chargés à la demande (US-018, D-327) : le code d'un écran déclaré par `lazyScreen(() => import('./X'), 'X')` est un
 * morceau à part, mais ses feuilles de style restent lues au démarrage, **à la place qu'avait l'import de l'écran** : la
 * déclaration remplace l'ancien `import { X } from './X'` à la même ligne, et une importation de ses seules feuilles y est
 * ajoutée. L'ordre de la cascade est ainsi celui du paquet unique d'avant (aucun rendu ne change, aucune classe n'est sans
 * style le temps de lire un morceau). Les feuilles sont prises dans les imports statiques de l'écran et de ses modules, en
 * profondeur et dans l'ordre (comme les rangeait le paquet unique) ; un import dynamique reste un morceau à part.
 */
const LAZY_SCREEN_CALL = /^const \w+ = lazyScreen\(\(\) => import\('([^']+)'\)/gm;
const STYLES_OF = '\0project-os-styles-of:';
const isCss = (id: string) => /\.css(\?|$)/.test(id);
const lazyScreenStyles: Plugin = {
  name: 'project-os-lazy-screen-styles',
  apply: 'build',
  // Sur le source tel qu'écrit (avant la transformation TypeScript/JSX), où chaque déclaration est seule sur sa ligne.
  enforce: 'pre',
  async transform(code, id) {
    if (!id.includes('/src/renderer/') || !/\.tsx?$/.test(id) || !code.includes('lazyScreen(')) return null;
    // Insertions en tête de la ligne de la déclaration : les numéros de ligne ne bougent pas (carte des sources gardée).
    const inserts: { at: number; text: string }[] = [];
    for (const m of code.matchAll(LAZY_SCREEN_CALL)) {
      const target = await this.resolve(m[1]!, id);
      if (!target) this.error(`Écran chargé à la demande introuvable : ${m[1]} (depuis ${id}).`);
      inserts.push({ at: m.index, text: `import ${JSON.stringify(STYLES_OF + target.id)}; ` });
    }
    let next = code;
    for (const { at, text } of inserts.reverse()) next = next.slice(0, at) + text + next.slice(at);
    return { code: next, map: null };
  },
  resolveId(id) {
    return id.startsWith(STYLES_OF) ? id : null;
  },
  async load(id) {
    if (!id.startsWith(STYLES_OF)) return null;
    const sheets: string[] = [];
    const seen = new Set<string>();
    const visit = async (moduleId: string): Promise<void> => {
      if (seen.has(moduleId)) return;
      seen.add(moduleId);
      if (isCss(moduleId)) {
        sheets.push(moduleId);
        return;
      }
      // Écran déclaré dans le sous-arbre : ses feuilles sont prises à leur place (sans attendre son module de feuilles, qui
      // peut être en cours de chargement : attente circulaire).
      if (moduleId.startsWith(STYLES_OF)) return visit(moduleId.slice(STYLES_OF.length));
      if (moduleId.startsWith('\0') || moduleId.includes('/node_modules/')) return;
      // EFC-01 (audit du 21/12/2026) : `resolveDependencies` attend que les imports du module soient tous résolus. Sans lui,
      // l'assembleur de Vite 8 (Rolldown) rendait parfois `importedIds` encore vide : les feuilles d'un écran manquaient ici,
      // partaient dans son morceau chargé à la demande, et deux constructions du même commit différaient (11 à 34 feuilles).
      const info = await this.load({ id: moduleId, resolveDependencies: true });
      for (const child of info.importedIds) await visit(child);
    };
    await visit(id.slice(STYLES_OF.length));
    return sheets.map((sheet) => `import ${JSON.stringify(sheet)};`).join('\n') || 'export {};';
  },
};

/** Pages d'entrée. `mode: 'quick-add'` : la petite fenêtre d'ajout seule (D-747), posée à côté de l'interface déjà construite. */
const pages = (...names: string[]) => Object.fromEntries(names.map((name) => [name, fileURLToPath(new URL(`src/renderer/${name}.html`, import.meta.url))]));

export default defineConfig(({ mode }) => ({
  root: 'src/renderer',
  base: './',
  plugins: [react(), productionCsp, lazyScreenStyles, frenchSpaces()],
  build: {
    outDir: '../../dist/renderer',
    emptyOutDir: mode !== 'quick-add',
    sourcemap: true,
    target: 'chrome130',
    // Application desktop chargée depuis le disque : un paquet unique est acceptable.
    chunkSizeWarningLimit: 3000,
    // Seconde page d'entrée (SCR-E4) : l'écran public, distinct de l'interface (il n'importe pas `App`).
    rollupOptions: { input: mode === 'quick-add' ? pages('quick-add') : pages('index', 'public') },
  },
  server: { port: 5173, strictPort: true },
}));
