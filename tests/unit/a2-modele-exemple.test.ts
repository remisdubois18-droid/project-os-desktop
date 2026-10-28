/**
 * A2-METHODES-DOCUMENT, étape 3 : noyau pur du modèle d'exemple « Tableau de suivi ». Les correspondances viennent du
 * catalogue de sources de la méthode (libellés jamais écrits à la main) ; si une source manque, aucun lien n'est deviné.
 */
import { describe, expect, it } from 'vitest';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { findType } from '../../src/core/domain/method-model';
import { exampleModelBindings } from '../../src/core/documents/example-model';
import { libraryTemplate, previewLibrary } from '../../src/core/documents/library';
import { sourceCatalog, validateBindings } from '../../src/core/documents/sources';
import { blankMethod_1_1_0, phasesMethod_1_3_0, simpleMethod_1_6_0 } from '../../src/core/methods/builtin';

const slots = previewLibrary(libraryTemplate('generique.suivi')!).slots;
const docType = (def: MethodDefinition) => findType(def, 'document')!;

describe.each([
  ['simple 1.6.0', simpleMethod_1_6_0],
  ['par phases 1.3.0', phasesMethod_1_3_0],
])('%s', (_name, def) => {
  const r = exampleModelBindings(def, docType(def));

  it('donne les correspondances attendues, avec les libellés du catalogue', () => {
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const catalog = sourceCatalog(def, docType(def));
    const label = (source: string) => catalog.scalars.find((s) => s.source === source)!.label;
    const bySlot = (slot: string) => r.bindings.find((b) => b.slot === slot)!;
    expect(bySlot('projet')).toEqual({ slot: 'projet', kind: 'scalar', source: 'project.name', label: label('project.name') });
    expect(bySlot('date')).toEqual({ slot: 'date', kind: 'scalar', source: 'generation.date', label: label('generation.date') });
    const list = bySlot('elements') as Extract<Binding, { kind: 'list' }>;
    expect(list).toMatchObject({ kind: 'list', typeKey: 'action', filter: 'all' });
    const listCatalog = catalog.lists.find((l) => l.typeKey === 'action')!;
    expect(list.label).toBe(listCatalog.label);
    expect(list.columns.map((c) => [c.column, c.source])).toEqual([
      ['ref', 'ref'],
      ['titre', 'title'],
      ['responsable', 'fields.responsable'],
      ['echeance', 'fields.echeance'],
      ['statut', 'state'],
    ]);
    for (const c of list.columns) expect(c.label).toBe(listCatalog.columns.find((o) => o.source === c.source)!.label);
  });

  it('validateBindings contre les emplacements réels du modèle fourni : aucune erreur', () => {
    if (!r.ok) throw new Error(r.reason);
    const issues = validateBindings(r.bindings, slots, { def, docTypeKey: 'document' });
    expect(issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(issues).toEqual([]);
  });
});

describe('cas sans modèle d’exemple : aucun lien deviné', () => {
  it('la méthode vierge 1.1.0 : pas de champ « responsable » dans l’action', () => {
    const r = exampleModelBindings(blankMethod_1_1_0, docType(blankMethod_1_1_0));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/responsable/i);
  });
  it('copie de la méthode simple dont « responsable » est supprimé', () => {
    const def = structuredClone(simpleMethod_1_6_0);
    const action = def.objectTypes.find((t) => t.key === 'action')!;
    action.fields = action.fields.filter((f) => f.key !== 'responsable');
    const r = exampleModelBindings(def, docType(def));
    expect(r.ok).toBe(false);
  });
  it('copie dont « responsable » est renommé : toujours aucun lien deviné', () => {
    const def = structuredClone(simpleMethod_1_6_0);
    const action = def.objectTypes.find((t) => t.key === 'action')!;
    action.fields.find((f) => f.key === 'responsable')!.key = 'pilote';
    const r = exampleModelBindings(def, docType(def));
    expect(r.ok).toBe(false);
  });
  it('méthode sans type d’usage action', () => {
    const def = structuredClone(simpleMethod_1_6_0);
    def.objectTypes = def.objectTypes.filter((t) => !t.traits.includes('action'));
    def.views = def.views.filter((v) => !v.typeKeys.includes('action'));
    const r = exampleModelBindings(def, docType(def));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason.length).toBeGreaterThan(10);
  });
  it('aucun mot interne dans les raisons', () => {
    const r = exampleModelBindings(blankMethod_1_1_0, docType(blankMethod_1_1_0));
    if (!r.ok) expect(r.reason).not.toMatch(/trait|type d['’]usage|workflow|rattachement|association|\(s\)/i);
  });
});
