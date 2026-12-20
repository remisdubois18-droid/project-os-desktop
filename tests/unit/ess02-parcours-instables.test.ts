/**
 * ESS-02 (audit du 2026-12-18, chantier S5) : sur GitHub, un parcours d'écran rouge est relancé une fois, et une seule ;
 * vert à la relance, il est « instable » et nommé dans le journal et le résumé du passage (`scripts/ci/parcours-instables.mjs`).
 * Le relevé ci-dessous reprend la forme du relevé JSON de Playwright (produit le 18/12/2026 avec `--retries=1 --reporter=list,json`).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { instables, rapport } from '../../scripts/ci/parcours-instables.mjs';

const resultat = (status: string, retry: number, message?: string) => ({ status, retry, ...(message ? { error: { message } } : {}) });
const releve = {
  suites: [
    {
      title: 'mandat-b3-notes.spec.ts',
      file: 'mandat-b3-notes.spec.ts',
      specs: [
        { title: 'diaporama d’un point', file: 'mandat-b3-notes.spec.ts', line: 70, tests: [{ status: 'flaky', results: [resultat('timedOut', 0, '\u001b[31mTimeoutError: locator.check: Timeout 30000ms exceeded.\u001b[39m\nCall log:'), resultat('passed', 1)] }] },
        { title: 'stable', file: 'mandat-b3-notes.spec.ts', line: 200, tests: [{ status: 'expected', results: [resultat('passed', 0)] }] },
      ],
      suites: [
        {
          title: 'groupe',
          file: 'mandat-b3-notes.spec.ts',
          specs: [{ title: 'imbriqué', file: 'mandat-b3-notes.spec.ts', line: 210, tests: [{ status: 'flaky', results: [resultat('failed', 0, '\n\nError: expect(locator).toBeVisible() failed'), resultat('passed', 1)] }] }],
        },
      ],
    },
    {
      title: 'tl3-filtres-complets.spec.ts',
      file: 'tl3-filtres-complets.spec.ts',
      specs: [{ title: 'rouge deux fois', file: 'tl3-filtres-complets.spec.ts', line: 396, tests: [{ status: 'unexpected', results: [resultat('failed', 0, 'Error: a'), resultat('failed', 1, 'Error: a')] }] }],
    },
  ],
};

describe('parcours instables', () => {
  it('seuls les parcours rouges puis verts à la relance sont nommés, avec le message du premier essai sans couleurs', () => {
    expect(instables(releve)).toEqual([
      { lieu: 'tests/e2e/mandat-b3-notes.spec.ts:70', titre: 'diaporama d’un point', erreur: 'TimeoutError: locator.check: Timeout 30000ms exceeded.' },
      { lieu: 'tests/e2e/mandat-b3-notes.spec.ts:210', titre: 'groupe › imbriqué', erreur: 'Error: expect(locator).toBeVisible() failed' },
    ]);
  });
  it('un parcours rouge aux deux essais n’est pas « instable » (le passage reste rouge)', () => {
    expect(instables(releve).map((p) => p.titre)).not.toContain('rouge deux fois');
  });
  it('avertissement GitHub par parcours instable et résumé du passage ; rien d’instable : une phrase, pas de résumé', () => {
    const r = rapport(instables(releve));
    expect(r.journal).toHaveLength(2);
    expect(r.journal[0]).toBe('::warning file=tests/e2e/mandat-b3-notes.spec.ts,line=70,title=Parcours instable::diaporama d’un point — rouge au premier essai, vert à la relance. Premier essai : TimeoutError: locator.check: Timeout 30000ms exceeded.');
    expect(r.resume).toContain('### Parcours instables : 2');
    expect(r.resume).toContain('- `tests/e2e/mandat-b3-notes.spec.ts:210` groupe › imbriqué — premier essai : Error: expect(locator).toBeVisible() failed');
    expect(rapport([])).toEqual({ journal: ['Parcours instables : aucun (aucun parcours rouge puis vert à la relance).'], resume: '' });
  });
  it('relevé vide ou inattendu : aucun parcours, sans erreur', () => {
    expect(instables({})).toEqual([]);
    expect(instables(null)).toEqual([]);
  });
  it('le workflow relance une fois, une seule, et lit le relevé même quand la part est rouge', () => {
    const wf = readFileSync('.github/workflows/parcours-ecran.yml', 'utf8');
    expect(wf).toMatch(/run-e2e\.mjs --shard=\$\{\{ matrix\.part \}\}\/8 --trace off --retries=1 --reporter=list,json/);
    expect(wf).toContain('PLAYWRIGHT_JSON_OUTPUT_NAME: ${{ github.workspace }}/test-results/parcours.json');
    expect(wf).toMatch(/if: \$\{\{ always\(\) \}\}\n\s+run: node scripts\/ci\/parcours-instables\.mjs "\$GITHUB_WORKSPACE\/test-results\/parcours\.json"/);
    // Jamais en local : la configuration commune ne relance rien.
    expect(readFileSync('playwright.config.ts', 'utf8')).not.toMatch(/retries/);
  });
});
