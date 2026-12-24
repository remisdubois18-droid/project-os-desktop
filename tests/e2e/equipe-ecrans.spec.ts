/**
 * D-536 : écrans de l'équipe dans l'application assemblée, avec une partie locale de l'équipe simulée (`helpers/equipe.ts`). Prouve ce que
 * la personne lit et ce que chaque geste demande ; l'échange réel entre ordinateurs est prouvé par les lots D-533 à D-535 et D-542.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { TeamAccess } from '../../src/core/contracts/team';
import type { TeamDisputeView, TeamMemberView, TeamOverview, TeamProjectView } from '../../src/core/contracts/api/team';
import type { ProjectDetail } from '../../src/core/contracts/entities';
import { TEAM_RUBRICS } from '../../src/core/team/profiles';
import { launch, sandbox, shot } from './app';
import { DOSSIER, dernierAppel, echange, equipe, ID, installerEquipe, partage, projetVu, repondre, SERVEUR, type Reponses } from './helpers/equipe';
import { rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { phrasesARevoir } from './helpers/phrases';

async function ouvrir(reponses: Reponses): Promise<{ app: ElectronApplication; page: Page; projet: string }> {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.setDefaultTimeout(8_000);
  await page.getByLabel('Nom de l’Espace de travail').fill('Bureau');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Bureau'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toBeVisible();
  const { id } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte du portail', methodKey: 'builtin.simple', fields: {} });
  await installerEquipe(app, reponses);
  return { app, page, projet: id };
}

const fenetre = (page: Page, titre: string | RegExp) => page.getByRole('dialog', { name: titre });
const choisirDossier = { 'shell.chooseDirectory': { data: DOSSIER } };

test('créer une équipe : le dossier est essayé avant, puis la page montre l’équipe', async () => {
  const { app, page } = await ouvrir({ 'team.overview': { data: { kind: 'none' } }, ...choisirDossier, 'team.checkPlace': { data: { state: 'team', message: null } } });
  try {
    await rubrique(page, 'Équipe');
    await expect(page.getByText('Travaillez à plusieurs sur vos projets')).toBeVisible();
    expect(await phrasesARevoir(page)).toEqual([]);
    await page.getByRole('button', { name: 'Créer une équipe…' }).click();
    const creer = fenetre(page, 'Créer une équipe');
    await creer.getByLabel('Nom de l’équipe').fill('Projets communs');
    await creer.getByLabel('Votre nom dans l’équipe').fill('Camille Martin');
    await expect(creer.getByLabel('Nom de cet ordinateur')).toHaveValue('Ordinateur de Camille Martin');

    // Dossier déjà pris par une équipe : dit tout de suite, et rien ne peut être créé.
    await creer.getByRole('button', { name: 'Choisir le dossier…' }).click();
    await expect(creer.getByRole('alert')).toContainText('Une équipe se sert déjà de ce dossier');
    await expect(creer.getByRole('button', { name: 'Créer l’équipe' })).toBeDisabled();

    await repondre(app, { 'team.checkPlace': { data: { state: 'empty', message: null } }, 'team.create': { data: equipe(), next: { 'team.overview': equipe(), 'team.exchange': echange() } } });
    await creer.getByRole('button', { name: 'Choisir le dossier…' }).click();
    await expect(creer.getByTestId('team-place')).toContainText(DOSSIER);
    expect(await phrasesARevoir(page)).toEqual([]);
    await creer.getByRole('button', { name: 'Créer l’équipe' }).click();
    await expect(page.getByRole('heading', { name: 'Équipe « Projets communs »' })).toBeVisible();
    expect(await dernierAppel(app, 'team.create')).toEqual({ name: 'Projets communs', memberName: 'Camille Martin', personId: null, deviceLabel: 'Ordinateur de Camille Martin', folderPath: DOSSIER });
    await expect(page.getByTestId('team-exchange')).toContainText('Tout est à jour');
  } finally {
    await app.close();
  }
});

test('rejoindre une équipe : attente, mots de contrôle, refus', async () => {
  const attente = { kind: 'joining', teamName: null, deviceLabel: 'Portable', waitingFor: null, controlWord: null, askedAt: new Date().toISOString(), refused: null } as const;
  const { app, page } = await ouvrir({ 'team.overview': { data: { kind: 'none' } }, ...choisirDossier, 'team.checkPlace': { data: { state: 'team', message: null } }, 'team.join': { data: attente, next: { 'team.overview': attente } } });
  try {
    await rubrique(page, 'Équipe');
    await page.getByRole('button', { name: 'J’ai reçu un code…' }).click();
    const entrer = fenetre(page, 'Rejoindre une équipe');
    await entrer.getByLabel('Code reçu').fill('ABCD-EFGH');
    await entrer.getByLabel('Nom de cet ordinateur').fill('Portable');
    await entrer.getByRole('button', { name: 'Choisir le dossier…' }).click();
    await entrer.getByRole('button', { name: 'Demander à entrer' }).click();
    expect(await dernierAppel(app, 'team.join')).toEqual({ code: 'ABCD-EFGH', deviceLabel: 'Portable', folderPath: DOSSIER });
    const etat = page.getByTestId('team-joining');
    await expect(etat).toContainText('Demande envoyée');
    await repondre(app, { 'team.overview': { data: { ...attente, teamName: 'Projets communs', controlWord: 'ardoise · colline · pinceau' } } });
    // La page se relit seule.
    await expect(etat.getByTestId('team-control-word')).toHaveText('ardoise · colline · pinceau', { timeout: 15_000 });
    expect(await phrasesARevoir(page)).toEqual([]);
    await repondre(app, { 'team.overview': { data: { ...attente, refused: 'Un administrateur a refusé cette demande.' } }, 'team.cancelJoin': { data: { kind: 'none' }, next: { 'team.overview': { kind: 'none' } } } });
    await expect(etat).toContainText('Un administrateur a refusé cette demande.', { timeout: 15_000 });
    await etat.getByRole('button', { name: 'Recommencer' }).click();
    await expect(page.getByRole('button', { name: 'Créer une équipe…' })).toBeVisible();
  } finally {
    await app.close();
  }
});

test('inviter, puis faire entrer la personne après avoir comparé les mots', async () => {
  const demain = new Date(Date.now() + 86_400_000).toISOString();
  const invitation = { id: ID.invitation, name: 'Inès Petit', forMemberId: null, admin: false, createdAt: new Date().toISOString(), expiresAt: demain };
  const invitee = equipe({ invitations: [invitation] });
  const { app, page } = await ouvrir({ 'team.overview': { data: equipe() }, 'team.exchange': { data: echange() }, 'team.invite': { data: { code: 'K7QF-2MRT-9XWD', invitation }, next: { 'team.overview': invitee } } });
  try {
    await appelPont(page, 'people.add', { name: 'Inès Petit' });
    await rubrique(page, 'Équipe');
    // Vous d'abord, puis par nom.
    await expect(page.locator('[data-member] .team-row-title')).toHaveText([/Camille Martin.*Vous.*Administrateur/, /Hugo Bernard/, /Nadia Leroy/]);
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'equipe-membres', { hideNotifications: true });
    await page.getByRole('button', { name: 'Inviter une personne…' }).click();
    const inviter = fenetre(page, 'Inviter une personne');
    await inviter.locator('[data-person-picker]').selectOption('Inès Petit');
    await inviter.getByRole('button', { name: 'Obtenir le code' }).click();
    const code = fenetre(page, 'Code pour Inès Petit');
    await expect(code.getByTestId('team-code')).toHaveText('K7QF-2MRT-9XWD');
    await expect(code).toContainText(DOSSIER);
    expect(await phrasesARevoir(page)).toEqual([]);
    const { people } = await appelPont<{ people: { id: string; name: string }[] }>(page, 'people.list');
    expect(await dernierAppel(app, 'team.invite')).toEqual({ who: { kind: 'new', name: 'Inès Petit', personId: people.find((p) => p.name === 'Inès Petit')!.id, admin: false } });
    // Échap ne perd pas le code : la fenêtre demande d'abord.
    await page.keyboard.press('Escape');
    await fenetre(page, 'Avez-vous donné ce code ?').getByRole('button', { name: 'Revoir le code' }).click();
    await code.getByRole('button', { name: 'J’ai donné le code' }).click();
    await expect(page.locator('[data-invitation="Inès Petit"]')).toContainText('Code valable jusqu’au');

    // La demande arrive : dite sur tout écran, puis en tête de la page Équipe.
    const demande = { id: ID.demande, name: 'Inès Petit', forMemberId: null, deviceLabel: 'Ordinateur d’Inès', controlWord: 'ardoise · colline · pinceau', askedAt: new Date().toISOString() };
    await repondre(app, { 'team.overview': { data: equipe({ requests: [demande] }) }, 'team.answerRequest': { data: equipe(), next: { 'team.overview': equipe() } } });
    await expect(page.locator('[data-request="Inès Petit"]')).toContainText('ardoise · colline · pinceau', { timeout: 15_000 });
    await rubrique(page, 'Projets');
    await expect(page.getByTestId('team-banner')).toContainText('Inès Petit demande à entrer dans l’équipe.');
    await page.getByTestId('team-banner').getByRole('button', { name: 'Ouvrir « Équipe »' }).click();
    await expect(page.getByTestId('team-banner')).toHaveCount(0);
    await shot(page, 'equipe-demande', { hideNotifications: true });
    await page.getByRole('button', { name: 'Faire entrer Inès Petit' }).click();
    const confirmer = fenetre(page, 'Les mots sont-ils les mêmes ?');
    await expect(confirmer).toContainText('ardoise · colline · pinceau');
    await confirmer.getByRole('button', { name: 'Oui, faire entrer' }).click();
    await expect(page.locator('[data-request]')).toHaveCount(0);
    expect(await dernierAppel(app, 'team.answerRequest')).toEqual({ requestId: ID.demande, accept: true });
  } finally {
    await app.close();
  }
});

test('inviter : le nom tapé suffit, un membre est reconnu, la demande ferme la fenêtre du code ; deux demandes tiennent dans une carte', async () => {
  const demain = new Date(Date.now() + 86_400_000).toISOString();
  const invitation = { id: ID.invitation, name: 'Zoé Garnier', forMemberId: null, admin: false, createdAt: new Date().toISOString(), expiresAt: demain };
  const { app, page } = await ouvrir({ 'team.overview': { data: equipe() }, 'team.exchange': { data: echange() }, 'team.invite': { data: { code: 'K7QF-2MRT-9XWD', invitation }, next: { 'team.overview': equipe({ invitations: [invitation] }) } } });
  try {
    await rubrique(page, 'Équipe');
    await page.getByRole('button', { name: 'Inviter une personne…' }).click();
    const inviter = fenetre(page, 'Inviter une personne');
    // Personne à proposer : la saisie d'un nom est déjà ouverte.
    const nom = inviter.getByLabel('Nom de la nouvelle personne');
    const obtenir = inviter.getByRole('button', { name: 'Obtenir le code' });
    await expect(obtenir).toBeDisabled();
    await nom.fill('Zoé Garnier');
    await shot(page, 'equipe-inviter-nom', { hideNotifications: true });
    // Entrée vaut « Obtenir le code » : une seule fiche est inscrite.
    await nom.press('Enter');
    await expect(fenetre(page, 'Code pour Zoé Garnier').getByTestId('team-code')).toBeVisible();
    const { people } = await appelPont<{ people: { id: string; name: string }[] }>(page, 'people.list');
    expect(people.filter((p) => p.name === 'Zoé Garnier')).toHaveLength(1);
    expect(await dernierAppel(app, 'team.invite')).toEqual({ who: { kind: 'new', name: 'Zoé Garnier', personId: people.find((p) => p.name === 'Zoé Garnier')!.id, admin: false } });

    const demande = { id: ID.invitation, name: 'Zoé Garnier', forMemberId: null, deviceLabel: 'Ordinateur de Zoé', controlWord: 'ardoise · colline · pinceau', askedAt: new Date().toISOString() };
    const autre = { ...demande, id: ID.demande, name: 'Inès Petit', deviceLabel: 'Ordinateur d’Inès', controlWord: 'rivage · tilleul · carton' };
    await repondre(app, { 'team.overview': { data: equipe({ requests: [demande] }) } });
    // Le code a servi : la fenêtre se ferme seule, sans demander s'il a été donné.
    await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15_000 });
    // Une seconde demande arrive : la place au clavier reste sur la première.
    const refuser = page.locator('[data-request="Zoé Garnier"]').getByRole('button', { name: /refus/i });
    await refuser.focus();
    await repondre(app, { 'team.overview': { data: equipe({ requests: [demande, autre] }) } });
    await expect(page.getByRole('heading', { name: '2 demandes d’entrée' })).toBeVisible({ timeout: 15_000 });
    await expect(refuser).toBeFocused();
    await expect(page.locator('[data-request="Inès Petit"]')).toContainText('rivage · tilleul · carton');
    await expect(page.getByText('Appelez chaque personne et comparez ces mots avec elle.')).toHaveCount(1);
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'equipe-deux-demandes', { hideNotifications: true });
  } finally {
    await app.close();
  }
});

test('dernier administrateur, refus lisible et panne d’échange', async () => {
  const panne = echange({ toSend: 2, problem: { kind: 'unreachable', message: 'Le dossier ne répond pas.', since: new Date().toISOString() } });
  const { app, page } = await ouvrir({ 'team.overview': { data: equipe() }, 'team.exchange': { data: panne }, 'team.exchangeNow': { data: echange(), next: { 'team.exchange': echange() } }, 'team.removeMember': { refus: 'Cette personne est encore seule responsable d’un projet.' } });
  try {
    await rubrique(page, 'Équipe');
    const etat = page.getByTestId('team-exchange');
    await expect(etat).toContainText('Dossier de l’équipe injoignable');
    await expect(etat).toContainText('2 modifications à envoyer, gardées ici en attendant.');
    await etat.getByRole('button', { name: 'Échanger maintenant' }).click();
    await expect(etat).toContainText('Tout est à jour');

    await page.getByRole('button', { name: 'Gestes pour Camille Martin' }).click();
    await expect(page.getByRole('menuitem', { name: 'Quitter l’équipe…' })).toHaveAccessibleDescription('Nommez d’abord un autre administrateur.');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Gestes pour Nadia Leroy' }).click();
    await page.getByRole('menuitem', { name: 'Retirer de l’équipe…' }).click();
    const retirer = fenetre(page, 'Retirer Nadia Leroy de l’équipe ?');
    await expect(retirer).toContainText('Ce qui a déjà été reçu reste sur ses ordinateurs.');
    await retirer.getByRole('button', { name: 'Retirer de l’équipe' }).click();
    await expect(page.getByRole('alert')).toContainText('Cette personne est encore seule responsable d’un projet.');
  } finally {
    await app.close();
  }
});

test('ordinateur à relier : un code, ou une copie hors de l’équipe ; aucun geste qui échouerait', async () => {
  const relier = equipe({ relink: 'missing', projects: [{ id: ID.lecture, name: 'Refonte du portail', here: false, ownerNames: ['Nadia Leroy'], holderIds: [], memberCount: 2, ownerIds: [], canManage: false, canNameOwners: false, access: [] }] });
  const attente = { kind: 'joining', teamName: 'Projets communs', deviceLabel: 'Neuf', waitingFor: { name: 'Nadia Leroy', deviceLabel: 'Ordinateur de Nadia', me: false }, controlWord: null, askedAt: new Date().toISOString(), refused: null } as const;
  const { app, page } = await ouvrir({ 'team.overview': { data: relier }, 'team.exchange': { data: echange({ place: null }) }, ...choisirDossier, 'team.checkPlace': { data: { state: 'team', message: null } }, 'team.join': { data: attente, next: { 'team.overview': attente } }, 'team.cancelJoin': { data: relier, next: { 'team.overview': relier } }, 'team.close': { data: { kind: 'none' }, next: { 'team.overview': { kind: 'none' } } } });
  try {
    await rubrique(page, 'Équipe');
    const bandeau = page.getByTestId('team-relink');
    await expect(bandeau).toContainText('Cet ordinateur n’est pas relié à l’équipe');
    await expect(page.getByTestId('team-exchange')).toHaveCount(0);
    await expect(page.locator('[data-member]')).toHaveCount(3);
    await expect(page.getByRole('button', { name: /^(Gestes pour|Inviter une personne|Retirer)/ })).toHaveCount(0);
    await page.getByRole('tab', { name: 'Projets partagés' }).click();
    await expect(page.locator('[data-shared-project]')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Partager un projet…' })).toHaveCount(0);
    await page.getByRole('tab', { name: 'Membres' }).click();
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'equipe-a-relier', { hideNotifications: true });

    await bandeau.getByRole('button', { name: 'J’ai reçu un code…' }).click();
    const entrer = fenetre(page, 'Rejoindre une équipe');
    await entrer.getByLabel('Code reçu').fill('ABCD-EFGH');
    await entrer.getByLabel('Nom de cet ordinateur').fill('Neuf');
    await entrer.getByRole('button', { name: 'Choisir le dossier…' }).click();
    await entrer.getByRole('button', { name: 'Demander à entrer' }).click();
    const etat = page.getByTestId('team-joining');
    await expect(etat).toContainText('Nous attendons l’ordinateur « Ordinateur de Nadia » de Nadia Leroy. Project OS doit y être ouvert.');
    expect(await phrasesARevoir(page)).toEqual([]);
    await etat.getByRole('button', { name: 'Renoncer…' }).click();
    await fenetre(page, 'Renoncer à cette demande ?').getByRole('button', { name: 'Renoncer' }).click();

    await bandeau.getByRole('button', { name: 'Garder cette copie hors de l’équipe…' }).click();
    const garder = fenetre(page, 'Garder cette copie hors de l’équipe ?');
    await expect(garder).toContainText('deviennent vos propres copies');
    expect(await phrasesARevoir(page)).toEqual([]);
    await garder.getByRole('button', { name: 'Garder hors de l’équipe' }).click();
    await expect(page.getByRole('button', { name: 'Créer une équipe…' })).toBeVisible();
  } finally {
    await app.close();
  }
});

test('seul administrateur : nommer quelqu’un d’autre ; ordinateur sorti par un autre : le retirer pour de bon', async () => {
  const [hugo, nadia, camille] = equipe().members as [TeamMemberView, TeamMemberView, TeamMemberView];
  const members = [hugo, { ...nadia, cutDevices: [{ id: ID.demande, label: 'Ancien portable' }] }, { ...camille, devices: camille.devices.slice(0, 1) }];
  const seul = equipe({ alone: true, members });
  const { app, page } = await ouvrir({ 'team.overview': { data: seul }, 'team.exchange': { data: echange() }, 'team.removeDevice': { data: seul }, 'team.setAdmin': { data: equipe(), next: { 'team.overview': equipe() } } });
  try {
    await rubrique(page, 'Équipe');
    const risque = page.getByTestId('team-alone');
    await expect(risque).toContainText('Si cet ordinateur se perd, plus personne ne pourra inviter ni retirer quelqu’un.');
    const ligne = page.locator('[data-member="Nadia Leroy"]');
    await ligne.getByText('1 ordinateur').click();
    await expect(ligne).toContainText('Sorti par un autre ordinateur de Nadia Leroy');
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'equipe-seul-administrateur', { hideNotifications: true });
    await ligne.getByRole('button', { name: 'Retirer pour de bon l’ordinateur Ancien portable' }).click();
    const retirer = fenetre(page, 'Retirer « Ancien portable » pour de bon ?');
    await expect(retirer).toContainText('est rendu à l’équipe');
    expect(await phrasesARevoir(page)).toEqual([]);
    await retirer.getByRole('button', { name: 'Retirer pour de bon' }).click();
    await expect.poll(() => dernierAppel(app, 'team.removeDevice')).toEqual({ deviceId: ID.demande });

    await risque.getByRole('button', { name: 'Ajouter un ordinateur…' }).click();
    await fenetre(page, 'Ajouter un ordinateur pour Camille Martin').getByRole('button', { name: 'Annuler' }).click();
    await risque.getByRole('button', { name: 'Nommer un second administrateur…' }).click();
    const nommer = fenetre(page, 'Nommer un second administrateur');
    await expect(nommer.getByLabel('Personne').locator('option')).toHaveText(['Choisir une personne', 'Hugo Bernard', 'Nadia Leroy']);
    await nommer.getByLabel('Personne').selectOption('Nadia Leroy');
    expect(await phrasesARevoir(page)).toEqual([]);
    await nommer.getByRole('button', { name: 'Nommer administrateur' }).click();
    await expect(risque).toHaveCount(0);
    expect(await dernierAppel(app, 'team.setAdmin')).toEqual({ memberId: ID.nadia, admin: true });
  } finally {
    await app.close();
  }
});

test('plus personne d’autre dans l’équipe : elle se ferme, au lieu de se quitter', async () => {
  const camille = equipe().members.find((m) => m.me)!;
  const demain = new Date(Date.now() + 86_400_000).toISOString();
  const invitation = { id: ID.invitation, name: 'Inès Petit', forMemberId: null, admin: false, createdAt: new Date().toISOString(), expiresAt: demain };
  const { app, page } = await ouvrir({ 'team.overview': { data: equipe({ closable: true, invitations: [invitation], members: [{ ...camille, devices: camille.devices.slice(0, 1) }] }) }, 'team.exchange': { data: echange() }, 'team.close': { data: { kind: 'none' }, next: { 'team.overview': { kind: 'none' } } } });
  try {
    await rubrique(page, 'Équipe');
    await page.getByRole('button', { name: 'Gestes pour Camille Martin' }).click();
    await expect(page.getByRole('menuitem', { name: 'Quitter l’équipe…' })).toHaveCount(0);
    await page.getByRole('menuitem', { name: 'Fermer cette équipe…' }).click();
    const fermer = fenetre(page, 'Fermer l’équipe « Projets communs » ?');
    await expect(fermer).toContainText('Les codes déjà donnés ne serviront plus. Le dossier de l’équipe garde les anciens envois : vous pourrez le supprimer.');
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'equipe-fermer', { hideNotifications: true });
    await fermer.getByRole('button', { name: 'Fermer l’équipe' }).click();
    await expect(page.getByRole('button', { name: 'Créer une équipe…' })).toBeVisible();
  } finally {
    await app.close();
  }
});

test('partager un projet, changer un accès, et le lire dans la Fiche projet', async () => {
  const { app, page, projet } = await ouvrir({ 'team.overview': { data: equipe() }, 'team.exchange': { data: echange() } });
  const acces = (nadia: TeamAccess): TeamProjectView => ({ projectId: projet, shared: true, mine: null, canManage: true, canNameOwners: true, access: [{ memberId: ID.camille, access: { kind: 'owner' } }, { memberId: ID.nadia, access: nadia }, { memberId: ID.hugo, access: { kind: 'none' } }] });
  const modification = acces({ kind: 'profile', profileId: ID.modification });
  const partagee = equipe({ projects: [partage(projet, 'Refonte du portail', { kind: 'profile', profileId: ID.modification })] });
  await repondre(app, {
    'team.project': { data: { ...modification, shared: false, access: [] } },
    'team.shareProject': { data: modification, next: { 'team.overview': partagee, 'team.project': modification } },
    'team.setAccess': { data: acces({ kind: 'none' }), next: { 'team.project': acces({ kind: 'none' }) } },
  });
  try {
    await rubrique(page, 'Équipe');
    await page.getByRole('tab', { name: 'Projets partagés' }).click();
    await page.getByRole('button', { name: 'Partager un projet…' }).click();
    const partager = fenetre(page, 'Partager un projet');
    await partager.getByLabel('Projet').selectOption('Refonte du portail');
    await expect(partager.getByText('Personne d’autre ne verra ce projet pour le moment.')).toBeVisible();
    expect(await phrasesARevoir(page)).toEqual([]);
    await partager.getByLabel('Accès de Nadia Leroy').selectOption('Modification');
    await expect(partager.getByText('Ce projet sera ouvert à 1 personne.')).toBeVisible();
    await expect(partager.getByText('Personne d’autre ne verra')).toHaveCount(0);
    await shot(page, 'equipe-partager', { hideNotifications: true });
    expect(await phrasesARevoir(page)).toEqual([]);
    await partager.getByRole('button', { name: 'Partager ce projet' }).click();
    await expect(page.locator('[data-shared-project="Refonte du portail"]')).toContainText('Responsable : Camille Martin · 2 personnes');
    expect(await dernierAppel(app, 'team.shareProject')).toEqual({ projectId: projet, access: [{ memberId: ID.nadia, access: { kind: 'profile', profileId: ID.modification } }] });
    await shot(page, 'equipe-projets', { hideNotifications: true });

    // Plus aucun projet à partager : rien ne sera ouvert à personne, la phrase n'a pas lieu d'être.
    await page.getByRole('button', { name: 'Partager un projet…' }).click();
    await expect(partager).toContainText('Tous vos projets en cours sont déjà partagés.');
    await expect(partager.getByText('Personne d’autre ne verra')).toHaveCount(0);
    await partager.getByText('Fermer', { exact: true }).click();

    await page.locator('[data-shared-project]').getByRole('button', { name: 'Refonte du portail', exact: true }).click();
    await ongletProjet(page, 'Fiche projet');
    const carte = page.getByTestId('project-team');
    await expect(carte.getByLabel('Accès de Nadia Leroy')).toHaveValue(`profile:${ID.modification}`);
    await carte.getByLabel('Accès de Nadia Leroy').selectOption('Aucun accès');
    const retirer = fenetre(page, 'Retirer l’accès de Nadia Leroy ?');
    await retirer.getByRole('button', { name: 'Retirer l’accès' }).click();
    await expect(carte.getByLabel('Accès de Nadia Leroy')).toHaveValue('none');
    expect(await dernierAppel(app, 'team.setAccess')).toEqual({ projectId: projet, memberId: ID.nadia, access: { kind: 'none' } });
  } finally {
    await app.close();
  }
});

const idDe = (n: number) => `00000000-0000-4000-8000-${String(1000 + n).padStart(12, '0')}`;
const lecture = { kind: 'profile', profileId: ID.lecture } as const;
const modification = { kind: 'profile', profileId: ID.modification } as const;

test('« Ses projets… » : vingt projets, un choix pour tous, une seule question, un seul envoi', async () => {
  const noms = ['Accueil des nouveaux agents', 'Archives municipales : reprise du fonds ancien et mise en ligne des registres d’état civil', ...Array.from({ length: 18 }, (_, i) => `Projet ${String(i + 3).padStart(2, '0')}`)];
  const projets = noms.map((nom, i) => partage(idDe(i), nom, i === 0 ? lecture : undefined, i === 4 ? { here: false, ownerNames: ['Camille Martin', 'Hugo Bernard'] } : {}));
  const { app, page } = await ouvrir({ 'team.overview': { data: equipe({ projects: projets }) }, 'team.exchange': { data: echange() }, 'team.setMemberAccess': { data: equipe({ projects: projets }) } });
  try {
    await rubrique(page, 'Équipe');
    const menu = page.getByRole('button', { name: 'Gestes pour Nadia Leroy' });
    await menu.click();
    await page.getByRole('menuitem', { name: 'Ses projets…' }).click();
    const reglage = fenetre(page, 'Projets de Nadia Leroy');
    await expect(reglage.getByRole('group', { name: 'A accès à 1 projet' })).toContainText('Accueil des nouveaux agents');
    const enregistrer = reglage.getByRole('button', { name: 'Enregistrer les accès' });
    await expect(enregistrer).toBeDisabled();
    await expect(reglage.getByLabel('Accès à « Projet 05 »')).toHaveAccessibleDescription('Responsables : Camille Martin, Hugo Bernard · pas encore reçu sur cet ordinateur');
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'equipe-ses-projets', { hideNotifications: true });
    await reglage.getByLabel('Même accès pour ces 19 projets').selectOption('Modification');
    await expect(reglage.getByLabel('Accès à « Projet 20 »')).toHaveValue(`profile:${ID.modification}`);
    await reglage.getByLabel('Accès à « Projet 04 »').selectOption('Aucun accès');
    await reglage.getByLabel('Accès à « Projet 20 »').scrollIntoViewIfNeeded();
    await shot(page, 'equipe-ses-projets-choix', { hideNotifications: true });
    await enregistrer.click();
    const question = fenetre(page, 'Ouvrir 18 projets à Nadia Leroy ?');
    await expect(question).toContainText('« Projet 03 », « Projet 05 » et 15 autres.');
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'equipe-ses-projets-question', { hideNotifications: true });
    // Revenir ne perd rien.
    await question.getByRole('button', { name: 'Revenir' }).click();
    await expect(reglage.getByLabel('Accès à « Projet 04 »')).toHaveValue('none');
    await enregistrer.click();
    await question.getByRole('button', { name: 'Ouvrir les projets' }).click();
    await expect(reglage).toHaveCount(0);
    await expect(menu).toBeFocused();
    const ouverts = projets.filter((p, i) => i !== 0 && p.name !== 'Projet 04').map((p) => ({ projectId: p.id, access: modification }));
    expect(ouverts).toHaveLength(18);
    expect(await dernierAppel(app, 'team.setMemberAccess')).toEqual({ memberId: ID.nadia, access: ouverts });

    // Sans projet partagé, le menu dit quoi faire d'abord.
    await repondre(app, { 'team.overview': { data: equipe() } });
    await rubrique(page, 'Projets');
    await rubrique(page, 'Équipe');
    await menu.click();
    await expect(page.getByRole('menuitem', { name: 'Ses projets…' })).toHaveAccessibleDescription('Partagez d’abord un projet.');
  } finally {
    await app.close();
  }
});

test('après l’entrée d’une personne, ses projets s’ouvrent seuls ; un refus se lit et garde les choix', async () => {
  const demande = { id: ID.demande, name: 'Inès Petit', forMemberId: null, deviceLabel: 'Ordinateur d’Inès', controlWord: 'ardoise · colline · pinceau', askedAt: new Date().toISOString() };
  const ines = { id: idDe(90), name: 'Inès Petit', personId: null, admin: false, founder: false, senior: false, me: false, projectCount: 0, devices: [{ id: idDe(91), label: 'Ordinateur d’Inès', here: false, addedAt: new Date().toISOString(), lastSeenAt: null }], cutDevices: [], sheet: null };
  const projets = [partage(idDe(1), 'Archives'), partage(idDe(2), 'Site public')];
  const entree = (projects: typeof projets) => equipe({ projects, members: [...equipe().members, ines] });
  const accepte = (vue: ReturnType<typeof equipe>) => ({ 'team.answerRequest': { data: vue, next: { 'team.overview': vue } } });
  const { app, page } = await ouvrir({ 'team.overview': { data: equipe({ projects: projets, requests: [demande] }) }, 'team.exchange': { data: echange() }, ...accepte(entree(projets)), 'team.setMemberAccess': { refus: 'Ce profil n’existe plus.' } });
  const faireEntrer = async () => {
    await page.getByRole('button', { name: /^Faire entrer/ }).click({ timeout: 15_000 });
    await fenetre(page, 'Les mots sont-ils les mêmes ?').getByRole('button', { name: 'Oui, faire entrer' }).click();
    await expect(page.locator('[data-request]')).toHaveCount(0);
  };
  const reglage = fenetre(page, 'Projets d’Inès Petit');
  try {
    await rubrique(page, 'Équipe');
    await faireEntrer();
    await expect(reglage).toBeVisible();
    const tous = reglage.getByLabel('Même accès pour ces 2 projets');
    await expect(tous).toBeFocused();
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'equipe-entree-projets', { hideNotifications: true });
    await tous.selectOption('Lecture');
    await reglage.getByRole('button', { name: 'Enregistrer les accès' }).click();
    await fenetre(page, 'Ouvrir 2 projets à Inès Petit ?').getByRole('button', { name: 'Ouvrir les projets' }).click();
    await expect(reglage.getByRole('alert')).toContainText('Ce profil n’existe plus.');
    await expect(tous).toHaveValue(`profile:${ID.lecture}`);
    await reglage.getByRole('button', { name: 'Annuler' }).click();
    await expect(reglage).toHaveCount(0);
    // « Faire entrer… » n'est plus là : le focus ne se perd pas.
    await expect(page.getByRole('tab', { name: 'Membres' })).toBeFocused();

    // Second ordinateur d'une personne déjà là : rien ne s'ouvre.
    await repondre(app, { 'team.overview': { data: { ...entree(projets), requests: [{ ...demande, forMemberId: ID.nadia, name: 'Nadia Leroy' }] } }, ...accepte(entree(projets)) });
    await faireEntrer();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Aucun projet à ouvrir : rien ne s'ouvre, ni maintenant ni au premier partage.
    await repondre(app, { 'team.overview': { data: equipe({ requests: [demande] }) }, ...accepte(entree([])) });
    await faireEntrer();
    await expect(page.locator('[data-member="Inès Petit"]')).toBeVisible();
    await repondre(app, { 'team.overview': { data: entree(projets) } });
    await page.getByRole('tab', { name: 'Projets partagés' }).click();
    await expect(page.locator('[data-shared-project]')).toHaveCount(2, { timeout: 15_000 });
    await expect(page.getByRole('dialog')).toHaveCount(0);
  } finally {
    await app.close();
  }
});

test('un administrateur règle les accès d’un projet qu’il n’a pas reçu, et s’en nomme responsable (D-548)', async () => {
  const recu = '00000000-0000-4000-8000-0000000000f1'; // aucun projet d'ici
  const acces = (moi: TeamAccess): TeamProjectView => ({ projectId: recu, shared: true, mine: null, canManage: true, canNameOwners: true, access: [{ memberId: ID.camille, access: moi }, { memberId: ID.nadia, access: { kind: 'owner' } }, { memberId: ID.hugo, access: { kind: 'none' } }] });
  const liste = (ownerNames: string[]) => equipe({ projects: [partage(recu, 'Projet partagé par Nadia Leroy le 24/12/2026 à 10:15', { kind: 'owner' }, { here: false, notice: 'closed', ownerNames, ownerIds: ownerNames.map((n) => (n === 'Camille Martin' ? ID.camille : ID.nadia)), memberCount: ownerNames.length })] });
  const { app, page } = await ouvrir({
    'team.overview': { data: liste(['Nadia Leroy']) },
    'team.exchange': { data: echange() },
    'team.project': { data: acces({ kind: 'none' }) },
    'team.setAccess': { data: acces({ kind: 'owner' }), next: { 'team.project': acces({ kind: 'owner' }), 'team.overview': liste(['Camille Martin', 'Nadia Leroy']) } },
  });
  try {
    await rubrique(page, 'Équipe');
    await page.getByRole('tab', { name: 'Projets partagés' }).click();
    await page.locator('[data-shared-project]').getByRole('button', { name: /^Accès au projet/ }).click();
    const reglage = fenetre(page, /^Accès à/);
    await expect(reglage.getByLabel('Accès de Nadia Leroy')).toHaveValue('owner');
    // Une flèche ouvre la liste : rien ne change, rien n'est enregistré avant Entrée.
    await reglage.getByLabel('Accès de Camille Martin').focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Escape');
    await expect(reglage.getByLabel('Accès de Camille Martin')).toHaveValue('none');
    await expect(reglage).toBeVisible();
    await reglage.getByLabel('Accès de Camille Martin').selectOption('owner');
    await fenetre(page, 'Devenir responsable du projet ?').getByRole('button', { name: 'Devenir responsable' }).click();
    await expect(reglage.getByLabel('Accès de Camille Martin')).toHaveValue('owner');
    expect(await dernierAppel(app, 'team.setAccess')).toEqual({ projectId: recu, memberId: ID.camille, access: { kind: 'owner' } });
    // Rien de ce projet n'est ici : aucune lecture ne doit échouer dans la fenêtre.
    await expect(page.getByText('introuvable')).toHaveCount(0);
    await expect(page.locator('[data-shared-project]')).toContainText('Responsables : Camille Martin, Nadia Leroy');
  } finally {
    await app.close();
  }
});

test('la liste des projets partagés dit où en est chaque copie, et quel projet n’a plus de responsable (D-548)', async () => {
  const { app, page, projet } = await ouvrir({ 'team.overview': { data: equipe() }, 'team.exchange': { data: echange() } });
  const autre = (n: number): string => `00000000-0000-4000-8000-0000000000f${n}`;
  const projects = [
    partage(projet, 'Refonte du portail', { kind: 'owner' }, { ownerNames: [], ownerIds: [] }),
    partage(autre(1), 'Site public', { kind: 'owner' }, { notice: 'copy' }),
    partage(autre(2), 'Ancien site', { kind: 'owner' }, { here: false, notice: 'trashed' }),
    partage(autre(3), 'Projet partagé par Nadia Leroy le 24/12/2026 à 10:15', { kind: 'owner' }, { here: false }),
  ];
  await repondre(app, {
    'team.overview': { data: equipe({ projects }) },
    'team.project': { data: { projectId: projet, shared: true, mine: null, canManage: true, canNameOwners: true, access: [{ memberId: ID.camille, access: { kind: 'none' } }, { memberId: ID.nadia, access: { kind: 'none' } }] } },
  });
  try {
    await rubrique(page, 'Équipe');
    await page.getByRole('tab', { name: 'Projets partagés' }).click();
    const ligne = (nom: string | RegExp) => page.locator('[data-shared-project]').filter({ hasText: nom });
    await expect(ligne('Refonte du portail')).toContainText('Ce projet n’a plus de responsable. Nommez-en un, vous par exemple.');
    await expect(ligne('Site public')).toContainText('Une autre copie de ce projet est déjà sur cet ordinateur. Rien ne s’échange avec elle.');
    await expect(ligne('Ancien site')).toContainText('À la corbeille.');
    await expect(ligne(/^Projet partagé par Nadia/)).toContainText('Pas encore reçu sur cet ordinateur.');
    await shot(page, 'equipe-projets-etats');
    await ligne('Refonte du portail').getByRole('button', { name: /^Accès au projet/ }).click();
    await expect(fenetre(page, /^Accès à/)).toContainText('Ce projet n’a plus de responsable.');
  } finally {
    await app.close();
  }
});

test('retirer la seule responsable d’un projet : qui reprend est demandé, nommé, puis le retrait se fait (D-548)', async () => {
  const autre = (n: number): string => `00000000-0000-4000-8000-0000000000f${n}`;
  const deNadia = { ownerNames: ['Nadia Leroy'], ownerIds: [ID.nadia], holderIds: [ID.nadia] };
  const [site, archives] = [projetVu({ id: autre(1), name: 'Site public', ...deNadia, holderIds: [ID.nadia, ID.hugo] }), projetVu({ id: autre(2), name: 'Archives', memberCount: 1, ...deNadia })];
  const avant = equipe({ projects: [site, archives, projetVu({ id: autre(3), name: 'À deux', ownerIds: [ID.camille, ID.nadia] })] });
  const { app, page } = await ouvrir({ 'team.overview': { data: avant }, 'team.exchange': { data: echange() }, 'team.setAccess': { refus: 'Cet ordinateur n’a pas encore lu tout ce projet partagé.' }, 'team.removeMember': { data: equipe(), next: { 'team.overview': equipe() } } });
  try {
    await rubrique(page, 'Équipe');
    await page.getByRole('button', { name: 'Gestes pour Nadia Leroy' }).click();
    await page.getByRole('menuitem', { name: 'Retirer de l’équipe…' }).click();
    const retirer = fenetre(page, 'Retirer Nadia Leroy de l’équipe ?');
    const partir = retirer.getByRole('button', { name: 'Retirer de l’équipe' });
    await expect(retirer.locator('[data-hand-over]')).toHaveCount(2);
    await expect(partir).toBeDisabled();
    await expect(retirer.getByLabel('Site public').locator('option')).toHaveText(['Choisir une réponse', 'Camille Martin (vous)', 'Hugo Bernard', 'Personne pour le moment']);
    await retirer.getByLabel('Site public').selectOption({ label: 'Hugo Bernard' });
    await expect(partir).toBeDisabled();
    await retirer.getByLabel('Archives').selectOption({ label: 'Personne pour le moment' });
    await expect(retirer).toContainText('Personne d’autre n’a reçu ce projet : l’équipe ne l’aura plus.');
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'equipe-retirer-responsable');

    // Un refus arrête tout avant le retrait.
    await partir.click();
    await expect(retirer.getByRole('alert')).toContainText('n’a pas encore lu tout ce projet');
    expect(await dernierAppel(app, 'team.setAccess')).toEqual({ projectId: site.id, memberId: ID.hugo, access: { kind: 'owner' } });
    expect(await dernierAppel(app, 'team.removeMember')).toBeUndefined();

    // Nommer Hugo sur « Archives » ne suffit pas : le contenu n'est encore que chez Nadia.
    const nomme = { ownerNames: ['Hugo Bernard', 'Nadia Leroy'], ownerIds: [ID.hugo, ID.nadia] };
    await repondre(app, { 'team.setAccess': { data: {}, next: { 'team.overview': equipe({ projects: [{ ...site, ...nomme }, { ...archives, ...nomme }] }) } } });
    await retirer.getByLabel('Archives').selectOption({ label: 'Hugo Bernard' });
    await partir.click();
    const attendre = fenetre(page, 'Attendez avant de retirer Nadia Leroy');
    await expect(attendre).toContainText('seul l’ordinateur de Nadia Leroy a le contenu de « Archives »');
    expect(await dernierAppel(app, 'team.removeMember')).toBeUndefined();
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'equipe-retirer-attendre');
    await attendre.getByRole('button', { name: 'Attendre' }).click();

    // Revenir trop tôt le redit ; la personne décide.
    await page.getByRole('button', { name: 'Gestes pour Nadia Leroy' }).click();
    await page.getByRole('menuitem', { name: 'Retirer de l’équipe…' }).click();
    await attendre.getByRole('button', { name: 'Retirer quand même' }).click();
    await expect(attendre).toHaveCount(0);
    expect(await dernierAppel(app, 'team.removeMember')).toEqual({ memberId: ID.nadia });
  } finally {
    await app.close();
  }
});

test('quitter l’équipe : la suite est dite, un projet sans repreneur aussi, et les modifications partent d’abord (D-548)', async () => {
  const projet = projetVu({ id: '00000000-0000-4000-8000-0000000000f1', name: 'Site public', canNameOwners: false });
  const base = equipe();
  const membre = equipe({ admin: false, projects: [projet], members: base.members.map((m) => ({ ...m, admin: m.name === 'Nadia Leroy' })) });
  const orphelin = equipe({ ...membre, projects: [{ ...projet, ownerNames: [], ownerIds: [], held: true }] });
  const sorti: TeamOverview = { kind: 'removed', teamName: 'Projets communs', removedAt: new Date().toISOString(), removedBy: null, projects: [] };
  const { app, page } = await ouvrir({ 'team.overview': { data: orphelin }, 'team.exchange': { data: echange({ toSend: 1 }) }, 'team.exchangeNow': { data: echange({ toSend: 2, problem: { kind: 'unreachable', message: 'Le dossier ne répond pas.', since: new Date().toISOString() } }) }, 'team.removeMember': { data: sorti, next: { 'team.overview': sorti } } });
  try {
    await rubrique(page, 'Équipe');
    await expect(page.getByTestId('team-exchange')).toContainText('Ce projet n’a plus de responsable : « Site public ». Vos changements y attendent.');
    expect(await phrasesARevoir(page)).toEqual([]);
    await repondre(app, { 'team.overview': { data: membre } });
    await expect(page.getByTestId('team-exchange')).not.toContainText('Site public', { timeout: 15_000 });
    await page.getByRole('button', { name: 'Gestes pour Camille Martin' }).click();
    await page.getByRole('menuitem', { name: 'Quitter l’équipe…' }).click();
    const quitter = fenetre(page, 'Quitter l’équipe ?');
    await expect(quitter).toContainText('Vos 2 ordinateurs en sortent.');
    await expect(quitter).toContainText('Les autres projets partagés restent en lecture.');
    await expect(quitter).toContainText('demandez à un administrateur de nommer une autre personne : Nadia Leroy.');
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'equipe-quitter');
    await quitter.getByRole('button', { name: 'Quitter l’équipe' }).click();
    const attendre = fenetre(page, 'Attendez avant de partir');
    await expect(attendre).toContainText('2 modifications ne sont pas encore parties. Le dossier ne répond pas.');
    expect(await dernierAppel(app, 'team.removeMember')).toBeUndefined();
    await attendre.getByRole('button', { name: 'Quitter quand même' }).click();
    expect(await dernierAppel(app, 'team.setAccess')).toBeUndefined();
    await expect(attendre).toHaveCount(0);
    expect(await dernierAppel(app, 'team.removeMember')).toEqual({ memberId: ID.camille });
  } finally {
    await app.close();
  }
});

test('prendre celle de l’équipe : la question dit ce que devient la copie d’ici, puis l’écran suit (D-548)', async () => {
  const { app, page, projet } = await ouvrir({ 'team.overview': { data: equipe({ projects: [] }) }, 'team.exchange': { data: echange() } });
  const apart = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte du portail (ma copie)', methodKey: 'builtin.simple', fields: {} });
  const vue = (kind: 'none' | 'owner') => ({ data: { projectId: projet, shared: true, mine: null, canManage: true, canNameOwners: true, access: [{ memberId: ID.camille, access: { kind } }, { memberId: ID.nadia, access: { kind: 'owner' as const } }] } });
  await repondre(app, {
    'team.overview': { data: equipe({ projects: [projetVu({ id: projet, notice: 'copy' })] }) },
    'team.project': vue('none'),
    'team.takeTeamCopy': { data: { projectId: apart.id, name: 'Refonte du portail (ma copie)' } },
  });
  try {
    await rubrique(page, 'Projets');
    await page.getByRole('button', { name: 'Refonte du portail', exact: true }).first().click();
    await ongletProjet(page, 'Fiche projet');
    const carte = page.getByTestId('project-team');
    const prendre = carte.getByRole('button', { name: 'Prendre celle de l’équipe…' });
    // Sans accès, rien n'arriverait : le geste n'est pas proposé.
    await expect(carte).toContainText('donnez-vous d’abord un accès');
    await expect(prendre).toHaveCount(0);
    await repondre(app, { 'team.project': vue('owner') });
    await prendre.click();
    const question = fenetre(page, 'Prendre « Refonte du portail » de l’équipe ?');
    await expect(question).toContainText('sous le nom « Refonte du portail (ma copie) »');
    await shot(page, 'equipe-prendre-copie');
    await question.getByRole('button', { name: 'Prendre celle de l’équipe' }).click();
    await expect(page.getByText('Votre copie s’appelle maintenant « Refonte du portail (ma copie) »')).toBeVisible();
    expect(await dernierAppel(app, 'team.takeTeamCopy')).toEqual({ projectId: projet });
    await expect(page.getByRole('heading', { name: 'Refonte du portail (ma copie)' })).toBeVisible();
  } finally {
    await app.close();
  }
});

test('reprendre le travail prévu d’un membre dont l’accès a été retiré (D-278, D-539)', async () => {
  const { app, page, projet } = await ouvrir({ 'team.overview': { data: equipe({ projects: [] }) }, 'team.exchange': { data: echange() } });
  await appelPont(page, 'people.add', { name: 'Hugo Bernard' });
  const { people } = await appelPont<{ people: { id: string; name: string }[] }>(page, 'people.add', { name: 'Nadia Leroy' });
  const de = (nom: string) => people.find((p) => p.name === nom)!.id;
  const reste = [{ personId: de('Nadia Leroy'), name: 'Nadia Leroy', assignments: 1, items: 2 }];
  await repondre(app, {
    'team.project': { data: { projectId: projet, shared: true, mine: null, canManage: true, canNameOwners: true, access: [{ memberId: ID.camille, access: { kind: 'owner' } }, { memberId: ID.nadia, access: { kind: 'none' } }] } },
    'resources.leftovers': { data: reste },
    'resources.takeOver': { refus: 'Quelqu’un vient de changer ce projet. Relisez-le, puis recommencez.' },
  });
  try {
    await rubrique(page, 'Projets');
    await page.getByRole('button', { name: 'Refonte du portail', exact: true }).first().click();
    await ongletProjet(page, 'Fiche projet');
    const avis = page.locator('[data-resources="reprise"]');
    await expect(avis).toContainText('Nadia Leroy n’a pas accès à ce projet et y garde du travail prévu : 2 éléments ouverts et 1 affectation.');
    await avis.getByRole('button', { name: 'Choisir qui reprend le travail de Nadia Leroy' }).click();
    const reprise = fenetre(page, 'Qui reprend le travail de Nadia Leroy ?');
    await expect(reprise).toContainText('Les heures déjà faites restent au nom de Nadia Leroy.');
    // Qui n'a plus l'accès n'est pas proposé.
    await expect(reprise.getByLabel('Personne qui reprend').locator('option', { hasText: 'Nadia Leroy' })).toHaveCount(0);
    await expect(reprise.getByRole('button', { name: 'Donner ce travail' })).toBeDisabled();
    await reprise.getByLabel('Personne qui reprend').selectOption('Hugo Bernard');
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'equipe-reprise', { hideNotifications: true });
    // Un refus se lit et garde le choix.
    await reprise.getByRole('button', { name: 'Donner ce travail' }).click();
    await expect(reprise).toContainText('Quelqu’un vient de changer ce projet.');
    await expect(reprise.getByLabel('Personne qui reprend')).toHaveValue(de('Hugo Bernard'));
    await repondre(app, { 'resources.takeOver': { data: [] }, 'resources.leftovers': { data: [] } });
    await reprise.getByRole('button', { name: 'Donner ce travail' }).click();
    await expect(reprise).toBeHidden();
    await expect(avis).toBeHidden();
    expect(await dernierAppel(app, 'resources.takeOver')).toEqual({ projectId: projet, from: de('Nadia Leroy'), to: de('Hugo Bernard') });
  } finally {
    await app.close();
  }
});

test('un profil : une case en Lecture n’est pas écrite', async () => {
  const { app, page } = await ouvrir({ 'team.overview': { data: equipe() }, 'team.exchange': { data: echange() }, 'team.saveProfile': { data: equipe() } });
  try {
    await rubrique(page, 'Équipe');
    await page.getByRole('tab', { name: 'Profils' }).click();
    await expect(page.locator('[data-profile="Suppression"]')).toContainText('Modifier et supprimer partout');
    expect(await phrasesARevoir(page)).toEqual([]);
    await page.getByRole('button', { name: 'Nouveau profil…' }).click();
    const profil = fenetre(page, 'Nouveau profil');
    await profil.getByLabel('Nom du profil').fill('lecture');
    await expect(profil.getByText('Un profil porte déjà ce nom.')).toBeVisible();
    await profil.getByLabel('Nom du profil').fill('Suivi du budget');
    await profil.getByLabel('Budget').selectOption('Modification');
    await profil.getByLabel('Risques').selectOption('Suppression');
    await profil.getByLabel('Risques').selectOption('Lecture');
    expect(await phrasesARevoir(page)).toEqual([]);
    await profil.getByRole('button', { name: 'Enregistrer le profil' }).click();
    await expect(profil).toHaveCount(0);
    expect(await dernierAppel(app, 'team.saveProfile')).toEqual({ profileId: null, name: 'Suivi du budget', cells: { budget: 'edit' } });
  } finally {
    await app.close();
  }
});

test('verrouillage pendant la saisie du code : il n’est gardé nulle part', async () => {
  const { app, page } = await ouvrir({ 'team.overview': { data: { kind: 'none' } } });
  try {
    await rubrique(page, 'Équipe');
    await page.getByRole('button', { name: 'J’ai reçu un code…' }).click();
    const entrer = fenetre(page, 'Rejoindre une équipe');
    // Saisie au clavier, comme une personne : c'est elle que la mise à l'abri relève.
    await entrer.getByLabel('Code reçu').pressSequentially('K7QF-2MRT-9XWD');
    await entrer.getByLabel('Nom de cet ordinateur').press('End');
    await entrer.getByLabel('Nom de cet ordinateur').pressSequentially(' portable');
    await app.evaluate(({ powerMonitor }) => void powerMonitor.emit('lock-screen'));
    await expect(page.locator('[data-workspace-locked]')).toBeVisible();
    await app.evaluate(({ powerMonitor }) => void powerMonitor.emit('unlock-screen'));
    await page.locator('input[type="password"]').first().fill('essai-chiffrement');
    await page.keyboard.press('Enter');
    // Le nom de l'ordinateur est retrouvé, le code non.
    const gardee = page.locator('[data-unsaved-copy]');
    await expect(gardee).toContainText('portable');
    await expect(gardee).not.toContainText('K7QF');
  } finally {
    await app.close();
  }
});

test('renommer l’équipe, une personne et son propre ordinateur', async () => {
  const { app, page } = await ouvrir({ 'team.overview': { data: equipe() }, 'team.exchange': { data: echange() }, 'team.rename': { data: equipe() } });
  try {
    await rubrique(page, 'Équipe');
    const changer = async (titre: string, champ: string, avant: string, apres: string) => {
      const boite = fenetre(page, titre);
      await expect(boite.getByLabel(champ)).toHaveValue(avant);
      await expect(boite.getByRole('button', { name: 'Changer le nom' })).toBeDisabled();
      expect(await phrasesARevoir(page)).toEqual([]);
      await boite.getByLabel(champ).fill(apres);
      await shot(page, `equipe-renommer-${titre.split(' ').at(-1)}`);
      await boite.getByRole('button', { name: 'Changer le nom' }).click();
      await expect(boite).toHaveCount(0);
      return dernierAppel(app, 'team.rename');
    };
    await page.getByRole('button', { name: 'Renommer l’équipe…' }).click();
    expect(await changer('Renommer l’équipe', 'Nom de l’équipe', 'Projets communs', 'Voirie')).toEqual({ target: { kind: 'team' }, name: 'Voirie' });
    await page.getByRole('button', { name: 'Gestes pour Nadia Leroy' }).click();
    await page.getByRole('menuitem', { name: 'Renommer…' }).click();
    expect(await changer('Renommer cette personne', 'Nom', 'Nadia Leroy', 'Nadia Morel')).toEqual({ target: { kind: 'member', id: ID.nadia }, name: 'Nadia Morel' });

    // Un nom déjà pris : la fenêtre reste ouverte et dit pourquoi.
    await repondre(app, { 'team.rename': { refus: 'Hugo Bernard porte déjà ce nom dans l’équipe. Choisissez-en un autre.' } });
    const moi = page.locator('[data-member="Camille Martin"]');
    await moi.locator('summary').click();
    await expect(page.locator('[data-member="Nadia Leroy"]').getByRole('button', { name: /^Renommer l’ordinateur/ })).toHaveCount(0);
    await moi.getByRole('button', { name: /^Renommer l’ordinateur/ }).first().click();
    const boite = fenetre(page, 'Renommer cet ordinateur');
    await boite.getByLabel('Nom de l’ordinateur').fill('Portable');
    await boite.getByRole('button', { name: 'Changer le nom' }).click();
    await expect(boite.getByRole('alert')).toContainText('porte déjà ce nom');
  } finally {
    await app.close();
  }
});

test('deux ordinateurs qui se sont retirés l’un l’autre : un administrateur dit lequel est perdu', async () => {
  const conflicts = [{ memberId: ID.nadia, memberName: 'Nadia Leroy', devices: [{ id: ID.posteNadia, label: 'Ordinateur de Nadia', isSheet: false }, { id: ID.posteHugo, label: 'Portable de Nadia', isSheet: false }] }];
  const { app, page } = await ouvrir({ 'team.overview': { data: equipe({ conflicts }) }, 'team.exchange': { data: echange() }, 'team.removeDevice': { data: equipe(), next: { 'team.overview': equipe() } } });
  try {
    await rubrique(page, 'Projets');
    await page.getByTestId('team-banner').getByRole('button', { name: 'Ouvrir « Équipe »' }).click();
    const question = page.locator('[data-conflict="Nadia Leroy"]');
    await expect(question).toContainText('Quel ordinateur de Nadia Leroy est perdu ou volé ?');
    expect(await phrasesARevoir(page)).toEqual([]);
    await question.getByRole('button', { name: 'Portable de Nadia…' }).click();
    await fenetre(page, '« Portable de Nadia » est-il l’ordinateur perdu ?').getByRole('button', { name: 'Oui, c’est lui' }).click();
    await expect(question).toHaveCount(0);
    expect(await dernierAppel(app, 'team.removeDevice')).toEqual({ deviceId: ID.posteHugo });

    // L'ordinateur unique d'une autre personne se retire aussi (vol).
    const hugo = page.locator('[data-member="Hugo Bernard"]');
    await hugo.locator('summary').click();
    await expect(hugo.getByRole('button', { name: 'Retirer l’ordinateur Ordinateur de Hugo' })).toBeEnabled();

    // Son propre rôle ne se change pas.
    await page.getByRole('button', { name: 'Gestes pour Camille Martin' }).click();
    await expect(page.getByRole('menuitem')).toHaveText(['Ajouter un ordinateur…', 'Renommer…', 'Quitter l’équipe…']);
  } finally {
    await app.close();
  }
});

test('rendre le travail d’un ordinateur retiré trop tôt : les projets sont nommés, et un poste en retard demande s’il a été volé', async () => {
  const restorable = [
    { memberId: ID.nadia, deviceId: ID.posteHugo, label: 'Portable de Nadia', late: false, projects: [{ id: ID.portable, name: 'Refonte du portail' }] },
    { memberId: ID.nadia, deviceId: ID.portable, label: 'Ancien portable', late: true, projects: [{ id: ID.portable, name: 'Refonte du portail' }] },
  ];
  const { app, page } = await ouvrir({ 'team.overview': { data: equipe({ restorable }) }, 'team.exchange': { data: echange() }, 'team.removeDevice': { data: equipe(), next: { 'team.overview': equipe() } } });
  try {
    await rubrique(page, 'Équipe');
    const gestes = page.getByRole('button', { name: 'Gestes pour Nadia Leroy' });
    await page.getByRole('button', { name: 'Gestes pour Hugo Bernard' }).click();
    await expect(page.getByRole('menuitem', { name: /Rendre le travail/ })).toHaveCount(0);
    await page.keyboard.press('Escape');

    await gestes.click();
    await page.getByRole('menuitem', { name: 'Rendre le travail de « Portable de Nadia »…' }).click();
    const question = fenetre(page, 'Rendre le travail de « Portable de Nadia » ?');
    await expect(question).toContainText('Le projet « Refonte du portail » retrouve ce qui y a été fait');
    await shot(page, 'equipe-rendre-travail');
    await question.getByRole('button', { name: 'Annuler' }).click();

    await gestes.click();
    await page.getByRole('menuitem', { name: 'Rendre le travail de « Ancien portable »…' }).click();
    const vol = fenetre(page, '« Ancien portable » a-t-il été perdu ou volé ?');
    // Aucune réponse d'avance ; chacune dit ce qu'elle entraîne.
    await expect(vol.getByRole('radio', { checked: true })).toHaveCount(0);
    await expect(vol.getByRole('button', { name: 'Continuer' })).toBeDisabled();
    await expect(vol).toContainText('Rien ne change. Un autre administrateur');
    await vol.getByRole('radio', { name: /Non, ni perdu ni volé/ }).check();
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'equipe-rendre-travail-retard');
    await vol.getByRole('button', { name: 'Rendre tout ce travail' }).click();
    await expect.poll(() => dernierAppel(app, 'team.removeDevice')).toEqual({ deviceId: ID.portable, notStolen: true });
    await gestes.click();
    await expect(page.getByRole('menuitem', { name: /Rendre le travail/ })).toHaveCount(0);
  } finally {
    await app.close();
  }
});

/** Nadia et Hugo se sont retirés l'un l'autre ; Camille peut choisir. */
const croise = (plus: Partial<TeamDisputeView> = {}): TeamDisputeView => {
  const [nadia, hugo] = [{ memberId: ID.nadia, name: 'Nadia Leroy' }, { memberId: ID.hugo, name: 'Hugo Bernard' }];
  const at = '2026-12-24T09:00:00.000Z';
  return {
    parties: [{ ...nadia, device: null }, { ...hugo, device: null }],
    removals: [{ by: hugo, target: nadia, device: null, rankOnly: false, at }, { by: nadia, target: hugo, device: null, rankOnly: false, at }],
    canSettle: true,
    voterNames: ['Camille Martin'],
    ...plus,
  };
};

