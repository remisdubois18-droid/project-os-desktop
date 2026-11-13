/**
 * W3-6 (D-220) — parcours d'une personne : connecteurs livrés sur serveur simulé local (WebDAV pour un fichier, CalDAV
 * pour un agenda), par l'écran, fenêtre de 1366 × 768 : test de connexion en échec (panne, adresse fermée) dit en
 * français, première synchronisation, politique d'application, relance au milieu. Serveurs sans authentification (le
 * coffre réel du poste n'existe pas dans ce conteneur). Décor préparé par l'API : le projet et ses actions.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { startSimulatedCaldav } from '../helpers/simulated/caldav-server';
import { startSimulatedWebdav } from '../helpers/simulated/webdav-server';
import { launch, sandbox, shot } from './app';
import { api, aucuneEntorse, creerEspace, nav, petiteFenetre, sansDefilementHorizontal } from './w3-6-aide';

test('W3-6 WebDAV : essai en échec puis réussi, première synchronisation, politique, relance', async () => {
  const dav = await startSimulatedWebdav();
  const PATH = '/dav/equipe/suivi.csv';
  const s = sandbox();
  try {
    let { app, page } = await launch(s);
    await petiteFenetre(app);
    await creerEspace(page, s, 'Espace serveur');
    const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    await api(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Recenser les besoins', fields: { echeance: '2026-10-01' } });

    await nav(page, 'Connecteurs');
    await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
    await page.getByLabel('Nom de la connexion').fill('Suivi sur le serveur');
    await page.getByLabel('Sur un serveur WebDAV (dont Nextcloud)').check();
    await page.getByLabel('Authentification').selectOption('none');
    await aucuneEntorse(page, 'connexion WebDAV');
    await sansDefilementHorizontal(page, 'connexion WebDAV');
    // Adresse sans « http » : refus clair à la création.
    await page.getByLabel('Adresse du fichier d’échange sur le serveur (.csv ou .xlsx)').fill('serveur-sans-schema/suivi.csv');
    await page.getByRole('button', { name: 'Créer la connexion' }).click();
    await expect(page.getByRole('alert').first()).toBeVisible();
    await aucuneEntorse(page, 'adresse invalide');
    await page.getByLabel('Adresse du fichier d’échange sur le serveur (.csv ou .xlsx)').fill(`${dav.url}${PATH}`);
    for (const label of ['Description', 'Début', 'Priorité', 'Responsable']) await page.getByLabel(`Synchroniser « ${label} »`).uncheck();
    await page.getByRole('button', { name: 'Créer la connexion' }).click();
    await expect(page.getByRole('heading', { name: 'Connexion « Suivi sur le serveur »' })).toBeVisible();

    // Panne du serveur au test de connexion : message en français, rien d'écrit.
    dav.set({ failNext: { PROPFIND: 500, GET: 500, HEAD: 500 } });
    await page.getByRole('button', { name: 'Tester la connexion' }).click();
    await expect(page.locator('[data-remote-test="échec"]')).toBeVisible(); // « ok » pendant la panne ne passerait pas
    await aucuneEntorse(page, 'test de connexion en panne');
    await expect(page.locator('[data-remote-test]')).not.toContainText(/ECONN|TypeError|Error:|stack/);
    expect(dav.log.filter((l) => l.method === 'PUT')).toHaveLength(0);
    await shot(page, 'w3-6-webdav-panne');
    dav.set({ failNext: {} });
    await page.getByRole('button', { name: 'Tester la connexion' }).click();
    await expect(page.locator('[data-remote-test="ok"]')).toBeVisible();

    // Première synchronisation, puis relance au milieu et politique.
    await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
    await expect(page.getByText(/Première synchronisation avec « suivi.csv »/)).toBeVisible();
    await aucuneEntorse(page, 'première synchronisation WebDAV');
    await sansDefilementHorizontal(page, 'première synchronisation WebDAV');
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'appliquée' })).toBeVisible();
    expect(dav.files.has(PATH)).toBe(true);
    await app.close();
    ({ app, page } = await launch(s));
    await petiteFenetre(app);
    await nav(page, 'Connecteurs');
    await expect(page.locator('tr[data-connection="Suivi sur le serveur"]')).toContainText('Appliquée');
    await page.locator('tr[data-connection="Suivi sur le serveur"]').getByRole('button', { name: /Détail/ }).click();
    await page.getByLabel('Appliquer selon une politique').check();
    await page.getByRole('button', { name: 'Enregistrer la politique' }).click();
    await expect(page.getByText(/En vigueur : configurée par Camille Test/)).toBeVisible();
    await aucuneEntorse(page, 'politique d’application');
    await sansDefilementHorizontal(page, 'politique d’application');

    // Adresse fermée : personne n'écoute à cette adresse (le serveur simulé n'est pas en cause), le test échoue, dit en français.
    await nav(page, 'Connecteurs');
    await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
    await page.getByLabel('Nom de la connexion').fill('Serveur éteint');
    await page.getByLabel('Sur un serveur WebDAV (dont Nextcloud)').check();
    await page.getByLabel('Authentification').selectOption('none');
    await page.getByLabel('Adresse du fichier d’échange sur le serveur (.csv ou .xlsx)').fill('http://127.0.0.1:1/dav/equipe/suivi.csv');
    await page.getByRole('button', { name: 'Créer la connexion' }).click();
    await expect(page.getByRole('heading', { name: 'Connexion « Serveur éteint »' })).toBeVisible();
    await page.getByRole('button', { name: 'Tester la connexion' }).click();
    await expect(page.locator('[data-remote-test="échec"]')).toBeVisible();
    await expect(page.locator('[data-remote-test]')).not.toContainText(/ECONN|TypeError|Error:|stack/);
    await aucuneEntorse(page, 'test de connexion, adresse fermée');
    await sansDefilementHorizontal(page, 'test de connexion, adresse fermée');
    await app.close();
  } finally {
    await dav.close();
  }
});

test('W3-6 CalDAV : agenda du projet publié sur un serveur simulé, relance, nouvelle analyse sans écriture', async () => {
  const cal = await startSimulatedCaldav();
  const s = sandbox();
  try {
    let { app, page } = await launch(s);
    await petiteFenetre(app);
    await creerEspace(page, s, 'Espace agenda');
    const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    await api(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Recenser les besoins', fields: { echeance: '2026-10-01' } });

    await nav(page, 'Connecteurs');
    await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
    await page.getByLabel('Nom de la connexion').fill('Agenda du serveur');
    await page.getByRole('radio', { name: 'Agenda (ICS)', exact: true }).check();
    await page.getByRole('radio', { name: 'Dans un agenda CalDAV' }).check();
    await page.getByLabel('Authentification').selectOption('none');
    await page.getByLabel('Adresse de l’agenda CalDAV (collection, terminée par « / »)').fill(`${cal.url}/cal/equipe/projet/`);
    await aucuneEntorse(page, 'connexion CalDAV');
    await sansDefilementHorizontal(page, 'connexion CalDAV');
    await page.getByRole('button', { name: 'Créer la connexion' }).click();
    await expect(page.getByRole('heading', { name: 'Connexion « Agenda du serveur »' })).toBeVisible();
    await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
    await aucuneEntorse(page, 'analyse CalDAV');
    await sansDefilementHorizontal(page, 'analyse CalDAV');
    expect(cal.log.filter((l) => l.method === 'PUT')).toHaveLength(0);
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'appliquée' })).toBeVisible();
    expect(cal.log.filter((l) => l.method === 'PUT').length).toBeGreaterThan(0);
    await shot(page, 'w3-6-caldav');

    await app.close();
    ({ app, page } = await launch(s));
    await petiteFenetre(app);
    await nav(page, 'Connecteurs');
    await expect(page.locator('tr[data-connection="Agenda du serveur"]')).toContainText('Appliquée');
    await page.getByRole('button', { name: 'Détail de « Agenda du serveur »' }).click();
    const puts = cal.log.filter((l) => l.method === 'PUT').length;
    await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
    await expect(page.getByText('Rien à synchroniser : Project OS et le fichier sont à jour.')).toBeVisible();
    expect(cal.log.filter((l) => l.method === 'PUT').length).toBe(puts);
    await app.close();
  } finally {
    await cal.close();
  }
});
