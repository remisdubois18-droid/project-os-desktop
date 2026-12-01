/**
 * EQUIPE-DROITS, étape 1b-suite, point 1 (demande 1b-R1-D2 ; CH-12 : une seule définition) — l'aide commune des écrans « le compte lit
 * chaque élément du projet » a son fichier propre, `src/renderer/features/projects/reads-each-item.ts`. Chaque nom n'est défini qu'une
 * fois dans l'interface, n'est jamais réexporté d'un autre fichier, et l'ancien rangement (`views/use-sort-state.ts`,
 * `project-trash-model.ts`) ne le porte plus. Lecture des sources seulement : le comportement reste essayé par `equipe-droits-1b-r1-*`.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const RENDERER = join(ROOT, 'src', 'renderer');
const HOME = 'src/renderer/features/projects/reads-each-item.ts';

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sources(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));
}
const files = sources(RENDERER).map((path) => ({ path: relative(ROOT, path).split(sep).join('/'), text: readFileSync(path, 'utf8') }));

/** Fichiers de l'interface qui définissent `name` (fonction ou constante, exportée ou non) ou le réexportent. */
function definers(name: string): string[] {
  const defined = new RegExp(`\\b(?:function|const|let|var)\\s+${name}\\b`);
  const reexported = new RegExp(`\\bexport\\s*(?:type\\s*)?\\{[^}]*\\b${name}\\b[^}]*\\}|\\bexport\\s*\\*\\s*from\\s*['"][^'"]*reads-each-item['"]`);
  return files.filter((f) => defined.test(f.text) || reexported.test(f.text)).map((f) => f.path);
}

describe('1b-suite, point 1 : l’aide « lit chaque élément » a son fichier propre', () => {
  it.each(['readsEachItem', 'useReadsEachItem', 'readItemCountLabel'])('%s : une seule définition, dans reads-each-item.ts, aucune réexportation', (name) => {
    expect(definers(name)).toEqual([HOME]);
  });

  it('les écrans importent l’aide de son fichier, jamais de l’ancien rangement', () => {
    const importsFrom = (f: { text: string }, module: RegExp): string[] =>
      [...f.text.matchAll(/import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*'([^']+)'/g)].filter((m) => module.test(m[2]!)).flatMap((m) => m[1]!.split(',').map((n) => n.trim()));
    for (const f of files) {
      expect(importsFrom(f, /use-sort-state$/).filter((n) => /^(readsEachItem|useReadsEachItem)$/.test(n)), f.path).toEqual([]);
      expect(importsFrom(f, /project-trash-model$/).filter((n) => n === 'readItemCountLabel'), f.path).toEqual([]);
    }
    // Les six écrans du constat 1, `ProjectPage.tsx` (libellé) et les deux anciens rangements lisent le fichier propre.
    const readers = files.filter((f) => importsFrom(f, /reads-each-item$/).length > 0).map((f) => f.path.replace('src/renderer/features/', ''));
    for (const expected of ['projects/ProjectTrashPanel.tsx', 'projects/views/KanbanView.tsx', 'projects/BaselinesTab.tsx', 'projects/ProjectPage.tsx', 'projects/CockpitView.tsx', 'analyses/data.ts', 'projects/project-trash-model.ts', 'projects/views/use-sort-state.ts']) {
      expect(readers).toContain(expected);
    }
  });

  it('la phrase du tableau reste dans use-sort-state.ts', () => {
    expect(definers('BOARD_PARTIAL_READ')).toEqual(['src/renderer/features/projects/views/use-sort-state.ts']);
  });
});
