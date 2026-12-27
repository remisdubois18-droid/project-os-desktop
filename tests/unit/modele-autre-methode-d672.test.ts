/** D-672 : un modèle copié vers une autre méthode garde ce qu'elle comprend ; l'aperçu ne propose que les projets que le modèle sert. */
import { describe, expect, it } from 'vitest';
import type { Binding, TemplateSlot } from '../../src/core/contracts/api/documents';
import { reboundBindings } from '../../src/core/documents/rebind';
import { servedProjects } from '../../src/core/documents/template-serving';
import { NOTE_BINDINGS, noteMethod, noteMethodRenamed } from '../fixtures/documents/method';

const bindings = NOTE_BINDINGS as unknown as Binding[];
const slots: TemplateSlot[] = bindings.map((b) => ({ slot: b.slot, kind: b.kind, columns: b.kind === 'list' ? b.columns.map((c) => c.column) : [], occurrences: 1 }) as TemplateSlot);

describe('correspondances reprises par une autre méthode', () => {
  it('même contenu : tout est repris', () => {
    expect(reboundBindings(bindings, slots, { def: noteMethod(), docTypeKey: 'note' })).toEqual(bindings);
  });

  it('champs absents : seuls ces liens sont laissés, une liste garde ses autres colonnes', () => {
    const kept = reboundBindings(bindings, slots, { def: noteMethodRenamed(), docTypeKey: 'note' });
    expect(kept.map((b) => b.slot)).toEqual(['projet', 'redacteur', 'statut', 'reference', 'date', 'actions']);
    const list = kept.at(-1)!;
    expect(list.kind === 'list' && list.columns.map((c) => c.column)).toEqual(['ref', 'titre']);
  });

  it('type d’élément absent : la liste entière reste à relier, le nom du projet est gardé', () => {
    const def = noteMethod();
    def.objectTypes = def.objectTypes.filter((t) => t.key !== 'action');
    const kept = reboundBindings(bindings, slots, { def, docTypeKey: 'note' }).map((b) => b.slot);
    expect(kept).toContain('projet');
    expect(kept).not.toContain('actions');
  });

  it('emplacement disparu du fichier : son lien n’est pas repris', () => {
    expect(reboundBindings(bindings, slots.filter((s) => s.slot !== 'date'), { def: noteMethod(), docTypeKey: 'note' }).some((b) => b.slot === 'date')).toBe(false);
  });
});

describe('projets proposés à l’aperçu', () => {
  const methods = [{ key: 'a' }, { key: 'b', derivedFromKey: 'a' }, { key: 'c', derivedFromKey: 'b' }, { key: 'd' }, { key: 'x', derivedFromKey: 'y' }, { key: 'y', derivedFromKey: 'x' }];
  const projects = methods.map((m) => ({ methodKey: m.key }));
  it('la méthode du modèle et ses copies, jamais l’inverse ; une filiation en boucle s’arrête', () => {
    expect(servedProjects('a', projects, methods).map((p) => p.methodKey)).toEqual(['a', 'b', 'c']);
    expect(servedProjects('b', projects, methods).map((p) => p.methodKey)).toEqual(['b', 'c']);
    expect(servedProjects('d', projects, methods).map((p) => p.methodKey)).toEqual(['d']);
    expect(servedProjects('x', projects, methods).map((p) => p.methodKey)).toEqual(['x', 'y']);
  });
});
