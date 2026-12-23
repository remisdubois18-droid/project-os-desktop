/**
 * SCR-E4 (UC-30, D-42) — « Écran public » de la séance dans l'application assemblée : le bouton « Projeter » ouvre
 * une seconde fenêtre (sans droit d'appel : préload public, page distincte), « Suivant » change le titre public,
 * écran noir (bouton et touche), puis la projection s'arrête dans chaque cas prévu : bouton, fermeture de la fenêtre
 * principale, changement d'étape, fermeture de l'espace. Jamais de notes ni de point suivant à l'écran public.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';


/** Espace + projet + réunion R-1 avec deux points, étape « Tenue » ouverte. */
async function tenue(page: Page, workspaces: string) {
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace public');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(workspaces, 'Espace public'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Refonte intranet/ })).toBeVisible();
  const dialog = page.getByRole('dialog');
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await dialog.getByLabel('Objet').fill('Comité de suivi');
  await expect(dialog.getByLabel('Date de la réunion')).toHaveValue(isoToday());
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  await expect(dialog).toBeHidden();
  const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await expect(r1).toBeVisible();
  for (const point of ['Hébergement', 'Planning de déploiement']) {
    await r1.getByLabel('Nouveau point').fill(point);
    await r1.getByRole('button', { name: 'Ajouter le point' }).click();
  }
  await expect(r1.locator('.meetings-agenda li')).toHaveCount(2);
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  await expect(r1.locator('[data-console-current]')).toHaveText('Hébergement');
  return r1;
}

/** Projette et rend la seconde fenêtre (événement `window` de Playwright). */
async function project(app: ElectronApplication, r1: ReturnType<Page['locator']>): Promise<Page> {
  const opened = app.waitForEvent('window');
  await r1.locator('[data-public-start]').click();
  const pub = await opened;
  await pub.waitForLoadState('domcontentloaded');
  return pub;
}

