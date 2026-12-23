/**
 * Mandat D-288, tranche envois (L2bis-A7, L2bis-E7, E5 sans donnée nouvelle) — dans l'application assemblée, contre un
 * relais SMTP simulé local qui n'offre que `AUTH LOGIN` (`tests/helpers/simulated/mandat-envois-relais.ts`). Aucun compte
 * réel : ce parcours prouve l'écran et le circuit du produit, pas un relais d'organisation réel (Q12).
 *
 * Parcours de Claire : elle relie depuis la page « Connecteurs » une messagerie **d'envoi seul** (sans boîte à lire) et la
 * teste ; dans la réunion, elle envoie le compte rendu publié ; le bloc « Envois » montre l'envoi (destinataires, issue,
 * version envoyée). Panne : le relais refuse d'acheminer vers une adresse extérieure, refus nommé, rien n'est remis, l'envoi
 * en échec paraît dans la liste. Puis elle reprend d'un clic les destinataires du premier envoi dans le formulaire.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { startSimulatedRelay } from '../helpers/simulated/mandat-envois-relais';
import { ensureTestVault, isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { nouvelleConnexion } from './helpers/connecteurs';
import { deplierOutilsReunion } from './helpers/blocs-replies';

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

/** Un accord ne vaut que dans la minute de son aperçu (règle du produit) : pas d'aperçu dans les 15 dernières secondes. */
async function awayFromMinuteEnd(): Promise<void> {
  const seconds = new Date().getSeconds();
  if (seconds >= 45) await new Promise((r) => setTimeout(r, (61 - seconds) * 1000));
}

