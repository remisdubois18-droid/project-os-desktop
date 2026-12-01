/**
 * BAO-14 M5 (UC-25 ; passage CH-279) — un seul type `ListRestriction`, dérivé du schéma `documents.generate` du contrat.
 *
 * Garde de source : aucune déclaration (interface, alias, type en ligne) de forme `{ typeKey: string; itemIds: string[] }` hors
 * du contrat dans `src/`. Admis : le schéma zod du contrat (il n'a pas cette forme) et le cast de `storedRestriction`
 * (`{ typeKey?: unknown; itemIds?: unknown }`, autre forme). Exclu : `ListRestriction` de `export-scope.ts` (recherche et
 * masquage de la Liste, autre chose).
 *
 * L'égalité des types côté écran (`pvDialogProps`, `GenerateDocumentRequest`) est vérifiée par
 * `tests/unit-web/bao14-type-restriction.test.ts` (sous `npm run typecheck`).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, expectTypeOf, it } from 'vitest';
import type { GenerateParams, ListRestriction } from '../../src/core/contracts/api/documents';
import { campaignRestriction } from '../../src/core/quality/proces-verbal';

const ROOT = join(__dirname, '..', '..');
const SRC = join(ROOT, 'src');
const CONTRACT = 'src/core/contracts/api/documents.ts';
const EXCLUDED = new Set(['src/renderer/features/documents/export-scope.ts']);

function sources(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...sources(p));
    else if (/\.(ts|tsx|mts)$/.test(name)) out.push(p);
  }
  return out;
}

/** Corps `{ typeKey: string; itemIds: string[] }` (blancs, retours à la ligne, `;` ou `,` quelconques). */
const SHAPE = /\{\s*typeKey\s*:\s*string\s*[;,]?\s*itemIds\s*:\s*string\[\]\s*[;,]?\s*\}/g;

describe('BAO-14 M5 — un seul type de restriction des listes', () => {
  it('aucune copie de la forme { typeKey: string; itemIds: string[] } hors du contrat', () => {
    const found: string[] = [];
    for (const file of sources(SRC)) {
      const rel = relative(ROOT, file).split(sep).join('/');
      if (rel === CONTRACT || EXCLUDED.has(rel)) continue;
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(SHAPE)) found.push(`${rel}:${text.slice(0, m.index).split('\n').length}`);
    }
    expect(found).toEqual([]);
  });

  it('le contrat exporte ListRestriction, dérivé de documents.generate', () => {
    const text = readFileSync(join(ROOT, CONTRACT), 'utf8');
    const lines = text.split('\n').map((l) => l.trim());
    expect(lines).toContain("export type GenerateParams = z.infer<(typeof documentsParams)['documents.generate']>;");
    expect(lines).toContain("export type ListRestriction = NonNullable<GenerateParams['restrictLists']>[number];");
  });

  it('campaignRestriction rend le type du contrat (vérifié par typecheck)', () => {
    expectTypeOf<ReturnType<typeof campaignRestriction>[number]>().toEqualTypeOf<ListRestriction>();
    expectTypeOf<ListRestriction>().toEqualTypeOf<NonNullable<GenerateParams['restrictLists']>[number]>();
    expectTypeOf<ListRestriction>().toEqualTypeOf<{ typeKey: string; itemIds: string[] }>();
  });
});
