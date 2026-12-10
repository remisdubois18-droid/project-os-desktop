/** BAO-13 — garde de neutralité du catalogue : aucun terme d'une organisation ni « expression de besoin ». */
import { describe, expect, it } from 'vitest';
import { LIBRARY, type LibraryTemplate } from '../../src/core/documents/library';

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const TERMES_INTERDITS = ['exempleville', 'mairie', 'dsi', 'expression de besoin', 'expression du besoin', 'expression_besoin'];

export function textesDe(t: LibraryTemplate): string[] {
  return [t.name, t.description, ...t.blocks.flatMap((b) => ('text' in b ? [b.text, ...('label' in b ? [b.label] : [])] : b.columns.flatMap((c) => [c.header, c.column]).concat(b.list)))];
}
/** R2 : tout emplacement (simple, liste, colonne) s'écrit `^[a-z_]+$` — plus strict que `^[a-z_]+(\.[a-z_]+)?$`, que le service accepte. */
export function nomsInvalides(catalogue: readonly LibraryTemplate[]): string[] {
  const out: string[] = [];
  for (const t of catalogue)
    for (const b of t.blocks) {
      const noms = b.kind === 'table' ? [b.list, ...b.columns.map((c) => c.column)] : 'text' in b ? [...b.text.matchAll(/\{\{([^}]+)\}\}/g)].map((m) => m[1]!) : [];
      for (const n of noms) if (!/^[a-z_]+$/.test(n)) out.push(`${t.key}: ${n}`);
    }
  return out;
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
  // Neuf modèles depuis MANDAT-AUTONOMIE Doc-B1 (relevé de décisions, PV de mise en production), passage de la coordination.
  // Dix depuis la tranche x-e du mandat D-288 (dossier d'exploitation ; essai recalé, dit dans la note x-e).
  it('dix modèles ; aucun « expression de besoin »', () => {
    expect(LIBRARY).toHaveLength(10);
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
  it('le catalogue réel : tous les emplacements (simples, listes, colonnes) respectent ^[a-z_]+$', () => {
    expect(nomsInvalides(LIBRARY)).toEqual([]);
  });
  it('mutation : un emplacement simple accentué, en majuscule ou à point est refusé (R2 : ^[a-z_]+$, plus strict que le contrôle du service)', () => {
    for (const mauvais of ['périmètre', 'Perimetre', 'perimetre.sous', 'perimetre2', 'peri metre']) {
      const noms = nomsInvalides([{ ...base, blocks: [{ kind: 'text', text: `{{${mauvais}}}` }] }]);
      expect(noms, mauvais).toEqual([`${base.key}: ${mauvais}`]);
    }
  });
  it('mutation : un nom de liste ou de colonne accentué est refusé', () => {
    const t = (list: string, column: string): LibraryTemplate => ({ ...base, blocks: [{ kind: 'table', list, columns: [{ header: 'H', column }] }] });
    expect(nomsInvalides([t('risqués', 'ref')])).toEqual([`${base.key}: risqués`]);
    expect(nomsInvalides([t('risques', 'référence')])).toEqual([`${base.key}: référence`]);
    expect(nomsInvalides([t('risques', 'ref')])).toEqual([]);
  });
});
