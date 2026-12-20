/**
 * Tranche kanban-focus (mandat D-288, CH-363) — « au clavier, changer le statut d'une carte juste après en avoir rangé une autre ».
 * Application construite, `PROJECT_OS_REQUIRE_ACCESS=1`, données fictives (Claire). Chaque `launch` est suivi de `applyHostedDisplay`.
 *
 * (1) Le geste de `mandat-l3-6-kanban-statuts` (l. 146 à 159) seul, pour le répéter sous charge (`--repeat-each`).
 * (2) La cause, voie 1, sans dépendre du hasard : après Alt + ↑ sur T-4, Claire place le focus sur T-2 ; un rendu du tableau survient
 *     (ici : une fiche modifiée ailleurs, comme un rechargement tardif sous charge) dans les 2,5 s du focus en attente de T-4. Le focus
 *     reste sur T-2 et Alt + → fait passer T-2, pas T-4. Même essai, seconde partie, la panne : le passage de T-2 est refusé par la
 *     méthode (« Bloquée » → « Terminée ») ; la carte reste, le refus nomme T-2, le focus reste sur T-2 et T-4 n'a pas bougé.
 * (3) La cause, voie 2 : Alt + → sur T-4, écriture retenue (`hold`), focus sur T-2 avant son retour ; au retour, le focus n'est pas
 *     repris par T-4.
 * (4) Touche Alt + flèche pendant le rechargement (verrou des touches) : elle est annoncée, la carte ne bouge pas, rien n'est rejoué.
 * (5) Archivage retenu, focus sur une autre carte avant le retour : la voisine de la carte archivée ne reprend pas le focus ;
 * (6) sans autre choix, la voisine le reçoit toujours.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import { IPC_INVOKE_CHANNEL, type ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { launch, sandbox, type Sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { chooseCardMenuEntry } from './helpers/carte-menu';
import { methodeL36 } from '../fixtures/mandat-l3-6/methode';
import { rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

const BOARD = 'Tableau des tâches';
const cardsIn = (page: Page, name: string) => page.locator(`.kanban-col[aria-label="Colonne ${name}"] .kanban-card .ref`).allTextContents();
const card = (page: Page, ref: string) => page.locator(`.kanban-card[data-item-ref="${ref}"] .kanban-card-open`);
const live = (page: Page) => page.getByTestId('kanban-live');
const refusal = (page: Page) => page.getByTestId('kanban-transition-refusal');
/** Référence de la carte dont le bouton d'ouverture a le focus (« aucune » sinon) : l'échec nomme la carte qui a pris le focus. */
type Active = { closest(selector: string): { getAttribute(name: string): string | null } | null } | null;
const focusedRef = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as { document: { activeElement: Active } }).document.activeElement?.closest('.kanban-card')?.getAttribute('data-item-ref') ?? 'aucune');
const stateOf = async (page: Page, id: string) => (await api<{ state: string }>(page, 'items.get', { id })).state;

