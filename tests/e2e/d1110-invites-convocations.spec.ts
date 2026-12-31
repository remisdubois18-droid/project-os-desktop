/**
 * Événement et formations dans l'application assemblée (D-1110 à D-1116 ; UC-16, UC-39) : programme par salle, invités ajoutés d'une liste collée,
 * invités un par un par la messagerie du projet (serveur simulé local, aucun compte réel), réponse, accueil ; convocation à une session ; ce qui
 * reste avant la clôture.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays } from '../../src/core/domain/dates';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { startSimulatedMail } from '../helpers/simulated/mail-server';
import { ensureTestVault, isoToday, launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirReglagesSiEditeur } from './helpers/studio-reglages';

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

type Mail = Awaited<ReturnType<typeof startSimulatedMail>>;

/** Un espace, un projet suivi avec la méthode la plus récente de cette clé, et la messagerie simulée. */
async function projet(page: Page, dossier: string, mail: Mail, key: string, name: string): Promise<string> {
  await page.getByLabel('Nom de l’Espace de travail').fill('Mes projets');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(dossier, 'Essai'));
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Mes projets');
  await ensureTestVault(page);
  const definition = METHOD_LIBRARY.filter((e) => e.definition.key === key).at(-1)!.definition;
  await api(page, 'methods.importDefinition', { definition });
  const { id } = await api<{ id: string }>(page, 'projects.create', { name, methodKey: key });
  const account = await api<{ id: string }>(page, 'connectors.mailCreate', {
    projectId: id,
    label: 'Boîte du projet',
    smtp: { host: '127.0.0.1', port: mail.smtpPort, security: 'none', username: mail.user, from: 'projet@exemple.test' },
  });
  await api(page, 'connectors.mailSetSecret', { id: account.id, secret: mail.password });
  return id;
}

const ACCORD = 'J’accepte que ce message soit envoyé';

