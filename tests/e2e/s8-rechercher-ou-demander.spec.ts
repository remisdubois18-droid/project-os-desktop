/**
 * S8 de l'audit de simplicité (D-444, demande de rémis du 17/12/2026) — une seule entrée « Rechercher ou demander », dans la barre
 * du haut et par Ctrl + K : on écrit ce qu'on veut faire et on y va directement ; l'assistant branché reçoit la question.
 * Parcours réel, contre le serveur simulé du protocole Anthropic (aucune clé réelle, aucun réseau extérieur) :
 * - dans un projet, « ajouter un risque » propose le geste en tête, avec son chemin (projet › espace › rubrique) ; Entrée ouvre
 *   la rubrique « Risques et points ouverts » (ex-« RAID ») de l'espace « Risques et décisions » ;
 * - hors projet, « sauvegarde » mène à la page de sauvegarde, sans IA ;
 * - « Demander à l’assistant » recopie la question dans l'assistant : rien ne part avant que la personne envoie.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { launch, sandbox } from './app';
import { ouvrirProjet, partie, rubrique } from './helpers/espaces';
import { espaceProjet, rubriqueProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { fenetre } from './helpers/sm29-releves';

const KEY = 'sk-ant-cle-simulee-e2e-s8';
const CAPTURES = process.env.S8_CAPTURES;
const dialogue = (page: Page) => page.getByRole('dialog', { name: 'Rechercher ou demander' });
const champ = (page: Page) => dialogue(page).getByRole('combobox', { name: 'Rechercher ou demander' });

test('S8 : rechercher ou demander, gestes trouvés sans IA et question passée à l’assistant', async () => {
  test.setTimeout(240_000);
  const server = await startSimulatedAssistantServer({ key: KEY, models: ['claude-opus-simule-2'], reply: () => JSON.stringify({ answer: 'Réponse simulée.', sources: [] }) });
  const s = sandbox();
  const { app, page } = await launch(s);
  const chats = () => server.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion'));
  try {
    await fenetre(app, 1366, 768, 1);
    await page.getByLabel('Nom de l’espace').fill('Bureau Projets');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Bureau Projets'));
    await page.getByLabel('Votre nom').fill('Camille Martin');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Bureau Projets');
    const plusTard = page.getByRole('button', { name: 'Plus tard' });
    if (await plusTard.count()) await plusTard.first().click();
    await appelPont(page, 'projects.create', { name: 'Refonte de l’intranet', code: 'INTRA', methodKey: 'builtin.phases', fields: {} });
    await page.reload();
    await partie(page, 'Ma journée');

    // Le bouton est dans la barre du haut, sur toutes les parties.
    const bouton = page.getByRole('navigation', { name: 'Parties de l’application' }).getByRole('button', { name: 'Rechercher ou demander', exact: true });
    await expect(bouton).toBeVisible();
    await expect(bouton).toHaveAttribute('aria-keyshortcuts', 'Control+K');

    // Dans un projet : le geste « Ajouter un risque » en tête, avec son chemin ; Entrée ouvre RAID dans « Risques et décisions ».
    await ouvrirProjet(page, 'Refonte de l’intranet');
    await page.keyboard.press('Control+K');
    await expect(dialogue(page)).toBeVisible();
    await champ(page).fill('ajouter un risque');
    const gestes = dialogue(page).locator('[data-search-gestures]');
    await expect(gestes).toContainText('Aller à');
    const premier = gestes.locator('[data-gesture]').first();
    await expect(premier).toContainText('Ajouter un risque');
    await expect(premier).toContainText('Projet « Refonte de l’intranet » › Risques et décisions › Risques et points ouverts');
    if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/s8-geste.png` });
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(dialogue(page)).toHaveCount(0);
    await expect(espaceProjet(page, 'Risques et décisions')).toHaveAttribute('aria-current', 'true');
    await expect(rubriqueProjet(page, 'Risques et points ouverts', { exact: true })).toHaveAttribute('aria-current', 'page');
    // Même geste après être passé ailleurs dans le projet : la rubrique s'ouvre encore (la route nomme déjà RAID).
    await espaceProjet(page, 'Planning').click();
    await expect(espaceProjet(page, 'Planning')).toHaveAttribute('aria-current', 'true');
    await page.keyboard.press('Control+K');
    await champ(page).fill('ajouter un risque');
    await dialogue(page).locator('[data-gesture]').first().click();
    await expect(rubriqueProjet(page, 'Risques et points ouverts', { exact: true })).toHaveAttribute('aria-current', 'page');

    // Hors projet : « sauvegarde » mène à la page de sauvegarde, sans IA.
    await partie(page, 'Ma journée');
    await bouton.click();
    await champ(page).fill('sauvegarde');
    await dialogue(page).locator('[data-gesture]').filter({ hasText: 'Faire ou restaurer une sauvegarde' }).click();
    await expect(page.getByRole('heading', { level: 1, name: /Sauvegarde/ })).toBeVisible();
    expect(server.requests).toHaveLength(0);

    // Audit du 18/12/2026 (U4, TRV-14) : « c’est quoi RAID » mène à sa définition dans l’Aide, « Les mots du projet ».
    await bouton.click();
    await champ(page).fill('c’est quoi RAID');
    const mot = dialogue(page).locator('[data-gesture]').first();
    await expect(mot).toContainText('Comprendre « Risques et points ouverts »');
    await expect(mot).toContainText('Aide › Les mots du projet');
    await mot.click();
    await expect(page.getByRole('heading', { level: 1, name: 'Aide' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Les mots du projet' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-mot="risques-et-points-ouverts"]')).toHaveClass(/help-mot-choisi/);
    await expect(page.locator('[data-mot="risques-et-points-ouverts"]')).toContainText('on dit aussi : RAID');
    await expect(page.locator('[data-mot="jalon"]')).toContainText('point de contrôle à la fin d');
    expect(server.requests).toHaveLength(0);
    // Aucun assistant branché : rien à qui demander, le bouton n'est pas proposé.
    await bouton.click();
    await champ(page).fill('Quels projets sont en retard ?');
    await expect(dialogue(page).locator('[data-search-gestures], [role="status"]').first()).toBeVisible();
    await expect(dialogue(page).getByRole('button', { name: /^Demander à l’assistant/ })).toHaveCount(0);
    await page.keyboard.press('Escape');

    // L'assistant branché (serveur simulé) reçoit la question écrite ; rien ne part avant l'envoi par la personne.
    await appelPont(page, 'vault.create', { password: 'mot-de-passe-coffre-assistant-ia' });
    await appelPont(page, 'providers.create', { providerId: 'anthropic', label: 'Claude', baseUrl: server.base.anthropic });
    await rubrique(page, 'Assistant IA');
    const setup = page.locator('[data-claude-setup]');
    await setup.getByLabel('Clé API Anthropic').fill(KEY);
    await setup.getByRole('button', { name: 'Vérifier la clé' }).click();
    await expect(setup.locator('[data-claude-test="ok"]')).toBeVisible();
    const consent = setup.locator('[data-claude-consent]');
    await consent.getByLabel(/J’accepte que mes questions/).check();
    await consent.getByRole('button', { name: 'Activer l’assistant' }).click();
    await expect(setup.locator('[data-claude-state="success"]')).toContainText('Assistant prêt');

    await partie(page, 'Portefeuille');
    await page.keyboard.press('Control+K');
    await champ(page).fill('Quels projets sont en retard ?');
    const demander = dialogue(page).getByRole('button', { name: /^Demander à l’assistant/ });
    await expect(demander).toContainText('« Quels projets sont en retard ? »');
    if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/s8-demander.png` });
    await demander.click();
    const conv = page.locator('[data-portfolio-assistant]');
    await expect(conv.getByLabel('Votre question')).toHaveValue('Quels projets sont en retard ?');
    expect(chats()).toHaveLength(0);
    // Depuis l'assistant déjà affiché : la nouvelle question remplace le champ.
    await page.keyboard.press('Control+K');
    await champ(page).fill('Quelles décisions attendent ?');
    await dialogue(page).getByRole('button', { name: /^Demander à l’assistant/ }).click();
    await expect(conv.getByLabel('Votre question')).toHaveValue('Quelles décisions attendent ?');
    expect(chats()).toHaveLength(0);
  } finally {
    await app.close();
    await server.close();
  }
});
