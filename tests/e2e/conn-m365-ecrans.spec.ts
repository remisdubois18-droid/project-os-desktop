/**
 * Chantier CONN-M365-2 — Microsoft 365 à l'écran, dans l'application assemblée (UC-39, UC-29, UC-32), contre le faux
 * fournisseur d'identité et le faux serveur Graph locaux (`tests/fixtures/conn-m365/simulated-m365.ts`). Aucun compte
 * réel : ce parcours ne prouve pas le service de Microsoft, seulement les écrans et le circuit du produit.
 *
 * Premier parcours (espace individuel) : page « Connecteurs » → panneau « Outlook et Microsoft 365 » → compte créé
 * (adresses du faux serveur saisies dans le formulaire) → connexion (l'adresse d'autorisation est lue à l'écran et
 * ouverte par l'essai : le produit n'ouvre pas encore le navigateur, demande M365-D1) → test → relevé d'agenda, choix
 * ligne à ligne, réunion créée → écran d'une réunion, panneau « Outlook » : invitation, courriel, courriel avec le
 * compte rendu publié joint → déconnexion, retrait.
 *
 * Second parcours (espace d'équipe) : un Responsable de projet voit « Connecteurs », ne voit pas le compte de
 * l'Administrateur, relie le sien, envoie le compte rendu de son projet ; l'Administrateur voit les deux comptes.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { startSimulatedM365, type SimulatedM365 } from '../fixtures/conn-m365/simulated-m365';
import { ensureTestVault, isoToday, launch, sandbox, sansCodeSurCePoste, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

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

async function stubSaveDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });

async function createSpace(page: Page, folder: string, name: string) {
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(folder);
  await page.getByLabel('Votre nom').fill('Camille Essai');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
  await ensureTestVault(page);
}

/** Projet, réunion R-1 du jour et une version publiée de son compte rendu, par l'API (ce n'est pas l'objet du parcours). */
async function projectWithPublishedMinutes(page: Page, name: string) {
  const project = await api<{ id: string }>(page, 'projects.create', { name, methodKey: 'builtin.simple' });
  const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: `Comité ${name}`, date: isoToday() });
  await api(page, 'meetings.generateMinutes', { meetingId: meeting.id });
  await api(page, 'meetings.publishMinutes', { meetingId: meeting.id });
  return { project, meeting };
}

/** Compte créé à l'écran, connecté en ouvrant depuis l'essai l'adresse d'autorisation montrée par le produit. */
async function addAndConnect(page: Page, sim: SimulatedM365, label: string) {
  const panel = page.locator('[data-m365-panel]');
  await panel.getByRole('button', { name: 'Ajouter un compte Microsoft 365' }).click();
  await panel.getByLabel('Nom du compte').fill(label);
  await panel.getByLabel('Identifiant d’application (client)').fill(sim.clientId);
  await panel.getByLabel('Annuaire (locataire)').fill(sim.tenant);
  // Adresses du faux serveur : dans le bloc replié « Adresses (nuage national ou souverain) », comme pour un nuage souverain.
  const addresses = panel.locator('details').filter({ hasText: 'Adresses (nuage national ou souverain)' });
  if ((await addresses.getAttribute('open')) === null) await addresses.locator('summary').click();
  await panel.getByLabel('Adresse de connexion', { exact: true }).fill(sim.authority);
  await panel.getByLabel('Adresse de Microsoft Graph').fill(sim.graph);
  // Ce que le service informatique doit déclarer est montré avant la création.
  await expect(panel.locator('[data-m365-requirements]')).toContainText('http://localhost');
  await expect(panel.locator('[data-m365-requirements]')).toContainText('Mail.Send');
  await panel.getByRole('button', { name: 'Créer le compte' }).click();
  const card = panel.locator(`[data-m365-account="${label}"]`);
  await expect(card).toContainText('Non connecté');
  await card.getByRole('button', { name: 'Se connecter' }).click();
  // Le produit n'ouvre pas le navigateur (M365-D1) : l'adresse est montrée, à ouvrir ou à copier.
  await expect(card.locator('[data-m365-pending]')).toContainText('Ouvrez l’adresse ci-dessous dans votre navigateur');
  const url = await card.getByLabel('Adresse de connexion à ouvrir dans le navigateur').inputValue();
  expect(url.startsWith(`${sim.authority}/${sim.tenant}/oauth2/v2.0/authorize?`)).toBe(true);
  expect((await sim.approve(url)).status).toBe(200);
  await expect(card).toContainText('Connecté', { timeout: 15_000 });
  await expect(card).toContainText('Camille Essai — camille.essai@exemple.test');
  return card;
}

