/**
 * D1A — Kanban : ordre manuel des cartes à la souris réelle (glisser HTML5 natif) et au clavier (Alt + flèches), dans une
 * colonne et d'une colonne à l'autre ; l'ordre survit à la relance complète (UC-16, UC-37, UC-42).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { kanbanSansStatut, launch, sandbox, shot, type Sandbox } from './app';
import { ouvrirProjet, nouveauProjet } from './helpers/espaces';
import { applyHostedDisplay, dragCardToPosition, START_COLUMN } from './helpers/kanban';
import { tabUntilFocused } from './helpers/keyboard';
import { ongletProjet } from './helpers/onglets-projet';

/** Appelle l'API du noyau comme l'écran (pont du processus de rendu). */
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

/** Espace + projet de la méthode simple + `count` actions « Carte 1 »… ; ouvre l'onglet Kanban. */
async function setup(s: Sandbox, projectName: string, count: number) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Ordre');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Ordre'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(projectName);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTitle(/Méthode du projet\s: Méthode simple,/)).toBeVisible();
  // Panneau de premier lancement (UI-08) : écarté pour garder la géométrie du glisser-déposer aux coordonnées.
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === projectName)!.id;
  await kanbanSansStatut(page, projectId); // ces essais portent sur le rangement libre (K-LIBRE)
  for (let n = 1; n <= count; n++) await api(page, 'items.create', { projectId, typeKey: 'action', title: `Carte ${n}` });
  await ongletProjet(page, 'Kanban');
  await expect(page.locator('.kanban-card')).toHaveCount(count);
  return { app, page, projectId };
}

const column = (page: Page, state: string) => page.locator(`.kanban-col[aria-label="Colonne ${START_COLUMN[state] ?? state}"] .kanban-card .ref`).allTextContents();
const reorderedEvents = async (page: Page, projectId: string) =>
  (await api<{ action: string }[]>(page, 'history.list', { projectId, limit: 500 })).filter((e) => e.action === 'reordered').length;

test('glisser une carte à une position précise, dans sa colonne et dans une autre ; ordre conservé après relance', async () => {
  const s = sandbox();
  let { app, page, projectId } = await setup(s, 'Projet ordre', 5);
  expect(await column(page, 'a_faire')).toEqual(['A-1', 'A-2', 'A-3', 'A-4', 'A-5']);

  // 1. Au-dessus de la première carte, avec le trait d'insertion visible pendant le maintien.
  await dragCardToPosition(page, 'A-5', { name: 'À faire', before: 'A-1' }, async () => {
    // Le trait est porté par la carte voisine (classe `drop-before` / `drop-after`) : un seul à la fois, dans la colonne visée.
    await expect(page.locator('.kanban-card[data-drop]')).toHaveCount(1);
    await expect(page.locator('.kanban-col[aria-label="Colonne À faire"] .kanban-card[data-item-ref="A-1"]')).toHaveAttribute('data-drop', 'before');
    await shot(page, 'd1a-glisser-trait-insertion');
  });
  await expect.poll(() => column(page, 'a_faire')).toEqual(['A-5', 'A-1', 'A-2', 'A-3', 'A-4']);
  await expect(page.locator('.kanban-card[data-drop]')).toHaveCount(0);

  // 2. Entre deux cartes.
  await dragCardToPosition(page, 'A-4', { name: 'À faire', before: 'A-2' });
  await expect.poll(() => column(page, 'a_faire')).toEqual(['A-5', 'A-1', 'A-4', 'A-2', 'A-3']);

  // 3. En bas de la colonne.
  await dragCardToPosition(page, 'A-5', { name: 'À faire', bottom: true });
  await expect.poll(() => column(page, 'a_faire')).toEqual(['A-1', 'A-4', 'A-2', 'A-3', 'A-5']);

  // 4. Dans une autre colonne : vide d'abord, puis à une position précise.
  await dragCardToPosition(page, 'A-1', { name: 'En cours', bottom: true });
  await expect(page.locator('.kanban-col[aria-label="Colonne En cours"] .kanban-card[data-item-ref="A-1"]')).toBeVisible();
  await dragCardToPosition(page, 'A-2', { name: 'En cours', before: 'A-1' });
  await expect.poll(() => column(page, 'en_cours')).toEqual(['A-2', 'A-1']);
  await dragCardToPosition(page, 'A-3', { name: 'En cours', after: 'A-2' });
  await expect.poll(() => column(page, 'en_cours')).toEqual(['A-2', 'A-3', 'A-1']);
  expect(await column(page, 'a_faire')).toEqual(['A-4', 'A-5']);

  // 5. Dépôt dans sa propre colonne, à sa place : rien ne change, rien n'est écrit.
  const before = await reorderedEvents(page, projectId);
  await dragCardToPosition(page, 'A-3', { name: 'En cours', after: 'A-2' });
  await page.waitForTimeout(400); // attente voulue : vérification négative : dépôt à sa place, rien n'est écrit
  expect(await column(page, 'en_cours')).toEqual(['A-2', 'A-3', 'A-1']);
  expect(await reorderedEvents(page, projectId)).toBe(before);

  // 6. Relance complète : même ordre.
  await app.close();
  ({ app, page } = await launch(s));
  await applyHostedDisplay(app);
  await ouvrirProjet(page, 'Projet ordre');
  await ongletProjet(page, 'Kanban');
  await expect.poll(() => column(page, 'en_cours')).toEqual(['A-2', 'A-3', 'A-1']);
  expect(await column(page, 'a_faire')).toEqual(['A-4', 'A-5']);
  await app.close();
});

