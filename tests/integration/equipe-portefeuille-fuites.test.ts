/**
 * D-543 : un mot rare dans chaque champ du portefeuille d'une administratrice, puis tout ce qui part vers un membre du projet qui n'administre pas
 * l'équipe : sa base entière après échange, et chaque fichier qu'elle peut écrire d'un projet partagé.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { DASHBOARD_EXPORT_SECTIONS, REGISTER_KEYS } from '../../src/core/contracts/api/documents-exports';
import { ana, env, equipeAssemblee, projetPartage, tour } from '../helpers/equipe-assemblee';
import { zipEntries } from '../fixtures/formats/odf-builder';

equipeAssemblee();

const Z = 'ZZARBITRAGE';
const JOUR = '2026-11-02';
const texteDe = (path: string): string => zipEntries(path).map((e) => e.data.toString('utf8')).join('\n');

/** Programme, demande décidée et devenue un projet, essai de choix et arbitrage : le mot est partout. Rend leurs identifiants et le projet né. */
async function remplir(projet: string): Promise<{ ids: string[]; ne: string }> {
  const programme = await ana.call('portfolio.saveProgram', { name: `Programme ${Z}`, sponsor: Z, owner: Z, envelope: 987_654 });
  const d = await ana.call('portfolio.createRequest', { title: Z, requester: Z, direction: Z, sponsor: Z, need: Z, expectedResult: Z, constraints: Z, estimate: Z, owner: Z, cost: 987_654, programId: programme.id });
  const acceptee = await ana.call('portfolio.decideRequest', { id: d.id, rev: d.rev, outcome: 'accepted', note: Z });
  const ne = (await ana.call('projects.create', { name: 'Né de la demande', methodKey: 'builtin.simple' })).id;
  await ana.call('portfolio.convertRequest', { id: d.id, rev: acceptee.rev, projectId: ne });
  await ana.call('portfolio.classifyProject', { projectId: projet, programId: programme.id, direction: Z });
  const essai = await ana.call('portfolio.saveSelection', { name: Z, budget: 987_654, currency: '€', loadDays: null, note: Z, entries: [{ kind: 'project', id: projet, mode: 'in', cost: 987_654, loadDays: null }] });
  const arbitrage = await ana.call('portfolio.recordArbitration', { title: Z, decidedOn: JOUR, decision: Z, rationale: Z, projects: [{ projectId: projet, note: Z }, { projectId: ne, note: Z }], selection: { id: essai.id, today: JOUR } });
  const but = await ana.call('portfolio.saveGoal', { programId: programme.id, title: Z, owner: Z, kind: 'number', unit: Z, start: 0, target: 80, startsOn: null, dueOn: null, gainPlanned: 987_654, gainUnit: Z, projectIds: [projet, ne] });
  await ana.call('portfolio.measureGoal', { id: but.id, on: JOUR, value: 5, note: Z });
  await ana.call('portfolio.recordGain', { id: but.id, on: JOUR, amount: 987_654, note: Z });
  const periode = await ana.call('portfolio.saveFreeze', { title: Z, reason: Z, startsOn: JOUR, endsOn: JOUR, projectIds: [projet] });
  await ana.call('portfolio.setReleaseTypes', { types: [{ key: 'action', counted: true }] });
  return { ids: [programme.id, d.id, essai.id, arbitrage.id, but.id, periode.id], ne };
}

