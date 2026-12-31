/**
 * D-588 — canal de discussion dans l'application assemblée, contre un serveur simulé local : canal relié depuis « Nouvelle
 * connexion », point d'avancement envoyé depuis les communications après aperçu et accord. Le détail (six outils, refus, trace)
 * est prouvé par `tests/integration/connectors-canaux.test.ts`.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { SECRET, startSimulatedChannels } from '../helpers/simulated/channel-server';
import { launch, sandbox, shot } from './app';
import { nouvelleConnexion } from './helpers/connecteurs';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

test('canal : relié, message montré, accepté puis envoyé', async () => {
  const sim = await startSimulatedChannels();
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace canaux');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace canaux'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace canaux');
    await page.evaluate(async () => {
      const bridge = (globalThis as unknown as { projectOs: { invoke: (m: string, p: unknown) => Promise<unknown> } }).projectOs;
      await bridge.invoke('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    });
    await rubrique(page, 'Connecteurs');
    await nouvelleConnexion(page, 'canal');
    const section = page.getByRole('region', { name: 'Canaux de discussion' });
    await section.getByLabel('Outil').selectOption('slack');
    await section.getByLabel('Nom du canal').fill('Équipe projet');
    await section.getByLabel('Adresse du webhook').fill(sim.address('slack'));
    await section.getByRole('button', { name: 'Relier le canal' }).click();
    const coffre = page.getByRole('dialog', { name: 'Créer le coffre à mots de passe' });
    const card = section.locator('[data-channel="Équipe projet"]');
    await expect(coffre.or(card)).toBeVisible();
    if (await coffre.isVisible()) {
      await coffre.getByLabel(/^Mot de passe du coffre/).fill('coffre-canaux-essai');
      await coffre.getByLabel('Confirmer le mot de passe du coffre').fill('coffre-canaux-essai');
      await coffre.getByRole('button', { name: 'Créer le coffre' }).click();
    }
    await expect(card).toContainText('Adresse enregistrée');
    await expect(page.locator('body')).not.toContainText(SECRET);
    await shot(page, 'd588-canaux');

    // D-1350 : coupés d'office ; l'accord se donne sur un exemple, puis la destination et les informations restent écrites.
    await card.getByRole('button', { name: 'Prévenir automatiquement…' }).click();
    const avis = page.getByRole('dialog', { name: 'Prévenir « Équipe projet » automatiquement' });
    await expect(avis).toContainText('Slack, 127.0.0.1');
    await expect(avis.locator('[data-channel-information]')).not.toContainText('responsable');
    await avis.getByLabel('Son responsable change').check();
    await expect(avis.locator('[data-channel-information]')).toContainText('responsable');
    await avis.getByRole('button', { name: 'Voir un exemple' }).click();
    await expect(avis.locator('[data-channel-example]')).toContainText('Élément d’exemple');
    await expect(avis.getByRole('button', { name: 'Activer les avis' })).toBeDisabled();
    await avis.getByLabel(/J’accepte/).check();
    await shot(page, 'd1350-accord');
    await avis.getByRole('button', { name: 'Activer les avis' }).click();
    await expect(avis).toBeHidden();
    await expect(card).toContainText('Avis automatiques en marche');
    await expect(card).toContainText('le nom de son responsable');
    expect(sim.received).toEqual([]);
    await page.evaluate(async () => {
      const bridge = (globalThis as unknown as { projectOs: { invoke: (m: string, p: unknown) => Promise<{ data?: { id: string }[] } & { id: string }[]> } }).projectOs;
      const listed = await bridge.invoke('projects.list', {});
      await bridge.invoke('items.create', { projectId: (listed.data ?? listed)[0]!.id, typeKey: 'action', title: 'Commander le matériel' });
    });
    await expect(card).toContainText('1 élément changé attend');
    await shot(page, 'd1350-en-marche');
    await card.getByRole('button', { name: 'Envoyer maintenant' }).click();
    await expect.poll(() => sim.received.length).toBe(1);
    expect(sim.received[0]!.raw).toContain('Commander le matériel');
    // Panne sans réponse sûre : comptée sur la carte et dans « Rappels », jusqu'à « J'ai vu » (D-1488).
    sim.next = { status: 502 };
    await page.evaluate(async () => {
      const bridge = (globalThis as unknown as { projectOs: { invoke: (m: string, p: unknown) => Promise<{ data?: { id: string }[] } & { id: string }[]> } }).projectOs;
      const listed = await bridge.invoke('projects.list', {});
      await bridge.invoke('items.create', { projectId: (listed.data ?? listed)[0]!.id, typeKey: 'action', title: 'Réserver la salle' });
    });
    await card.getByRole('button', { name: 'Envoyer maintenant' }).click();
    await expect(card).toContainText('1 élément changé n’a peut-être pas été annoncé : regardez le canal.');
    await shot(page, 'd1488-carte');
    await page.getByRole('button', { name: /^Rappels/ }).first().click();
    const unsure = page.getByTestId('reminders-auto-unsure');
    await expect(unsure).toContainText('Avis automatiques à vérifier (1)');
    await shot(page, 'd1488-rappels');
    await unsure.getByRole('button', { name: 'J’ai vu : Équipe projet' }).click();
    await expect(unsure).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(card).not.toContainText('peut-être pas été annoncé');
    // L'outil refuse : les avis s'arrêtent, et « Rappels » le dit.
    sim.next = { status: 404 };
    await page.evaluate(async () => {
      const bridge = (globalThis as unknown as { projectOs: { invoke: (m: string, p: unknown) => Promise<{ data?: { id: string }[] } & { id: string }[]> } }).projectOs;
      const listed = await bridge.invoke('projects.list', {});
      await bridge.invoke('items.create', { projectId: (listed.data ?? listed)[0]!.id, typeKey: 'action', title: 'Deuxième action' });
    });
    await card.getByRole('button', { name: 'Envoyer maintenant' }).click();
    await expect(card).toContainText('Avis automatiques arrêtés');
    await page.getByRole('button', { name: /^Rappels/ }).first().click();
    await expect(page.getByTestId('reminders-auto-stops')).toContainText('Équipe projet');
    await shot(page, 'd1350-rappels');
    await page.keyboard.press('Escape');
    await card.getByRole('button', { name: 'Laisser arrêté' }).click();
    await expect(card).not.toContainText('Avis automatiques arrêtés');
    sim.received.length = 0;

    await ouvrirProjet(page, 'Refonte intranet');
    await ongletProjet(page, 'Communications');
    await page.getByRole('button', { name: 'Envoyer dans un canal…' }).click();
    const box = page.getByRole('dialog', { name: 'Envoyer dans un canal' });
    await box.getByRole('button', { name: 'Voir le message' }).click();
    await expect(box.locator('[data-channel-readable]')).toContainText('Point d’avancement — Refonte intranet');
    await expect(box.getByRole('button', { name: 'Envoyer', exact: true })).toBeDisabled();
    expect(sim.received).toEqual([]);
    await box.getByLabel(/J’accepte/).check();
    await shot(page, 'd588-canal-apercu');
    // Réponse coupée après un double clic, un clic sur le fond et Échap : un seul envoi, et la fenêtre reste pour dire l'issue.
    sim.next = 'cut';
    sim.delayMs = 800;
    await box.getByRole('button', { name: 'Envoyer', exact: true }).dblclick();
    await expect(box.getByRole('button', { name: 'Envoi en cours…' })).toBeDisabled();
    await page.mouse.click(5, 5);
    await page.keyboard.press('Escape');
    await expect(box).toContainText(/issue inconnue|sans réponse|a peut-être/i);
    expect(sim.received).toHaveLength(1);
    sim.received.length = 0;
    sim.delayMs = 0;
    // Le même contenu ne repart pas aussitôt après une issue inconnue : un autre message, lui, part.
    await box.getByLabel('Contenu').selectOption({ label: 'Texte libre' });
    await box.getByLabel('Texte').fill('Refonte intranet : point à midi');
    await box.getByRole('button', { name: 'Voir le message' }).click();
    await box.getByLabel(/J’accepte/).check();
    await box.getByRole('button', { name: 'Envoyer', exact: true }).click();
    await expect(box).toBeHidden();
    expect(sim.received).toHaveLength(1);
    expect(sim.received[0]!.raw).toContain('Refonte intranet');
  } finally {
    await app.close();
    await sim.close();
  }
});
