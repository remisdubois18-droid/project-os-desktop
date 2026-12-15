/**
 * Mandat D-288, tranche decision-motif (Demande D4 de s05 ; UC-20, UC-22) — la clôture, sur l'application assemblée (Electron réel,
 * Linux ; poste seul, D-289), données fictives. Le point et le jalon sont joués dans l'étape 6c de `mandat-s05-methode-adaptable.spec.ts`.
 *
 * Claire ouvre « Clôturer le projet… » sur « Refonte du portail » (méthode de la bibliothèque « Agile », dont la clôture admet une
 * exception justifiée) alors qu'aucune étape n'a passé son jalon : la fenêtre ne propose que « Passage par exception justifiée » et
 * dit, sous « Décision », pourquoi « Validé » n'est pas proposé, avec la phrase déjà écrite dans le panneau de clôture.
 *
 * Panne (donnée manquante) : étapes non passées ; « Annuler » n'écrit rien (instantané identique). L'API ne sert qu'à préparer (méthode
 * importée, projet créé) et à lire.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { agile_1_3_0 } from '../../src/core/methods/library/agile-1.3.0';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}
const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });

async function instantane(page: Page, id: string): Promise<Json> {
  const clo = await api<Json>(page, 'projects.closureOverview', { id });
  const projet = (await api<Json>(page, 'projects.get', { id })).project as Json;
  const evenements = (await api<Json[]>(page, 'history.list', { projectId: id, limit: 500 })).map((e) => ({ seq: e.seq, action: e.action }));
  return { rev: projet.rev, status: projet.status, decisions: clo.decisions, evenements };
}

test('decision-motif — clôture : étapes non passées, « Validé » non proposé, le motif est dit sous « Décision » ; « Annuler » n’écrit rien', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Portail');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Portail'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(nav(page)).toBeVisible();
    await api(page, 'methods.importDefinition', { definition: agile_1_3_0 });
    const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte du portail', methodKey: agile_1_3_0.key, methodVersion: agile_1_3_0.version, fields: {} });

    await rubrique(page, 'Projets');
    await page.getByText('Refonte du portail', { exact: true }).first().click();
    await ongletProjet(page, 'Fiche projet');
    const panneau = page.locator('.closure-panel');
    await expect(panneau).toContainText('Toutes les étapes doivent d’abord avoir passé leur jalon (rubrique « Étapes et jalons »).');
    const avant = await instantane(page, projet.id);

    await panneau.getByRole('button', { name: 'Clôturer le projet…' }).click();
    const fenetre = page.getByRole('dialog');
    await expect(fenetre.getByRole('radio')).toHaveCount(1);
    await expect(fenetre.getByRole('radio', { name: 'Passage par exception justifiée' })).toBeChecked();
    await expect(fenetre.getByRole('radio', { name: 'Validé', exact: true })).toHaveCount(0);
    const motif = fenetre.locator('#decision-why');
    await expect(motif).toContainText('Pourquoi « Validé » n’est pas proposé');
    await expect(motif).toContainText('Toutes les étapes doivent d’abord avoir passé leur jalon (rubrique « Étapes et jalons »).');
    const groupe = fenetre.getByRole('group', { name: 'Décision' });
    await expect(groupe).toHaveAttribute('aria-describedby', 'decision-why');
    await expect(groupe).toHaveAccessibleDescription(/Pourquoi « Validé » n’est pas proposé/);
    await fenetre.getByRole('button', { name: 'Annuler' }).click();
    await expect(fenetre).toBeHidden();
    expect(await instantane(page, projet.id)).toEqual(avant);
  } finally {
    await app.close();
  }
});
