/**
 * EQUIPE-DROITS, étape 1b, relance 1, décision (f) de la coordination (D-274 ; demandes 1b-D5 et 1b-D6 ; UC-08, UC-16, UC-36) : **une liste
 * devenue partielle ne se présente jamais comme complète, à l'écran non plus**. Contre le vrai serveur, par les fonctions mêmes de l'écran
 * (aucun `.tsx`) : l'aide commune « lit chaque élément du projet » (`readsEachItem`, réemployée par `readsAllItems` du Pareto), la copie
 * d'un tableau et l'enregistrement comme modèle (`readBoardSource`), les boutons de colonne (`readButtonContext`, `previewOf`,
 * `runButton`) et le tableau de bord exporté (`documents.exportDashboard`).
 * Prénoms : Wil (liste tout le tableau, ne lit qu'une carte), Léa (liste et lit tout).
 */
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { InvokeOptions, ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { Item } from '../../src/core/contracts/entities';
import type { ObjectTypeDef } from '../../src/core/contracts/method';
import type { ButtonSpec } from '../../src/core/domain/automation-steps';
import { newId } from '../../src/core/domain/ids';
import { SOURCE_UNREAD } from '../../src/core/domain/project-copy';
import { PARTIAL_READ_DASHBOARD_NOTE } from '../../src/core/finance';
import { COLUMN_BUTTON_PARTIAL, previewOf, readButtonContext, runButton, type RunRights } from '../../src/renderer/features/projects/views/automation-run';
import { readBoardSource } from '../../src/renderer/features/projects/views/board-copy-run';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';
import { ALL, callOf, DAYS, defOf, publishWithOwner, READ, TODAY, VIEW } from './t11-exec-montage';

/* Code de l'interface chargé à l'exécution : `tsconfig.node.json` n'a pas les types du DOM (comme `raid-droits`). */
const RUNTIME = {
  client: '../../src/renderer/api/client',
  sort: '../../src/renderer/features/projects/views/use-sort-state',
  analyses: '../../src/renderer/features/analyses/data',
  buttons: '../../src/renderer/features/projects/views/use-automations',
};
type ReadsEach = (project: { id: string; copy?: true | undefined }) => Promise<boolean>;
let readsEachItem: ReadsEach;
let readsAllItems: ReadsEach;
let resetExpectedAccount: () => void;
/** Droits des boutons lus par l'écran, sans trace (`use-automations.ts`) : `partial` dit si le compte ne lit pas chaque élément. */
let readRights: (projectId: string) => Promise<{ partial: boolean; rights: RunRights }>;

let current: BackendApp | null = null;
const bridge = {
  platform: process.platform,
  invoke: async (method: string, params: unknown, options?: InvokeOptions) => current!.invoke(method, params, options),
  on: () => () => undefined,
} as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

let env: TestEnv;
let printer: FakePrinter;
afterEach(() => {
  current = null;
  env?.cleanup();
});
beforeAll(async () => {
  ({ resetExpectedAccount } = (await import(RUNTIME.client)) as { resetExpectedAccount: () => void });
  ({ readsEachItem } = (await import(RUNTIME.sort)) as unknown as { readsEachItem: ReadsEach });
  ({ readsAllItems } = (await import(RUNTIME.analyses)) as unknown as { readsAllItems: ReadsEach });
  ({ readRights } = (await import(RUNTIME.buttons)) as unknown as { readRights: typeof readRights });
});

const WS = { kind: 'workspace' } as const;
const cap = (method: string, scope: AccessPermission['scope'] = WS): AccessPermission => ({ grant: { kind: 'capability', method }, scope });
/** Tout ce que le tableau, ses boutons et son tableau de bord lisent ou écrivent, hors « Lire un objet ». */
const BOARD = [
  'projects.get', 'items.list', 'board.get', 'board.getArchive', 'board.getTemplates', 'board.getDone', 'label.get', 'checklist.counts', 'checklist.list',
  'automation.list', 'automation.beginRun', 'automation.finishRun', 'automation.markUndone', 'board.placeCard', 'items.update', 'documents.exportDashboard',
].map((m) => cap(m));

/** Tableau libre « Libre » : trois colonnes, quatre cartes dans « À faire » ; un bouton de colonne (déplacer vers « Fait ») et un bouton de carte. */
async function world() {
  env = testEnv();
  printer = fakePrinter();
  const app = env.makeApp({ printer });
  current = app;
  resetExpectedAccount();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await publishWithOwner(app, 'essai.libre');
  const project = await app.call('projects.create', { name: 'Libre', methodKey: 'essai.libre' });
  const [todo, , fait] = (await app.call('board.createColumns', { projectId: project.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }, { label: 'Fait', rank: '00000003V' }] })).columns;
  const cards: Item[] = [];
  for (const title of ['Carte de Wil', 'CARTE-SECRETE-1', 'CARTE-SECRETE-2', 'CARTE-SECRETE-3']) {
    const card = await app.call('items.create', { projectId: project.id, typeKey: 'action', title, fields: {} });
    await app.call('board.placeCard', { itemId: card.id, viewKey: VIEW, columnId: todo!.id, rank: `r${cards.length}` });
    cards.push(card);
  }
  const columnSpec = { target: { kind: 'column', column: todo!.id, doneOnly: false }, steps: [{ kind: 'move', column: fait!.id }] } as unknown as ButtonSpec;
  const cardSpec = { target: { kind: 'card' }, steps: [{ kind: 'move', column: fait!.id }] } as unknown as ButtonSpec;
  const save = async (scope: 'card' | 'board', title: string, spec: ButtonSpec) =>
    (await app.call('automation.saveButton', { projectId: project.id, viewKey: VIEW, scope, title, spec: spec as never })).buttons.find((b) => b.title === title)!;
  const columnButton = await save('board', 'Tout finir', columnSpec);
  const cardButton = await save('card', 'Finir', cardSpec);
  const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[]) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: acc.id });
    resetExpectedAccount();
    return acc;
  };
  const wil = () => member('Wil', [...BOARD, cap('items.get', { kind: 'object', objectId: cards[0]!.id })]);
  const lea = () => member('Léa', [...BOARD, cap('items.get')]);
  const placed = async () => (await app.requireSession().db.all<{ item_id: string; column_id: string }>('SELECT item_id, column_id FROM board_placements ORDER BY item_id')).map((r) => `${r.item_id}:${r.column_id}`);
  return { app, project, todo: todo!, fait: fait!, cards, columnSpec, cardSpec, columnButton, cardButton, owner, wil, lea, placed };
}
type World = Awaited<ReturnType<typeof world>>;

