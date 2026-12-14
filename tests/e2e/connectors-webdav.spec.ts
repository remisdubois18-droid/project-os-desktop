/**
 * Chantier M — lot P2 : parcours réel d'un connecteur réseau standard dans l'application assemblée (UC-39), contre un
 * serveur WebDAV simulé local (aucun identifiant réel) : section « Connecteurs » → connexion à un fichier sur le
 * serveur → test de connexion (lecture seule) → première synchronisation analysée puis confirmée (fichier créé sur le
 * serveur) → modifications des deux côtés → conflit tranché → application confirmée → politique d'écriture : une
 * modification ordinaire appliquée sans confirmation, une création hors du périmètre renvoyée à la confirmation →
 * historique (« Par politique »). Serveur sans authentification : le secret dans le coffre du poste est couvert par
 * les tests d'intégration ; le coffre réel (Electron `safeStorage`) n'est pas exercé par ce parcours.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { CSV_BOM, csvLines, readCsvCell } from '../../src/core/domain/csv';
import { decodeBytes, readTable } from '../../src/core/imports';
import { startSimulatedWebdav } from '../helpers/simulated/webdav-server';
import { launch, sandbox, shot } from './app';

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

test('fichier sur un serveur WebDAV : test, première synchronisation, conflit tranché, politique d’écriture', async () => {
  const dav = await startSimulatedWebdav();
  const PATH = '/dav/equipe/suivi.csv';
  const sheet = (): string[][] => {
    const t = readTable(decodeBytes(dav.files.get(PATH)!).text, ';');
    return [t.headers, ...t.rows.map((r) => r.cells.map(readCsvCell))];
  };
  const s = sandbox();
  try {
    const { app, page } = await launch(s);
    await page.getByLabel('Nom de l’espace').fill('Espace WebDAV');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace WebDAV'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace WebDAV');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    type It = { id: string; ref: string; rev: number };
    const a1 = await api<It>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Recenser les besoins', fields: { echeance: '2026-10-01' } });
    const a2 = await api<It>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Choisir le prestataire', fields: { echeance: '2026-10-10' } });

    // 1. Nouvelle connexion : fichier sur un serveur WebDAV.
    await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Connecteurs', exact: true }).click();
    await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
    await page.getByLabel('Nom de la connexion').fill('Suivi sur le serveur');
    await page.getByLabel('Sur un serveur WebDAV (dont Nextcloud)').check();
    await page.getByLabel('Adresse du fichier d’échange sur le serveur (.csv ou .xlsx)').fill(`${dav.url}${PATH}`);
    await page.getByLabel('Authentification').selectOption('none');
    for (const label of ['Description', 'Début', 'Priorité', 'Responsable']) await page.getByLabel(`Synchroniser « ${label} »`).uncheck();
    await page.getByLabel('Maître de « Échéance »').selectOption('file');
    await page.getByLabel('Maître de « Statut »').selectOption('file');
    await page.getByRole('button', { name: 'Créer la connexion' }).click();
    await expect(page.getByRole('heading', { name: 'Connexion « Suivi sur le serveur »' })).toBeVisible();

    // 2. Test de connexion : lecture seule.
    await page.getByRole('button', { name: 'Tester la connexion' }).click();
    await expect(page.locator('[data-remote-test="ok"]')).toContainText('Absent : il sera créé');
    expect(dav.log.filter((l) => l.method === 'PUT')).toHaveLength(0);

    // 3. Première synchronisation : analyse (rien d'écrit), puis application confirmée → fichier créé sur le serveur.
    await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
    await expect(page.getByText('Première synchronisation avec « suivi.csv » (le fichier sera créé).')).toBeVisible();
    expect(dav.files.has(PATH)).toBe(false);
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'appliquée' })).toContainText('2 dans le fichier');
    expect(sheet()).toEqual([
      ['Référence', 'Titre', 'Statut', 'Échéance'],
      [a1.ref, 'Recenser les besoins', 'À faire', '01/10/2026'],
      [a2.ref, 'Choisir le prestataire', 'À faire', '10/10/2026'],
    ]);

    // 4. Modifications des deux côtés : conflit sur l'échéance de A-2, tranché « prendre le fichier ».
    await api(page, 'items.update', { id: a2.id, rev: a2.rev, fields: { echeance: '2026-10-12' } });
    dav.put(PATH, CSV_BOM + csvLines([['Référence', 'Titre', 'Statut', 'Échéance'], [a1.ref, 'Recenser les besoins', 'En cours', '15/10/2026'], [a2.ref, 'Choisir le prestataire', 'À faire', '20/10/2026']]));
    await page.getByRole('button', { name: 'Nouvelle analyse' }).click();
    const r2 = page.locator(`tr[data-row="${a2.ref}"]`);
    await expect(r2).toHaveAttribute('data-status', 'conflict');
    await page.getByRole('group', { name: `Conflit sur « Échéance » de ${a2.ref} « Choisir le prestataire »` }).getByLabel('Prendre la valeur du fichier').check();
    await expect(r2).toHaveAttribute('data-status', 'update');
    await shot(page, 'm04-webdav-conflit');
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'appliquée' })).toContainText('2 lignes reportées dans le projet');
    expect((await api<{ fields: Record<string, unknown> }>(page, 'items.get', { id: a2.id })).fields.echeance).toBe('2026-10-20');

    // 5. Politique : modification ordinaire appliquée sans confirmation ; création hors périmètre renvoyée.
    await page.locator('tr[data-connection="Suivi sur le serveur"]').getByRole('button', { name: /Détail/ }).click();
    await page.getByLabel('Appliquer selon une politique').check();
    await page.getByRole('button', { name: 'Enregistrer la politique' }).click();
    await expect(page.getByText(/En vigueur : configurée par Camille Test/)).toBeVisible();
    dav.put(PATH, CSV_BOM + csvLines([['Référence', 'Titre', 'Statut', 'Échéance'], [a1.ref, 'Recenser les besoins', 'Terminée', '15/10/2026'], [a2.ref, 'Choisir le prestataire', 'À faire', '20/10/2026']]));
    await page.getByRole('button', { name: 'Appliquer selon la politique' }).click();
    await expect(page.getByText('Synchronisation appliquée selon la politique')).toBeVisible();
    expect((await api<{ state: string }>(page, 'items.get', { id: a1.id })).state).not.toBe('a_faire');
    await expect(page.getByText('Par politique').first()).toBeVisible();

    dav.put(PATH, CSV_BOM + csvLines([...sheet(), ['', 'Nouvelle ligne du serveur', 'À faire', '']]));
    await page.getByRole('button', { name: 'Appliquer selon la politique' }).click();
    await expect(page.getByText('Rien n’a été appliqué par la politique :')).toBeVisible();
    await expect(page.getByText(/création d’objet : la politique ne l’autorise pas/)).toBeVisible();
    const titles = (await api<{ title: string }[]>(page, 'items.list', { projectId: project.id })).map((i) => i.title);
    expect(titles).not.toContain('Nouvelle ligne du serveur');
    await shot(page, 'm05-webdav-politique');
    await app.close();
  } finally {
    await dav.close();
  }
});