test('retirer la personne qui a créé l’équipe : la question le dit ; ses propres gestes ne se font pas à sa place (D-545)', async () => {
  const base = equipe();
  const members = base.members.map((m) => (m.me ? { ...m, founder: false } : m.name === 'Nadia Leroy' ? { ...m, admin: true, founder: true, senior: true } : m));
  const apres = equipe({ members: members.filter((m) => m.name !== 'Nadia Leroy') });
  const { app, page } = await ouvrir({ 'team.overview': { data: equipe({ members }) }, 'team.exchange': { data: echange() }, 'team.removeMember': { data: apres, next: { 'team.overview': apres } } });
  try {
    await rubrique(page, 'Équipe');
    // À trois, deux administrateurs : le conseil est là.
    await expect(page.getByText('Nommez trois administrateurs.')).toBeVisible();
    await page.getByRole('button', { name: 'Gestes pour Nadia Leroy' }).click();
    await expect(page.getByRole('menuitem', { name: 'Ajouter un ordinateur…' })).toBeDisabled();
    await expect(page.getByRole('menuitem', { name: 'Retirer le rôle d’administrateur…' })).toBeDisabled();
    await expect(page.getByRole('menu')).toContainText('Cette personne a été nommée avant vous.');
    await page.getByRole('menuitem', { name: 'Retirer de l’équipe…' }).click();
    const question = fenetre(page, 'Retirer Nadia Leroy de l’équipe ?');
    await expect(question).toContainText('Vous allez retirer Nadia Leroy, qui a créé l’équipe. Cette personne ne peut pas s’y opposer.');
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'equipe-retirer-createur', { hideNotifications: true });
    await question.getByRole('button', { name: 'Retirer de l’équipe' }).click();
    await expect(page.locator('[data-member="Nadia Leroy"]')).toHaveCount(0);
    expect(await dernierAppel(app, 'team.removeMember')).toEqual({ memberId: ID.nadia });

    // Chez la personne retirée : par qui, et quand.
    await repondre(app, { 'team.overview': { data: { kind: 'removed', teamName: 'Projets communs', removedAt: '2026-12-24T09:00:00.000Z', removedBy: 'Camille Martin', projects: [] } } });
    await expect(page.getByText(/Retrait fait par Camille Martin le 24\/12\/2026/)).toBeVisible();
    expect(await phrasesARevoir(page)).toEqual([]);
  } finally {
    await app.close();
  }
});