const denials = (app: BackendApp) => app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;
/** `call` de l'écran qui note les méthodes appelées. */
function recording(app: BackendApp) {
  const called: string[] = [];
  const call = (m: string, p: unknown): Promise<unknown> => {
    called.push(m);
    return callOf(app)(m, p);
  };
  return { call, called };
}
/** Ce que fait l'écran : droits lus sans trace (`readRights`), puis le tableau lu avec ce que ces droits disent de la lecture du projet. */
const context = async (w: World, call = callOf(w.app)) => {
  const { partial } = await readRights(w.project.id);
  return readButtonContext(call, { projectId: w.project.id, viewKey: VIEW, def: await defOf(w.app, w.project.id), me: 'Moi', read: READ, dueDays: DAYS, partial });
};
const boardInput = async (w: World) => {
  const def = await defOf(w.app, w.project.id);
  const view = def.views.find((v) => v.kind === 'kanban')!;
  return { projectId: w.project.id, viewKey: view.key, typeKeys: view.typeKeys, types: def.objectTypes as ObjectTypeDef[], withCards: true };
};

describe('relance 1 de 1b, (f) : l’aide commune « lit chaque élément du projet »', () => {
  it('Wil (liste tout, ne lit qu’une carte) : non ; Léa (liste et lit tout), l’administrateur et le poste seul : oui ; une copie : non ; aucun refus inscrit', async () => {
    const w = await world();
    // Poste seul ? Non : l'équipe est activée. L'administrateur lit tout.
    resetExpectedAccount();
    expect(await readsEachItem({ id: w.project.id })).toBe(true);
    await w.wil();
    const before = denials(w.app);
    // Témoin : sa liste est entière en droit, mais ne rend que sa carte.
    const mine = await w.app.call('access.myPermissions', { projectId: w.project.id });
    expect(mine.capabilities.find((c) => c.method === 'items.list')?.decision).toBe('granted');
    expect((await w.app.call('items.list', { projectId: w.project.id })).map((i) => i.title)).toEqual(['Carte de Wil']);
    expect(await readsEachItem({ id: w.project.id })).toBe(false);
    // Le Pareto réemploie la même aide : son comptage est marqué partiel pour Wil (avant : `items.list` seul, donc « complet »).
    expect(await readsAllItems({ id: w.project.id })).toBe(false);
    expect(denials(w.app)).toBe(before);
    await w.lea();
    expect(await readsEachItem({ id: w.project.id })).toBe(true);
    expect(await readsAllItems({ id: w.project.id })).toBe(true);
    expect(await readsEachItem({ id: w.project.id, copy: true })).toBe(false);
  }, 60_000);

  it('poste seul (mode individuel) : oui, sans lire l’aperçu des droits', async () => {
    env = testEnv();
    const app = env.makeApp();
    current = app;
    resetExpectedAccount();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'seul'), name: 'Seul' });
    const p = await app.call('projects.create', { name: 'Seul', methodKey: 'builtin.simple' });
    expect(await readsEachItem({ id: p.id })).toBe(true);
    expect(await readsAllItems({ id: p.id })).toBe(true);
  }, 60_000);
});

