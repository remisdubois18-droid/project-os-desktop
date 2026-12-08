/**
 * Tranche l3-6 (D-293 Q28) : le choix du chef de projet « déplacer une carte change son statut », par projet (`board.setStatusChoice`,
 * table `board_status_choice`). Copie partielle refusée ; projet clôturé ou archivé refusé à l'origine, choix intact après réouverture ;
 * projet sans statuts communs refusé à l'origine ; même valeur : rien d'écrit ; une ligne au Journal ; `board.get` rend `statusChoice`
 * et `statusColumns` ; « Non » n'écrit aucun élément ; rejeu en valeur absolue ; fichier du projet : la table voyage, une ligne forgée
 * refuse le fichier entier. Essai écrit avant le code (rouge sur la base).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PosError } from '../../src/core/contracts/errors';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { L36_KEY, methodeL36 } from '../fixtures/mandat-l3-6/methode';
import { testEnv, type TestEnv } from '../helpers/backend';
import { HOSTILE_CANARY, forge, hostileKit, setCell, table, type Kit } from './f1a-montage';
import { replayAsOldPost } from './t4-poste-ancien';

let env: TestEnv | undefined;
let kit: Kit | undefined;
afterEach(() => {
  env?.cleanup();
  kit?.env.cleanup();
  env = undefined;
  kit = undefined;
});

const VIEW = 'tableau_taches';
const call = (a: BackendApp, m: string, p?: unknown): Promise<any> => (a.call as (m: string, p?: unknown) => Promise<any>).call(a, m, p);

async function rejected(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code, (e as PosError).message).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await app.call('methods.importDefinition', { definition: methodeL36() });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.libre', name: 'essai' });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  await app.call('methods.updateDraft', { key: 'essai.libre', version: draft.version, definition: def });
  await app.call('methods.publish', { key: 'essai.libre', version: draft.version });
  const projet = await app.call('projects.create', { name: 'Refonte du site', methodKey: L36_KEY });
  const libre = await app.call('projects.create', { name: 'Tableau libre', methodKey: 'essai.libre' });
  const tache = async (title: string) => app.call('items.create', { projectId: projet.id, typeKey: 'tache', title });
  return { app, projet, libre, t1: await tache('Maquette'), t2: await tache('Recette') };
}

const setChoice = (app: BackendApp, projectId: string, followsStatus: boolean) => call(app, 'board.setStatusChoice', { projectId, followsStatus });
const events = async (app: BackendApp, projectId: string) => (await app.call('history.list', { projectId, limit: 300 })).filter((e) => e.action === 'board.statusChoiceSet');
const rows = (app: BackendApp) => app.requireSession().db.all('SELECT project_id, follows_status, set_by FROM board_status_choice ORDER BY project_id');

describe('board.setStatusChoice (D-293 Q28)', () => {
  it('pas encore répondu : `statusChoice` vaut null, `statusColumns` donne les colonnes de départ de chaque statut', async () => {
    const { app, projet } = await setup();
    const board = await call(app, 'board.get', { projectId: projet.id, viewKey: VIEW });
    expect(board.statusChoice).toBeNull();
    const byState = Object.fromEntries(board.statusColumns.map((c: { columnId: string; stateKey: string }) => [c.stateKey, board.columns.find((x: { id: string }) => x.id === c.columnId)?.label]));
    expect(byState).toEqual({ a_faire: 'À faire', en_cours: 'En cours', bloquee: 'Bloquée', terminee: 'Terminée', annulee: 'Annulée' });
  });

  it('« Oui » : une ligne, une ligne au Journal, `board.get` la rend ; même valeur : rien d’écrit ; retour à « Non » : une seconde ligne au Journal', async () => {
    const { app, projet } = await setup();
    const r = await setChoice(app, projet.id, true);
    expect(r).toMatchObject({ projectId: projet.id, statusChoice: { followsStatus: true, setBy: 'Testeur' } });
    expect((await call(app, 'board.get', { projectId: projet.id, viewKey: VIEW })).statusChoice).toMatchObject({ followsStatus: true });
    const first = await events(app, projet.id);
    expect(first.map((e) => (e.data as { summary: string }).summary)).toEqual(['Déplacer une carte change désormais son statut et l’avancement du projet (choix du chef de projet)']);
    expect(first[0]!.entityKind).toBe('board');
    await setChoice(app, projet.id, true);
    expect(await events(app, projet.id)).toHaveLength(1);
    await setChoice(app, projet.id, false);
    expect(rows(app)).toEqual([{ project_id: projet.id, follows_status: 0, set_by: 'Testeur' }]);
    expect(await events(app, projet.id)).toHaveLength(2);
  });

  it('répondre n’écrit aucun élément (ni statut, ni version, ni rangement)', async () => {
    const { app, projet, t1, t2 } = await setup();
    const before = JSON.stringify(app.requireSession().db.all('SELECT id, state, rev, rank FROM items ORDER BY id'));
    const placements = JSON.stringify(app.requireSession().db.all('SELECT * FROM board_placements'));
    await setChoice(app, projet.id, true);
    await setChoice(app, projet.id, false);
    expect(JSON.stringify(app.requireSession().db.all('SELECT id, state, rev, rank FROM items ORDER BY id'))).toBe(before);
    expect(JSON.stringify(app.requireSession().db.all('SELECT * FROM board_placements'))).toBe(placements);
    expect([t1.state, t2.state]).toEqual(['a_faire', 'a_faire']);
  });

  it('projet sans statuts communs : refusé à l’origine avec la phrase, rien d’écrit ; ni `statusChoice` ni `statusColumns` rendus', async () => {
    const { app, libre } = await setup();
    const e = await rejected(setChoice(app, libre.id, true), 'VALIDATION');
    expect(e.message).toBe('Les cartes de ce projet n’ont pas de statuts communs : déplacer une carte ne peut que la ranger.');
    expect(rows(app)).toEqual([]);
    const board = await call(app, 'board.get', { projectId: libre.id, viewKey: 'kanban' });
    expect(board.statusChoice).toBeUndefined();
    expect(board.statusColumns).toBeUndefined();
  });

  it('au rejeu : la valeur absolue reçue est appliquée sans les règles d’origine (projet clôturé, projet sans statuts)', async () => {
    const { app, projet, libre } = await setup();
    const p = (await app.call('projects.get', { id: projet.id })).project;
    await app.call('projects.close', { id: projet.id, rev: p.rev, kind: 'derogation', comment: 'Projet arrêté, bilan fait.' });
    await replayAsOldPost(app, 'board.setStatusChoice' as never, { projectId: projet.id, followsStatus: true } as never);
    await replayAsOldPost(app, 'board.setStatusChoice' as never, { projectId: libre.id, followsStatus: false } as never);
    expect(rows(app).map((r: any) => [r.project_id, r.follows_status]).sort()).toEqual([[projet.id, 1], [libre.id, 0]].sort());
  });

  it('projet clôturé ou archivé : refusé à l’origine ; le choix se lit et reste intact après la réouverture', async () => {
    const { app, projet } = await setup();
    await setChoice(app, projet.id, true);
    const p = (await app.call('projects.get', { id: projet.id })).project;
    const closed = await app.call('projects.close', { id: projet.id, rev: p.rev, kind: 'derogation', comment: 'Projet arrêté, bilan fait.' });
    await rejected(setChoice(app, projet.id, false), 'FORBIDDEN');
    expect((await call(app, 'board.get', { projectId: projet.id, viewKey: VIEW })).statusChoice).toMatchObject({ followsStatus: true });
    const archived = await app.call('projects.archive', { id: projet.id, rev: closed.rev });
    await rejected(setChoice(app, projet.id, false), 'FORBIDDEN');
    const back = await app.call('projects.unarchive', { id: projet.id, rev: archived.rev });
    await app.call('projects.reopen', { id: projet.id, rev: back.rev, reason: 'Une tâche oubliée.' });
    expect((await call(app, 'board.get', { projectId: projet.id, viewKey: VIEW })).statusChoice).toMatchObject({ followsStatus: true });
    expect(rows(app)).toEqual([{ project_id: projet.id, follows_status: 1, set_by: 'Testeur' }]);
  });

  it('copie partielle : refusée (FORBIDDEN), rien d’écrit', async () => {
    const { app, projet } = await setup();
    const projects = app.requireSession().projects;
    const real = projects.get.bind(projects);
    projects.get = ((id: string) => ({ ...real(id), copy: true })) as typeof projects.get;
    try {
      await rejected(setChoice(app, projet.id, true), 'FORBIDDEN');
    } finally {
      projects.get = real;
    }
    expect(rows(app)).toEqual([]);
  });
});

describe('espace d’équipe simulé (relance 1) : lire le choix n’inscrit aucun refus', () => {
  it('Contributrice et Observatrice lisent le tableau et leurs droits sans trace ; régler le choix leur est refusé', async () => {
    const { app, projet } = await setup();
    await setChoice(app, projet.id, true);
    await app.call('access.enableTeam', { confirm: true, accountName: 'Claire' });
    const role = (name: string, fromPreset: string) => call(app, 'access.createRole', { name, fromPreset });
    const contribution = await role('Contribution', 'contributeur');
    const observation = await role('Observation', 'observateur');
    const marie = await app.call('access.createAccount', { name: 'Marie Martin' });
    const olga = await app.call('access.createAccount', { name: 'Olga' });
    await call(app, 'access.assign', { accountId: marie.id, roleId: contribution.id, scope: { kind: 'workspace' } });
    await call(app, 'access.assign', { accountId: olga.id, roleId: observation.id, scope: { kind: 'workspace' } });
    const denials = () => app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;
    const before = denials();
    for (const account of [marie, olga]) {
      await app.call('access.selectAccount', { accountId: account.id });
      const mine = await call(app, 'access.myPermissions', { projectId: projet.id });
      expect(JSON.stringify(mine)).toBeTruthy();
      expect((await call(app, 'board.get', { projectId: projet.id, viewKey: VIEW })).statusChoice).toMatchObject({ followsStatus: true, setBy: 'Testeur' });
    }
    expect(denials()).toBe(before);
    await rejected(setChoice(app, projet.id, false), 'FORBIDDEN');
    expect(rows(app)).toEqual([{ project_id: projet.id, follows_status: 1, set_by: 'Testeur' }]);
  });
});

describe('fichier du projet', () => {
  it('la table voyage avec le projet ; une ligne forgée refuse le fichier entier', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    await call(a, 'methods.importDefinition', { definition: methodeL36() });
    const projet = await call(a, 'projects.create', { name: 'Projet donné', code: 'DON', methodKey: L36_KEY });
    await call(a, 'items.create', { projectId: projet.id, typeKey: 'tache', title: 'Maquette' });
    await setChoice(a, projet.id, true);
    const out = join(kit.env.root, 'recus', 'choix.posprojet');
    await call(a, 'projectfile.build', { projectId: projet.id, filePath: out, plain: true });
    const good = readFileSync(out);
    const goodTable = table(JSON.parse(good.subarray(good.indexOf(10) + 1).toString('utf8')), 'board_status_choice');
    expect(goodTable.rows).toHaveLength(1);
    const insp = await kit.inspectOk(out);
    await call(b, 'projectfile.apply', { filePath: out, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    expect((await call(b, 'board.get', { projectId: projet.id, viewKey: VIEW })).statusChoice).toMatchObject({ followsStatus: true });
    const withRow = (mutate: (t: ReturnType<typeof table>) => void) => kit!.put(forge(good, (body) => mutate(table(body, 'board_status_choice'))));
    await kit.refused(withRow((t) => setCell(t, 0, 'project_id', kit!.bOther.projectId)), 'hostile');
    for (const bad of ['../x', HOSTILE_CANARY, '__proto__']) await kit.refused(withRow((t) => setCell(t, 0, 'project_id', bad)), 'hostile');
  }, 180_000);
});
