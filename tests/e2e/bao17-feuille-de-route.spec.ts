/**
 * BAO-17 (D-259), étape 1 — onglet « Feuille de route » du Portefeuille dans l'application construite : deux projets
 * (méthode à étapes avec un type « Jalon » d'essai) préparés par le pont, une dépendance en conflit, une fin d'étape
 * planifiée et dépassée ; l'onglet montre une ligne par projet, la barre, ▲ (fin prévue dépassée), ◆ (jalon),
 * « Aucune date », le repère « aujourd'hui », le conflit qui renvoie à l'onglet « Dépendances » ; Entrée sur un projet
 * ouvre le projet ; la case « Inclure les projets clôturés et archivés » s'applique ; thème sombre rendu.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays } from '../../src/core/domain/dates';
import { ROADMAP_METHOD_KEY, roadmapMethod } from '../fixtures/bao17/methods';
import { isoToday, launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { vuePortefeuille } from './helpers/vues-portefeuille';

async function invoke<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as unknown;
    },
    [method, params] as const,
  ) as Promise<T>;
}

test('feuille de route : lignes, marques, aujourd’hui, conflit, ouverture du projet, filtre, thème sombre', async () => {
  const s = sandbox();
  const today = isoToday();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Feuille de route');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Feuille de route'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Feuille de route');

  await invoke(page, 'methods.importDefinition', { definition: roadmapMethod() });
  const travaux = await invoke<{ id: string }>(page, 'projects.create', { name: 'Travaux', methodKey: ROADMAP_METHOD_KEY, code: 'TRV' });
  const voirie = await invoke<{ id: string }>(page, 'projects.create', { name: 'Voirie', methodKey: ROADMAP_METHOD_KEY });
  await invoke(page, 'projects.create', { name: 'Vide', methodKey: ROADMAP_METHOD_KEY });
  const a1 = await invoke<{ id: string }>(page, 'items.create', { projectId: travaux.id, typeKey: 'action', title: 'Terrassement', fields: { debut: addDays(today, -20), echeance: addDays(today, 40) } });
  await invoke(page, 'items.create', { projectId: travaux.id, typeKey: 'jalon', title: 'Réception', fields: { date_jalon: addDays(today, 60) } });
  await invoke(page, 'phases.plan', { projectId: travaux.id, phaseKey: 'cadrage', plannedEnd: addDays(today, -5), previousPlannedEnd: null });
  const v1 = await invoke<{ id: string }>(page, 'items.create', { projectId: voirie.id, typeKey: 'action', title: 'Réseaux', fields: { debut: addDays(today, -60), echeance: addDays(today, 10) } });
  await invoke(page, 'links.create', { projectId: travaux.id, fromId: a1.id, toId: v1.id, kind: 'depends_on' });
  // UI-N07 : une échéance lointaine étale la frise sur plus de 15 mois (colonnes de mois étroites).
  await invoke(page, 'items.create', { projectId: voirie.id, typeKey: 'action', title: 'Enrobés', fields: { echeance: addDays(today, 420) } });
  const clos = await invoke<{ id: string }>(page, 'projects.create', { name: 'Clos', methodKey: 'builtin.simple' });
  await invoke(page, 'items.create', { projectId: clos.id, typeKey: 'action', title: 'Bilan', fields: { echeance: addDays(today, -100) } });
  const rev = (await invoke<{ project: { rev: number } }>(page, 'projects.get', { id: clos.id })).project.rev;
  await invoke(page, 'projects.close', { id: clos.id, rev, kind: 'approved', comment: 'Clôture pour l’essai.' });

  await rubrique(page, 'Vue d’ensemble');
  await expect(page.getByRole('heading', { level: 1, name: 'Portefeuille' })).toBeVisible();
  // Les trois onglets d'avant gardent leur nom et leur ordre ; le nouveau vient après.
  // Audit de simplicité (S4, D-447) : « Projets à surveiller » d'abord, les six autres vues sous « Autres vues ».
  await expect(page.locator('#portfolio-view-title')).toHaveText('Projets à surveiller');
  await page.locator('.portfolio-views-toggle').click();
  await expect(page.locator('#portfolio-other-views').getByRole('button')).toHaveText(['Dépendances', 'Charge partagée', 'Feuille de route', 'Mises en production', 'Priorités', 'Programmes et objectifs', 'Choix selon le budget', 'Arbitrages']);
  await page.locator('.portfolio-views-toggle').click();
  await vuePortefeuille(page, 'Feuille de route');

  const rows = page.locator('[data-roadmap-row]');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toHaveAttribute('data-roadmap-row', 'Travaux');
  const trv = page.locator('[data-roadmap-row="Travaux"]');
  await expect(trv.locator('[data-roadmap-bar]')).toHaveCount(1);
  await expect(trv.locator('[data-roadmap-step="cadrage"]')).toHaveText('▲!');
  await expect(trv.locator('[data-roadmap-milestone]')).toHaveText('◆');
  await expect(trv.locator('.roadmap-today')).toHaveCount(1);
  await expect(trv).toContainText('1 dépendance en conflit');
  const vide = page.locator('[data-roadmap-row="Vide"]');
  await expect(vide.locator('[data-roadmap-bar]')).toHaveCount(0);
  await expect(vide).toContainText('Aucune date');
  // Phrase du lecteur d'écran : la même information, en texte.
  await expect(trv.locator('p.sr-only')).toContainText('Étape en cours : Cadrage');
  await expect(trv.locator('p.sr-only')).toContainText('dépassée');
  await expect(page.locator('[data-roadmap="feuille"]')).toContainText('ne change rien aux projets');
  // UI-N07 : aucun mois coupé (« juin 202 ») ; écrit en entier, abrégé (« juin 27 », « juin ») ou rien, le nom entier en bulle.
  const months = await page.locator('.roadmap-month').evaluateAll((spans) =>
    spans.map((s) => {
      const w = globalThis as unknown as { getComputedStyle(n: unknown): { display: string } };
      const shown = [...s.children].filter((c) => w.getComputedStyle(c).display !== 'none');
      return { title: s.getAttribute('title'), text: shown.map((c) => c.textContent).join(''), cut: shown.some((c) => {
          const box = s.getBoundingClientRect();
          const r = c.getBoundingClientRect();
          return r.right > box.right + 0.5 || r.bottom > box.bottom + 0.5 || r.height === 0;
        }),
      };
    }),
  );
  expect(months.length).toBeGreaterThanOrEqual(15);
  expect(months.filter((m) => m.cut)).toEqual([]);
  expect(months.filter((m) => m.text !== '').length).toBeGreaterThanOrEqual(12);
  for (const m of months) expect(m.title).toMatch(/^\S+ \d{4}$/);
  await shot(page, 'bao17-feuille-de-route-clair');

  // Thème sombre : la page se rend (jetons de styles.css).
  await page.evaluate(`localStorage.setItem('projectos.ui.theme', 'sombre')`);
  await page.reload();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Feuille de route', { timeout: 30_000 });
  await rubrique(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Feuille de route');
  await expect(page.locator('[data-roadmap-row]')).toHaveCount(3);
  expect(await page.evaluate('document.documentElement.dataset.theme')).toBe('dark');
  await shot(page, 'bao17-feuille-de-route-sombre');
  await page.evaluate(`localStorage.setItem('projectos.ui.theme', 'clair')`);
  await page.reload();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Feuille de route', { timeout: 30_000 });
  await rubrique(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Feuille de route');

  // Case commune : le projet clôturé apparaît.
  await page.getByLabel('Inclure les projets clôturés et archivés').check();
  await expect(page.locator('[data-roadmap-row]')).toHaveCount(4);
  await expect(page.locator('[data-roadmap-row="Clos"]')).toContainText('clôturé');
  await page.getByLabel('Inclure les projets clôturés et archivés').uncheck();
  await expect(page.locator('[data-roadmap-row]')).toHaveCount(3);

  // Le conflit renvoie à l'onglet « Dépendances ».
  await page.locator('[data-roadmap-row="Travaux"]').getByRole('button', { name: /dépendance en conflit/ }).click();
  await expect(page.locator('#portfolio-view-title')).toHaveText('Dépendances');

  // Clavier : Entrée sur le nom du projet l'ouvre.
  await vuePortefeuille(page, 'Feuille de route');
  await page.locator('[data-roadmap-row="Travaux"]').getByRole('button', { name: 'TRV — Travaux' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Travaux' })).toBeVisible();
  await app.close();
});
