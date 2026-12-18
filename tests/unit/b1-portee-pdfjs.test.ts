/**
 * B1-VISIONNEUSE-DOCUMENTS, étape 3 : la portée de `pdfjs-dist` passe de `renderer/features/meetings/` à
 * `renderer/components/viewer/` **seulement** (règle de dépendance de `scripts/dependency-scopes.mjs`, lue par
 * `scripts/check-boundaries.mjs`). Le script est lancé sur un arbre `src/` témoin.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT = resolve('scripts/check-boundaries.mjs');
let root: string | null = null;
afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true });
  root = null;
});

function check(files: Record<string, string>): { status: number | null; out: string } {
  root = mkdtempSync(join(tmpdir(), 'portee-pdfjs-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  // Copie réduite du dépôt : aucune exception déclarée (les exceptions de main citent des fichiers absents ici, D-426).
  writeFileSync(join(root, 'exceptions.json'), '[]');
  const r = spawnSync(process.execPath, [SCRIPT, '--exceptions', join(root, 'exceptions.json')], { cwd: root, encoding: 'utf8' });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

const NAMED = "import { getDocument } from 'pdfjs-dist';\nexport const x = getDocument;\n";
const WORKER = "import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';\nexport const x = workerUrl;\n";

describe('portée de pdfjs-dist', () => {
  it.each([
    ['import nominatif', NAMED],
    ['forme ?url du worker', WORKER],
  ])('accepté sous renderer/components/viewer/ (%s)', (_l, text) => {
    expect(check({ 'src/renderer/components/viewer/SlidePage.tsx': text }).status).toBe(0);
  });

  it.each([
    'src/renderer/features/meetings/SlidePage.tsx',
    'src/renderer/features/documents/DocumentViewerPanel.tsx',
    'src/renderer/components/ui.tsx',
    'src/renderer/components/viewerx/Autre.tsx',
    'src/core/documents/x.ts',
    'src/backend/modules/documents/x.ts',
  ])('refusé dans %s', (path) => {
    for (const text of [NAMED, WORKER]) {
      const r = check({ [path]: text });
      expect(r.status, `${path}\n${r.out}`).toBe(1);
      expect(r.out).toMatch(/pdfjs-dist/);
    }
  });

  it('le message nomme la nouvelle portée', () => {
    expect(check({ 'src/renderer/features/meetings/SlidePage.tsx': NAMED }).out).toContain('renderer/components/viewer/');
  });
});
