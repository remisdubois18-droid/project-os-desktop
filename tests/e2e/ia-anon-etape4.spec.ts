/**
 * IA-ANON, étape 4 (UC-32, UC-41) — dans l'application assemblée, « Réunion — actions » vers une connexion hors du
 * poste : l'aperçu montre le texte masqué venu du serveur et dit ce qui a été remplacé ; le service reçoit ce texte ;
 * les propositions affichées portent les vrais noms. Même moyen d'essai que l'étape 1 (adresse réseau de la machine).
 */
import { expect, test, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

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

const PERSON = 'Mia Durand-Vasseur';
const EMAIL = 'mia.durand@structure.example';
const PHONE = '04 65 71 55 00';
const SECRETS = [PERSON, 'Durand', EMAIL, PHONE];
const NOTES = `${PERSON} enverra le compte rendu à ${EMAIL} avant vendredi. Rappeler le ${PHONE}.`;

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

test('Réunion — actions en ligne : aperçu masqué, corps reçu = aperçu, propositions aux vrais noms', async () => {
  const address = lanAddress();
  // Relance 1 (M4) : jamais ignoré sans bruit — sous PROJECT_OS_REQUIRE_ACCESS=1 (recette), l'absence d'interface réseau est un échec.
  expect(address !== null || process.env.PROJECT_OS_REQUIRE_ACCESS !== '1', 'PROJECT_OS_REQUIRE_ACCESS=1 : ce parcours exige une interface réseau hors boucle locale (connexion « hors du poste ») ; aucune sur cette machine.').toBe(true);
  test.skip(address === null, 'Aucune interface réseau hors boucle locale sur cette machine : la connexion « hors du poste » ne peut pas être simulée.');
  const server = await startOnlineServer(() => JSON.stringify({ actions: [{ title: 'Envoyer le compte rendu à Courriel 1', assignee: 'Personne 1', due: null, excerpt: 'Personne 1 enverra le compte rendu à Courriel 1' }] }));
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace réunion');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace réunion'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace réunion');
    await api(page, 'methods.importDefinition', { definition: hybride_1_0_0 });
    await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'pret.hybride' });
    await api(page, 'people.add', { name: PERSON });
    let config = await api<{ id: string; rev: number; sendsOutside: boolean }>(page, 'providers.create', { providerId: 'ollama', baseUrl: `http://${address}:${server.port}/v1`, model: 'modele-simule-a', options: { allowInsecure: true } });
    expect(config.sendsOutside).toBe(true);
    const tested = await api<{ ok: boolean; error: string | null }>(page, 'providers.test', { id: config.id });
    expect(tested.ok, tested.error ?? '').toBe(true);
    config = await api(page, 'providers.get', { id: config.id });
    await api(page, 'providers.enable', { id: config.id, rev: config.rev, consent: true, assistants: ['meeting-actions'] });

    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Projets');
    await ouvrirProjet(page, 'Refonte intranet');
    await ongletProjet(page, 'Assistant IA', { exact: true });
    await page.getByLabel('Compte rendu (texte envoyé)').fill(NOTES);
    await page.getByRole('button', { name: 'Voir les données envoyées' }).first().click();
    const preview = page.getByLabel('Données envoyées').first();
    await expect(preview).toContainText('remplacé par des étiquettes');
    await expect(preview).toContainText('1 personne');
    await expect(preview).toContainText('Aucune demande « ne rien conserver » n’est envoyée à ce service');
    await preview.getByText('Contenu exact de la requête').click();
    const shown = (await preview.locator('pre').textContent()) ?? '';
    expect(shown).toContain('Personne 1 enverra le compte rendu à Courriel 1 avant vendredi. Rappeler le Téléphone 1.');
    for (const secret of SECRETS) expect(shown, secret).not.toContain(secret);
    expect(server.bodies).toHaveLength(0);
    await shot(page, 'ia-anon-05-reunion-actions-apercu');

    await preview.getByRole('button', { name: /^Envoyer à / }).click();
    await expect(page.getByText('1 proposition à valider')).toBeVisible();
    expect(server.bodies).toHaveLength(1);
    expect(server.bodies[0]).toBe(shown);
    for (const secret of SECRETS) expect(server.bodies[0]!, secret).not.toContain(secret);
    // Les propositions affichées portent les vraies valeurs, jamais une étiquette.
    const proposals = page.locator('.providers-proposals').first();
    await expect(proposals).toContainText(`Envoyer le compte rendu à ${EMAIL}`);
    await expect(proposals).toContainText(PERSON);
    await expect(proposals).not.toContainText('Personne 1');
    await expect(proposals).not.toContainText('Courriel 1');
    await shot(page, 'ia-anon-06-reunion-actions-propositions');
  } finally {
    await app.close();
    await server.close();
  }
});
