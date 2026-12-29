/**
 * D-910 à D-915 : ranger à la souris, composer une fiche, montrer une vue pendant qu'on la règle, renommer, copier, ajouter un champ.
 * Parties pures ; les gestes eux-mêmes sont joués dans `tests/e2e/d910-studio-souris.spec.ts`.
 */
import { describe, expect, it } from 'vitest';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { simpleMethod, phasesMethod } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { formSections } from '../../src/core/domain/method-model';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { toFormat2 } from '../../src/core/domain/method-convert';
import { viewColumnKeys, viewRows } from '../../src/core/domain/view-table';
import { rollupColumn } from '../../src/core/domain/rollups';
import { startOptions, viewShows } from '../../src/core/domain/view-start';
import { distanceTo, dropIndex, moveTo, zoneAt, type Box } from '../../src/core/ui/drag-order';
import { addFieldToMethod } from '../../src/core/studio/add-field';
import { duplicateElement, renameElement } from '../../src/core/studio/duplicate';
import { copyLabel, duplicateType, duplicateView } from '../../src/core/studio/editing';
import { addFieldAt, duplicateField, placeFieldAt, placeSectionAt, sectionFromField, stepField, unplacedFields } from '../../src/core/studio/form-layout';
import { exampleItems } from '../../src/core/studio/view-example';

const box = (left: number, top: number, right: number, bottom: number): Box => ({ left, top, right, bottom });