/**
 * Un accord ne vaut que dans la minute de son aperçu (règle du produit, heure du poste) : l'essai ne demande pas un
 * aperçu dans les quinze dernières secondes d'une minute, sans quoi l'envoi qui suit tomberait dans la minute d'après
 * et serait refusé à juste titre (vu une fois à la relance 1 : aperçu à 00:55, envoi à 00:56).
 */
async function awayFromMinuteEnd(): Promise<void> {
  const seconds = new Date().getSeconds();
  if (seconds >= 45) await new Promise((r) => setTimeout(r, (61 - seconds) * 1000));
}

async function openMeeting(page: Page, projectName: string) {
  await page.locator('.sidebar-sub').getByRole('button', { name: projectName }).click();
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  const outlook = page.locator('[data-m365-meeting]');
  await expect(outlook.getByRole('heading', { name: 'Outlook' })).toBeVisible();
  return outlook;
}

/** Courriel avec la dernière version publiée du compte rendu jointe (Word), de l'aperçu à l'envoi. */
async function sendMinutes(outlook: ReturnType<Page['locator']>, to: string) {
  const mail = outlook.locator('[data-m365-mail]');
  await mail.getByLabel('Destinataires').fill(to);
  await mail.getByLabel('Texte', { exact: true }).fill('Bonjour,\nveuillez trouver le compte rendu en pièce jointe.');
  await expect(mail.getByLabel('Compte rendu à joindre')).toContainText('Version 1');
  await expect(mail.getByLabel('Format de la pièce jointe')).toHaveValue('docx');
  await awayFromMinuteEnd();
  await mail.getByRole('button', { name: 'Voir le message exact' }).click();
  const preview = mail.getByLabel('Message exact');
  await expect(preview.locator('[data-m365-piece]')).toContainText(/Pièce jointe : CR-R-1-v1\.docx — document Word, version 1 du compte rendu publié, .* octets, empreinte SHA-256 [0-9a-f]{64}/);
  await expect(preview.locator('pre')).toContainText('Content-Type: multipart/mixed');
  await expect(preview.locator('pre')).toContainText('[contenu de la pièce jointe, encodé en base64 : non affiché ici]');
  // La case d'accord vient après l'aperçu ; sans elle, rien ne part.
  await expect(preview.getByRole('button', { name: 'Envoyer', exact: true })).toBeDisabled();
  await preview.getByLabel('J’accepte que ce message et sa pièce jointe soient envoyés à ces destinataires depuis mon compte.').check();
  await preview.getByRole('button', { name: 'Envoyer', exact: true }).click();
  await expect(mail.getByRole('status').filter({ hasText: 'envoyé avec la pièce jointe CR-R-1-v1.docx' })).toBeVisible();
}