test('deux administrateurs qui se sont retirés l’un l’autre : un troisième choisit ; les autres le voient (D-545)', async () => {
  const members = equipe().members.map((m) => ({ ...m, admin: true }));
  const note = croise({ removals: [...croise().removals, { by: { memberId: ID.camille, name: 'Camille Martin' }, target: { memberId: ID.hugo, name: 'Hugo Bernard' }, device: null, rankOnly: false, at: '2026-12-24T10:00:00.000Z' }] });
  const attend = equipe({ members, disputes: [note] });
  const { app, page } = await ouvrir({ 'team.overview': { data: equipe({ members, disputes: [croise()] }) }, 'team.exchange': { data: echange() }, 'team.removeMember': { data: attend, next: { 'team.overview': attend } } });
  try {
    await rubrique(page, 'Projets');
    await expect(page.getByTestId('team-banner')).toContainText('Nadia Leroy et Hugo Bernard se sont retirés l’un l’autre.');
    await page.getByTestId('team-banner').getByRole('button', { name: 'Ouvrir « Équipe »' }).click();
    const question = page.locator('[data-dispute]');
    await expect(question).toContainText('Hugo Bernard a retiré Nadia Leroy, le 24/12/2026');
    await expect(question).toContainText('puis retirez la personne qui doit partir');
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'equipe-retraits-croises', { hideNotifications: true });
    await question.getByRole('button', { name: 'Retirer Hugo Bernard…' }).click();
    const confirmer = fenetre(page, 'Retirer Hugo Bernard de l’équipe ?');
    await expect(confirmer).toContainText('Votre choix ne se reprend pas.');
    await confirmer.getByRole('button', { name: 'Retirer de l’équipe' }).click();
    // Il en faut parfois un second : l'écran le dit, et ne redemande pas le même.
    await expect(page.getByText('Votre choix est noté.')).toBeVisible();
    await expect(question.getByRole('button', { name: 'Retirer Hugo Bernard…' })).toBeDisabled();
    await expect(question.getByRole('button', { name: 'Retirer Nadia Leroy…' })).toBeEnabled();

    // Chez l'une des deux personnes en cause, sans tiers : rien à choisir, et ce qu'il reste à faire.
    const parties = [{ memberId: ID.camille, name: 'Camille Martin', device: null }, { memberId: ID.hugo, name: 'Hugo Bernard', device: null }];
    await repondre(app, { 'team.overview': { data: equipe({ members, disputes: [croise({ parties, canSettle: false, voterNames: [] })] }) } });
    await expect(question).toContainText('Vous et Hugo Bernard vous êtes retirés l’un l’autre');
    await expect(question).toContainText('créez une nouvelle équipe');
    await expect(question.getByRole('button')).toHaveCount(0);
    expect(await phrasesARevoir(page)).toEqual([]);
  } finally {
    await app.close();
  }
});

