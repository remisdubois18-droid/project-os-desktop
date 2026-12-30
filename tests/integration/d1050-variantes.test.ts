/** Variantes du planning (D-1050, UC-16), API réelle : une variante n'écrit rien dans le projet ; la reprise écrit tout ce qui est choisi, ou rien, et s'annule. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item, Link } from '../../src/core/contracts/entities';
import { DEFAULT_CHANCE, EMPTY_VARIANT, type VariantStudy } from '../../src/core/whatif/model';
import { isPlanDate, overlayItem, setDates, variantChanges, withChanges, withoutChanges } from '../../src/core/whatif/variant';
import { plannedFinish } from '../../src/core/domain/wbs-rollup';
import { trendRows } from '../../src/core/whatif/trend';
import { createLink, writeDates, writeProgress, writeShift, type Atomic, type GanttCall } from '../../src/renderer/features/projects/gantt/gantt-write';
import { ONLY_DATES, variantCalls, type VariantDeskStore } from '../../src/renderer/features/projects/views/variant-calls';
import { adoptChanges, undoAdopted } from '../../src/renderer/features/projects/views/variant-adopt';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let lot: Atomic<GanttCall>;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.board' })).id;
  lot = await lotOf<GanttCall>(app);
});
afterEach(() => env.cleanup());

const add = (title: string, start: string, due: string) => app.call('items.create', { projectId, typeKey: 'carte', title, fields: { debut: start, echeance: due } }) as Promise<Item>;
const items = () => app.call('items.list', { projectId }) as Promise<Item[]>;
const links = () => app.call('links.list', { projectId, kind: 'depends_on', includeIncoming: true }) as Promise<Link[]>;
const defOf = async () => (await app.call('projects.get', { id: projectId })).method.definition;

async function open(study: VariantStudy) {
  const real = new Map((await items()).map((i) => [i.id, i]));
  const def = await defOf();
  let rev = study.rev;
  let n = 0;
  const store: VariantDeskStore = {
    content: study.content,
    isDate: (i, key) => isPlanDate(def, i, key),
    realItem: (id) => real.get(id),
    realLinks: links,
    bump: () => undefined,
    shown: (i) => overlayItem(i, store.content),
    newId: () => `lien-${(n += 1)}`,
    save: async (content) => void (rev = (await app.call('study.update', { id: study.id, rev, content })).rev),
  };
  return { store, ...variantCalls(projectId, store) };
}
const variant = async () => (await app.call('study.create', { projectId, kind: 'variant', name: ' Plan B ', content: EMPTY_VARIANT })) as VariantStudy;

describe('variantes du planning', () => {
  it('essaie sans toucher au projet, compare, reprend un choix et l’annule', async () => {
    const [a, b, c] = [await add('A', '2031-10-13', '2031-10-17'), await add('B', '2031-10-20', '2031-10-24'), await add('C', '2031-10-20', '2031-10-31')];
    const study = await variant();
    expect(study.name).toBe('Plan B');
    const { call, atomic, store } = await open(study);
    const before = [await items(), await links()];
    const shifted = await writeShift(call, [
      { item: a, fields: { echeance: '2031-10-24' }, before: { echeance: '2031-10-17' } },
      { item: b, fields: { debut: '2031-10-27', echeance: '2031-11-07' }, before: { debut: '2031-10-20', echeance: '2031-10-24' } },
    ], () => undefined, atomic);
    expect(shifted.steps).toHaveLength(2);
    expect((await createLink(call, { projectId, pred: a.id, succ: b.id, existing: [] })).ok).toBe(true);
    // Une boucle, un avancement : refusés, la variante reste telle quelle.
    expect(await createLink(call, { projectId, pred: b.id, succ: a.id, existing: [] })).toMatchObject({ ok: false });
    expect(await writeProgress(call, c, { percentComplete: 50, actualStart: null, actualEnd: null })).toEqual({ ok: false, why: ONLY_DATES });
    expect([await items(), await links()]).toEqual(before);

    const kept = (await app.call('study.list', { projectId, kind: 'variant' }))[0] as VariantStudy;
    expect(kept.content).toEqual(store.content);
    const def = await defOf();
    const changes = variantChanges(def, await items(), await links(), kept.content);
    expect(changes.map((x) => x.kind)).toEqual(['dates', 'dates', 'link-added']);
    expect(plannedFinish(def, await items())).toBe('2031-10-31');
    expect(plannedFinish(def, (await items()).map((i) => overlayItem(i, kept.content)))).toBe('2031-11-07');

    const ref = (id: string) => id;
    const chosen = changes.filter((x) => x.kind !== 'dates' || x.itemId === b.id);
    const r = await adoptChanges(lot, projectId, chosen, ref);
    if (!r.ok) throw new Error(r.why);
    expect((await app.call('items.get', { id: b.id })).fields.echeance).toBe('2031-11-07');
    expect((await app.call('items.get', { id: a.id })).fields.echeance).toBe('2031-10-17');
    expect(await links()).toHaveLength(1);
    expect(variantChanges(def, await items(), await links(), withoutChanges(kept.content, chosen)).map((x) => x.key)).toEqual([`d:${a.id}`]);
    expect(await undoAdopted(lot, r.undos, ref)).toMatchObject({ ok: true });
    expect(variantChanges(def, await items(), await links(), withChanges(withoutChanges(kept.content, chosen), chosen, new Map()))).toEqual(changes);
    expect((await app.call('items.get', { id: b.id })).fields.echeance).toBe('2031-10-24');
    expect(await links()).toHaveLength(0);
  });

  it('signale une date changée dans le projet, et ne reprend rien si elle change pendant la comparaison', async () => {
    const [a, b] = [await add('A', '2031-10-13', '2031-10-17'), await add('B', '2031-10-20', '2031-10-24')];
    const { call, store } = await open(await variant());
    for (const i of [a, b]) await writeDates(call, i, { echeance: '2031-12-01' }, { echeance: String(i.fields.echeance) });
    await app.call('items.update', { id: a.id, rev: a.rev, fields: { echeance: '2031-10-22' } });
    const def = await defOf();
    const seen = variantChanges(def, await items(), await links(), store.content);
    expect(seen.map((x) => x.kind === 'dates' && x.stale)).toEqual([true, false]);
    await app.call('items.update', { id: b.id, rev: b.rev, fields: { echeance: '2031-10-28' } });
    expect((await adoptChanges(lot, projectId, seen, (id) => id)).ok).toBe(false);
    expect((await app.call('items.get', { id: a.id })).fields.echeance).toBe('2031-10-22');
  });

  it('refuse un champ qui n’est pas une date, même vidé', async () => {
    const a = await add('A', '2031-10-13', '2031-10-17');
    const { call, store } = await open(await variant());
    for (const fields of [{ responsable: null }, { responsable: '2031-10-17' }]) await expect(call('items.update', { id: a.id, rev: a.rev, fields })).rejects.toThrow(ONLY_DATES);
    expect(store.content).toEqual(EMPTY_VARIANT);
    await call('items.update', { id: a.id, rev: a.rev, fields: { echeance: null } });
    expect(store.content.items[a.id]!.dates).toEqual({ echeance: null });
  });

  it('reprise annulée : le lien remis reste retiré dans la variante, et les gestes faits entre-temps restent', async () => {
    const [a, b] = [await add('A', '2031-10-13', '2031-10-17'), await add('B', '2031-10-20', '2031-10-24')];
    await app.call('links.create', { projectId, fromId: b.id, toId: a.id, kind: 'depends_on' });
    const { call, store } = await open(await variant());
    await call('links.delete', { id: (await links())[0]!.id });
    await call('items.update', { id: b.id, rev: b.rev, fields: { echeance: '2031-10-29' } });
    const def = await defOf();
    const chosen = variantChanges(def, await items(), await links(), store.content);
    const r = await adoptChanges(lot, projectId, chosen, (id) => id);
    if (!r.ok) throw new Error(r.why);
    // Entre la reprise et son annulation, un autre geste dans la variante.
    const between = setDates(withoutChanges(store.content, chosen), a, { echeance: '2031-10-16' });
    const undone = await undoAdopted(lot, r.undos, (id) => id);
    if (!undone.ok) throw new Error(undone.why);
    const back = withChanges(between, chosen, undone.relinked);
    const seen = variantChanges(def, await items(), await links(), back);
    expect(seen.map((x) => x.kind).sort()).toEqual(['dates', 'dates', 'link-removed']);
    expect(seen.some((x) => x.kind === 'dates' && x.stale)).toBe(false);
  });

  it('fin du planning : la date propre d’un parent ne compte pas, ni ici ni dans les jalons qui glissent', async () => {
    const parent = await add('Lot', '2031-10-13', '2031-12-19');
    await app.call('items.create', { projectId, typeKey: 'carte', title: 'Pose', parentId: parent.id, fields: { debut: '2031-10-13', echeance: '2031-10-17' } });
    const def = await defOf();
    expect(plannedFinish(def, await items())).toBe('2031-10-17');
    expect(trendRows(def, [], await items()).find((x) => x.key === 'end')!.dates).toEqual(['2031-10-17']);
  });

  it('un retour à la date du projet n’est plus un changement', async () => {
    const a = await add('A', '2031-10-13', '2031-10-17');
    const { call, store } = await open(await variant());
    await writeDates(call, a, { echeance: '2031-12-01' }, { echeance: '2031-10-17' });
    await writeDates(call, a, { echeance: '2031-10-17' }, { echeance: '2031-12-01' });
    expect(store.content).toEqual(EMPTY_VARIANT);
  });

  it('refuse une variante changée ailleurs, un contenu d’une autre sorte et un nom vide ; oublie un élément effacé', async () => {
    const a = await add('A', '2031-10-13', '2031-10-17');
    const v = await variant();
    const v2 = await app.call('study.update', { id: v.id, rev: v.rev, content: { ...EMPTY_VARIANT, items: { [a.id]: { dates: { echeance: '2031-12-01' }, was: { echeance: '2031-10-17' } } } } });
    await expect(app.call('study.update', { id: v.id, rev: v.rev, name: 'X' })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('study.update', { id: v.id, rev: v2.rev, content: DEFAULT_CHANCE })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('study.create', { projectId, kind: 'variant', name: '  ', content: EMPTY_VARIANT })).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('items.delete', { id: a.id, rev: a.rev });
    await app.call('trash.purge', { projectId, targets: [{ kind: 'item', id: a.id }] });
    expect((await app.call('study.list', { projectId }))[0]!.content).toEqual(EMPTY_VARIANT);
    expect(await app.call('study.list', { projectId })).toHaveLength(1);
  });
});