describe('D-910 : où se pose ce que l’on glisse', () => {
  it('une liste : au-dessus ou au-dessous ; une grille : à gauche ou à droite', () => {
    const zone = box(0, 0, 100, 90);
    const rows = [box(0, 0, 100, 30), box(0, 30, 100, 60), box(0, 60, 100, 90)];
    expect([dropIndex(rows, zone, 5, 10), dropIndex(rows, zone, 5, 20), dropIndex(rows, zone, 95, 40), dropIndex(rows, zone, 50, 89)]).toEqual([0, 1, 1, 3]);
    const grid = [box(0, 0, 45, 30), box(50, 0, 95, 30), box(0, 40, 45, 70)];
    expect([dropIndex(grid, zone, 10, 15), dropIndex(grid, zone, 40, 15), dropIndex(grid, zone, 90, 15), dropIndex(grid, zone, 90, 60)]).toEqual([0, 1, 2, 3]);
    expect(dropIndex([], zone, 1, 1)).toBe(0);
  });
  it('la zone visée est la plus petite sous la souris, sinon la plus proche à portée', () => {
    const zones = [box(0, 0, 200, 200), box(10, 10, 60, 60)];
    expect(zoneAt(zones, 20, 20, 10)).toBe(1);
    expect(zoneAt(zones, 150, 150, 10)).toBe(0);
    expect(zoneAt(zones, 205, 100, 10)).toBe(0);
    expect(zoneAt(zones, 300, 100, 10)).toBe(-1);
    expect(distanceTo(zones[1]!, 63, 64)).toBe(5);
  });
  it('déplacer dans une liste : borné, jamais de perte', () => {
    expect(moveTo(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveTo(['a', 'b', 'c'], 2, -4)).toEqual(['c', 'a', 'b']);
    expect(moveTo(['a', 'b'], 7, 0)).toEqual(['a', 'b']);
  });
});

const F: FieldDef[] = ['a', 'b', 'c', 'd'].map((k) => ({ key: k, label: k.toUpperCase(), type: 'text' }));
const sheet = (): ObjectTypeDef => ({ key: 't', label: 'T', pluralLabel: 'T', refPrefix: 'T', traits: [], fields: F, form: { sections: [{ key: 's1', label: 'S1', fields: ['a', 'b'] }, { key: 's2', label: 'S2', fields: ['c'] }] } });
const shape = (t: ObjectTypeDef) => formSections(t).map((s) => [s.label, s.fields.map((f) => f.key).join('')]);

describe('D-911 : la fiche composée à la souris', () => {
  it('un champ se pose à une place choisie ; une section vidée disparaît ; hors section, il reste affiché', () => {
    expect(shape(placeFieldAt(sheet(), 'c', 's1', 1))).toEqual([['S1', 'acb'], ['Autres informations', 'd']]);
    expect(shape(placeFieldAt(sheet(), 'a', 's1', 1))).toEqual([['S1', 'ba'], ['S2', 'c'], ['Autres informations', 'd']]);
    const out = placeFieldAt(sheet(), 'a', null, 1);
    expect(unplacedFields(out)).toEqual(['d', 'a']);
    expect(placeFieldAt(sheet(), 'a', 'inconnue', 0)).toEqual(sheet());
  });
  it('un champ neuf, une section neuve, des sections rangées', () => {
    const made = addFieldAt(sheet(), 'Coût', 'number', 's2', 0);
    expect(made.type.form!.sections[1]!.fields).toEqual([made.fieldKey, 'c']);
    const section = sectionFromField(made.type, 'd')!;
    expect(section.type.form!.sections.map((s) => s.label)).toEqual(['S1', 'S2', 'Nouvelle section']);
    expect(sectionFromField(section.type, 'a')!.type.form!.sections.at(-1)!.label).toBe('Nouvelle section 2');
    expect(placeSectionAt(sheet(), 's2', 0).form!.sections.map((s) => s.key)).toEqual(['s2', 's1']);
  });
  it('au clavier, le champ passe d’une section à sa voisine, dans les deux sens', () => {
    let t = stepField(sheet(), 'b', 1);
    expect(shape(t)[1]).toEqual(['S2', 'bc']);
    t = stepField(t, 'b', -1);
    expect(t).toEqual(sheet());
    expect(shape(stepField(sheet(), 'd', -1))).toEqual([['S1', 'ab'], ['S2', 'cd']]);
    expect(stepField(sheet(), 'a', -1)).toEqual(sheet());
  });
});

const methods: [string, MethodDefinition][] = [...[simpleMethod, phasesMethod].map((d): [string, MethodDefinition] => [d.name, d]), ...METHOD_LIBRARY.map(({ definition: m }): [string, MethodDefinition] => [`${m.key} ${m.version}`, m])];

describe('D-912 : la vue montrée pendant qu’on la règle', () => {
  it('chaque vue de chaque méthode fournie montre des lignes, toujours les mêmes, sans erreur', () => {
    const empty: string[] = [];
    for (const [name, def] of methods) {
      for (const view of def.views) {
        const items = exampleItems(def, view, '2026-12-29');
        expect(exampleItems(def, view, '2026-12-29')).toEqual(items);
        expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
        for (const i of items) expect(def.objectTypes.some((t) => t.key === i.typeKey)).toBe(true);
        const rows = viewRows(def, view, items.filter((i) => viewShows(def, view, i, '2026-12-29')), startOptions(def, view), null);
        viewColumnKeys(def, view);
        if (view.typeKeys.length > 0 && rows.length === 0) empty.push(`${name} : ${view.label}`);
      }
    }
    expect(empty).toEqual([]);
  });
});

describe('D-913 et D-914 : renommer sur place, copier', () => {
  it('le nom d’une copie est toujours libre et reste dans la limite', () => {
    expect(copyLabel('Coût', ['Coût'])).toBe('Coût (copie)');
    expect(copyLabel('Coût (copie)', ['Coût', 'Coût (copie)'])).toBe('Coût (copie 2)');
    expect(copyLabel('x'.repeat(120), []).length).toBe(120);
  });
  it('un champ copié suit l’original, dans la même section', () => {
    const r = duplicateField(sheet(), 'a')!;
    expect(r.type.fields.map((f) => f.label)).toEqual(['A', 'A (copie)', 'B', 'C', 'D']);
    expect(r.type.form!.sections[0]!.fields).toEqual(['a', r.fieldKey, 'b']);
  });
  it('chaque type et chaque vue des méthodes fournies se copie, et la méthode reste valable', { timeout: 60_000 }, () => {
    const wrong: string[] = [];
    for (const [name, def] of methods) {
      if (!validateMethodDefinition(def).ok) continue;
      const check = (what: string, next: MethodDefinition) => {
        const v = validateMethodDefinition(next);
        if (!v.ok) wrong.push(`${name}, ${what} : ${v.issues[0]!.path} ${v.issues[0]!.message}`);
      };
      for (const t of def.objectTypes) {
        const copy = duplicateType(def, t.key)!;
        check(t.label, copy.def);
        expect(copy.def.objectTypes[copy.index]!.traits).toEqual([]);
        for (const f of t.fields) {
          const field = duplicateField(t, f.key)!;
          if (f === t.fields[0]) check(`${t.label}, ${f.label}`, { ...def, objectTypes: def.objectTypes.map((x) => (x === t ? field.type : x)) });
        }
      }
      def.views.forEach((v, i) => check(v.label, duplicateView(def, i)));
    }
    expect(wrong).toEqual([]);
  });
  it('un type copié laisse les totaux par référence à l’original, avec leurs colonnes', () => {
    const view = simpleMethod.views.find((v) => v.kind === 'list' && v.typeKeys.length === 1)!;
    const owner = simpleMethod.objectTypes.find((t) => t.key === view.typeKeys[0])!;
    const child: ObjectTypeDef = { key: 'enfant', label: 'Enfant', pluralLabel: 'Enfants', refPrefix: 'EN', traits: [], fields: [{ key: 'parent', label: 'Parent', type: 'reference', refType: owner.key }] };
    const rollups = [
      { key: 'par_reference', label: 'Enfants', typeKey: 'enfant', via: { reference: 'parent' }, op: 'count' as const },
      { key: 'par_liens', label: 'Liés', typeKey: 'enfant', via: 'links' as const, op: 'count' as const },
    ];
    const columns = ['title', rollupColumn('par_reference'), rollupColumn('par_liens')];
    const def: MethodDefinition = { ...simpleMethod, objectTypes: [...simpleMethod.objectTypes.map((t) => (t === owner ? { ...t, rollups } : t)), child], views: simpleMethod.views.map((v) => (v === view ? { ...v, columns } : v)) };
    expect(validateMethodDefinition(def)).toMatchObject({ ok: true });
    const copy = duplicateType(def, owner.key)!;
    expect(validateMethodDefinition(copy.def)).toMatchObject({ ok: true });
    expect(copy.def.objectTypes[copy.index]!.rollups!.map((r) => r.key)).toEqual(['par_liens']);
    expect(copy.def.views.at(-1)!.columns).toEqual(['title', rollupColumn('par_liens')]);
    expect(copy.def.objectTypes[copy.index - 1]!.rollups).toHaveLength(2);
  });
  it('document, réunion et validation se copient avec des identifiants neufs, et se renomment', () => {
    const def = toFormat2(METHOD_LIBRARY.map((e) => e.definition).filter((m) => (m.deliverables ?? []).length > 0 && (m.expectedMeetings ?? []).length > 0 && m.phases.some((p) => (p.points ?? []).length > 0)).at(-1)!);
    const step = def.phases.find((p) => (p.points ?? []).length > 0)!;
    const items = [
      { kind: 'document', id: def.deliverables![0]!.id },
      { kind: 'meeting', id: def.expectedMeetings![0]!.id },
      { kind: 'point', step: step.key, id: step.points![0]!.id },
    ] as const;
    for (const item of items) {
      const r = duplicateElement(def, item);
      if ('refused' in r) throw new Error(r.refused);
      expect(r.item).not.toEqual(item);
      expect(validateMethodDefinition(r.def)).toMatchObject({ ok: true });
      expect(JSON.stringify(renameElement(r.def, r.item, 'Nom changé'))).toContain('Nom changé');
    }
    expect(duplicateElement(def, { kind: 'document', id: 'absent' as never })).toHaveProperty('refused');
  });
});

describe('D-915 : un champ ajouté depuis un projet', () => {
  const type = simpleMethod.objectTypes[0]!;
  const wanted = { typeKey: type.key, label: 'Lieu des travaux', type: 'enum', options: ['Nord', ' nord ', 'Sud', ''], section: null } as const;
  it('la fiche d’un type et celle du projet le reçoivent', () => {
    const r = addFieldToMethod(simpleMethod, { ...wanted, options: [...wanted.options] });
    const field = r.definition!.objectTypes[0]!.fields.find((f) => f.label === 'Lieu des travaux')!;
    expect(field.options!.map((o) => o.label)).toEqual(['Nord', 'Sud']);
    expect(simpleMethod.objectTypes[0]!.fields.some((f) => f.key === field.key)).toBe(false);
    const sheetField = addFieldToMethod(phasesMethod, { typeKey: null, label: 'Surface', type: 'number', section: phasesMethod.projectForm?.sections[0]?.key ?? null });
    expect(sheetField.definition!.projectFields.at(-1)!.label).toBe('Surface');
  });
  it('les refus se disent en clair', () => {
    const refusal = (over: object) => addFieldToMethod(simpleMethod, { ...wanted, options: ['Nord'], ...over }).refusal;
    expect(refusal({ typeKey: 'absent' })).toContain('n’existe plus');
    expect(refusal({ label: ` ${type.fields[0]!.label.toUpperCase()} ` })).toContain('déjà un champ');
    expect(refusal({ options: ['  '] })).toContain('au moins un choix');
    expect(refusal({ section: 'absente' })).toContain('section');
    expect(refusal({ typeKey: null, type: 'file' })).toContain('fiche du projet');
  });
});
