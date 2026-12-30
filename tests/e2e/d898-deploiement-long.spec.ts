/** D-898 : un long déploiement s'ouvre sur ses premières vagues ; les autres, et les vagues finies, se déplient ; recherche et choix portent sur tout. */
import { expect, test } from '@playwright/test';
import { simpleMethod } from '../../src/core/methods/builtin';
import { resolveRolloutConfig, withRecommendedRollout } from '../../src/core/rollout';
import { sandbox } from './app';
import { rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { tousLesProjets } from './helpers/projets-filtre';
import { api, setupFree } from './helpers/t6-colonnes';

test('long déploiement : une tranche pour tout l’écran, le reste à déplier', async () => {
  test.setTimeout(180_000);
  const { app, page } = await setupFree(sandbox(), 'Point de départ', 0, false, /Méthode simple/, 'action');
  const definition = { ...withRecommendedRollout(simpleMethod), key: 'test.long', name: 'Long déploiement', version: '1.0.0' };
  const site = resolveRolloutConfig(definition).config!.grids[0]!.typeKey;
  await api(page, 'methods.importDefinition', { definition });
  const { id: projectId } = await api<{ id: string }>(page, 'projects.create', { name: 'Parc entier', methodKey: 'test.long' });
  // Cinq vagues de 60 lignes ; la première est finie.
  await page.evaluate(async ([projectId, site]) => {
    const b = (globalThis as unknown as { projectOs: { invoke(m: string, p?: unknown, o?: unknown): Promise<{ ok: boolean; data: any; error?: { message: string } }> } }).projectOs;
    const ok = async (m: string, p?: unknown, o?: unknown) => {
      const r = await b.invoke(m, p, o);
      if (!r.ok) throw new Error(`${m} : ${r.error?.message}`);
      return r.data;
    };
    const { id: batch } = await ok('batch.begin');
    for (let v = 1; v <= 5; v++) {
      const wave = await ok('items.create', { projectId, typeKey: 'vague_deploiement', title: `Vague ${v}`, fields: { debut: `2027-0${v}-01`, fin: `2027-0${v}-20` } }, { batch });
      for (let i = 1; i <= 60; i++) await ok('items.create', { projectId, typeKey: site, title: `Poste ${v}-${i}`, fields: { vague: wave.id } }, { batch });
      if (v > 1) continue;
      let w = wave;
      for (let n = 0; n < 4; n++) {
        const next = (await ok('items.availableTransitions', { id: w.id }, { batch })).find((t: { to: string }) => t.to === 'terminee' || t.to === 'termine') ?? (await ok('items.availableTransitions', { id: w.id }, { batch }))[0];
        if (!next || /annul/.test(next.to)) break;
        w = await ok('items.transition', { id: w.id, rev: w.rev, to: next.to }, { batch });
        if (/^termine/.test(next.to)) break;
      }
    }
    await ok('batch.commit', { id: batch });
  }, [projectId, site] as const);

  await rubrique(page, 'Projets');
  await tousLesProjets(page);
  await page.locator('.project-card', { hasText: 'Parc entier' }).click();
  await ongletProjet(page, 'Déploiement', { exact: true });
  const tab = page.locator('[data-rollout="onglet"]');
  const lines = tab.locator('tr[data-item-ref]');
  const fold = (name: string) => tab.getByRole('button', { name: `Lignes de « ${name} »` });
  await expect(lines).toHaveCount(180);
  for (const [name, open] of [['Vague 1', 'false'], ['Vague 2', 'true'], ['Vague 4', 'true'], ['Vague 5', 'false']] as const) await expect(fold(name)).toHaveAttribute('aria-expanded', open);

  // Une vague repliée se déplie, et le reste ; une ligne cochée ne replie rien.
  await fold('Vague 5').click();
  await expect(lines).toHaveCount(240);
  await tab.getByRole('checkbox', { name: 'Choisir Poste 5-1', exact: true }).check();
  await expect(tab.getByRole('checkbox', { name: 'Choisir Poste 5-1', exact: true })).toBeChecked();
  await expect(tab.locator('[data-rollout="lot"]')).toContainText('1 ligne choisie');
  await expect(lines).toHaveCount(240);
  await tab.getByRole('button', { name: 'Ne rien choisir' }).click();
  await expect(tab.getByRole('checkbox', { name: 'Choisir Poste 5-1', exact: true })).not.toBeChecked();

  // La recherche trouve aussi dans une vague finie ; « toutes les lignes » compte celles qui sont repliées.
  await tab.getByLabel('Rechercher une ligne').fill('Poste 1-6');
  await expect(lines).toHaveCount(2);
  await tab.getByLabel('Rechercher une ligne').fill('');
  await tab.getByRole('checkbox', { name: 'Choisir toutes les lignes montrées' }).check();
  await expect(tab.locator('[data-rollout="lot"]')).toContainText('300 lignes choisies');
  await tab.getByLabel('Rechercher une ligne').fill('Poste');
  await expect(fold('Vague 5')).toHaveAttribute('aria-expanded', 'true');
  await expect(tab.locator('tbody[data-group="Vague 4"]')).toContainText('60 lignes trouvées');

  // Une étape notée se lit aussitôt sur la ligne et ne replie ni n'ouvre rien ; une vague repliée qui reçoit une ligne s'ouvre.
  await tab.getByLabel('Rechercher une ligne').fill('');
  await tab.getByRole('button', { name: 'Ne rien choisir' }).click();
  await tab.locator('tr[data-item-ref]', { hasText: 'Poste 2-1' }).first().locator('button.rollout-cell').first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Poste 2-1');
  const before = await lines.count();
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(tab.locator('tr[data-item-ref]', { hasText: 'Poste 2-1' }).first().locator('button.rollout-cell').first()).toHaveClass(/is-done/);
  await expect(lines).toHaveCount(before);
  await expect(fold('Vague 1')).toHaveAttribute('aria-expanded', 'false');
  await fold('Vague 5').click();
  await expect(fold('Vague 5')).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('button', { name: 'Ajouter plusieurs lignes…' }).click();
  await dialog.getByLabel(/Noms, un par ligne/).fill('Poste ajouté');
  await dialog.getByLabel('Vague').selectOption({ label: 'Vague 5' });
  await dialog.getByRole('button', { name: /^Ajouter/ }).click();
  await expect(fold('Vague 5')).toHaveAttribute('aria-expanded', 'true');
  await expect(tab.locator('tr[data-item-ref]', { hasText: 'Poste ajouté' })).toHaveCount(1);
  await app.close();
});
