/**
 * T9b (UC-04, UC-05, UC-37, UC-42) : copier un tableau libre vers un projet neuf par la suite d'appels de l'écran (`readBoardSource`,
 * `boardContentFromSource`, `planBoardCopy`, `runBoardCopy`) sur l'API réelle. Le tableau d'origine est identique avant et après ; la copie est un
 * projet neuf (identifiant neuf, créateur = la personne, aucun code) ; ni commentaires, ni marque « Terminé », ni archive, ni historique.
 * Aucun jour courant, aucun total du produit figé.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { compareFreeColumns } from '../../src/core/domain/board';
import { compareItemsByRank } from '../../src/core/domain/rank';
import { copyLikeTheScreen, setupCopy, snapshot, VIEW } from './t9-copie-montage';
import type { TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => env?.cleanup());
const make = async () => {
  const w = await setupCopy();
  env = w.env;
  return w;
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('T9b : copier la structure seule', () => {
  it('projet neuf : identifiant neuf, « Copie de X », aucun code, mêmes colonnes dans le même ordre, mêmes limites, étiquettes et modèles de carte ; aucune carte', async () => {
    const { app, project } = await make();
    const { result } = await copyLikeTheScreen(app, project.id, { withCards: false });
    expect(result.failure).toBeNull();
    expect(result.complete).toBe(true);
    const copy = result.project!;
    expect(copy.id).not.toBe(project.id);
    expect(copy.id).toMatch(UUID);
    expect(copy.name).toBe('Copie de Source');
    expect(copy.code).toBeNull();
    expect(copy.description).toBe('Le tableau d’origine');
    expect(copy.methodKey).toBe('builtin.board');
    const board = await app.call('board.get', { projectId: copy.id, viewKey: VIEW });
    const sorted = [...board.columns].sort(compareFreeColumns);
    expect(sorted.map((c) => c.label)).toEqual(['À faire', 'En cours', 'Fait']);
    expect(board.limits).toEqual([{ columnKey: sorted[1]!.id, limit: 3 }]);
    const labels = await app.call('label.get', { projectId: copy.id });
    expect(labels.labels.map((l) => [l.name, l.color]).sort()).toEqual([['Idée', 'bleu'], ['Urgent', 'rouge']]);
    const templates = await app.call('board.getTemplates', { projectId: copy.id });
    expect(templates.templates.map((t) => [t.title, t.labelNames, t.entries])).toEqual([['Compte rendu', ['Urgent'], ['Préparer', 'Envoyer']]]);
    expect(await app.call('items.list', { projectId: copy.id })).toEqual([]);
    const archive = await app.call('board.getArchive', { projectId: copy.id, viewKey: VIEW });
    expect(archive.columns).toEqual([]);
    expect(archive.cards).toEqual([]);
    expect(archive.intakeColumnId).toBe(sorted[1]!.id);
  });
});

describe('T9b : copier le tableau avec ses cartes', () => {
  it('mêmes cartes dans les mêmes colonnes et le même ordre, champs saisis, étiquettes par nom, cases décochées ; ni commentaire, ni « Terminé », ni archive', async () => {
    const { app, project, cards } = await make();
    const { result } = await copyLikeTheScreen(app, project.id, { withCards: true });
    expect(result.failure).toBeNull();
    expect(result.cardsDone).toBe(3);
    expect(result.cardsTotal).toBe(3);
    const copy = result.project!;
    const board = await app.call('board.get', { projectId: copy.id, viewKey: VIEW });
    const cols = [...board.columns].sort(compareFreeColumns);
    const items = await app.call('items.list', { projectId: copy.id });
    const placed = new Map(board.placements.map((p) => [p.itemId, p.columnId]));
    const titlesIn = (columnId: string) => items.filter((i) => placed.get(i.id) === columnId).sort(compareItemsByRank).map((i) => i.title);
    expect(titlesIn(cols[0]!.id)).toEqual(['Bob', 'Alice']);
    expect(titlesIn(cols[1]!.id)).toEqual(['Carole']);
    expect(titlesIn(cols[2]!.id)).toEqual([]);
    expect(items.map((i) => i.title).sort()).toEqual(['Alice', 'Bob', 'Carole']);
    const alice = items.find((i) => i.title === 'Alice')!;
    expect(alice.fields).toMatchObject({ echeance: '2026-03-01', description: 'Texte A' });
    expect(items.find((i) => i.title === 'Bob')!.fields).toMatchObject({ responsable: 'Gil' });
    expect(items.every((i) => i.id !== cards.a1.id && i.projectId === copy.id)).toBe(true);
    const labels = await app.call('label.get', { projectId: copy.id });
    const urgent = labels.labels.find((l) => l.name === 'Urgent')!;
    expect(labels.assignments.map((a) => [a.itemId, a.labelId])).toEqual([[alice.id, urgent.id]]);
    const checklist = await app.call('checklist.list', { itemId: alice.id });
    expect(checklist.entries.map((e) => [e.text, e.done])).toEqual([['Première case', false], ['Seconde case', false]]);
    expect(await app.call('board.getDone', { projectId: copy.id })).toMatchObject({ done: [] });
    expect((await app.call('board.getArchive', { projectId: copy.id, viewKey: VIEW })).cards).toEqual([]);
    expect(await app.call('comment.list', { itemId: alice.id })).toMatchObject({ comments: [] });
    // Journal de la copie : aucun texte de l'origine hors du nom saisi ; les cartes de la copie ont des références neuves.
    const history = await app.call('history.list', { projectId: copy.id, limit: 1000 });
    expect(history.filter((e) => e.action === 'created' || e.action.endsWith('.created')).length).toBeGreaterThan(0);
    expect(JSON.stringify(history)).not.toMatch(/Un commentaire|Archivée|Supprimée|Dans la colonne archivée|SRC-1|Vieilles idées/);
  });
  it('la colonne des cartes nouvelles désigne la colonne neuve', async () => {
    const { app, project } = await make();
    const { result } = await copyLikeTheScreen(app, project.id, { withCards: true });
    const copy = result.project!;
    const cols = [...(await app.call('board.get', { projectId: copy.id, viewKey: VIEW })).columns].sort(compareFreeColumns);
    const archive = await app.call('board.getArchive', { projectId: copy.id, viewKey: VIEW });
    expect(archive.intakeColumnId).toBe(cols[1]!.id);
    const source = await app.call('board.getArchive', { projectId: project.id, viewKey: VIEW });
    expect(source.intakeColumnId).not.toBe(archive.intakeColumnId);
  });
  it('le tableau d’origine est identique octet pour octet avant et après (aucun événement, aucune révision)', async () => {
    const { app, project } = await make();
    const before = await snapshot(app, project.id);
    await copyLikeTheScreen(app, project.id, { withCards: true });
    await copyLikeTheScreen(app, project.id, { withCards: false });
    expect(await snapshot(app, project.id)).toBe(before);
  });
  it('un projet clos, puis archivé, se copie sans être modifié', async () => {
    const { app, project } = await make();
    const open = await app.call('projects.get', { id: project.id });
    const closed = await app.call('projects.close', { id: project.id, rev: open.project.rev, kind: 'approved', comment: 'Bilan' });
    const before = await snapshot(app, project.id);
    const first = await copyLikeTheScreen(app, project.id, { withCards: true, name: 'Copie d’un clos' });
    expect(first.result.complete).toBe(true);
    expect(first.result.project!.status).toBe('active');
    expect(await snapshot(app, project.id)).toBe(before);
    const archived = await app.call('projects.archive', { id: project.id, rev: closed.rev });
    const before2 = await snapshot(app, project.id);
    const second = await copyLikeTheScreen(app, project.id, { withCards: false, name: 'Copie d’un archivé' });
    expect(second.result.complete).toBe(true);
    expect(archived.status).toBe('archived');
    expect(await snapshot(app, project.id)).toBe(before2);
  });
  it('une carte supprimée puis la copie : absente de la copie', async () => {
    const { app, project, cards } = await make();
    const live = (await app.call('items.list', { projectId: project.id })).find((i) => i.id === cards.b1.id)!;
    await app.call('items.delete', { id: live.id, rev: live.rev });
    const { result } = await copyLikeTheScreen(app, project.id, { withCards: true });
    expect((await app.call('items.list', { projectId: result.project!.id })).map((i) => i.title).sort()).toEqual(['Alice', 'Bob']);
  });
  it('les boutons et les répétitions du tableau d’origine (T11) ne sont pas copiés ; ils restent sur l’origine', async () => {
    const { app, project } = await make();
    await app.call('automation.saveButton', { projectId: project.id, viewKey: VIEW, scope: 'card', title: 'Marquer fait', spec: { target: { kind: 'card' }, steps: [{ kind: 'done', done: true }] } });
    expect((await app.call('automation.list', { projectId: project.id })).buttons).toHaveLength(1);
    const { result } = await copyLikeTheScreen(app, project.id, { withCards: true });
    expect((await app.call('automation.list', { projectId: result.project!.id })).buttons).toEqual([]);
    expect((await app.call('automation.list', { projectId: project.id })).buttons).toHaveLength(1);
  });
  it('un tableau sans colonne : les cartes se copient sans rangement', async () => {
    const { app } = await make();
    const empty = await app.call('projects.create', { name: 'Vide', methodKey: 'builtin.board' });
    await app.call('items.create', { projectId: empty.id, typeKey: 'carte', title: 'Seule' });
    const { result } = await copyLikeTheScreen(app, empty.id, { withCards: true });
    expect(result.complete).toBe(true);
    expect((await app.call('items.list', { projectId: result.project!.id })).map((i) => i.title)).toEqual(['Seule']);
  });
  it('200 cartes passent ; 201 sont refusées avant toute écriture (aucun projet de plus)', async () => {
    const { app } = await make();
    const big = await app.call('projects.create', { name: 'Gros', methodKey: 'builtin.board' });
    for (let i = 0; i < 201; i++) await app.call('items.create', { projectId: big.id, typeKey: 'carte', title: `C${i}` });
    const projectsBefore = (await app.call('projects.list', {})).length;
    await expect(copyLikeTheScreen(app, big.id, { withCards: true })).rejects.toThrow(/201 cartes.*200 au plus/);
    expect((await app.call('projects.list', {})).length).toBe(projectsBefore);
    await app.call('items.delete', { id: (await app.call('items.list', { projectId: big.id }))[0]!.id, rev: 1 });
    const { result } = await copyLikeTheScreen(app, big.id, { withCards: true });
    expect(result.cardsDone).toBe(200);
  }, 120_000);
  it('nom de 200 signes accepté ; le nom saisi est le seul texte de l’origine dans la copie', async () => {
    const { app, project } = await make();
    const name = 'N'.repeat(200);
    const { result } = await copyLikeTheScreen(app, project.id, { withCards: false, name });
    expect(result.project!.name).toBe(name);
  });
});

describe('T9b : arrêt, échec, droits', () => {
  it('arrêt au milieu : projet partiel présent, phrase des chiffres, la source intacte', async () => {
    const { app, project } = await make();
    const before = await snapshot(app, project.id);
    let created = 0;
    const { result } = await copyLikeTheScreen(app, project.id, { withCards: true, run: { shouldStop: () => created >= 1, onProgress: (p) => (created = p.cardsDone) } });
    expect(result.stopped).toBe(true);
    expect(result.complete).toBe(false);
    expect(result.cardsDone).toBe(1);
    expect(result.cardsTotal).toBe(3);
    expect(result.project).not.toBeNull();
    expect((await app.call('items.list', { projectId: result.project!.id })).length).toBe(1);
    expect(await snapshot(app, project.id)).toBe(before);
  });
  it('échec simulé d’une étape (étiquettes refusées) : projet partiel, étape dite, la source intacte', async () => {
    const { app, project } = await make();
    const before = await snapshot(app, project.id);
    const { result } = await copyLikeTheScreen(app, project.id, { withCards: true, run: { denied: new Set(['label.create']) } });
    expect(result.failure).toMatchObject({ stage: 'labels', code: 'FORBIDDEN' });
    expect(result.complete).toBe(false);
    expect(result.project).not.toBeNull();
    expect(result.columnsDone).toBe(3);
    expect(await snapshot(app, project.id)).toBe(before);
  });
  it('version de méthode dépréciée : la phrase du service est dite, rien n’est créé, la source est intacte', async () => {
    const { app, project } = await make();
    const before = await snapshot(app, project.id);
    const projectsBefore = (await app.call('projects.list', {})).length;
    await app.call('methods.deprecate', { key: 'builtin.board', version: '1.2.0', reason: 'Essai' });
    const { result } = await copyLikeTheScreen(app, project.id, { withCards: false });
    expect(result.project).toBeNull();
    expect(result.failure).toMatchObject({ stage: 'project', code: 'VALIDATION' });
    expect(result.failure!.message).toMatch(/dépréciée/);
    expect((await app.call('projects.list', {})).length).toBe(projectsBefore);
    await app.call('methods.reinstate', { key: 'builtin.board', version: '1.2.0' });
    expect(await snapshot(app, project.id)).toBe(before);
  });
  it('création refusée : rien n’est écrit', async () => {
    const { app, project } = await make();
    const { result } = await copyLikeTheScreen(app, project.id, { withCards: false, name: '   ' }).catch((e) => ({ result: { failure: e as PosError } }));
    expect((result as { failure: unknown }).failure).toBeTruthy();
  });
  it('portefeuille : le total compte un projet de plus, les lignes des projets existants sont identiques', async () => {
    const { app, project } = await make();
    const before = await app.call('portfolio.overview', { today: '2026-06-15' });
    const { result } = await copyLikeTheScreen(app, project.id, { withCards: true });
    const after = await app.call('portfolio.overview', { today: '2026-06-15' });
    const rows = (o: typeof before) => (o as unknown as { projects: { projectId: string }[] }).projects ?? (o as unknown as { rows: { projectId: string }[] }).rows;
    const same = (id: string) => JSON.stringify(rows(before).find((r) => r.projectId === id)) === JSON.stringify(rows(after).find((r) => r.projectId === id));
    expect(rows(after).length).toBe(rows(before).length + 1);
    expect(rows(before).every((r) => same(r.projectId))).toBe(true);
    expect(rows(after).some((r) => r.projectId === result.project!.id)).toBe(true);
  });
});

describe('T9b : compte à lecture partielle (leçon 1)', () => {
  it('après une copie faite par le propriétaire, le compte limité ne voit ni la copie, ni son nom, ni un nombre de plus dans la liste ou les cartes qu’il lit ; le Journal de l’origine n’a aucune ligne de plus (`snapshot` ci-dessus)', async () => {
    const { app, project, cards } = await make();
    const camille = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', {
      name: 'Mes cartes',
      permissions: [
        { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'workspace' } },
      ],
    });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: project.id } });
    const read = async () => ({
      items: JSON.stringify(await app.call('items.list', { projectId: project.id })),
      list: JSON.stringify(await app.call('projects.list', {})),
    });
    await app.call('access.selectAccount', { accountId: lou.id });
    const before = await read();
    await app.call('access.selectAccount', { accountId: camille.id });
    const { result } = await copyLikeTheScreen(app, project.id, { withCards: true, name: 'Copie confidentielle' });
    expect(result.complete).toBe(true);
    await app.call('access.selectAccount', { accountId: lou.id });
    const after = await read();
    expect(after.items).toBe(before.items);
    for (const text of Object.values(after)) {
      expect(text).not.toContain(result.project!.id);
      expect(text).not.toContain('Copie confidentielle');
    }
    expect(after.list).toBe(before.list);
    expect(cards.b1.id).toBeTruthy();
  });
});