async function prepare(s: Sandbox) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Focus au clavier');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Focus au clavier'));
  await page.getByLabel('Votre nom').fill('Claire');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const def: MethodDefinition = methodeL36();
  await api(page, 'methods.importDefinition', { definition: def });
  const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte du site', methodKey: def.key });
  const tache = (title: string) => api<{ id: string; ref: string }>(page, 'items.create', { projectId: projet.id, typeKey: 'tache', title, fields: { responsable: 'Claire' } });
  const t1 = await tache('Maquette de la page d’accueil');
  const t2 = await tache('Recette des formulaires');
  const t3 = await tache('Ancienne bannière');
  const t4 = await tache('Mise en ligne');
  await rubrique(page, 'Projets');
  await page.locator('.project-card', { hasText: 'Refonte du site' }).first().click();
  await ongletProjet(page, BOARD, { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(4);
  await expect(page.locator('.kanban-mode')).toHaveAttribute('data-status-follow', 'oui');
  return { app, page, t1, t2, t3, t4 };
}

/** Un rendu du tableau, provoqué par une fiche modifiée hors du tableau (même effet qu'un rechargement de la liste qui arrive tard). */
async function rerender(page: Page, item: { id: string; ref: string }, title: string) {
  const fresh = await api<{ rev: number }>(page, 'items.get', { id: item.id });
  await api(page, 'items.update', { id: item.id, rev: fresh.rev, title });
  await expect(page.locator(`.kanban-card[data-item-ref="${item.ref}"]`)).toContainText(title);
}

/**
 * Retient les appels `method` sur le canal du pont, côté processus principal (même procédé que `mandat-l3-5-point`), jusqu'à l'appel
 * de la fonction rendue : le retour de l'écriture arrive alors après le geste suivant de Claire, comme sous charge.
 */
async function hold(app: ElectronApplication, method: string): Promise<() => Promise<void>> {
  await app.evaluate(({ ipcMain }, { channel, method }) => {
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers;
    const original = handlers.get(channel);
    if (!original) throw new Error('canal du pont introuvable');
    const g = globalThis as unknown as { __release?: () => void; __held?: boolean };
    g.__held = false;
    const gate = new Promise<void>((resolve) => (g.__release = resolve));
    ipcMain.removeHandler(channel);
    ipcMain.handle(channel, async (event, payload: { method?: string }) => {
      if (payload?.method === method) {
        g.__held = true;
        await gate;
      }
      return original(event, payload);
    });
  }, { channel: IPC_INVOKE_CHANNEL, method });
  return () => app.evaluate(() => (globalThis as unknown as { __release: () => void }).__release());
}

test('le geste : Alt + ↑ sur T-4, puis Alt + → sur T-2 fait passer T-2 et lui laisse le focus', async () => {
  test.setTimeout(180_000);
  const { app, page, t2, t4 } = await prepare(sandbox());
  await expect.poll(() => cardsIn(page, 'À faire')).toEqual(['T-1', 'T-2', 'T-3', 'T-4']);
  await card(page, 'T-4').focus();
  await page.keyboard.press('Alt+ArrowUp');
  await expect.poll(() => cardsIn(page, 'À faire')).toEqual(['T-1', 'T-2', 'T-4', 'T-3']);
  expect(await stateOf(page, t4.id)).toBe('a_faire');
  await card(page, 'T-2').focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect.poll(async () => [await stateOf(page, t2.id), await stateOf(page, t4.id)]).toEqual(['en_cours', 'a_faire']);
  await expect(live(page)).toHaveText(/T-2 passe à « En cours »/);
  await expect(card(page, 'T-2')).toBeFocused();
  await app.close();
});

test('la cause : un rendu pendant le focus en attente de T-4 ne reprend pas le focus que Claire a mis sur T-2 ; panne : refus de la méthode', async () => {
  test.setTimeout(180_000);
  const { app, page, t1, t2, t3, t4 } = await prepare(sandbox());
  await card(page, 'T-4').focus();
  await page.keyboard.press('Alt+ArrowUp');
  await expect.poll(() => cardsIn(page, 'À faire')).toEqual(['T-1', 'T-2', 'T-4', 'T-3']);
  await card(page, 'T-2').focus();
  await rerender(page, t3, 'Ancienne bannière (à retirer)');
  // Avant la correction : le rendu rendait le focus à T-4 (focus en attente du geste précédent), et Alt + → partait de T-4.
  expect(await focusedRef(page)).toBe('T-2');
  await expect(card(page, 'T-2')).toBeFocused();
  await page.keyboard.press('Alt+ArrowRight');
  await expect.poll(() => stateOf(page, t2.id)).toBe('en_cours');
  await expect(live(page)).toHaveText(/T-2 passe à « En cours »/);
  await expect(card(page, 'T-2')).toBeFocused();
  expect(await stateOf(page, t4.id)).toBe('a_faire');
  // T-2 passe à « Bloquée » (passage prévu : « Bloquer »), une fois la liste rechargée (sinon la touche part de l'ancien ordre et le verrou l'écarte).
  await expect.poll(() => cardsIn(page, 'En cours')).toEqual(['T-2']);
  await page.keyboard.press('Alt+ArrowRight');
  await expect.poll(() => stateOf(page, t2.id)).toBe('bloquee');
  await expect(card(page, 'T-2')).toBeFocused();
  await expect.poll(() => cardsIn(page, 'Bloquée')).toEqual(['T-2']);

  // Panne : rangement de T-4, focus sur T-2, rendu, puis un passage que la méthode refuse (« Bloquée » → « Terminée »).
  await expect.poll(() => cardsIn(page, 'À faire')).toEqual(['T-1', 'T-4', 'T-3']);
  await card(page, 'T-4').focus();
  await page.keyboard.press('Alt+ArrowUp');
  await expect.poll(() => cardsIn(page, 'À faire')).toEqual(['T-4', 'T-1', 'T-3']);
  await card(page, 'T-2').focus();
  await rerender(page, t1, 'Maquette de la page d’accueil (v2)');
  expect(await focusedRef(page)).toBe('T-2');
  await expect(card(page, 'T-2')).toBeFocused();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(refusal(page)).toContainText('T-2 ne peut pas passer de « Bloquée » à « Terminée »');
  await expect(card(page, 'T-2')).toBeFocused();
  expect(await stateOf(page, t2.id)).toBe('bloquee');
  expect(await stateOf(page, t4.id)).toBe('a_faire');
  await expect.poll(() => cardsIn(page, 'À faire')).toEqual(['T-4', 'T-1', 'T-3']);
  await app.close();
});

test('changement de colonne : Claire choisit une autre carte avant le retour de l’écriture ; le focus reste sur son choix', async () => {
  test.setTimeout(180_000);
  const { app, page, t2, t3, t4 } = await prepare(sandbox());
  // L'écriture du passage est retenue : son retour arrive après le choix d'une autre carte, comme sous charge.
  const release = await hold(app, 'items.transition');
  await card(page, 'T-4').focus();
  await page.keyboard.press('Alt+ArrowRight');
  await card(page, 'T-2').focus();
  // Le passage s'écrit dans un lot (D-420) : une lecture de l'état attendrait la fin du lot, donc le retour de l'écriture retenue.
  // Lecture lancée maintenant, vérifiée après le retour : elle rend l'état validé par le lot.
  await expect.poll(() => app.evaluate(() => (globalThis as unknown as { __held?: boolean }).__held === true)).toBe(true);
  const stateAfterBatch = stateOf(page, t4.id);
  await release();
  expect(await stateAfterBatch).toBe('en_cours');
  await expect.poll(() => stateOf(page, t4.id)).toBe('en_cours');
  await expect.poll(() => cardsIn(page, 'En cours')).toEqual(['T-4']);
  await expect(live(page)).toHaveText(/T-4 passe à « En cours »/);
  await rerender(page, t3, 'Ancienne bannière (à retirer)');
  // Avant la correction : le retour de l'écriture reposait le focus en attente sur T-4, et le rendu suivant le lui rendait.
  expect(await focusedRef(page)).toBe('T-2');
  await expect(card(page, 'T-2')).toBeFocused();
  await page.keyboard.press('Alt+ArrowRight');
  await expect.poll(() => stateOf(page, t2.id)).toBe('en_cours');
  await expect.poll(() => cardsIn(page, 'En cours')).toEqual(['T-4', 'T-2']);
  await expect(card(page, 'T-2')).toBeFocused();
  await app.close();
});

test('touche pendant le rechargement : elle est annoncée, la carte ne bouge pas, rien n’est rejoué', async () => {
  test.setTimeout(180_000);
  const { app, page, t2, t4 } = await prepare(sandbox());
  // Le rangement de T-4 est retenu : la liste n'est pas rechargée, le verrou des touches est actif (2 s au plus).
  const release = await hold(app, 'items.reorder');
  await card(page, 'T-4').focus();
  await page.keyboard.press('Alt+ArrowUp');
  await card(page, 'T-2').focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(live(page)).toHaveText('Déplacement en cours : réessayez dans un instant.');
  expect(await stateOf(page, t2.id)).toBe('a_faire');
  await release();
  await expect.poll(() => cardsIn(page, 'À faire')).toEqual(['T-1', 'T-2', 'T-4', 'T-3']);
  // La touche ignorée n'est pas rejouée : T-2 est toujours « À faire » ; une nouvelle touche, elle, fait le passage.
  expect(await stateOf(page, t2.id)).toBe('a_faire');
  expect(await stateOf(page, t4.id)).toBe('a_faire');
  await card(page, 'T-2').focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect.poll(async () => [await stateOf(page, t2.id), await stateOf(page, t4.id)]).toEqual(['en_cours', 'a_faire']);
  await expect(live(page)).toHaveText(/T-2 passe à « En cours »/);
  await app.close();
});

test('archivage : Claire choisit une autre carte avant le retour ; la voisine de la carte archivée ne lui reprend pas le focus', async () => {
  test.setTimeout(180_000);
  const { app, page, t1 } = await prepare(sandbox());
  const release = await hold(app, 'board.archiveCards');
  await chooseCardMenuEntry(page.locator('.kanban-card[data-item-ref="T-2"]'), 'kanban-card-archive');
  await card(page, 'T-4').focus();
  await release();
  await expect.poll(() => cardsIn(page, 'À faire')).toEqual(['T-1', 'T-3', 'T-4']);
  await expect(live(page)).toHaveText('T-2 archivée.');
  await rerender(page, t1, 'Maquette de la page d’accueil (v2)');
  // Avant la correction : le focus en attente était posé sur T-3 (la voisine) et le rendu suivant le lui donnait.
  expect(await focusedRef(page)).toBe('T-4');
  await expect(card(page, 'T-4')).toBeFocused();
  await app.close();
});

test('archivage sans autre choix : la voisine reçoit toujours le focus', async () => {
  test.setTimeout(180_000);
  const { app, page } = await prepare(sandbox());
  await chooseCardMenuEntry(page.locator('.kanban-card[data-item-ref="T-2"]'), 'kanban-card-archive');
  await expect.poll(() => cardsIn(page, 'À faire')).toEqual(['T-1', 'T-3', 'T-4']);
  await expect(card(page, 'T-3')).toBeFocused();
  await app.close();
});
