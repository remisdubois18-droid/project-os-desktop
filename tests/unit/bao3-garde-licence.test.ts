/**
 * BAO-3 — gardes de licence et de l'édition gratuite de SVAR React Gantt (`docs/DEPENDENCIES.md`, revue du 2026-11-18).
 * - Aucun paquet PRO ni commercial de SVAR dans le verrou ; tous les paquets `@svar-ui/*` sous MIT ; version exacte, en `devDependencies` (D-226).
 * - Les sources de `projects/gantt/` n'emploient aucune propriété de l'édition PRO (`criticalPath`, `schedule`, `baselines`, et les voisines `slack`,
 *   `calendars`, `splitTasks`, `sCurve`, `summary`, `undo`), aucun thème « Willow » / « Material », aucune feuille complète (`all.css`), aucun éditeur.
 * - La feuille importée (`style.css`) n'a ni `@font-face` ni adresse extérieure.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')) as { packages: Record<string, { version?: string; license?: string; dev?: boolean }> };
const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
const dir = 'src/renderer/features/projects/gantt';
const sources = readdirSync(dir)
  .filter((f) => /\.(ts|tsx|css)$/.test(f))
  .map((f) => ({ f, text: readFileSync(join(dir, f), 'utf8') }));
const code = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('SVAR React Gantt : édition gratuite seulement', () => {
  it('aucun paquet PRO ni commercial de SVAR dans le verrou ; tout @svar-ui sous MIT', () => {
    const svar = Object.entries(lock.packages).filter(([k]) => /node_modules\/@svar-ui\//.test(k));
    expect(svar.length).toBeGreaterThan(20);
    for (const [k, v] of svar) {
      expect(k.split('/').pop(), k).not.toMatch(/(^|-)pro($|-)|commercial|enterprise|trial|licen[cs]e/i);
      expect(v.license, k).toBe('MIT');
    }
    // Aucun autre paquet d'un éditeur de Gantt payant.
    expect(Object.keys(lock.packages).filter((k) => /svar|dhtmlx|bryntum/i.test(k) && !/node_modules\/@svar-ui\//.test(k))).toEqual([]);
  });

  it('version exacte, en devDependencies seulement (regroupé, jamais copié dans app.asar)', () => {
    // OPS-R02 : version lue dans package.json (exacte), jamais recopiée ici.
    const declared = pkg.devDependencies?.['@svar-ui/react-gantt'];
    expect(declared).toMatch(/^\d+\.\d+\.\d+$/);
    expect(pkg.dependencies?.['@svar-ui/react-gantt']).toBeUndefined();
    expect(lock.packages['node_modules/@svar-ui/react-gantt']?.version).toBe(declared);
  });

  it('aucune propriété PRO, aucun thème codé en dur, aucune feuille complète, aucun éditeur dans les sources de la vue', () => {
    expect(sources.length).toBeGreaterThan(3);
    for (const { f, text } of sources) {
      const c = code(text);
      for (const word of ['criticalPath', 'schedule', 'baselines', 'slack', 'calendars', 'splitTasks', 'sCurve', 'summary', 'undo=', 'Willow', 'WillowDark', 'Material', 'all.css', 'Editor', 'Toolbar', 'ContextMenu', 'fonts=']) {
        // `criticalPath` n'est permis que comme fonction du noyau (import de `core/domain/critical-path`).
        const allowed = word === 'criticalPath' ? c.replace(/import \{[^}]*\} from '[^']*critical-path';/g, '').replace(/criticalPath\(\{/g, '') : c;
        const pattern = /^\w+$/.test(word) ? new RegExp(`\\b${word}\\b`) : new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
        expect(pattern.test(allowed), `${f} : ${word}`).toBe(false);
      }
      for (const m of c.matchAll(/from '(@svar-ui\/[^']+)'|import '(@svar-ui\/[^']+)'/g)) expect(['@svar-ui/react-gantt', '@svar-ui/react-gantt/style.css']).toContain(m[1] ?? m[2]);
    }
  });

  it('la feuille importée n’a ni police chargée ni adresse extérieure', () => {
    const css = readFileSync('node_modules/@svar-ui/react-gantt/dist/index.css', 'utf8');
    expect(css).not.toContain('@font-face');
    expect(css).not.toMatch(/url\(\s*['"]?https?:/);
    expect(css).not.toContain('cdn.svar.dev');
    const ours = readFileSync(join(dir, 'gantt.css'), 'utf8');
    // Seul import : la feuille du composant, rangée dans la couche « tiers » (docs/ergonomie/CHARTE.md, « Couches »).
    expect([...code(ours).matchAll(/@import[^;]*;/g)].map((m) => m[0])).toEqual(["@import '@svar-ui/react-gantt/style.css' layer(tiers);"]);
    expect(code(ours)).not.toMatch(/url\(|@font-face|https?:/);
  });
});