test('clavier seul : Alt + flèches déplacent la carte, le focus reste dessus, la zone d’état annonce, l’ouverture par Entrée est intacte', async () => {
  const s = sandbox();
  const { app, page } = await setup(s, 'Projet clavier', 4);
  const live = page.getByTestId('kanban-live');
  const focusOn = (ref: string) => page.locator(`.kanban-card[data-item-ref="${ref}"] .kanban-card-open`);
  await expect(page.locator('.kanban-hint')).toHaveText('Au clavier : les flèches passent d’une carte à l’autre, Alt + flèches déplace la carte. Ctrl + Z annule le dernier déplacement. Sur une carte : e modifie, d déplace, l ouvre les étiquettes.');
  const url = page.url();

  await tabUntilFocused(page, focusOn('A-2'));
  // Descendre d'une place, puis remonter ; le focus reste sur la carte déplacée.
  await page.keyboard.press('Alt+ArrowDown');
  await expect.poll(() => column(page, 'a_faire')).toEqual(['A-1', 'A-3', 'A-2', 'A-4']);
  await expect(focusOn('A-2')).toBeFocused();
  await expect(live).toHaveText('A-2 est maintenant en position 3 sur 4 dans « À faire ».');
  await page.keyboard.press('Alt+ArrowUp');
  await expect.poll(() => column(page, 'a_faire')).toEqual(['A-1', 'A-2', 'A-3', 'A-4']);
  await expect(live).toHaveText('A-2 est maintenant en position 2 sur 4 dans « À faire ».');
  await page.keyboard.press('Alt+ArrowUp');
  await expect.poll(() => column(page, 'a_faire')).toEqual(['A-2', 'A-1', 'A-3', 'A-4']);
  await expect(focusOn('A-2')).toBeFocused();
  // Butée.
  await page.keyboard.press('Alt+ArrowUp');
  await expect(live).toHaveText('A-2 est déjà la première carte de « À faire ».');
  await page.keyboard.press('Alt+ArrowLeft');
  await expect(live).toHaveText('A-2 est déjà dans la première colonne.');
  expect(page.url()).toBe(url); // Alt + ← ne fait naviguer aucune fenêtre

  // Colonne voisine, en bas ; focus conservé.
  await page.keyboard.press('Alt+ArrowRight');
  await expect(page.locator('.kanban-col[aria-label="Colonne En cours"] .kanban-card[data-item-ref="A-2"]')).toBeVisible();
  await expect(focusOn('A-2')).toBeFocused();
  await expect(live).toHaveText('A-2 est maintenant en position 1 sur 1 dans « En cours ».');
  expect(page.url()).toBe(url);
  await page.keyboard.press('Alt+ArrowLeft');
  await expect(page.locator('.kanban-col[aria-label="Colonne À faire"] .kanban-card[data-item-ref="A-2"]')).toBeVisible();
  await expect(live).toHaveText('A-2 est maintenant en position 4 sur 4 dans « À faire ».');
  await expect(focusOn('A-2')).toBeFocused();
  expect(await column(page, 'a_faire')).toEqual(['A-1', 'A-3', 'A-4', 'A-2']);

  // Entrée ouvre toujours la fiche.
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('A-2');
  await app.close();
});

