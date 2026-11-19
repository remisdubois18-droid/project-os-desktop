/** BAO-13 — garde de neutralité du catalogue : aucun terme d'une organisation ni « expression de besoin ». */
import { describe, expect, it } from 'vitest';
import { LIBRARY, type LibraryTemplate } from '../../src/core/documents/library';

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const TERMES_INTERDITS = ['exempleville', 'mairie', 'dsi', 'expression de besoin', 'expression du besoin', 'expression_besoin'];

export function textesDe(t: LibraryTemplate): string[] {
  return [t.name, t.description, ...t.blocks.flatMap((b) => ('text' in b ? [b.text, ...('label' in b ? [b.label] : [])] : b.columns.flatMap((c) => [c.header, c.column]).concat(b.list)))];
}
export function termesTrouves(catalogue: readonly LibraryTemplate[]): string[] {
  const out: string[] = [];
  for (const t of catalogue) for (const x of [t.key, ...textesDe(t)]) for (const w of TERMES_INTERDITS) if (fold(x).includes(w)) out.push(`${t.key}: ${w}`);
  for (const t of catalogue) for (const x of [t.key, ...t.blocks.flatMap((b) => (b.kind === 'table' ? [b.list] : 'text' in b ? [...b.text.matchAll(/\{\{([^}]+)\}\}/g)].map((m) => m[1]!) : []))]) if (fold(x).includes('expression')) out.push(`${t.key}: expression dans ${x}`);
  return out;
}

describe('BAO-13 — neutralité du catalogue', () => {
  it('le catalogue réel ne contient aucun terme de la liste fermée', () => {
    expect(termesTrouves(LIBRARY)).toEqual([]);
  });
  it('sept modèles ; aucun « expression de besoin »', () => {
    expect(LIBRARY).toHaveLength(7);
    expect(LIBRARY.map((t) => t.name).join(' ')).not.toMatch(/expression/i);
  });
  // Mutations : la garde doit les voir.
  const base = LIBRARY[3]!;
  it('mutation : un modèle « Expression de besoin » ajouté est repéré', () => {
    const m: LibraryTemplate = { ...base, key: 'generique.autre', name: 'Expression de besoin (modèle générique)' };
    expect(termesTrouves([...LIBRARY, m]).length).toBeGreaterThan(0);
  });
  it('mutation : un nom d’organisation dans une description est repéré', () => {
    expect(termesTrouves([...LIBRARY, { ...base, description: 'Charte de la Mairie de Exempleville' }]).length).toBeGreaterThan(0);
    expect(termesTrouves([...LIBRARY, { ...base, description: 'Modèle DSI' }]).length).toBeGreaterThan(0);
  });
  it('mutation : une clé ou un emplacement qui contient « expression » est repéré', () => {
    expect(termesTrouves([...LIBRARY, { ...base, key: 'generique.expression_besoin' }]).length).toBeGreaterThan(0);
    expect(termesTrouves([...LIBRARY, { ...base, blocks: [{ kind: 'text', text: '{{expressionX}}' }] }]).length).toBeGreaterThan(0);
  });
  it('mutation : un emplacement accentué est refusé par la règle de nom neutre', () => {
    const accentue: LibraryTemplate = { ...base, blocks: [{ kind: 'text', text: '{{périmètre}}' }] };
    const noms = [...accentue.blocks.flatMap((b) => ('text' in b ? [...b.text.matchAll(/\{\{([^}]+)\}\}/g)].map((m) => m[1]!) : []))];
    expect(noms.every((n) => /^[a-z_]+$/.test(n))).toBe(false);
    for (const t of LIBRARY) for (const b of t.blocks) if ('text' in b) for (const m of b.text.matchAll(/\{\{([^}]+)\}\}/g)) expect(m[1]).toMatch(/^[a-z_]+(\.[a-z_]+)?$/);
  });
});
