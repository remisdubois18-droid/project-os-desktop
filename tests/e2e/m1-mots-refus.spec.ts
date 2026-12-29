/**
 * M1-MOTS-MOTEUR, étape 6 — le même refus d'un passage lu à trois endroits de l'application assemblée (Electron réel, Linux,
 * personne devant l'écran) : la fiche d'un élément (raisons, bouton et fenêtre d'« exception justifiée »), le tableau Kanban (qui
 * ne refuse plus rien depuis K-LIBRE : aucune fenêtre, aucune raison, aucun mot de la liste) et l'essai d'une méthode (la raison
 * du moteur telle quelle, aucun appel d'écriture). Preuve **e2e**. Le texte visible de chaque refus et de chaque fenêtre ne
 * contient aucun mot de la liste de `GLOSSAIRE.md` / `GLOSSAIRE_METHODES.md` (workflow, objet, trait, Studio, dérogation).
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { IPC_INVOKE_CHANNEL } from '../../src/core/contracts/bridge';
import { kanbanSansStatut, launch, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay, dragCardToPosition } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet } from './helpers/espaces';

/** Mots remplacés à l'écran (liste de l'essai de lecture `m1-mots-ecrans`, lue dans les glossaires). */
const MOTS = /(?<![\p{L}\p{N}_])(workflows?|objets?|traits?|Studio|dérogations?|déroger)(?![\p{L}\p{N}_])/iu;

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

/** Passages de la méthode d'essai : « Terminer » exige un responsable et un élément « Décision » lié, avec exception justifiée possible. */
function applyRefus(def: { workflows: { key: string; transitions?: unknown[] }[] }): void {
  def.workflows.find((w) => w.key === 'action')!.transitions = [
    { from: ['a_faire'], to: 'en_cours', label: 'Démarrer' },
    {
      from: ['en_cours'],
      to: 'terminee',
      label: 'Terminer',
      conditions: [{ op: 'filled', field: 'responsable' }, { op: 'linked', typeKey: 'decision', via: { link: 'relates' }, require: 'min', count: 1 }],
      derogable: true,
    },
    { from: ['en_cours'], to: 'bloquee', label: 'Bloquer', commentRequired: true },
  ];
}

/** Brouillon (publié ou non) de la méthode d'essai, créé par l'API comme `publishTestMethod` de `d1a-kanban-ordre.spec.ts`. */
async function createRefusMethod(page: Page, publish: boolean): Promise<{ key: string; version: string; name: string }> {
  const draft = await api<{ key: string; version: string; definition: { workflows: { key: string; transitions?: unknown[] }[] } }>(page, 'methods.createDraft', {
    from: { key: 'builtin.simple', version: '1.3.0' },
    key: 'test.m1_refus',
    name: 'Méthode refus M1',
  });
  applyRefus(draft.definition);
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: draft.definition });
  if (publish) await api(page, 'methods.publish', { key: draft.key, version: draft.version });
  return { key: draft.key, version: draft.version, name: 'Méthode refus M1' };
}

async function createWorkspace(s: Sandbox, page: Page): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill('Refus');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Refus'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
}

const texte = async (l: Locator): Promise<string> => (await l.allInnerTexts()).join('\n');

