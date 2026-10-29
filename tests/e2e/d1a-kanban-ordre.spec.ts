/**
 * D1A — Kanban : ordre manuel des cartes à la souris réelle (glisser HTML5 natif) et au clavier (Alt + flèches), dans une
 * colonne et d'une colonne à l'autre ; l'ordre survit à la relance complète (UC-16, UC-37, UC-42).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay, dragCardToPosition, START_COLUMN } from './helpers/kanban';
import { tabUntilFocused } from './helpers/keyboard';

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
  await page.getByLabel('Nom de l’espace').fill('Ordre');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Ordre'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(projectName);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByText(/Méthode simple · v/)).toBeVisible();
  // Panneau de premier lancement (UI-08) : écarté pour garder la géométrie du glisser-déposer aux coordonnées.
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === projectName)!.id;
  for (let n = 1; n <= count; n++) await api(page, 'items.create', { projectId, typeKey: 'action', title: `Carte ${n}` });
  await page.getByRole('tab', { name: 'Kanban' }).click();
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
  await page.waitForTimeout(400);
  expect(await column(page, 'en_cours')).toEqual(['A-2', 'A-3', 'A-1']);
  expect(await reorderedEvents(page, projectId)).toBe(before);

  // 6. Relance complète : même ordre.
  await app.close();
  ({ app, page } = await launch(s));
  await applyHostedDisplay(app);
  await page.getByRole('button', { name: 'Projet ordre' }).first().click();
  await page.getByRole('tab', { name: 'Kanban' }).click();
  await expect.poll(() => column(page, 'en_cours')).toEqual(['A-2', 'A-3', 'A-1']);
  expect(await column(page, 'a_faire')).toEqual(['A-4', 'A-5']);
  await app.close();
});

test('clavier seul : Alt + flèches déplacent la carte, le focus reste dessus, la zone d’état annonce, l’ouverture par Entrée est intacte', async () => {
  const s = sandbox();
  const { app, page } = await setup(s, 'Projet clavier', 4);
  const live = page.getByTestId('kanban-live');
  const focusOn = (ref: string) => page.locator(`.kanban-card[data-item-ref="${ref}"] .kanban-card-open`);
  await expect(page.locator('.kanban-hint')).toHaveText('Au clavier : placez-vous sur une carte, puis Alt + flèches pour la déplacer.');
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
    await page.waitForTimeout(30);
  }
  expect(await bottomOf()).toBeLessThanOrEqual(win.height - 80);
  await expect(last).toBeInViewport();
  const aim = (await bottomOf()) - 6;
  await page.mouse.move(x, aim, { steps: 6 });
  for (const dy of [1, 0, 1, 0]) {
    await page.mouse.move(x, aim + dy);
    await page.waitForTimeout(60);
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
  await page.getByLabel('Nom de l’espace').fill('Essai');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Essai'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  await publishTestMethod(page, variant);
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: variant === 'transitions' ? /Méthode d’essai étapes imposées/ : variant === 'refus' ? /Méthode d’essai refus/ : /Méthode d’essai champ obligatoire/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet méthode d’essai');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.getByRole('tab', { name: 'Kanban' }).click();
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
  await page.waitForTimeout(500);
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
  await page.getByRole('button', { name: 'Projet ajout' }).first().click();
  await page.getByRole('tab', { name: 'Kanban' }).click();
  await expect.poll(() => column(page, 'a_faire')).toEqual(['A-1', 'A-2', 'A-3']);
  expect(await column(page, 'en_cours')).toEqual(['A-4', 'A-5']);
  await app.close();
});

test('ajout rapide : colonne que la méthode refuse → carte créée dans la première colonne et message qui le dit', async () => {
  const s = sandbox();
  const { app, page } = await setupWithMethod(s, 'transitions');
  await page.locator('.kanban-col[aria-label="Colonne Terminée"] .kanban-add').click();
  await page.getByLabel('Titre de la carte').fill('Refusée');
  await page.keyboard.press('Enter');
  const alert = page.getByRole('alert').filter({ hasText: 'A-1 a été ajoutée dans « À faire »' });
  await expect(alert).toContainText('votre méthode ne permet pas de la placer directement dans « Terminée ».');
  await expect(alert).not.toContainText('workflow');
  await expect.poll(() => column(page, 'a_faire')).toEqual(['A-1']);
  expect(await column(page, 'terminee')).toEqual([]);
  await shot(page, 'd1a-ajout-refuse');
  // Une colonne prévue par la méthode : la carte y arrive.
  await page.getByLabel('Titre de la carte').fill('Prévue');
  await page.keyboard.press('Escape');
  await page.locator('.kanban-col[aria-label="Colonne En cours"] .kanban-add').click();
  await page.getByLabel('Titre de la carte').fill('Prévue');
  await page.keyboard.press('Enter');
  await expect.poll(() => column(page, 'en_cours')).toEqual(['A-2']);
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

test('refus expliqué, dérogation depuis la carte, commentaire obligatoire : à la souris, la carte arrive à la position du dépôt', async () => {
  const s = sandbox();
  const w = await refusWorld(s);
  const { page } = w;
  const [a1, a2, a3, a4, a5] = [await w.create('Une'), await w.create('Deux'), await w.create('Trois'), await w.create('Quatre'), await w.create('Cinq')];
  // A-2 et A-3 déjà terminées (responsable renseigné), A-5 déjà bloquée (avec son commentaire), A-1 et A-4 en cours / à faire.
  for (const c of [a2, a3]) {
    await w.fill(c.id);
    await w.put(c.id, 'en_cours');
    await w.put(c.id, 'terminee');
  }
  await w.put(a5.id, 'en_cours');
  await w.put(a5.id, 'bloquee', { comment: 'Attente du fournisseur' });
  await w.put(a1.id, 'en_cours');
  await w.put(a4.id, 'en_cours');
  await expect.poll(() => column(page, 'terminee')).toEqual(['A-2', 'A-3']);
  const toasts = page.getByRole('alert');

  // 1. Passage non déclaré : phrase claire, étapes proposées, carte restée en place, aucun mot interne.
  await dragCardToPosition(page, 'A-1', { name: 'À faire', bottom: true }); // retour à « À faire » : prévu ? non (En cours → À faire non déclaré)
  const notAllowed = toasts.filter({ hasText: 'Cette étape n’est pas permise par votre méthode' });
  await expect(notAllowed).toContainText('A-1 ne peut pas passer de « En cours » à « À faire » : votre méthode ne prévoit pas ce passage.');
  await expect(notAllowed).toContainText('Étapes proposées depuis « En cours » : « Bloquée », « Terminée ».');
  await expect(notAllowed).not.toContainText(/workflow|transition/i);
  await shot(page, 'd1a-refus-non-prevu');
  await notAllowed.getByRole('button', { name: 'Fermer la notification' }).click();
  expect(await column(page, 'en_cours')).toEqual(['A-1', 'A-4']);

  // 2. Condition non remplie, dérogeable : titre et raison du noyau inchangés, phrase d'aide, bouton « Déroger… » sur la carte.
  await dragCardToPosition(page, 'A-1', { name: 'Terminée', before: 'A-2' });
  const blocked = toasts.filter({ hasText: 'A-1 ne peut pas passer à « Terminée »' });
  await expect(blocked).toContainText('Le champ « Responsable » doit être renseigné.');
  await expect(blocked).toContainText('Vous pouvez passer outre en le justifiant : bouton « Déroger… » sur la carte.');
  await expect(blocked).not.toContainText(/workflow|transition|dérogation justifiée est possible depuis la fiche/i);
  const derogate = page.locator('.kanban-card[data-item-ref="A-1"]').getByRole('button', { name: 'Déroger…' });
  await expect(derogate).toBeVisible();
  expect(await column(page, 'terminee')).toEqual(['A-2', 'A-3']);
  await shot(page, 'd1a-refus-derogation-bouton');
  await blocked.getByRole('button', { name: 'Fermer la notification' }).click();
  await derogate.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Justification de la dérogation (« Terminée »)');
  await expect(dialog).toContainText('La dérogation et les conditions non remplies seront tracées dans l’historique.');
  await expect(dialog.getByRole('button', { name: 'Confirmer' })).toBeDisabled();
  await shot(page, 'd1a-derogation-fenetre');
  await dialog.getByLabel(/Justification de la dérogation/).fill('Validé en comité');
  await dialog.getByRole('button', { name: 'Confirmer' }).click();
  await expect(dialog).toBeHidden();
  // La carte arrive à la position du dépôt (avant A-2), et la dérogation est tracée.
  await expect.poll(() => column(page, 'terminee')).toEqual(['A-1', 'A-2', 'A-3']);
  await expect(page.locator('.kanban-card[data-item-ref="A-1"]').getByRole('button', { name: 'Déroger…' })).toHaveCount(0);
  const events = await w.history(a1.id);
  expect(events[0]).toMatchObject({ action: 'transitioned', data: { derogation: { reason: 'Validé en comité' } } });

  // 3. Commentaire obligatoire : « Annuler » laisse la carte en place ; « Confirmer » vide est impossible ; la carte arrive à la
  //    position du dépôt (avant A-5) et le commentaire est dans l'historique.
  await dragCardToPosition(page, 'A-4', { name: 'Bloquée', before: 'A-5' });
  await expect(dialog).toContainText('Commentaire obligatoire');
  await shot(page, 'd1a-commentaire-fenetre');
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(dialog).toBeHidden();
  expect(await column(page, 'en_cours')).toEqual(['A-4']);
  await dragCardToPosition(page, 'A-4', { name: 'Bloquée', before: 'A-5' });
  await expect(dialog.getByRole('button', { name: 'Confirmer' })).toBeDisabled();
  await dialog.getByLabel('Commentaire obligatoire').fill('Dépend d’une livraison');
  await dialog.getByRole('button', { name: 'Confirmer' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => column(page, 'bloquee')).toEqual(['A-4', 'A-5']);
  expect((await w.history(a4.id))[0]).toMatchObject({ action: 'transitioned', data: { comment: 'Dépend d’une livraison' } });
  void a3;
  await w.app.close();
});

test('refus, dérogation et commentaire obligatoire au clavier seul (Alt + →), focus gardé sur la carte', async () => {
  const s = sandbox();
  const w = await refusWorld(s);
  const { page } = w;
  const a1 = await w.create('Au clavier');
  await expect(page.locator('.kanban-card[data-item-ref="A-1"]')).toBeVisible();
  const open = page.locator('.kanban-card[data-item-ref="A-1"] .kanban-card-open');
  const dialog = page.getByRole('dialog');
  await tabUntilFocused(page, open);

  // À faire → En cours : passage libre.
  await page.keyboard.press('Alt+ArrowRight');
  await expect(page.locator('.kanban-col[aria-label="Colonne En cours"] .kanban-card[data-item-ref="A-1"]')).toBeVisible();
  await expect(open).toBeFocused();
  // En cours → Bloquée : commentaire obligatoire. Annuler laisse la carte ; Confirmer pose le commentaire.
  await page.keyboard.press('Alt+ArrowRight');
  await expect(dialog).toContainText('Commentaire obligatoire');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect(await column(page, 'en_cours')).toEqual(['A-1']);
  await expect(open).toBeFocused();
  await page.keyboard.press('Alt+ArrowRight');
  await dialog.getByLabel('Commentaire obligatoire').fill('Au clavier, en attente');
  await dialog.getByRole('button', { name: 'Confirmer' }).click();
  await expect.poll(() => column(page, 'bloquee')).toEqual(['A-1']);
  await expect(open).toBeFocused();
  expect((await w.history(a1.id))[0]).toMatchObject({ data: { comment: 'Au clavier, en attente' } });

  // Bloquée → Terminée : condition non remplie, dérogeable. Le bouton « Déroger… » est dans l'ordre de tabulation, juste après la carte.
  await page.keyboard.press('Alt+ArrowRight');
  await expect(page.getByRole('alert').filter({ hasText: 'A-1 ne peut pas passer à « Terminée »' })).toContainText('Le champ « Responsable » doit être renseigné.');
  const derogate = page.locator('.kanban-card[data-item-ref="A-1"]').getByRole('button', { name: 'Déroger…' });
  await expect(derogate).toBeVisible();
  await tabUntilFocused(page, derogate, 6);
  await page.keyboard.press('Enter');
  await dialog.getByLabel(/Justification de la dérogation/).fill('Décidé au clavier');
  await dialog.getByRole('button', { name: 'Confirmer' }).click();
  await expect.poll(() => column(page, 'terminee')).toEqual(['A-1']);
  expect((await w.history(a1.id))[0]).toMatchObject({ data: { derogation: { reason: 'Décidé au clavier' } } });

  // Terminée → Annulée : passage non déclaré, expliqué ; la carte reste en place.
  await tabUntilFocused(page, open, 10);
  await page.keyboard.press('Alt+ArrowRight');
  await expect(page.getByRole('alert').filter({ hasText: 'Cette étape n’est pas permise par votre méthode' })).toContainText('A-1 ne peut pas passer de « Terminée » à « Annulée »');
  expect(await column(page, 'terminee')).toEqual(['A-1']);
  await w.app.close();
});