test('sans être administrateur : son propre second ordinateur, rien pour les autres ; une personne partie est dite', async () => {
  const base = equipe();
  const membre = equipe({ admin: false, members: base.members.map((m) => (m.me ? { ...m, admin: false } : m.name === 'Nadia Leroy' ? { ...m, admin: true } : { ...m, devices: [] })) });
  const invitation = { id: ID.invitation, name: 'Camille Martin', forMemberId: ID.camille, admin: false, createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 86_400_000).toISOString() };
  const { app, page } = await ouvrir({ 'team.overview': { data: membre }, 'team.exchange': { data: echange() }, 'team.invite': { data: { code: 'K7QF-2MRT-9XWD', invitation } } });
  try {
    await rubrique(page, 'Équipe');
    await expect(page.locator('[data-member="Hugo Bernard"]')).toContainText('Plus d’ordinateur dans l’équipe');
    await expect(page.getByRole('button', { name: 'Inviter une personne…' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Gestes pour Nadia Leroy' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Gestes pour Camille Martin' }).click();
    await page.getByRole('menuitem', { name: 'Ajouter un ordinateur…' }).click();
    await fenetre(page, 'Ajouter un ordinateur pour Camille Martin').getByRole('button', { name: 'Obtenir le code' }).click();
    await expect(fenetre(page, 'Code pour votre autre ordinateur').getByTestId('team-code')).toHaveText('K7QF-2MRT-9XWD');
    expect(await dernierAppel(app, 'team.invite')).toEqual({ who: { kind: 'member', memberId: ID.camille } });
  } finally {
    await app.close();
  }
});

