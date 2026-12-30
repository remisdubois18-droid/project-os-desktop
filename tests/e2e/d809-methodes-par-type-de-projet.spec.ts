/**
 * D-809 et D-810 (ajout 9 de la revue par type de projet), dans l'application assemblée : chaque type de projet se choisit
 * dès l'ouverture de « Nouveau projet » (D-990), sa méthode est ajoutée à l'Espace de travail en continuant, crée le projet avec ses éléments de
 * départ, et chacune de ses rubriques s'ouvre.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { launch, sandbox, shot } from './app';
import { nouveauProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

const METHODES = [
  { key: 'pret.achat_materiel', type: /^Achat de matériel/, nom: 'Achat de matériel', projet: 'Écrans pour les bureaux', rubriques: ['Marchés et achats', 'Suites du projet', 'Enseignements'] },
  { key: 'pret.deploiement', type: /^Déploiement/, nom: 'Déploiement sur plusieurs sites', projet: 'Nouveau téléphone partout', rubriques: ['Déploiement', 'Marchés et achats', 'Formations', 'Déroulés'] },
  { key: 'pret.travaux', type: /^Travaux/, nom: 'Travaux et aménagement', projet: 'Accueil rénové', rubriques: ['Réserves et visites', 'Journal de chantier', 'Exigences et preuves', 'Marchés et achats', 'Suivi des changements'] },
  { key: 'pret.evenement', type: /^Événement/, nom: 'Événement', projet: 'Journée portes ouvertes', rubriques: ['Invités et programme', 'Argent à recevoir', 'Déroulés', 'Matériel et salles', 'Parties prenantes'] },
  { key: 'pret.accompagnement', type: /^Nouvel outil/, nom: 'Accompagnement d’un changement', projet: 'Nouvel outil de congés', rubriques: ['Déploiement', 'Formations', 'Parties prenantes', 'Suites du projet'] },
] as const;

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('chaque méthode par type de projet crée un projet dont toutes les rubriques s’ouvrent', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Metiers');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Metiers'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Metiers');
    const dialog = page.getByRole('dialog');

    for (const [i, m] of METHODES.entries()) {
      await rubrique(page, 'Projets');
      await nouveauProjet(page, { methodes: false });
      const types = dialog.getByTestId('wizard-types');
      await expect(types.getByRole('radio')).toHaveCount(8);
      await expect(dialog.getByTestId('wizard-library').locator('summary').first()).toHaveText('Plus de méthodes prêtes à l’emploi (10)');
      // D-990 : le type suffit, la méthode s'en déduit et se lit dessous.
      await types.getByRole('radio', { name: m.type }).check();
      await expect(dialog.getByTestId('wizard-method-used')).toContainText(`Méthode utilisée : ${m.nom}`);
      if (i === 0) await shot(page, 'd809-nouveau-projet');
      await dialog.getByRole('button', { name: 'Continuer' }).click();
      await expect(dialog).toContainText(`Méthode : ${m.nom}.`);
      await dialog.getByLabel('Nom du projet').fill(m.projet);
      await dialog.getByRole('button', { name: 'Créer le projet' }).click();
      const ajouter = dialog.getByRole('button', { name: /^Créer (les|l’)/ });
      await expect(ajouter).toBeVisible();
      if (i === 0) await shot(page, 'd809-elements-de-depart');
      // Une réunion demande sa date, comme dans toutes les méthodes prêtes à l'emploi.
      for (const date of await dialog.getByRole('textbox', { name: /^Date — / }).all()) await date.fill('2027-01-18');
      await ajouter.click();
      await expect(page.getByRole('heading', { level: 1, name: m.projet })).toBeVisible();
      await expect(dialog).toBeHidden();

      const id = (await api<{ id: string; name: string; methodKey: string }[]>(page, 'projects.list', {})).find((p) => p.name === m.projet && p.methodKey === m.key)!.id;
      const items = await api<{ title: string }[]>(page, 'items.list', { projectId: id });
      const depart = (METHOD_LIBRARY.find((e) => e.definition.key === m.key)!.definition.modules!.starter as { items: { title: string; checked?: boolean }[] }).items.filter((d) => d.checked !== false);
      expect(depart.length, m.nom).toBeGreaterThanOrEqual(3);
      expect(items.map((x) => x.title), m.nom).toEqual(expect.arrayContaining(depart.map((d) => d.title)));

      for (const nom of m.rubriques) {
        await ongletProjet(page, nom, { exact: true });
        await expect(page.locator('main [role="alert"]'), `${m.nom} — ${nom}`).toHaveCount(0);
        await shot(page, `d809-${m.key.slice(5)}-${nom.toLowerCase().normalize('NFD').replace(/[^a-z]+/g, '-')}`);
      }
      await ongletProjet(page, 'Tableau de bord');
      await shot(page, `d809-${m.key.slice(5)}-tableau-de-bord`);
    }
    await rubrique(page, 'Projets');
    await nouveauProjet(page, { methodes: false });
    // Les méthodes sont dans l'Espace de travail : leurs types restent proposés.
    await expect(dialog.getByTestId('wizard-types').getByRole('radio')).toHaveCount(8);
  } finally {
    await app.close();
  }
});
