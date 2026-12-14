/**
 * Parcours Trello de bout en bout (fiche CONN-JT2, UC-39) contre le site Trello simulé local
 * (`tests/fixtures/conn-jt2/trello-server.ts`) : choix du connecteur « Trello : cartes d'un tableau », tableau, adresse de
 * l'API, authentification « Clé d'API et jeton » (la seule offerte), **deux secrets** saisis dans deux champs masqués et
 * enregistrés ensemble au coffre, test de connexion, analyse (aperçu), application confirmée, relance sans doublon ;
 * lecture seule (GET seulement), clé et jeton dans l'en-tête `Authorization` seulement, jamais dans l'adresse ni à l'écran.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { BOARD, OTHER_BOARD, LIST_TODO, TRELLO_KEY, TRELLO_TOKEN, startSimulatedTrello, trelloAuthorization, trelloCards } from '../fixtures/conn-jt2/trello-server';
import { ensureTestVault, launch, sandbox } from './app';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('parcours Trello de bout en bout : clé d’API et jeton (UC-39)', async () => {
  const trello = await startSimulatedTrello();
  trello.cards.push(...trelloCards(120), ...trelloCards(4, 1, LIST_TODO, OTHER_BOARD));
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace Trello');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Trello'));
    await page.getByLabel('Votre nom').fill('Recette fictive');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace Trello');
    await ensureTestVault(page);
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Intranet', methodKey: 'builtin.simple' });
    await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Connecteurs', exact: true }).click();
    await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
    await page.getByLabel('Nom de la connexion').fill('Cartes Trello');
    await page.getByLabel('Depuis un outil').click();
    await page.getByLabel('Connecteur', { exact: true }).selectOption({ label: 'Trello : cartes d’un tableau' });
    await expect(page.getByText('Depuis un outil : Trello : cartes d’un tableau')).toBeVisible();
    await expect(page.getByText('Lecture seule : rien n’est jamais écrit dans l’outil.')).toBeVisible();
    await page.getByLabel(/^Tableau Trello/).fill(BOARD.shortLink);
    await page.getByLabel('Adresse de base de l’outil (API)').fill(trello.url);
    // Le descripteur n'offre que « Clé d'API et jeton » : ni identifiant, ni autre choix.
    const auth = page.getByLabel('Authentification');
    await expect(auth.locator('option')).toHaveCount(1);
    await expect(auth.locator('option')).toHaveText('Clé d’API et jeton');
    await expect(page.getByLabel('Identifiant', { exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Colonne de « Titre »')).toHaveValue('Titre');
    await page.getByRole('button', { name: 'Créer la connexion' }).click();
    await expect(page.getByRole('heading', { name: 'Connexion « Cartes Trello »' })).toBeVisible();
    await expect(page.getByText('authentification : clé d’API et jeton')).toBeVisible();

    // Deux champs masqués ; le bouton attend les deux ; un seul enregistrement au coffre.
    const key = page.getByLabel('Clé d’API Trello', { exact: true });
    const token = page.getByLabel('Jeton Trello', { exact: true });
    await expect(key).toHaveAttribute('type', 'password');
    await expect(token).toHaveAttribute('type', 'password');
    const save = page.getByRole('button', { name: 'Enregistrer dans le coffre' });
    await expect(save).toBeDisabled();
    await key.fill(TRELLO_KEY);
    await expect(save).toBeDisabled();
    // Un blanc de copier-coller autour d'une valeur est retiré.
    await token.fill(` ${TRELLO_TOKEN} `);
    await save.click();
    await expect(page.getByText('Secret dans le coffre du poste')).toBeVisible();
    await expect(key).toHaveValue('');
    await expect(token).toHaveValue('');
    expect(trello.log).toHaveLength(0);
    await page.getByRole('button', { name: 'Tester la connexion' }).click();
    await expect(page.locator('[data-remote-test="ok"]')).toBeVisible();
    expect(trello.log.map((l) => l.method)).toEqual(['GET']);

    // Aperçu (analyse), rien d'écrit avant l'accord ; application confirmée ; relance sans doublon.
    await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
    await expect(page.getByRole('button', { name: 'Appliquer la synchronisation' })).toBeVisible();
    expect(await api<unknown[]>(page, 'items.list', { projectId: project.id })).toHaveLength(0);
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'appliquée' })).toBeVisible();
    const list = await api<{ title: string }[]>(page, 'items.list', { projectId: project.id });
    expect(list).toHaveLength(120);
    expect(list.map((i) => i.title)).toContain('Carte 120');
    await page.getByRole('button', { name: 'Nouvelle analyse' }).click();
    await expect(page.getByText('Rien à synchroniser').first()).toBeVisible();
    expect(await api<unknown[]>(page, 'items.list', { projectId: project.id })).toHaveLength(120);

    // Site : GET des cartes du tableau seulement, en-tête exact, jamais la clé ni le jeton dans l'adresse.
    expect(new Set(trello.log.map((l) => l.method))).toEqual(new Set(['GET']));
    expect(trello.log.every((l) => l.path.startsWith(`/1/boards/${BOARD.shortLink}/cards?`))).toBe(true);
    expect(trello.log.every((l) => l.headers.authorization === trelloAuthorization(TRELLO_KEY, TRELLO_TOKEN))).toBe(true);
    expect(trello.log.some((l) => l.path.includes(TRELLO_KEY) || l.path.includes(TRELLO_TOKEN) || /[?&](key|token)=/.test(l.path))).toBe(false);
    expect(trello.leakedInUrl).toBe(0);
    // Écran : ni la clé ni le jeton ne sont affichés.
    const shown = await page.locator('body').innerText();
    expect(shown.includes(TRELLO_KEY) || shown.includes(TRELLO_TOKEN)).toBe(false);
    // Résumé rendu à l'écran : jamais un secret.
    const summaries = JSON.stringify(await api<unknown[]>(page, 'connectors.list', { projectId: project.id }));
    expect(summaries.includes(TRELLO_KEY) || summaries.includes(TRELLO_TOKEN)).toBe(false);
  } finally {
    await app.close();
    await trello.close();
  }
});
