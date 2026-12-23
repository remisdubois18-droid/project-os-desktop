/**
 * BAO-13 D8 (CH-280, D-274) — sur le produit construit : une étape sans libellé de sortie (« Cadrage » de la méthode
 * d'essai BAO-17 sans libellé de jalon) montre le même libellé « Fin de l’étape « Cadrage » » dans l'onglet
 * « Étapes et jalons » du projet et sur la feuille de route du portefeuille ; thème sombre rendu ; aucune requête hors
 * du poste. UC-09, UC-20, UC-21.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays, formatDateFr } from '../../src/core/domain/dates';
import { roadmapMethod } from '../fixtures/bao17/methods';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';
import { vuePortefeuille } from './helpers/vues-portefeuille';

const EXPECTED = 'Fin de l’étape « Cadrage »';
const KEY = 'essai.bao13_libelle_jalon';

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

function method(): MethodDefinition {
  const base = roadmapMethod();
  return {
    ...base,
    key: KEY,
    name: 'Méthode sans jalon nommé au cadrage — essai BAO-13 D8',
    phases: base.phases.map((p) => {
      if (p.key !== 'cadrage' || !p.exit) return p;
      const { label: _omit, ...exit } = p.exit;
      return { ...p, exit };
    }),
  };
}

async function openRoadmap(page: Page): Promise<void> {
  await rubrique(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Feuille de route');
  await expect(page.locator('[data-roadmap-row="Travaux"]')).toBeVisible();
}

test('libellé du jalon : même texte dans « Étapes et jalons » et sur la feuille de route ; thème sombre ; aucune requête hors du poste', async () => {
  const s = sandbox();
  const today = isoToday();
  const planned = addDays(today, 30);
  const { app, page } = await launch(s);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.getByLabel('Nom de l’Espace de travail').fill('Libellé du jalon');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Libellé du jalon'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Libellé du jalon');

  await invoke(page, 'methods.importDefinition', { definition: method() });
  const p = await invoke<{ id: string }>(page, 'projects.create', { name: 'Travaux', methodKey: KEY, code: 'TRV' });
  await invoke(page, 'items.create', { projectId: p.id, typeKey: 'action', title: 'Terrassement', fields: { debut: addDays(today, -10), echeance: addDays(today, 40) } });
  await invoke(page, 'phases.plan', { projectId: p.id, phaseKey: 'cadrage', plannedEnd: planned, previousPlannedEnd: null });

  // Feuille de route : le repère de fin d'étape porte le libellé.
  await openRoadmap(page);
  const step = page.locator('[data-roadmap-row="Travaux"] [data-roadmap-step="cadrage"]');
  await expect(step).toHaveAttribute('title', `${EXPECTED} : ${formatDateFr(planned)}`);

  // Onglet « Étapes et jalons » du projet : même libellé (tableau et jalon en cours).
  await page.locator('[data-roadmap-row="Travaux"]').getByRole('button', { name: 'TRV — Travaux' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Travaux' })).toBeVisible();
  await ongletProjet(page, 'Étapes et jalons');
  await expect(page.locator('tr[data-phase="cadrage"] td').nth(1)).toHaveText(EXPECTED);
  await expect(page.locator('tr[data-phase="realisation"] td').nth(1)).toHaveText('Fin de réalisation');
  await expect(page.getByRole('heading', { level: 3, name: `Jalon : ${EXPECTED}` })).toBeVisible();
  await expect(page.getByLabel(`Date prévue du jalon « ${EXPECTED} »`)).toBeVisible();
  await shot(page, 'bao13-libelle-jalon-clair');

  // Thème sombre : mêmes libellés.
  await page.evaluate(`localStorage.setItem('projectos.ui.theme', 'sombre')`);
  await page.reload();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Libellé du jalon', { timeout: 30_000 });
  expect(await page.evaluate('document.documentElement.dataset.theme')).toBe('dark');
  await openRoadmap(page);
  await expect(step).toHaveAttribute('title', `${EXPECTED} : ${formatDateFr(planned)}`);
  await page.locator('[data-roadmap-row="Travaux"]').getByRole('button', { name: 'TRV — Travaux' }).click();
  await ongletProjet(page, 'Étapes et jalons');
  await expect(page.locator('tr[data-phase="cadrage"] td').nth(1)).toHaveText(EXPECTED);
  await shot(page, 'bao13-libelle-jalon-sombre');
  await page.evaluate(`localStorage.setItem('projectos.ui.theme', 'clair')`);

  const outside = requests.filter((u) => !/^(app|data|blob|devtools|chrome-extension|about):/i.test(u));
  expect(outside).toEqual([]);
  await app.close();
});