test('Microsoft 365 à l’écran : connexion, agenda, invitation, courriel et compte rendu joint (serveur simulé)', async () => {
  const sim = await startSimulatedM365();
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createSpace(page, join(s.workspaces, 'M365'), 'Espace M365');
    const { project } = await projectWithPublishedMinutes(page, 'Intranet');

    // 1. Page « Connecteurs » : le panneau est visible, vide.
    await nav(page).getByRole('button', { name: 'Connecteurs', exact: true }).click();
    const panel = page.locator('[data-m365-panel]');
    await expect(panel.getByRole('heading', { name: 'Outlook et Microsoft 365' })).toBeVisible();
    await expect(panel).toContainText('Aucun compte Microsoft 365 sur ce poste');
    expect(sim.idpLog).toHaveLength(0);

    // 2. Création, connexion, test.
    const card = await addAndConnect(page, sim, 'Compte de Camille');
    await card.scrollIntoViewIfNeeded();
    await shot(page, 'conn-m365-01-compte-connecte', { hideNotifications: true });
    await card.getByRole('button', { name: 'Tester' }).click();
    await expect(card.locator('[data-m365-test="oui"]')).toHaveCount(2);
    // Aucun jeton à l'écran.
    const screen = await page.locator('body').innerText();
    for (const token of sim.issued) expect(screen).not.toContain(token);

    // 3. Relevé d'agenda : un événement normal, un privé (écarté) ; rien n'est retenu d'office.
    const today = isoToday();
    sim.events.push(
      { id: 'AAMk-1', iCalUId: 'uid-outlook-1', subject: 'Atelier de cadrage fictif', start: { dateTime: `${today}T09:30:00.0000000` }, end: { dateTime: `${today}T10:30:00.0000000` } },
      { id: 'AAMk-2', iCalUId: 'uid-outlook-2', subject: 'Rendez-vous médical fictif', sensitivity: 'private', start: { dateTime: `${today}T12:00:00.0000000` }, end: { dateTime: `${today}T12:30:00.0000000` } },
    );
    const agendaFile = join(s.root, 'agenda-outlook.ics');
    await stubSaveDialog(app, agendaFile);
    const agenda = card.locator('[data-m365-agenda]');
    await agenda.getByLabel('Projet').selectOption({ label: 'Intranet' });
    await agenda.getByLabel('Du', { exact: true }).fill(today);
    await agenda.getByLabel('Au', { exact: true }).fill(today);
    await agenda.getByRole('button', { name: 'Choisir le fichier du relevé…' }).click();
    await expect(agenda).toContainText(agendaFile);
    await agenda.getByRole('button', { name: 'Lire mon agenda' }).click();
    const reading = agenda.locator('[data-m365-reading]');
    await expect(reading).toContainText('1 événement lu');
    await expect(reading.locator('[data-m365-withheld]')).toContainText('1 événement privé, personnel ou confidentiel écarté');
    await expect(reading).not.toContainText('Rendez-vous médical fictif');
    await expect(reading).toContainText('Rien n’est retenu pour l’instant');
    const before = await api<{ title: string }[]>(page, 'items.list', { projectId: project.id });
    expect(before.map((i) => i.title)).not.toContain('Atelier de cadrage fictif');
    await reading.getByLabel('Retenir « Atelier de cadrage fictif »').check();
    await expect(reading).toContainText('Nouvelle réunion');
    await reading.getByLabel(/J’accepte que 1 réunion soit ajoutée ou mise à jour dans ce projet/).check();
    await reading.getByRole('button', { name: 'Ajouter au projet' }).click();
    await expect(agenda.getByRole('status').filter({ hasText: '1 réunion ajoutée ou mise à jour dans le projet' })).toBeVisible();
    const after = await api<{ title: string }[]>(page, 'items.list', { projectId: project.id });
    expect(after.map((i) => i.title)).toContain('Atelier de cadrage fictif');
    expect(existsSync(agendaFile)).toBe(true);

    // 4. Écran de la réunion : panneau « Outlook » ; invitation avec aperçu exact et accord.
    const outlook = await openMeeting(page, 'Intranet');
    await expect(outlook).toContainText('Depuis le compte camille.essai@exemple.test');
    const invite = outlook.locator('[data-m365-invite]');
    await expect(invite.getByLabel('Objet')).toHaveValue('Comité Intranet');
    await invite.getByLabel('Début').fill('14:00');
    await invite.getByLabel('Fin', { exact: true }).fill('15:00');
    await invite.getByLabel('Invités').fill('alice@exemple.test, bruno@exemple.test');
    await awayFromMinuteEnd();
    await invite.getByRole('button', { name: 'Voir l’invitation exacte' }).click();
    const invitation = invite.getByLabel('Invitation exacte');
    await expect(invitation).toContainText('2 invités : alice@exemple.test, bruno@exemple.test');
    expect(sim.created).toHaveLength(0);
    await invitation.getByLabel('J’accepte que cette invitation soit envoyée à ces personnes depuis mon compte.').check();
    await invitation.getByRole('button', { name: 'Envoyer l’invitation' }).click();
    await expect(invite.getByRole('status').filter({ hasText: 'Invitation « Comité Intranet » envoyée.' })).toBeVisible();
    expect(sim.created).toHaveLength(1);
    expect(sim.created[0]).toMatchObject({ subject: 'Comité Intranet' });

    // 5. Courriel en texte seul (pièce écartée), puis courriel avec le compte rendu publié joint.
    const mail = outlook.locator('[data-m365-mail]');
    await mail.getByLabel('Destinataires').fill('alice@exemple.test');
    await mail.getByLabel('Texte', { exact: true }).fill('Bonjour, un mot avant le comité.');
    await mail.getByLabel('Compte rendu à joindre').selectOption({ label: 'Ne rien joindre' });
    await awayFromMinuteEnd();
    await mail.getByRole('button', { name: 'Voir le message exact' }).click();
    const plain = mail.getByLabel('Message exact');
    await expect(plain).toContainText('sans pièce jointe');
    await expect(plain.locator('[data-m365-piece]')).toHaveCount(0);
    await plain.getByLabel('J’accepte que ce message soit envoyé à ces destinataires depuis mon compte.').check();
    await plain.getByRole('button', { name: 'Envoyer', exact: true }).click();
    await expect(mail.getByRole('status').filter({ hasText: 'envoyé.' })).toBeVisible();
    expect(sim.mails).toHaveLength(1);
    expect(sim.mails[0]).not.toContain('multipart/mixed');

    await mail.getByLabel('Compte rendu à joindre').selectOption({ index: 0 });
    await sendMinutes(outlook, 'alice@exemple.test, bruno@exemple.test');
    await shot(page, 'conn-m365-02-compte-rendu-joint', { hideNotifications: true });
    expect(sim.mails).toHaveLength(2);
    expect(sim.mails[1]).toContain('Content-Type: multipart/mixed');
    expect(sim.mails[1]).toContain('Content-Disposition: attachment; filename="CR-R-1-v1.docx"');
    expect(sim.mails[1]).toMatch(/^To: alice@exemple\.test, bruno@exemple\.test\r$/m);
    // Les envois de la réunion sont listés, pièce nommée.
    await expect(page.locator('[data-meeting-sends] [data-send-route="outlook"]').first()).toContainText('Compte rendu envoyé : version 1 (CR-R-1-v1.docx)');
    // Tout est parti avec le jeton d'accès du compte, jamais ailleurs que sur le faux serveur Graph.
    expect(sim.graphLog.every((l) => l.authorization === `Bearer ${sim.issued[0]}`)).toBe(true);

    // Réunion sans compte rendu publié : le panneau le dit, et le courriel partirait sans pièce.
    await api(page, 'meetings.schedule', { projectId: project.id, title: 'Atelier sans compte rendu', date: isoToday() });
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.locator('.meetings-row').filter({ hasText: 'Atelier sans compte rendu' }).click();
    const bare = page.locator('[data-m365-meeting] [data-m365-mail]');
    await expect(bare.locator('[data-m365-no-minutes]')).toContainText('Publiez le compte rendu avant de l’envoyer en pièce jointe');
    await expect(bare.getByLabel('Compte rendu à joindre')).toHaveCount(0);

    // 6. Déconnexion puis retrait, depuis « Connecteurs ».
    await nav(page).getByRole('button', { name: 'Connecteurs', exact: true }).click();
    const again = page.locator('[data-m365-account="Compte de Camille"]');
    await again.getByRole('button', { name: 'Déconnecter' }).click();
    await expect(again).toContainText('Non connecté');
    await again.getByRole('button', { name: 'Retirer le compte' }).click();
    await expect(page.locator('[data-m365-panel]')).toContainText('Aucun compte Microsoft 365 sur ce poste');
    // Compte retiré : le panneau « Outlook » de la réunion ne rend plus rien.
    await page.locator('.sidebar-sub').getByRole('button', { name: 'Intranet' }).click();
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.locator('.meetings-row[data-item-ref="R-1"]').click();
    await expect(page.locator('.meetings-meeting[data-meeting-ref="R-1"]')).toBeVisible();
    await expect(page.locator('[data-m365-meeting]')).toHaveCount(0);
  } finally {
    await app.close();
    await sim.close();
  }
});

