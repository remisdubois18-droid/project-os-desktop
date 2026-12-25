/**
 * Images `img-*` des premiers pas, pour les chapitres « Installer et démarrer », « Espace de travail et sauvegarde » et « Ma journée et
 * rappels » : la clé de secours, « Mon travail », les rappels, la recherche et la sauvegarde programmée. Une application, trois projets.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { addDays, dayNumber } from '../../src/core/domain/dates';
import { holidayDates } from '../../src/core/domain/public-holidays';
import { ensureTestVault, isoToday, launch, sandbox } from './app';
import { autresGestes } from './helpers/autres-gestes';
import { ouvrirProjet, partie, rubrique } from './helpers/espaces';
import { cadrer, CAMILLE, creerMesProjets, HUGO, INES, NADIA, PHRASE, reposer } from './helpers/guide-exemple';
import { photoGuide } from './helpers/photo-guide';
import { appelPont } from './helpers/pont';

/** Énième jour de travail après aujourd'hui (avant, si négatif) : ni fin de semaine ni férié, quel que soit le jour où le parcours est joué. */
function travail(rang: number): string {
  let jour = isoToday();
  for (let reste = Math.abs(rang); reste > 0; ) {
    jour = addDays(jour, Math.sign(rang));
    // Le jour 0 de `dayNumber` est un jeudi (1er janvier 1970) : 2 et 3 sont le samedi et le dimanche.
    const semaine = ((dayNumber(jour) % 7) + 7) % 7;
    if (semaine !== 2 && semaine !== 3 && !holidayDates(Number(jour.slice(0, 4))).includes(jour)) reste -= 1;
  }
  return jour;
}

interface Fiche {
  id: string;
  rev: number;
}

/** Trois projets tenus à plusieurs, et la journée de Camille : un plan entamé, deux retards, la semaine qui vient. */
async function preparer(page: Page): Promise<void> {
  for (const name of [NADIA, HUGO, INES]) await appelPont(page, 'people.add', { name });
  const projet = async (name: string, code: string): Promise<string> => (await appelPont<{ id: string }>(page, 'projects.create', { name, code, methodKey: 'builtin.simple', fields: {} })).id;
  const site = await projet('Refonte du site', 'SITE');
  const accueil = await projet('Nouvel accueil', 'ACCUEIL');
  const suivi = await projet('Outil de suivi', 'SUIVI');

  const action = (projectId: string, title: string, responsable: string, rang: number) =>
    appelPont<Fiche>(page, 'items.create', { projectId, typeKey: 'action', title, fields: { responsable, echeance: travail(rang) } });
  const passer = async (fiche: Promise<Fiche>, to: string): Promise<Fiche> => {
    const { id, rev } = await fiche;
    return appelPont<Fiche>(page, 'items.transition', { id, rev, to });
  };
  const decision = (projectId: string, title: string, decideur: string, rang: number) =>
    appelPont<Fiche>(page, 'items.create', { projectId, typeKey: 'decision', title, fields: { decideur, date_limite: travail(rang), date_decision: travail(rang) } });
  const reunion = async (projectId: string, title: string, rang: number, presents: readonly string[]) => {
    const { meeting } = await appelPont<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId, title, date: travail(rang) });
    for (const name of presents) await appelPont(page, 'meetings.addParticipant', { meetingId: meeting.id, name });
  };

  await passer(action(site, 'Écrire le cahier des charges', CAMILLE, -20), 'terminee');
  await passer(action(site, 'Dessiner la page d’accueil', INES, -9), 'terminee');
  await action(site, 'Relire la maquette', CAMILLE, -2);
  const reponses = await action(site, 'Répondre aux questions du prestataire', CAMILLE, 0);
  await action(site, 'Rassembler les textes des pages', CAMILLE, 2);
  await passer(action(site, 'Chiffrer le budget des photos', HUGO, 8), 'en_cours');
  const budget = await passer(action(site, 'Faire valider le budget annuel', NADIA, 12), 'bloquee');
  await appelPont(page, 'comment.add', { itemId: budget.id, text: 'Le budget passe au prochain Comité de suivi.' });
  await decision(site, 'Retenir le budget de la deuxième étape', CAMILLE, 2);
  await reunion(site, 'Comité de suivi', 1, [CAMILLE, NADIA, HUGO]);

  await passer(action(accueil, 'Mesurer le hall', HUGO, -12), 'terminee');
  await action(accueil, 'Valider le plan des bureaux', CAMILLE, -4);
  await action(accueil, 'Commander le mobilier', HUGO, 1);
  await action(accueil, 'Prévenir les équipes des travaux', CAMILLE, 1);
  await reunion(accueil, 'Visite des locaux', 3, [CAMILLE, INES]);

  await passer(action(suivi, 'Lister les données à reprendre', NADIA, -6), 'terminee');
  await action(suivi, 'Préparer la formation', CAMILLE, 3);

  // Le plan du jour : une tâche faite, un élément de projet, une tâche personnelle.
  const tache = async (title: string, minutes: number): Promise<string> =>
    (await appelPont<{ id: string }>(page, 'myday.addTask', { title, dueOn: null, high: false, minutes, day: isoToday() })).id;
  await appelPont(page, 'myday.setTaskDone', { id: await tache('Envoyer l’ordre du jour du Comité de suivi', 15), done: true });
  await appelPont(page, 'myday.plan', { day: isoToday(), targets: [{ kind: 'item', id: reponses.id }] });
  await appelPont(page, 'myday.setMinutes', { kind: 'item', id: reponses.id, minutes: 45 });
  await tache('Rappeler Inès pour les photos', 20);

  await appelPont(page, 'reminder.create', { itemId: budget.id, note: 'Voir avec Nadia avant le Comité de suivi', when: { kind: 'at', at: new Date(Date.now() - 1000).toISOString() } });
  await appelPont(page, 'reminder.create', { itemId: null, note: 'Préparer la salle du Comité de suivi', when: { kind: 'at', at: new Date(`${travail(1)}T09:00:00`).toISOString() } });
}

