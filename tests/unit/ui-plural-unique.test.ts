/**
 * Chantier U, R10 (revue du moment A, NOUVEAU-UA-5 ; moment C MC69-U-8) : une seule `plural()` pour l'interface
 * (`src/renderer/components/text.ts`). Pour chaque fichier d'interface attribué à U (fiche, « Fichiers attribués »),
 * listé un par un : aucune copie locale de `plural()` et aucun pluriel « (s) » dans les textes, sauf exceptions
 * motivées.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Dossiers entièrement attribués à U. */
const U_DIRS = [
  'src/renderer/components',
  'src/renderer/shell/menu',
  'src/renderer/features/meetings',
  'src/renderer/features/portfolio',
  'src/renderer/features/raid',
  'src/renderer/features/finance',
  'src/renderer/features/history',
  'src/renderer/features/backup',
  'src/renderer/features/my-work',
  'src/renderer/features/help',
];

/** Fichiers attribués à U un par un (hors dossiers ci-dessus). */
const U_FILES = [
  'src/renderer/shell/WorkspaceLayout.tsx',
  'src/renderer/shell/navigation.tsx',
  'src/renderer/shell/Welcome.tsx',
  'src/renderer/shell/welcome-actions.tsx',
  ...['ProjectPage', 'ProjectsPage', 'CockpitView', 'ItemEditor', 'ProjectSheet', 'FormSections', 'NewProjectWizard', 'StateBadge', 'ClosurePanel', 'MigrationPanel', 'ProposalsTab'].map(
    (f) => `src/renderer/features/projects/${f}.tsx`,
  ),
  ...['CalendarView', 'CalendarGrid', 'KanbanView', 'ListView', 'TimelineView'].map((f) => `src/renderer/features/projects/views/${f}.tsx`),
];

/**
 * Pluriels « (s) » gardés, avec leur motif : texte attendu tel quel par un essai d'un autre responsable.
 * `portfolio-export-vsdx.spec.ts` (coordination) attend « 2 élément(s), 1 dépendance(s) ».
 */
const KEPT: Record<string, number> = {};

/**
 * « (s) » collé à un mot qui finit par une minuscule (« élément(s) », « retard (élément(s)) »). Exclus : un mot précédé
 * d'un point ou d'un caractère de mot (« x.has(s) ») et les appels de code nommés (`Set`, `has`, `add`, `delete`, `get`,
 * `push`, `includes`, `map`, `filter`, `find`) d'une variable `s` (MC71-UB-5, MC72-U-6), et tout appel d'une fonction
 * au nom en casse chameau (`markOf(s)`, `outlookColumns(s)` ; intégration D-260) : un mot français n'a pas de majuscule en son milieu.
 */
const PLURAL_IN_TEXT = /(?<![.\w])(?!(?:Set|has|add|delete|get|push|includes|map|filter|find)\(s\))(?!\p{L}+\p{Lu}\p{L}*\(s\))[\p{L}]*\p{Ll}\(s\)/gu;

/** Lignes de garde : pluriels « (s) » qui doivent être trouvés, et appels de code qui ne doivent pas l'être. */
export const PLURAL_SAMPLES = { found: ['0 élément(s)', 'retard (élément(s))', '`${n} risque(s) ouvert(s)`'], ignored: ['const n = new Set(s);', 'x.has(s)', 'list.filter((s) => s)', 'out += markOf(s);', 'const cols = outlookColumns(s);'] };

function files(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.tsx?$/.test(name) ? [path] : [];
  });
}

const all = [...U_DIRS.flatMap(files), ...U_FILES];

describe('plural unique et pluriels accordés (R10)', () => {
  it('la règle de recherche trouve les pluriels « (s) » et ignore les appels de code', () => {
    for (const text of PLURAL_SAMPLES.found) expect(text.match(PLURAL_IN_TEXT)?.length ?? 0, text).toBeGreaterThan(0);
    for (const text of PLURAL_SAMPLES.ignored) expect(text.match(PLURAL_IN_TEXT), text).toBeNull();
  });

  it('aucun pluriel écrit à la main (« > 1 ? \'s\' ») dans les fichiers de U', () => {
    const found = all.filter((f) => />\s*1\s*\?\s*'s'/.test(readFileSync(f, 'utf8')));
    expect(found).toEqual([]);
  });

  it('les fichiers listés existent', () => {
    expect(U_FILES.filter((f) => !existsSync(f))).toEqual([]);
  });

  it('aucune copie locale de plural() dans les fichiers de U', () => {
    const copies = all.filter((f) => !f.endsWith('components/text.ts') && /(const|function)\s+plural\b/.test(readFileSync(f, 'utf8')));
    expect(copies).toEqual([]);
  });

  it('aucun « (s) » dans les textes des fichiers de U, hors exceptions motivées', () => {
    const found = all
      .map((f) => [f, (readFileSync(f, 'utf8').match(PLURAL_IN_TEXT) ?? []).length] as const)
      .filter(([f, n]) => n > (KEPT[f.replaceAll('\\', '/')] ?? 0))
      .map(([f, n]) => `${f} : ${n}`);
    expect(found).toEqual([]);
  });
});
