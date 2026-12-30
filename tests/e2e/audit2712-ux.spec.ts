/**
 * Audit du 27/12/2026, thème UX (D-640 à D-644), dans l'application assemblée : premier écran, création, geste trouvé hors d'un
 * projet, participants invités en planifiant, présences d'un clic, rappels de la personne, noms et menu du projet.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, partie, rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}
const jour = (ecart: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + ecart);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

test('audit du 27/12, UX : trouver, créer, inviter, être prévenu', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Parcours');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Parcours'));
    await page.getByLabel('Votre nom').fill('Claire');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Parcours');

    // D-644 : premier écran, code d'équipe ; page vide, création sur place, responsable proposé.
    await page.getByRole('button', { name: 'J’ai reçu un code d’équipe…' }).click();
    await expect(page.getByRole('button', { name: 'J’ai reçu un code…' })).toBeVisible();
    await rubrique(page, 'Toutes les tâches');
    await page.getByRole('button', { name: 'Créer un projet' }).click();
    const wizard = page.getByRole('dialog');
    await wizard.getByRole('button', { name: 'Continuer' }).click();
    await expect(wizard.getByLabel(/^(Chef de projet|Responsable)/).first()).toHaveValue('Claire');
    await page.keyboard.press('Escape');
    await expect(wizard).toHaveCount(0); // une proposition n'est pas une saisie à protéger

    // Jusqu'au bout, avec des éléments de départ : le projet existe déjà à la dernière étape, l'assistant reste ouvert.
    await page.getByRole('button', { name: 'Créer un projet' }).click();
    await wizard.getByTestId('wizard-methods').locator('> summary').click();
    await wizard.getByTestId('wizard-library').locator('summary').click();
    await wizard.getByRole('radio', { name: /Scrum\s: itérations courtes/ }).check();
    await wizard.getByRole('button', { name: 'Continuer' }).click();
    await wizard.getByLabel('Nom du projet').fill('Itérations');
    await wizard.getByRole('button', { name: 'Créer le projet' }).click();
    await expect(wizard.getByRole('list', { name: 'Éléments de départ' })).toBeVisible();
    // La page derrière s'est relue (elle n'est plus vide) : l'assistant doit rester.
    await expect(page.getByText('Vous n’avez pas de projet actif.')).toHaveCount(0);
    await wizard.getByRole('button', { name: 'Passer cette étape' }).click();
    await expect(page.locator('.project-menu-name')).toHaveText('Itérations');

    const { id } = await api<{ id: string }>(page, 'projects.create', { name: 'Portail', code: 'POR', methodKey: 'builtin.simple' });
    await api(page, 'items.create', { projectId: id, typeKey: 'action', title: 'À moi', fields: { echeance: jour(-14), responsable: 'Claire' } });
    await api(page, 'items.create', { projectId: id, typeKey: 'action', title: 'À Paul', fields: { echeance: jour(-14), responsable: 'Paul' } });

    await ouvrirProjet(page, 'Portail');
    await expect(page.locator('.project-menu-name')).toHaveText('Portail');

    // D-643 : le nombre ne compte que ce qui est à son nom ; le reste se déplie.
    await rubrique(page, 'Mon travail');
    await page.locator('.reminders-button').click();
    const panel = page.locator('.reminders-panel');
    await expect(panel).toContainText('Le nombre 1 du bouton additionne : 1 en retard. Il ne compte que ce qui vous concerne.');
    const others = panel.getByTestId('reminders-others');
    await expect(others.getByText('À Paul')).toBeHidden();
    await others.locator('summary').click();
    await expect(others.getByText('À Paul')).toBeVisible();
    await page.keyboard.press('Escape');

    // D-640 : hors d'un projet, le geste est trouvé et ouvre la bonne page.
    await page.keyboard.press('Control+k');
    await page.getByRole('dialog').getByRole('combobox').first().fill('ajouter un risque');
    const geste = page.getByRole('dialog').getByText('Projet « Portail »', { exact: false }).first();
    await expect(geste).toBeVisible();
    await geste.click();
    await expect(page.getByRole('heading', { name: 'RAID' }).first()).toBeVisible();

    // D-644 : noms des rubriques ; « Éléments supprimés » une seule fois ; le nom du projet reste en vue.
    const menu = page.getByRole('navigation', { name: 'Menu du projet' });
    await ongletProjet(page, 'Fiche projet');
    await expect(menu.getByRole('button', { name: 'Éléments supprimés' })).toHaveCount(1);
    await ongletProjet(page, 'RAID');
    await menu.getByTestId('project-menu-trash').focus();
    await page.keyboard.press('Enter');
    await expect(menu.locator('[data-tab="tab:trash"]')).toBeFocused();
    await expect(page.locator('.project-menu-name')).toBeInViewport();

    // D-642 : invités dès la planification, présences d'un clic.
    await ongletProjet(page, 'Réunions');
    await page.getByRole('button', { name: 'Planifier une réunion' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Objet').fill('Point du jour');
    const picker = dialog.locator('[data-person-picker]');
    await picker.selectOption('Claire');
    await picker.selectOption({ label: 'Ajouter une personne…' });
    await dialog.getByLabel('Nom de la nouvelle personne').fill('Paul');
    await dialog.getByRole('button', { name: 'Ajouter à la liste' }).click();
    await dialog.getByRole('button', { name: 'Planifier', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await page.getByRole('button', { name: 'Tous présents' }).click();
    await expect(page.getByRole('button', { name: 'Tous présents' })).toHaveCount(0);
    const [meeting] = await api<{ item: { id: string } }[]>(page, 'meetings.list', { projectId: id });
    const detail = await api<{ participants: { name: string; attendance: string }[] }>(page, 'meetings.get', { meetingId: meeting!.item.id });
    expect(detail.participants.map((p) => [p.name, p.attendance])).toEqual([['Claire', 'present'], ['Paul', 'present']]);

    // D-640 : « Ma journée » mène à « Mon travail », même après « Réunions ».
    await rubrique(page, 'Réunions');
    await ouvrirProjet(page, 'Portail');
    await partie(page, 'Ma journée');
    await expect(page.getByRole('heading', { name: 'Mon travail', level: 1 })).toBeVisible();
  } finally {
    await app.close();
  }
});