test('événement : programme par salle, invités collés, invitation à chacun, réponse et accueil', async () => {
  test.setTimeout(180_000);
  const mail = await startSimulatedMail();
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    const projectId = await projet(page, s.workspaces, mail, 'pret.evenement', 'Journée portes ouvertes');
    const day = addDays(isoToday(), 12);
    const moment = async (title: string, horaire: string | null, lieu: string | null) => {
      const i = await api<Item>(page, 'items.create', { projectId, typeKey: 'temps_fort', title, fields: { date_temps: day, horaire, lieu } });
      return api<Item>(page, 'items.transition', { id: i.id, rev: i.rev, to: 'confirme' });
    };
    await moment('Accueil et discours', '9 h – 10 h', 'Grande salle');
    await moment('Atelier découverte', '10 h – 12 h', 'Salle A');
    const visite = await moment('Visite guidée', '10 h – 11 h', 'Grande salle');
    const table = await moment('Table ronde', '10 h 30 – 12 h', 'Grande salle');
    await moment('Repas partagé', 'après la visite', 'Cour');

    await ouvrirProjet(page, 'Journée portes ouvertes');
    await ongletProjet(page, 'Invités et programme', { exact: true });
    const grid = page.locator(`[data-day="${day}"]`);
    await expect(grid.locator('thead th')).toHaveText(['Heure', 'Grande salle', 'Salle A']);
    await expect(grid.locator(`[data-moment="${table.ref}"]`)).toContainText(`même salle que ${visite.ref}`);
    await expect(grid).toContainText('Horaire à préciser');
    await shot(page, 'd1110-01-programme', { hideNotifications: true });
    await lisibleClairEtSombre(page, 'Programme par salle');

    const dialog = page.getByRole('dialog');
    await page.getByRole('button', { name: 'Ajouter des invités…' }).click();
    await dialog.getByLabel('Une personne par ligne').fill('Alix Martin ; Atelier du Lac ; alix@exemple.test\nBo Lambert ; ; bo@exemple.test\nCam Petit');
    await expect(dialog.locator('[data-guests-plan]')).toHaveText('3 personnes à ajouter.');
    // Le même, copié d'un tableur : titres, prénom et nom dans deux colonnes, une colonne en trop (D-1500).
    await dialog.getByLabel('Une personne par ligne').fill('Nom\tPrénom\tSociété\tCourriel\tTaille\nMartin\tAlix\tAtelier du Lac\talix@exemple.test\tM\nLambert\tBo\t\tbo@exemple.test\tL\nPetit\tCam\t\t\tS');
    await expect(dialog.locator('[data-guests-plan]')).toHaveText('3 personnes à ajouter ; pas repris : Taille.');
    await expect(dialog.locator('.guests-preview')).toContainText('Alix Martin');
    await lisibleClairEtSombre(page, 'Ajouter des invités');
    await shot(page, 'd1110-02-ajouter', { hideNotifications: true });
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await expect(dialog).toBeHidden();

    // Inviter à un temps du programme : une personne sans adresse est écartée, rien ne part sans l'accord.
    await page.getByRole('button', { name: 'Envoyer les invitations…' }).click();
    await dialog.getByLabel('Inviter à').selectOption({ label: `Visite guidée, ${day.split('-').reverse().join('/')}` });
    await dialog.getByRole('button', { name: 'Préparer l’invitation' }).click();
    // Sans adresse : à part, et rien à décocher pour prévenir les autres (D-1501).
    await expect(dialog.getByText('Sans adresse de courriel (1)')).toBeVisible();
    await expect(dialog.getByRole('checkbox', { name: 'Cam Petit' })).not.toBeChecked();
    await dialog.getByRole('checkbox', { name: 'Cam Petit' }).check();
    await expect(dialog.locator('[data-send-mail-block]')).toContainText('Adresse à saisir ou à corriger : Cam Petit');
    await dialog.getByRole('checkbox', { name: 'Cam Petit' }).uncheck();
    await dialog.getByRole('button', { name: 'Voir le message exact' }).click();
    const send = dialog.getByRole('button', { name: 'Envoyer', exact: true });
    await expect(send).toBeDisabled();
    expect(mail.received).toHaveLength(0);
    await shot(page, 'd1110-03-inviter', { hideNotifications: true });
    await dialog.getByLabel(ACCORD).check();
    await send.click();
    await expect(dialog.locator('[data-send-each-result]')).toHaveText('2 messages envoyés.');
    expect(mail.received.map((r) => r.to)).toEqual([['alix@exemple.test'], ['bo@exemple.test']]);
    for (const r of mail.received) expect(r.data).toContain('text/calendar');
    expect(mail.received[0]!.data).not.toContain('bo@exemple.test');
    await dialog.getByRole('button', { name: 'Fermer' }).last().click();

    await page.getByRole('tab', { name: /^Invités/ }).click();
    const alix = page.locator('[data-guest]', { hasText: 'Alix Martin' });
    await expect(alix).toHaveAttribute('data-status', 'invited');
    await expect(page.locator('[data-guest]', { hasText: 'Cam Petit' })).toHaveAttribute('data-status', 'to_invite');
    await page.getByRole('button', { name: 'Vient : Alix Martin' }).click();
    await expect(alix).toHaveAttribute('data-status', 'coming');
    await page.getByRole('button', { name: 'Ne vient pas : Bo Lambert' }).click();
    await expect(page.locator('[data-guest]', { hasText: 'Bo Lambert' })).toHaveAttribute('data-status', 'declined');
    await shot(page, 'd1110-04-invites', { hideNotifications: true });
    await lisibleClairEtSombre(page, 'Invités');

    await page.getByRole('tab', { name: /^Accueil/ }).click();
    await page.getByLabel('Chercher parmi tous les invités').fill('martin ALIX');
    await page.getByLabel('Arrivée : Alix Martin').click();
    await expect(page.getByRole('tab', { name: 'Accueil (1 sur 1)' })).toBeVisible();
    await lisibleClairEtSombre(page, 'Accueil');

    // Effacer un invité efface aussi la trace de son invitation, adresse comprise.
    const [account] = await api<{ id: string }[]>(page, 'connectors.mailAccounts', { projectId });
    const sends = async () => JSON.stringify(await api(page, 'connectors.mailSends', { id: account!.id }));
    expect(await sends()).toContain('bo@exemple.test');
    const bo = (await api<Item[]>(page, 'items.list', { projectId })).find((i) => i.fields.nom === 'Bo Lambert')!;
    await api(page, 'items.delete', { id: bo.id, rev: bo.rev });
    await api(page, 'trash.purge', { projectId, targets: [{ kind: 'item', id: bo.id }] });
    expect(await sends()).not.toContain('bo@exemple.test');
    expect(await sends()).toContain('alix@exemple.test');
    expect(JSON.stringify(await api(page, 'history.list', { projectId }))).not.toContain('bo@exemple.test');

    await ongletProjet(page, 'Tableau de bord');
    const more = page.getByText(/^Voir le détail \(/);
    if (await more.isVisible()) await more.click();
    const card = page.locator('[data-cockpit="invites"]');
    await expect(card).toContainText('Personnes attendues');
    await expect(card).not.toContainText('Alix');
  } finally {
    await app.close();
    await mail.close();
  }
});

