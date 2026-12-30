/**
 * D-1295 — Les titres de colonnes et les dates restent en vue quand on descend (UC-16), sur l'application assemblée : liste, Kanban,
 * calendrier, frise, plan de l'équipe, « Toutes les tâches ». Le menu d'une colonne s'ouvre sous son titre, page descendue.
 */
import { expect, test, type Locator } from '@playwright/test';
import { sandbox } from './app';
import { rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { api, setupFree } from './helpers/t6-colonnes';
import { addDays, toIsoDate } from '../../src/core/domain/dates';

test('les titres de colonnes et les dates suivent la page dans chaque vue', async () => {
  test.setTimeout(240_000);
  const { app, page, projectId } = await setupFree(sandbox(), 'Archives', 0, false, /Méthode simple/, 'action');
  const jour = toIsoDate(new Date());
  for (let i = 0; i < 90; i++) {
    const responsable = ['Camille', 'Dominique', 'Claude'][i % 3]!;
    await api(page, 'items.create', { projectId, typeKey: 'action', title: `Trier la boîte ${i + 1}`, fields: { responsable, debut: jour, echeance: addDays(jour, i % 12) } });
  }
  const main = page.locator('main.content');
  /** Descend au milieu puis presque en bas du cadre : son titre reste au haut de la page (douze pixels : la marge d'une colonne du Kanban). */
  const suit = async (nom: string, cadre: Locator, titre: Locator) => {
    await test.step(nom, async () => {
      await expect(titre).toBeVisible();
      await expect.poll(() => main.evaluate((m) => m.scrollHeight - m.clientHeight), { message: `${nom} : la page défile` }).toBeGreaterThan(300);
      const haut = async () => (await titre.boundingBox())!.y - (await main.boundingBox())!.y;
      const depart = (await cadre.boundingBox())!.y - (await main.boundingBox())!.y;
      const max = await main.evaluate((m) => m.scrollHeight - m.clientHeight);
      for (const part of [0.5, 0.9]) {
        const y = depart + (max - depart) * part;
        await main.evaluate((m, to) => m.scrollTo(0, to), y);
        // Les deux bornes ensemble : juste après le défilement, avant l'image suivante, le titre n'a pas encore suivi (vu sous Windows).
        await expect.poll(async () => { const h = await haut(); return h > -4 && h < 16 ? 'en haut' : Math.round(h); }, { message: `${nom} : titres en haut, page descendue de ${Math.round(y)}` }).toBe('en haut');
      }
      // Rien ne passe devant le titre.
      const [t, m] = [(await titre.boundingBox())!, (await main.boundingBox())!];
      // La frise s'ouvre sur aujourd'hui : son début peut être hors de la page.
      const gauche = Math.max(t.x, m.x + 24);
      const devant = await titre.evaluate((el, p) => {
        const vu = el.ownerDocument.elementFromPoint(p.x, p.y);
        return vu !== null && el.contains(vu);
      }, { x: gauche + Math.min(t.x + t.width - gauche, 200) / 2, y: t.y + t.height / 2 });
      expect(devant, `${nom} : le titre passe devant`).toBe(true);
    });
  };
  const remonter = () => main.evaluate((m) => m.scrollTo(0, 0));

  await ongletProjet(page, 'Actions', { exact: true });
  await suit('liste du projet', page.locator('.view-list .table-wrap').first(), page.locator('.view-list thead').first());
  await remonter();

  await ongletProjet(page, 'Kanban', { exact: true });
  await suit('Kanban du projet', page.locator('.kanban').first(), page.locator('.kanban-col-header').first());
  await test.step('Kanban : le menu d’une colonne s’ouvre sous son titre', async () => {
    const bouton = page.getByTestId('kanban-col-menu').first();
    await bouton.click();
    const liste = page.getByRole('menu').first();
    await expect(liste).toBeVisible();
    const [b, l] = [(await bouton.boundingBox())!, (await liste.boundingBox())!];
    expect(Math.abs(l.y - (b.y + b.height)), 'sous le bouton').toBeLessThan(12);
    await page.keyboard.press('Escape');
    await expect(liste).toBeHidden();
    await expect(bouton).toBeFocused();
  });
  await remonter();

  await ongletProjet(page, 'Planning', { exact: true });
  const planning = page.getByTestId('planning-switch');
  await planning.getByText('Frise', { exact: true }).click();
  await suit('frise', page.locator('.timeline-scroll').first(), page.locator('.timeline-header').first());
  await remonter();
  await planning.getByText('Équipe', { exact: true }).click();
  await suit('plan de l’équipe', page.locator('.team-plan').first(), page.locator('.team-head').first());
  await remonter();

  await rubrique(page, 'Toutes les tâches');
  await main.getByRole('radio', { name: 'Liste' }).check();
  await suit('toutes les tâches, liste', main.locator('.table-wrap').first(), main.locator('.table-wrap thead').first());

  await test.step('Journal : le tableau d’un « Détail » garde ses titres avec lui, page descendue', async () => {
    const premier = (await api<{ id: string; rev: number }[]>(page, 'items.list', { projectId }))[0]!;
    await api(page, 'items.update', { id: premier.id, rev: premier.rev, title: 'Trier la première boîte' });
    await rubrique(page, 'Journal');
    const cadre = main.locator('.history-audit .table-wrap');
    await main.getByRole('button', { name: /^Détail/ }).first().click();
    const detail = main.locator('.history-audit-detail-body table').first();
    await expect(detail).toBeVisible();
    await main.evaluate((m) => m.scrollTo(0, 700));
    // Les titres du Journal suivent la page ; ceux du détail restent collés à leur première ligne.
    await expect.poll(async () => (await cadre.locator('thead').first().boundingBox())!.y - (await main.boundingBox())!.y).toBeLessThan(16);
    const [t, l] = [(await detail.locator('thead').boundingBox())!, (await detail.locator('tbody tr').first().boundingBox())!];
    expect(Math.abs(t.y + t.height - l.y)).toBeLessThan(3);
  });

  await app.close();
});
