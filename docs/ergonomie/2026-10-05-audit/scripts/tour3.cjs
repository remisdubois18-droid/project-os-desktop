// Partie 3 : parcours métier complet d'un chef de projet, avec comptage des clics.
const { launch, shot, step, log } = require('./lib.cjs');

(async () => {
  const { app, page } = await launch([1280, 800]);
  const dialog = page.getByRole('dialog');
  page.on('dialog', async (d) => {
    log('DIALOGUE_NATIF', d.type(), d.message());
    await d.dismiss();
  });
  await page.locator('.sidebar-ws-name').waitFor();
  const counters = {};
  let current = null;
  const begin = (name) => {
    current = name;
    counters[name] = 0;
  };
  const click = async (loc) => {
    if (current) counters[current]++;
    await loc.click();
  };

  // T1 : créer un projet depuis l'écran Projets.
  await step('T1 créer un projet', async () => {
    await page.locator('.sidebar .nav-item', { hasText: 'Projets' }).first().click();
    begin('T1 créer un projet (méthode simple, nom seul)');
    await click(page.getByRole('button', { name: 'Nouveau projet' }).first());
    await click(dialog.getByRole('radio', { name: /Méthode simple/ }));
    await click(dialog.getByRole('button', { name: 'Continuer' }));
    await dialog.getByLabel('Nom du projet').fill('Déploiement de la téléphonie IP');
    await click(dialog.getByRole('button', { name: 'Créer le projet' }));
    await page.getByRole('heading', { level: 1, name: /Déploiement de la téléphonie IP/ }).waitFor();
    current = null;
  });

  // T2 : trois actions avec échéance (une déjà dépassée).
  const actions = [
    ['Inventorier les postes téléphoniques', 'Alex Durand', '2026-09-25'],
    ['Choisir l’opérateur', 'Camille Martin', '2026-10-15'],
    ['Former les agents d’accueil', 'Sam Leroy', '2026-11-30'],
  ];
  for (const [i, [title, who, due]] of actions.entries()) {
    await step(`T2 action ${i + 1}`, async () => {
      begin(`T2 créer une action (titre, responsable, échéance) n°${i + 1}`);
      await click(page.getByRole('button', { name: '+ Action' }));
      await dialog.getByLabel('Titre').fill(title);
      await click(dialog.getByLabel('Responsable', { exact: true }));
      await dialog.getByLabel('Responsable', { exact: true }).fill(who);
      await click(dialog.getByLabel('Échéance'));
      await dialog.getByLabel('Échéance').fill(due);
      await click(dialog.getByRole('button', { name: 'Créer' }));
      await dialog.waitFor({ state: 'hidden' });
      current = null;
    });
  }
  await step('liste 3 actions', async () => {
    await page.getByRole('tab', { name: 'Actions', exact: true }).click();
    await shot(page, '61-parcours-trois-actions-liste', { hideToasts: true });
    await page.getByRole('tab', { name: 'Kanban', exact: true }).click();
    await shot(page, '62-parcours-kanban', { hideToasts: true });
    await page.getByRole('tab', { name: 'Planning', exact: true }).click();
    await shot(page, '63-parcours-planning', { hideToasts: true });
    await page.getByRole('tab', { name: 'Calendrier', exact: true }).click();
    await shot(page, '64-parcours-calendrier', { hideToasts: true });
  });

  // T4 : planifier une réunion.
  await step('T4 planifier réunion', async () => {
    begin('T4 planifier une réunion (depuis l’écran du projet)');
    await click(page.getByRole('tab', { name: 'Réunions', exact: true }));
    await click(page.getByRole('button', { name: 'Planifier une réunion' }));
    await shot(page, '65-parcours-planifier-reunion-formulaire');
    await dialog.getByLabel('Objet').fill('Comité de pilotage n° 1');
    await click(dialog.getByRole('button', { name: 'Planifier' }));
    await dialog.waitFor({ state: 'hidden' });
    current = null;
    await shot(page, '66-parcours-reunion-preparation', { hideToasts: true });
  });

  const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await step('ordre du jour', async () => {
    const add = r1.getByRole('button', { name: /Ajouter A-1 à l’ordre du jour/ });
    if (await add.count()) await add.first().click();
    await r1.getByLabel('Nouveau point').fill('Calendrier de bascule');
    await r1.getByRole('button', { name: 'Ajouter le point' }).click();
    await shot(page, '67-parcours-ordre-du-jour', { hideToasts: true });
    const h = await page.evaluate(() => document.querySelector('.content').scrollHeight);
    log('hauteur écran réunion', h);
  });

  await step('tenue', async () => {
    begin('T5 tenir la réunion (2 participants, 1 note)');
    await click(r1.getByRole('tab', { name: 'Tenue' }));
    await r1.getByLabel('Nom du participant').fill('Alex Durand');
    await click(r1.getByRole('button', { name: 'Ajouter le participant' }));
    await r1.getByLabel('Nom du participant').fill('Sam Leroy');
    await click(r1.getByRole('button', { name: 'Ajouter le participant' }));
    const p1 = r1.locator('li.meetings-point').nth(0);
    await click(p1.getByRole('textbox'));
    await p1.getByRole('textbox').fill('Inventaire en retard : 40 postes restent à recenser.');
    await click(p1.getByRole('button', { name: 'Enregistrer les notes' }));
    current = null;
    await shot(page, '68-parcours-tenue-reunion', { hideToasts: true });
  });

  await step('compte rendu', async () => {
    begin('T6 publier le compte rendu');
    await click(r1.getByRole('tab', { name: 'Compte rendu' }));
    await shot(page, '69-parcours-compte-rendu-vide', { hideToasts: true });
    await click(r1.getByRole('button', { name: 'Générer le brouillon' }));
    await shot(page, '70-parcours-compte-rendu-brouillon', { hideToasts: true });
    await click(r1.getByRole('button', { name: /Publier la version 1/ }));
    current = null;
    await page.waitForTimeout(500);
    await shot(page, '71-parcours-compte-rendu-publie');
    await shot(page, '71b-parcours-compte-rendu-publie-sans-notif', { hideToasts: true });
  });

  await step('tableau de bord', async () => {
    await page.getByRole('tab', { name: 'Tableau de bord', exact: true }).click();
    await shot(page, '72-parcours-tableau-de-bord', { hideToasts: true });
  });

  // T3 : retrouver une action en retard en partant de la liste des projets.
  await step('T3 retrouver action en retard', async () => {
    await page.locator('.sidebar .nav-item', { hasText: 'Projets' }).first().click();
    begin('T3 retrouver une action en retard (depuis l’écran Projets)');
    await click(page.locator('.project-card', { hasText: 'Déploiement de la téléphonie IP' }));
    const late = page.locator('.cockpit-card', { hasText: 'En retard' });
    await shot(page, '73-parcours-retard-visible-tableau-de-bord', { hideToasts: true });
    const link = late.getByRole('button').first();
    if (await link.count()) {
      await click(link);
      await page.waitForTimeout(400);
      await shot(page, '74-parcours-retard-ouvert', { hideToasts: true });
    }
    current = null;
  });

  await step('portefeuille', async () => {
    await page.keyboard.press('Escape');
    await page.locator('.sidebar .nav-item', { hasText: 'Portefeuille' }).first().click();
    await page.waitForTimeout(600);
    await shot(page, '75-parcours-portefeuille', { hideToasts: true });
    await page.evaluate(() => {
      const t = document.querySelector('.content table');
      t && t.scrollIntoView();
    });
    await shot(page, '76-parcours-portefeuille-tableau-par-projet', { hideToasts: true });
  });

  await step('confirmation suppression', async () => {
    await page.locator('.sidebar .nav-sub', { hasText: 'Déploiement de la téléphonie IP' }).first().click();
    await page.getByRole('tab', { name: 'Actions', exact: true }).click();
    await page.getByRole('button', { name: 'Former les agents d’accueil' }).click();
    await dialog.getByRole('button', { name: 'Supprimer' }).click();
    await page.waitForTimeout(300);
    await dialog.getByRole('button', { name: 'Annuler' }).click();
  });

  log('COMPTEURS_CLICS', counters);
  await app.close();
})().catch((e) => {
  log('FATAL', String(e));
  process.exit(1);
});
