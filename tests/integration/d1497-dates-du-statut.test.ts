/** D-1497 : les dates suivent le statut (carte du Kanban, réserve levée) et la limite de la fiche du projet se lit sur le tableau. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { diffMethods } from '../../src/core/domain/method-diff';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { flux_2_7_0 } from '../../src/core/methods/library/flux-2.7.0';
import { travaux_1_3_0 } from '../../src/core/methods/library/travaux-1.3.0';
import { insertWorkflow, workflowElement } from '../../src/core/packs';
import { stateAdvice } from '../../src/core/studio/method-words';
import type { Atomic } from '../../src/renderer/api/atomic';
import type { CopyCall } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { performTransfer } from '../../src/renderer/features/projects/transfer/transfer-run';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

const today = toIsoDate(new Date());
let env: TestEnv;
let app: BackendApp;
let projectId: string;
const projet = async (definition: typeof flux_2_7_0) => {
  await app.call('methods.importDefinition', { definition });
  projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: definition.key })).id;
};
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
});
afterEach(() => env.cleanup());
const make = (typeKey: string, fields: Record<string, unknown> = {}) => app.call('items.create', { projectId, typeKey, title: 'Essai', fields } as never) as Promise<Item>;
const go = (i: Item, to: string) => app.call('items.transition', { id: i.id, rev: i.rev, to }) as Promise<Item>;
const write = (i: Item, fields: Record<string, unknown>) => app.call('items.update', { id: i.id, rev: i.rev, fields } as never) as Promise<Item>;

/** « Déplacer vers un autre projet » de même méthode ; rend l'élément arrivé. */
const move = async (i: Item, methodKey: string): Promise<Item> => {
  const there = (await app.call('projects.create', { name: 'Bêta', methodKey })).id;
  const atomic: Atomic<CopyCall> = await lotOf<CopyCall>(app);
  return (await performTransfer(app.call.bind(app) as unknown as CopyCall, atomic, projectId, there, { mode: 'move', itemIds: [i.id], types: { [i.typeKey]: i.typeKey } })).made[0]!;
};