test('images du guide : premiers pas', async () => {
  test.setTimeout(150_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const photo = async (nom: string): Promise<void> => {
    await reposer(page);
    await photoGuide(page, nom);
  };
  try {
    await creerMesProjets(page);

    // La clé de secours, proposée dès la création : la feuille de mots, puis on renonce (rien n'est créé).
    await page.locator('[data-recovery-offer]').getByRole('button', { name: 'Créer la clé de secours…' }).click();
    await page.getByRole('dialog').getByLabel('Mot de passe de l’Espace de travail').fill(PHRASE);
    await page.getByRole('button', { name: 'Montrer la feuille' }).click();
    const feuille = page.getByRole('dialog', { name: 'Imprimez cette feuille' });
    await expect(feuille.locator('[data-recovery-sheet]').getByRole('listitem')).toHaveCount(13);
    await photo('img-cle-secours');
    await feuille.getByRole('button', { name: 'Abandonner' }).click();
    await expect(page.locator('[data-recovery-offer]')).toHaveCount(0);

    // Sauvegarde programmée réglée et faite une fois : elle montre sa dernière réussite, et rien ne la réclame sur « Mon travail ».
    await ensureTestVault(page);
    const copies = join(s.root, 'Sauvegardes');
    mkdirSync(copies);
    await appelPont(page, 'backup.scheduleSet', { destination: copies, rhythm: { kind: 'weekly', day: 5, time: '12:00' }, keep: 10, password: PHRASE });
    await preparer(page);
    await appelPont(page, 'backup.scheduleRunNow');
    await page.reload();

    // Les rappels, par-dessus « Mon travail ».
    await partie(page, 'Ma journée');
    await expect(page.getByTestId('day-plan').getByRole('listitem')).toHaveCount(3);
    await expect(page.getByRole('region', { name: /^Réunions de la semaine/ })).toContainText('Visite des locaux');
    await page.getByTestId('reminders-button').click();
    const rappels = page.getByTestId('reminders-panel');
    await expect(rappels.locator('[data-reminder-due="true"]')).toContainText('Maintenant');
    await expect(rappels.locator('[data-group="overdue"]')).toContainText('Relire la maquette');
    await photo('img-rappels');
    await rappels.getByRole('button', { name: 'Fermer' }).click();
    await expect(rappels).toHaveCount(0);

    // « Mon travail », la première échéance de la semaine entière en bas de l'écran.
    const semaine = page.getByRole('list', { name: /^Plus tard cette semaine/ }).getByRole('listitem');
    await expect(semaine).toHaveCount(3);
    await semaine.first().evaluate((el) => (el as unknown as { scrollIntoView(o: { block: 'end' }): void }).scrollIntoView({ block: 'end' }));
    await photo('img-mon-travail');

    // La recherche, un projet ouvert : ses gestes, l'aide, puis les contenus trouvés.
    await ouvrirProjet(page, 'Refonte du site');
    await page.keyboard.press('Control+K');
    const recherche = page.getByRole('dialog', { name: 'Rechercher ou demander' });
    await recherche.getByRole('combobox', { name: 'Rechercher ou demander' }).fill('budget');
    await expect(recherche.getByRole('option').filter({ hasText: 'Aide : ' })).toBeVisible();
    await expect(recherche.getByRole('option').filter({ hasText: 'Faire valider le budget annuel' }).first()).toBeVisible();
    await photo('img-recherche');
    await page.keyboard.press('Escape');

    // La carte « Sauvegarde programmée », remplie ; le dossier de l'essai y laisse la place à celui d'un vrai poste, sans être enregistré.
    await rubrique(page, 'Sauvegarde et restauration');
    await autresGestes(page);
    const carte = page.getByTestId('backup-schedule');
    await expect(carte.getByTestId('backup-schedule-last')).toContainText('Mes projets');
    await carte.getByLabel('Dossier des sauvegardes').fill('E:\\Sauvegardes Project OS');
    await cadrer(carte);
    await photo('img-sauvegarde-programmee');
  } finally {
    await app.close().catch(() => undefined);
  }
});
