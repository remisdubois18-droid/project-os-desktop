/**
 * D-587 — Google et dossier Nextcloud à l'écran, dans l'application assemblée, contre un faux Google et un serveur WebDAV simulé
 * locaux (aucun compte réel). Parcours : compte Google (usages, demande à l'administrateur) → connexion → réunion proposée depuis
 * l'agenda → dépôt dans Drive après aperçu et accord → reprise d'un document Google en Word → dossier Nextcloud : dépôt.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { startSimulatedGoogle } from '../helpers/simulated/google-server';
import { startSimulatedWebdav } from '../helpers/simulated/webdav-server';
import { ensureTestVault, launch, sandbox, shot } from './app';
import { nouvelleConnexion } from './helpers/connecteurs';
import { rubrique } from './helpers/espaces';
import { browserSeen, stubBrowser } from './helpers/navigateur-m365';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} → ${r.error.code} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('Google Agenda et Drive, puis un dossier Nextcloud (serveurs simulés)', async () => {
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'application installée : POS_GOOGLE_AUTH_BASE et POS_GOOGLE_API_BASE y sont ignorés, aucun Google simulé à joindre ; essai joué sur les sources construites');
  const google = await startSimulatedGoogle();
  const dav = await startSimulatedWebdav({ auth: 'basic:camille:mot-de-passe-application' });
  dav.folder('/remote.php/dav/files/camille/');
  google.calendars = [{ id: google.email, summary: 'Mon agenda', accessRole: 'owner' }];
  google.events.set(google.email, [{ id: 'e1', iCalUID: 'e1@google.com', etag: '"1"', status: 'confirmed', summary: 'Point intranet', start: { dateTime: '2026-12-10T09:00:00+01:00', timeZone: 'Europe/Paris' }, end: { dateTime: '2026-12-10T10:00:00+01:00', timeZone: 'Europe/Paris' } }]);
  google.files.push(
    { id: 'projets', name: 'Projets', mimeType: 'application/vnd.google-apps.folder', parents: ['racine-1'] },
    { id: 'cr', name: 'Compte rendu', mimeType: 'application/vnd.google-apps.document', parents: ['projets'] },
  );
  const s = sandbox();
  const { app, page } = await launch(s, { env: { POS_GOOGLE_AUTH_BASE: google.url, POS_GOOGLE_API_BASE: google.url } });
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace Google');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Google'));
    await page.getByLabel('Votre nom').fill('Camille Essai');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace Google');
    await ensureTestVault(page);
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Intranet', methodKey: 'builtin.simple' });
    const sources = join(s.root, 'sources');
    mkdirSync(sources, { recursive: true });
    writeFileSync(join(sources, 'cadrage.txt'), 'Note de cadrage du projet');
    await api(page, 'documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: join(sources, 'cadrage.txt'), title: 'Note de cadrage' });
    const saveTo = (path: string) =>
      app.evaluate(({ dialog }, p) => {
        (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
      }, path);

    // 1. Compte : usages, et ce que l'administrateur doit faire.
    await rubrique(page, 'Connecteurs');
    await nouvelleConnexion(page, 'google');
    const panel = page.getByRole('region', { name: 'Google Agenda et Drive' });
    await panel.getByLabel('Nom du compte').fill('Compte de Camille');
    await panel.getByLabel('Identifiant d’application').fill(google.clientId);
    await panel.getByLabel('Code secret de l’application').fill(google.clientSecret);
    await panel.getByLabel('Tout mon Drive et mes Drive partagés').check();
    await panel.getByText('À demander à l’administrateur Google de votre organisation').click();
    await expect(panel.locator('[data-google-requirements]')).toContainText('auth/drive : parcourir tout votre Drive et vos Drive partagés, y déposer et y reprendre des fichiers (restreinte)');
    await shot(page, 'd587-01-compte', { hideNotifications: true });
    await panel.getByRole('button', { name: 'Créer le compte' }).click();

    // 2. Connexion par le navigateur du système.
    const card = panel.locator('[data-google-account="Compte de Camille"]');
    await stubBrowser(app);
    await card.getByRole('button', { name: 'Se connecter' }).click();
    await expect(card.locator('[data-google-pending]')).toContainText('Votre navigateur est ouvert');
    expect((await google.approve((await browserSeen(app)).opened[0]!)).status).toBe(200);
    await expect(card).toContainText('Connecté', { timeout: 15_000 });
    await expect(card).toContainText(google.email);

    // 3. Agenda : une réunion retenue, puis ajoutée.
    await card.getByRole('button', { name: 'Voir mes agendas' }).click();
    const agenda = card.locator('[data-google-agenda]');
    await agenda.getByLabel('Du', { exact: true }).fill('2026-12-10');
    await agenda.getByLabel('Au', { exact: true }).fill('2026-12-10');
    await saveTo(join(s.root, 'google.ics'));
    await agenda.getByRole('button', { name: 'Choisir le fichier du relevé…' }).click();
    await agenda.getByRole('button', { name: 'Lire mon agenda' }).click();
    await agenda.getByLabel('Retenir « Point intranet »').check();
    await agenda.getByLabel('J’accepte que 1 réunion soit ajoutée ou mise à jour dans ce projet.').check();
    await agenda.getByRole('button', { name: 'Ajouter au projet' }).click();
    await expect(agenda.getByRole('status').filter({ hasText: '1 réunion ajoutée' })).toBeVisible();

    // 4. Drive : dossier, aperçu, accord, dépôt.
    const drive = card.locator('[data-storage-documents="google"]');
    await drive.getByRole('button', { name: 'Voir mes documents' }).click();
    await drive.getByRole('button', { name: 'Ouvrir Projets' }).click();
    await drive.getByRole('button', { name: 'Voir ce qui sera déposé' }).click();
    const exact = drive.getByLabel('Dépôt exact');
    await expect(exact).toContainText('« Note de cadrage.txt », version 1, 25 octets');
    expect(google.calls('POST', '/upload')).toHaveLength(0);
    await exact.getByLabel('J’accepte que ce fichier soit déposé ici avec mon compte.').check();
    await exact.getByRole('button', { name: 'Déposer' }).click();
    await expect(drive.getByRole('status').filter({ hasText: '« Note de cadrage.txt » déposé dans « Projets ».' })).toBeVisible();
    expect(google.files.find((f) => f.name === 'Note de cadrage.txt')!.content!.toString()).toBe('Note de cadrage du projet');

    // 5. Document Google repris en Word.
    const target = join(s.root, 'compte-rendu.docx');
    await saveTo(target);
    await drive.getByRole('button', { name: 'Reprendre Compte rendu en Word' }).click();
    await expect(drive.getByRole('status').filter({ hasText: '« Compte rendu.docx » enregistré sur ce poste' })).toBeVisible();
    expect(readFileSync(target, 'utf8')).toContain('wordprocessingml');
    await shot(page, 'd587-02-drive', { hideNotifications: true });

    // 6. Dossier Nextcloud : relier, déposer, puis nom déjà pris.
    await nouvelleConnexion(page, 'dossier');
    const folders = page.getByRole('region', { name: 'Dossiers Nextcloud et WebDAV' });
    await folders.getByLabel('Nom du dossier').fill('Nuage');
    await folders.getByLabel('Adresse du dossier').fill(`${dav.url}/remote.php/dav/files/camille`);
    await folders.getByLabel('Identifiant').fill('camille');
    await folders.getByLabel('Mot de passe d’application').fill('mot-de-passe-application');
    await folders.getByRole('button', { name: 'Relier le dossier' }).click();
    const nuage = folders.locator('[data-storage-account="Nuage"]');
    await nuage.getByRole('button', { name: 'Voir mes documents' }).click();
    await nuage.getByRole('button', { name: 'Voir ce qui sera déposé' }).click();
    await nuage.getByLabel('J’accepte que ce fichier soit déposé ici avec mon compte.').check();
    await nuage.getByRole('button', { name: 'Déposer' }).click();
    await expect(nuage.getByRole('row', { name: /Note de cadrage\.txt/ })).toBeVisible();
    expect(dav.text('/remote.php/dav/files/camille/Note de cadrage.txt')).toBe('Note de cadrage du projet');
    await nuage.getByRole('button', { name: 'Voir ce qui sera déposé' }).click();
    await expect(nuage.getByRole('alert')).toContainText('il ne sera pas remplacé');
    await shot(page, 'd587-03-nextcloud', { hideNotifications: true });

    // Aucun secret à l'écran.
    const screen = await page.locator('body').innerText();
    for (const secret of [...google.issued, google.clientSecret, 'mot-de-passe-application']) expect(screen).not.toContain(secret);
  } finally {
    await app.close();
    await google.close();
    await dav.close();
  }
});
