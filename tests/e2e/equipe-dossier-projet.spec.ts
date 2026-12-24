/**
 * D-538 : un dossier de projet tenu à plusieurs, dans deux applications assemblées, une vraie équipe et un vrai dossier commun. Donner son
 * dossier au projet, le retrouver chez un collègue, y travailler chacun son tour, voir qu'un document est ouvert, prendre le relais, ramener.
 * Le nom lu dans le dossier vient du fichier que pose LibreOffice : aucun vrai Word ni LibreOffice n'est lancé ici.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { TeamOverview } from '../../src/core/contracts/api/team';
import { ensureTestVault, launch, sandbox, shot } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { phrasesARevoir } from './helpers/phrases';
import { appelPont } from './helpers/pont';

const PROJET = 'Refonte du portail';
interface Poste {
  app: ElectronApplication;
  page: Page;
}
type Equipe = Extract<TeamOverview, { kind: 'active' }>;

async function ouvrir(nom: string): Promise<Poste> {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.setDefaultTimeout(15_000);
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, nom));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toBeVisible();
  await ensureTestVault(page);
  return { app, page };
}
const choisira = (p: Poste, dossier: string) =>
  p.app.evaluate(({ dialog }, open) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [open] });
  }, dossier);
/** Le logiciel du poste ne s'ouvre pas : l'essai note le fichier qu'il aurait reçu, puis y écrit lui-même. */
const sansLogiciel = (p: Poste) =>
  p.app.evaluate(({ shell }) => {
    const ouverts: string[] = ((globalThis as unknown as { __ouverts: string[] }).__ouverts = []);
    (shell as unknown as Record<string, unknown>).openPath = async (chemin: string) => (ouverts.push(chemin), '');
  });
const ouverts = (p: Poste) => p.app.evaluate(() => (globalThis as unknown as { __ouverts: string[] }).__ouverts);
const echange = (p: Poste) => appelPont(p.page, 'team.exchangeNow');
const equipe = async (p: Poste) => (await appelPont<TeamOverview>(p.page, 'team.overview')) as Equipe;
const carte = (p: Poste) => p.page.getByTestId('project-folder');
const fiche = async (p: Poste) => {
  await rubrique(p.page, 'Projets');
  await ouvrirProjet(p.page, PROJET);
  await ongletProjet(p.page, 'Fiche projet');
  await expect(carte(p)).toBeVisible();
};
const documents = async (p: Poste) => {
  await rubrique(p.page, 'Projets');
  await ouvrirProjet(p.page, PROJET);
  await ongletProjet(p.page, 'Documents', { exact: true });
};
const document = (p: Poste) => p.page.getByRole('navigation', { name: 'Documents du projet' }).getByRole('button', { name: /Note de cadrage/ });
const accepter = async (p: Poste, titre: string, bouton: string) => {
  const fenetre = p.page.getByRole('dialog', { name: titre });
  await expect(fenetre).toBeVisible();
  expect(await phrasesARevoir(p.page)).toEqual([]);
  await fenetre.getByRole('button', { name: bouton }).click();
};

