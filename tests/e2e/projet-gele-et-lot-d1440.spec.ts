/**
 * D-1440 à D-1442 dans l'application assemblée, horloge avancée :
 * 1. une durée automatique de 30 jours : vingt-cinq jours plus tard, un bandeau annonce l'effacement du son, une seule fois ;
 * 2. le projet, en cours, se gèle depuis « Durées de conservation » : le son dit qu'il ne partira pas ; un mois plus tard il est là ;
 * 3. « Annuler ce lot » dit le commentaire ajouté depuis l'import, puis l'emporte.
 */
import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

const DAY = 86_400_000;
const ESSAI = ['essai', 'chiffrement'].join('-');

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

test('son annoncé avant d’être effacé, projet en cours gelé, import annulé en connaissance de cause', async () => {
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'application installée : l’horloge des essais ne peut pas y être décalée (aiguillage d’essai ignoré)');
  const s = sandbox();
  const clockFile = join(s.root, 'decalage-horloge.txt');
  writeFileSync(clockFile, '0');
  const env = { PROJECT_OS_E2E_BACKEND_REQUIRE: join(__dirname, 'helpers', 'horloge-decalee.cjs'), POS_E2E_CLOCK_FILE: clockFile };
  const audio = join(s.root, 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(2048, 7)]));
  const csv = join(s.root, 'suivi.csv');
  writeFileSync(csv, '\ufeffTitre;Responsable\nCommander les écrans;Camille Test\n');
  let { app, page } = await launch(s, { env });
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace gel');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace gel'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill(ESSAI);
    await page.locator('#ws-password2').fill(ESSAI);
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace gel');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité de pilotage', date: '2026-10-01' });
    await api(page, 'recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Équipe', contact: 'Camille Test', other: '' } });
    await api(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
    await api(page, 'recordings.setupRetention', { days: 30, justification: 'Le temps du compte rendu', auto: true });
    await api(page, 'recordings.importAudio', { meetingId: meeting.id, sourcePath: audio });
    const notice = page.locator('[data-recording-retention-notice]');
    await expect(notice).toHaveCount(0);

    // 1. Vingt-cinq jours plus tard : annoncé, une fois.
    const later = async (days: number) => {
      await app.close();
      writeFileSync(clockFile, String(days * DAY));
      ({ app, page } = await launch(s, { env }));
      await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace gel');
    };
    await later(25);
    await expect(page.locator('[data-recording-retention-notice]')).toContainText(/Project OS effacera 1 son \(1 réunion\)/);
    await shot(page, 'd1440-01-effacement-annonce');
    await expect.poll(() => api<{ noted: boolean }>(page, 'recordings.retentionNotice').then((n) => n.noted)).toBe(true);
    await page.locator('[data-recording-retention-notice]').getByRole('button', { name: 'Fermer' }).click();
    await expect(page.locator('[data-recording-retention-notice]')).toHaveCount(0);

    // 2. Le projet en cours se gèle.
    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Durées de conservation');
    await page.getByRole('button', { name: 'Geler un projet en cours…' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: 'Geler le projet' })).toBeDisabled();
    await dialog.getByLabel('Projet', { exact: true }).selectOption({ label: 'Refonte intranet' });
    await dialog.getByLabel('Motif (obligatoire)').fill('Contentieux en cours');
    await shot(page, 'd1440-02-geler-un-projet-en-cours');
    await dialog.getByRole('button', { name: 'Geler le projet' }).click();
    const row = page.locator('[data-retention-project="Refonte intranet"]');
    await expect(row).toContainText('En cours');
    await expect(row).toContainText('Contentieux en cours');
    await row.scrollIntoViewIfNeeded();
    await shot(page, 'd1440-03-projet-gele');
    // Ouvert deux jours de suite, délai et durée dépassés : sans le gel, le son partirait.
    await later(59);
    await later(60);
    await expect(page.locator('[data-recording-retention-notice]')).toHaveCount(0);
    await rubrique(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' }), 'Enregistrements');
    await page.getByLabel('Projet', { exact: true }).selectOption({ label: 'Refonte intranet' });
    await page.getByLabel('Réunion', { exact: true }).selectOption({ index: 1 });
    const due = page.locator('[data-recording="comite.wav"] [data-retention-due="audio"]');
    await expect(due).toContainText('pas d’effacement tant que le projet est gelé');
    await due.scrollIntoViewIfNeeded();
    await shot(page, 'd1440-04-son-garde');

    // Dégelé : annoncé de nouveau tout de suite, puis effacé une semaine plus tard au plus tôt.
    await api(page, 'retention.release', { projectId: project.id });
    await expect(page.locator('[data-recording-retention-notice]')).toContainText(/Project OS effacera 1 son/);
    await expect(due).not.toContainText('gelé');

    // 3. Import annulé : le commentaire ajouté depuis est dit d'abord.
    const target = { target: { projectId: project.id }, sourcePath: csv, typeKey: 'action' };
    const { fingerprint } = await api<{ fingerprint: string }>(page, 'imports.preview', target);
    await api(page, 'imports.execute', { ...target, fingerprint });
    await ouvrirProjet(page, 'Refonte intranet');
    await ongletProjet(page, 'Imports');
    const lot = page.locator('.imports-batch[data-batch="suivi.csv"]');
    await expect(lot).toBeVisible();
    const [item] = await api<{ id: string }[]>(page, 'items.list', { projectId: project.id, typeKeys: ['action'] });
    await api(page, 'comment.add', { itemId: item!.id, text: 'Devis demandé' });
    await lot.getByRole('button', { name: 'Annuler ce lot…' }).click();
    const revert = page.getByRole('dialog');
    await expect(revert.locator('[data-imports="travail-ajoute"]')).toContainText('partira avec eux : 1 commentaire.');
    await revert.getByLabel('Motif de l’annulation').fill('Mauvais fichier');
    await shot(page, 'd1440-05-annuler-ce-lot');
    await revert.getByRole('button', { name: 'Annuler le lot' }).click();
    await expect(lot).toContainText('motif : « Mauvais fichier »');
  } finally {
    await app.close();
  }
});
