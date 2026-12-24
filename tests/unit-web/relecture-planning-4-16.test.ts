/**
 * Relecture du Planning, défauts 4 et 16 (D-558) : les jours pris d'une personne ne dépendent pas du projet d'où l'on regarde.
 * Le vrai écran « Équipe » est rendu sur le vrai service (base temporaire) ; `useQuery` rejoue les lectures de l'écran jusqu'à ce que toutes soient faites.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiMethod, ApiParams, ApiResult } from '../../src/core/contracts/api';
import type { ChangeNotice, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin/simple';

interface BackendApp {
  call<M extends ApiMethod>(method: M, params?: ApiParams<M>): Promise<ApiResult<M>>;
}
interface TestEnv {
  workspacesDir: string;
  makeApp(): BackendApp;
  cleanup(): void;
}
// Chemin calculé : le montage du service tire les types de Node, absents du projet de l'écran.
const backendHelper = '../helpers/backend';
const { testEnv } = (await import(backendHelper)) as { testEnv(): TestEnv };

let env: TestEnv;
let app: BackendApp;
/** Lectures refusées par le service, pour un essai : « méthode projet ». */
const refused = new Set<string>();
/** Ce que la liste des projets dit en plus d'un projet : copie partielle, copie rendue. */
const marks = new Map<string, object>();
const asked: { method: string; params: unknown }[] = [];
const reads = new Map<string, { data?: unknown; failed?: boolean }>();
const refreshes: { source: string; on: (n: ChangeNotice[]) => boolean }[] = [];
const waiting: Promise<unknown>[] = [];
const display = { anchor: '2027-01-04', weeks: 8, others: false, everyone: false };

vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  onAppEvent: () => () => undefined,
  call: async (method: string, params?: Record<string, unknown>) => {
    asked.push({ method, params });
    if (refused.has(`${method} ${String(params?.id ?? params?.projectId)}`)) throw Object.assign(new Error('Lecture refusée.'), { code: 'FORBIDDEN' });
    const answer = await (app.call as (m: string, p?: unknown) => Promise<unknown>)(method, params);
    return method === 'projects.list' ? (answer as { id: string }[]).map((p) => ({ ...p, ...marks.get(p.id) })) : answer;
  },
}));
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (read: () => Promise<unknown>, deps: unknown[], on: (n: ChangeNotice[]) => boolean = () => true) => {
    const key = `${String(read)} ${JSON.stringify(deps)}`;
    const known = reads.get(key);
    if (!known) {
      reads.set(key, {});
      refreshes.push({ source: String(read), on });
      waiting.push(read().then((data) => reads.set(key, { data }), () => reads.set(key, { failed: true })));
    }
    return { data: known?.data, error: null, failed: known?.failed === true, loading: !known, status: 'ready', reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/features/projects/views/view-display-memory', async (orig) => ({ ...(await orig<object>()), useDisplay: () => [display, () => undefined] }));
const { TeamView } = await import('../../src/renderer/features/projects/views/TeamView');

/** Écran « Équipe » d'un projet, une fois toutes ses lectures faites. */
async function screen(projectId: string, others = false): Promise<string> {
  Object.assign(display, { others });
  reads.clear();
  refreshes.length = 0;
  const { project, method } = await app.call('projects.get', { id: projectId });
  const items = await app.call('items.list', { projectId });
  const view = method.definition.views.find((v) => v.kind === 'timeline')!;
  for (;;) {
    const html = renderToStaticMarkup(createElement(TeamView, { view, ctx: { project, method, items, boards: [], moduleData: {}, openItem: () => undefined } as never }));
    if (waiting.length === 0) return html.replace(/<!-- -->/g, '').replace(/&#x27;/g, '’');
    await Promise.all(waiting.splice(0));
  }
}
/** Ligne d'une personne : jours pris, puis titres de ses tâches ouvertes, dans l'ordre alphabétique (une tâche terminée ou annulée, chacune son dessin, ne prend aucun jour). */
function row(html: string, person: string): { busy: string | undefined; bars: string[] } {
  const section = html.split('<section').find((s) => s.includes(`data-person="${person}"`)) ?? '';
  const bars = [...section.matchAll(/class="team-bar([ "][^>]*)>(?:(?!team-bar-title).)*team-bar-title">([^<]*)</gs)].filter((m) => !/is-closed|is-cancelled/.test(m[1]!));
  return { busy: /<small>([^<]*)<\/small>/.exec(section)?.[1], bars: bars.map((m) => m[2]!).sort() };
}
/** Tâches d'un projet vues d'un autre : celles qui portent son nom. */
const from = (r: { bars: string[] }, name: string): string[] => r.bars.filter((b) => b.startsWith(`${name} : `)).map((b) => b.slice(name.length + 3));

const project = async (name: string, methodKey: string): Promise<string> => (await app.call('projects.create', { name, methodKey })).id;
const add = (projectId: string, typeKey: string, title: string, fields: Record<string, string>, parentId?: string): Promise<Item> =>
  app.call('items.create', { projectId, typeKey, title, fields, ...(parentId ? { parentId } : {}) });
const zoe = { responsable: 'Zoé Lambert' };

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: `${env.workspacesDir}/ws`, name: 'Plans' });
});
afterEach(() => {
  refused.clear();
  marks.clear();
  asked.length = 0;
  env.cleanup();
});

