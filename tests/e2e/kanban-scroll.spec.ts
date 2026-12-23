/**
 * Demande B-6 — Kanban : glisser une carte vers une colonne hors de la zone visible. Pendant le glisser, le tableau
 * défile automatiquement près de son bord ; la carte est déposée dans la dernière colonne, au départ hors écran.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';

/** Méthode de test publiée par l'API : le workflow des actions a huit états (colonnes plus larges que l'écran). */
async function publishWideMethod(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const call = async <T,>(method: string, params: unknown): Promise<T> => {
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    };
    const draft = await call<{ key: string; version: string; definition: MethodDefinition }>('methods.createDraft', {
      from: { key: 'builtin.simple', version: '1.3.0' },
      key: 'test.kanban',
      name: 'Méthode de test Kanban',
    });
    const def = draft.definition;
    const wf = def.workflows.find((w) => w.key === 'action')!;
    const extra = [
      { key: 'analyse', label: 'Analyse', category: 'active' as const },
      { key: 'recette', label: 'Recette', category: 'active' as const },
      { key: 'deploiement', label: 'Déploiement', category: 'active' as const },
    ];
    wf.states.splice(1, 0, extra[0]!);
    wf.states.splice(wf.states.findIndex((s) => s.key === 'terminee'), 0, extra[1]!, extra[2]!);
    await call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await call('methods.publish', { key: draft.key, version: draft.version });
  });
}

test('glisser une carte vers une colonne hors écran : défilement automatique puis dépôt', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Kanban');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Kanban'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  // Panneau de premier lancement (UI-08) : écarté pour garder la géométrie du glisser-déposer aux coordonnées.
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await publishWideMethod(page);
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode de test Kanban/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet large');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.getByRole('button', { name: '+ Action' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Titre').fill('Préparer la bascule');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  await ongletProjet(page, 'Kanban');
  const board = page.locator('.view.kanban');
  const target = page.locator('.kanban-col[aria-label="Colonne Annulée"]');
  await expect(page.locator('.kanban-col')).toHaveCount(8);
  await expect(target).not.toBeInViewport();
  expect(await board.evaluate((el) => el.scrollLeft)).toBe(0);

  // Glisser réel à la souris : maintien près du bord droit → défilement automatique, puis dépôt dans « Annulée ».
  const card = page.locator('.kanban-card[data-item-ref="A-1"]');
  const c = (await card.boundingBox())!;
  const b = (await board.boundingBox())!;
  await page.mouse.move(c.x + c.width / 2, c.y + 12);
  await page.mouse.down();
  const atEnd = () => board.evaluate((el) => el.scrollLeft >= el.scrollWidth - el.clientWidth - 1);
  // Pointeur à 50 px du bord : dans la zone de défilement de l'application (le défilement natif n'agit qu'au ras du bord).
  for (let i = 0; i < 120 && !(await atEnd()); i++) await page.mouse.move(b.x + b.width - 50 - (i % 3), b.y + 140);
  expect(await atEnd()).toBe(true);
  await expect(target).toBeInViewport();
  const t = (await target.boundingBox())!;
  await page.mouse.move(t.x + t.width / 2, t.y + 120, { steps: 4 });
  await page.mouse.up();
  await expect(target.locator('.kanban-card[data-item-ref="A-1"]')).toBeVisible();
  await expect(page.locator('.kanban-col[aria-label="Colonne À faire"] .kanban-card')).toHaveCount(0);
  await app.close();
});