test('Microsoft 365 à l’écran : un Responsable de projet relie son compte et envoie le compte rendu de son projet', async () => {
  const sim = await startSimulatedM365();
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createSpace(page, join(s.workspaces, 'Equipe'), 'Espace équipe');
    const mine = await projectWithPublishedMinutes(page, 'Intranet');
    await projectWithPublishedMinutes(page, 'Paie');
    const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
    await sansCodeSurCePoste(page);
    const lead = await api<{ id: string }>(page, 'access.createAccount', { name: 'Rémi' });
    const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Responsable de projet (essai)', fromPreset: 'responsable-projet' });
    await api(page, 'access.assign', { accountId: lead.id, roleId: role.id, scope: { kind: 'project', projectId: mine.project.id } });

    // L'Administrateur relie d'abord son propre compte.
    await nav(page).getByRole('button', { name: 'Connecteurs', exact: true }).click();
    await addAndConnect(page, sim, 'Compte de l’administrateur');

    // Le Responsable : « Connecteurs » est dans son menu ; il ne voit pas le compte de l'Administrateur.
    await api(page, 'access.selectAccount', { accountId: lead.id });
    await expect(page.getByTestId('current-account')).toContainText('Rémi');
    await nav(page).getByRole('button', { name: 'Connecteurs', exact: true }).click();
    const panel = page.locator('[data-m365-panel]');
    await expect(panel).toContainText('Aucun compte Microsoft 365 sur ce poste');
    await expect(panel).not.toContainText('Compte de l’administrateur');
    await expect(panel).not.toContainText('camille.essai@exemple.test');
    await addAndConnect(page, sim, 'Compte de Rémi');
    await expect(panel.locator('[data-m365-account]')).toHaveCount(1);

    // Il envoie le compte rendu de la réunion de son projet, pièce jointe.
    const outlook = await openMeeting(page, 'Intranet');
    await sendMinutes(outlook, 'alice@exemple.test');
    expect(sim.mails).toHaveLength(1);
    expect(sim.mails[0]).toContain('filename="CR-R-1-v1.docx"');
    // Parti avec le jeton de son propre compte (le second émis), jamais avec celui de l'Administrateur.
    const sent = sim.graphLog.filter((l) => l.path.startsWith('/v1.0/me/sendMail'));
    expect(sent.map((l) => l.authorization)).toEqual([`Bearer ${sim.issued[2]}`]);
    // Le projet « Paie » n'est pas le sien : il n'y apparaît pas.
    await expect(page.locator('.sidebar-sub').getByRole('button', { name: 'Paie' })).toHaveCount(0);

    // L'Administrateur voit les deux comptes ; celui de Rémi ne lui sert pas, il peut le déconnecter.
    await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
    await expect(page.getByTestId('current-account')).toContainText('Camille Essai');
    await nav(page).getByRole('button', { name: 'Connecteurs', exact: true }).click();
    await expect(page.locator('[data-m365-panel] [data-m365-account]')).toHaveCount(2);
    const theirs = page.locator('[data-m365-account="Compte de Rémi"]');
    await expect(theirs).toContainText('Ce compte a été relié par Rémi : lui seul peut s’en servir.');
    await expect(theirs.getByRole('button', { name: 'Tester' })).toHaveCount(0);
    await theirs.scrollIntoViewIfNeeded();
    await shot(page, 'conn-m365-03-comptes-vus-par-l-administrateur', { hideNotifications: true });
    await theirs.getByRole('button', { name: 'Déconnecter' }).click();
    await expect(theirs).toContainText('Non connecté');
  } finally {
    await app.close();
    await sim.close();
  }
});