test('messagerie d’envoi seul (AUTH LOGIN) ; envois de la réunion ; relais refusé ; reprise des destinataires', async () => {
  const relay = await startSimulatedRelay();
  relay.mechanisms = ['LOGIN'];
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace envois');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace envois'));
    await page.getByLabel('Votre nom').fill('Claire Essai');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace envois');
    await ensureTestVault(page);
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Intranet', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité de suivi', date: isoToday() });
    await api(page, 'meetings.generateMinutes', { meetingId: meeting.id });
    await api(page, 'meetings.publishMinutes', { meetingId: meeting.id });

    // 1. Messagerie d'envoi seul reliée depuis l'écran : aucune boîte demandée.
    await rubrique(page, 'Connecteurs');
    const section = page.getByRole('region', { name: 'Messagerie' });
    await nouvelleConnexion(page, 'messagerie');
    await section.getByLabel('Nom du compte').fill('Relais de la structure');
    await section.getByLabel('Envoi seul (relais de l’organisation, sans boîte à lire)').check();
    await expect(section.getByLabel('Serveur IMAP')).toHaveCount(0);
    await expect(section.getByLabel('Boîte lue')).toHaveCount(0);
    await section.getByLabel('Identifiant').fill(relay.user);
    await section.getByLabel('Serveur SMTP').fill('127.0.0.1');
    await section.getByLabel('Port SMTP').fill(String(relay.port));
    await section.getByLabel('Sécurité SMTP').selectOption('none');
    await section.getByLabel('Adresse d’expéditeur').fill('projet@exemple.test');
    await section.getByRole('button', { name: 'Créer le compte' }).click();
    const card = section.locator('[data-mail-account="Relais de la structure"]');
    await expect(card.locator('[data-mail-kind="envoi-seul"]')).toContainText(`envoi seul par 127.0.0.1:${relay.port} (none) depuis projet@exemple.test ; aucune boîte lue`);
    await expect(card.getByRole('button', { name: 'Lire les derniers messages' })).toHaveCount(0);
    await card.getByLabel('Mot de passe (d’application)').fill(relay.password);
    await card.getByRole('button', { name: 'Enregistrer dans le coffre' }).click();
    const saved = section.locator('[data-mail-account="Relais de la structure"]');
    await expect(saved).toContainText('Mot de passe enregistré');
    await saved.getByRole('button', { name: 'Tester' }).click();
    await expect(saved.locator('[data-mail-test="oui"]')).toContainText('SMTP : Serveur d’envoi joint et identification acceptée');
    await expect(saved.locator('[data-mail-test]')).toHaveCount(1);
    expect(relay.log).toContain('AUTH LOGIN');
    expect(relay.received).toHaveLength(0);
    await shot(page, 'mandat-envois-01-envoi-seul', { hideNotifications: true });
    // Relais ouvert à ce poste, sans identifiant : aucun mot de passe demandé, le test joint le relais sans identification.
    relay.open = true;
    await api(page, 'connectors.mailCreate', { projectId: project.id, label: 'Relais ouvert', smtp: { host: '127.0.0.1', port: relay.port, security: 'none', username: '', from: 'projet@exemple.test' } });
    const open = section.locator('[data-mail-account="Relais ouvert"]');
    await expect(open).toContainText('Sans identification');
    await expect(open.getByLabel('Mot de passe (d’application)')).toHaveCount(0);
    await expect(open.getByRole('button', { name: 'Enregistrer dans le coffre' })).toHaveCount(0);
    await open.getByRole('button', { name: 'Tester' }).click();
    await expect(open.locator('[data-mail-test="oui"]')).toContainText('sans identification (relais ouvert à ce poste)');
    relay.open = false;
    await api(page, 'connectors.mailArchive', { id: (await api<{ id: string; label: string; rev: number }[]>(page, 'connectors.mailAccounts', { projectId: project.id })).find((x) => x.label === 'Relais ouvert')!.id, rev: 1 });

    // 2. Dans la réunion : envoi du compte rendu par ce relais.
    await ouvrirProjet(page, 'Intranet');
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.locator('.meetings-row[data-item-ref="R-1"]').click();
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    await expect(page.locator('.meetings-meeting[data-meeting-ref="R-1"]')).toBeVisible();
    await expect(page.locator('[data-meeting-sends]')).toHaveCount(0);
    const panel = page.locator('[data-mailsend-meeting]');
    await expect(panel).toContainText('Envoi par : Messagerie du projet — Relais de la structure (projet@exemple.test)');
    const sendNow = async (to: string) => {
      await panel.getByLabel('Destinataires').fill(to);
      await panel.getByLabel('Format de la pièce jointe').selectOption('html');
      await awayFromMinuteEnd();
      await panel.getByRole('button', { name: 'Voir le message exact' }).click();
      const preview = panel.getByLabel('Message exact');
      await preview.getByLabel('J’accepte que ce message et sa pièce jointe soient envoyés à ces destinataires.').check();
      await preview.getByRole('button', { name: 'Envoyer', exact: true }).click();
    };
    await sendNow('claire@exemple.test, marie.martin@exemple.test');
    await expect(panel.locator('[data-send-mail-sent]')).toContainText('envoyé avec la pièce jointe CR-R-1-v1.html');
    expect(relay.received).toHaveLength(1);
    expect(relay.received[0]!.to).toEqual(['claire@exemple.test', 'marie.martin@exemple.test']);

    // 3. Le bloc « Envois » montre l'envoi : destinataires, issue, version envoyée.
    const block = page.locator('[data-meeting-sends]');
    await expect(block.getByRole('heading', { name: 'Envois (1)' })).toBeVisible();
    const first = block.locator('[data-meeting-send="sent"]');
    await expect(first).toContainText('Messagerie du projet — Relais de la structure, courriel « Compte rendu — Comité de suivi »');
    await expect(first.locator('[data-send-recipients]')).toHaveText('Destinataires : claire@exemple.test, marie.martin@exemple.test');
    await expect(first.locator('[data-send-minutes]')).toHaveText('Compte rendu envoyé : version 1 (CR-R-1-v1.html)');

    // 4. Panne : le relais refuse d'acheminer vers une adresse extérieure ; refus nommé, rien n'est remis, échec listé.
    relay.relayDenied = ['externe@autre.test'];
    await sendNow('externe@autre.test');
    await expect(panel.getByRole('alert')).toContainText('Destinataire « externe@autre.test » : relais refusé par le serveur SMTP (550 « 5.7.1 Relaying denied »)');
    expect(relay.received).toHaveLength(1);
    await expect(block.getByRole('heading', { name: 'Envois (2)' })).toBeVisible();
    await expect(block.locator('[data-meeting-send="failed"] [data-send-outcome]')).toContainText('échec : Destinataire « externe@autre.test » : relais refusé');
    await shot(page, 'mandat-envois-02-envois-reunion', { hideNotifications: true });

    // 5. Reprise d'un clic des destinataires du premier envoi : le champ est rempli, rien ne part sans aperçu ni accord.
    await panel.getByLabel('Destinataires').fill('');
    await first.getByRole('button', { name: 'Reprendre ces destinataires' }).click();
    await expect(panel.getByLabel('Destinataires')).toHaveValue('claire@exemple.test, marie.martin@exemple.test');
    // US-021 (D-353) : le panneau « Inviter par la messagerie du projet » reprend aussi les destinataires (invités).
    await expect(block.locator('[data-send-reused]')).toContainText('Destinataires repris dans : Inviter par la messagerie du projet, Envoyer le compte rendu (messagerie du projet).');
    await expect(page.locator('[data-mailsend-invite]').getByLabel('Invités')).toHaveValue('claire@exemple.test, marie.martin@exemple.test');
    await expect(panel.getByLabel('Message exact')).toHaveCount(0);
    expect(relay.received).toHaveLength(1);
    // Rien n'est gardé par l'écran.
    const stored = await page.evaluate(() => JSON.stringify({ ...globalThis.localStorage }) + JSON.stringify({ ...globalThis.sessionStorage }));
    expect(stored).not.toContain('exemple.test');
    // Le mot de passe n'a jamais circulé en clair (AUTH LOGIN : base64), et n'est dans aucune trace.
    expect(relay.log.join('\n')).not.toContain(relay.password);
    const traces = await api<{ meetingId: string | null }[]>(page, 'connectors.mailSends', { id: (await api<{ id: string }[]>(page, 'connectors.mailAccounts', { projectId: project.id }))[0]!.id });
    expect(traces.map((t) => t.meetingId)).toEqual([meeting.id, meeting.id]);
    expect(JSON.stringify(traces)).not.toContain(relay.password);
  } finally {
    await app.close();
    await relay.close();
  }
});
