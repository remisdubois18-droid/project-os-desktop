/**
 * FINITIONS-D280 F3, point 1 (BAO-18-D4) — option `keepParent` de `runCardCopy`, avec un `call` simulé : la copie Kanban (sans option) n'envoie jamais
 * `parentId` ; avec l'option, seul un refus `VALIDATION` sur `parentId` déclenche **un** second `items.create` sans parent ; tout autre refus reste un échec.
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { ObjectTypeDef } from '../../src/core/contracts/method';
import { runCardCopy, type CopyCall } from '../../src/renderer/features/projects/views/card-copy-run';

const TYPE = { key: 'action', label: 'Action', traits: ['action'], fields: [] } as unknown as ObjectTypeDef;
const ITEM = { id: 'i1', projectId: 'p1', ref: 'A-1', typeKey: 'action', title: 'Relevé', fields: {}, parentId: 'par' } as unknown as Item;
const err = (code: string, details?: unknown) => Object.assign(new Error('refus'), { code, details });

const fake = (refuse: (p: Record<string, unknown>, n: number) => unknown) => {
  const creates: Record<string, unknown>[] = [];
  const call: CopyCall = async (m, p) => {
    // Rien à reprendre : ni étiquette ni liste à cocher sur la carte d'origine.
    if (m === 'label.get') return { labels: [], assignments: [] };
    if (m === 'checklist.list') return { entries: [], lists: [] };
    if (m !== 'items.create') throw new Error(`inattendu : ${m}`);
    const params = p as Record<string, unknown>;
    creates.push(params);
    const e = refuse(params, creates.length);
    if (e) throw e;
    return { ...ITEM, id: `c${creates.length}`, ...(params.parentId ? { parentId: params.parentId } : { parentId: undefined }) };
  };
  return { call, creates };
};

describe('F3 point 1 : runCardCopy et le parent', () => {
  it('sans option (copie Kanban) : jamais de parentId, parentDropped faux', async () => {
    const { call, creates } = fake(() => null);
    const r = await runCardCopy(call, ITEM, TYPE, null);
    expect(creates.map((c) => 'parentId' in c)).toEqual([false]);
    expect(r.parentDropped).toBe(false);
  });

  it('keepParent : parentId envoyé une fois', async () => {
    const { call, creates } = fake(() => null);
    const r = await runCardCopy(call, ITEM, TYPE, null, { keepParent: true });
    expect(creates.map((c) => c.parentId)).toEqual(['par']);
    expect(r).toMatchObject({ parentDropped: false, failures: [] });
  });

  it('keepParent, refus VALIDATION sur parentId : un seul second items.create sans parent', async () => {
    const { call, creates } = fake((p) => ('parentId' in p ? err('VALIDATION', [{ path: 'parentId', message: 'supprimé' }]) : null));
    const r = await runCardCopy(call, ITEM, TYPE, null, { keepParent: true });
    expect(creates.map((c) => 'parentId' in c)).toEqual([true, false]);
    expect(r).toMatchObject({ parentDropped: true, failures: [] });
    expect(r.item?.id).toBe('c2');
  });

  it('keepParent, second refus : un échec, pas de troisième appel', async () => {
    const { call, creates } = fake((p) => ('parentId' in p ? err('VALIDATION', [{ path: 'parentId', message: 'supprimé' }]) : err('FORBIDDEN')));
    const r = await runCardCopy(call, ITEM, TYPE, null, { keepParent: true });
    expect(creates).toHaveLength(2);
    expect(r).toMatchObject({ item: null, parentDropped: false });
    expect(r.failures.map((f) => [f.stage, f.code])).toEqual([['create', 'FORBIDDEN']]);
  });

  it('keepParent, autre refus (FORBIDDEN, ou VALIDATION sur un autre champ) : aucun repli', async () => {
    for (const e of [err('FORBIDDEN'), err('VALIDATION', [{ path: 'title', message: 'vide' }]), err('VALIDATION')]) {
      const { call, creates } = fake(() => e);
      const r = await runCardCopy(call, ITEM, TYPE, null, { keepParent: true });
      expect(creates).toHaveLength(1);
      expect(r).toMatchObject({ item: null, parentDropped: false });
      expect(r.failures).toHaveLength(1);
    }
  });

  it('keepParent sur un élément sans parent : aucun parentId', async () => {
    const { call, creates } = fake(() => null);
    await runCardCopy(call, { ...ITEM, parentId: undefined } as unknown as Item, TYPE, null, { keepParent: true });
    expect(creates.map((c) => 'parentId' in c)).toEqual([false]);
  });
});