{
  test('écran public : ouverture, titre, noir, fermetures', async () => {
    const s = sandbox();
    const { app, page } = await launch(s);
    const r1 = await tenue(page, s.workspaces);
    // Une note : elle ne doit jamais atteindre l'écran public.
    await r1.locator('li.meetings-point').nth(0).getByRole('textbox').fill('NOTE-CONFIDENTIELLE-ZZZ');

    const pub = await project(app, r1);
    expect(app.windows()).toHaveLength(2);
    // La fenêtre publique n'a aucun droit d'appel : ni pont, ni appel, seule `onState` existe.
    expect(await pub.evaluate(() => { const w = globalThis as unknown as { projectOs?: unknown; require?: unknown; publicScreen: object }; return { pont: typeof w.projectOs, require: typeof w.require, cles: Object.keys(w.publicScreen) }; })).toEqual({ pont: 'undefined', require: 'undefined', cles: ['onState'] });
    await expect(pub.locator('#titre')).toHaveText('Hébergement');
    await expect(pub.locator('#public')).toHaveAttribute('data-noir', 'false');
    // Chronomètre : démarré depuis la console, calculé par la fenêtre publique.
    await expect(pub.locator('#temps')).toHaveText('0:00');
    await r1.getByRole('button', { name: 'Démarrer', exact: true }).click();
    await expect(pub.locator('#temps')).toHaveText(/^0:0[1-9]$/, { timeout: 5000 });
    await shot(page, 'scr-e4-console');
    await shot(pub, 'scr-e4-ecran-public');

    // Suivant dans la console change le titre public ; ni notes ni point suivant dans la page publique.
    await r1.getByRole('button', { name: 'Suivant', exact: true }).click();
    await expect(pub.locator('#titre')).toHaveText('Planning de déploiement');
    const texte = await pub.locator('body').innerText();
    expect(texte).not.toContain('NOTE-CONFIDENTIELLE-ZZZ');
    expect(texte).not.toContain('Hébergement');
    await r1.getByRole('button', { name: 'Précédent', exact: true }).click();
    await expect(pub.locator('#titre')).toHaveText('Hébergement');

    // Écran noir : bouton de la console, puis touche Espace dans la fenêtre publique, puis Échap.
    const noir = r1.locator('[data-public-black]');
    await noir.click();
    await expect(pub.locator('#public')).toHaveAttribute('data-noir', 'true');
    await expect(pub.locator('#titre')).toBeHidden();
    await shot(pub, 'scr-e4-ecran-noir');
    await pub.bringToFront();
    // Touches envoyées au niveau du contenu web (le clavier de Playwright passe par le protocole de débogage, sans le crochet `before-input-event`).
    const touche = (keyCode: string) =>
      app.evaluate(({ BrowserWindow }, k) => {
        const wc = BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Écran public')!.webContents;
        wc.sendInputEvent({ type: 'keyDown', keyCode: k });
        wc.sendInputEvent({ type: 'keyUp', keyCode: k });
      }, keyCode);
    await touche('Space');
    await expect(pub.locator('#public')).toHaveAttribute('data-noir', 'false');
    await expect(noir).toHaveAttribute('aria-pressed', 'false');
    await touche('Escape');
    await expect(pub.locator('#public')).toHaveAttribute('data-noir', 'true');
    await expect(noir).toHaveAttribute('aria-pressed', 'true');
    await noir.click();
    await expect(pub.locator('#public')).toHaveAttribute('data-noir', 'false');

    // Rien ne bouge sans le principal : navigation et ouverture de fenêtre refusées.
    await pub.evaluate(() => { const w = globalThis as unknown as { location: { href: string }; open(u: string): void }; w.location.href = 'https://example.org/'; w.open('https://example.org/'); });
    await pub.waitForTimeout(300); // attente voulue : vérification négative : navigation et fenêtre refusées
    expect(pub.url()).toMatch(/public\.html$/);
    expect(app.windows()).toHaveLength(2);

    // Fermeture 1 : bouton « Arrêter la projection ».
    const closed1 = pub.waitForEvent('close');
    await r1.locator('[data-public-stop]').click();
    await closed1;
    await expect(r1.locator('[data-public-start]')).toBeVisible();
    expect(app.windows()).toHaveLength(1);

    // Fermeture 2 : changement d'étape (la console se démonte). Le nouveau « Projeter » rouvre la fenêtre avec le dernier état.
    const pub2 = await project(app, r1);
    await expect(pub2.locator('#titre')).toHaveText('Hébergement');
    const closed2 = pub2.waitForEvent('close');
    await r1.getByRole('tab', { name: 'Préparation' }).click();
    await closed2;
    expect(app.windows()).toHaveLength(1);

    // Fermeture 3 : fermeture de l'espace.
    await r1.getByRole('tab', { name: 'Tenue' }).click();
    const pub3 = await project(app, r1);
    const closed3 = pub3.waitForEvent('close');
    await page.evaluate(() => (globalThis as unknown as { projectOs: { invoke(m: string): Promise<unknown> } }).projectOs.invoke('workspace.close'));
    await closed3;
    expect(app.windows()).toHaveLength(1);

    await app.close();
  });
}

test('écran public : fermer la fenêtre principale ferme aussi la publique, fermer la publique laisse la console', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  const r1 = await tenue(page, s.workspaces);
  const pub = await project(app, r1);
  // Fermée à la main (Alt+F4) : la console le sait.
  const closedByHand = pub.waitForEvent('close');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Écran public')?.close());
  await closedByHand;
  await expect(r1.locator('[data-public-start]')).toBeVisible();
  // Rouverte, puis la fenêtre principale se ferme : l'application ne reste pas vivante avec un écran public seul.
  const pub2 = await project(app, r1);
  const processClosed = app.waitForEvent('close');
  const closed = pub2.waitForEvent('close');
  await page.close();
  await closed;
  await processClosed;
});
