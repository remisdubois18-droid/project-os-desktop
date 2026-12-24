/** Tableaux ajoutés à un projet (D-606), sur l'API réelle : colonnes à eux, cartes d'une étiquette, retrait sans perte, méthode intacte. */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { boardTypes, boardTypesIssue, withProjectBoards } from '../../src/core/domain/project-boards';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const project = await app.call('projects.create', { name: 'Nouveau site', methodKey: 'builtin.simple' });
  const projectId = project.id;
  const card = async (title: string) => (await app.call('items.create', { projectId, typeKey: 'action', title }))!;
  const label = async (name: string) => (await app.call('label.create', { projectId, name, color: 'bleu' })).labels.find((l) => l.name === name)!;
  const add = (name: string, labelId: string | null, statusColumns = true) => app.call('board.addBoard', { projectId, name, typeKeys: ['action'], labelId, statusColumns });
  return { app, projectId, card, label, add };
}
async function refusal(p: Promise<unknown>): Promise<string> {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(e).toBeInstanceOf(PosError);
  return (e as PosError).message;
}

describe('tableaux du projet', () => {
  it('un tableau ajouté a ses colonnes ; y ranger une carte ne la bouge pas dans l’autre ; la méthode ne change pas', async () => {
    const { app, projectId, card, add } = await setup();
    const a = await card('Préparer la maquette');
    const before = (await app.call('projects.get', { id: projectId })).method;
    const board = await add('Semaine', null);
    const own = await app.call('board.get', { projectId, viewKey: board.viewKey });
    const main = await app.call('board.get', { projectId, viewKey: 'kanban' });
    expect(own.columns.map((c) => c.label)).toEqual(main.columns.map((c) => c.label));
    expect(own.columns.some((c) => main.columns.some((m) => m.id === c.id))).toBe(false);
    await app.call('board.placeCard', { itemId: a.id, viewKey: board.viewKey, columnId: own.columns[1]!.id });
    expect((await app.call('board.get', { projectId, viewKey: 'kanban' })).placements).toEqual(main.placements);
    const detail = await app.call('projects.get', { id: projectId });
    expect(detail.method).toEqual(before);
    expect(detail.boards).toEqual([board]);
    expect((await add('Vide', null, false)).viewKey).not.toBe(board.viewKey);
  });

  it('un tableau d’étiquette ne tient que ses cartes : archive, tri, mesures et recherche', async () => {
    const { app, projectId, card, label, add } = await setup();
    const [inside, outside] = [await card('Rédiger la page d’accueil'), await card('Commander les écrans')];
    const site = await label('Site');
    await app.call('label.attach', { itemId: inside.id, labelId: site.id });
    const board = await add('Site', site.id);
    const at = { projectId, viewKey: board.viewKey };
    expect((await app.call('board.getFlow', at)).cards.map((c) => c.itemId)).toEqual([inside.id]);
    const { columns } = await app.call('board.get', at);
    // Les cartes sans rangement sont comparées à l'état réel : celle qui n'a pas l'étiquette n'en fait pas partie.
    await app.call('board.setIntakeColumn', { ...at, columnId: columns[1]!.id, previousId: columns[0]!.id, cardIds: [] });
    await app.call('board.archiveCards', { projectId, viewKey: 'kanban', itemIds: [inside.id, outside.id] });
    expect((await app.call('board.getArchive', at)).cards.map((c) => c.itemId)).toEqual([inside.id]);
    expect((await app.call('board.getArchive', { projectId, viewKey: 'kanban' })).cards).toHaveLength(2);
    expect(await refusal(app.call('label.remove', { projectId, id: site.id }))).toContain('retirez d’abord ce tableau');
  });

  it('retirer puis remettre : rien n’est perdu ; une colonne archivée d’un tableau ajouté ne masque ses cartes que dans ce tableau', async () => {
    const { app, projectId, card, add } = await setup();
    const a = await card('Préparer la maquette');
    const board = await add('Semaine', null, false);
    const at = { projectId, viewKey: board.viewKey };
    const { columns } = await app.call('board.createColumns', { ...at, columns: [{ label: 'Lundi', rank: 'a' }, { label: 'Mardi', rank: 'b' }] });
    const mardi = columns.find((c) => c.label === 'Mardi')!;
    await app.call('board.placeCard', { itemId: a.id, viewKey: board.viewKey, columnId: mardi.id });
    await app.call('board.archiveColumn', { ...at, id: mardi.id });
    // La colonne d'un tableau ajouté ne masque ses cartes que dans ce tableau : la même réponse partout ailleurs (relevé kanban-4).
    expect((await app.call('board.getArchive', at)).columns.flatMap((c) => c.cardIds)).toEqual([a.id]);
    expect((await app.call('board.getArchive', { projectId })).columns).toEqual([]);
    const found = (await app.call('search.run', { query: 'maquette', includeArchived: true })).hits.find((h) => h.id === a.id);
    expect(found).toMatchObject({ state: null });
    await app.call('board.retireBoard', { projectId, id: board.id });
    expect((await app.call('board.getArchive', { projectId })).columns).toEqual([]);
    expect(await refusal(app.call('board.get', at))).toContain('n’existe pas');
    // Le nom est libre pendant le retrait ; repris ailleurs, il faut le changer avant de remettre le tableau.
    const other = await add('semaine', null, false);
    expect(await refusal(app.call('board.restoreBoard', { projectId, id: board.id }))).toContain('s’appelle déjà');
    await app.call('board.updateBoard', { projectId, id: other.id, name: 'Mois', labelId: null });
    await app.call('board.restoreBoard', { projectId, id: board.id });
    expect((await app.call('board.get', at)).placements).toEqual([{ itemId: a.id, columnId: mardi.id }]);
    const said = (await app.call('history.list', { projectId, limit: 300 })).map((e) => (e.data as { summary?: string } | null)?.summary);
    expect(said).toEqual(expect.arrayContaining(['Tableau « Semaine » ajouté au projet', 'Tableau « Semaine » retiré du menu', 'Tableau « semaine » renommé « Mois »', 'Tableau « Semaine » remis dans le menu']));
  });

  it('refus : nom déjà pris, type inconnu, étiquette d’ailleurs, onzième tableau, projet archivé', async () => {
    const { app, projectId, label, add } = await setup();
    expect(await refusal(add('KANBAN', null))).toContain('s’appelle déjà');
    expect(await refusal(add('  ', null))).toContain('Donnez un nom');
    expect(await refusal(app.call('board.addBoard', { projectId, name: 'X', typeKeys: ['inconnu'], labelId: null, statusColumns: false }))).toContain('type');
    const far = await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
    const site = await label('Site');
    expect(await refusal(app.call('board.addBoard', { projectId: far.id, name: 'X', typeKeys: ['action'], labelId: site.id, statusColumns: false }))).toContain('étiquette');
    for (let i = 1; i <= 10; i++) await add(`Tableau ${i}`, null, false);
    expect(await refusal(add('Un de trop', null))).toContain('10 tableaux');
    app.requireSession().db.run(`UPDATE projects SET status = 'archived' WHERE id = ?`, projectId);
    const id = (await app.call('projects.get', { id: projectId })).boards[0]!.id;
    await refusal(app.call('board.retireBoard', { projectId, id }));
  });

  it('règles pures : types mélangés refusés, type disparu écarté, tableau retiré absent du menu', async () => {
    const { app, projectId } = await setup();
    const def = (await app.call('projects.get', { id: projectId })).method.definition;
    const flows = new Map(boardTypes(def).map((t) => [t.workflow, t.key]));
    expect(flows.size).toBeGreaterThan(1);
    expect(boardTypesIssue(def, [...flows.values()].slice(0, 2))).toContain('mêmes statuts');
    const b = { id: 'x', viewKey: 'tableau_x', name: 'X', typeKeys: ['action', 'disparu'], labelId: null, retiredAt: null };
    const views = withProjectBoards(def, [b]).views;
    expect(views[views.findIndex((v) => v.key === 'kanban') + 1]).toMatchObject({ key: 'tableau_x', kind: 'kanban', typeKeys: ['action'] });
    expect(withProjectBoards(def, [{ ...b, retiredAt: 'x' }, { ...b, typeKeys: ['disparu'] }])).toBe(def);
  });
});
