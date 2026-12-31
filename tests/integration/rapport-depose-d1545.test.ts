/** D-1545 : un rapport déposé tout seul dans un dossier, chaque semaine ou chaque mois ; rien n'est remplacé, rien n'est écrit sans réglage de ce poste. */
import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runDepositTick } from '../../src/backend/modules/portfolio/deposits';
import { sharedFolders } from '../../src/backend/shared/folders';
import type { ReportDeposit } from '../../src/core/contracts/api/portfolio-reports';
import { emptyReport, REPORT_TEMPLATES } from '../../src/core/portfolio/report-templates';
import { testEnv, type TestEnv } from '../helpers/backend';
import { PartageMuet } from '../helpers/partage-muet';
import { fakePrinter } from '../helpers/print';

let env: TestEnv;
let share: PartageMuet | null = null;
afterEach(() => {
  share?.retire();
  share = null;
  env?.cleanup();
});

/** Heure locale : les moments se lisent à l'heure de l'ordinateur. 5 mars 2031 : un mercredi. */
const local = (day: number, hour: number, minute = 0) => new Date(2031, 2, day, hour, minute);
const PASSWORD = 'phrase d’essai du dépôt';
const WEEKLY: Pick<ReportDeposit, 'every' | 'at' | 'format'> = { every: { unit: 'week', days: [0] }, at: '08:00', format: 'xlsx' };

async function world() {
  env = testEnv();
  let now = local(5, 10);
  const app = env.makeApp({ printer: fakePrinter(), clock: () => now });
  const directory = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory, name: 'WS', password: PASSWORD });
  await app.call('projects.create', { name: 'Portail', methodKey: 'builtin.simple' });
  const sante = emptyReport('€', REPORT_TEMPLATES.find((t) => t.key === 'sante')!.widgets);
  const report = (await app.call('portfolio.saveReport', { name: 'Comité : mars', definition: sante })).id;
  const folder = join(env.root, 'depot');
  mkdirSync(folder);
  const deposit = async () => (await app.call('portfolio.reportDeposits'))[0];
  return { app, report, folder, directory, sante, deposit, files: () => readdirSync(folder).sort(), at: (d: Date) => (now = d), tick: () => runDepositTick(app) };
}

