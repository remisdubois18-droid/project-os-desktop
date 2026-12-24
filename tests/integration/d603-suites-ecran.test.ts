/** D-603 : ce que l'écran fait après un automatisme, sur l'API réelle (tâche qui se répète, limite de l'heure, annulation). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChangeNotice, Item } from '../../src/core/contracts/entities';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { FLOW_CAP } from '../../src/core/domain/flows';
import { monde, nettoyer } from '../helpers/automatismes';

// Chemins calculés : ces fichiers de l'écran tirent les types du DOM, absents du projet node.
const APRES = '../../src/renderer/features/flows/after-flows';
const STATUTS = '../../src/renderer/features/projects/status-repeat/status-events';

interface Dit {
  ton: 'info' | 'error';
  titre: string;
  lignes?: string[];
  gestes?: { label: string; run: () => void }[];
}
let arret: () => void = () => undefined;
beforeEach(() => void vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined }));
afterEach(() => {
  arret();
  vi.unstubAllGlobals();
  nettoyer();
});

async function ecran() {
  const m = await monde();
  vi.stubGlobal('window', { projectOs: { invoke: (method: string, params: unknown, options?: { batch?: string }) => m.app.invoke(method, params, options), on: () => () => undefined } });
  const { afterFlows } = (await import(APRES)) as { afterFlows: (tell: () => unknown) => { hear(n: ChangeNotice[]): void; stop(): void } };
  const dits: Dit[] = [];
  const apres = afterFlows(() => ({
    info: (titre: string, o?: { actions?: Dit['gestes'] }) => void dits.push({ ton: 'info', titre, ...(o?.actions ? { gestes: o.actions } : {}) }),
    error: (titre: string, lignes?: string[]) => void dits.push({ ton: 'error', titre, ...(lignes ? { lignes } : {}) }),
    success: () => undefined,
  }));
  arret = () => apres.stop();
  m.app.onChange((n) => apres.hear(n));
  const attendre = (n: number) => vi.waitFor(() => expect(dits).toHaveLength(n), { timeout: 5000 });
  const parentRepete = async () => {
    await m.regle({ when: { kind: 'children' }, then: [{ kind: 'state', to: 'terminee' }] });
    const parent = await m.action('Relever le courrier', { echeance: addDays(today, 1) });
    await m.app.call('automation.setDueRepeat', { projectId: m.p.id, itemId: parent.id, rule: { unit: 'week', every: 1, anchorDay: Number(addDays(today, 1).slice(8)) } } as never);
    const enfant = await m.action('Ouvrir la boîte', {}, { parentId: parent.id });
    return { parent, enfant };
  };
  const ouverts = async () => (await m.app.call('items.list', { projectId: m.p.id })).filter((i: Item) => !i.deletedAt && i.state === 'a_faire');
  return { ...m, dits, attendre, parentRepete, ouverts };
}
const today = toIsoDate(new Date());

describe('tâche qui se répète, terminée par un automatisme', () => {
  it('la suivante est créée et annoncée ; annuler le geste la reprend', async () => {
    const { app, lire, vers, dits, attendre, parentRepete, ouverts } = await ecran();
    const { parent, enfant } = await parentRepete();
    const fini = await vers(enfant.id, 'en_cours', 'terminee');
    await attendre(1);
    expect(dits[0]).toMatchObject({ ton: 'info', titre: expect.stringContaining('Action suivante créée'), gestes: [{ label: 'Annuler la suivante' }] });
    expect(await ouverts()).toMatchObject([{ title: 'Relever le courrier', fields: { echeance: addDays(today, 8) } }]);
    await app.call('items.undoTransition', { id: enfant.id, rev: fini.rev });
    await attendre(2);
    expect((await ouverts()).map((i) => i.id)).toEqual([parent.id]);
    expect((await lire(parent.id)).state).toBe('a_faire');
    const { dueRepeats } = await app.call('automation.list', { projectId: parent.projectId });
    expect(dueRepeats.map((r) => r.cardId)).toEqual([parent.id]);
  });

  it('suivante déjà annulée par la personne : annuler ensuite le geste ne la reprend pas une seconde fois', async () => {
    const { app, vers, dits, attendre, parentRepete, ouverts } = await ecran();
    const { parent, enfant } = await parentRepete();
    const fini = await vers(enfant.id, 'en_cours', 'terminee');
    await attendre(1);
    dits[0]!.gestes![0]!.run();
    await attendre(2);
    await app.call('items.undoTransition', { id: enfant.id, rev: fini.rev });
    await new Promise((r) => setTimeout(r, 300));
    expect(dits).toHaveLength(2);
    expect((await ouverts()).map((i) => i.id)).toEqual([parent.id]);
  });

  it('sa fiche est ouverte : elle s’en charge, rien n’est créé deux fois', async () => {
    const { vers, dits, parentRepete, ouverts } = await ecran();
    const { parent, enfant } = await parentRepete();
    const { claimRepeat, subscribeStatusReached } = (await import(STATUTS)) as { claimRepeat(id: string): () => void; subscribeStatusReached(l: (e: { itemId: string; state: string }) => void): () => void };
    const recus: { itemId: string; state: string }[] = [];
    const fin = [claimRepeat(parent.id), subscribeStatusReached((e) => void recus.push(e))];
    await vers(enfant.id, 'en_cours', 'terminee');
    await vi.waitFor(() => expect(recus).toMatchObject([{ itemId: parent.id, state: 'terminee' }]));
    fin.forEach((f) => f());
    expect(dits).toEqual([]);
    expect(await ouverts()).toEqual([]);
  });
});

describe('limite de l’heure', () => {
  it('une seule phrase pour tout le geste, avec le nombre d’éléments laissés de côté', async () => {
    const { app, regle, action, vers, dits, attendre } = await ecran();
    await regle({ when: { kind: 'state', to: 'en_cours' }, then: [{ kind: 'value', field: 'priorite', value: 'haute' }] });
    const items: Item[] = [];
    for (let i = 0; i < FLOW_CAP + 3; i += 1) items.push(await action(`Action ${i}`));
    app.requireSession().tx(() => { for (const i of items.slice(0, FLOW_CAP)) app.requireSession().items.transition({ id: i.id, rev: i.rev, to: 'en_cours' }); });
    for (const i of items.slice(FLOW_CAP)) await vers(i.id, 'en_cours');
    await attendre(1);
    expect(dits[0]).toMatchObject({ ton: 'error', titre: 'Les automatismes de « Refonte » ont atteint leur limite', lignes: [expect.stringContaining('3 éléments n’ont pas été traités'), expect.any(String)] });
  });
});
