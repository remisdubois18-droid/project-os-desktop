/**
 * D-543 — Les événements du portefeuille notés sur un projet (demande d'origine, arbitrage, classement, note de priorité) restent au Journal
 * d'ici : ni fichier du projet, ni copie du dossier, ni échange d'équipe. Ce qu'une version d'avant a déjà écrit doit continuer de se lire :
 * `avant.vrai` remet la règle d'alors (ces événements partaient), le reste du produit est le vrai.
 */
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { COPY_TIMES } from '../../src/backend/modules/projectcopy/deposit';
import { ASIDE_TABLE } from '../../src/backend/workspace/aside-events';
import { parseProjectCopyName, type FolderOpened, type FolderTaken } from '../../src/core/contracts/project-copy';
import { SEAL_PACE } from '../../src/backend/workspace/seal-existing';
import { equipe, partout } from '../helpers/equipe-droits';
import { echanger, fermerPostes } from '../helpers/postes';
import { demenagementMethod, METHOD_KEY, splitFile, table, testEnv, type TestEnv } from './f1a-montage';
import { callConfirmed, relayKit, type RelayKit } from './f3-montage';
import { forgedCopy, inspectAt, pathIn, setDay, takeAt } from './f3-retour-montage';

const avant = vi.hoisted(() => ({ vrai: false }));
vi.mock('../../src/core/journal/station-events', async (original) => {
  const real = await original<typeof import('../../src/core/journal/station-events')>();
  return { ...real, isPortfolioEvent: (action: string) => !avant.vrai && real.isPortfolioEvent(action) };
});

type Call = (m: string, p?: unknown) => Promise<any>;
const on = (app: BackendApp): Call => app.call.bind(app) as Call;
const sqlOf = <T = any>(app: BackendApp, q: string, ...a: unknown[]): T[] => app.requireSession().db.all<T>(q, ...a);
const ARBITRAGE = 'Reporter la toiture';
const NOTES = ['portfolio.arbitration_recorded', 'portfolio.project_classified', 'portfolio.project_from_request', 'portfolio.score_set'];
const notesOf = (app: BackendApp, projectId: string): string[] =>
  sqlOf<{ action: string }>(app, "SELECT DISTINCT action FROM events WHERE project_id = ? AND action LIKE 'portfolio.%' ORDER BY action", projectId).map((e) => e.action);
const arbitrer = (app: BackendApp, projectId: string, title = ARBITRAGE) =>
  callConfirmed(app, 'portfolio.recordArbitration', { title, decidedOn: '2026-10-29', decision: 'Le budget va au gymnase.', rationale: 'Avis réservé de la commission', projects: [{ projectId, note: 'Décalé d’un an' }] });

/** Actions du Journal que porte un fichier du projet. */
function actionsDe(path: string): string[] {
  const t = table(splitFile(readFileSync(path)).body, 'events');
  return t.rows.map((r) => String(r[t.columns.indexOf('action')]));
}
const DU_PORTEFEUILLE = expect.stringMatching(/^portfolio\./);

/** Tout ce que le portefeuille note sur un projet. */
async function portefeuille(app: BackendApp, projectId: string): Promise<void> {
  const call = on(app);
  const critere = await call('portfolio.saveCriterion', { name: 'Valeur', weight: 1, direction: 'higher_better', position: 0 });
  await call('portfolio.setScore', { projectId, criterionId: critere.id, score: 4 });
  const demande = await call('portfolio.createRequest', { title: 'Refaire la toiture' });
  const acceptee = await call('portfolio.decideRequest', { id: demande.id, rev: demande.rev, outcome: 'accepted', note: 'Urgent' });
  await call('portfolio.convertRequest', { id: demande.id, rev: acceptee.rev, projectId });
  await call('portfolio.classifyProject', { projectId, programId: null, direction: 'Bâtiments' });
  await arbitrer(app, projectId);
}

beforeEach(() => {
  avant.vrai = false;
});