/** Trois projets de méthodes différentes, tous à Zoé Lambert (relevé du défaut 4). */
async function threeProjects() {
  const a = await project('Zone A', 'builtin.simple');
  const b = await project('Zone B', 'builtin.phases');
  const c = await project('Zone C', 'builtin.board');
  await add(a, 'action', 'Tâche A', { ...zoe, echeance: '2027-01-04' });
  await add(a, 'risque', 'Risque A', { proprietaire: 'Zoé Lambert', echeance_traitement: '2027-01-05' });
  await add(b, 'action', 'Tâche B', { ...zoe, echeance: '2027-01-06' });
  await add(b, 'livrable', 'Livrable B', { ...zoe, echeance: '2027-01-07' });
  await add(b, 'decision', 'Décision B', { decideur: 'Zoé Lambert', date_decision: '2027-01-08' });
  await add(c, 'carte', 'Carte C', { ...zoe, debut: '2027-01-11', echeance: '2027-01-13' });
  return { a, b, c };
}

describe('planning-4 : « Autres projets », même compte quel que soit le projet ouvert', () => {
  it('trois méthodes : la même personne a les mêmes jours pris vue de chaque projet', async () => {
    const { a, b, c } = await threeProjects();
    const [fromA, fromB, fromC] = [await screen(a, true), await screen(b, true), await screen(c, true)].map((html) => row(html, 'Zoé Lambert'));
    expect(fromA!.bars).toEqual(['Tâche A', 'Zone B : Livrable B', 'Zone B : Tâche B', 'Zone C : Carte C']);
    expect(fromB!.bars).toEqual(['Livrable B', 'Tâche B', 'Zone A : Tâche A', 'Zone C : Carte C']);
    expect(fromC!.bars).toEqual(['Carte C', 'Zone A : Tâche A', 'Zone B : Livrable B', 'Zone B : Tâche B']);
    expect(fromA!.busy).toMatch(/^6 j pris sur /);
    expect([fromB!.busy, fromC!.busy]).toEqual([fromA!.busy, fromA!.busy]);
  });

  it('sous-éléments, statuts, condition de la vue, corbeille : le projet se lit d’ailleurs comme chez lui', async () => {
    // Une méthode dont le Planning cache les priorités basses (D-597).
    const method: MethodDefinition = structuredClone(simpleMethod);
    Object.assign(method, { key: 'essai.priorites', name: 'Priorités' });
    method.views.find((v) => v.kind === 'timeline')!.showWhen = { op: 'neq', field: 'priorite', value: 'basse' };
    await app.call('methods.importDefinition', { definition: method });
    const home = await project('Chantier', 'essai.priorites');
    const away = await project('Autre', 'builtin.board');
    await add(away, 'carte', 'Carte', { ...zoe, echeance: '2027-02-01' });

    const lot = await add(home, 'action', 'Lot', { ...zoe, debut: '2027-01-04', echeance: '2027-01-29' });
    await add(home, 'action', 'Sous-tâche', { ...zoe, echeance: '2027-01-12' }, lot.id);
    const folder = await add(home, 'action', 'Dossier', { ...zoe, echeance: '2027-01-18' });
    await add(home, 'action', 'Pièce sans date', { ...zoe }, folder.id);
    // Un risque n'est pas dans le Planning : il ne remplace pas la tâche qui le porte.
    const study = await add(home, 'action', 'Étude', { ...zoe, echeance: '2027-01-25' });
    await add(home, 'risque', 'Retard', { proprietaire: 'Zoé Lambert', echeance_traitement: '2027-01-26' }, study.id);
    const plan = await add(home, 'action', 'Plan', { ...zoe, echeance: '2027-01-27' });
    const dropped = await add(home, 'action', 'Abandon', { ...zoe, echeance: '2027-01-28' }, plan.id);
    await app.call('items.transition', { id: dropped.id, rev: dropped.rev, to: 'annulee' });
    await add(home, 'action', 'Peu urgente', { ...zoe, priorite: 'basse', echeance: '2027-01-20' });
    const done = await add(home, 'action', 'Finie', { ...zoe, echeance: '2027-01-21' });
    await app.call('items.transition', { id: done.id, rev: done.rev, to: 'terminee' });
    const gone = await add(home, 'action', 'Supprimée', { ...zoe, echeance: '2027-01-22' });
    await app.call('items.delete', { id: gone.id, rev: gone.rev });

    const atHome = row(await screen(home), 'Zoé Lambert');
    expect(atHome).toMatchObject({ bars: ['Dossier', 'Plan', 'Sous-tâche', 'Étude'], busy: expect.stringMatching(/^4 j pris/) });
    expect(from(row(await screen(away, true), 'Zoé Lambert'), 'Chantier')).toEqual(atHome.bars);
    // Vus ensemble : le même total des deux côtés.
    expect(row(await screen(home, true), 'Zoé Lambert').busy).toBe(row(await screen(away, true), 'Zoé Lambert').busy);
  });

  it('seuls les projets en cours comptent ; un projet non lu est dit, les autres restent montrés', async () => {
    const { a, b, c } = await threeProjects();
    refused.add(`items.list ${b}`);
    const html = await screen(a, true);
    expect(row(html, 'Zoé Lambert').bars).toEqual(['Tâche A', 'Zone C : Carte C']);
    expect(html).toContain('1 autre projet n’a pas été lu : ses tâches manquent ici.');
    refused.clear();
    const { project: closing } = await app.call('projects.get', { id: c });
    await app.call('projects.close', { id: c, rev: closing.rev, kind: 'approved', comment: 'Bilan fait.' });
    const later = await screen(a, true);
    expect(row(later, 'Zoé Lambert').bars).toEqual(['Tâche A', 'Zone B : Livrable B', 'Zone B : Tâche B']);
    expect(later).not.toContain('n’a pas été lu');
  });

  it('copie partielle : montrée sans lire son archive, qui n’existe pas ; copie rendue : elle ne compte plus', async () => {
    const { a, b, c } = await threeProjects();
    marks.set(b, { copy: true });
    marks.set(c, { handedBack: { to: 'Autre poste', at: '2027-01-02T00:00:00.000Z' } });
    refused.add(`board.getArchive ${b}`);
    const html = await screen(a, true);
    expect(row(html, 'Zoé Lambert').bars).toEqual(['Tâche A', 'Zone B : Livrable B', 'Zone B : Tâche B']);
    expect(html).not.toContain('n’a pas été lu');
  });

  it('les autres projets : seulement les types de leur planning sont lus, et pas de nouveau après un geste dans le projet ouvert', async () => {
    const { a, b, c } = await threeProjects();
    asked.length = 0;
    await screen(a, true);
    const lists = asked.filter((x) => x.method === 'items.list').map((x) => x.params);
    expect(lists).toHaveLength(2);
    expect(lists).toEqual(expect.arrayContaining([{ projectId: b, typeKeys: ['livrable', 'action', 'mise_en_production'] }, { projectId: c, typeKeys: ['carte'] }]));
    const { on } = refreshes.find((r) => r.source.includes('readOtherTasks'))!;
    const notice = (projectId: string | null) => [{ action: 'item.updated', entityKind: 'item', entityId: 'x', projectId }] as unknown as ChangeNotice[];
    expect([on(notice(a)), on(notice(b)), on(notice(null)), on([])]).toEqual([false, true, true, true]);
  });
});

