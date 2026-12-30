/**
 * D-421 (SEC-N15) et D-1251 (choix du propriétaire du 30/12/2026 : 6 mois à partir du compte rendu) — parcours réel dans l'application assemblée :
 * 1. rubrique « Enregistrements », espace neuf : le bloc « Combien de temps garder les enregistrements ? » propose 6 mois après le compte rendu,
 *    cochés d'avance ; rien n'est réglé avant « Valider cette durée » (« Règle en vigueur : aucune ») ;
 * 2. une autre durée (2 jours) est choisie et validée : les deux règles sont enregistrées, le bloc ne revient plus ;
 * 3. un son importé dit sa date d'effacement prévue ;
 * 4. trois jours plus tard (horloge du harnais), la règle appliquée efface le son et l'encadré « Et les sauvegardes ? » dit
 *    que les sauvegardes faites avant contiennent encore ce qui a été effacé et que les copies faites à la main restent.
 */
import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';

const NOTICE = { purpose: 'Rédiger le compte rendu du comité.', controller: 'Direction de projet', recipients: 'Équipe projet', contact: 'Camille Test', other: '' };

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

test('conservation : 6 mois après le compte rendu proposés, choix validé, date d’effacement, sauvegardes après effacement', async () => {
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'application installée : l’horloge des essais ne peut pas y être décalée (aiguillage d’essai ignoré)');
  const s = sandbox();
  const clockFile = join(s.root, 'decalage-horloge.txt');
  writeFileSync(clockFile, '0');
  const audio = join(s.root, 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(2048, 7)]));
  const { app, page } = await launch(s, { env: { PROJECT_OS_E2E_BACKEND_REQUIRE: join(__dirname, 'helpers', 'horloge-decalee.cjs'), POS_E2E_CLOCK_FILE: clockFile } });
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace conservation');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace conservation'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace conservation');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité de pilotage', date: '2026-10-01' });

    // 1. Premier réglage : 6 mois cochés d'avance, rien n'est réglé tant que ce n'est pas validé.
    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Enregistrements');
    const first = page.locator('[data-retention-first]');
    await expect(first).toBeVisible();
    await expect(first.getByRole('radio', { name: '6 mois après le compte rendu (proposé)' })).toBeChecked();
    await expect(first.getByRole('radio', { name: 'Une autre durée' })).not.toBeChecked();
    await expect(first.getByRole('radio', { name: 'Sans limite : rien n’est effacé' })).not.toBeChecked();
    await expect(first.getByLabel('Pourquoi cette durée (obligatoire)')).toHaveValue(/6 mois après le compte rendu/);
    await expect(first.getByRole('checkbox', { name: /Effacer automatiquement ce qui dépasse cette durée/ })).not.toBeChecked();
    for (const k of ['audio', 'transcript']) await expect(page.locator(`[data-retention="${k}"]`)).toContainText('aucune (rien n’est supprimé)');
    await first.scrollIntoViewIfNeeded();
    await shot(page, 'd421-01-premier-reglage');

    // 2. Une autre durée : justification exigée, puis validée ; effacement automatique laissé décoché (application à la main).
    await first.getByRole('radio', { name: 'Une autre durée' }).check();
    await first.getByLabel('Durée en jours, après le compte rendu').fill('2');
    await expect(first.getByLabel('Pourquoi cette durée (obligatoire)')).toHaveValue('');
    await first.getByRole('button', { name: 'Valider cette durée' }).click();
    await expect(first.getByRole('alert')).toContainText('incomplète');
    await first.getByLabel('Pourquoi cette durée (obligatoire)').fill('Le temps de rédiger le compte rendu');
    await first.getByRole('button', { name: 'Valider cette durée' }).click();
    await expect(page.locator('[data-retention-first-done]')).toContainText('Choix enregistré : 2 jours après le compte rendu, pour le son et pour les transcriptions.');
    await expect(page.locator('[data-retention-first]')).toHaveCount(0);
    for (const k of ['audio', 'transcript']) await expect(page.locator(`[data-retention="${k}"]`)).toContainText('2 jours après le compte rendu — « Le temps de rédiger le compte rendu »');

    // 3. Un son importé dit sa date d'effacement prévue.
    await api(page, 'recordings.setNotice', { notice: NOTICE });
    await api(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
    await api(page, 'recordings.importAudio', { meetingId: meeting.id, sourcePath: audio });
    await page.getByLabel('Projet', { exact: true }).selectOption({ label: 'Refonte intranet' });
    await page.getByLabel('Réunion', { exact: true }).selectOption({ index: 1 });
    const card = page.locator('[data-recording="comite.wav"]');
    await expect(card.locator('[data-retention-due="audio"]')).toContainText(/Son\s: durée de conservation atteinte le \d\d\/\d\d\/\d{4} \(2 jours après l’ajout de l’enregistrement, car aucun compte rendu n’est publié\)\s: effacement quand la règle sera appliquée/);
    await card.scrollIntoViewIfNeeded();
    await shot(page, 'd421-02-date-effacement');

    // 4. Trois jours plus tard : la règle appliquée efface le son ; l'encadré dit ce que gardent les sauvegardes.
    writeFileSync(clockFile, String(3 * 86_400_000));
    await new Promise((r) => setTimeout(r, 300));
    const rule = page.locator('[data-retention="audio"]');
    await rule.getByRole('button', { name: 'Aperçu de ce qui serait supprimé' }).click();
    await rule.getByRole('button', { name: /^Appliquer la règle \(1 élément\)$/ }).click();
    await expect(rule).toContainText('1 élément supprimé.');
    const copies = rule.locator('[data-erased-copies]');
    await expect(copies).toContainText('Et les sauvegardes ?');
    await expect(copies).toContainText(/Les sauvegardes faites avant le \d\d\/\d\d\/\d{4} à \d\d:\d\d contiennent encore ce qui a été effacé\s: Project OS ne les modifie pas\./);
    await expect(copies).toContainText('Aucune sauvegarde programmée n’est réglée pour cet Espace de travail sur ce poste.');
    await expect(copies).toContainText('Les copies faites à la main restent telles quelles');
    await shot(page, 'd421-03-sauvegardes');
    await copies.getByRole('button', { name: 'Fermer' }).click();
    await expect(rule.locator('[data-erased-copies]')).toHaveCount(0);
  } finally {
    await app.close();
  }
});