test('un administrateur parti ne compte pas : le dernier présent ne peut pas quitter ; un membre en conflit n’est pas dit parti', async () => {
  const base = equipe();
  const members = base.members.map((m) => (m.me ? m : { ...m, admin: m.name === 'Nadia Leroy', devices: [] }));
  const conflicts = [{ memberId: ID.hugo, memberName: 'Hugo Bernard', devices: [{ id: ID.posteHugo, label: 'Ordinateur de Hugo', isSheet: false }, { id: ID.posteNadia, label: 'Portable de Hugo', isSheet: false }] }];
  const { app, page } = await ouvrir({ 'team.overview': { data: equipe({ members, conflicts }) }, 'team.exchange': { data: echange() } });
  try {
    await rubrique(page, 'Équipe');
    await expect(page.locator('[data-member="Nadia Leroy"]')).toContainText('Plus d’ordinateur dans l’équipe');
    await expect(page.locator('[data-member="Hugo Bernard"]')).toContainText('Ordinateurs à départager');
    await page.getByRole('button', { name: 'Gestes pour Camille Martin' }).click();
    await expect(page.getByRole('menuitem', { name: 'Quitter l’équipe…' })).toBeDisabled();
    await page.keyboard.press('Escape');

    await repondre(app, { 'team.overview': { data: { kind: 'removed', teamName: 'Projets communs', removedAt: new Date().toISOString(), toSettle: true, projects: [] } } });
    await rubrique(page, 'Projets');
    await rubrique(page, 'Équipe');
    await expect(page.getByText('attendez sa réponse avant de recommencer ici')).toBeVisible();
  } finally {
    await app.close();
  }
});

