/**
 * Gantt ouvert sur une machine lente : le diagramme n'est mesuré qu'après la demande de défilement jusqu'à aujourd'hui. Sur un planning qui commence plus
 * tard, il s'ouvrait alors sans échelle de dates ni flèches (relevé du 24/12/2026, environ une fois sur six machine chargée).
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

test('Gantt mesuré en retard : les dates et les flèches d’un planning à venir sont là', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Gantt');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Gantt'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: 'Refonte intranet' }).first()).toBeVisible();
  const projectId = (await appelPont<{ id: string }[]>(page, 'projects.list', {}))[0]!.id;
  const tache = (title: string, debut: string, echeance: string) => appelPont<{ id: string }>(page, 'items.create', { projectId, typeKey: 'carte', title, fields: { debut, echeance } });
  const a = await tache('Cadrer', '2031-10-13', '2031-10-17');
  const b = await tache('Rédiger', '2031-10-20', '2031-11-14');
  await appelPont(page, 'links.create', { projectId, fromId: b.id, toId: a.id, kind: 'depends_on' });

  // Machine lente : les mesures de taille arrivent une demi-seconde après l'affichage.
  await page.evaluate(() => {
    const g = globalThis as unknown as { ResizeObserver: new (cb: (...a: unknown[]) => void) => object };
    const Vrai = g.ResizeObserver;
    g.ResizeObserver = class extends Vrai {
      constructor(cb: (...a: unknown[]) => void) {
        super((...a) => void setTimeout(() => cb(...a), 500));
      }
    };
  });
  await ongletProjet(page, 'Planning', { exact: true });
  await page.getByRole('radiogroup', { name: 'Affichage du planning' }).getByRole('radio', { name: 'Gantt' }).check();
  const chart = page.getByRole('region', { name: 'Diagramme de Gantt' });
  await expect(chart.locator('.wx-bar[data-task-id]')).toHaveCount(2);
  await expect(chart.locator('.wx-links polyline')).not.toHaveCount(0);
  await expect(chart.locator('.wx-scale')).toContainText('octobre 2031');
  await app.close();
});