test('la fiche, puis le Kanban : raisons du refus, fenêtre d’exception justifiée et focus ; le tableau ne refuse rien et ne dit aucun mot de la liste', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await createWorkspace(s, page);
  await createRefusMethod(page, true);
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode refus M1/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet refus');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Projet refus')!.id;
  const a1 = await api<{ id: string; rev: number }>(page, 'items.create', { projectId, typeKey: 'action', title: 'Poser les panneaux' });
  await api(page, 'items.transition', { id: a1.id, rev: a1.rev, to: 'en_cours' });
  await ongletProjet(page, 'Kanban');
  await expect(page.locator('.kanban-card[data-item-ref="A-1"]')).toBeVisible();

  // 1. La fiche : « Terminer » est refusé, les raisons sont lisibles, l'exception justifiée est proposée.
  await page.locator('.kanban-card[data-item-ref="A-1"] .kanban-card-open').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Terminer', exact: true })).toBeDisabled();
  const reasons = dialog.locator('ul.reasons li');
  const raisons = await reasons.allTextContents();
  expect(raisons.length).toBeGreaterThanOrEqual(2);
  expect(raisons.join('\n')).toContain('Il faut au moins 1 élément « Décision » lié (0 trouvé).');
  for (const r of raisons) expect(r, r).not.toMatch(MOTS);
  const bouton = dialog.getByRole('button', { name: 'Exception justifiée…' });
  await expect(bouton).toBeVisible();
  await shot(page, 'm1-01-fiche-refus');
  await bouton.click();
  const motif = dialog.getByLabel('Motif de l’exception justifiée (« Terminer »)');
  await expect(motif).toBeVisible();
  await expect(dialog.locator('.comment-box')).toContainText('L’exception justifiée et les conditions non remplies seront tracées dans l’historique.');
  const confirmer = dialog.getByRole('button', { name: 'Passer avec une exception justifiée', exact: true });
  await expect(confirmer).toBeDisabled();
  expect(await texte(dialog.locator('.comment-box'))).not.toMatch(MOTS);
  await shot(page, 'm1-02-fiche-exception');
  // Annuler ferme la zone de motif sans rien écrire ; la fenêtre de la fiche reste ouverte et ses boutons atteignables.
  await dialog.locator('.comment-box').getByRole('button', { name: 'Annuler' }).click();
  await expect(motif).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await expect(bouton).toBeVisible();
  expect(await api<{ state: string }>(page, 'items.get', { id: a1.id })).toMatchObject({ state: 'en_cours' });
  // Puis l'exception avec son motif : le passage est fait et tracé.
  await bouton.click();
  await motif.fill('Urgence confirmée en comité');
  await confirmer.click();
  await expect.poll(async () => (await api<{ state: string }>(page, 'items.get', { id: a1.id })).state).toBe('terminee');
  const historique = await api<{ action: string; data: { derogation?: { reason: string } } | null }[]>(page, 'history.list', { entityId: a1.id });
  expect(historique.find((e) => e.action === 'transitioned' && e.data?.derogation)?.data?.derogation?.reason).toBe('Urgence confirmée en comité');
  await dialog.getByRole('button', { name: 'Fermer' }).first().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // 2. Le Kanban : aucune fenêtre, aucune raison, aucun mot de la liste, rien d'écrit par un glisser.
  await kanbanSansStatut(page, projectId); // le tableau en rangement libre (K-LIBRE) : le glisser n'écrit rien
  const a2 = await api<{ id: string; rev: number }>(page, 'items.create', { projectId, typeKey: 'action', title: 'Faire valider le plan' });
  await api(page, 'items.transition', { id: a2.id, rev: a2.rev, to: 'en_cours' });
  await expect(page.locator('.kanban-card[data-item-ref="A-2"]')).toBeVisible();
  const avant = await api<{ state: string; rev: number }>(page, 'items.get', { id: a2.id });
  await dragCardToPosition(page, 'A-2', { name: 'Terminée', bottom: true });
  await expect(page.locator('.kanban-col[aria-label="Colonne Terminée"] .kanban-card[data-item-ref="A-2"]')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Exception justifiée|Déroger/ })).toHaveCount(0);
  expect((await api<{ state: string }>(page, 'items.get', { id: a2.id })).state).toBe(avant.state);
  expect(await texte(page.locator('.kanban-card'))).not.toMatch(MOTS);
  await shot(page, 'm1-03-kanban-sans-refus');
  await app.close();
});

test('l’essai d’une méthode : la raison du moteur dit « élément », aucun appel d’écriture, aucun projet créé', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await createWorkspace(s, page);
  const m = await createRefusMethod(page, false);
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: `Modifier « ${m.name} » v${m.version}` }).click();
  const projetsAvant = await api<unknown[]>(page, 'projects.list', {});
  await spy(app);

  await page.getByRole('button', { name: 'Essayer ma méthode' }).click();
  const dialog = page.getByRole('dialog', { name: 'Essayer ma méthode' });
  await dialog.getByLabel('Titre', { exact: true }).fill('Poser les panneaux');
  await dialog.getByRole('button', { name: 'Ajouter la carte' }).click();
  await dialog.getByRole('button', { name: 'A-1 : Démarrer' }).click();
  await expect(dialog.locator('[data-column="en_cours"] [data-card="A-1"]')).toBeVisible();
  await dialog.getByRole('button', { name: 'A-1 : Terminer' }).click();
  const refus = dialog.locator('[data-refusal="A-1"]');
  await expect(refus).toBeVisible();
  const raisons = await refus.locator('[data-reason="true"]').allTextContents();
  expect(raisons.length).toBeGreaterThan(0);
  for (const r of raisons) expect(r, r).not.toMatch(MOTS);
  expect(raisons.some((r) => r.includes('élément'))).toBe(true);
  expect(await texte(dialog)).not.toMatch(MOTS);
  await shot(page, 'm1-04-essai-refus');
  await dialog.getByRole('button', { name: 'Fermer', exact: true }).click();
  await expect(dialog).toBeHidden();

  const faits = await calls(app);
  // Lectures seules : le centre de rappels lit aussi le profil, la liste des personnes et la marque « vu » de « Pour vous » (BAO-21, D-259) ; le menu lit « À vérifier » de l'équipe (D-537) ; l’état de la sauvegarde se lit au démarrage ; « Pour vous » relit les saisies en attente, et les rappels les suites des projets clos (D-794), selon le moment.
  const lectures = new Set(['methods.validate', 'followups.projects', 'shell.getQuickAddShortcut', 'projects.list', 'workcal.get', 'profile.get', 'people.list', 'activity.seen', 'team.review', 'ui.waitingDrafts', 'backup.progress']);
  expect(faits.filter((f) => !lectures.has(f)), `appels pendant l’essai : ${faits.join(', ')}`).toEqual([]);
  expect(await api(page, 'projects.list', {})).toEqual(projetsAvant);
  await app.close();
});

async function spy(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ ipcMain }, channel) => {
    const g = globalThis as unknown as { __appels: string[] };
    g.__appels = [];
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers;
    const original = handlers.get(channel);
    if (!original) throw new Error('canal du pont introuvable');
    ipcMain.removeHandler(channel);
    ipcMain.handle(channel, (event, payload: { method?: string }) => {
      g.__appels.push(String(payload?.method));
      return original(event, payload);
    });
  }, IPC_INVOKE_CHANNEL);
}
const calls = (app: ElectronApplication): Promise<string[]> => app.evaluate(() => (globalThis as unknown as { __appels: string[] }).__appels.slice());