describe('relance 1 de 1b, (f) : copie d’un tableau et enregistrement comme modèle', () => {
  it('Wil : refusé avant toute lecture du tableau, avec la phrase de la copie d’un projet ; aucun refus inscrit ; Léa lit les quatre cartes', async () => {
    const w = await world();
    await w.wil();
    const before = denials(w.app);
    const probe = recording(w.app);
    await expect(readBoardSource(probe.call, await boardInput(w))).rejects.toThrow(SOURCE_UNREAD);
    expect(SOURCE_UNREAD).toContain('Votre compte ne lit pas tout ce projet');
    expect(probe.called).toEqual(['access.myPermissions']);
    expect(denials(w.app)).toBe(before);
    await w.lea();
    const read = await readBoardSource(callOf(w.app), await boardInput(w));
    expect(read.items.map((i) => i.title).sort()).toEqual(['CARTE-SECRETE-1', 'CARTE-SECRETE-2', 'CARTE-SECRETE-3', 'Carte de Wil']);
  }, 60_000);
});

describe('relance 1 de 1b, (f) : boutons de colonne', () => {
  it('Wil : le bouton de colonne est bloqué avec sa phrase, rien n’est déplacé, aucune exécution ouverte ; son bouton de carte reste offert', async () => {
    const w = await world();
    await w.wil();
    const before = denials(w.app);
    const placedBefore = await w.placed();
    const reads = recording(w.app);
    const ctx = await context(w, reads.call);
    expect(ctx.partial).toBe(true);
    // La suite n'appelle rien de plus qu'avant (l'aperçu des droits est lu par l'écran, pas par elle).
    expect(reads.called).not.toContain('access.myPermissions');
    const plan = previewOf(ctx, w.columnSpec, null, ALL, TODAY);
    expect(plan).toMatchObject({ blocked: COLUMN_BUTTON_PARTIAL, willDo: [], notTouched: [] });
    expect(COLUMN_BUTTON_PARTIAL).toContain('ne lit pas chaque élément');
    const probe = recording(w.app);
    const result = await runButton(probe.call, ctx, { buttonId: w.columnButton.id, scope: 'board', spec: w.columnSpec, pressedId: null, today: TODAY, station: 'poste-essai', pressId: newId(), rights: ALL });
    expect(result).toMatchObject({ started: false, refusal: COLUMN_BUTTON_PARTIAL, touched: 0 });
    expect(probe.called).toEqual([]);
    expect(await w.placed()).toEqual(placedBefore);
    // Le bouton d'une carte qu'il lit n'est pas bloqué par cette garde.
    expect(previewOf(ctx, w.cardSpec, w.cards[0]!.id, ALL, TODAY).blocked).toBeNull();
    expect(denials(w.app)).toBe(before);
  }, 60_000);

  it('Léa : le même bouton de colonne s’applique aux quatre cartes ; poste seul : contexte non partiel', async () => {
    const w = await world();
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    expect((await context(w)).partial).toBeUndefined();
    await w.lea();
    const ctx = await context(w);
    expect(ctx.partial).toBeUndefined();
    const plan = previewOf(ctx, w.columnSpec, null, ALL, TODAY);
    expect(plan.blocked).toBeNull();
    expect(plan.willDo).toHaveLength(4);
    const result = await runButton(callOf(w.app), ctx, { buttonId: w.columnButton.id, scope: 'board', spec: w.columnSpec, pressedId: null, today: TODAY, station: 'poste-essai', pressId: newId(), rights: ALL });
    expect(result).toMatchObject({ started: true, refusal: null, touched: 4 });
    expect((await w.placed()).every((p) => p.endsWith(`:${w.fait.id}`))).toBe(true);
  }, 60_000);

  it('droits des boutons lus par l’écran : `partial` pour Wil seulement, les autres droits inchangés ; aucun refus inscrit', async () => {
    const w = await world();
    expect((await readRights(w.project.id)).partial).toBe(false);
    await w.wil();
    const before = denials(w.app);
    const wil = await readRights(w.project.id);
    expect(wil.partial).toBe(true);
    expect(wil.rights).toMatchObject({ place: true, press: true, edit: true });
    expect(denials(w.app)).toBe(before);
    await w.lea();
    expect((await readRights(w.project.id)).partial).toBe(false);
  }, 60_000);
});