describe('fichier du projet', () => {
  let kit: RelayKit;
  afterEach(() => {
    fermerPostes();
    kit.env.cleanup();
  });
  const projet = () => kit.seed.projectId;
  const fabriquer = async (nom: string): Promise<string> => {
    const filePath = join(kit.env.root, nom);
    await on(kit.paul.app)('projectfile.build', { projectId: projet(), filePath, plain: true });
    return filePath;
  };

  it('rien du portefeuille ne part dans le fichier ; le Journal d’ici le montre toujours', async () => {
    kit = await relayKit();
    await portefeuille(kit.paul.app, projet());
    expect(notesOf(kit.paul.app, projet())).toEqual(NOTES);
    const neuf = await fabriquer('neuf.posprojet');
    expect(actionsDe(neuf)).not.toContainEqual(DU_PORTEFEUILLE);
    const texte = readFileSync(neuf, 'utf8');
    for (const mot of [ARBITRAGE, 'Refaire la toiture', 'Bâtiments']) expect(texte.includes(mot), mot).toBe(false);
    const journal = await on(kit.paul.app)('history.list', { projectId: projet() });
    expect([...new Set(journal.map((e: any) => e.action).filter((a: string) => a.startsWith('portfolio.')))].sort()).toEqual(NOTES);
  });

  it('un fichier d’une version d’avant, qui en porte, se lit et se reprend sans eux', async () => {
    kit = await relayKit();
    await portefeuille(kit.paul.app, projet());
    avant.vrai = true;
    const ancien = await fabriquer('ancien.posprojet');
    avant.vrai = false;
    expect(actionsDe(ancien)).toEqual(expect.arrayContaining(NOTES));
    // La tête du fichier est l'un d'eux : c'est le cas le plus gênant.
    expect(splitFile(readFileSync(ancien)).header.history.head.eventId).toBe(sqlOf(kit.paul.app, "SELECT id FROM events WHERE project_id = ? AND action LIKE 'portfolio.%' ORDER BY seq DESC LIMIT 1", projet())[0].id);

    // Chez celui qui l'a fait, rien n'a changé depuis : même suite, malgré la tête du fichier.
    expect((await inspectAt(ancien, kit.paul)).relation).toBe('identical');
    const vu = await inspectAt(ancien, kit.marie);
    expect(vu).toMatchObject({ relation: 'absent', canApply: true });
    await on(kit.marie.app)('projectfile.apply', { filePath: ancien, expected: { bodySha256: vu.bodySha256, signerFingerprint: vu.signature.fingerprint } });
    expect(notesOf(kit.marie.app, projet())).toEqual([]);
    expect(sqlOf(kit.marie.app, 'SELECT id FROM events WHERE data LIKE ? OR changes LIKE ?', `%${ARBITRAGE}%`, `%${ARBITRAGE}%`)).toEqual([]);
    const elements = (app: BackendApp) => sqlOf(app, 'SELECT id, title FROM items WHERE project_id = ? ORDER BY id', projet());
    expect(elements(kit.marie.app)).toEqual(elements(kit.paul.app));
    // Ce que Marie redonne n'en porte pas, et se compare toujours à ce que Paul a gardé.
    expect((await inspectAt(await fabriquer('neuf.posprojet'), kit.marie)).relation).toBe('local-newer');
  });

  it('un fichier trafiqué reste refusé : comptes faux, ou vrai événement propre au poste', async () => {
    kit = await relayKit();
    await arbitrer(kit.paul.app, projet());
    avant.vrai = true;
    const prete = await on(kit.paul.app)('projectfile.give', { projectId: projet(), plain: true, to: 'Marie', until: '2026-11-14' });
    avant.vrai = false;
    const sansEux = forgedCopy(kit, pathIn(kit, prete), (body) => {
      const t = table(body, 'events');
      t.rows = t.rows.filter((r) => !String(r[t.columns.indexOf('action')]).startsWith('portfolio.'));
    }, false);
    await expect(inspectAt(sansEux, kit.marie)).rejects.toMatchObject({ details: { reason: 'altered' } });
    const duPoste = forgedCopy(kit, pathIn(kit, prete), (body) => {
      const t = table(body, 'events');
      t.rows[0]![t.columns.indexOf('action')] = 'backup.created';
    });
    await expect(inspectAt(duPoste, kit.marie)).rejects.toMatchObject({ details: { reason: 'hostile' } });
  });

  it('un prêt fait avant revient après, même si un arbitrage a été noté entre-temps', async () => {
    kit = await relayKit();
    await arbitrer(kit.paul.app, projet());
    avant.vrai = true;
    const prete = await on(kit.paul.app)('projectfile.give', { projectId: projet(), plain: true, to: 'Marie', until: '2026-11-14' });
    await takeAt(pathIn(kit, prete), kit.marie);
    avant.vrai = false;
    expect(notesOf(kit.marie.app, projet())).toEqual(['portfolio.arbitration_recorded']);

    setDay(kit, '2026-11-03');
    await arbitrer(kit.paul.app, projet(), 'Second arbitrage');
    await on(kit.marie.app)('items.create', { projectId: projet(), typeKey: 'action', title: 'Ajout de Marie' });
    const rendu = await on(kit.marie.app)('projectfile.handBack', { projectId: projet(), plain: true });
    expect(actionsDe(pathIn(kit, rendu))).not.toContainEqual(DU_PORTEFEUILLE);

    const vu = await inspectAt(pathIn(kit, rendu), kit.paul);
    expect(vu).toMatchObject({ canApply: true, relation: 'file-newer', relay: { mode: 'update' } });
    await takeAt(pathIn(kit, rendu), kit.paul);
    expect(sqlOf(kit.paul.app, "SELECT 1 FROM items WHERE title = 'Ajout de Marie'")).toHaveLength(1);
    // Les deux arbitrages sont toujours au Journal de Paul.
    expect(sqlOf(kit.paul.app, "SELECT 1 FROM events WHERE project_id = ? AND action = 'portfolio.arbitration_recorded'", projet())).toHaveLength(2);

    // Le prêt suivant se compare selon la règle d'aujourd'hui.
    const encore = await on(kit.paul.app)('projectfile.give', { projectId: projet(), plain: true, to: 'Marie', until: '2026-11-20' });
    await takeAt(pathIn(kit, encore), kit.marie);
    await arbitrer(kit.paul.app, projet(), 'Troisième arbitrage');
    const rerendu = await on(kit.marie.app)('projectfile.handBack', { projectId: projet(), plain: true });
    expect((await inspectAt(pathIn(kit, rerendu), kit.paul)).canApply).toBe(true);
  });

  it('un prêt fait avant puis changé ici est toujours dit changé', async () => {
    kit = await relayKit();
    await arbitrer(kit.paul.app, projet());
    avant.vrai = true;
    const prete = await on(kit.paul.app)('projectfile.give', { projectId: projet(), plain: true, to: 'Marie', until: '2026-11-14' });
    await takeAt(pathIn(kit, prete), kit.marie);
    avant.vrai = false;
    kit.paul.app.requireSession().db.run("UPDATE items SET title = title || ' (changé)' WHERE id = ?", kit.seed.items.a1);
    const rendu = await on(kit.marie.app)('projectfile.handBack', { projectId: projet(), plain: true });
    expect((await inspectAt(pathIn(kit, rendu), kit.paul)).blockers.map((b: any) => b.reason)).toEqual(['changed_here']);
  });

  it('un retour noté avant, dont le fichier n’a pas été écrit, se refait après', async () => {
    kit = await relayKit();
    await arbitrer(kit.paul.app, projet());
    avant.vrai = true;
    const prete = await on(kit.paul.app)('projectfile.give', { projectId: projet(), plain: true, to: 'Marie', until: '2026-11-14' });
    await takeAt(pathIn(kit, prete), kit.marie);
    await on(kit.marie.app)('projectfile.handBack', { projectId: projet(), plain: true });
    avant.vrai = false;
    kit.marie.app.requireSession().db.run("UPDATE project_relays SET file_name = NULL, file_body_sha256 = NULL WHERE closed_reason = 'handed_back'");
    const refait = await on(kit.marie.app)('projectfile.handBack', { projectId: projet(), plain: true });
    expect(actionsDe(pathIn(kit, refait))).not.toContainEqual(DU_PORTEFEUILLE);
    expect((await inspectAt(pathIn(kit, refait), kit.paul)).canApply).toBe(true);
  });
});

