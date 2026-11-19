/** W4-1 : la table des genres de l’écran du Journal (`KIND_LABELS`, JournalPage.tsx) dit la même chose que celle du CSV et du filtre (`ENTITY_KIND_LABELS`, audit.ts). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ENTITY_KIND_LABELS } from '../../src/backend/modules/backup/audit';

/** Entrées `clé: 'libellé'` d’une table littérale du source. */
function table(source: string, name: string): Record<string, string> {
  const start = source.indexOf(`${name}: Record<string, string> = {`);
  expect(start, name).toBeGreaterThan(-1);
  const block = source.slice(start, source.indexOf('\n};', start));
  return Object.fromEntries([...block.matchAll(/^\s+([a-z0-9_]+): '((?:[^'\\]|\\.)*)',/gm)].map((m) => [m[1]!, m[2]!]));
}

describe('W4-1 — genres du Journal : écran et export disent la même chose', () => {
  it('mêmes genres, mêmes libellés', () => {
    const ecran = table(readFileSync(new URL('../../src/renderer/features/history/JournalPage.tsx', import.meta.url), 'utf8'), 'KIND_LABELS');
    expect(Object.keys(ecran).length).toBeGreaterThan(40);
    expect(ecran).toEqual(ENTITY_KIND_LABELS);
  });
});
