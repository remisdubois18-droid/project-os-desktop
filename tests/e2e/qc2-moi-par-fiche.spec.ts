/**
 * Qualité du code 2 (audit du 21/12/2026), sur l'application assemblée : « moi » est la fiche marquée dans la liste des personnes, dans « Mes
 * jours de travail » et dans le choix du responsable. Les absences déjà notées sous le nom du profil restent lisibles à leur place.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { isoToday, launch, sandbox } from './app';
import { partie, rubrique } from './helpers/espaces';

const bridgeCall = <T,>(page: Page, method: string, params?: unknown): Promise<T> =>
  page.evaluate(
    async ([m, p]) => {
      const bridge = (globalThis as unknown as { projectOs: { invoke(m: string, p: unknown): Promise<{ ok: boolean; data?: unknown; error?: { code: string; message: string } }> } }).projectOs;
      const r = await bridge.invoke(m as string, p);
      if (!r.ok) throw new Error(`${m} → ${r.error!.code} : ${r.error!.message}`);
      return r.data;
    },
    [method, params] as const,
  ) as Promise<T>;

async function creerEspace(page: Page, dossier: string): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill('Essai');
  await page.getByLabel('Dossier de l’Espace de travail').fill(dossier);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
}

test('« moi » est ma fiche : jours de travail et responsable d’un projet ; une absence déjà notée ne bouge pas', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await creerEspace(page, join(s.workspaces, 'Fiche'));

    // Une absence notée avant que la fiche soit marquée : elle porte le nom du profil.
    const profil = (await bridgeCall<{ name: string }>(page, 'profile.get')).name;
    const jour = isoToday();
    await rubrique(page, 'Mes jours de travail');
    const personne = page.getByLabel('Personne', { exact: true });
    await expect(personne.locator('option').first()).toHaveText(`${profil} (moi)`);
    const off = page.getByTestId('workdays-off');
    await off.getByRole('button', { name: 'Ajouter une ligne' }).click();
    await off.getByLabel('Jours non travaillés : début 1').fill(jour);
    await off.getByLabel('Jours non travaillés : fin 1').fill(jour);
    await page.getByRole('button', { name: 'Enregistrer les jours' }).click();
    await expect(page.getByTestId('workdays-saved')).toBeVisible();

    await bridgeCall(page, 'people.add', { name: 'Camille Fiche' });
    await rubrique(page, 'Liste des personnes');
    // « C’est moi » est dans le menu de la ligne ; une fois la fiche marquée, le geste n'y est plus.
    const gestes = page.getByRole('button', { name: 'Autres gestes pour Camille Fiche' });
    await gestes.click();
    await page.getByRole('menuitem', { name: 'C’est moi' }).click();
    await expect(page.locator('tr[data-person="Camille Fiche"]')).toHaveAttribute('data-person-me', 'oui');
    await gestes.click();
    await expect(page.getByRole('menuitem', { name: 'Tout ce qui la concerne' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'C’est moi' })).toHaveCount(0);
    await page.keyboard.press('Escape');

    await rubrique(page, 'Mes jours de travail');
    await expect(personne.locator('option')).toHaveText(['Camille Fiche (moi)', profil, 'Une autre personne…']);
    await expect(page.getByTestId('workdays-other-names')).toContainText(`« ${profil} » et y restent`);
    // Rien de noté : aucune ligne vide n'est créée, elle ferait oublier dans la charge les jours d'un ancien nom.
    await page.getByRole('button', { name: 'Enregistrer les jours' }).click();
    await expect(page.getByTestId('workdays-problem')).toContainText('rien à enregistrer');
    expect((await bridgeCall<{ people: { name: string }[] }>(page, 'workcal.get')).people.map((p) => p.name)).toEqual([profil]);
    await personne.selectOption({ label: profil });
    await expect(page.getByLabel('Jours non travaillés : début 1')).toHaveValue(jour);
    await expect(page.getByTestId('workdays-other-names')).toHaveCount(0);

    // Responsable d'un nouveau projet : la fiche en tête, le nom du profil n'est plus proposé à côté.
    await partie(page, 'Ma journée');
    await page.getByRole('button', { name: 'Créer mon premier projet' }).click();
    await page.getByRole('dialog', { name: /Nouveau projet — choisir une méthode/ }).getByRole('button', { name: 'Continuer' }).click();
    const responsable = page.getByRole('dialog', { name: /Nouveau projet — informations/ }).getByLabel('Responsable du projet');
    await expect(responsable.locator('option')).toHaveText(['—', 'Moi (Camille Fiche)', 'Ajouter une personne…']);
  } finally {
    await app.close();
  }
});

test('sans fiche marquée, « Moi » suit le nom du profil dès qu’il change', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await creerEspace(page, join(s.workspaces, 'Nom'));
    const profil = (await bridgeCall<{ name: string }>(page, 'profile.get')).name;
    await rubrique(page, 'Liste des personnes');
    await bridgeCall(page, 'people.add', { name: profil });
    const ouvrir = async () => {
      await partie(page, 'Ma journée');
      await page.getByRole('button', { name: 'Créer mon premier projet' }).click();
      await page.getByRole('dialog', { name: /Nouveau projet — choisir une méthode/ }).getByRole('button', { name: 'Continuer' }).click();
      return page.getByRole('dialog', { name: /Nouveau projet — informations/ }).getByLabel('Responsable du projet').locator('option');
    };
    await expect(await ouvrir()).toHaveText(['—', `Moi (${profil})`, 'Ajouter une personne…']);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.getByRole('button', { name: 'Modifier mon nom' }).click();
    await page.locator('#profile-name').fill('Camille Nouveau');
    await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(await ouvrir()).toHaveText(['—', 'Moi (Camille Nouveau)', profil, 'Ajouter une personne…']);
  } finally {
    await app.close();
  }
});
