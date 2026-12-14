/**
 * W4-3 (vague 4 de l’audit avant diffusion, D-222) — fenêtres, focus et notifications, par l’écran, dans l’application réelle.
 *  1. « Nouveau projet » ouvert d’emblée à l’étape « informations » (méthode déjà choisie, depuis « Méthodes ») : le champ « Nom du
 *     projet » a le focus à l’ouverture, Échap referme et le focus revient au bouton qui a ouvert la fenêtre (D-1 de W3-4).
 *  2. « Mise à jour de l’espace » (écran qui ne passe pas par la fenêtre commune, D-4 de W3-4) : ouverte au clavier depuis l’espace
 *     récent, annulée au clavier ; le focus revient au bouton de l’espace récent (et non à la page).
 *  3. À 1366 × 768, des notifications d’erreur restées affichées ne couvrent pas les boutons d’une fenêtre ouverte ensuite : le
 *     bouton « Continuer » de « Nouveau projet » reçoit le clic d’une personne (D-5 de W3-5, observation de W3-1).
 *  4. Bandeau « aucun coffre » (poste sans trousseau) dit en mots simples : ce qui se passe, ce que la personne peut faire.
 *  5. Champ qui prend le focus dans une fenêtre déjà ouverte (« Renommer » une case d’une liste à cocher, `autoFocus`) : Échap rend
 *     le focus au bouton « Renommer », puis Échap referme la fenêtre et rend le focus au bouton qui l’a ouverte (D-1 de W3-4).
 * Dit : les notifications d’erreur sont posées dans le conteneur réel des notifications avec les classes réelles (le produit n’offre
 * pas de geste d’écran qui en produise trois à volonté) ; ni Windows ni une personne devant l’écran.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ensureTestVault, launch, sandbox } from './app';
import { openWorkspaceDbWithPassword } from '../helpers/backend';
import { controlerEcran } from './helpers/w3-4-controles';
import { ongletProjet } from './helpers/onglets-projet';

async function creerEspace(page: Page, dossier: string, nom: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(nom);
  await page.getByLabel('Dossier de l’espace').fill(dossier);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
}

test('« Nouveau projet » depuis une méthode : le champ du nom a le focus, Échap rend le focus au bouton « Utiliser »', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await creerEspace(page, join(s.workspaces, 'Fenêtres'), 'Fenêtres');
    await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Méthodes', exact: true }).click();
    const utiliser = page.locator('[data-gallery-focus^="use:"]').first();
    await utiliser.focus();
    const jeton = await utiliser.getAttribute('data-gallery-focus');
    await page.keyboard.press('Enter');
    const fenetre = page.getByRole('dialog');
    await expect(fenetre.getByLabel('Nom du projet')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(fenetre).toBeHidden();
    await expect(page.locator(`[data-gallery-focus="${jeton}"]`)).toBeFocused();
  } finally {
    await app.close();
  }
});

test('« Mise à jour de l’espace » : le focus entre dans la fenêtre, puis revient au bouton de l’espace récent quand elle est annulée', async () => {
  // D-226 : l'espace récent n'est proposé à la relance que si le dernier espace n'a pas pu être rouvert — ici parce que le
  // coffre applicatif est verrouillé (poste sans trousseau du système, précondition explicite). Avec un trousseau (tout poste
  // Windows : DPAPI), l'application rouvre l'espace d'elle-même et la liste n'apparaît pas. Aiguillage ignoré en empaqueté (CH-88).
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'aiguillage PROJECT_OS_NO_KEYRING ignoré en empaqueté (CH-88)');
  test.setTimeout(300_000);
  const s = sandbox();
  const dir = join(s.workspaces, 'Ancien espace');
  let { app, page } = await launch(s, { noKeyring: true });
  await creerEspace(page, dir, 'Ancien espace');
  await ensureTestVault(page);
  await app.close();
  // Espace « d’une version antérieure » : même décor que opening-progress.spec.ts (migration livrée retirée, nombreux petits fichiers).
  // Base chiffrée (D-315) : ouverte avec le mot de passe de l'espace.
  const db = openWorkspaceDbWithPassword(dir, 'essai-chiffrement');
  db.exec(`DROP TABLE resources_capacities; DELETE FROM _migrations WHERE id = 'resources.0002_capacities';`);
  db.close();
  const pieces = join(dir, 'files', 'pieces');
  mkdirSync(pieces, { recursive: true });
  const contenu = Buffer.alloc(1024, 'x');
  for (let i = 0; i < 30_000; i++) writeFileSync(join(pieces, `piece-${i}.txt`), contenu);

  ({ app, page } = await launch(s, { noKeyring: true }));
  try {
    await ensureTestVault(page);
    const recent = page.locator('.recent-open', { hasText: 'Ancien espace' });
    await recent.focus();
    await page.keyboard.press('Enter');
    const fenetre = page.getByRole('dialog', { name: 'Mise à jour de l’espace' });
    await expect(fenetre).toBeVisible();
    // Le focus est dans la fenêtre, et rien ne la couvre : la commande « Annuler l’ouverture » reçoit le clic d’une personne.
    const annuler = fenetre.getByRole('button', { name: 'Annuler l’ouverture' });
    await expect(annuler).toBeVisible();
    const dessus = await annuler.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const g = globalThis as unknown as { document: { elementFromPoint(x: number, y: number): { closest(s: string): unknown } | null } };
      return g.document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('button') === el;
    });
    expect(dessus, 'rien ne couvre « Annuler l’ouverture »').toBe(true);
    await annuler.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-opening]')).toHaveCount(0);
    await expect(recent).toBeFocused();
  } finally {
    await app.close();
  }
});

test('notifications d’erreur restées affichées : elles ne couvrent pas les boutons d’une fenêtre ouverte ensuite (1366 × 768)', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.setViewportSize({ width: 1366, height: 768 });
    await creerEspace(page, join(s.workspaces, 'Notifications'), 'Notifications');
    // Trois erreurs affichées (le maximum), avec des lignes de détail, comme après trois échecs de suite.
    await page.evaluate(() => {
      const g = globalThis as unknown as { document: any };
      const zone = g.document.querySelector('.toasts');
      for (let i = 1; i <= 3; i++) {
        const t = g.document.createElement('div');
        t.className = 'toast toast-error';
        t.setAttribute('role', 'alert');
        t.innerHTML = `<strong>Action impossible ${i}</strong><ul><li>Ce geste n’a pas pu aboutir ; rien n’a été modifié.</li><li>Réessayez dans un instant.</li></ul>`;
        zone.appendChild(t);
      }
    });
    await expect(page.getByRole('alert').filter({ hasText: 'Action impossible 3' })).toBeVisible();
    await page.getByRole('button', { name: 'Nouveau projet' }).click();
    const fenetre = page.getByRole('dialog', { name: /Nouveau projet/ });
    await expect(fenetre).toBeVisible();
    const continuer = fenetre.getByRole('button', { name: 'Continuer' });
    await continuer.scrollIntoViewIfNeeded();
    const recu = await continuer.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const g = globalThis as unknown as { document: { elementFromPoint(x: number, y: number): { closest(s: string): unknown } | null } };
      return g.document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('button') === el;
    });
    expect(recu, 'rien ne couvre « Continuer »').toBe(true);
  } finally {
    await app.close();
  }
});

test('bandeau « aucun coffre » : écrit pour une personne non informaticienne, rien de l’information perdu', async () => {
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'aiguillage PROJECT_OS_NO_KEYRING ignoré en empaqueté (CH-88)');
  const s = sandbox();
  const { app, page } = await launch(s, { noKeyring: true });
  try {
    const bandeau = page.locator('.vault-banner');
    await expect(bandeau).toBeVisible();
    await expect(bandeau).toContainText('Aucun coffre n’est prêt sur ce poste.');
    await expect(bandeau).toContainText('Le coffre est l’endroit chiffré où ce logiciel range vos mots de passe et vos accès aux services ; sans lui, il ne peut pas les garder.');
    // Ce que la personne peut faire : créer un coffre à mot de passe, rouvrir un fichier de coffre existant, ou continuer sans (choix noté).
    await expect(bandeau).toContainText('Vous pouvez créer un coffre protégé par un mot de passe, rouvrir un coffre déjà créé (fichier dont le nom se termine par « .posvault »), ou continuer sans coffre : vos mots de passe seront alors gardés sans chiffrement, et ce choix est noté dans le journal.');
    const texte = await bandeau.innerText();
    expect(texte).not.toMatch(/applicatif|chiffré en service|secrets du poste/);
    await expect(bandeau.getByRole('button', { name: 'Coffre des secrets…' })).toBeVisible();
    await controlerEcran(page, 'bandeau du coffre');
  } finally {
    await app.close();
  }
});

test('champ qui prend le focus dans une fenêtre déjà ouverte : Échap rend le focus au bouton, puis referme la fenêtre sur son déclencheur', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await creerEspace(page, join(s.workspaces, 'Cases'), 'Cases');
    await page.getByRole('button', { name: 'Nouveau projet' }).click();
    await page.getByRole('radio', { name: /Méthode simple/ }).check();
    await page.getByRole('button', { name: 'Continuer' }).click();
    await page.getByLabel('Nom du projet').fill('Projet à cases');
    await page.getByRole('button', { name: 'Créer le projet' }).click();
    const fenetre = page.getByRole('dialog');
    await page.getByRole('button', { name: '+ Action' }).click();
    await fenetre.getByLabel('Titre').fill('Préparer la recette');
    await fenetre.getByRole('button', { name: 'Créer' }).click();
    await expect(fenetre).toBeHidden();
    await ongletProjet(page, 'Actions');
    const ouvrir = page.getByRole('button', { name: 'Préparer la recette' });
    await ouvrir.focus();
    await page.keyboard.press('Enter');
    const cases = fenetre.getByTestId('checklist-block');
    await cases.getByLabel('Nouvelle case').fill('Écrire le scénario');
    await cases.getByRole('button', { name: 'Ajouter', exact: true }).click();
    const renommer = cases.getByRole('button', { name: /^Renommer la case « Écrire le scénario »/ });
    await renommer.focus();
    await page.keyboard.press('Enter');
    // Le champ prend le focus à son apparition (autoFocus), dans la fenêtre déjà ouverte.
    await expect(cases.getByLabel('Texte de la case')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(renommer).toBeFocused();
    await expect(fenetre).toBeVisible(); // ce premier Échap ne referme pas la fenêtre
    await page.keyboard.press('Escape');
    await expect(fenetre).toBeHidden();
    await expect(ouvrir).toBeFocused();
  } finally {
    await app.close();
  }
});

test('une notification émise pendant qu’une fenêtre est ouverte reste au-dessus de la fenêtre, et laisse passer le clic (revue g48, fenetres-1)', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.setViewportSize({ width: 1366, height: 768 });
    await creerEspace(page, join(s.workspaces, 'Notifications dessus'), 'Notifications dessus');
    await page.getByRole('button', { name: 'Nouveau projet' }).click();
    const fenetre = page.getByRole('dialog', { name: /Nouveau projet/ });
    await expect(fenetre).toBeVisible();
    // Notification émise alors que la fenêtre est déjà ouverte.
    await page.evaluate(() => {
      const g = globalThis as unknown as { document: any };
      const t = g.document.createElement('div');
      t.className = 'toast toast-error';
      t.setAttribute('role', 'alert');
      t.textContent = 'Action impossible pendant la fenêtre';
      g.document.querySelector('.toasts').appendChild(t);
    });
    await expect(page.getByRole('alert').filter({ hasText: 'Action impossible pendant la fenêtre' })).toBeVisible();
    const niveaux = await page.evaluate(() => {
      const g = globalThis as unknown as { document: any; getComputedStyle(el: unknown): { zIndex: string } };
      const z = (sel: string) => Math.max(0, ...[...g.document.querySelectorAll(sel)].map((el: unknown) => Number(g.getComputedStyle(el).zIndex) || 0));
      return { notifications: z('.toasts'), fenetres: z('.modal-backdrop') };
    });
    expect(niveaux.notifications, 'la notification est au-dessus du fond de la fenêtre').toBeGreaterThan(niveaux.fenetres);
    // Et le bouton de la fenêtre reste atteignable par le clic même si la notification le recouvre.
    const continuer = fenetre.getByRole('button', { name: 'Continuer' });
    const recu = await continuer.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const g = globalThis as unknown as { document: { elementFromPoint(x: number, y: number): { closest(s: string): unknown } | null } };
      return g.document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('button') === el;
    });
    expect(recu, 'rien n’empêche de cliquer « Continuer »').toBe(true);
  } finally {
    await app.close();
  }
});

test('un clic sur une notification affichée au-dessus d’une fenêtre ne ferme pas la fenêtre (revue de la clôture D-224)', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.setViewportSize({ width: 1366, height: 768 });
    await creerEspace(page, join(s.workspaces, 'Clic sur notification'), 'Clic sur notification');
    await page.getByRole('button', { name: 'Nouveau projet' }).click();
    const fenetre = page.getByRole('dialog', { name: /Nouveau projet/ });
    await expect(fenetre).toBeVisible();
    await page.evaluate(() => {
      const g = globalThis as unknown as { document: any };
      const t = g.document.createElement('div');
      t.className = 'toast toast-error';
      t.setAttribute('role', 'alert');
      t.textContent = 'Notification à lire pendant la fenêtre';
      g.document.querySelector('.toasts').appendChild(t);
    });
    const notif = page.getByRole('alert').filter({ hasText: 'Notification à lire pendant la fenêtre' });
    await expect(notif).toBeVisible();
    // La personne clique sur la notification pour la lire : la fenêtre ouverte (et sa saisie) reste là.
    const r = (await notif.boundingBox())!;
    await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
    await expect(fenetre).toBeVisible();
  } finally {
    await app.close();
  }
});
