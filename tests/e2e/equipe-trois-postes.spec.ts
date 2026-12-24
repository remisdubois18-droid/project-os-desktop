/**
 * D-542 : trois applications assemblées et un vrai dossier partagé, sans rien simuler. La mise en place passe par les mêmes demandes que l'écran ; le
 * travail et ce que chacun voit se lisent à l'écran. Un sondage anonyme dit à chacun où l'on vote. L'une des applications est arrêtée net, puis rouverte.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { TeamActiveView, TeamOverview } from '../../src/core/contracts/api/team';
import { arretBrutal, ensureTestVault, launch, sandbox, shot, type Sandbox } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

const MOT_DE_PASSE = 'essai-chiffrement';
interface Ordinateur {
  nom: string;
  s: Sandbox;
  app: ElectronApplication;
  page: Page;
}
const menu = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });

async function ouvrir(nom: string): Promise<Ordinateur> {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, nom));
  await page.getByLabel('Votre nom').fill(nom);
  await page.locator('#ws-password').fill(MOT_DE_PASSE);
  await page.locator('#ws-password2').fill(MOT_DE_PASSE);
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(menu(page)).toBeVisible();
  // Les clés de l'équipe vivent au coffre : sans trousseau du système (Linux des essais), il s'ouvre avec un mot de passe.
  await ensureTestVault(page);
  return { nom, s, app, page };
}
async function rouvrir(o: Ordinateur): Promise<void> {
  Object.assign(o, await launch(o.s));
  const { page } = o;
  const motDePasse = page.locator('input[type="password"]').first();
  await expect(menu(page).or(motDePasse).first()).toBeVisible({ timeout: 30_000 });
  if (await motDePasse.isVisible()) {
    await motDePasse.fill(MOT_DE_PASSE);
    await motDePasse.press('Enter');
    await expect(menu(page)).toBeVisible({ timeout: 30_000 });
  }
  await ensureTestVault(page);
}
const vue = (o: Ordinateur): Promise<TeamOverview> => appelPont<TeamOverview>(o.page, 'team.overview');
const actions = async (o: Ordinateur, projectId: string): Promise<string[]> => (await appelPont<{ title: string }[]>(o.page, 'items.list', { projectId })).map((i) => i.title).sort();

test('trois ordinateurs partagent un projet ; l’un s’arrête net et retrouve tout', async () => {
  test.setTimeout(420_000);
  const ouverts: Ordinateur[] = [];
  try {
    for (const nom of ['Ana', 'Bo', 'Cléo']) ouverts.push(await ouvrir(nom));
    const [ana, bo, cleo] = ouverts as [Ordinateur, Ordinateur, Ordinateur];
    const folderPath = join(ana.s.root, 'partage');
    mkdirSync(folderPath);
    await appelPont(ana.page, 'team.create', { name: 'Projets communs', memberName: 'Ana', personId: null, deviceLabel: 'Ordinateur d’Ana', folderPath });
    for (const o of [bo, cleo]) {
      const { code } = await appelPont<{ code: string }>(ana.page, 'team.invite', { who: { kind: 'new', name: o.nom, personId: null, admin: false } });
      // L'invitation se dépose juste après : trop tôt, l'application dit elle-même de réessayer.
      const entre = () => appelPont(o.page, 'team.join', { code, deviceLabel: `Ordinateur de ${o.nom}`, folderPath }).then(() => 'fait', (e: Error) => (e.message.includes('Aucune invitation ne correspond') ? 'pas encore' : Promise.reject(e)));
      await expect.poll(entre, { timeout: 30_000 }).toBe('fait');
      await expect.poll(async () => ((await vue(ana)) as TeamActiveView).requests.length, { timeout: 60_000 }).toBe(1);
      const [demande] = ((await vue(ana)) as TeamActiveView).requests;
      await expect.poll(() => vue(o), { timeout: 60_000 }).toMatchObject({ kind: 'joining', controlWord: demande!.controlWord });
      await appelPont(ana.page, 'team.answerRequest', { requestId: demande!.id, accept: true });
      await expect.poll(async () => (await vue(o)).kind, { timeout: 60_000 }).toBe('active');
    }
    const { id: projet } = await appelPont<{ id: string }>(ana.page, 'projects.create', { name: 'Refonte du portail', methodKey: 'builtin.simple', fields: {} });
    await appelPont(ana.page, 'items.create', { projectId: projet, typeKey: 'action', title: 'Écrire le cahier des charges' });
    const equipe = (await vue(ana)) as TeamActiveView;
    const access = { kind: 'profile', profileId: equipe.profiles.find((p) => p.name === 'Modification')!.id };
    await appelPont(ana.page, 'team.shareProject', { projectId: projet, access: equipe.members.filter((m) => !m.me).map((m) => ({ memberId: m.id, access })) });

    // Chez Bo et Cléo, le projet arrive de lui-même ; ils l'ouvrent depuis la page de l'équipe.
    for (const o of [bo, cleo]) {
      await rubrique(o.page, 'Équipe');
      await o.page.getByRole('tab', { name: 'Projets partagés' }).click();
      await o.page.locator('[data-shared-project]').getByRole('button', { name: 'Refonte du portail', exact: true }).click({ timeout: 60_000 });
      await expect(o.page.getByRole('heading', { name: 'Refonte du portail' })).toBeVisible();
    }

    // Sondage anonyme : Ana sait avant de le créer, puis avant de l'ouvrir, que l'on ne votera que chez elle ; Bo lit où aller voter.
    await ouvrirProjet(ana.page, 'Refonte du portail');
    await ongletProjet(ana.page, 'Sondages');
    await ana.page.getByRole('button', { name: 'Nouveau sondage' }).click();
    const nouveau = ana.page.getByRole('dialog', { name: 'Nouveau sondage' });
    await expect(nouveau).toContainText('toute personne qui y a accès lira les réponses, avec les noms');
    await nouveau.getByRole('radio', { name: 'Anonyme' }).check();
    await expect(nouveau.locator('[data-survey="anonyme-partage"]')).toContainText('on ne vote que sur l’ordinateur qui ouvre le sondage');
    await shot(ana.page, 'equipe-sondage-anonyme', { hideNotifications: true });
    await nouveau.getByRole('button', { name: 'Créer le brouillon' }).click();
    await ana.page.getByRole('button', { name: 'Ouvrir le sondage' }).click();
    const confirmer = ana.page.getByRole('dialog', { name: 'Ouvrir ce sondage ?' });
    await expect(confirmer).toContainText('vos collègues devront voter sur cet ordinateur');
    await confirmer.getByRole('button', { name: 'Ouvrir le sondage' }).click();
    await expect(ana.page.locator('[data-survey="urne-ici-partage"]')).toBeVisible();
    await ongletProjet(bo.page, 'Sondages');
    await bo.page.locator('[data-survey="liste"]').getByRole('button', { name: /Satisfaction après la réunion.*Ouvert/ }).click({ timeout: 60_000 });
    await expect(bo.page.locator('[data-survey="urne-ailleurs"]')).toContainText('Ana a ouvert ce sondage sur son ordinateur.');
    await expect(bo.page.getByText('Répondre depuis un autre poste')).toHaveCount(0);
    await shot(bo.page, 'equipe-sondage-urne-ailleurs', { hideNotifications: true });

    // Cléo vient d'enregistrer : son application s'arrête net, pendant que les autres continuent.
    await appelPont(cleo.page, 'items.create', { projectId: projet, typeKey: 'action', title: 'Juste avant la panne' });
    await arretBrutal(cleo.app);
    await appelPont(bo.page, 'items.create', { projectId: projet, typeKey: 'action', title: 'Pendant la panne' });
    await rouvrir(cleo);
    const attendues = ['Juste avant la panne', 'Pendant la panne', 'Écrire le cahier des charges'];
    for (const o of [ana, bo, cleo]) await expect.poll(() => actions(o, projet), { timeout: 90_000, message: o.nom }).toEqual(attendues);

    for (const o of [ana, bo, cleo]) {
      await rubrique(o.page, 'Équipe');
      await expect(o.page.getByRole('heading', { name: 'Équipe « Projets communs »' })).toBeVisible();
      await expect(o.page.getByTestId('team-exchange')).toContainText('Tout est à jour', { timeout: 60_000 });
    }
    await shot(cleo.page, 'equipe-trois-postes-apres-panne', { hideNotifications: true });

    // Bo passe en Lecture : sa fiche est grisée, mais il peut commenter, et Ana lit sa réponse.
    const lecture = { kind: 'profile', profileId: equipe.profiles.find((p) => p.name === 'Lecture')!.id };
    await appelPont(ana.page, 'team.setAccess', { projectId: projet, memberId: equipe.members.find((m) => m.name === 'Bo')!.id, access: lecture });
    await expect.poll(async () => (await appelPont<{ project: { teamRights?: { rights: { taches: string } } } }>(bo.page, 'projects.get', { id: projet })).project.teamRights?.rights.taches, { timeout: 60_000 }).toBe('read');
    await ouvrirProjet(bo.page, 'Refonte du portail');
    await ongletProjet(bo.page, 'Kanban');
    await bo.page.getByRole('button', { name: /Écrire le cahier des charges/ }).first().click();
    const fiche = bo.page.getByRole('dialog');
    await expect(fiche.getByLabel('Titre').first()).toBeDisabled();
    await fiche.getByLabel('Votre commentaire').fill('D’accord pour lundi');
    await fiche.getByRole('button', { name: 'Publier' }).click();
    await expect(fiche.getByText('D’accord pour lundi')).toBeVisible();
    await shot(bo.page, 'equipe-lecture-commente', { hideNotifications: true });
    const [action] = (await appelPont<{ id: string; title: string }[]>(ana.page, 'items.list', { projectId: projet })).filter((i) => i.title === 'Écrire le cahier des charges');
    await expect.poll(async () => (await appelPont<{ comments: { text: string }[] }>(ana.page, 'comment.list', { itemId: action!.id })).comments.map((c) => c.text), { timeout: 60_000 }).toEqual(['D’accord pour lundi']);

    // Le même projet ne passe pas aussi par un fichier : l'écran le dit au choix du projet et mène à l'équipe.
    const fichiers = join(ana.s.root, 'fichiers');
    mkdirSync(fichiers);
    await appelPont(ana.page, 'documents.setFolder', { folderPath: fichiers });
    await rubrique(ana.page, 'Partage de projets');
    await ana.page.getByLabel('Projet à donner').selectOption({ label: 'Refonte du portail' });
    const refus = ana.page.getByTestId('give-team-project');
    await expect(refus).toContainText('Ce projet est partagé avec votre équipe');
    await expect(ana.page.getByRole('button', { name: 'Voir ce qui voyage' })).toBeDisabled();
    await shot(ana.page, 'equipe-pas-par-fichier', { hideNotifications: true });
    await refus.getByRole('button', { name: 'Ouvrir « Équipe »' }).click();
    await expect(ana.page.getByRole('heading', { name: 'Équipe « Projets communs »' })).toBeVisible();

    const ecrits = Buffer.concat(readdirSync(folderPath, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => readFileSync(join(f.parentPath, f.name))));
    expect(ecrits.length).toBeGreaterThan(5_000);
    for (const mot of ['Refonte du portail', 'cahier des charges', 'Projets communs', 'Juste avant']) expect(ecrits.includes(mot), mot).toBe(false);
  } finally {
    for (const o of ouverts) await o.app.close().catch(() => undefined);
  }
});
