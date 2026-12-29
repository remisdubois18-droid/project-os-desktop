/**
 * D-832, D-833 (UC-15, UC-16) sur le produit construit : une étape qui approche s'annonce une fois, à l'écran et par une notification sans titre ;
 * un déroulé suit sa vague quand sa date change dans la fiche, et l'application le dit.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { simpleMethod } from '../../src/core/methods/builtin';
import { localDay, localInstant } from '../../src/core/reminders/personal';
import { withRecommendedRollout } from '../../src/core/rollout';
import { waveTypeOf } from '../../src/core/rollout/config';
import type { Runsheet } from '../../src/core/runsheets/model';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { creerMesProjets } from './helpers/guide-exemple';
import { appelPont } from './helpers/pont';

test('étape annoncée, déroulé qui suit sa vague', async () => {
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'PROJECT_OS_FAKE_NOTIFICATION est ignorée par l’application installée');
  test.setTimeout(150_000);
  const s = sandbox();
  const file = join(s.root, 'notifications.jsonl');
  const textes = () => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => (JSON.parse(l) as { body: string }).body) : []);
  process.env.PROJECT_OS_FAKE_NOTIFICATION = file;
  const { app, page } = await launch(s).finally(() => delete process.env.PROJECT_OS_FAKE_NOTIFICATION);
  try {
    await creerMesProjets(page);
    const definition = { ...withRecommendedRollout(simpleMethod), key: 'test.vagues', name: 'Avec déploiement', version: '1.0.0' };
    await appelPont(page, 'methods.importDefinition', { definition });
    const projectId = (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Nouveaux postes', methodKey: 'test.vagues', fields: {} })).id;
    const me = (await appelPont<{ name: string }>(page, 'profile.get', undefined)).name;
    const etape = (title: string, assignee: string | null) => ({ title, assignee, offsetMin: 0, durationMin: 10 });
    await appelPont(page, 'runsheet.create', { projectId, title: 'Coupure', startAt: new Date(Date.now() + 5 * 60_000).toISOString(), steps: [etape('Couper les accès', me), etape('Prévenir', null)] });
    await expect(page.getByText(/Étape de déroulé bientôt : .*« Couper les accès »/)).toBeVisible({ timeout: 30_000 });
    await expect.poll(() => textes().filter((t) => t.includes('déroulé'))).toEqual(['1 étape de déroulé à faire bientôt']);
    await shot(page, 'd832-etape-annoncee', { hideNotifications: false });

    const vague = await appelPont<{ id: string; title: string }>(page, 'items.create', { projectId, typeKey: waveTypeOf(definition), title: 'Vague du siège', fields: { debut: '2031-03-10', fin: '2031-03-12' } });
    await appelPont(page, 'runsheet.create', { projectId, title: 'Bascule du siège', startAt: localInstant('2031-03-10', '20:00'), itemId: vague.id, steps: [etape('Basculer', me)] });
    await ouvrirProjet(page, 'Nouveaux postes');
    await page.keyboard.press('Control+k');
    await page.keyboard.type(vague.title);
    await page.getByRole('option', { name: /Vague du siège/ }).first().click();
    const fiche = page.getByRole('dialog').filter({ has: page.getByTestId('item-runsheets') });
    // D-868 : la fin d'abord, une vague ne finit pas avant de commencer.
    await fiche.getByLabel('Fin', { exact: false }).first().fill('2031-03-19');
    await fiche.getByLabel('Fin', { exact: false }).first().blur();
    await fiche.getByLabel('Début', { exact: false }).first().fill('2031-03-17');
    await fiche.getByLabel('Début', { exact: false }).first().blur();
    await expect(page.getByText('Déroulé déplacé avec sa vague : « Bascule du siège », le 17/03/2031 à 20:00.')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('item-runsheets')).toContainText('le 17/03/2031 à 20:00');
    await shot(page, 'd833-deroule-suit', { hideNotifications: false });
    const r = (await appelPont<Runsheet[]>(page, 'runsheet.list', { projectId })).find((x) => x.title === 'Bascule du siège')!;
    expect(localDay(new Date(r.startAt))).toBe('2031-03-17');
    // Pas de seconde annonce de la même étape, plusieurs tours de minuterie plus tard.
    expect(textes().filter((t) => t.includes('déroulé'))).toHaveLength(1);
  } finally {
    await app.close();
  }
});