describe('copie dans le dossier du projet', () => {
  type Station = { app: BackendApp; name: string };
  const TIMES = { ...COPY_TIMES };
  const PACE = { ...SEAL_PACE };
  let env: TestEnv;
  let folder: string;
  let a: Station;
  let projectId: string;

  const station = async (name: string): Promise<Station> => {
    const app = env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
    await on(app)('workspace.create', { directory: join(env.root, 'espaces', name), name: `Espace de ${name}`, password: 'essai-chiffrement', rememberOnStation: true });
    return { app, name };
  };
  const saisir = (x: Station, title: string) => on(x.app)('items.create', { projectId, typeKey: 'action', title });
  const deposer = (x: Station) => on(x.app)('projectcopy.update', { projectId });
  const copies = () => readdirSync(join(folder, '.project-os')).filter((n) => parseProjectCopyName(n) !== null).sort();
  const feuille = async (x: Station): Promise<string> => {
    const { words, mark } = await on(x.app)('workspace.recoveryPrepare', { password: 'essai-chiffrement' });
    await on(x.app)('workspace.recoveryConfirm', { mark });
    return words.join(' ');
  };
  const ouvrir = async (x: Station, proof: object): Promise<{ opened: FolderOpened; accepted: string[] }> => {
    const accepted: string[] = [];
    for (;;) {
      const opened: FolderOpened = await on(x.app)('projectcopy.open', { folderPath: folder, ...proof, accepted });
      if (opened.strangers.length === 0) return { opened, accepted };
      accepted.push(...opened.strangers.map((s) => s.fingerprint));
    }
  };
  const reprendre = async (x: Station, proof: object): Promise<FolderTaken> => {
    const { opened, accepted } = await ouvrir(x, proof);
    const c = opened.continuations[0]!;
    return on(x.app)('projectcopy.take', { folderPath: folder, ...proof, accepted, choice: { kind: 'copy', fileId: c.fileId, bodySha256: c.bodySha256, relation: c.relation }, seen: opened.continuations.map((o) => o.fileId), motive: 'Reprise pour l’essai' });
  };

  beforeEach(async () => {
    Object.assign(COPY_TIMES, TIMES, { tickMs: 24 * 3600_000 });
    Object.assign(SEAL_PACE, { startMs: 24 * 3600_000 });
    env = testEnv();
    folder = join(env.root, 'entreprise', 'École');
    mkdirSync(folder, { recursive: true });
    a = await station('Alice');
    await on(a.app)('methods.importDefinition', { definition: demenagementMethod() });
    projectId = (await on(a.app)('projects.create', { name: 'École Jaurès', methodKey: METHOD_KEY })).id;
    await on(a.app)('projectfolder.move', { projectId, folderPath: folder });
    await saisir(a, 'Par Alice');
  });
  afterEach(() => {
    Object.assign(COPY_TIMES, TIMES);
    Object.assign(SEAL_PACE, PACE);
    env.cleanup();
  });

  it('un arbitrage ne fait ni retard ni nouvelle copie, et ne se retrouve pas chez qui reprend le dossier', async () => {
    const passphrase = await feuille(a);
    await deposer(a);
    const avantLui = copies();
    await arbitrer(a.app, projectId);
    expect(await on(a.app)('projectcopy.state', { projectId })).toMatchObject({ status: 'upToDate' });
    await deposer(a);
    expect(copies()).toEqual(avantLui);
    await saisir(a, 'Après l’arbitrage');
    await deposer(a);
    const b = await station('Bob');
    expect(await reprendre(b, { passphrase })).toMatchObject({ mode: 'created' });
    expect(notesOf(b.app, projectId)).toEqual([]);
    expect(sqlOf(b.app, "SELECT 1 FROM items WHERE title = 'Après l’arbitrage'")).toHaveLength(1);
    expect(notesOf(a.app, projectId)).toEqual(['portfolio.arbitration_recorded']);
  });

  it('une copie d’avant, finie par un arbitrage, vaut encore : à jour, sans suite inconnue, puis elle s’en va', async () => {
    const passphrase = await feuille(a);
    await arbitrer(a.app, projectId);
    avant.vrai = true;
    expect(await deposer(a)).toMatchObject({ status: 'upToDate' });
    avant.vrai = false;
    const ancienne = copies();
    expect(ancienne).toHaveLength(1);
    expect(await on(a.app)('projectcopy.state', { projectId })).toMatchObject({ status: 'upToDate', late: false });
    expect(await deposer(a)).toMatchObject({ status: 'upToDate', others: [] });
    expect(copies()).toEqual(ancienne);
    expect((await ouvrir(a, {})).opened).toMatchObject({ continuations: [], settled: true });

    await saisir(a, 'Après la mise à jour');
    expect(await deposer(a)).toMatchObject({ status: 'upToDate', others: [] });
    // Gardée, elle passerait ailleurs pour une autre suite : son dernier événement n'est plus dans les nouvelles.
    expect(copies()).toHaveLength(1);
    expect(copies()).not.toEqual(ancienne);

    const b = await station('Bob');
    expect((await ouvrir(b, { passphrase })).opened.continuations).toHaveLength(1);
    await reprendre(b, { passphrase });
    await saisir(b, 'Par Bob');
    expect(await deposer(b)).toMatchObject({ status: 'upToDate', others: [] });
    expect((await ouvrir(a, {})).opened.continuations).toMatchObject([{ relation: 'next', lacks: null }]);
    expect(await reprendre(a, {})).toMatchObject({ mode: 'updated', keptApart: false });
    expect(notesOf(a.app, projectId)).toEqual(['portfolio.arbitration_recorded']);
  });

  it('une copie d’avant se reprend ailleurs sans ses événements du portefeuille', async () => {
    const passphrase = await feuille(a);
    await arbitrer(a.app, projectId);
    avant.vrai = true;
    await deposer(a);
    avant.vrai = false;
    const b = await station('Bob');
    expect(await reprendre(b, { passphrase })).toMatchObject({ mode: 'created' });
    expect(notesOf(b.app, projectId)).toEqual([]);
    await saisir(b, 'Par Bob');
    expect(await deposer(b)).toMatchObject({ status: 'upToDate', others: [] });
  });

  it('deux suites : garder l’autre laisse l’arbitrage au Journal d’ici', async () => {
    const passphrase = await feuille(a);
    await deposer(a);
    const b = await station('Bob');
    await reprendre(b, { passphrase });
    await saisir(b, 'Par Bob');
    await deposer(b);
    await saisir(a, 'Alice de son côté');
    await arbitrer(a.app, projectId);
    expect((await ouvrir(a, {})).opened.continuations).toMatchObject([{ relation: 'split' }]);
    expect(await reprendre(a, {})).toMatchObject({ mode: 'updated', keptApart: true });
    expect(sqlOf(a.app, `SELECT 1 FROM ${ASIDE_TABLE} s JOIN events e ON e.id = s.event_id WHERE e.action LIKE 'portfolio.%'`)).toEqual([]);
    const journal = await on(a.app)('history.list', { projectId });
    expect(journal.map((e: any) => e.action)).toContain('portfolio.arbitration_recorded');
    expect(await deposer(a)).toMatchObject({ status: 'upToDate' });
  });
});

describe('équipe', () => {
  afterEach(fermerPostes);

  it('un membre du projet ne reçoit rien de l’arbitrage qui le cite, l’auteur le garde à son Journal', async () => {
    const { a, b, c, projet, liste } = await equipe(partout('edit'));
    await arbitrer(a.app, projet);
    await on(a.app)('items.create', { projectId: projet, typeKey: 'action', title: 'Après l’arbitrage' });
    echanger(liste);
    for (const p of [b, c]) {
      expect(sqlOf(p.app, "SELECT 1 FROM items WHERE title = 'Après l’arbitrage'")).toHaveLength(1);
      expect(sqlOf(p.app, "SELECT id FROM events WHERE action LIKE 'portfolio.%'")).toEqual([]);
      expect((await on(p.app)('decisions.register', { projectId: projet })).entries).toEqual([]);
    }
    expect(notesOf(a.app, projet)).toEqual(['portfolio.arbitration_recorded']);
  });
});
