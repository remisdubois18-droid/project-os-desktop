/**
 * Brouillon du compte rendu changé ailleurs (transcription, sondage, régénération) pendant que la personne écrit : rien de ce qu'elle a tapé
 * ne se perd, et son enregistrement n'efface pas l'autre écriture. Suite de la recette Windows du 22/12/2026 ; l'enregistrement sans cesser
 * d'écrire (Ctrl+S) est dans `mandat-suites-cr.spec.ts`.
 */
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { MeetingDetail } from '../../src/core/contracts/api/meetings';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

type Fenetre = { projectOs: ProjectOsBridge; document: { querySelector(s: string): { click(): void } | null } };

/** Écrit dans le brouillon comme un autre écran ; `puisEnregistrer` : le bouton de la personne est cliqué avant que l'écran soit relu. */
async function ecrireAilleurs(page: Page, meetingId: string, textes: Record<string, string>, puisEnregistrer = false) {
  await page.evaluate(
    async ({ meetingId, textes, puisEnregistrer }) => {
      const f = globalThis as unknown as Fenetre;
      const appel = async (methode: string, params: unknown) => {
        const r = await f.projectOs.invoke(methode as never, params as never);
        if (!r.ok) throw new Error(r.error.message);
        return r.data as unknown;
      };
      const { minutesDraft } = (await appel('meetings.get', { meetingId })) as MeetingDetail;
      const ecriture = appel('meetings.saveMinutesDraft', { meetingId, rev: minutesDraft!.rev, sections: Object.entries(textes).map(([key, body]) => ({ key, body })) });
      if (puisEnregistrer) f.document.querySelector('.meetings-minutes [data-shortcut="save"]')!.click();
      await ecriture;
    },
    { meetingId, textes, puisEnregistrer },
  );
}

test('brouillon changé ailleurs pendant la frappe : deux écritures réunies, saisie proposée tant que la personne n’a pas répondu', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Frappe');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Frappe'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Portail');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await page.getByRole('dialog').getByLabel('Objet').fill('Comité');
  await page.getByRole('dialog').getByRole('button', { name: 'Planifier' }).click();
  const m = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await m.getByRole('tab', { name: 'Compte rendu' }).click();
  await m.getByRole('button', { name: 'Commencer le compte rendu' }).click();
  const zones = m.locator('.meetings-minutes-sections textarea');
  await expect(zones.nth(1)).toBeVisible();
  const cle = async (n: number) => (await zones.nth(n).getAttribute('id'))!.replace(/^meetings-min-/, '');
  const [k1, k2] = [await cle(0), await cle(1)];
  const meetingId = await page.evaluate(async () => {
    const f = globalThis as unknown as Fenetre;
    const projets = await f.projectOs.invoke('projects.list', {});
    const items = projets.ok ? await f.projectOs.invoke('items.list', { projectId: (projets.data as { id: string }[])[0]!.id }) : projets;
    if (!items.ok) throw new Error(items.error.message);
    return (items.data as { id: string; ref: string }[]).find((i) => i.ref === 'R-1')!.id;
  });
  const enregistrer = m.getByRole('button', { name: 'Enregistrer les corrections' });
  const bandeau = m.locator('.meetings-recovered');

  // Trois lignes enregistrées, puis deux écritures dans la même section : la personne change la première, un autre écran la dernière.
  await zones.nth(0).fill('Un\nDeux\nTrois');
  await enregistrer.click();
  await expect(enregistrer).toBeDisabled();
  await zones.nth(0).fill('Un, corrigé\nDeux\nTrois');
  await ecrireAilleurs(page, meetingId, { [k1]: 'Un\nDeux\nTrois, ajouté ailleurs' }, true);
  await expect(zones.nth(0)).toHaveValue('Un, corrigé\nDeux\nTrois, ajouté ailleurs');
  await expect(enregistrer).toBeDisabled();
  await expect(bandeau).toHaveCount(0);

  // Une saisie pas encore enregistrée passe au bandeau quand le brouillon change ; écrire et enregistrer ailleurs ne l'efface pas.
  await zones.nth(1).fill('Saisie en cours');
  await ecrireAilleurs(page, meetingId, { [k2]: 'Écrit ailleurs' });
  await expect(zones.nth(1)).toHaveValue('Écrit ailleurs');
  await expect(bandeau).toBeVisible();
  await zones.nth(0).fill('Repris');
  await page.keyboard.press('Control+s');
  await page.keyboard.type(' et continué', { delay: 15 });
  await expect(zones.nth(0)).toHaveValue('Repris et continué');
  await expect(bandeau).toBeVisible();
  await enregistrer.click();
  await expect(enregistrer).toBeDisabled();

  // Écran quitté sans répondre : toujours proposée au retour, puis reprise.
  await m.getByRole('tab', { name: 'Tenue' }).click();
  await m.getByRole('tab', { name: 'Compte rendu' }).click();
  await expect(zones.nth(0)).toHaveValue('Repris et continué');
  await m.getByRole('button', { name: 'Reprendre la saisie' }).click();
  await expect(bandeau).toHaveCount(0);
  await expect(zones.nth(1)).toHaveValue('Saisie en cours');
  await enregistrer.click();
  await expect(enregistrer).toBeDisabled();
  await m.getByRole('tab', { name: 'Tenue' }).click();
  await m.getByRole('tab', { name: 'Compte rendu' }).click();
  await expect(zones.nth(1)).toHaveValue('Saisie en cours');
  await expect(bandeau).toHaveCount(0);
  await app.close();
});