describe('dépôt automatique d’un rapport (D-1545)', () => {
  it('rien avant le moment choisi, un fichier daté ensuite, un seul par semaine', async () => {
    const w = await world();
    const set = await w.app.call('portfolio.setReportDeposit', { reportId: w.report, folderPath: w.folder, ...WEEKLY });
    expect(set).toMatchObject({ name: 'Comité : mars', folder: w.folder, nextAt: '2031-03-10T08:00', last: null, problem: null, setAside: false });
    expect(await w.tick()).toBe(0);
    w.at(local(10, 7, 59));
    expect(await w.tick()).toBe(0);
    w.at(local(10, 8, 1));
    expect(await w.tick()).toBe(1);
    expect(await w.tick()).toBe(0);
    expect(w.files()).toEqual(['Comité _ mars 2031-03-10.xlsx']);
    expect(readFileSync(join(w.folder, w.files()[0]!)).subarray(0, 2).toString()).toBe('PK');
    expect(await w.deposit()).toMatchObject({ nextAt: '2031-03-17T08:00', last: { path: join(w.folder, w.files()[0]!) } });
    w.at(local(17, 9));
    expect(await w.tick()).toBe(1);
    expect(w.files()).toHaveLength(2);
  });

  it('application fermée trois semaines : un seul dépôt au retour ; en PDF, chaque mois', async () => {
    const w = await world();
    await w.app.call('portfolio.setReportDeposit', { reportId: w.report, folderPath: w.folder, ...WEEKLY });
    w.at(local(27, 15));
    expect([await w.tick(), await w.tick()]).toEqual([1, 0]);
    expect(w.files()).toEqual(['Comité _ mars 2031-03-27.xlsx']);
    // Le dossier déjà choisi sert encore ; mars finit le 31.
    expect(await w.app.call('portfolio.setReportDeposit', { reportId: w.report, every: { unit: 'month', day: 31 }, at: '18:30', format: 'pdf' })).toMatchObject({ folder: w.folder, nextAt: '2031-03-31T18:30' });
    w.at(local(31, 19));
    expect(await w.tick()).toBe(1);
    expect(readFileSync(join(w.folder, 'Comité _ mars 2031-03-31.pdf')).subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('un fichier déjà là n’est jamais remplacé, même à la demande', async () => {
    const w = await world();
    await w.app.call('portfolio.setReportDeposit', { reportId: w.report, folderPath: w.folder, ...WEEKLY });
    writeFileSync(join(w.folder, 'Comité _ mars 2031-03-05.xlsx'), 'à moi');
    expect((await w.app.call('portfolio.depositReport', { reportId: w.report })).path).toBe(join(w.folder, 'Comité _ mars 2031-03-05 (2).xlsx'));
    expect(readFileSync(join(w.folder, 'Comité _ mars 2031-03-05.xlsx'), 'utf8')).toBe('à moi');
  });

  it('dossier parti : l’échec se lit, l’essai suivant attend, puis le retour du dossier le répare', async () => {
    const w = await world();
    await w.app.call('portfolio.setReportDeposit', { reportId: w.report, folderPath: w.folder, ...WEEKLY });
    renameSync(w.folder, `${w.folder}-parti`);
    w.at(local(10, 8, 1));
    expect(await w.tick()).toBe(0);
    expect((await w.deposit())!.problem!.message).toContain('est introuvable');
    // Le dossier n'est pas recréé, et l'essai suivant attend une demi-heure.
    expect(readdirSync(env.root)).not.toContain('depot');
    renameSync(`${w.folder}-parti`, w.folder);
    w.at(local(10, 8, 20));
    expect(await w.tick()).toBe(0);
    w.at(local(10, 8, 32));
    expect(await w.tick()).toBe(1);
    expect((await w.deposit())!.problem).toBeNull();
  });

  it('un rapport vide échoue sans retenir l’autre ; mis de côté, il ne dépose plus et ne rattrape rien', async () => {
    const w = await world();
    const empty = (await w.app.call('portfolio.saveReport', { name: 'Vide', definition: emptyReport('€') })).id;
    for (const reportId of [empty, w.report]) await w.app.call('portfolio.setReportDeposit', { reportId, folderPath: w.folder, ...WEEKLY });
    w.at(local(10, 9));
    expect(await w.tick()).toBe(1);
    expect((await w.app.call('portfolio.reportDeposits')).map((d) => d.problem !== null).sort()).toEqual([false, true]);
    await w.app.call('portfolio.archiveReport', { id: w.report, archived: true });
    w.at(local(17, 9));
    expect(await w.tick()).toBe(0);
    await w.app.call('portfolio.archiveReport', { id: w.report, archived: false });
    expect(await w.tick()).toBe(0);
    expect(w.files()).toHaveLength(1);
  });

  it('arrêté : plus rien n’est écrit, les fichiers restent ; arrêté pendant le calcul : rien n’est posé', async () => {
    const w = await world();
    await w.app.call('portfolio.setReportDeposit', { reportId: w.report, folderPath: w.folder, ...WEEKLY });
    w.at(local(10, 9));
    const running = w.tick();
    expect(await w.app.call('portfolio.stopReportDeposit', { reportId: w.report })).toEqual({ stopped: true });
    expect([await running, w.files(), await w.deposit()]).toEqual([0, [], undefined]);
  });

  it('refuse un dossier de l’Espace de travail, un dossier absent et un rapport inconnu', async () => {
    const w = await world();
    const set = (folderPath: string, reportId = w.report) => w.app.call('portfolio.setReportDeposit', { reportId, folderPath, ...WEEKLY });
    await expect(set(w.directory)).rejects.toThrow('en dehors de celui de l’Espace de travail');
    await expect(set(join(env.root, 'absent'))).rejects.toThrow('introuvable');
    await expect(set(w.folder, crypto.randomUUID())).rejects.toThrow('n’existe plus');
    await expect(w.app.call('portfolio.setReportDeposit', { reportId: w.report, ...WEEKLY })).rejects.toThrow('Choisissez d’abord le dossier');
    expect(await w.app.call('portfolio.reportDeposits')).toEqual([]);
  });

  it('le même Espace de travail ouvert sur un autre ordinateur n’écrit nulle part', async () => {
    const w = await world();
    await w.app.call('portfolio.setReportDeposit', { reportId: w.report, folderPath: w.folder, ...WEEKLY });
    await w.app.call('workspace.close');
    const other = env.makeApp({ printer: fakePrinter(), clock: () => local(10, 9), settingsDir: join(env.root, 'autre-poste') });
    await other.call('workspace.open', { directory: w.directory, password: PASSWORD });
    expect([await runDepositTick(other), await other.call('portfolio.reportDeposits'), w.files()]).toEqual([0, [], []]);
  });

  it('serveur muet : l’échec est dit, l’application n’attend pas sans fin', async () => {
    const w = await world();
    await w.app.call('portfolio.setReportDeposit', { reportId: w.report, folderPath: w.folder, ...WEEKLY });
    share = new PartageMuet(w.folder);
    sharedFolders.useProgram(share.launch);
    share.attenteCourte(200);
    share.muet = true;
    w.at(local(10, 9));
    expect(await w.tick()).toBe(0);
    expect((await w.deposit())!.problem).not.toBeNull();
    await share.revenu();
    expect(w.files()).toEqual([]);
    // Un dossier qui vient de se taire n'est pas recontacté pendant quelques secondes (`unreachableForMs`).
    let day = 10;
    await vi.waitFor(async () => {
      w.at(local((day += 1), 9));
      expect(await w.tick()).toBe(1);
    }, { timeout: 10_000, interval: 1_000 });
  }, 20_000);

  it('heure de l’ordinateur corrigée après une date fausse : les dépôts reprennent', async () => {
    const w = await world();
    w.at(new Date(2041, 0, 1));
    await w.app.call('portfolio.setReportDeposit', { reportId: w.report, folderPath: w.folder, ...WEEKLY });
    w.at(local(5, 10));
    expect(await w.tick()).toBe(0);
    w.at(local(10, 9));
    expect(await w.tick()).toBe(1);
  });

  it('déposé à la main pendant un passage : pas de second fichier', async () => {
    const w = await world();
    const other = (await w.app.call('portfolio.saveReport', { name: 'Autre', definition: w.sante })).id;
    for (const reportId of [w.report, other]) await w.app.call('portfolio.setReportDeposit', { reportId, folderPath: w.folder, ...WEEKLY });
    w.at(local(10, 9));
    // Le passage attend sur le premier ; le second est déposé d'un geste avant son tour.
    let free = () => {};
    share = new PartageMuet(w.folder);
    share.retenu = { geste: 'depositNew', quand: new Promise((done) => (free = done)) };
    sharedFolders.useProgram(share.launch);
    const passing = w.tick();
    await vi.waitFor(() => expect(share!.gestes).toContain('depositNew'));
    const byHand = w.app.call('portfolio.depositReport', { reportId: other });
    free();
    await byHand;
    await passing;
    expect(w.files()).toEqual(['Autre 2031-03-10.xlsx', 'Comité _ mars 2031-03-10.xlsx']);
  });

  it('un échec à la main se dit sur le moment, sans avis ni retard pour le dépôt suivant', async () => {
    const w = await world();
    await w.app.call('portfolio.setReportDeposit', { reportId: w.report, folderPath: w.folder, ...WEEKLY });
    renameSync(w.folder, `${w.folder}-parti`);
    w.at(local(10, 7, 50));
    for (let i = 0; i < 3; i += 1) await expect(w.app.call('portfolio.depositReport', { reportId: w.report })).rejects.toThrow('introuvable');
    expect((await w.deposit())!.problem).toBeNull();
    renameSync(`${w.folder}-parti`, w.folder);
    w.at(local(10, 8, 1));
    expect(await w.tick()).toBe(1);
  });

  it('les essais s’espacent : une demi-heure, puis une, deux et quatre heures', async () => {
    const w = await world();
    await w.app.call('portfolio.setReportDeposit', { reportId: w.report, folderPath: w.folder, ...WEEKLY });
    renameSync(w.folder, `${w.folder}-parti`);
    const tried: string[] = [];
    for (let minute = 0; minute < 14 * 60; minute += 10) {
      w.at(local(10, 8, minute));
      await w.tick();
      const at = new Date((await w.deposit())!.problem!.at).toTimeString().slice(0, 5);
      if (tried.at(-1) !== at) tried.push(at);
    }
    expect(tried).toEqual(['08:00', '08:30', '09:30', '11:30', '15:30', '19:30']);
  });

  it('un autre dossier choisi après un échec : le dépôt manqué s’y fait', async () => {
    const w = await world();
    const elsewhere = join(env.root, 'ailleurs');
    mkdirSync(elsewhere);
    await w.app.call('portfolio.setReportDeposit', { reportId: w.report, folderPath: w.folder, ...WEEKLY });
    renameSync(w.folder, `${w.folder}-parti`);
    w.at(local(10, 8, 1));
    expect(await w.tick()).toBe(0);
    w.at(local(10, 10));
    await w.app.call('portfolio.setReportDeposit', { reportId: w.report, folderPath: elsewhere, ...WEEKLY });
    expect([await w.tick(), await w.tick()]).toEqual([1, 0]);
    expect(readdirSync(elsewhere)).toHaveLength(1);
  });

  it('réglages impossibles à écrire : un seul fichier, et l’échec attend quand même', async () => {
    const w = await world();
    await w.app.call('portfolio.setReportDeposit', { reportId: w.report, folderPath: w.folder, ...WEEKLY });
    const refused = vi.spyOn(w.app.settings, 'update').mockImplementation(() => {
      throw new Error('tenu');
    });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    w.at(local(10, 9));
    expect([await w.tick(), await w.tick()]).toEqual([1, 0]);
    renameSync(w.folder, `${w.folder}-parti`);
    w.at(local(17, 9));
    await w.tick();
    renameSync(`${w.folder}-parti`, w.folder);
    w.at(local(17, 9, 10));
    expect(await w.tick()).toBe(0);
    refused.mockRestore();
    w.at(local(17, 9, 40));
    expect(await w.tick()).toBe(1);
    vi.restoreAllMocks();
  });

  it('fermé pendant un dépôt : la fermeture le laisse finir, rien n’est refait au retour', async () => {
    const w = await world();
    await w.app.call('portfolio.setReportDeposit', { reportId: w.report, folderPath: w.folder, ...WEEKLY });
    w.at(local(10, 9));
    share = new PartageMuet(w.folder);
    share.delaiMs = 150;
    sharedFolders.useProgram(share.launch);
    const passing = w.tick();
    await vi.waitFor(() => expect(share!.gestes).toContain('depositNew'));
    await w.app.settleModules();
    expect(await passing).toBe(1);
  });
});
