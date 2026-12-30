/**
 * D-1297 — clic droit dans un texte (UC-16), sur l'application assemblée : le menu du système propose le mot corrigé, Couper, Copier, Coller
 * et Tout sélectionner ; un texte choisi se copie ; la carte du Kanban garde son propre menu. L'urne, qui n'en a aucun : `sondages-urne.spec.ts`.
 */
import { expect, test } from '@playwright/test';
import { sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { api, setupFree } from './helpers/t6-colonnes';

interface Seen {
  labels: string[];
  enabled: string[];
}

test('le clic droit offre les gestes du texte et la correction, sans prendre la place des autres menus', async () => {
  test.setTimeout(180_000);
  const { app, page, projectId } = await setupFree(sandbox(), 'Déménagement', 0, false, /Méthode simple/, 'action');
  const item = await api<{ id: string; ref: string }>(page, 'items.create', { projectId, typeKey: 'action', title: 'Réserver le camion', fields: {} });
  // Un menu du système ne se lit pas depuis la page : on retient celui que l'application voulait ouvrir.
  await app.evaluate(({ Menu }) => {
    const g = globalThis as { __menus?: Electron.Menu[] };
    g.__menus = [];
    Menu.prototype.popup = function (this: Electron.Menu) {
      g.__menus!.push(this);
    };
  });
  const seen = (): Promise<Seen[]> =>
    app.evaluate(() =>
      (globalThis as unknown as { __menus: Electron.Menu[] }).__menus.map((m) => ({
        labels: m.items.filter((i) => i.type !== 'separator').map((i) => i.label),
        enabled: m.items.filter((i) => i.type !== 'separator' && i.enabled).map((i) => i.label),
      })),
    );
  const choose = (label: string) =>
    app.evaluate((_e, wanted) => {
      const menu = (globalThis as unknown as { __menus: Electron.Menu[] }).__menus.at(-1)!;
      menu.items.find((i) => i.label === wanted)!.click();
    }, label);
  const count = async () => (await seen()).length;

  await ongletProjet(page, 'Kanban', { exact: true });
  const card = page.locator(`.kanban-card[data-item-ref="${item.ref}"]`);

  await test.step('carte du Kanban : son menu, pas celui du système', async () => {
    await card.click({ button: 'right' });
    await expect(card.getByRole('menu')).toBeVisible();
    await page.keyboard.press('Escape');
    expect(await count()).toBe(0);
  });

  await test.step('hors d’un texte : aucun menu', async () => {
    await page.evaluate(`window.__clicsDroits = 0; addEventListener('contextmenu', () => (window.__clicsDroits += 1), true)`);
    await page.locator('main h1').first().click({ button: 'right' });
    await expect.poll(() => page.evaluate<number>('window.__clicsDroits')).toBe(1);
    const menus = await seen();
    // Windows choisit parfois le mot sous le clic : « Copier » est alors la seule entrée.
    for (const m of menus) expect(m.labels).toEqual(['Copier']);
  });

  await card.click();
  const dialog = page.getByRole('dialog');
  const field = dialog.locator('textarea').first();
  await expect(field).toBeVisible();

  await test.step('dans un champ : la correction d’abord, puis les gestes du texte', async () => {
    await field.click();
    await page.keyboard.type('maizon ');
    // Le correcteur travaille en tâche de fond ; sous Windows, le premier mot écrit peut ne pas être marqué : il est alors récrit.
    await expect
      .poll(
        async () => {
          await field.click({ button: 'right', position: { x: 24, y: 18 } });
          const labels = (await seen()).at(-1)?.labels ?? [];
          if (!labels.includes('maison')) {
            await field.fill('');
            await page.keyboard.type('maizon ');
          }
          return labels;
        },
        { timeout: 20_000, intervals: [500, 1000] },
      )
      .toContain('maison');
    const last = (await seen()).at(-1)!;
    expect(last.labels.slice(-4)).toEqual(['Couper', 'Copier', 'Coller', 'Tout sélectionner']);
    expect(last.labels.length).toBeLessThanOrEqual(9);
    await choose('maison');
    await expect(field).toHaveValue('maison ');
  });

  await test.step('Couper et Copier s’éteignent sans texte choisi', async () => {
    await page.keyboard.press('End');
    await field.click({ button: 'right', position: { x: 200, y: 18 } });
    await expect.poll(async () => (await seen()).at(-1)!.labels[0]).toBe('Couper');
    expect((await seen()).at(-1)!.enabled).not.toContain('Couper');
    await page.keyboard.press('Control+a');
    const before = await count();
    await field.click({ button: 'right', position: { x: 24, y: 18 } });
    await expect.poll(count).toBeGreaterThan(before);
    expect((await seen()).at(-1)!.enabled).toEqual(expect.arrayContaining(['Couper', 'Copier', 'Tout sélectionner']));
  });

  await app.close();
});