test('équipe quittée, accès retiré : ce que devient chaque projet, et la copie à retirer de cet ordinateur (D-548)', async () => {
  const site = { id: ID.nadia, name: 'Site public', free: false, removable: true };
  const partie = (projet: string) => ({ kind: 'removed', teamName: 'Projets communs', removedAt: '2026-12-22T12:00:00.000Z', projects: [{ id: projet, name: 'Refonte du portail', free: true, removable: false }, site] });
  const copie = (id: string, unsent: number, folder: string | null) => ({ 'team.project': { data: { projectId: id, shared: true, mine: null, canManage: false, canNameOwners: false, access: [], copy: { unsent, folder } } } });
  const { app, page, projet } = await ouvrir({});
  try {
    await repondre(app, { 'team.overview': { data: partie(projet) }, ...copie(site.id, 2, DOSSIER), 'team.dropProjectCopy': { data: { ...partie(projet), projects: partie(projet).projects.slice(0, 1) } } });
    await rubrique(page, 'Équipe');
    await expect(page.locator('[data-project="Refonte du portail"]')).toContainText('À vous seul');
    await expect(page.locator('[data-project="Refonte du portail"]').getByRole('button')).toHaveCount(0);
    await expect(page.locator('[data-project="Site public"]')).toContainText('Consultation seule');
    expect(await phrasesARevoir(page)).toEqual([]);
    await page.locator('[data-project="Site public"]').getByRole('button', { name: 'Retirer de cet ordinateur…' }).click();
    const sure = fenetre(page, 'Retirer « Site public » de cet ordinateur ?');
    await expect(sure).toContainText('Rien ne change pour l’équipe');
    await expect(sure).toContainText('2 modifications faites ici ne sont jamais arrivées');
    await expect(sure).toContainText(DOSSIER);
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'equipe-retirer-copie');
    await sure.getByRole('button', { name: 'Garder' }).click();
    expect(await dernierAppel(app, 'team.dropProjectCopy')).toBeUndefined();
    await page.locator('[data-project="Site public"]').getByRole('button', { name: 'Retirer de cet ordinateur…' }).click();
    await sure.getByRole('button', { name: 'Retirer de cet ordinateur' }).click();
    await expect(page.getByText('Projet retiré de cet ordinateur')).toBeVisible();
    expect(await dernierAppel(app, 'team.dropProjectCopy')).toEqual({ projectId: site.id });

    // Dans le projet : la phrase dit depuis quand, et la copie se retire aussi de là.
    const detail = await appelPont<ProjectDetail>(page, 'projects.get', { id: projet });
    const rights = Object.fromEntries(TEAM_RUBRICS.map((r) => [r, 'read']));
    const teamRights = { owner: false, rights, closed: { why: 'access', at: '2026-12-22T12:00:00.000Z', removable: true } };
    await repondre(app, { 'projects.get': { data: { ...detail, project: { ...detail.project, teamRights } } }, ...copie(projet, 0, null) });
    await rubrique(page, 'Projets');
    await page.getByRole('link', { name: 'Refonte du portail' }).or(page.getByRole('button', { name: 'Refonte du portail', exact: true })).first().click();
    const note = page.getByTestId('team-right-note');
    await expect(note).toContainText('Ce projet ne vous est plus ouvert depuis le 22/12/2026. Vous gardez ce que vous avez reçu, en lecture.');
    await note.getByRole('button', { name: 'Retirer de cet ordinateur…' }).click();
    await fenetre(page, 'Retirer « Refonte du portail » de cet ordinateur ?').getByRole('button', { name: 'Retirer de cet ordinateur' }).click();
    await expect.poll(() => dernierAppel(app, 'team.dropProjectCopy')).toEqual({ projectId: projet });
    await expect(note).toHaveCount(0);
  } finally {
    await app.close();
  }
});