test('formations : convoquer les personnes d’une session ; ce qui reste avant la clôture', async () => {
  test.setTimeout(180_000);
  const mail = await startSimulatedMail();
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    const projectId = await projet(page, s.workspaces, mail, 'pret.accompagnement', 'Nouvel outil de congés');
    const make = (typeKey: string, title: string, fields: object = {}) => api<Item>(page, 'items.create', { projectId, typeKey, title, fields });
    const day = addDays(isoToday(), 7);
    const course = await make('formation', 'Prise en main');
    const session = await make('session_formation', 'Groupe 1', { formation: course.id, date_session: day, horaires: '9 h – 12 h', lieu: 'Salle A' });
    await make('action', 'Prévenir les équipes', { echeance: addDays(isoToday(), -2) });

    await ouvrirProjet(page, 'Nouvel outil de congés');
    await ongletProjet(page, 'Formations', { exact: true });
    await page.getByRole('button', { name: `Inscrire à la session ${session.ref}` }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Ou collez une liste').fill('Alix Martin <alix@exemple.test>\nBo Lambert');
    await dialog.getByRole('button', { name: 'Inscrire', exact: true }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole('button', { name: `Convoquer les personnes de ${session.ref}` }).click();
    await expect(dialog.getByLabel('Adresse de Alix Martin')).toHaveValue('alix@exemple.test');
    await dialog.getByLabel('Adresse de Bo Lambert').fill('bo@exemple.test');
    await dialog.getByRole('button', { name: 'Voir le message exact' }).click();
    await dialog.getByLabel(ACCORD).check();
    await shot(page, 'd1110-05-convoquer', { hideNotifications: true });
    await lisibleClairEtSombre(page, 'Convoquer');
    await dialog.getByRole('button', { name: 'Envoyer', exact: true }).click();
    await expect(dialog.locator('[data-send-each-result]')).toHaveText('2 messages envoyés.');
    expect(mail.received.map((r) => r.to)).toEqual([['alix@exemple.test'], ['bo@exemple.test']]);
    await dialog.getByRole('button', { name: 'Fermer' }).last().click();
    const kept = (await api<Item[]>(page, 'items.list', { projectId })).filter((i) => i.typeKey === 'inscription');
    expect(kept.map((i) => [i.fields.courriel, i.fields.convoquee_le])).toEqual([['alix@exemple.test', isoToday()], ['bo@exemple.test', isoToday()]]);

    // Déjà convoquées : personne n'est coché d'avance.
    await page.getByRole('button', { name: `Convoquer les personnes de ${session.ref}` }).click();
    await expect(dialog.getByText('Personnes (0 sur 2)')).toBeVisible();
    await dialog.getByRole('button', { name: 'Fermer' }).last().click();

    await ongletProjet(page, 'Fiche projet');
    const todo = page.getByTestId('closure-todo');
    await todo.locator('summary').click();
    await expect(todo).toContainText('Prévenir les équipes');
    await expect(todo).toContainText('en retard');
    await todo.scrollIntoViewIfNeeded();
    await shot(page, 'd1110-06-reste-avant-cloture', { hideNotifications: true });
    await lisibleClairEtSombre(page, 'Ce qui reste avant la clôture');

    // Clôturer : les réservations qui n'ont pas commencé partent avec elle si on le demande ; celle en cours reste.
    const today = isoToday();
    const { id: thingId } = await api<{ id: string }>(page, 'bookings.addThing', { name: 'Salle Horizon', kind: 'room', place: '', count: 1, notes: '' });
    const book = (from: number, to: number, label: string) =>
      api(page, 'bookings.save', { thingId, startAt: `${addDays(today, from)}T09:00`, endAt: `${addDays(today, to)}T11:00`, quantity: 1, label, projectId, itemId: null });
    await book(-1, 1, 'En cours');
    await book(5, 5, 'Plus tard');
    await expect(todo).toContainText('2 réservations à venir ou en cours');
    await page.locator('.closure-panel').getByRole('button', { name: 'Clôturer le projet…' }).click();
    const release = dialog.getByTestId('closure-release');
    await expect(release).toContainText('1 réservation déjà commencée reste.');
    const cancel = release.getByLabel(/Annuler la réservation/);
    await expect(cancel).not.toBeChecked();
    await cancel.check();
    await release.scrollIntoViewIfNeeded();
    await shot(page, 'd1110-07-cloture-reservations', { hideNotifications: true });
    await dialog.getByRole('radio', { name: /exception|dérogation/i }).check();
    await dialog.locator('textarea').last().fill('Fin de l’essai.');
    await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
    await expect(dialog).toBeHidden();
    expect((await api<{ label: string }[]>(page, 'bookings.list', { projectId })).map((b) => b.label)).toEqual(['En cours']);
  } finally {
    await app.close();
    await mail.close();
  }
});

test('Studio : le réglage « Invités et programme » se pose, se règle et se retire dans un brouillon', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Studio');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Studio'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await rubrique(page, 'Méthodes');
    await page.getByRole('button', { name: 'Créer une méthode vide' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Nom de la méthode').fill('Méthode à régler');
    await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
    await ouvrirReglagesSiEditeur(page);
    await page.getByRole('tab', { name: 'Types d’éléments' }).click();
    const part = page.getByTestId('guests-studio');
    await part.locator('summary').click();
    await part.getByRole('button', { name: 'Partir de l’exemple recommandé' }).click();
    await expect(part.getByLabel('Salle ou lieu')).toHaveValue('lieu');
    await expect(part.getByLabel('Statut « vient »')).toHaveValue('vient');
    await part.getByLabel('Arrivée le jour même').selectOption('');
    await shot(page, 'd1110-08-studio', { hideNotifications: true });
    await lisibleClairEtSombre(page, 'Réglage des invités');
    const save = async () => {
      await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
      await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
      const draft = (await api<{ key: string; version: string; status: string }[]>(page, 'methods.list', { includeDrafts: true })).find((d) => d.status === 'draft')!;
      return (await api<{ definition: MethodDefinition }>(page, 'methods.get', { key: draft.key, version: draft.version })).definition;
    };
    const kept = (await save()).modules as { guests: { guests: object } };
    expect(kept.guests).toMatchObject({ programme: { placeField: 'lieu' }, guests: { nameField: 'nom' } });
    expect(kept.guests.guests).not.toHaveProperty('presentField');
    await part.getByRole('button', { name: 'Retirer ce réglage de la méthode' }).click();
    expect((await save()).modules?.guests).toBeUndefined();
  } finally {
    await app.close();
  }
});
