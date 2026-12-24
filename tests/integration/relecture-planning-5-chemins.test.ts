/**
 * Relecture du planning, défaut 5 (UC-16, UC-21 ; D-555) : la contrainte de date et la date limite suivent un élément partout où il est recopié ou
 * déplacé. Copie d'un élément, copie d'un tableau et son modèle, échéance qui se répète, corbeille, changement de version de la méthode, fichier du
 * projet, reprise depuis le dossier du projet. Vrai module, dates fixes, aucun `.tsx`.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { planBoardCopy } from '../../src/core/domain/board-copy';
import { boardContentProblem, CONTENT_INVALID } from '../../src/core/domain/board-model';
import { schedulingOf, type TaskConstraint } from '../../src/core/domain/task-constraint';
import { runStatusRepeat } from '../../src/renderer/features/projects/status-repeat/status-repeat-run';
import { runDueRepeat } from '../../src/renderer/features/projects/views/automation-due';
import { readButtonContext, type RunCall } from '../../src/renderer/features/projects/views/automation-run';
import { runBoardCopy } from '../../src/renderer/features/projects/views/board-copy-run';
import { runCardCopy } from '../../src/renderer/features/projects/views/card-copy-run';
import { testEnv, type TestEnv } from '../helpers/backend';
import { poste, signerOf } from './f1a-montage';
import { copyLikeTheScreen, seed as seedBoard } from './t9-copie-montage';
import { context, setup as setupFree, VIEW } from './t11-exec-montage';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);
const callOf = (x: BackendApp): RunCall => (m, p) => call(x, m, p);
const impose = (x: BackendApp, id: string, constraint: TaskConstraint | null, deadline: string | null): Promise<Item> => call(x, 'items.setScheduling', { id, constraint, deadline });
const imposed = async (x: BackendApp, id: string) => schedulingOf(await call(x, 'items.get', { id }));
const FNLT = { type: 'fnlt', date: '2027-01-06' } as const;
const SET = { constraint: FNLT, deadline: '2027-01-07' };

async function space(methodKey = 'builtin.simple') {
  env = testEnv();
  const app = env.makeApp();
  await call(app, 'workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const project = await call(app, 'projects.create', { name: 'Projet', methodKey });
  const def = (await call(app, 'projects.get', { id: project.id })).method.definition as MethodDefinition;
  const item = (await call(app, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Poser le câble', fields: { echeance: '2027-01-06' } })) as Item;
  return { app, projectId: project.id as string, def, type: def.objectTypes.find((t) => t.key === 'action') as ObjectTypeDef, item: await impose(app, item.id, FNLT, '2027-01-07') };
}

describe('copier un élément', () => {
  it('la copie porte la même contrainte et la même date limite ; « le plus tard possible » aussi ; un élément libre n’appelle rien', async () => {
    const { app, item, type } = await space();
    const copy = await runCardCopy(callOf(app), item, type, null);
    expect(copy.failures).toEqual([]);
    expect(await imposed(app, copy.item!.id)).toEqual(SET);
    const late = await runCardCopy(callOf(app), await impose(app, item.id, { type: 'alap', date: null }, null), type, null);
    expect(await imposed(app, late.item!.id)).toEqual({ constraint: { type: 'alap', date: null }, deadline: null });
    const seen: string[] = [];
    await runCardCopy((m, p) => (seen.push(m), call(app, m, p)), await impose(app, item.id, null, null), type, null);
    expect(seen).not.toContain('items.setScheduling');
  });

  it('un automatisme donne un sous-élément à la copie : sa contrainte n’aurait aucun effet, la copie aboutit avec la date limite', async () => {
    const { app, projectId, item, type } = await space();
    const then = [{ kind: 'create', typeKey: 'action', title: 'Vérifier', days: null, samePerson: false, child: true }];
    await call(app, 'flow.save', { projectId, name: 'Vérifier', spec: { typeKey: 'action', when: { kind: 'created' }, only: [], then } });
    const copy = await runCardCopy(callOf(app), item, type, null);
    expect(copy.failures).toEqual([]);
    expect((await call(app, 'items.list', { projectId })).filter((i: Item) => i.parentId === copy.item!.id)).toHaveLength(1);
    expect(await imposed(app, copy.item!.id)).toEqual({ constraint: null, deadline: '2027-01-07' });
  });

  it('refus de la date imposée : dit dans le résultat, la copie n’est pas complète', async () => {
    const { app, item, type } = await space();
    const copy = await runCardCopy((m, p) => (m === 'items.setScheduling' ? Promise.reject(new Error('Refus simulé.')) : call(app, m, p)), item, type, null);
    expect(copy.failures).toMatchObject([{ stage: 'scheduling', message: 'Refus simulé.' }]);
  });
});

describe('copier un tableau, le garder comme modèle', () => {
  it('les cartes copiées gardent leurs dates imposées, et un modèle de tableau aussi', async () => {
    env = testEnv();
    const app = env.makeApp();
    await call(app, 'workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    const t = await seedBoard(app);
    await impose(app, t.cards.a1.id, FNLT, '2027-01-07');
    const imposedIn = async (projectId: string) => Object.fromEntries((await call(app, 'items.list', { projectId })).map((i: Item) => [i.title, schedulingOf(i)]));
    const none = { constraint: null, deadline: null };
    const { result, content } = await copyLikeTheScreen(app, t.project.id, { withCards: true });
    expect(result).toMatchObject({ complete: true, failure: null });
    expect(await imposedIn(result.project!.id)).toEqual({ Alice: SET, Bob: none, Carole: none });

    await call(app, 'boardmodel.save', { name: 'Mon modèle', content });
    const kept = (await call(app, 'boardmodel.list', {})).models[0].content;
    const plan = planBoardCopy(kept);
    if (!plan.ok) throw new Error(plan.message);
    const made = await runBoardCopy(callOf(app), { name: 'Depuis le modèle', description: '', methodKey: 'builtin.board', methodVersion: '', viewKey: VIEW }, plan.plan);
    expect((await imposedIn(made.project!.id)).Alice).toEqual(SET);
  });

  it('contenu gardé : une date imposée illisible est refusée, une carte sans date imposée reste lisible', () => {
    const card = (scheduling?: unknown) => ({ columns: [], intake: null, labels: [], templates: [], cards: [{ column: null, typeKey: 'carte', title: 'A', fields: {}, labelNames: [], lists: [], ...(scheduling === undefined ? {} : { scheduling }) }] });
    expect(boardContentProblem(card())).toBeNull();
    expect(boardContentProblem(card(SET))).toBeNull();
    for (const bad of [null, {}, { ...SET, autre: 1 }, { constraint: { type: 'inconnu', date: null }, deadline: null }, { constraint: { type: 'mso', date: null }, deadline: null }, { constraint: null, deadline: '2027-02-30' }, { constraint: null, deadline: 5 }])
      expect(boardContentProblem(card(bad)), JSON.stringify(bad)).toBe(CONTENT_INVALID);
  });
});

describe('échéance qui se répète', () => {
  const RULE = { unit: 'month', every: 1, anchorDay: 10 } as const;
  // Échéance du 10/03 au 10/04 : 31 jours de plus, comme pour le début.
  const NEXT = { constraint: { type: 'snet', date: '2026-04-05' }, deadline: '2026-04-13' };

  it('action à statuts : l’action suivante garde le même écart entre ses dates imposées et son échéance', async () => {
    env = testEnv();
    const app = env.makeApp();
    await call(app, 'workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    const projectId = (await call(app, 'projects.create', { name: 'Actions', methodKey: 'builtin.blank' })).id;
    const item = await call(app, 'items.create', { projectId, typeKey: 'action', title: 'Relevé', fields: { echeance: '2026-03-10' } });
    await impose(app, item.id, { type: 'snet', date: '2026-03-05' }, '2026-03-13');
    const series = (await call(app, 'automation.setDueRepeat', { projectId, itemId: item.id, rule: RULE })).dueRepeats[0].series;
    const def = (await call(app, 'projects.get', { id: projectId })).method.definition as MethodDefinition;
    const done = await call(app, 'items.transition', { id: item.id, rev: item.rev, to: 'fait' });
    const r = await runStatusRepeat(callOf(app), { ctx: await readButtonContext(callOf(app), { projectId, viewKey: VIEW, def, me: 'Moi' }), item: done, series, rule: RULE, today: '2026-03-10', station: 'poste' });
    expect(r).toMatchObject({ status: 'done', nextDue: '2026-04-10', failures: [] });
    expect(await imposed(app, r.next!.id)).toEqual(NEXT);
    expect((await imposed(app, item.id)).deadline).toBe('2026-03-13');
  });

  it('carte cochée « Terminé » : la carte propre aussi ; un refus laisse l’occurrence sur le tableau', async () => {
    const w = await setupFree(2);
    env = w.env;
    const tick = async (card: Item, run: RunCall) => {
      await call(w.app, 'items.update', { id: card.id, rev: card.rev, fields: { echeance: '2026-03-10' } });
      await impose(w.app, card.id, { type: 'snet', date: '2026-03-05' }, '2026-03-13');
      const state = await call(w.app, 'automation.setDueRepeat', { projectId: w.projectId, itemId: card.id, rule: RULE });
      const series = state.dueRepeats.find((r: { cardId: string }) => r.cardId === card.id).series;
      await call(w.app, 'board.setDone', { itemId: card.id, done: true });
      return runDueRepeat(run, { ctx: await context(w.app, w.projectId), item: await call(w.app, 'items.get', { id: card.id }), series, rule: RULE, today: '2026-03-10', station: 'poste' });
    };
    const r = await tick(w.items[0]!, callOf(w.app));
    expect(r).toMatchObject({ status: 'done', archived: true, failures: [] });
    expect(await imposed(w.app, r.next!.id)).toEqual(NEXT);
    const refused = await tick(w.items[1]!, (m, p) => (m === 'items.setScheduling' ? Promise.reject(new Error('Refus simulé.')) : call(w.app, m, p)));
    expect(refused).toMatchObject({ status: 'partial', archived: false, failures: [{ stage: 'copy', message: 'Refus simulé.' }] });
  });
});

describe('chemins qui gardent déjà les dates imposées', () => {
  it('corbeille : un élément, puis son projet, supprimés et restaurés', async () => {
    const { app, projectId, item } = await space();
    const gone = await call(app, 'items.delete', { id: item.id, rev: item.rev });
    await call(app, 'items.restore', { id: item.id, rev: gone.rev });
    expect(await imposed(app, item.id)).toEqual(SET);
    const project = (await call(app, 'projects.get', { id: projectId })).project;
    const trashed = await call(app, 'projects.delete', { id: projectId, rev: project.rev });
    await call(app, 'projects.restore', { id: projectId, rev: trashed.rev });
    expect(await imposed(app, item.id)).toEqual(SET);
  });

  it('changement de version de la méthode, puis retour en arrière', async () => {
    env = testEnv();
    const app = env.makeApp();
    await call(app, 'workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    const project = await call(app, 'projects.create', { name: 'Projet', methodKey: 'builtin.simple', methodVersion: '1.3.0' });
    const item = await call(app, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Poser le câble' });
    await impose(app, item.id, FNLT, '2027-01-07');
    await call(app, 'projects.migrate', { id: project.id, rev: project.rev, toVersion: '1.6.0' });
    const moved = (await call(app, 'projects.get', { id: project.id })).project;
    expect(moved.methodVersion).toBe('1.6.0');
    expect(await imposed(app, item.id)).toEqual(SET);
    const [migration] = await call(app, 'projects.migrations', { id: project.id });
    await call(app, 'projects.revertMigration', { id: project.id, rev: moved.rev, migrationId: migration.id });
    expect(await imposed(app, item.id)).toEqual(SET);
  });

  it('fichier du projet, puis reprise depuis le dossier du projet', async () => {
    env = testEnv();
    const { app: a } = await poste(env, 'Paul');
    const project = await call(a, 'projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const item = await call(a, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Poser le câble' });
    await impose(a, item.id, FNLT, '2027-01-07');
    const out = join(env.root, 'recus');
    mkdirSync(out, { recursive: true });
    const filePath = join(out, 'projet.posprojet');
    await call(a, 'projectfile.build', { projectId: project.id, filePath, plain: true });
    const { app: b } = await poste(env, 'Marie');
    const { bodySha256 } = await call(b, 'projectfile.inspect', { filePath });
    await call(b, 'projectfile.apply', { filePath, expected: { bodySha256, signerFingerprint: await signerOf(b, filePath) } });
    expect(await imposed(b, item.id)).toEqual(SET);

    const folderPath = join(env.root, 'entreprise', 'Projet');
    mkdirSync(folderPath, { recursive: true });
    const { words, mark } = await call(a, 'workspace.recoveryPrepare', { password: 'essai-chiffrement' });
    await call(a, 'workspace.recoveryConfirm', { mark });
    await call(a, 'projectfolder.move', { projectId: project.id, folderPath });
    expect(await call(a, 'projectcopy.update', { projectId: project.id })).toMatchObject({ status: 'upToDate' });
    const { app: c } = await poste(env, 'Léa');
    const proof = { folderPath, passphrase: words.join(' ') };
    const accepted = (await call(c, 'projectcopy.open', { ...proof, accepted: [] })).strangers.map((s: { fingerprint: string }) => s.fingerprint);
    const { continuations } = await call(c, 'projectcopy.open', { ...proof, accepted });
    const { fileId, bodySha256: body, relation } = continuations[0];
    await call(c, 'projectcopy.take', { ...proof, accepted, choice: { kind: 'copy', fileId, bodySha256: body, relation }, seen: [fileId], motive: 'Reprise pour l’essai' });
    expect(await imposed(c, item.id)).toEqual(SET);
  });
});