it('chez un membre du projet, rien dans aucune table, et rien à l’écran de l’équipe', async () => {
  const { bo, projet } = await projetPartage();
  const { ids, ne } = await remplir(projet);
  const profileId = (await ana.equipe()).profiles.find((p) => p.name === 'Modification')!.id;
  const memberId = (await bo.equipe()).members.find((m) => m.me)!.id;
  await ana.call('team.shareProject', { projectId: ne, access: [{ memberId, access: { kind: 'profile', profileId } }] });
  await tour(ana, bo, ana, bo, ana, bo);
  expect((await bo.call('projects.get', { id: ne })).project.name).toBe('Né de la demande');
  const tables = bo.s.db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND sql NOT LIKE '%VIRTUAL%' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '%_fts%'");
  const tout = tables.map(({ name }) => [name, JSON.stringify(bo.s.db.all(`SELECT * FROM "${name}"`), (_, v: unknown) => (typeof v === 'bigint' ? String(v) : v))] as const);
  for (const mot of [Z, ...ids, 'DEM-001', 'ARB-001', '987654']) expect(tout.filter(([, texte]) => texte.includes(mot)).map(([name]) => name), mot).toEqual([]);
  expect(await bo.call('team.exchange')).toMatchObject({ waiting: 0, problem: null });
}, 120_000);

it('aucun fichier écrit d’un projet partagé n’en parle, page des indicateurs comprise', async () => {
  const { projet } = await projetPartage();
  await remplir(projet);
  await ana.call('items.create', { projectId: projet, typeKey: 'decision', title: 'Choisir l’hébergeur' });
  await ana.call('portfolio.recordArbitration', { title: Z, decidedOn: JOUR, decision: Z, projects: [{ projectId: projet, note: Z }] });
  await ana.echange();
  const vers = (nom: string) => ({ today: JOUR, format: 'xlsx' as const, targetPath: join(env.root, `${nom}.xlsx`) });
  const fichiers = new Map<string, string>();
  for (const register of REGISTER_KEYS) {
    const ecrit = await ana.call('documents.exportRegister', { projectId: projet, register, ...vers(register) }).catch((e: Error) => e.message);
    fichiers.set(register, typeof ecrit === 'string' ? ecrit : texteDe(ecrit.path));
  }
  fichiers.set('tableau de bord', texteDe((await ana.call('documents.exportDashboard', { projectId: projet, sections: [...DASHBOARD_EXPORT_SECTIONS], ...vers('tableau') })).path));
  fichiers.set('indicateurs', texteDe((await ana.call('documents.exportPortfolio', { projectIds: [projet], ...vers('indicateurs') })).path));
  const filePath = join(env.root, 'projet.posprojet');
  await ana.call('projectfile.build', { projectId: projet, filePath, plain: true });
  fichiers.set('fichier de projet', readFileSync(filePath, 'utf8'));
  expect(fichiers.get('decisions')).toContain('hébergeur');
  expect(fichiers.get('indicateurs')).toContain('hébergeur');
  // Le programme et la direction d'un projet sont des colonnes de la page des indicateurs, choisies par qui l'exporte.
  for (const [nom, texte] of fichiers) for (const mot of nom === 'indicateurs' ? ['ARB-', 'DEM-', 'rbitrage ARB'] : [Z, 'ARB-', 'DEM-']) expect(texte.includes(mot), `${nom} : ${mot}`).toBe(false);
}, 120_000);

it('un membre qui n’a jamais administré l’équipe n’apprend pas que les administrateurs ont leurs décisions', async () => {
  const { bo, projet } = await projetPartage();
  await bo.call('portfolio.recordArbitration', { title: 'À moi', decidedOn: JOUR, decision: 'Oui.', projects: [{ projectId: projet }] });
  const exporter = () => bo.call('documents.exportRegister', { projectId: projet, register: 'decisions', today: JOUR, format: 'xlsx', targetPath: join(env.root, 'bo.xlsx') });
  await expect(exporter()).rejects.toMatchObject({ message: 'Ce registre n’a que vos décisions du portefeuille : elles restent sur cet ordinateur. Rien à exporter.' });
  await bo.call('items.create', { projectId: projet, typeKey: 'decision', title: 'Choisir' });
  expect((await exporter()).leftOut).toBe('Vos décisions du portefeuille n’y sont pas, et le fichier n’en dit rien : elles restent sur cet ordinateur.');
}, 120_000);