test('un dossier de projet pour deux ordinateurs : choisir, retrouver, travailler, voir qui a ouvert, prendre le relais, ramener', async () => {
  test.setTimeout(300_000);
  const commun = sandbox().root;
  const echanges = join(commun, 'equipe');
  const dossier = join(commun, PROJET);
  for (const d of [echanges, dossier]) mkdirSync(d);
  const range = () => readdirSync(join(dossier, 'Documents')).filter((f) => !f.startsWith('.~lock.')).sort();
  const [camille, nadia] = [await ouvrir('Camille'), await ouvrir('Nadia')];
  try {
    // L'équipe est montée par le pont : ses écrans ont leur propre parcours (`equipe-serveur.spec.ts`).
    await appelPont(camille.page, 'team.create', { name: 'Projets communs', memberName: 'Camille Martin', personId: null, deviceLabel: 'Portable', folderPath: echanges });
    const { code } = await appelPont<{ code: string }>(camille.page, 'team.invite', { who: { kind: 'new', name: 'Nadia Leroy', personId: null, admin: false } });
    await echange(camille);
    await appelPont(nadia.page, 'team.join', { code, deviceLabel: 'Bureau', folderPath: echanges });
    await expect
      .poll(async () => {
        await echange(nadia);
        await echange(camille);
        return (await equipe(camille)).requests.length;
      }, { timeout: 60_000 })
      .toBe(1);
    await appelPont(camille.page, 'team.answerRequest', { requestId: (await equipe(camille)).requests[0]!.id, accept: true });
    await expect
      .poll(async () => {
        await echange(camille);
        await echange(nadia);
        return (await equipe(nadia)).kind;
      }, { timeout: 60_000 })
      .toBe('active');

    const { id: projectId } = await appelPont<{ id: string }>(camille.page, 'projects.create', { name: PROJET, methodKey: 'builtin.simple', fields: {} });
    const note = join(commun, 'note.txt');
    writeFileSync(note, 'première rédaction');
    await appelPont(camille.page, 'documents.importFile', { projectId, typeKey: 'document', title: 'Note de cadrage', sourcePath: note });
    const { members, profiles } = await equipe(camille);
    await appelPont(camille.page, 'team.shareProject', {
      projectId,
      access: [{ memberId: members.find((m) => m.name === 'Nadia Leroy')!.id, access: { kind: 'profile', profileId: profiles.find((p) => p.name === 'Modification')!.id } }],
    });

    // 1. Camille donne son dossier au projet.
    await fiche(camille);
    await choisira(camille, dossier);
    await carte(camille).getByRole('button', { name: 'Choisir le dossier de ce projet…' }).click();
    await accepter(camille, 'Ranger le projet dans ce dossier ?', 'Ranger le projet ici');
    await expect(carte(camille)).toContainText('Dossier joignable');
    await expect(camille.page.getByTestId('project-folder-team')).toContainText('Vos collègues peuvent se servir du même dossier.');
    const [nom] = range() as [string];
    expect(range()).toHaveLength(1);

    // 2. Nadia reçoit le projet, puis retrouve ce dossier : rien n'y est recopié, et la copie chiffrée reste à Camille.
    await expect
      .poll(async () => {
        await echange(camille);
        await echange(nadia);
        return (await appelPont<{ id: string }[]>(nadia.page, 'projects.list')).length;
      }, { timeout: 60_000 })
      .toBe(1);
    await fiche(nadia);
    await expect(carte(nadia)).toContainText('Si un collègue lui a déjà donné un dossier commun');
    await choisira(nadia, dossier);
    await carte(nadia).getByRole('button', { name: 'Retrouver le dossier…' }).click();
    await expect(carte(nadia)).toContainText('Dossier joignable');
    await expect(nadia.page.getByTestId('project-folder-path')).toHaveText(dossier);
    await expect(nadia.page.getByTestId('project-folder-keeper')).toContainText('L’ordinateur d’un collègue y garde la copie chiffrée du projet.');
    expect(await phrasesARevoir(nadia.page)).toEqual([]);
    expect(range()).toEqual([nom]);
    await shot(nadia.page, 'equipe-dossier-retrouve', { hideNotifications: true });

    // 3. Nadia ouvre le fichier du dossier depuis Project OS et le modifie : une seule version de plus, la même chez les deux.
    const fichier = join(dossier, 'Documents', nom);
    await sansLogiciel(nadia);
    await documents(nadia);
    await document(nadia).click();
    await nadia.page.getByRole('button', { name: 'Ouvrir pour modifier' }).click();
    await expect.poll(() => ouverts(nadia)).toEqual([fichier]);
    writeFileSync(fichier, 'seconde rédaction, plus longue');
    for (const p of [nadia, camille]) {
      await documents(p);
      await document(p).click();
      await expect(p.page.locator('.documents-header').last()).toContainText('Version 2');
      await echange(p);
    }
    await echange(nadia);
    await expect(camille.page.getByTestId('document-apart')).toHaveCount(0);
    await expect(nadia.page.getByTestId('document-apart')).toHaveCount(0);
    expect(range()).toEqual([nom]);
    expect(readFileSync(fichier, 'utf8')).toBe('seconde rédaction, plus longue');

    // 4. Un collègue a ouvert le fichier dans son logiciel : Nadia le lit dans la liste et sur le document, puis l'avis part.
    const verrou = join(dossier, 'Documents', `.~lock.${nom}#`);
    writeFileSync(verrou, 'Camille Martin,camille,portable,24.12.2026 10:00,file:///profil;');
    await documents(nadia);
    await expect(nadia.page.getByText('Ouvert par Camille Martin')).toBeVisible({ timeout: 40_000 });
    await document(nadia).click();
    await expect(nadia.page.getByTestId('document-opened')).toContainText('Ce document est ouvert par Camille Martin.');
    expect(await phrasesARevoir(nadia.page)).toEqual([]);
    await shot(nadia.page, 'equipe-document-ouvert', { hideNotifications: true });
    rmSync(verrou);
    await expect(nadia.page.getByTestId('document-opened')).toHaveCount(0, { timeout: 40_000 });

    // 5. Nadia prend le relais de la copie chiffrée ; Camille ramène le projet chez elle, et Nadia garde son dossier entier.
    await fiche(nadia);
    await nadia.page.getByTestId('project-folder-keeper').getByRole('button', { name: 'Prendre le relais…' }).click();
    await accepter(nadia, 'Garder la copie du projet ici ?', 'Prendre le relais');
    await expect(nadia.page.getByTestId('project-folder-keeper')).toHaveCount(0);
    await fiche(camille);
    await expect(camille.page.getByTestId('project-folder-keeper')).toBeVisible();
    await carte(camille).getByRole('button', { name: 'Ramener dans l’Espace de travail' }).click();
    await accepter(camille, 'Ramener le projet dans l’Espace de travail ?', 'Ramener le projet');
    await expect(carte(camille)).toContainText('Rangé dans l’Espace de travail');
    expect(range()).toEqual([nom]);
    await fiche(nadia);
    await expect(carte(nadia)).toContainText('Dossier joignable');
    await expect(carte(nadia)).not.toContainText('introuvable');
  } finally {
    await camille.app.close();
    await nadia.app.close();
  }
});
