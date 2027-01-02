/**
 * FN-11 (D-1555, UC-16) dans l'application construite : interrompre une tâche depuis le Gantt, voir le trou dans sa barre et la suivante repoussée, annuler ;
 * puis la même chose depuis la fiche, et la retirer. Octobre 2031, lundi 13.
 */
import { expect, test } from '@playwright/test';
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { decrire, graves, lisibleClairEtSombre, mesurerAccessibilite } from './helpers/accessibilite';
import { ouvrirProjet } from './helpers/espaces';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

type Lu = { id: string; fields: Record<string, string>; pauses?: { from: string; to: string }[] };

test('interrompre une tâche puis la reprendre : planning, suivante, annuler, fiche', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  const vue = async (nom: string) => {
    const dir = process.env.CAPTURES;
    if (!dir) return;
    mkdirSync(dir, { recursive: true });
    const file = join(s.workspaces, `${nom}.png`);
    await page.screenshot({ path: file });
    copyFileSync(file, join(dir, `${nom}.png`));
  };
  await page.getByLabel('Nom de l’Espace de travail').fill('Arrêts');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Arrets'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Arrêts');
  const projectId = (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', code: 'REF', methodKey: 'builtin.simple' })).id;
  const mk = async (title: string, debut: string, echeance: string) => (await appelPont<{ id: string }>(page, 'items.create', { projectId, typeKey: 'action', title, fields: { debut, echeance } })).id;
  const a = await mk('Rédiger le cahier', '2031-10-13', '2031-10-17');
  const b = await mk('Consulter les fournisseurs', '2031-10-20', '2031-10-22');
  await appelPont(page, 'links.create', { projectId, fromId: b, toId: a, kind: 'depends_on' });
  const lu = async () => {
    const items = await appelPont<Lu[]>(page, 'items.list', { projectId });
    return [a, b].map((id) => items.find((i) => i.id === id)!).map((i) => [i.fields.debut, i.fields.echeance, ...(i.pauses ?? []).map((p) => `${p.from}/${p.to}`)].join(' '));
  };
  const depart = ['2031-10-13 2031-10-17', '2031-10-20 2031-10-22'];
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Planning', { exact: true });
  await page.getByRole('radio', { name: 'Gantt' }).check();
  const row = page.getByTestId('gantt-view').locator(`tr[data-row-id="${a}"]`);
  await expect(page.locator(`.wx-bar[data-id=":${a}"]`)).toBeVisible();

  await test.step('planning : la fin est dite avant, le trou se voit, la suivante est repoussée', async () => {
    await row.getByTestId('gantt-progress-open').click();
    await row.getByTestId('pause-open').click();
    const form = page.getByTestId('pause-form');
    await form.getByTestId('pause-stop').fill('2031-10-13');
    await form.getByTestId('pause-resume').fill('2031-10-17');
    await form.getByTestId('pause-submit').click();
    await expect(form.getByTestId('pause-error')).toContainText('après le début');
    await form.getByTestId('pause-stop').fill('2031-10-15');
    await expect(form.getByTestId('pause-preview')).toContainText('finira le 21/10/2031, au lieu du 17/10/2031');
    // Les barres sont sorties de l'écran : axe leur prête alors le fond de la page. Elles sont mesurées plus bas, visibles.
    for (const theme of ['dark', 'light']) {
      await page.evaluate(`document.documentElement.setAttribute('data-theme', '${theme}')`);
      const axe = graves((await mesurerAccessibilite(page, ['.wx-bar'])).violations);
      expect(axe, `formulaire d’interruption (${theme})\n${decrire(axe)}`).toEqual([]);
    }
    await vue('1-formulaire');
    await form.getByTestId('pause-submit').click();
    await expect.poll(lu).toEqual(['2031-10-13 2031-10-21 2031-10-15/2031-10-16', '2031-10-22 2031-10-24']);
    await expect(page.getByTestId('gantt-announce')).toContainText('interrompue du 15/10/2031 au 16/10/2031');
    // Neuf jours de barre, deux d'arrêt à partir du troisième. La barre prend sa nouvelle longueur un instant après l'annonce : mesurée jusque-là.
    const neuviemes = async () => {
      const bar = (await page.locator(`.wx-bar[data-id=":${a}"]`).boundingBox())!;
      const hole = (await page.getByTestId('gantt-pause').boundingBox())!;
      return [(hole.x - bar.x) / bar.width, hole.width / bar.width].every((part) => Math.abs(part - 2 / 9) < 0.03);
    };
    await expect.poll(neuviemes, 'le trou, du troisième au quatrième jour sur neuf').toBe(true);
    await page.locator(`.wx-bar[data-id=":${a}"]`).scrollIntoViewIfNeeded();
    await lisibleClairEtSombre(page, 'barre interrompue');
    await vue('2-barre-interrompue');
  });
  await test.step('annuler rend tout', async () => {
    await page.getByTestId('gantt-undo').click();
    await expect.poll(lu).toEqual(depart);
    await expect(page.getByTestId('gantt-pause')).toHaveCount(0);
  });
  await test.step('fiche : interrompre, puis retirer', async () => {
    await page.getByTestId('plan-table').getByRole('button', { name: /^Rédiger/ }).click();
    const cadre = page.getByTestId('item-scheduling');
    await cadre.getByTestId('pause-open').click();
    await cadre.getByTestId('pause-stop').fill('2031-10-15');
    await cadre.getByTestId('pause-resume').fill('2031-10-17');
    await expect(cadre.getByTestId('pause-preview')).toContainText('finira le 21/10/2031');
    await cadre.getByTestId('pause-form').scrollIntoViewIfNeeded();
    await vue('3-fiche');
    await cadre.getByTestId('pause-submit').click();
    await expect.poll(async () => (await lu())[0]).toBe('2031-10-13 2031-10-21 2031-10-15/2031-10-16');
    await expect(cadre.getByTestId('item-scheduling-value')).toContainText('Interrompue du 15/10/2031 au 16/10/2031');
    await cadre.getByTestId('pause-open').click();
    await cadre.getByTestId('pause-remove').click();
    await expect.poll(async () => (await lu())[0]).toBe(depart[0]);
    await expect(cadre.getByTestId('pause-line')).toHaveCount(0);
  });
  await app.close();
});