describe('carte du Kanban en flux continu', () => {
  beforeEach(() => projet(flux_2_7_0));
  const dates = (i: Item) => [i.fields.commence_le ?? null, i.fields.fin ?? null, i.fields.duree_traversee ?? null];

  it('prend le jour où elle commence et celui où elle finit ; la durée suit', async () => {
    let c = await go(await make('carte'), 'prete');
    expect(dates(c)).toEqual([null, null, null]);
    c = await go(c, 'en_cours');
    expect(dates(c)).toEqual([today, null, null]);
    c = await write(c, { commence_le: addDays(today, -5) });
    c = await go(await go(c, 'en_verification'), 'terminee');
    expect(dates(c)).toEqual([addDays(today, -5), today, 5]);
    // Rouverte : elle n'est plus finie, et a commencé le même jour.
    expect(dates(await go(c, 'en_cours'))).toEqual([addDays(today, -5), null, null]);
  });
  it('un début prévu plus tard n’empêche pas de finir, et ne donne pas une durée négative', async () => {
    const c = await go(await make('carte', { debut: addDays(today, 4), echeance: addDays(today, 9) }), 'terminee');
    expect(dates(c)).toEqual([null, today, null]);
    expect(dates(await go(await go(await make('carte', { debut: addDays(today, 4) }), 'en_cours'), 'terminee'))).toEqual([today, today, 0]);
  });
  it('sans jour de départ noté, la durée part du début, comme avant', async () => {
    expect(dates(await go(await make('carte', { debut: addDays(today, -3) }), 'terminee'))).toEqual([null, today, 3]);
  });
  it('une date écrite à la main est gardée ; une carte déjà en route ne reçoit pas un faux départ', async () => {
    const hand = await go(await make('carte', { commence_le: addDays(today, -8), fin: addDays(today, -1) }), 'terminee');
    expect(dates(hand)).toEqual([addDays(today, -8), addDays(today, -1), 7]);
    // Commencée avant la nouvelle version de la méthode : le jour n'est pas connu.
    const started = await write(await go(await make('carte'), 'en_cours'), { commence_le: null });
    expect(dates(await go(started, 'en_verification'))).toEqual([null, null, null]);
  });
  it('une carte qui commence n’est pas finie : une « Fin » restée d’avant ne la bloque pas', async () => {
    expect(dates(await go(await make('carte', { fin: addDays(today, -20) }), 'en_cours'))).toEqual([today, null, null]);
  });
  it('déplacée dans un autre projet : ses dates suivent, et celles qui manquaient ne deviennent pas le jour du déplacement', async () => {
    const done = await go(await make('carte', { commence_le: addDays(today, -8), fin: addDays(today, -1) }), 'terminee');
    const old = await write(await go(await make('carte'), 'terminee'), { fin: null });
    const moved = await move(done, flux_2_7_0.key);
    expect([moved.state, ...dates(moved)]).toEqual(['terminee', addDays(today, -8), addDays(today, -1), 7]);
    const undated = await move(old, flux_2_7_0.key);
    expect([undated.state, ...dates(undated)]).toEqual(['terminee', null, null, null]);
  });
  it('la limite prise dans la fiche se dit dans la méthode et la comparaison ; un champ absent est refusé', () => {
    const flow = (d: typeof flux_2_7_0) => d.workflows.find((w) => w.key === 'carte')!;
    const started = (d: typeof flux_2_7_0) => flow(d).states.find((s) => s.key === 'en_cours')!;
    expect(stateAdvice(started(flux_2_7_0), flux_2_7_0.projectFields).at(-1)).toBe('Limite de sa colonne au tableau : « Limite de travail en cours (cartes) » de la fiche du projet.');
    const without = structuredClone(flux_2_7_0);
    delete started(without).limitField;
    expect(JSON.stringify(diffMethods(without, flux_2_7_0))).toContain('limite de sa colonne, prise dans la fiche du projet');
    started(without).limitField = 'service';
    expect(validateMethodDefinition(without).issues.map((i) => i.message).join()).toContain('prend sa limite dans un nombre que la fiche du projet n’a pas');
  });
  it('ses statuts s’insèrent dans une méthode dont la fiche n’a pas cette limite', () => {
    const element = workflowElement(flux_2_7_0, 'carte');
    expect(element.workflow.states.some((s) => s.limitField !== undefined)).toBe(false);
    expect(flux_2_7_0.workflows.find((w) => w.key === 'carte')!.states.some((s) => s.limitField !== undefined)).toBe(true);
    const draft = structuredClone(travaux_1_3_0);
    draft.objectTypes.push({ key: 'fiche_libre', label: 'Fiche libre', pluralLabel: 'Fiches libres', refPrefix: 'ZZ', traits: [], fields: [] });
    const inserted = insertWorkflow(draft, element, { label: 'Carte importée', typeKey: 'fiche_libre' });
    expect([inserted.issues, validateMethodDefinition(inserted.definition!).issues]).toEqual([[], []]);
  });
  it('la fin ne précède pas le départ noté', async () => {
    const c = await go(await make('carte'), 'en_cours');
    await expect(write(c, { fin: addDays(today, -1) })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
  it('« Annuler » rend la carte telle qu’elle était', async () => {
    const c = await go(await make('carte'), 'en_cours');
    const back = (await app.call('items.undoTransition', { id: c.id, rev: c.rev })) as Item;
    expect([back.state, ...dates(back)]).toEqual(['a_faire', null, null, null]);
  });
  it('chaque statut mène à tous les autres, comme avant', () => {
    const w = flux_2_7_0.workflows.find((x) => x.key === 'carte')!;
    for (const a of w.states) for (const b of w.states) if (a !== b) expect(w.transitions!.filter((t) => t.to === b.key && t.from.includes(a.key)), `${a.key} vers ${b.key}`).toHaveLength(1);
  });

  it('la limite de la fiche du projet se lit sur la colonne « En cours » ; celle de la colonne la remplace', async () => {
    const view = { projectId, viewKey: 'tableau' };
    const limits = async () => (await app.call('board.get', view)).limits;
    expect(await limits()).toEqual([]);
    const sheet = async (limite: number | null) => {
      const { project } = await app.call('projects.get', { id: projectId });
      await app.call('projects.update', { id: projectId, rev: project.rev, fields: { limite_en_cours: limite } } as never);
    };
    await sheet(3);
    const board = await app.call('board.get', view);
    const columnKey = board.columns.find((c) => c.label === 'En cours')!.id;
    expect(board.limits).toEqual([{ columnKey, limit: 3, fromProject: 'Limite de travail en cours (cartes)' }]);
    await app.call('board.setLimit', { ...view, columnKey, limit: 2 });
    expect(await limits()).toEqual([{ columnKey, limit: 2 }]);
    await app.call('board.setLimit', { ...view, columnKey, limit: null });
    expect(await limits()).toMatchObject([{ limit: 3 }]);
    // Hors de ce qu'une colonne accepte, ou vidée : aucune limite.
    for (const none of [1.5, 5000, null]) {
      await sheet(none);
      expect(await limits(), String(none)).toEqual([]);
    }
  });
});

describe('réserve', () => {
  beforeEach(() => projet(travaux_1_3_0));
  it('levée par son statut, elle porte le jour ; reprise, elle ne le porte plus ; une date choisie est gardée', async () => {
    const lifted = await go(await make('reserve'), 'levee');
    expect(lifted.fields.levee_le).toBe(today);
    expect((await go(lifted, 'ouverte')).fields.levee_le ?? null).toBeNull();
    const chosen = await go(await make('reserve', { levee_le: addDays(today, -2) }), 'levee');
    expect(chosen.fields.levee_le).toBe(addDays(today, -2));
    const back = (await app.call('items.undoTransition', { id: chosen.id, rev: chosen.rev })) as Item;
    expect([back.state, back.fields.levee_le]).toEqual(['ouverte', addDays(today, -2)]);
  });
  it('importée déjà levée, ou déplacée sans date : elle ne prend pas le jour du geste', async () => {
    const sourcePath = join(env.root, 'reserves.csv');
    writeFileSync(sourcePath, `Titre;Statut;Levée le\nJoint fissuré;Levée;\nPorte rayée;Levée;${addDays(today, -30)}\n`);
    const ask = { target: { projectId }, sourcePath, typeKey: 'reserve' };
    const p = await app.call('imports.preview', ask);
    await app.call('imports.execute', { ...ask, fingerprint: p.fingerprint });
    const [joint, porte] = (await app.call('items.list', { projectId, typeKeys: ['reserve'] })) as Item[];
    expect([joint, porte].map((i) => [i!.title, i!.state, i!.fields.levee_le ?? null])).toEqual([['Joint fissuré', 'levee', null], ['Porte rayée', 'levee', addDays(today, -30)]]);
    const moved = await move(joint!, travaux_1_3_0.key);
    expect([moved.state, moved.fields.levee_le ?? null]).toEqual(['levee', null]);
  });
});
