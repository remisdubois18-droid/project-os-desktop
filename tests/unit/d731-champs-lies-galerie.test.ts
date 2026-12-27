/** D-731 à D-734 : champ « Fichier ou image », champ « Plusieurs éléments », groupes par élément lié, image d'une fiche de galerie. */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { FieldDef, MethodDefinition, ViewDef } from '../../src/core/contracts/method';
import { axisChoices, axisGroups, groupKeysOf, LINK_GROUPS_MAX, NO_VALUE, planAxisChange, type AxisCard, type AxisContext, type LinkTarget } from '../../src/core/domain/board-axes';
import { linkedResolver } from '../../src/core/domain/conditions';
import { displayValue, normalizeFieldValue } from '../../src/core/domain/fields';
import { galleryImage } from '../../src/core/domain/gallery';
import { fileLink, FILES_IN_FIELD_MAX, mapLinked, REFERENCES_MAX } from '../../src/core/domain/link-fields';
import { groupList } from '../../src/core/domain/list-display';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { methodeTotaux } from '../fixtures/totaux';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const LOTS: FieldDef = { key: 'lots', label: 'Lots concernés', type: 'references', refType: 'lot' };
const PHOTO: FieldDef = { key: 'photo', label: 'Photo', type: 'file' };
const methode = (more: FieldDef[] = [LOTS, PHOTO]): MethodDefinition => {
  const def = methodeTotaux();
  return { ...def, objectTypes: def.objectTypes.map((t) => (t.key === 'action' ? { ...t, fields: [...t.fields, ...more] } : t)) };
};
const messages = (def: MethodDefinition) => {
  const r = validateMethodDefinition(def);
  return r.ok ? [] : r.issues.map((i) => i.message);
};

describe('méthode', () => {
  it('accepte les deux champs et une vue en galerie', () => {
    const def = methode();
    const views: ViewDef[] = [{ key: 'album', label: 'Album', kind: 'gallery', typeKeys: ['action'], imageField: 'photo', columns: ['ref', 'title', 'lots'] }];
    expect(messages({ ...def, views })).toEqual([]);
  });
  it('refuse une pièce jointe là où rien ne se joint, et une image de vue qui n’est pas un champ fichier', () => {
    const def = methode();
    expect(messages({ ...def, projectFields: [PHOTO] })).not.toEqual([]);
    expect(messages(methode([{ ...PHOTO, required: true }]))).not.toEqual([]);
    expect(messages({ ...def, objectTypes: def.objectTypes.map((t) => (t.key === 'reserve' ? { ...t, traits: ['document' as const], fields: [PHOTO] } : t)) }).join()).toContain('ne reçoit pas de pièce jointe');
    expect(messages({ ...def, views: [{ key: 'album', label: 'Album', kind: 'gallery', typeKeys: ['action'], imageField: 'cout' }] })).not.toEqual([]);
    expect(messages(methode([{ ...LOTS, refType: 'inconnu' }]))).not.toEqual([]);
  });
});

describe('valeurs', () => {
  const read = (f: FieldDef, v: unknown) => normalizeFieldValue(f, v as never);
  it('plusieurs éléments : sans doublon, bornés, vides à null', () => {
    expect(read(LOTS, ['a', 'b', 'a'])).toMatchObject({ value: ['a', 'b'] });
    expect(read(LOTS, [])).toMatchObject({ value: null });
    expect(read(LOTS, 'a')).toMatchObject({ value: ['a'] });
    expect(read(LOTS, Array.from({ length: REFERENCES_MAX + 1 }, (_, i) => `x${i}`))).toHaveProperty('issue');
  });
  it('fichier : seulement « identifiant/nom », borné, lu par son nom', () => {
    const link = fileLink(uuid(1), 'plan été.png');
    expect(read(PHOTO, [link])).toMatchObject({ value: [link] });
    for (const bad of [['plan.png'], [`${uuid(1)}/../secret`], [`${uuid(1)}/a\\b`], link]) expect(read(PHOTO, bad)).toHaveProperty('issue');
    expect(read(PHOTO, Array.from({ length: FILES_IN_FIELD_MAX + 1 }, (_, i) => fileLink(uuid(i), 'a.png')))).toHaveProperty('issue');
    expect(displayValue(PHOTO, [link, fileLink(uuid(2), 'b.pdf')])).toBe('plan été.png, b.pdf');
  });
  it('remplacer un élément désigné ne laisse pas de doublon', () => {
    expect(mapLinked(['a', 'b'], (id) => (id === 'a' ? 'b' : id))).toEqual(['b']);
    expect(mapLinked('a', () => null)).toBeNull();
  });
  it('une condition sur les éléments reliés suit ceux que désigne un champ à plusieurs éléments', () => {
    const item = (id: string, lots: string[]) => ({ id, typeKey: 'action', title: id, state: 'ouvert', fields: { lots }, deletedAt: null });
    const resolve = linkedResolver(methode(), 'a', { items: [item('x', ['a', 'b']), item('y', ['b'])] });
    expect(resolve({ typeKey: 'action', via: { reference: 'lots' } })).toMatchObject({ objects: [{ title: 'x' }] });
  });
});

