/**
 * IA-ANON, étape 5 (UC-41) — dans l'application assemblée : depuis le brouillon d'une méthode (Méthodes, onglet « Types
 * d'éléments »), la personne demande une formule ; l'aperçu montre que seule la structure part ; le service ne reçoit
 * aucune valeur du projet ; la formule rendue est validée et appliquée au brouillon, rien n'est publié. Même moyen
 * d'essai que l'étape 1 (adresse réseau de la machine).
 */
import { expect, test, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { ouvrirReglagesSiEditeur } from './helpers/studio-reglages';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

const lanAddress = (): string | null =>
  Object.values(networkInterfaces())
    .flat()
    .find((i) => i && !i.internal && i.family === 'IPv4')?.address ?? null;

/** Serveur compatible OpenAI de l'essai : liste de modèles et clavardage ; garde les corps reçus. */
async function startOnlineServer(reply: () => string) {
  const bodies: string[] = [];
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      res.setHeader('content-type', 'application/json');
      if (req.method === 'GET') return res.end(JSON.stringify({ data: [{ id: 'modele-simule-a' }] }));
      const test = body.includes('Test de connexion');
      if (!test) bodies.push(body);
      res.end(JSON.stringify({ model: 'modele-simule-a', choices: [{ message: { role: 'assistant', content: test ? 'ok' : reply() } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '0.0.0.0', resolve));
  return { port: (server.address() as AddressInfo).port, bodies, close: () => new Promise<void>((resolve) => server.close(() => resolve())) };
}

test('formule proposée par l’assistant : structure seule envoyée, formule validée puis appliquée au brouillon', async () => {
  const address = lanAddress();
  // Relance 1 (M4) : jamais ignoré sans bruit — sous PROJECT_OS_REQUIRE_ACCESS=1 (recette), l'absence d'interface réseau est un échec.
  expect(address !== null || process.env.PROJECT_OS_REQUIRE_ACCESS !== '1', 'PROJECT_OS_REQUIRE_ACCESS=1 : ce parcours exige une interface réseau hors boucle locale (connexion « hors du poste ») ; aucune sur cette machine.').toBe(true);
  test.skip(address === null, 'Aucune interface réseau hors boucle locale sur cette machine : la connexion « hors du poste » ne peut pas être simulée.');
  const server = await startOnlineServer(() => JSON.stringify({ formula: { op: 'sub', args: [{ field: 'montant_prevu' }, { field: 'montant_engage' }] } }));
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace formule');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace formule'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace formule');
    await api(page, 'methods.importDefinition', { definition: hybride_1_0_0 });
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'pret.hybride' });
    await api(page, 'items.create', { projectId: project.id, typeKey: 'ligne_budgetaire', title: 'Serveurs confidentiels ZXQ', fields: { montant_prevu: 918273, montant_engage: 271828, categorie: 'materiel' } });
    let config = await api<{ id: string; rev: number; sendsOutside: boolean }>(page, 'providers.create', { providerId: 'ollama', baseUrl: `http://${address}:${server.port}/v1`, model: 'modele-simule-a', options: { allowInsecure: true } });
    expect((await api<{ ok: boolean }>(page, 'providers.test', { id: config.id })).ok).toBe(true);
    config = await api(page, 'providers.get', { id: config.id });
    await api(page, 'providers.enable', { id: config.id, rev: config.rev, consent: true, assistants: ['administration'] });
    const published = JSON.stringify(await api(page, 'methods.list'));

    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Méthodes');
    await page.getByRole('button', { name: new RegExp(`^Copier «\\s${hybride_1_0_0.name}\\s» v`) }).last().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Créer le brouillon' }).click();
    await ouvrirReglagesSiEditeur(page);
    await page.getByRole('tab', { name: 'Types d’éléments' }).click();
    const insert = page.locator('[data-formula-by-assistant]');
    await insert.getByText('Formule proposée par l’assistant').click();
    await expect(insert).toContainText('aucune valeur, aucun élément');
    await insert.getByLabel('Type d’élément').selectOption('ligne_budgetaire');
    await insert.getByLabel('Champ à calculer').selectOption('montant_realise');
    await insert.getByLabel('Ce que le champ doit calculer').fill('Le reste à engager : prévu moins engagé.');
    await insert.getByRole('button', { name: 'Voir ce qui serait envoyé' }).click();
    const preview = insert.locator('[data-formula-preview]');
    await expect(preview).toContainText('Aucune valeur, aucun élément, aucun titre');
    const sent = (await preview.locator('[data-sent-text]').textContent()) ?? '';
    expect(sent).toContain('montant_prevu | Montant prévu | number');
    for (const secret of ['918273', '271828', 'ZXQ', 'Refonte']) expect(sent, secret).not.toContain(secret);
    expect(server.bodies).toHaveLength(0);
    await shot(page, 'ia-anon-10-formule-apercu');

    await preview.getByRole('button', { name: /^Demander la formule à / }).click();
    const proposal = insert.locator('[data-formula-proposal="valide"]');
    await expect(proposal).toBeVisible();
    await expect(proposal.locator('[data-formula-text]')).toHaveText('(Montant prévu − Montant engagé)');
    expect(server.bodies).toHaveLength(1);
    for (const secret of ['918273', '271828', 'ZXQ', 'Refonte']) expect(server.bodies[0]!, secret).not.toContain(secret);
    await shot(page, 'ia-anon-11-formule-proposee');
    await proposal.getByRole('button', { name: 'Appliquer au brouillon' }).click();
    await expect(insert.locator('[data-formula-applied]')).toContainText('rien n’est enregistré ni publié');
    // Rien n'est publié : les méthodes publiées sont inchangées, et aucun autre envoi n'a eu lieu.
    expect(JSON.stringify(await api(page, 'methods.list'))).toBe(published);
    expect(server.bodies).toHaveLength(1);
  } finally {
    await app.close();
    await server.close();
  }
});
