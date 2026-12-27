/**
 * D-719 à D-721, dans l'application assemblée (serveur d'IA simulé) : décrire un projet, un schéma et une méthode, voir ce qui part, relire, créer.
 * Sans service d'IA, rien ne paraît.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { launch, sandbox, shot } from './app';
import { decrire, graves, mesurerAccessibilite } from './helpers/accessibilite';
import { autresGestes } from './helpers/autres-gestes';
import { rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { nouvelleMethode } from './helpers/studio-galerie';

const PLAN = {
  titre: 'Salle partagée',
  roles: ['Chef de projet', 'Équipe travaux'],
  elements: [
    { id: '1', type: 'action', titre: 'Recueillir les besoins', etape: 'cadrage', duree: 5, roles: ['Chef de projet'], description: 'Rencontrer les futurs utilisateurs.' },
    { id: '2', type: 'action', titre: 'Faire les travaux', etape: 'realisation', duree: 15, apres: ['1'], roles: ['Équipe travaux'] },
    { id: '3', type: 'action', titre: 'Ouvrir la salle', etape: 'realisation', duree: 1, apres: ['2'], roles: ['Chef de projet'] },
  ],
};
const SCHEMA = {
  titre: 'Demande de matériel',
  couloirs: [{ id: 'a', nom: 'Demandeur' }, { id: 'b', nom: 'Achats' }],
  elements: [
    { id: 1, texte: 'Demande reçue', forme: 'debut', couloir: 'a' },
    { id: 2, texte: 'Montant élevé ?', forme: 'decision', couloir: 'b' },
    { id: 3, texte: 'Demander l’accord', forme: 'etape', couloir: 'b' },
    { id: 4, texte: 'Matériel livré', forme: 'fin', couloir: 'a' },
  ],
  liens: [{ de: 1, vers: 2 }, { de: 2, vers: 3, texte: 'Oui' }, { de: 2, vers: 4, texte: 'Non' }, { de: 3, vers: 4 }],
};
const METHODE = { nom: 'Formations', pour: 'Les formations internes', suivi: ['reunions', 'documents'], etapes: [{ nom: 'Préparer', validation: 'Accord du responsable', documents: [{ nom: 'Programme', obligatoire: true }] }, { nom: 'Animer', reunions: [{ nom: 'Point hebdomadaire' }] }, { nom: 'Tirer le bilan' }], niveaux: [] };

test('décrire, voir ce qui part, relire, créer : plan, schéma et méthode', async () => {
  test.setTimeout(240_000);
  const server = await startSimulatedAssistantServer({ reply: (t) => JSON.stringify(t.includes('SALLE') ? PLAN : t.includes('MATERIEL') ? SCHEMA : METHODE) });
  const s = sandbox();
  const { app, page } = await launch(s);
  const chats = () => server.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion'));
  const dialog = page.getByRole('dialog');
  const sain = async (p: Page, ecran: string) => {
    const v = graves((await mesurerAccessibilite(p)).violations);
    expect(v, `${ecran}\n${decrire(v)}`).toEqual([]);
  };
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByLabel('Nom de l’Espace de travail').fill('Propositions');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Propositions'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Propositions');

    // Sans service d'IA : aucun bouton de plus.
    await rubrique(page, 'Projets');
    await autresGestes(page, 'Autres façons de créer');
    await expect(page.getByTestId('from-template-open-dialog')).toBeVisible();
    const entree = page.getByRole('button', { name: 'Décrire et laisser l’IA proposer…' });
    await expect(entree).toHaveCount(0);

    // Service branché, accord donné à un autre assistant : la fenêtre dit quoi faire.
    const made = await appelPont<{ id: string }>(page, 'providers.create', { providerId: 'ollama', baseUrl: server.base.openai, model: 'modele-simule-a' });
    await appelPont(page, 'providers.test', { id: made.id });
    const activer = async (assistants: string[]) => {
      const c = await appelPont<{ id: string; rev: number }>(page, 'providers.get', { id: made.id });
      await appelPont(page, 'providers.enable', { id: c.id, rev: c.rev, consent: true, assistants });
    };
    await activer(['project']);
    await entree.click();
    await expect(dialog).toContainText('n’a votre accord');
    await dialog.getByRole('button', { name: 'Annuler' }).click();
    await activer(['project', 'administration']);

    // Un plan.
    await entree.click();
    await dialog.getByLabel('Méthode').selectOption({ label: 'Gestion de projet par phases' }).catch(async () => dialog.getByLabel('Méthode').selectOption({ index: 1 }));
    await dialog.getByLabel('Que voulez-vous faire ?').fill('SALLE : ouvrir une salle de réunion partagée en deux mois.');
    await shot(page, 'd720-01-description');
    await sain(page, 'description');
    await dialog.getByRole('button', { name: 'Voir ce qui part' }).click();
    await expect(dialog.getByRole('heading', { name: 'Ce qui part' })).toBeFocused();
    await expect(dialog.locator('[data-sent-text]')).toContainText('SALLE : ouvrir une salle');
    expect(chats()).toHaveLength(0);
    await shot(page, 'd720-02-apercu');
    await sain(page, 'aperçu');
    await dialog.getByRole('button', { name: /^Envoyer à/ }).click();
    const travaux = dialog.locator('[data-proposed-item="Faire les travaux"]');
    await expect(travaux).toContainText('Jour 6 à 20');
    expect(chats()).toHaveLength(1);
    await shot(page, 'd720-03-plan');
    await sain(page, 'plan');
    // Rien n'existe encore.
    expect(await appelPont<unknown[]>(page, 'projects.list', {})).toHaveLength(0);
    await dialog.getByRole('button', { name: 'Créer le projet…' }).click();
    await expect(dialog.getByLabel('Nom du projet')).toHaveValue('Salle partagée');
    await dialog.getByLabel('Date de début').fill('2026-09-07');
    await shot(page, 'd720-04-creer');
    await dialog.getByRole('button', { name: 'Retour au plan' }).click();
    await expect(travaux).toBeVisible();
    await dialog.getByRole('button', { name: 'Créer le projet…' }).click();
    await dialog.getByLabel('Date de début').fill('2026-09-07');
    await dialog.getByRole('button', { name: 'Créer le projet', exact: true }).click();
    await expect(dialog).toBeHidden({ timeout: 30_000 });
    const [project] = await appelPont<{ id: string; name: string }[]>(page, 'projects.list', {});
    expect(project!.name).toBe('Salle partagée');
    const items = await appelPont<{ title: string }[]>(page, 'items.list', { projectId: project!.id });
    expect(items.map((i) => i.title)).toEqual(expect.arrayContaining(PLAN.elements.map((e) => e.titre)));

    // Un schéma, dans ce projet.
    await ongletProjet(page, 'Schémas');
    await page.getByRole('button', { name: /Nouveau schéma/ }).first().click();
    await dialog.getByRole('radio', { name: /Procédure/ }).check();
    await dialog.getByRole('button', { name: 'Décrire et laisser l’IA proposer…' }).click();
    await dialog.getByLabel('Que doit montrer le schéma ?').fill('MATERIEL : le parcours d’une demande.');
    await dialog.getByRole('button', { name: 'Voir ce qui part' }).click();
    await dialog.getByRole('button', { name: /^Envoyer à/ }).click();
    await expect(dialog.getByRole('img', { name: /Procédure de 4 éléments/ })).toBeVisible();
    // Quitter une proposition se confirme.
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(2);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await shot(page, 'd721-01-schema');
    await sain(page, 'schéma');
    await dialog.getByRole('button', { name: 'Partir de ce schéma' }).click();
    await expect(dialog.getByLabel('Titre du schéma')).toHaveValue('Demande de matériel');
    await shot(page, 'd721-02-nouveau');
    await dialog.getByRole('button', { name: 'Créer le schéma' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Montant élevé ?').first()).toBeVisible();
    await shot(page, 'd721-03-editeur');

    // Une méthode : la proposition remplit les pages, un brouillon seulement.
    await rubrique(page, 'Méthodes');
    await nouvelleMethode(page);
    await page.locator('[data-gallery-path="describe"]').click();
    await dialog.getByLabel('Comment vos projets se déroulent-ils ?').fill('Des formations, avec un accord avant de réserver.');
    await dialog.getByRole('button', { name: 'Voir ce qui part' }).click();
    await dialog.getByRole('button', { name: /^Envoyer à/ }).click();
    await expect(dialog).toContainText('Validation : Accord du responsable');
    await shot(page, 'd721-04-methode');
    await page.evaluate(`document.documentElement.setAttribute('data-theme', 'dark')`);
    await shot(page, 'd721-04-methode-sombre');
    await sain(page, 'méthode, sombre');
    await page.evaluate(`document.documentElement.setAttribute('data-theme', 'light')`);
    await sain(page, 'méthode');
    await dialog.getByRole('button', { name: 'Relire page par page…' }).click();
    await expect(dialog.getByLabel(/Nom de la méthode|Comment s’appelle/).first()).toHaveValue('Formations');
    await dialog.getByRole('button', { name: 'Suivant' }).click();
    await shot(page, 'd721-05-pages');
    await dialog.getByRole('button', { name: 'Créer et essayer ma méthode' }).click();
    await expect.poll(async () => (await appelPont<{ name: string; status: string }[]>(page, 'methods.list', { includeDrafts: true })).find((m) => m.name === 'Formations')?.status).toBe('draft');
    expect(chats()).toHaveLength(3);
  } finally {
    await app.close();
    await server.close();
  }
});