describe('relance 1 de 1b, (f) : tableau de bord exporté (BAO-16, demande 1b-D5)', () => {
  const exported = async (w: World) => {
    await w.app.call('documents.exportDashboard', { projectId: w.project.id, today: TODAY, sections: [], format: 'pdf', targetPath: join(env.root, `tdb-${newId()}.pdf`) });
    return printer.calls[printer.calls.length - 1]!.html;
  };

  it('Wil : la mention « lecture partielle » est écrite sous le titre, aucune carte non lue ; Léa et le poste seul : aucune mention', async () => {
    const w = await world();
    await w.wil();
    const before = denials(w.app);
    const html = await exported(w);
    expect(PARTIAL_READ_DASHBOARD_NOTE).toBe('Tableau de bord établi sur les éléments que votre compte lit (lecture partielle du projet).');
    expect(html).toContain('Tableau de bord — Libre');
    expect(html).toContain(PARTIAL_READ_DASHBOARD_NOTE);
    expect(html.indexOf(PARTIAL_READ_DASHBOARD_NOTE)).toBeGreaterThan(html.indexOf('Tableau de bord — Libre'));
    expect(html).not.toContain('CARTE-SECRETE');
    expect(denials(w.app)).toBe(before);
    await w.lea();
    const whole = await exported(w);
    expect(whole).toContain('Tableau de bord — Libre');
    expect(whole).not.toContain('lecture partielle');
  }, 60_000);

  it('aperçu des droits illisible pendant l’export : la mention est écrite (au plus prudent), même pour Léa', async () => {
    const w = await world();
    await w.lea();
    const real = w.app.call.bind(w.app);
    (w.app as { call: unknown }).call = (m: string, p: unknown) => (m === 'access.myPermissions' ? Promise.reject(new Error('lecture en échec')) : (real as (m: string, p: unknown) => Promise<unknown>)(m, p));
    try {
      expect(await exported(w)).toContain(PARTIAL_READ_DASHBOARD_NOTE);
    } finally {
      (w.app as { call: unknown }).call = real;
    }
  }, 60_000);
});