test('créer une équipe sur un petit serveur (D-541) : l’adresse suffit, un refus se lit et garde la saisie', async () => {
  const surServeur = echange({ place: { kind: 'server', address: SERVEUR } });
  const { app, page } = await ouvrir({ 'team.overview': { data: { kind: 'none' } }, 'team.create': { refus: 'Ce serveur est neuf : collez l’adresse entière, avec son code d’installation.' } });
  try {
    await rubrique(page, 'Équipe');
    await page.getByRole('button', { name: 'Créer une équipe…' }).click();
    const creer = fenetre(page, 'Créer une équipe');
    await creer.getByLabel('Nom de l’équipe').fill('Projets communs');
    await creer.getByLabel('Votre nom dans l’équipe').fill('Camille Martin');
    await creer.getByRole('radio', { name: 'Un petit serveur' }).check();
    await expect(creer.getByRole('button', { name: 'Choisir le dossier…' })).toHaveCount(0);
    await expect(creer.getByRole('button', { name: 'Créer l’équipe' })).toBeDisabled();
    await creer.getByLabel('Adresse du serveur').fill(SERVEUR);
    expect(await phrasesARevoir(page)).toEqual([]);
    await creer.getByRole('button', { name: 'Créer l’équipe' }).click();
    await expect(creer.getByRole('alert')).toContainText('avec son code d’installation');
    await expect(creer.getByLabel('Adresse du serveur')).toHaveValue(SERVEUR);
    await shot(page, 'equipe-serveur-creer', { hideNotifications: true });

    await repondre(app, { 'team.create': { data: equipe(), next: { 'team.overview': equipe(), 'team.exchange': surServeur } } });
    await creer.getByLabel('Adresse du serveur').fill(`  ${SERVEUR}&code=ABCD  `);
    await creer.getByRole('button', { name: 'Créer l’équipe' }).click();
    await expect(page.getByRole('heading', { name: 'Équipe « Projets communs »' })).toBeVisible();
    expect(await dernierAppel(app, 'team.create')).toEqual({ name: 'Projets communs', memberName: 'Camille Martin', personId: null, deviceLabel: 'Ordinateur de Camille Martin', serverAddress: `${SERVEUR}&code=ABCD` });

    // L'adresse à donner est celle du serveur, à copier d'un geste.
    const invitation = { id: ID.invitation, name: 'Camille Martin', forMemberId: ID.camille, admin: false, createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 86_400_000).toISOString() };
    await repondre(app, { 'team.invite': { data: { code: 'K7QF-2MRT-9XWD', invitation } }, 'shell.copyText': { data: null } });
    await page.getByRole('button', { name: 'Gestes pour Camille Martin' }).click();
    await page.getByRole('menuitem', { name: 'Ajouter un ordinateur…' }).click();
    const ajouter = fenetre(page, 'Ajouter un ordinateur pour Camille Martin');
    // Aucun champ dans cette fenêtre : le geste principal reçoit le focus, même placé après « Annuler ».
    await expect(ajouter.locator('.modal-footer button')).toHaveText(['Annuler', 'Obtenir le code']);
    await expect(ajouter.getByRole('button', { name: 'Obtenir le code' })).toBeFocused();
    await ajouter.getByRole('button', { name: 'Obtenir le code' }).click();
    const code = fenetre(page, 'Code pour votre autre ordinateur');
    await expect(code).toContainText('collez l’adresse du serveur');
    await expect(code).not.toContainText('dossier');
    expect(await phrasesARevoir(page)).toEqual([]);
    // Même ordre que partout : le geste principal en dernier.
    await expect(code.locator('.modal-footer button')).toHaveText(['J’ai noté le code', 'Copier le code']);
    await code.getByRole('button', { name: 'Copier l’adresse' }).click();
    await expect.poll(() => dernierAppel(app, 'shell.copyText')).toEqual({ text: SERVEUR });
    await shot(page, 'equipe-serveur-code', { hideNotifications: true });
  } finally {
    await app.close();
  }
});