const lot = (id: string, n: number, more: Partial<LinkTarget> = {}): LinkTarget => ({ id, typeKey: 'lot', ref: `L-${n}`, title: `Lot ${n}`, deletedAt: null, ...more });
const card = (id: string, fields: Record<string, unknown> = {}): AxisCard => ({ id, typeKey: 'action', fields, phase: null });
const ctxOf = (cards: AxisCard[], targets: LinkTarget[]): AxisContext => ({ def: methode(), typeKeys: ['action'], cards, labels: [], labelIdsOf: () => [], late: new Set(), today: '2026-12-27', linkable: new Map(targets.map((t) => [t.id, t])) });

describe('groupes par élément lié', () => {
  const targets = [lot('a', 1), lot('b', 2), lot('c', 3, { deletedAt: '2026-01-01' })];
  it('un groupe par élément à désigner, même vide ; une carte sous chacun ; la corbeille sans groupe', () => {
    const ctx = ctxOf([card('x', { lots: ['a', 'b'] }), card('y', { lots: ['c'] })], targets);
    expect(axisChoices(ctx).map((c) => c.key)).toEqual(expect.arrayContaining(['field:lot', 'field:lots']));
    expect(axisChoices(ctx).map((c) => c.key)).not.toContain('field:photo');
    expect(axisGroups('field:lots', ctx).map((g) => g.label)).toEqual([expect.stringContaining('Lot 1'), expect.stringContaining('Lot 2'), 'Non renseigné']);
    expect(groupKeysOf('field:lots', ctx.cards[0]!, ctx)).toEqual(['=a', '=b']);
    expect(groupKeysOf('field:lots', ctx.cards[1]!, ctx)).toEqual([NO_VALUE]);
  });
  it('au-delà de la limite, seuls les éléments utilisés ont leur groupe', () => {
    const many = Array.from({ length: LINK_GROUPS_MAX + 1 }, (_, i) => lot(`n${i}`, i));
    expect(axisGroups('field:lot', ctxOf([card('x', { lot: 'n4' })], many))).toHaveLength(2);
  });
  it('déplacer échange l’élément du groupe quitté et garde les autres', () => {
    const ctx = ctxOf([], [...targets, lot('d', 4)]);
    const c = card('x', { lots: ['a', 'b'] });
    expect(planAxisChange('field:lots', c, '=a', '=d', ctx)).toEqual({ ok: true, change: { fields: { lots: ['d', 'b'] } } });
    expect(planAxisChange('field:lots', c, '=a', NO_VALUE, ctx)).toMatchObject({ ok: false });
    expect(planAxisChange('field:lots', card('x', { lots: ['a'] }), '=a', NO_VALUE, ctx)).toEqual({ ok: true, change: { fields: { lots: null } } });
    expect(planAxisChange('field:lot', card('x', { lot: 'a' }), '=a', '=b', ctx)).toEqual({ ok: true, change: { fields: { lot: 'b' } } });
    expect(planAxisChange('field:lot', card('x'), NO_VALUE, '=c', ctx)).toMatchObject({ ok: false });
  });
  it('la liste se groupe comme le tableau', () => {
    const def = methode();
    const items = [{ id: 'x', typeKey: 'action', fields: { lots: ['a', 'b'] }, phase: null, deletedAt: null }] as unknown as Item[];
    const view: ViewDef = { key: 'v', label: 'V', kind: 'list', typeKeys: ['action'] };
    const groups = groupList({ def, view, items, by: 'field:lots', today: '2026-12-27', labels: [], labelsOf: () => [], linkable: targets as unknown as Item[] })!;
    expect(groups.filter((g) => g.items.length > 0)).toHaveLength(2);
  });
});

describe('image d’une fiche', () => {
  const def = methode();
  const item = (fields: FieldValues) => ({ id: 'x', typeKey: 'action', fields });
  const attached = { x: uuid(9) };
  it('le champ choisi seul ; sinon un champ fichier, puis la couverture ou la première image jointe', () => {
    const fields = { photo: [fileLink(uuid(1), 'note.pdf'), fileLink(uuid(2), 'vue.PNG')] };
    expect(galleryImage(def, { imageField: 'photo' }, item(fields), attached)).toBe(uuid(2));
    expect(galleryImage(def, { imageField: 'photo' }, item({}), attached)).toBeNull();
    expect(galleryImage(def, {}, item(fields), attached)).toBe(uuid(2));
    expect(galleryImage(def, {}, item({}), attached)).toBe(uuid(9));
    expect(galleryImage(def, {}, item({}), {})).toBeNull();
  });
});