test('colonne plus haute que la fenêtre : défilement vertical pendant le glisser, puis dépôt tout en bas', async () => {
  const s = sandbox();
  const { app, page } = await setup(s, 'Projet haut', 12);
  const last = page.locator('.kanban-card[data-item-ref="A-12"]');
  await page.locator('.kanban-col[aria-label="Colonne À faire"]').evaluate((el) => (el as unknown as { scrollIntoView(o: unknown): void }).scrollIntoView({ block: 'start' }));
  await expect(last).not.toBeInViewport();
  const first = (await page.locator('.kanban-card[data-item-ref="A-1"]').boundingBox())!;
  const win = await page.evaluate(() => ({ width: (globalThis as unknown as { innerWidth: number }).innerWidth, height: (globalThis as unknown as { innerHeight: number }).innerHeight }));
  const x = first.x + first.width / 2;
  await page.mouse.move(x, first.y + first.height / 2);
  await page.mouse.down();
  // Maintien près du bord bas de la fenêtre : le tableau défile, comme il le fait vers la droite (kanban-scroll.spec.ts).
  await page.mouse.move(x, win.height - 30, { steps: 8 });
  const bottomOf = () => last.evaluate((el) => (el as unknown as { getBoundingClientRect(): { bottom: number } }).getBoundingClientRect().bottom);
  // On attend que la dernière carte ait quitté la zone de défilement du bord bas (sinon elle continuerait de fuir sous le pointeur).
  for (let i = 0; i < 300 && (await bottomOf()) > win.height - 80; i++) {
    await page.mouse.move(x, win.height - 30 - (i % 3));
    await page.waitForTimeout(30); // attente voulue : rythme du maintien au bord bas (défilement automatique)
  }
  expect(await bottomOf()).toBeLessThanOrEqual(win.height - 80);
  await expect(last).toBeInViewport();
  const aim = (await bottomOf()) - 6;
  await page.mouse.move(x, aim, { steps: 6 });
  for (const dy of [1, 0, 1, 0]) {
    await page.mouse.move(x, aim + dy);
    await page.waitForTimeout(60); // attente voulue : rythme des petits mouvements avant le lâcher
  }
  await page.mouse.up();
  await expect.poll(async () => (await column(page, 'a_faire')).slice(-2)).toEqual(['A-12', 'A-1']);
  await app.close();
});

/** Méthode d'essai publiée par l'API (jamais une méthode fournie modifiée) : `transitions` ou `required`. */
async function publishTestMethod(page: Page, variant: 'transitions' | 'required' | 'refus'): Promise<void> {
  await page.evaluate(async (variant) => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const call = async <T,>(method: string, params: unknown): Promise<T> => {
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    };
    const draft = await call<{ key: string; version: string; definition: { workflows: { key: string; transitions?: unknown[] }[]; objectTypes: { key: string; fields: { key: string; required?: boolean }[] }[] } }>('methods.createDraft', {
      from: { key: 'builtin.simple', version: '1.3.0' },
      key: `test.d1a_${variant}`,
      name: variant === 'transitions' ? 'Méthode d’essai étapes imposées' : variant === 'refus' ? 'Méthode d’essai refus' : 'Méthode d’essai champ obligatoire',
    });
    const def = draft.definition;
    if (variant === 'transitions') {
      // Seuls passages prévus : À faire → En cours → Terminée. Tout le reste est « non prévu ».
      def.workflows.find((w) => w.key === 'action')!.transitions = [
        { from: ['a_faire'], to: 'en_cours', label: 'Démarrer' },
        { from: ['en_cours'], to: 'terminee', label: 'Terminer' },
      ];
    } else if (variant === 'refus') {
      // Non déclarés : À faire → Bloquée, À faire → Terminée, Terminée → Annulée… Commentaire obligatoire : En cours → Bloquée.
      // Condition dérogeable (Responsable renseigné) : En cours → Terminée et Bloquée → Terminée.
      const responsable = [{ op: 'filled', field: 'responsable' }];
      def.workflows.find((w) => w.key === 'action')!.transitions = [
        { from: ['a_faire'], to: 'en_cours', label: 'Démarrer' },
        { from: ['en_cours'], to: 'bloquee', label: 'Bloquer', commentRequired: true },
        { from: ['en_cours', 'bloquee'], to: 'terminee', label: 'Terminer', conditions: responsable, derogable: true },
        { from: ['bloquee'], to: 'en_cours', label: 'Reprendre' },
      ];
    } else {
      def.objectTypes.find((t) => t.key === 'action')!.fields.find((f) => f.key === 'responsable')!.required = true;
    }
    await call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await call('methods.publish', { key: draft.key, version: draft.version });
  }, variant);
}