test('rejoindre une équipe par l’adresse de son serveur ; changer de choix vide l’endroit', async () => {
  const attente = { kind: 'joining', teamName: null, deviceLabel: 'Portable', waitingFor: null, controlWord: null, askedAt: new Date().toISOString(), refused: null } as const;
  const { app, page } = await ouvrir({ 'team.overview': { data: { kind: 'none' } }, ...choisirDossier, 'team.checkPlace': { data: { state: 'team', message: null } }, 'team.join': { data: attente, next: { 'team.overview': attente } } });
  try {
    await rubrique(page, 'Équipe');
    await page.getByRole('button', { name: 'J’ai reçu un code…' }).click();
    const entrer = fenetre(page, 'Rejoindre une équipe');
    await entrer.getByLabel('Code reçu').fill('ABCD-EFGH');
    await entrer.getByLabel('Nom de cet ordinateur').fill('Portable');
    await entrer.getByRole('button', { name: 'Choisir le dossier…' }).click();
    await expect(entrer.getByRole('button', { name: 'Demander à entrer' })).toBeEnabled();
    await entrer.getByRole('radio', { name: 'Un petit serveur' }).check();
    await expect(entrer.getByRole('button', { name: 'Demander à entrer' })).toBeDisabled();
    await entrer.getByLabel('Adresse du serveur').fill(SERVEUR);
    expect(await phrasesARevoir(page)).toEqual([]);
    await entrer.getByRole('button', { name: 'Demander à entrer' }).click();
    await expect(page.getByTestId('team-joining')).toContainText('Demande envoyée');
    expect(await dernierAppel(app, 'team.join')).toEqual({ code: 'ABCD-EFGH', deviceLabel: 'Portable', serverAddress: SERVEUR });
  } finally {
    await app.close();
  }
});

test('dossier de l’équipe perdu : rien ne repart sans une réponse claire ; un simple membre sait à qui demander', async () => {
  const demander = 'L’équipe n’est pas dans ce dossier. Demandez à un administrateur.';
  const { app, page } = await ouvrir({
    'team.overview': { data: equipe() }, 'team.exchange': { data: echange() }, ...choisirDossier, 'team.checkPlace': { data: { state: 'empty', message: demander, canRestart: false } }, 'team.movePlace': { data: { ...echange(), carried: 'whole' } },
  });
  try {
    await rubrique(page, 'Équipe');
    await page.getByRole('button', { name: 'Dossier partagé de l’équipe' }).click();
    await page.getByRole('button', { name: 'Changer d’endroit…' }).click();
    const changer = fenetre(page, 'Échanger à un autre endroit');
    await changer.getByRole('button', { name: 'Choisir le dossier…' }).click();
    await expect(changer).toContainText(demander);
    await expect(changer.getByRole('button', { name: 'Échanger à cet endroit' })).toBeDisabled();

    await repondre(app, { 'team.checkPlace': { data: { state: 'empty', message: null, canRestart: true } } });
    await changer.getByRole('button', { name: 'Choisir le dossier…' }).click();
    await changer.getByRole('button', { name: 'Échanger à cet endroit' }).click();
    const question = fenetre(page, 'Faire repartir l’équipe dans ce dossier ?');
    await expect(question).toContainText('seulement si le sien est perdu ou vidé');
    await expect(question.getByRole('button', { name: 'Annuler' })).toBeFocused();
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'equipe-dossier-perdu', { hideNotifications: true });
    await question.getByRole('button', { name: 'Annuler' }).click();
    await expect(question).toBeHidden();
    expect(await dernierAppel(app, 'team.movePlace')).toBeUndefined();

    await changer.getByRole('button', { name: 'Échanger à cet endroit' }).click();
    await question.getByRole('button', { name: 'Faire repartir l’équipe ici' }).click();
    await expect(changer).toBeHidden();
    expect(await dernierAppel(app, 'team.movePlace')).toEqual({ folderPath: DOSSIER, restart: true });
  } finally {
    await app.close();
  }
});

test('passer du dossier au serveur : ce qui n’a pas suivi est dit, et la page montre le serveur', async () => {
  const surServeur = echange({ place: { kind: 'server', address: SERVEUR } });
  const { app, page } = await ouvrir({ 'team.overview': { data: equipe() }, 'team.exchange': { data: echange() }, 'team.movePlace': { data: { ...surServeur, carried: 'nothing' }, next: { 'team.exchange': surServeur } } });
  try {
    await rubrique(page, 'Équipe');
    await page.getByRole('button', { name: 'Dossier partagé de l’équipe' }).click();
    await page.getByRole('button', { name: 'Changer d’endroit…' }).click();
    const changer = fenetre(page, 'Échanger à un autre endroit');
    await expect(changer.getByRole('radio', { name: 'Un dossier partagé' })).toBeChecked();
    expect(await phrasesARevoir(page)).toEqual([]);
    await changer.getByRole('radio', { name: 'Un petit serveur' }).check();
    await changer.getByLabel('Adresse du serveur').fill(SERVEUR);
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'equipe-serveur-changer', { hideNotifications: true });
    await changer.getByRole('button', { name: 'Échanger à cet endroit' }).click();
    const note = fenetre(page, 'Tout n’a pas suivi');
    await expect(note).toContainText('rien n’en a été repris');
    await expect(note.getByRole('button', { name: 'J’ai compris' })).toBeFocused();
    expect(await phrasesARevoir(page)).toEqual([]);
    await note.getByRole('button', { name: 'J’ai compris' }).click();
    expect(await dernierAppel(app, 'team.movePlace')).toEqual({ serverAddress: SERVEUR });
    await expect(page.getByRole('button', { name: 'Serveur de l’équipe', exact: true })).toBeVisible();
    await expect(page.getByText(SERVEUR)).toBeVisible();

    // Panne : le titre nomme le serveur, pas un dossier.
    await repondre(app, { 'team.exchange': { data: { ...surServeur, problem: { kind: 'unreachable', message: 'Le serveur de l’équipe ne répond pas.', since: new Date().toISOString() } } } });
    await expect(page.getByTestId('team-exchange')).toContainText('Serveur de l’équipe injoignable', { timeout: 15_000 });

    // Endroit inconnu : la page le demande d'elle-même.
    await repondre(app, { 'team.exchange': { data: echange({ place: null }) } });
    await expect(page.getByRole('button', { name: 'Indiquer l’endroit…' })).toBeVisible({ timeout: 15_000 });
  } finally {
    await app.close();
  }
});
