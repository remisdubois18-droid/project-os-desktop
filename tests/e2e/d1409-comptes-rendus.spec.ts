/**
 * D-1405, D-1407 et D-1409 (UC-16, UC-17) sur le produit construit : deux morceaux de la même séance importés par l'écran, dont un abîmé ; une
 * personne entendue notée présente ; leurs textes réunis dans un compte rendu ; ce compte rendu écrit en PDF ; un risque proposé depuis les notes ;
 * une série de réunions numérotée.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { deplierOutilsReunion } from './helpers/blocs-replies';
import { ouvrirProjet } from './helpers/espaces';
import { creerMesProjets } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { repondre } from './helpers/telephone';

const cue = (at: string, text: string) => `00:00:${at}.000 --> 00:00:${at}.900\n${text}\n`;

test('deux enregistrements réunis en un compte rendu, écrit en PDF ; risque proposé ; série numérotée', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const dir = join(s.root, 'fichiers');
  mkdirSync(dir, { recursive: true });
  const [matin, suite, pdf] = [join(dir, 'matin.vtt'), join(dir, 'suite.vtt'), join(dir, 'compte-rendu.pdf')];
  writeFileSync(matin, `WEBVTT\n\n${cue('01', '<v Alix Martin>On commence par le budget.')}\n00:00:0x.000 --> 00:00:04.000\nPerdu.\n\n${cue('05', '<v Alix Martin>Le budget est tenu.')}`);
  writeFileSync(suite, `WEBVTT\n\n${cue('02', '<v Bo Lambert>Prochaine date lundi.')}`);
  const { app, page } = await launch(s);
  try {
    await creerMesProjets(page);
    const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte', methodKey: 'builtin.simple', fields: {} });
    const { meeting } = await appelPont<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId, title: 'Comité', date: '2026-12-08' });
    await appelPont(page, 'meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Budget' });
    await appelPont(page, 'meetings.addParticipant', { meetingId: meeting.id, name: 'Alix Martin' });
    await appelPont(page, 'recordings.setNotice', { notice: { purpose: 'Rédiger le compte rendu.', controller: 'Direction de projet', recipients: 'Équipe projet', contact: 'Camille', other: '' } });
    await page.reload();
    await ouvrirProjet(page, 'Refonte');
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.getByRole('navigation', { name: 'Réunions du projet' }).getByRole('button', { name: /R-1 / }).click();
    const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    const dialog = page.getByRole('dialog');

    await test.step('deux morceaux importés ; ce qui n’a pas pu être lu est dit', async () => {
      await deplierOutilsReunion(page);
      const panel = page.locator(`[data-recording-panel="${meeting.id}"]`);
      await panel.getByLabel('Les participants ont reçu l’information ci-dessus').check();
      const bring = async (file: string) => {
        await panel.getByRole('button', { name: 'Importer une transcription…' }).click();
        await dialog.getByLabel('Plateforme').fill('Teams');
        await dialog.getByLabel('Autorisée par').fill('Alix Martin');
        await repondre(app, file, null);
        await dialog.getByRole('button', { name: 'Choisir le fichier…' }).click();
        await dialog.getByRole('button', { name: 'Importer', exact: true }).click();
      };
      await bring(matin);
      await expect(dialog.locator('[data-import-remark]')).toContainText('1 passage abîmé, écarté (ligne 6 du fichier).');
      await shot(page, 'd1409-importee');
      await dialog.getByRole('button', { name: 'Fermer' }).last().click();
      await bring(suite);
      await expect(dialog).toHaveCount(0);

      const heard = panel.locator('[data-recording="matin.vtt"] [data-heard]');
      await expect(heard).toContainText('Entendu dans ce son, pas noté présent : Alix Martin.');
      await heard.getByRole('button', { name: 'Noter « présent »' }).click();
      await expect(heard).toHaveCount(0);
      const { participants } = await appelPont<{ participants: { name: string; attendance: string }[] }>(page, 'meetings.get', { meetingId: meeting.id });
      expect(participants).toMatchObject([{ name: 'Alix Martin', attendance: 'present' }]);
    });

    await test.step('réunis, dans l’ordre choisi', async () => {
      await r1.getByRole('tab', { name: 'Compte rendu' }).click();
      const mode = r1.locator('[data-minutes-mode]');
      await mode.getByLabel('Le texte parlé').click();
      const spoken = mode.locator('[data-spoken]');
      await spoken.getByRole('button', { name: 'Réunir les enregistrements' }).click();
      const list = spoken.getByRole('group', { name: 'Enregistrements réunis' });
      await expect(list.getByRole('listitem')).toHaveText([/^matin\.vtt/, /^suite\.vtt/]);
      await list.getByRole('button', { name: 'Placer avant : suite.vtt' }).click();
      await expect(list.getByRole('listitem')).toHaveText([/^suite\.vtt/, /^matin\.vtt/]);
      await list.getByRole('button', { name: 'Placer avant : matin.vtt' }).click();
      await expect(list.getByRole('listitem')).toHaveText([/^matin\.vtt/, /^suite\.vtt/]);
      await expect(list.getByRole('button', { name: /^Ne garder que « .+\.vtt »$/ })).toBeVisible();
      await lisibleClairEtSombre(page, 'Enregistrements réunis');
      await list.scrollIntoViewIfNeeded();
      await shot(page, 'd1409-reunis');
      await r1.getByRole('button', { name: 'Commencer le compte rendu' }).click();
      await expect(r1.getByLabel('Faits et échanges')).toHaveValue(/On commence par le budget\.[\s\S]*Le budget est tenu\.[\s\S]*Prochaine date lundi\./);
    });

    await test.step('validé, puis écrit en PDF', async () => {
      await r1.getByRole('button', { name: 'Valider le compte rendu' }).click();
      const file = r1.locator('.meetings-version-export').first();
      await file.getByLabel('Format').selectOption('pdf');
      await repondre(app, null, pdf);
      await file.getByRole('button', { name: 'Enregistrer sous…' }).click();
      await expect.poll(() => existsSync(pdf) && readFileSync(pdf).subarray(0, 5).toString()).toBe('%PDF-');
      await expect(page.getByText(/^Compte rendu enregistré/)).toBeVisible();
      await file.scrollIntoViewIfNeeded();
      await shot(page, 'd1405-pdf');
      writeFileSync(test.info().outputPath('compte-rendu.pdf'), readFileSync(pdf));
    });

    await test.step('un titre qui porte un numéro : la série le fait avancer', async () => {
      await page.getByRole('button', { name: 'Planifier une réunion' }).click();
      await dialog.getByLabel('Objet').fill('Comité n° 4');
      await dialog.getByLabel('Répétition').selectOption('week-1');
      await dialog.getByLabel('Nombre de réunions').fill('3');
      await expect(dialog.getByLabel('Numéroter à la suite : « Comité n° 5 »')).toBeChecked();
      await shot(page, 'd1407-serie');
      await dialog.getByRole('button', { name: 'Planifier' }).click();
      await expect(dialog).toHaveCount(0);
      for (const n of [4, 5, 6]) await expect(page.locator('.meetings-row').filter({ hasText: `Comité n° ${n}` })).toHaveCount(1);
    });

    await test.step('un risque se propose depuis les notes d’une réunion', async () => {
      await page.getByRole('navigation', { name: 'Réunions du projet' }).getByRole('button', { name: /Comité n° 4/ }).click();
      const next = page.locator('.meetings-meeting').filter({ hasText: 'Comité n° 4' });
      await next.getByLabel('Nouveau point').fill('Livraison');
      await next.getByRole('button', { name: 'Ajouter le point' }).click();
      await next.getByRole('tab', { name: 'Tenue' }).click();
      await next.getByRole('button', { name: /^Proposer / }).first().click();
      await dialog.getByLabel('Nature de l’élément proposé').selectOption({ label: 'Risque' });
      await dialog.getByLabel('Intitulé').fill('Livraison en retard');
      await shot(page, 'd1407-proposer');
      await dialog.getByRole('button', { name: 'Enregistrer la proposition' }).click();
      await expect(dialog).toBeHidden();
      await next.getByRole('tab', { name: /^Propositions/ }).click();
      await expect(next).toContainText('Livraison en retard');
    });
  } finally {
    await app.close();
  }
});
