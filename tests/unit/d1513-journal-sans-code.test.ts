/** D-1513 (UXE-10) : le Journal parle en mots. Toute action écrite par la partie locale a son libellé, jamais son code. */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { journalActionText } from '../../src/core/journal/action-labels';

const sources = ['src/backend', 'src/core'].flatMap((dir) => readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(join(dir, f), 'utf8')));

/** Actions et genres d'élément écrits dans les appels `record({ … })` ; `famille.${x}` compte pour sa famille. */
function writtenActions(): Map<string, Set<string | undefined>> {
  const out = new Map<string, Set<string | undefined>>();
  for (const text of sources) {
    for (const call of text.matchAll(/\brecord\(\{/g)) {
      const block = text.slice(call.index, call.index + 700).split(/\brecord\(\{/)[1]!;
      const kinds = [...(/entityKind: ([^,]+),/.exec(block)?.[1] ?? '').matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
      const action = (/\baction: ([^,]+)/.exec(block)?.[1] ?? '').replace(/[!=]== '[^']*'/g, '');
      for (const m of action.matchAll(/'([a-z_]+(?:\.[a-z_]+)?)'|`([a-z_]+)\.\$\{/gi)) {
        const code = m[1] ?? `${m[2]}.autre`;
        if (!out.has(code)) out.set(code, new Set());
        for (const k of kinds.length ? kinds : [undefined]) out.get(code)!.add(k);
      }
    }
  }
  return out;
}

describe('Journal : aucun code affiché', () => {
  it('chaque action écrite a un mot', () => {
    const written = writtenActions();
    expect(written.size).toBeGreaterThan(100);
    const bare = [...written].flatMap(([code, kinds]) => [...kinds].filter((k) => journalActionText(code, k) === code).map((k) => `${k ?? '?'} ${code}`));
    expect(bare).toEqual([]);
  });

  it('les familles relevées à l’audit', () => {
    expect(['shared_thing.created', 'booking.moved', 'supplier.autre', 'project_template.shared', 'work_template.archived'].map((a) => journalActionText(a))).toEqual(['Matériel et salles', 'Réservation', 'Fournisseur', 'Modèle de projet', 'Modèle']);
  });
});