/** Espace + projet d'une méthode d'essai publiée à l'instant ; ouvre l'onglet Kanban. */
async function setupWithMethod(s: Sandbox, variant: 'transitions' | 'required' | 'refus') {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Essai');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Essai'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await publishTestMethod(page, variant);
  await nouveauProjet(page);
  await page.getByRole('radio', { name: variant === 'transitions' ? /Méthode d’essai étapes imposées/ : variant === 'refus' ? /Méthode d’essai refus/ : /Méthode d’essai champ obligatoire/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet méthode d’essai');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect.poll(async () => (await api<{ name: string }[]>(page, 'projects.list', {})).some((p) => p.name === 'Projet méthode d’essai')).toBe(true);
  const created = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Projet méthode d’essai')!;
  await kanbanSansStatut(page, created.id); // ces essais portent sur le rangement libre (K-LIBRE)
  await ongletProjet(page, 'Kanban');
  await expect(page.locator('.kanban-col')).toHaveCount(5);
  return { app, page };
}

test('ajout rapide : titre + Entrée au bas de n’importe quelle colonne, champ gardé ouvert, ordre conservé après relance', async () => {
  const s = sandbox();
  let { app, page } = await setup(s, 'Projet ajout', 0);
  await expect(page.locator('.kanban-add')).toHaveCount(5);
  const field = page.getByLabel('Titre de la carte');

  // Première colonne : deux ajouts de suite, le champ reste ouvert, vide et prêt.
  await page.locator('.kanban-col[aria-label="Colonne À faire"] .kanban-add').click();
  await expect(field).toBeFocused();
  await field.fill('Première');
  await page.keyboard.press('Enter');
  await expect.poll(() => column(page, 'a_faire')).toEqual(['A-1']);
  await expect(field).toHaveValue('');
  await expect(field).toBeFocused();
  await field.fill('Seconde');
  await page.keyboard.press('Enter');
  await expect.poll(() => column(page, 'a_faire')).toEqual(['A-1', 'A-2']);
  await expect(page.locator('.kanban-col[aria-label="Colonne À faire"] .kanban-card[data-item-ref="A-2"]')).toContainText('Seconde');

  // Double envoi : deux Entrée sans attendre ne créent qu'une carte.
  await field.fill('Unique');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect.poll(() => column(page, 'a_faire')).toEqual(['A-1', 'A-2', 'A-3']);
  await page.waitForTimeout(500); // attente voulue : vérification négative : pas de seconde carte
  expect(await column(page, 'a_faire')).toEqual(['A-1', 'A-2', 'A-3']);

  // Titre vide ignoré ; titre trop long refusé en français ; Échap ferme.
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await field.fill('x'.repeat(501));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert').filter({ hasText: 'Le titre est trop long (500 signes au plus).' })).toBeVisible();
  expect(await column(page, 'a_faire')).toEqual(['A-1', 'A-2', 'A-3']);
  await page.keyboard.press('Escape');
  await expect(field).toBeHidden();

  // Une autre colonne : la carte y arrive, en bas.
  await page.locator('.kanban-col[aria-label="Colonne En cours"] .kanban-add').click();
  await page.getByLabel('Titre de la carte').fill('Déjà en route');
  await page.keyboard.press('Enter');
  await expect.poll(() => column(page, 'en_cours')).toEqual(['A-4']);
  await shot(page, 'd1a-ajout-rapide');
  await page.getByLabel('Titre de la carte').fill('Encore une');
  await page.keyboard.press('Enter');
  await expect.poll(() => column(page, 'en_cours')).toEqual(['A-4', 'A-5']);
  await page.keyboard.press('Escape');

  // « Fiche complète… » ouvre la fiche avec le titre déjà saisi.
  await page.locator('.kanban-col[aria-label="Colonne À faire"] .kanban-add').click();
  await page.getByLabel('Titre de la carte').fill('Titre repris');
  await page.getByRole('button', { name: 'Fiche complète…' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Titre')).toHaveValue('Titre repris');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // Relance : cartes et ordre conservés.
  await app.close();
  ({ app, page } = await launch(s));
  await applyHostedDisplay(app);
  await ouvrirProjet(page, 'Projet ajout');
  await ongletProjet(page, 'Kanban');
  await expect.poll(() => column(page, 'a_faire')).toEqual(['A-1', 'A-2', 'A-3']);
  expect(await column(page, 'en_cours')).toEqual(['A-4', 'A-5']);
  await app.close();
});

test('ajout rapide : même dans une colonne nommée comme une étape que la méthode refuse, la carte est rangée là sans message, à l’étape de départ (K-LIBRE, D-66)', async () => {
  const s = sandbox();
  const { app, page } = await setupWithMethod(s, 'transitions');
  await page.locator('.kanban-col[aria-label="Colonne Terminée"] .kanban-add').click();
  await page.getByLabel('Titre de la carte').fill('Rangée là');
  await page.keyboard.press('Enter');
  await expect.poll(() => column(page, 'terminee')).toEqual(['A-1']);
  await expect(page.getByRole('alert')).toHaveCount(0); // ni refus, ni « ajoutée dans la première colonne »
  expect(await column(page, 'a_faire')).toEqual([]);
  await expect(page.locator('.kanban-card[data-item-ref="A-1"] [data-testid="kanban-card-step"]')).toHaveText('Statut « À faire »');
  await shot(page, 'd1a-ajout-refuse');
  // Une autre colonne : la carte y arrive de la même façon.
  await page.keyboard.press('Escape');
  await page.locator('.kanban-col[aria-label="Colonne En cours"] .kanban-add').click();
  await page.getByLabel('Titre de la carte').fill('Prévue');
  await page.keyboard.press('Enter');
  await expect.poll(() => column(page, 'en_cours')).toEqual(['A-2']);
  await expect(page.locator('.kanban-card[data-item-ref="A-2"] [data-testid="kanban-card-step"]')).toHaveText('Statut « À faire »');
  await app.close();
});

test('ajout rapide : un champ obligatoire envoie à la fiche complète, titre déjà saisi, avec la phrase qui l’explique', async () => {
  const s = sandbox();
  const { app, page } = await setupWithMethod(s, 'required');
  await page.locator('.kanban-col[aria-label="Colonne À faire"] .kanban-add').click();
  await page.getByLabel('Titre de la carte').fill('Avec responsable');
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Titre')).toHaveValue('Avec responsable');
  await expect(page.getByRole('status').filter({ hasText: 'Une carte « Action » demande d’autres informations : complétez la fiche.' })).toBeVisible();
  expect(await column(page, 'a_faire')).toEqual([]);
  await app.close();
});


/** Projet de la méthode « refus » : lit l'identifiant du projet et expose des raccourcis d'API. */
async function refusWorld(s: Sandbox) {
  const w = await setupWithMethod(s, 'refus');
  const projects = await api<{ id: string; name: string }[]>(w.page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === 'Projet méthode d’essai')!.id;
  const create = (title: string) => api<{ id: string; ref: string; rev: number }>(w.page, 'items.create', { projectId, typeKey: 'action', title });
  const put = async (id: string, to: string, extra: Record<string, unknown> = {}) => {
    const cur = await api<{ rev: number }>(w.page, 'items.get', { id });
    return api<{ rev: number }>(w.page, 'items.transition', { id, rev: cur.rev, to, ...extra });
  };
  const fill = async (id: string) => {
    const cur = await api<{ rev: number }>(w.page, 'items.get', { id });
    await api(w.page, 'items.update', { id, rev: cur.rev, fields: { responsable: 'Alex' } });
  };
  const history = (id: string) => api<{ action: string; data: { comment?: string; derogation?: { reason: string } } | null }[]>(w.page, 'history.list', { entityId: id });
  return { ...w, projectId, create, put, fill, history };
}

test('plus de refus, d’exception justifiée ni de commentaire obligatoire au glisser : la carte est rangée à la position du dépôt, son étape et son historique ne changent pas (K-LIBRE, D-66)', async () => {
  const s = sandbox();
  const w = await refusWorld(s);
  const { page } = w;
  const [a1, a2, a3] = [await w.create('Une'), await w.create('Deux'), await w.create('Trois')];
  await w.put(a1.id, 'en_cours'); // le seul passage de A-1, fait par l'API : la carte reste dans « À faire », son étape est écrite sur elle
  await expect(page.locator('.kanban-card[data-item-ref="A-1"] [data-testid="kanban-card-step"]')).toHaveText('Statut « En cours »');
  const transitions = async (id: string) => (await w.history(id)).filter((e) => e.action === 'transitioned').length;
  const before = await Promise.all([a1, a2, a3].map(async (c) => ({ id: c.id, ...(await api<{ state: string; rev: number }>(page, 'items.get', { id: c.id })) })));

  // 1. Vers une étape que la méthode ne déclare pas depuis « En cours » (retour) ou qui exige un responsable : aucun refus, aucune fenêtre.
  await dragCardToPosition(page, 'A-1', { name: 'Terminée', bottom: true });
  await dragCardToPosition(page, 'A-2', { name: 'Terminée', before: 'A-1' });
  await dragCardToPosition(page, 'A-3', { name: 'Bloquée', bottom: true });
  await expect.poll(() => column(page, 'terminee')).toEqual(['A-2', 'A-1']);
  // Attente de l'écriture du dernier dépôt : l'aide rend la main au dépôt, avant le rangement écrit (lecture unique avant : course, 1 sur 8).
  await expect.poll(() => column(page, 'bloquee')).toEqual(['A-3']);
  expect(await column(page, 'a_faire')).toEqual([]);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Exception justifiée…' })).toHaveCount(0);
  await shot(page, 'd1a-refus-non-prevu');

  // 2. Rien n'a bougé du côté de la méthode : même étape, même révision, aucune ligne de passage de plus.
  for (const b of before) expect(await api(page, 'items.get', { id: b.id })).toMatchObject({ state: b.state, rev: b.rev });
  expect(await transitions(a1.id)).toBe(1);
  expect(await transitions(a2.id)).toBe(0);
  expect(await transitions(a3.id)).toBe(0);
  await expect(page.locator('.kanban-card[data-item-ref="A-1"] [data-testid="kanban-card-step"]')).toHaveText('Statut « En cours »');
  await expect(page.locator('.kanban-card[data-item-ref="A-2"] [data-testid="kanban-card-step"]')).toHaveText('Statut « À faire »');
  await w.app.close();
});

test('Alt + → au clavier seul : la carte passe de colonne en colonne sans refus, sans fenêtre, sans changer d’étape, focus gardé sur la carte (K-LIBRE, D-66)', async () => {
  const s = sandbox();
  const w = await refusWorld(s);
  const { page } = w;
  const a1 = await w.create('Au clavier');
  await expect(page.locator('.kanban-card[data-item-ref="A-1"]')).toBeVisible();
  const open = page.locator('.kanban-card[data-item-ref="A-1"] .kanban-card-open');
  const live = page.getByTestId('kanban-live');
  await tabUntilFocused(page, open);
  const before = await api<{ state: string; rev: number }>(page, 'items.get', { id: a1.id });

  for (const name of ['En cours', 'Bloquée', 'Terminée', 'Annulée']) {
    await page.keyboard.press('Alt+ArrowRight');
    await expect(page.locator(`.kanban-col[aria-label="Colonne ${name}"] .kanban-card[data-item-ref="A-1"]`)).toBeVisible();
    await expect(open).toBeFocused();
    await expect(live).toHaveText(`A-1 est maintenant en position 1 sur 1 dans « ${name} ».`);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
  }
  await page.keyboard.press('Alt+ArrowRight');
  await expect(live).toHaveText('A-1 est déjà dans la dernière colonne.');
  expect(await api(page, 'items.get', { id: a1.id })).toMatchObject({ state: before.state, rev: before.rev });
  expect((await w.history(a1.id)).filter((e) => e.action === 'transitioned')).toHaveLength(0);
  await expect(page.locator('.kanban-card[data-item-ref="A-1"] [data-testid="kanban-card-step"]')).toHaveText('Statut « À faire »');
  await w.app.close();
});
