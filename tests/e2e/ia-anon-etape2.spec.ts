/**
 * IA-ANON, étape 2 (UC-41) — dans l'application assemblée : une connexion de ce poste est choisie par défaut, même si
 * une connexion hors du poste est première dans la liste ; l'aperçu d'une connexion hors du poste dit ce qu'il en est de
 * la demande « ne rien conserver », sans rien promettre. Même moyen d'essai que l'étape 1 (adresse réseau de la machine).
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
const SECRETS = [PERSON, 'Durand', EMAIL, PHONE, '12 500'];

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

test('IA du PC en priorité : connexion locale par défaut ; en ligne, l’aperçu dit qu’aucune demande « ne rien conserver » ne part', async () => {
  const address = lanAddress();
  // Relance 1 (M4) : jamais ignoré sans bruit — sous PROJECT_OS_REQUIRE_ACCESS=1 (recette), l'absence d'interface réseau est un échec.
  expect(address !== null || process.env.PROJECT_OS_REQUIRE_ACCESS !== '1', 'PROJECT_OS_REQUIRE_ACCESS=1 : ce parcours exige une interface réseau hors boucle locale (connexion « hors du poste ») ; aucune sur cette machine.').toBe(true);
  test.skip(address === null, 'Aucune interface réseau hors boucle locale sur cette machine : la connexion « hors du poste » ne peut pas être simulée.');
  const server = await startOnlineServer(() => JSON.stringify({ answer: 'Rien à signaler.', sources: [] }));
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace local');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace local'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace local');
    await api(page, 'methods.importDefinition', { definition: hybride_1_0_0 });
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'pret.hybride' });
    await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Action alpha', fields: {} });

    // La connexion hors du poste est créée d'abord (première de la liste), la connexion de ce poste ensuite.
    const make = async (providerId: string, baseUrl: string, label: string) => {
      let config = await api<{ id: string; rev: number; sendsOutside: boolean }>(page, 'providers.create', { providerId, baseUrl, model: 'modele-simule-a', label, options: { allowInsecure: true } });
      const tested = await api<{ ok: boolean; error: string | null }>(page, 'providers.test', { id: config.id });
      expect(tested.ok, tested.error ?? '').toBe(true);
      config = await api(page, 'providers.get', { id: config.id });
      await api(page, 'providers.enable', { id: config.id, rev: config.rev, consent: true, assistants: ['project'] });
      return config;
    };
    const online = await make('ollama', `http://${address}:${server.port}/v1`, 'Service distant');
    const local = await make('lmstudio', `http://127.0.0.1:${server.port}/v1`, 'IA de ce poste');
    expect(online.sendsOutside).toBe(true);
    expect(local.sendsOutside).toBe(false);
    const listed = await api<{ id: string; enabled: boolean }[]>(page, 'providers.list', {});
    expect(listed.filter((c) => c.enabled).map((c) => c.id).indexOf(online.id)).toBeLessThan(listed.filter((c) => c.enabled).map((c) => c.id).indexOf(local.id));

    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
    await ongletProjet(page, 'Assistants', { exact: true });
    const panel = page.locator('[data-project-assistant]');
    const select = panel.getByLabel('Connexion de l’assistant');
    // Choix par défaut : la connexion de ce poste, bien qu'elle soit seconde dans la liste.
    await expect(select).toHaveValue(local.id);
    await panel.getByLabel('Votre question').fill('Où en est le projet ?');
    await panel.getByRole('button', { name: 'Voir les données envoyées' }).click();
    const preview = panel.locator('[data-ask-preview]');
    await expect(preview).toContainText('Les données restent sur ce poste.');
    await expect(preview.locator('[data-anonymized-preview="local"]')).toBeVisible();
    await expect(preview).not.toContainText('ne rien conserver');
    await shot(page, 'ia-anon-03-local-par-defaut');

    // La personne garde le choix : connexion hors du poste, l'aperçu dit qu'aucune demande « ne rien conserver » ne part.
    await select.selectOption(online.id);
    await panel.getByRole('button', { name: 'Voir les données envoyées' }).click();
    await expect(preview).toContainText('Les données quittent ce poste.');
    await expect(preview).toContainText('Aucune demande « ne rien conserver » n’est envoyée à ce service');
    await expect(preview).toContainText('ses conditions de conservation s’appliquent');
    await shot(page, 'ia-anon-04-en-ligne-conservation');
  } finally {
    await app.close();
    await server.close();
  }
});