describe('planning-16 : une tâche archivée d’un autre projet ne prend aucun jour', () => {
  it('archivée une à une ou avec sa colonne : absente chez elle comme vue d’un autre projet', async () => {
    const home = await project('Chantier', 'builtin.simple');
    const away = await project('Autre', 'builtin.board');
    await add(away, 'carte', 'Carte', { ...zoe, echeance: '2027-02-01' });
    const kept = await add(home, 'action', 'Alpha', { ...zoe, echeance: '2027-01-04' });
    const single = await add(home, 'action', 'Bravo', { ...zoe, debut: '2027-01-11', echeance: '2027-01-12' });
    const inColumn = await add(home, 'action', 'Charlie', { ...zoe, echeance: '2027-01-14' });
    const at = { projectId: home, viewKey: 'kanban' };
    await app.call('board.archiveCards', { ...at, itemIds: [single.id] });
    const { columns } = await app.call('board.createColumns', { ...at, columns: [{ label: 'Semaine 1', rank: 'a' }, { label: 'Semaine 2', rank: 'b' }] });
    const [first, second] = ['Semaine 1', 'Semaine 2'].map((label) => columns.find((c) => c.label === label)!.id);
    await app.call('board.placeCard', { itemId: kept.id, viewKey: 'kanban', columnId: first! });
    await app.call('board.placeCard', { itemId: inColumn.id, viewKey: 'kanban', columnId: second! });
    await app.call('board.archiveColumn', { ...at, id: second! });
    const atHome = row(await screen(home), 'Zoé Lambert');
    expect(atHome).toMatchObject({ bars: ['Alpha'], busy: expect.stringMatching(/^1 j pris/) });
    expect(from(row(await screen(away, true), 'Zoé Lambert'), 'Chantier')).toEqual(['Alpha']);
  });
  it('une personne dont toutes les tâches sont archivées n’a plus de ligne', async () => {
    const home = await project('Chantier', 'builtin.board');
    const card = await add(home, 'carte', 'Bravo', { ...zoe, echeance: '2027-01-12' });
    await app.call('board.archiveCards', { projectId: home, viewKey: 'kanban', itemIds: [card.id] });
    expect(row(await screen(home), 'Zoé Lambert')).toEqual({ busy: undefined, bars: [] });
  });
});
